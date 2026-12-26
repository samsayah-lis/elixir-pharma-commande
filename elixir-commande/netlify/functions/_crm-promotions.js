import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { z } from "zod";
import { lienValide } from "../../src/notifications/regles.js";
import { contexteMenus } from "./_accueil-selection.js";
import { creerCacheCrm } from "./_crm-cache.js";
import { ajouterJoursOuvres, estOuvre, jourParis, prochainOuvre } from "./_crm-calendrier.js";
import { audienceCampagne, classerLigne, construireAffinite, dateDe, jourIndex } from "./_crm-ml.js";
import { ACTEUR_SYSTEME, CODE, REGLAGES_PLAN_DEFAUT, estApercuCrm, peut, valider } from "./_crm-regles.js";
import { erreurCrm } from "./_crm-stock.js";

const decaler = (date, jours) => dateDe(jourIndex(date) + jours);
const territoire = ["14", "27", "28", "60", "75", "76", "78", "91", "92", "93", "94", "95"];
const ordreCibles = "rang.asc,compte_id.asc";
const ordrePlusieurs = "promotion_id.asc,compte_id.asc";
const ordreMesures = "promotion_id.asc";
const canaux = deps => deps.modules?.canaux ?? import("./_crm-canaux.js");
const contenus = deps => deps.modules?.contenus ?? import("./_crm-contenus.js");
const compte = (liste, filtre) => liste.filter(filtre).length;
const individuels = ["whatsapp", "email", "push", "telephone"];
const individuel = m => individuels.includes(m.canal);
const retenue = c => c.statut === "ciblee" && !c.temoin;
const jour = z.iso.date();
const code = z.string().regex(CODE);
const exclusions = z.strictObject({
  plan_perdue: z.boolean(), plan_decrochage: z.boolean(), refus_recent: z.boolean(), inscrites: z.boolean(),
});
const schemaAudience = z.strictObject({
  taille: z.int().min(20).max(500), exclusions, inclure_acheteuses: z.boolean(), departements: z.array(z.string().regex(/^\d{2,3}$/)).max(101),
});
const schemaPromotion = z.strictObject({
  nom: z.string().trim().min(1).max(120), type: z.enum(["offre_prix", "mise_en_avant"]),
  menu_cle: z.string().regex(/^promo_\d{1,16}$/).nullish(), debut: jour, fin: jour,
  accroche: z.string().max(200).nullish(), conditions: z.string().max(500).nullish(), objectif: z.string().max(500).nullish(),
  produits: z.array(z.strictObject({ id: z.int().positive(), cip: z.string(), nom: z.string() })).min(1).max(30),
  audience: schemaAudience, canaux: z.array(code).max(20), responsable_email: z.email().nullish(), notes: z.string().max(2000).nullish(),
});
const filtresListe = z.strictObject({
  statut: z.enum(["brouillon", "planifiee", "en_cours", "terminee", "archivee"]).optional(),
  du: jour.optional(), au: jour.optional(), page: z.int().positive().default(1), limite: z.int().min(1).max(100).default(50),
});

export const classerProduit = ({ tva }) => [20, 5.5].includes(tva) ? "hors_medicament" : "medicament";

function configuration(valeur) {
  if (typeof valeur !== "string") return valeur;
  try { return JSON.parse(valeur); } catch { throw erreurCrm(503, "Configuration du site illisible."); }
}

export async function menusDuSite({ stock, maintenant = () => new Date() }) {
  const config = await stock.configSite(["admin_promos", "display_config"]);
  const promos = configuration(config.admin_promos) ?? [];
  if (!Array.isArray(promos)) throw erreurCrm(503, "Liste des menus illisible.");
  const menus = contexteMenus({ displayConfig: configuration(config.display_config), promos });
  const cles = new Set(promos.filter(Boolean).map(m => "promo_" + m.id));
  for (const cle of menus.caches) if (/^promo_\d+$/.test(cle)) cles.add(cle);
  const date = jourParis(maintenant());
  return Array.from(cles, cle => {
    const m = promos.find(p => String(p?.id) === cle.slice(6));
    const produits = (Array.isArray(m?.products) ? m.products : []).filter(Boolean).map(p => ({
      cip: String(p.cip ?? ""), nom: p.name || p.nom || "", prix: parseFloat(String(p.pn).replace(",", ".")) || 0,
    }));
    const fin = m?.endDate || null, dernier = String(fin).slice(0, 10);
    const etat = !m ? "introuvable" : !m.active ? "masque" : jour.safeParse(dernier).success && dernier < date ? "echu"
      : menus.caches.has(cle) ? "masque" : produits.some(p => p.prix > 0) ? "en_ligne" : "vide";
    return { cle, nom: m?.name || menus.libelle(cle), etat, fin, produits };
  });
}

async function source(deps, nom, params = {}) {
  const cache = creerCacheCrm(deps);
  return cache.lire("promotions." + nom, params, async () => {
    const module = deps.modules?.series ?? await import("./_crm-series.js");
    const series = module.creerSeriesCrm(deps);
    if (nom === "produits") return series.lireProduits();
    if (nom === "paniers") return series.lirePaniers();
    return series.lireModele("affinite");
  });
}

const produitPublic = (id, p) => ({ id: Number(id), cip: p.cip, nom: p.nom, classe: classerProduit(p) });

