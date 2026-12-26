import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { z } from "zod";
import { dateDe, jourIndex } from "./_crm-ml.js";
import { erreurCrm } from "./_crm-stock.js";
import { adresseDirecteBlobs } from "./_crm-cache.js";

const MO = 1024 * 1024;
const MANIFESTE = "etat/series.json", EFFACEMENTS = "etat/effacements.json";
const OFFICINES = "officines.json", PRODUITS = "produits.json";
const empreinte = valeur => createHash("sha256").update(JSON.stringify(valeur)).digest("hex");
const octets = valeur => Buffer.byteLength(JSON.stringify(valeur));
const indisponible = () => Object.assign(erreurCrm(503, "Historique des ventes indisponible pour le moment."), { code: "blobs_indisponible" });
const plusRecent = (a, b) => a && (!b || a > b) ? a : b ?? null;
const conforme = cip => /^2\d{6}$/.test(cip);
const jour = z.iso.date(), instant = z.iso.datetime({ offset: true });
const id = z.string().regex(/^[1-9]\d*$/);
const formatMois = z.string().regex(/^\d{4}-(0[1-9]|1[012])$/);
const schemas = {
  [OFFICINES]: z.record(id, z.strictObject({
    cip: z.string().regex(/^2\d{6}$/).nullable(), vu_le: jour.nullable(),
    sans_cip_depuis: jour.nullable(), absente_depuis: jour.nullable(),
  })),
  [PRODUITS]: z.record(id, z.strictObject({ nom: z.string(), cip: z.string(), tva: z.number().nullable() })),
  [EFFACEMENTS]: z.record(id, z.strictObject({ demande_le: instant, fait_le: instant.nullable() })),
  [MANIFESTE]: z.strictObject({
    version: z.literal(1), maj: instant, dernier_jour_complet: jour.nullable(),
    mois: z.record(formatMois, z.strictObject({
      lignes: z.int().nonnegative(), octets: z.int().nonnegative(), couvert_du: jour, couvert_au: jour, maj: instant,
    })),
  }),
};

function moisSuivant(m) {
  return dateDe(jourIndex(m + "-01") + 31).slice(0, 7);
}

function intervalle(debut, fin) {
  if (!jour.safeParse(debut).success || !jour.safeParse(fin).success || debut > fin) throw indisponible();
  const liste = [];
  for (let m = debut.slice(0, 7); ; m = moisSuivant(m)) {
    liste.push(m);
    if (m === fin.slice(0, 7)) return liste;
  }
}

function identifiants(valeurs) {
  const ids = new Set();
  for (const valeur of valeurs) {
    const numero = typeof valeur === "string" && id.safeParse(valeur).success ? Number(valeur) : valeur;
    if (!Number.isSafeInteger(numero) || numero <= 0) throw indisponible();
    ids.add(numero);
  }
  return ids;
}

function lignesDepuisNuit(d, { connus, officines = {}, effaces = new Set() }) {
  const exclus = identifiants(effaces);
  const fiches = new Map(d.partners.map(p => [p.id, p]));
  const taxes = new Map(d.taxes.map(t => [t.id, t]));
  const lignes = [], vues = {}, produits = {};
  for (const p of d.produits) {
    const taxe = (p.taxes_id || []).map(k => taxes.get(k)).find(t => t?.company_id?.[0] === 2);
    produits[p.id] = { nom: p.name || "", cip: String(p.default_code || p.barcode || ""), tva: taxe?.amount ?? null };
  }
  for (const [date, partenaire, produit, nom, quantite, ht, , type] of d.lignes) {
    const id = fiches.get(partenaire)?.commercial_partner_id?.[0] || partenaire;
    if (!id || exclus.has(id)) continue;
    const fiche = fiches.get(id);
    const cip = [fiche?.cip, fiche?.ref].map(c => String(c || "").trim()).find(conforme);
    if (!cip && !connus.has(id) && !officines[id]) continue;
    if (cip) vues[id] = { cip, vu_le: plusRecent(vues[id]?.vu_le, date) };
    if (produit && !produits[produit]) produits[produit] = { nom: nom || "", cip: "", tva: null };
    lignes.push([jourIndex(date), id, produit, quantite, type === "out_refund" ? -ht : ht]);
  }
  return { lignes, produits, officines: vues };
}