async function preparer(donnees, req) {
  const p = valider(schemaPromotion, donnees);
  if (new Set(p.produits.map(x => x.id)).size !== p.produits.length || new Set(p.canaux).size !== p.canaux.length)
    throw erreurCrm(400, "Un produit ou un canal figure plusieurs fois dans la liste.");
  for (const texte of [p.nom, p.accroche, p.conditions, p.objectif, p.notes]) {
    if (/[^\s@]@[^\s@.]+[.][^\s@]|\[adresse masquée\]/iu.test(texte))
      throw erreurCrm(400, "N'écrivez pas d'adresse e-mail dans ce texte.");
    if (/(?:\b0(?:[\s.()-]*\d){9}|(?:\+|\b00)[1-9](?:[\s.()-]*\d){7,14})(?!\d)/u.test(texte))
      throw erreurCrm(400, "N'écrivez pas de numéro de téléphone dans ce texte.");
  }
  if (p.fin < p.debut) throw erreurCrm(400, "La fin précède le début.");
  if ((p.type === "offre_prix") !== Boolean(p.menu_cle)) throw erreurCrm(400, "Choisissez un menu du site uniquement pour une offre de prix.");
  const menu = p.menu_cle && (await menusDuSite(req)).find(m => m.cle === p.menu_cle);
  const catalogue = await source(req.deps, "produits");
  const produits = p.produits.map(({ id, cip }) => {
    const fiche = catalogue[id];
    if (!fiche || fiche.cip !== cip) throw erreurCrm(400, "Produit inconnu ou CIP différent.");
    if (p.menu_cle && (!cip || !menu?.produits.some(x => x.cip === cip))) throw erreurCrm(400, "Produit absent du menu du site.");
    return produitPublic(id, fiche);
  });
  const classe_contenu = produits.some(x => x.classe === "medicament") ? "medicament" : "hors_medicament";
  if (classe_contenu === "medicament" && !menu)
    throw erreurCrm(400, "Ce médicament n'a pas de prix de menu : rattachez la promotion à un menu du site.");
  if (classe_contenu === "medicament" && [p.nom, p.accroche, p.conditions, p.objectif, p.notes,
    ...p.produits.map(x => x.nom), ...produits.map(x => x.nom)].some(t => /promo/i.test(t)))
    throw erreurCrm(400, "Le texte d’un médicament ne peut pas contenir « promo ».");
  return { ...p, menu_cle: p.menu_cle ?? null, accroche: p.accroche ?? null, produits, classe_contenu };
}

async function candidats(deps) {
  const [catalogue, donnees] = await Promise.all([source(deps, "produits"), source(deps, "paniers")]);
  const paniers = Object.values(donnees?.paniers ?? {}).map(p => new Set(p.map(Number)));
  // Comparer les pharmacies de taille voisine par tranches de taille de panier.
  const groupes = new Map(), resultats = new Map();
  for (const panier of paniers) {
    const tranche = Math.floor(Math.log2(Math.max(1, panier.size)));
    if (!groupes.has(tranche)) groupes.set(tranche, { n: 0, achats: new Map() });
    const groupe = groupes.get(tranche);
    groupe.n++;
    for (const id of panier) groupe.achats.set(id, (groupe.achats.get(id) || 0) + 1);
  }
  for (const { n, achats } of groupes.values()) for (const [id, nb] of achats) {
    if (!catalogue[id] || classerProduit(catalogue[id]) !== "hors_medicament") continue;
    const c = resultats.get(id) ?? { produit: produitPublic(id, catalogue[id]), acheteuses: 0, cibles_potentielles: 0, ecart: 0 };
    c.acheteuses += nb;
    c.cibles_potentielles += n - nb;
    c.ecart += nb * (n - nb) / n;
    resultats.set(id, c);
  }
  const liste = [...resultats.values()].sort((a, b) => b.ecart - a.ecart || a.produit.id - b.produit.id);
  return { calcule_le: donnees?.maj ?? null, candidats: liste.slice(0, 30).map(({ produit, acheteuses, cibles_potentielles }) =>
    ({ produit, acheteuses, cibles_potentielles, penetration: acheteuses / paniers.length })) };
}

const entrees = objet => Array.isArray(objet) || objet instanceof Map ? objet : Object.entries(objet);
async function affinite({ stock, deps }) {
  const [modele] = await stock.toutes("modeles", { nom: "eq.affinite", actif: "eq.true" });
  if (!modele?.fiable) return null;
  try {
    const lu = await source(deps, "affinite", { empreinte: modele.empreinte });
    if (!lu?.empreinte || lu.empreinte !== modele.empreinte) return null;
    const proches = new Map();
    for (const [id, voisins] of entrees(lu.parametres.proches))
      proches.set(Number(id), new Map(Array.from(entrees(voisins), ([p, poids]) => [Number(p), poids])));
    return { proches };
  } catch { return null; }
}

async function dejaVisees(p, stock, date) {
  const debut = decaler(date, -30);
  const autres = await stock.toutes("promotions", { audience_figee_le: "gte." + decaler(debut, -1), select: "id,audience_figee_le" });
  const ids = autres.filter(x => x.id !== p.id && x.audience_figee_le && jourParis(x.audience_figee_le) >= debut &&
    jourParis(x.audience_figee_le) <= date).map(x => x.id);
  const nombres = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    const lignes = await stock.toutes("promotion_cibles", { order: ordrePlusieurs, statut: "eq.ciblee", temoin: "eq.false",
      promotion_id: "in.(" + ids.slice(i, i + 100).join(",") + ")", select: "compte_id" });
    for (const { compte_id } of lignes) nombres.set(compte_id, (nombres.get(compte_id) || 0) + 1);
  }
  return nombres;
}

function temoins(cibles, p) {
  if (!p.temoin_pct) return;
  const taille = Math.round(100 / p.temoin_pct);
  const empreinte = c => createHash("sha256").update(p.id + "|" + c.compte_id).digest("hex");
  for (let i = 0; i < cibles.length; i += taille) {
    const bloc = cibles.slice(i, i + taille);
    bloc.reduce((a, b) => empreinte(a) < empreinte(b) ? a : b).temoin = true;
  }
}

function classement(p, comptes, paniers, modele) {
  const paniersParCompte = new Map(comptes.map(c => [c.id, new Set((paniers[c.odoo_id] ?? paniers[c.id] ?? []).map(Number))]));
  return audienceCampagne(modele ?? { proches: new Map() }, paniersParCompte, p.produits.map(x => x.id))
    .map(x => ({ ...x, score: modele ? x.brut : paniersParCompte.get(x.id).size }));
}