function ligneValide(l) {
  return Array.isArray(l) && l.length === 5 && Number.isSafeInteger(l[0]) &&
    Number.isSafeInteger(l[1]) && l[1] > 0 && (l[2] === null || Number.isSafeInteger(l[2])) &&
    Number.isFinite(l[3]) && Number.isFinite(l[4]);
}

export function creerSeriesCrm(deps = {}) {
  const synchrone = deps.seriesSynchrone === true;
  const essais = synchrone ? 1 : 3, delai = synchrone ? 3000 : 15000;
  const prefixe = empreinte(["crm-v2", deps.url ?? process.env.SUPABASE_URL ?? "non-configure"]);
  const magasin = () => deps.seriesMagasin === undefined
    ? getStore({ name: "crm-series", consistency: "strong", region: "eu-central-1", uncachedEdgeURL: adresseDirecteBlobs() }) : deps.seriesMagasin;
  const maintenant = () => (deps.maintenant?.() ?? new Date()).toISOString();

  async function operation(cle, appel) {
    let minuterie;
    try {
      return await Promise.race([
        new Promise((_, rejeter) => { minuterie = setTimeout(() => rejeter(indisponible()), delai); }),
        appel(magasin(), prefixe + "/" + cle),
      ]);
    } catch (e) {
      // Nom et message techniques seulement (aucune donnée) : sans eux, une panne du stockage est indiagnosticable.
      if (e?.code !== "blobs_indisponible") console.error("CRM, stockage de l'historique :", e?.name, String(e?.message ?? "").slice(0, 160));
      throw indisponible();
    }
    finally { clearTimeout(minuterie); }
  }

  async function relire(cle) {
    const r = await operation(cle, (s, k) => s.getWithMetadata(k, { type: "json", consistency: "strong" }));
    if (r === null) return null;
    if (!r?.etag || !r.data || typeof r.data !== "object" || (Array.isArray(r.data) && !cle.startsWith("modeles/")) ||
        (schemas[cle] && !schemas[cle].safeParse(r.data).success)) throw indisponible();
    return r;
  }

  const valeur = async cle => (await relire(cle))?.data ?? null;
  const manifeste = () => valeur(MANIFESTE);
  const lireEffacements = async () => await valeur(EFFACEMENTS) ?? {};
  const supprimer = cle => operation(cle, (s, k) => s.delete(k));

  async function ecrire(cle, data, ancien) {
    if (schemas[cle] && !schemas[cle].safeParse(data).success) throw indisponible();
    const condition = ancien ? { onlyIfMatch: ancien.etag } : { onlyIfNew: true };
    const r = await operation(cle, (s, k) => s.set(k, JSON.stringify(data), condition));
    if (r.modified && !r.etag) throw indisponible();
    return r.modified;
  }

  async function fusionner(cle, modifier) {
    for (let essai = 0; essai < essais; essai++) {
      const r = await relire(cle);
      const data = await modifier(r?.data ?? {});
      if (await ecrire(cle, data, r)) return true;
    }
    throw indisponible();
  }

  function fusionOfficines(constats, fenetre) {
    return fusionner(OFFICINES, async registre => {
      const effaces = await lireEffacements();
      for (const [k, c] of Object.entries(constats)) {
        if (effaces[k]) continue;
        const cip = String(c.cip || "").trim();
        if (fenetre && !conforme(cip)) continue;
        const fiche = registre[k] ??= { cip: null, vu_le: null, sans_cip_depuis: null, absente_depuis: null };
        if (conforme(cip) && (!fenetre || !fiche.vu_le || c.vu_le >= fiche.vu_le)) fiche.cip = cip;
        fiche.vu_le = plusRecent(fiche.vu_le, c.vu_le);
        if (!fenetre) {
          fiche.sans_cip_depuis = c.sans_cip_depuis ?? null;
          fiche.absente_depuis = c.absente_depuis ?? null;
        }
      }
      return registre;
    });
  }

  function noterEffacement(ids, { fait = false } = {}) {
    const date = maintenant();
    return fusionner(EFFACEMENTS, registre => {
      for (const id of ids) {
        const entree = registre[id] ??= { demande_le: date, fait_le: null };
        if (fait) entree.fait_le ??= date;
      }
      return registre;
    }).catch(() => false);
  }

  const cleMois = (m, suffixe = "") => "lignes/" + m + suffixe + ".json";
  async function charger(m) {
    const entier = await relire(cleMois(m));
    const parties = entier ? [entier] : await Promise.all(["-a", "-b"].map(s => relire(cleMois(m, s))));
    if (!parties.some(Boolean)) return null;
    const debut = jourIndex(m + "-01"), fin = jourIndex(moisSuivant(m) + "-01");
    for (const [i, partie] of parties.entries()) {
      const d = partie?.data;
      if (d?.version !== 1 || !instant.safeParse(d.maj).success || !Array.isArray(d.lignes) ||
          !d.lignes.every(l => ligneValide(l) && l[0] >= debut && l[0] < fin &&
            (entier || (l[0] < debut + 15 ? 0 : 1) === i))) throw indisponible();
    }
    return { parties, lignes: entier ? entier.data.lignes : parties[0].data.lignes.concat(parties[1].data.lignes) };
  }

  async function lire({ depuis, jusqua }) {
    const etat = await manifeste();
    const premier = Object.keys(etat?.mois ?? {}).sort()[0];
    const lignes = [], mois_illisibles = [], mois_manquants = [];
    const du = jourIndex(depuis), au = jourIndex(jusqua);
    for (const m of intervalle(depuis, jusqua)) {
      if (!premier || m < premier) continue;
      if (!etat.mois[m]) { mois_manquants.push(m); continue; }
      for (let essai = 0; essai < essais; essai++) {
        try {
          const mois = await charger(m);
          if (!mois) mois_manquants.push(m);
          else for (const l of mois.lignes) if (l[0] >= du && l[0] <= au) lignes.push(l);
          break;
        } catch { if (essai + 1 === essais) mois_illisibles.push(m); }
      }
    }
    return { lignes, complet: !!premier && !mois_manquants.length && !mois_illisibles.length, mois_illisibles, mois_manquants };
  }

  async function lireLignes({ depuis, jusqua, produits }) {
    const r = await lire({ depuis, jusqua });
    if (!r.complet) throw indisponible();
    const filtre = produits && new Set(produits);
    return filtre ? r.lignes.filter(l => filtre.has(l[2])) : r.lignes;
  }

  async function decouper(m, entier) {
    const milieu = jourIndex(m + "-16");
    for (const suffixe of ["-a", "-b"]) {
      const cle = cleMois(m, suffixe);
      const ancien = await relire(cle);
      if ((await relire(cleMois(m)))?.etag !== entier.etag) return false;
      const lignes = entier.data.lignes.filter(l => (l[0] < milieu) === (suffixe === "-a"));
      if (!await ecrire(cle, { ...entier.data, lignes }, ancien)) return false;
    }
    if ((await relire(cleMois(m)))?.etag !== entier.etag) return false;
    await supprimer(cleMois(m));
    return true;
  }

  async function sauverMois(m, ancien, lignes) {
    const maj = maintenant();
    if (ancien?.parties.length === 1 && octets(ancien.parties[0].data) > 4 * MO) {
      // Terminer une découpe interrompue avant de rejouer la fusion sur les deux objets.
      await decouper(m, ancien.parties[0]);
      return false;
    }
    if (ancien?.parties.length === 2) {
      const milieu = jourIndex(m + "-16");
      for (const [i, suffixe] of ["-a", "-b"].entries()) {
        const partie = lignes.filter(l => (l[0] < milieu) === (i === 0));
        if (!await ecrire(cleMois(m, suffixe), { version: 1, maj, lignes: partie }, ancien.parties[i])) return false;
      }
      return true;
    }
    // L'objet entier reste la référence jusqu'à publication des deux moitiés, même après une interruption.
    const data = { version: 1, maj, lignes };
    if (!await ecrire(cleMois(m), data, ancien?.parties[0])) return false;
    if (octets(data) <= 4 * MO) return true;
    const entier = await relire(cleMois(m));
    return !entier || octets(entier.data) <= 4 * MO || decouper(m, entier);
  }

  async function publier(mois, fenetre) {
    await fusionner(MANIFESTE, async etat => {
      etat.mois ??= {};
      for (const m of mois) {
        const courant = await charger(m);
        if (!courant) throw indisponible();
        const ancien = etat.mois[m];
        const du = fenetre && (fenetre.debut.slice(0, 7) === m ? fenetre.debut : m + "-01");
        const au = fenetre && (fenetre.fin.slice(0, 7) === m ? fenetre.fin : dateDe(jourIndex(moisSuivant(m) + "-01") - 1));
        const taille = courant.parties.reduce((n, p) => n + octets(p.data), 0);
        etat.mois[m] = {
          lignes: courant.lignes.length, octets: taille,
          couvert_du: ancien && (!du || ancien.couvert_du < du) ? ancien.couvert_du : du,
          couvert_au: plusRecent(ancien?.couvert_au, au),
          maj: courant.parties.map(p => p.data.maj).sort().at(-1),
        };
      }
      return { version: 1, maj: maintenant(), mois: etat.mois,
        dernier_jour_complet: plusRecent(etat.dernier_jour_complet, fenetre?.fin) };
    });
  }

  async function enregistrerFenetre(d, bornes) {
    try {
      const { debut, fin } = bornes;
      const mois = intervalle(debut, fin), du = jourIndex(debut), au = jourIndex(fin);
      const etat = await manifeste();
      const ajouts = new Map(mois.map(m => [m, []]));
      const parJour = new Map();
      for (const l of d.lignes) {
        if (!ligneValide(l)) throw indisponible();
        const j = l[0];
        if (j < du || j > au) continue;
        if (!parJour.has(j)) parJour.set(j, ajouts.get(dateDe(j).slice(0, 7)));
        parJour.get(j).push(l);
      }
      const refus = { ok: false, code: "remplacement_refuse" };
      async function preparer(m) {
        const ancien = await charger(m);
        if (!ancien && etat?.mois[m]) throw indisponible();
        const effaces = await lireEffacements();
        const gardees = (ancien?.lignes ?? []).filter(([j]) => j < du || j > au);
        const retirees = (ancien?.lignes.length ?? 0) - gardees.length;
        const nouvelles = ajouts.get(m).filter(l => !effaces[l[1]]);
        return { m, ancien, retirees, ajoutees: nouvelles.length, lignes: gardees.concat(nouvelles) };
      }
      const suspect = ({ retirees, ajoutees }) => retirees > 1000 && ajoutees * 2 < retirees;
      // Valider toute la fenêtre avant la première écriture, y compris les mois sans vente.
      const plans = [];
      for (const m of mois) plans.push(await preparer(m));
      if (plans.some(suspect) || suspect({
        retirees: plans.reduce((n, p) => n + p.retirees, 0),
        ajoutees: plans.reduce((n, p) => n + p.ajoutees, 0),
      })) return refus;
      await Promise.all([relire(PRODUITS), relire(OFFICINES)]);
      for (let plan of plans) {
        for (let essai = 1; !await sauverMois(plan.m, plan.ancien, plan.lignes); essai++) {
          if (essai === essais) throw indisponible();
          plan = await preparer(plan.m);
          if (suspect(plan)) return refus;
        }
      }
      await fusionner(PRODUITS, anciens => ({ ...anciens, ...d.produits }));
      await fusionOfficines(d.officines ?? {}, true);
      await publier(mois, bornes);
      return { ok: true, mois };
    } catch { return { ok: false, code: "blobs_indisponible" }; }
  }

  async function inventorier() {
    // Une fenêtre interrompue peut avoir laissé des mois hors manifeste.
    const publies = (await manifeste())?.mois ?? {};
    const tous = new Set(Object.keys(publies));
    const { blobs } = await operation("lignes/", (s, prefix) => s.list({ prefix }));
    for (const { key } of blobs) {
      const m = key.match(/\/lignes\/(\d{4}-\d{2})(?:-[ab])?\.json$/)?.[1];
      if (m && formatMois.safeParse(m).success) tous.add(m);
    }
    return { publies, tous };
  }

  async function purger({ avant }) {
    if (!formatMois.safeParse(avant).success) throw indisponible();
    const { publies, tous } = await inventorier();
    const mois = [...tous].filter(m => m < avant);
    for (const m of mois) {
      for (const suffixe of ["", "-a", "-b"]) await supprimer(cleMois(m, suffixe));
    }
    if (mois.some(m => publies[m])) await fusionner(MANIFESTE, etat => {
      for (const m of mois) delete etat.mois[m];
      etat.maj = maintenant();
      return etat;
    });
    return { mois_supprimes: mois.length };
  }

  async function effacerCompte(odooIds) {
    const ids = identifiants(odooIds), modifies = [];
    let lignes_retirees = 0;
    const { publies, tous } = await inventorier();
    for (const m of tous) {
      for (let essai = 1; ; essai++) {
        const ancien = await charger(m);
        if (!ancien) throw indisponible();
        const lignes = ancien.lignes.filter(l => !ids.has(l[1]));
        if (lignes.length === ancien.lignes.length) {
          if (publies[m] && publies[m].lignes !== lignes.length) modifies.push(m);
          break;
        }
        if (await sauverMois(m, ancien, lignes)) {
          lignes_retirees += ancien.lignes.length - lignes.length;
          if (publies[m]) modifies.push(m);
          break;
        }
        if (essai === essais) throw indisponible();
      }
    }
    await fusionner(OFFICINES, registre => {
      for (const id of ids) delete registre[id];
      return registre;
    });
    if (modifies.length) await publier(modifies);
    return { lignes_retirees };
  }

  async function sante() {
    const etat = await manifeste();
    const mois = Object.keys(etat?.mois ?? {}).sort().map(m => {
      const { lignes, octets, maj } = etat.mois[m];
      return { mois: m, lignes, octets, maj };
    });
    return { mois, dernier_jour_complet: etat?.dernier_jour_complet ?? null };
  }

  const remplacer = (cle, data) => fusionner(cle, () => data).catch(() => false);
  return {
    lignesDepuisNuit, enregistrerFenetre, lire, lireLignes, manifeste, purger, effacerCompte, sante,
    lireEffacements, noterEffacement,
    lireProduits: async () => await valeur(PRODUITS) ?? {},
    lireOfficines: async () => await valeur(OFFICINES) ?? {},
    enregistrerOfficines: constats => fusionOfficines(constats, false).catch(() => false),
    lireEtat: nom => valeur("etat/" + nom + ".json"),
    ecrireEtat: (nom, data) => ["moteur", "reprise"].includes(nom) ? remplacer("etat/" + nom + ".json", data) : Promise.resolve(false),
    lirePaniers: () => valeur("paniers.json"),
    ecrirePaniers: data => remplacer("paniers.json", data),
    async lireModele(nom) {
      const parametres = await valeur("modeles/" + nom + ".json");
      return parametres && { parametres, empreinte: empreinte(parametres) };
    },
    async ecrireModele(nom, parametres) {
      await fusionner("modeles/" + nom + ".json", () => parametres);
      return { empreinte: empreinte(parametres) };
    },
  };
}