async function selectionner(p, req, comptes, scores, precedentes, modele) {
  const { stock, deps, maintenant } = req;
  const { exclusions: ex, departements, taille, inclure_acheteuses } = p.audience;
  const base = comptes.filter(c => c.odoo_id && !c.sans_cip_depuis && !c.archive && !c.fusion_vers && c.statut !== "hors_cible" && territoire.includes(c.departement)
    && (!departements.length || departements.includes(c.departement)) && scores.has(c.id) && !scores.get(c.id).exclusion);
  const { opposes } = await canaux(deps);
  const [opposition, inscriptions, plans, donnees, { moteur }] = await Promise.all([
    opposes({ stock, canal: "tous", comptes: base.map(c => c.id), empreintes: [] }),
    stock.toutes("plan_inscriptions", { select: "compte_id,plan,motif,statut,sortie,motif_sortie" }),
    stock.toutes("plans", { select: "code,modele,reglages", order: "code.asc" }),
    source(deps, "paniers"), stock.reglagesMoteur(),
  ]);
  if (!donnees?.paniers) throw erreurCrm(409, "Les paniers ne sont pas encore disponibles.");
  const date = jourParis(maintenant()), motifs = new Map(), refus = new Set();
  for (const i of inscriptions) {
    const plan = plans.find(x => x.code === i.plan);
    if ((plan?.modele ?? i.plan) === "reconquete" && ["en_attente", "en_cours", "en_pause"].includes(i.statut))
      motifs.set(i.compte_id, i.motif);
    const repos = plan?.reglages?.repos_jours ?? REGLAGES_PLAN_DEFAUT[plan?.modele ?? "libre"].repos_jours;
    if (i.motif_sortie === "refus" && i.sortie && decaler(i.sortie, repos) > date) refus.add(i.compte_id);
  }
  const classes = classement(p, base.filter(c => !opposition.comptes.has(c.id)), donnees.paniers, modele);
  const cibles = [], exclues = [], ecartees = { pression: 0 };
  for (const { id, score, deja } of classes) {
    if (cibles.length === taille) break;
    const exclusion = !inclure_acheteuses && deja ? "acheteuse"
      : ex.plan_perdue && motifs.get(id) === "perdue" ? "plan_perdue"
      : ex.plan_decrochage && motifs.get(id) === "decrochage" ? "plan_decrochage"
      : ex.refus_recent && refus.has(id) ? "refus_recent"
      : ex.inscrites && scores.get(id).etape_vie === "inscrite" ? "inscrite"
      : (precedentes.get(id) ?? 0) >= moteur.pression.promotions_30j ? "pression" : null;
    const ligne = { compte_id: id, score, temoin: false, rang: cibles.length + 1, statut: exclusion ? "exclue" : "ciblee", exclusion };
    if (exclusion) ecartees[exclusion] = (ecartees[exclusion] || 0) + 1;
    (exclusion ? exclues : cibles).push(ligne);
  }
  temoins(cibles, p);
  return { cibles: cibles.concat(exclues), ecartees, total: cibles.length + exclues.length };
}

const lireCibles = (stock, id) => stock.toutes("promotion_cibles", { promotion_id: "eq." + id, order: ordreCibles });

export async function audiencePromotion(p, req) {
  const { stock, deps, maintenant } = req;
  const [comptes, lignes, precedentes] = await Promise.all([
    stock.toutes("comptes", { select: "id,odoo_id,nom,departement,archive,fusion_vers,statut,telephone,mobile,sans_cip_depuis" }),
    stock.toutes("scores", { order: "compte_id.asc", select: "compte_id,exclusion,etape_vie,joignable" }),
    dejaVisees(p, stock, jourParis(maintenant())),
  ]);
  const scores = new Map(lignes.map(s => [s.compte_id, s])), parId = new Map(comptes.map(c => [c.id, c]));
  let selection, methode = "figee";
  if (p.audience_figee_le) {
    const cibles = await lireCibles(stock, p.id), ecartees = { pression: 0 };
    for (const c of cibles) if (c.exclusion) ecartees[c.exclusion] = (ecartees[c.exclusion] || 0) + 1;
    selection = { cibles, ecartees, total: cibles.length };
  } else {
    const modele = await affinite(req);
    methode = modele ? "affinite" : "panier";
    selection = await selectionner(p, req, comptes, scores, precedentes, modele);
  }
  const visees = selection.cibles.filter(retenue);
  const { opposes } = await canaux(deps);
  const joignables = {};
  await Promise.all(individuels.map(async canal => {
    const opposition = await opposes({ stock, canal, comptes: visees.map(c => c.compte_id), empreintes: [] });
    joignables[canal] = compte(visees, ({ compte_id }) => {
      const c = parId.get(compte_id), s = scores.get(compte_id);
      return c && !c.archive && !c.sans_cip_depuis && !c.fusion_vers && c.statut !== "hors_cible" && s && !s.exclusion && !opposition.comptes.has(compte_id) &&
        (canal === "telephone" ? c.telephone || c.mobile : s.joignable?.[canal]);
    });
  }));
  const apercu = visees.slice(0, 50).map(({ compte_id, rang, score }) => ({ compte_id, nom: parId.get(compte_id)?.nom ?? "", rang, score }));
  return { ...selection, classement: methode, apercu, joignables, deja_visees_30j: compte(visees, c => precedentes.has(c.compte_id)) };
}

const somme = (liste, cle) => liste.reduce((s, x) => s + x[cle], 0);
const taux = (n, total) => total ? n / total : 0;
const euros = n => Math.round(n * 100) / 100;

function wilson(p, n) {
  const z = 1.6448536269514722, k = z * z / n;
  const centre = (p + k / 2) / (1 + k);
  const rayon = z * Math.sqrt((p * (1 - p) + k / 4) / n) / (1 + k);
  return [centre - rayon, centre + rayon];
}

function comparer(a, b, n, m) {
  if (!n || !m) return null;
  const [a1, a2] = wilson(a, n), [b1, b2] = wilson(b, m);
  // Intervalle de Newcombe pour une différence de proportions indépendantes.
  const valeur = a - b, bas = valeur - Math.hypot(a - a1, b2 - b), haut = valeur + Math.hypot(a2 - a, b - b1);
  return intervalle(valeur, bas, haut, m);
}

function intervalle(valeur, bas, haut, m) {
  return { valeur, bas, haut, conclusion: m < 20 ? "indicatif" : bas <= 0 && haut >= 0 ? "non_concluant" : "concluant" };
}

function differenceCA(cibles, groupe) {
  if (!groupe.length || !cibles.length) return null;
  const toutes = cibles.concat(groupe);
  const moyenne = (liste, champ) => {
    const plafond = toutes.map(c => c[champ]).sort((a, b) => a - b)[Math.ceil(toutes.length * 0.95) - 1];
    return liste.reduce((s, x) => s + Math.min(x[champ], plafond), 0) / liste.length;
  };
  const evolution = liste => moyenne(liste, "ca_pendant") - moyenne(liste, "ca_avant");
  return euros(evolution(cibles) - evolution(groupe));
}

function moisAvant(date, nombre) {
  const d = new Date(date);
  const jourDuMois = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() - nombre + 1, 0);
  d.setUTCDate(Math.min(jourDuMois, d.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

async function tauxNaturel(ctx, p, promotions, duree) {
  const { comptes, scores, parOdoo, lireLignes } = ctx;
  if (!comptes?.size || !scores?.size || !p.audience?.taille) return null;
  const base = [...comptes.values()].filter(c => scores.has(c.id) && !scores.get(c.id).exclusion &&
    territoire.includes(c.departement) && (!p.audience.departements.length || p.audience.departements.includes(c.departement)));
  if (!base.length) return null;
  const produits = p.produits.map(x => x.id);
  const essais = [];
  for (let i = 1; i <= 6 && essais.length < 3; i++) {
    const debut = moisAvant(p.debut, i), fin = decaler(debut, duree - 1);
    if (fin >= p.debut || promotions.some(x => x.debut <= fin && x.fin >= debut)) continue;
    essais.push({ debut, fin });
  }
  if (!essais.length) return null;
  const mois = new Map(), fiable = ctx.modeles?.affinite?.fiable;
  let acheteuses = 0, total = 0;
  for (const { debut, fin } of essais.reverse()) {
    const fenetre = Array.from({ length: 6 }, (_, i) => moisAvant(debut, i + 1));
    for (const cle of mois.keys()) if (!fenetre.includes(cle)) mois.delete(cle);
    for (let i = 6; i > 0; i--) {
      const cle = moisAvant(debut, i);
      const jusqua = decaler(moisAvant(debut, i - 1), -1);
      if (mois.get(cle)?.jusqua === jusqua) continue;
      ctx.budget?.verifier();
      const achats = new Map();
      for (const [, id, produit, , montant] of await lireLignes({ depuis: cle, jusqua })) {
        if (montant <= 0 || !parOdoo.has(id)) continue;
        const compte = parOdoo.get(id);
        if (!achats.has(compte)) achats.set(compte, new Set());
        achats.get(compte).add(produit);
      }
      mois.set(cle, { achats, jusqua });
    }
    const paniers = new Map(base.map(c => [c.id, new Set()]));
    for (const { achats } of mois.values()) for (const [id, liste] of achats)
      if (paniers.has(id)) for (const produit of liste) paniers.get(id).add(produit);
    if (![...paniers.values()].some(panier => panier.size)) continue;
    const modele = fiable ? construireAffinite(paniers) : { proches: new Map() };
    const liste = audienceCampagne(modele, paniers, produits).filter(x => p.audience.inclure_acheteuses || !x.deja).slice(0, p.audience.taille);
    const achats = new Set((await lireLignes({ depuis: debut, jusqua: fin, produits })).filter(l => l[4] > 0).map(l => parOdoo.get(l[1])));
    acheteuses += compte(liste, x => achats.has(x.id));
    total += liste.length;
  }
  return total ? acheteuses / total : null;
}

async function indiceGamme(ctx, gammes, debut, fin) {
  if (!ctx.seriesParCompte?.size) return null;
  const { indiceMarche } = ctx.deps.modules?.scores ?? await import("./_crm-scores.js");
  const gamme = gammes.size === 1 ? [...gammes][0] : "ensemble";
  const indice = cle => indiceMarche(ctx.seriesParCompte, debut - 1, fin, cle);
  return indice(gamme) ?? (gamme === "ensemble" ? null : indice("ensemble"));
}

function mesureCanaux(messages, cibles, { scores, comptes }) {
  const bilan = {};
  for (const m of messages) {
    if (m.statut === "annule") continue;
    const ligne = bilan[m.canal] ??= { visees: 0, joignables: 0, faits: 0 };
    const visees = cibles.slice(0, m.taille ?? cibles.length);
    ligne.visees += visees.length;
    ligne.joignables += compte(visees, c => {
      if (m.audience !== "cibles") return true;
      const fiche = comptes?.get(c.compte_id);
      if (m.canal === "telephone") return fiche?.telephone || fiche?.mobile;
      if (m.canal === "visite") return Boolean(fiche);
      return scores?.get(c.compte_id)?.joignable?.[m.canal];
    });
    ligne.faits += m.bilan?.faites ?? m.bilan?.envoyes ?? m.bilan?.envoyees ?? m.bilan?.touchees ??
      m.bilan?.nb_pharmacies ?? m.bilan?.total ?? Number(m.statut === "envoye");
  }
  return bilan;
}

async function mesurer(ctx, p, promotions, messages, etat) {
  const definitive = etat === "definitive";
  const debut = jourIndex(p.debut), fin = jourIndex(p.fin), duree = fin - debut + 1;
  const avant = debut - duree, sixMois = jourIndex(moisAvant(p.debut, 6));
  const produits = p.produits.map(x => x.id);
  const periode = { debut: p.debut, fin: p.fin, avant: dateDe(avant), apres: definitive ? dateDe(fin + 30) : null };
  const historique = new Set(), gammes = new Set(), achats = new Map();
  function bilan(compte_id) {
    if (!achats.has(compte_id)) achats.set(compte_id, { compte_id, ca_avant: 0, ca_pendant: 0, ca_apres: definitive ? 0 : null, acheteuse: false });
    return achats.get(compte_id);
  }
  const lignes = await ctx.lireLignes({ depuis: dateDe(Math.min(avant, sixMois)), jusqua: periode.apres ?? p.fin, produits });
  for (const [j, id, produit, quantite, montant] of lignes) {
    if (!produits.includes(produit) || j > fin + (definitive ? 30 : 0)) continue;
    const compte_id = ctx.parOdoo.get(id) ?? id;
    if (j >= sixMois && j < debut && montant > 0) historique.add(compte_id);
    if (j < avant) continue;
    const c = bilan(compte_id);
    if (j < debut) c.ca_avant += montant;
    else if (j <= fin) {
      c.ca_pendant += montant;
      if (montant > 0) c.acheteuse = true;
    } else c.ca_apres += montant;
    const fiche = ctx.produits?.get(produit);
    const classe = classerLigne({ nom: fiche?.nom, prixUnitaire: quantite ? montant / quantite : 0, tva21: fiche?.tva === 2.1 });
    gammes.add(classe.glp ? "glp" : classe.cher ? "chers" : "fond");
  }
  const liste = p.audience_figee_le ? (await lireCibles(ctx.stock, p.id)).filter(c => c.statut === "ciblee") : [];
  const ciblees = liste.filter(retenue), groupe = liste.filter(c => c.temoin);
  const cibles = ciblees.map(c => bilan(c.compte_id)), temoins = groupe.map(c => bilan(c.compte_id));
  const ids = new Set(liste.map(c => c.compte_id));
  const autres = [...achats.values()].filter(x => !ids.has(x.compte_id));
  const acheteuses = { ciblees: compte(cibles, c => c.acheteuse), temoins: compte(temoins, c => c.acheteuse) };
  const parts = { ciblees: taux(acheteuses.ciblees, cibles.length), temoins: taux(acheteuses.temoins, temoins.length) };
  const ensemble = {
    population: "ciblees", acheteuses_avant: compte(cibles, c => c.ca_avant > 0), acheteuses_pendant: acheteuses.ciblees,
    nouvelles_acheteuses: compte(cibles, c => c.acheteuse && !historique.has(c.compte_id)),
    ca_avant: euros(somme(cibles, "ca_avant")), ca_pendant: euros(somme(cibles, "ca_pendant")),
    ca_apres: definitive ? euros(somme(cibles, "ca_apres")) : null,
    indice: await indiceGamme(ctx, gammes, debut, fin), attendu_naturel: await tauxNaturel(ctx, p, promotions, duree),
  };
  const mesure = { periode, cibles: cibles.length, temoins: temoins.length, acheteuses, taux: parts,
    ecart: comparer(parts.ciblees, parts.temoins, cibles.length, temoins.length),
    ca: { difference: differenceCA(cibles, temoins), indicatif: true }, ensemble,
    non_ciblees: { acheteuses_pendant: compte(autres, c => c.acheteuse), ca_pendant: euros(somme(autres, "ca_pendant")) },
    canaux: mesureCanaux(messages, ciblees, ctx),
  };
  await ctx.stock.mesurerPromotion(p.id, cibles.concat(temoins), mesure, etat);
}

function phrasesMesure(m, etat) {
  if (!m) return [];
  const e = m.ensemble, phrases = [];
  if (m.temoins) {
    phrases.push("Les témoins ont vu les canaux de groupe (menu du site, groupe WhatsApp, dépliant).");
    if (m.ecart) phrases.push("Effet du ciblage individuel : " + m.ecart.conclusion.replace("_", " ") + ".");
  }
  phrases.push("Évolution avant / pendant, corrigée du marché : indicative.");
  if (e.indice > 0) phrases.push("Chiffre d’affaires pendant la période, corrigé du marché : " +
    (e.ca_pendant / e.indice).toLocaleString("fr-FR", { style: "currency", currency: "EUR" }) + ".");
  if (etat === "definitive" && (e.ca_avant || e.ca_pendant || e.ca_apres)) {
    const duree = jourIndex(m.periode.fin) - jourIndex(m.periode.debut) + 1;
    phrases.push((e.ca_pendant + e.ca_apres) * duree < e.ca_avant * (duree + 30)
      ? "Les achats ont ensuite baissé." : "Les achats se sont ensuite maintenus.");
  }
  phrases.push(e.nouvelles_acheteuses + " nouvelles acheteuses parmi les " + m.cibles + " ciblées.");
  return phrases;
}

async function lireMesure(stock, id) {
  const bilans = await stock.toutes("promotion_mesures", { order: ordreMesures });
  const { etat = "en_cours", mesure = null } = bilans.find(x => x.promotion_id === id) ?? {};
  let poids = 0, temoins = 0, sommeEcarts = 0, varianceBas = 0, varianceHaut = 0;
  for (const { etat, mesure: m } of bilans) {
    if (etat === "en_cours" || !m.cibles || !m.temoins) continue;
    const { valeur, bas, haut } = comparer(m.acheteuses.ciblees / m.cibles, m.acheteuses.temoins / m.temoins, m.cibles, m.temoins);
    poids += m.cibles;
    temoins += m.temoins;
    sommeEcarts += m.cibles * valeur;
    varianceBas += (m.cibles * (valeur - bas)) ** 2;
    varianceHaut += (m.cibles * (haut - valeur)) ** 2;
  }
  const moyenne = taux(sommeEcarts, poids);
  const effet_moyen = poids ? intervalle(moyenne, moyenne - Math.sqrt(varianceBas) / poids,
    moyenne + Math.sqrt(varianceHaut) / poids, temoins) : null;
  return { etat, mesure, phrases: phrasesMesure(mesure, etat), effet_moyen };
}

const nonParti = m => ["brouillon", "valide", "programme"].includes(m.statut);
const messagesDe = (stock, id) => stock.toutes("messages", { promotion_id: "eq." + id, order: "date_prevue.asc,heure_prevue.asc,id.asc" });

async function annulerAnnonces(messages, deps, u, nuit = false) {
  const parties = new Set();
  for (const m of messages) {
    if (m.canal !== "push") continue;
    const stock = deps.push ? deps.push.stock : (await import("./_push.js")).creerStockPush(deps);
    if (!stock) throw erreurCrm(503, "Notifications indisponibles.");
    const reference = m.reference_externe || (await stock.annonces.parIdem("crm-" + m.id))?.id;
    if (!reference) continue;
    if (!await stock.annonces.annuler(reference, u.email) &&
        (await stock.annonces.lire?.(reference))?.statut !== "annulee") {
      if (!nuit) throw erreurCrm(409, "Message déjà parti.");
      parties.add(m.id);
    }
  }
  return parties;
}

async function annuler(messages, { stock, deps, u }, action, nuit = false) {
  const restants = messages.filter(nonParti);
  const parties = await annulerAnnonces(restants, deps, u, nuit);
  for (const m of restants) if (!parties.has(m.id))
    await stock.modifier("messages", m.id, m.version, { statut: "annule" }, u, action);
}

export async function mesurerPromotions(ctx) {
  const { stock, aujourdhui, date } = ctx;
  const bilan = { mesurees: 0, provisoires: 0, definitives: 0, statuts: 0, erreurs: 0 };
  const promotions = await stock.toutes("promotions");
  const mesures = await stock.toutes("promotion_mesures", { select: "promotion_id,etat", order: ordreMesures });
  const messagesValides = await stock.toutes("messages", {
    select: "promotion_id,statut", statut: "in.(valide,programme,en_cours,envoye)", promotion_id: "not.is.null",
  });
  const valides = new Set(messagesValides.map(m => m.promotion_id));
  const partis = new Set(messagesValides.filter(m => m.statut === "envoye").map(m => m.promotion_id));
  const lancees = promotions.filter(p => p.audience_figee_le || (p.statut === "archivee"
    ? partis.has(p.id) : p.statut !== "brouillon" || valides.has(p.id)));
  for (const p of lancees) {
    ctx.budget?.verifier();
    try {
      const archivee = p.statut === "archivee";
      const ancien = mesures.find(x => x.promotion_id === p.id)?.etat;
      if (ancien === "definitive" || (archivee && (!p.audience_figee_le || p.fin >= aujourdhui))) continue;
      if (!archivee) {
        const statut = p.fin < aujourdhui || p.statut === "terminee" ? "terminee"
          : p.debut <= aujourdhui ? "en_cours" : "planifiee";
        if (statut !== p.statut) {
          await stock.modifier("promotions", p.id, p.version, { statut }, ACTEUR_SYSTEME, "messages.moteur");
          bilan.statuts++;
        }
        if (statut !== "terminee") continue;
      }
      const age = jourIndex(date) - jourIndex(p.fin);
      const etat = age >= 30 ? "definitive" : age >= 7 && ancien !== "provisoire" ? "provisoire" : null;
      const aMesurer = etat && ctx.etat?.seriesCompletes !== false;
      if (archivee && !aMesurer) continue;
      const messages = await messagesDe(stock, p.id);
      if (!archivee) await annuler(messages, { ...ctx, u: ACTEUR_SYSTEME }, "messages.moteur", true);
      if (!aMesurer) continue;
      ctx.budget?.verifier();
      await mesurer(ctx, p, lancees, messages.filter(m => !nonParti(m)), etat);
      bilan.mesurees++;
      bilan[etat === "definitive" ? "definitives" : "provisoires"]++;
    } catch (e) {
      if (e.message === "delai_depasse") throw e;
      ctx.budget?.verifier();
      bilan.erreurs++;
    }
  }
  return bilan;
}

async function lister(stock, filtres) {
  const { statut, du, au, page, limite } = valider(filtresListe, filtres ?? {});
  const params = { select: "id,version,nom,type,statut,debut,fin,classe_contenu,canaux,menu_cle,audience_figee_le",
    order: "debut.desc,id.asc", limit: limite, offset: (page - 1) * limite };
  if (statut) params.statut = "eq." + statut;
  if (du) params.fin = "gte." + du;
  if (au) params.debut = "lte." + au;
  const { lignes, total } = await stock.requete("promotions", params);
  if (!lignes.length) return { lignes, total };
  const promotion_id = "in.(" + lignes.map(p => p.id).join(",") + ")";
  const [cibles, messages] = await Promise.all([
    stock.toutes("promotion_cibles", { promotion_id, statut: "eq.ciblee", order: ordrePlusieurs, select: "promotion_id,temoin" }),
    stock.toutes("messages", { promotion_id, select: "promotion_id,statut" }),
  ]);
  return { total, lignes: lignes.map(p => {
    const liste = p.audience_figee_le ? cibles.filter(c => c.promotion_id === p.id) : [], ms = messages.filter(m => m.promotion_id === p.id);
    return { ...p, cibles: compte(liste, c => !c.temoin), temoins: compte(liste, c => c.temoin),
      messages: { total: ms.length, a_valider: compte(ms, m => m.statut === "brouillon"),
        a_envoyer: compte(ms, m => ["valide", "programme", "en_cours"].includes(m.statut)), faits: compte(ms, m => m.statut === "envoye") } };
  }) };
}

function datePlanning(debut, n) {
  if (n >= 0) return ajouterJoursOuvres(debut, n);
  let date = debut;
  while (n < 0) {
    date = decaler(date, -1);
    if (estOuvre(date)) n++;
  }
  return date;
}

function preparerBrouillons(p, lignes, textes) {
  return lignes.map(({ canal, titre, corps, audience, taille, lien, date_prevue, heure_prevue, notes }) => {
    const texte = p.classe_contenu === "medicament" ? textes[canal]?.medicament : { titre, corps };
    if (!texte) throw erreurCrm(400, "Gabarit médicament indisponible sur ce canal.");
    return { statut: "brouillon", canal, date_prevue, reference_externe: null,
      heure_prevue: heure_prevue || "10:00", audience: p.temoin_pct > 0 && individuels.includes(canal) ? "cibles" : audience,
      taille: taille || null, lien: p.classe_contenu === "medicament" ? lienPromotion(p) : lienValide(lien) ?? "/", notes, ...texte };
  });
}

async function brouillons(p, lignes, { stock, u, b }) {
  const messages = [];
  for (const ligne of lignes)
    messages.push(await stock.creer("messages", { promotion_id: p.id, ...ligne }, u, b.action));
  return messages;
}

function lienPromotion(p) {
  if (p.classe_contenu === "medicament") return "/?cip=" + p.produits[0].cip;
  return p.menu_cle ? "/?menu=" + p.menu_cle : p.produits.length === 1 ? "/?cip=" + p.produits[0].cip : "/";
}

async function proposer(p, req) {
  const { modele } = valider(z.strictObject({ modele: code }), req.b.donnees);
  const { MODELES_PLANNING, TEXTES_CANAUX } = await contenus(req.deps);
  const { moteur } = await req.stock.reglagesMoteur();
  const planning = [...MODELES_PLANNING, ...moteur.planning.modeles].find(m => m.code === modele);
  if (!planning) throw erreurCrm(400, "Modèle inconnu.");
  const { etatCanaux } = await canaux(req.deps);
  const etat = await etatCanaux(req);
  const prets = new Set(etat.canaux.filter(c => c.pret).map(c => c.code));
  const lien = lienPromotion(p), creneaux = new Map();
  const cle = (canal, date, heure) => [canal, date, heure].join("|");
  // Les canaux cochés dans la promotion bornent le planning ; aucun coché = tous ceux du planning type.
  const choisis = p.canaux?.length ? new Set(p.canaux) : null;
  let dernier = p.fin;
  while (dernier > p.debut && !estOuvre(dernier)) dernier = decaler(dernier, -1);
  if (!estOuvre(dernier)) dernier = p.fin;
  for (const l of planning.lignes) {
    if ((l.canal === "site" && !p.menu_cle) || !prets.has(l.canal) || (choisis && !choisis.has(l.canal)) ||
      (p.classe_contenu === "medicament" && !TEXTES_CANAUX[l.canal]?.medicament)) continue;
    const date = datePlanning(p.debut, l.decalage);
    const date_prevue = date > p.fin ? dernier : date;
    const heure_prevue = l.heure ?? "10:00";
    const horaire = cle(l.canal, date_prevue, heure_prevue);
    if (creneaux.has(horaire)) continue;
    const texte = moteur.textes[l.canal]?.[p.type] ?? TEXTES_CANAUX[l.canal]?.[p.type] ?? { corps: "" };
    creneaux.set(horaire, { ...l, ...texte, lien, date_prevue, heure_prevue });
  }
  if (!creneaux.size) throw erreurCrm(409, "Aucun canal de ce planning n'est utilisable pour cette promotion.");
  // Réserver les correspondances exactes avant de compter les messages déplacés ou manuels.
  const restants = new Map();
  const messages = await req.stock.toutes("messages", { promotion_id: "eq." + p.id, select: "canal,statut,date_prevue,heure_prevue" });
  for (const m of messages) {
    if (["annule", "echec"].includes(m.statut)) continue;
    if (!creneaux.delete(cle(m.canal, m.date_prevue, m.heure_prevue)))
      restants.set(m.canal, (restants.get(m.canal) ?? 0) + 1);
  }
  const lignes = [];
  for (const l of creneaux.values()) {
    const n = restants.get(l.canal);
    if (n) restants.set(l.canal, n - 1);
    else lignes.push(l);
  }
  if (!lignes.length) throw erreurCrm(409, "Ce planning est déjà en place : aucun message à ajouter.");
  return { messages: await brouillons(p, preparerBrouillons(p, lignes, TEXTES_CANAUX), req) };
}

async function creerAvecMessages(p, lignes, req) {
  const donnees = await preparer(p, req);
  const messages = preparerBrouillons(donnees, lignes, (await contenus(req.deps)).TEXTES_CANAUX);
  const promotion = await req.stock.creer("promotions", { ...donnees, statut: "brouillon" }, req.u, req.b.action);
  return { promotion, messages: await brouillons(promotion, messages, req) };
}

async function dupliquer(p, req) {
  const { debut } = valider(z.strictObject({ debut: jour }), req.b.donnees);
  const jours = jourIndex(debut) - jourIndex(p.debut);
  const copie = Object.fromEntries(Object.keys(schemaPromotion.shape).map(k => [k, p[k]]));
  copie.produits = p.produits.map(({ id, cip, nom }) => ({ id, cip, nom }));
  const messages = await messagesDe(req.stock, p.id);
  return creerAvecMessages({ ...copie, debut, fin: decaler(p.fin, jours) },
    messages.filter(m => m.canal !== "site" || p.menu_cle)
      .map(m => ({ ...m, date_prevue: decaler(m.date_prevue, jours) })), req);
}

const reinitialiser = { statut: "brouillon", valide_par: null, valide_le: null, valide_empreinte: null,
  attestation_nom: null, attestation_le: null, reference_externe: null };

async function changer(p, req) {
  const { stock, u, b, deps, verbe } = req;
  const modification = verbe === "modifier";
  const jours = modification ? 0 : valider(z.strictObject({ jours: z.int().min(-36500).max(36500) }), b.donnees).jours;
  const data = modification ? await preparer(b.donnees, req) : { debut: decaler(p.debut, jours), fin: decaler(p.fin, jours) };
  const change = cle => Object.hasOwn(data, cle) && !isDeepStrictEqual(data[cle] ?? "", p[cle] ?? "");
  const reciblage = change("produits") || change("audience");
  if (!reciblage && !["nom", "type", "menu_cle", "accroche", "conditions", "debut", "fin"].some(change))
    return stock.modifier("promotions", p.id, b.version, data, u, b.action);

  const tous = await messagesDe(stock, p.id);
  if (tous.some(m => individuel(m) && m.statut === "en_cours"))
    throw erreurCrm(409, "Un message est en cours d'envoi : terminez-le ou dupliquez la promotion.");
  if (reciblage) {
    if (tous.some(m => individuel(m) && m.statut === "envoye"))
      throw erreurCrm(409, "Un message est déjà parti : dupliquez la promotion pour changer les produits ou les destinataires.");
    data.audience_figee_le = null;
    if (p.statut === "planifiee") data.statut = "brouillon";
  }

  const promotion = { ...p, ...data };
  const sansMenu = m => p.menu_cle && !promotion.menu_cle && m.canal === "site" && ["brouillon", "valide"].includes(m.statut);
  const messages = tous.filter(m => nonParti(m) && !sansMenu(m));
  const textes = promotion.classe_contenu === "medicament" ? (await contenus(deps)).TEXTES_CANAUX : null;
  if (textes && messages.some(m => !textes[m.canal]?.medicament)) throw erreurCrm(400, "Gabarit médicament indisponible sur ce canal.");
  const ancienLien = lienPromotion(p), lien = lienPromotion(promotion);
  const deplaces = [];
  await annulerAnnonces(messages, deps, u);
  await annuler(tous.filter(sansMenu), req, b.action);
  try {
    for (const m of messages) {
      const champs = { ...reinitialiser, ...textes?.[m.canal]?.medicament };
      if (jours) champs.date_prevue = decaler(m.date_prevue, jours);
      if (textes || (ancienLien !== lien && m.lien === ancienLien)) champs.lien = lien;
      if (promotion.temoin_pct > 0 && individuel(m)) champs.audience = "cibles";
      let ecrit;
      if (m.statut === "programme") {
        await stock.modifier("messages", m.id, m.version, { statut: "annule" }, u, b.action);
        const [copie] = preparerBrouillons(promotion, [{ ...m, ...champs }], textes);
        ecrit = await stock.creer("messages", { ...copie, promotion_id: p.id }, u, b.action);
      } else {
        ecrit = await stock.modifier("messages", m.id, m.version, champs, u, b.action);
      }
      if (jours) deplaces.push({ id: ecrit.id, version: ecrit.version, date_prevue: m.date_prevue });
    }
    return await stock.modifier("promotions", p.id, b.version, data, u, b.action);
  } catch (e) {
    let incomplet = false;
    for (const { id, version, date_prevue } of deplaces) {
      try { await stock.modifier("messages", id, version, { date_prevue }, u, b.action); }
      catch { incomplet = true; }
    }
    if (incomplet) throw erreurCrm(503, "Décalage incomplet. Rechargez la page et vérifiez les dates des messages.");
    throw e;
  }
}

async function executer(req) {
  const { stock, u, b, verbe, deps, maintenant } = req;
  if (!["lister", "produits"].includes(verbe)) valider(z.strictObject({}), b.filtres ?? {});
  if (!["creer", "modifier", "dupliquer", "decaler", "proposer", "cibler"].includes(verbe)) valider(z.strictObject({}), b.donnees ?? {});
  switch (verbe) {
    case "menus": return { menus: await menusDuSite(req) };
    case "lister": return lister(stock, b.filtres);
    case "candidats": return candidats(deps);
    case "produits": {
      const { recherche } = valider(z.strictObject({ recherche: z.string().trim().min(3) }), b.filtres);
      const catalogue = await source(deps, "produits");
      const prix = new Map();
      const menus = await menusDuSite(req).catch(() => []);
      for (const menu of menus.filter(m => m.etat === "en_ligne")) for (const x of menu.produits) {
        if (!x.cip || x.prix <= 0) continue;
        prix.set(x.cip, prix.has(x.cip) && prix.get(x.cip) !== x.prix ? null : x.prix);
      }
      const produits = Object.entries(catalogue).filter(([, p]) => p.cip.includes(recherche) ||
        p.nom.toLowerCase().includes(recherche.toLowerCase())).slice(0, 30).map(([id, p]) =>
        ({ ...produitPublic(id, p), prix: prix.get(p.cip) ?? null }));
      return { produits };
    }
    case "creer": return stock.creer("promotions", { ...await preparer(b.donnees, req), statut: "brouillon" }, u, b.action);
    case "suggerer": {
      const { promotionsSuggerees } = await contenus(deps);
      const { moteur } = await stock.reglagesMoteur();
      const idees = promotionsSuggerees((await candidats(deps)).candidats, { date: jourParis(maintenant()), prochainOuvre, textes: moteur.textes });
      const promotions = [];
      for (const idee of idees) promotions.push((await creerAvecMessages(idee.promotion, idee.messages, req)).promotion);
      return { promotions };
    }
  }
  const p = await stock.lire("promotions", b.id);
  if (!p) throw erreurCrm(404, "Promotion introuvable.");
  switch (verbe) {
    case "lire": {
      const menus = await menusDuSite(req);
      const menu = menus.find(m => m.cle === p.menu_cle) ?? null;
      const messages = await messagesDe(stock, p.id);
      const [mesure] = await stock.toutes("promotion_mesures", { promotion_id: "eq." + p.id, order: ordreMesures });
      const plannings_types = [];
      if (peut(u, "proposer", "promotions")) {
        const { MODELES_PLANNING } = await contenus(deps);
        const { moteur } = await stock.reglagesMoteur();
        for (const { code, nom, lignes } of [...MODELES_PLANNING, ...moteur.planning.modeles])
          plannings_types.push({ code, nom, lignes });
      }
      return { promotion: p, messages, menu, mesure: mesure?.mesure ?? null, plannings_types };
    }
    case "mesure": return lireMesure(stock, p.id);
    case "audience": {
      const { cibles, ...apercu } = await audiencePromotion(p, req);
      return { ...apercu, ciblees: compte(cibles, retenue), temoins: compte(cibles, c => c.temoin) };
    }
    case "dupliquer": return dupliquer(p, req);
  }
  if (b.version == null) throw erreurCrm(400, "Version manquante.");
  if (p.version !== b.version) throw erreurCrm(409, "Cette promotion a changé entre-temps. Rechargez la page.");
  if (verbe === "archiver") {
    const messages = await messagesDe(stock, p.id);
    if (messages.some(m => m.statut === "en_cours" || (m.statut === "envoye" && p.statut !== "terminee"))) throw erreurCrm(409, "Message déjà parti.");
    await annuler(messages, req, b.action);
    return stock.modifier("promotions", p.id, b.version, { statut: "archivee" }, u, b.action);
  }
  if (["terminee", "archivee"].includes(p.statut)) throw erreurCrm(409, "Cette promotion est terminée.");
  switch (verbe) {
    case "modifier":
    case "decaler": return changer(p, req);
    case "proposer": return proposer(p, req);
    case "cibler": {
      if (estApercuCrm(req.event)) throw erreurCrm(409, "Indisponible sur un aperçu : rien n'est envoyé ni calculé ici.");
      const { temoin_pct } = valider(z.strictObject({ temoin_pct: z.int().min(0).max(30) }), b.donnees);
      const messages = (await messagesDe(stock, p.id)).filter(individuel);
      if (messages.some(m => ["valide", "programme", "en_cours", "envoye"].includes(m.statut)))
        throw erreurCrm(409, "Un message est déjà validé ou parti : dupliquez la promotion.");
      const { cibles } = await audiencePromotion({ ...p, audience_figee_le: null, temoin_pct }, req);
      if (!cibles.some(retenue)) throw erreurCrm(400, "Aucune pharmacie à cibler.");
      if (temoin_pct > 0) for (const m of messages) {
        if (m.statut === "brouillon" && m.audience !== "cibles")
          await stock.modifier("messages", m.id, m.version, { audience: "cibles" }, u, b.action);
      }
      const modifiee = await stock.modifier("promotions", p.id, b.version, { temoin_pct }, u, b.action);
      const figee = await stock.figerAudience(p.id, modifiee.version, cibles, u, b.action);
      if (figee.statut !== "brouillon") return figee;
      // La nuit rattrape le statut si la liste a déjà été arrêtée.
      try { return await stock.modifier("promotions", p.id, figee.version, { statut: "planifiee" }, u, b.action); }
      catch { return figee; }
    }
    default: throw erreurCrm(400, "Action inconnue.");
  }
}

function sansAdressesEnvoi(valeur) {
  if (Array.isArray(valeur)) return valeur.map(sansAdressesEnvoi);
  if (!valeur || typeof valeur !== "object") return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([k, v]) => [k,
    ["valide_par", "envoye_par"].includes(k) ? null : sansAdressesEnvoi(v)]));
}

export async function traiter(req) {
  // Script SQL non joué : les lectures le disent, les écritures sont refusées (comme les plans et les objectifs).
  if (!await req.stock.schemaLot()) {
    if (["lister", "lire", "menus", "candidats"].includes(req.verbe)) return { donnees: { schema: false } };
    throw erreurCrm(409, "Cette action nécessite la mise à jour du CRM.");
  }
  return { donnees: sansAdressesEnvoi(await executer(req)) };
}
