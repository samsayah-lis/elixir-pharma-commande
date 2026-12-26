import { z } from "zod";
import { departement, normaliserTelephone, uuid, valider, version } from "./_crm-regles.js";
import { TERRITOIRE_ANNUAIRE } from "./_crm-annuaire.js";
import { jourIndex } from "./_crm-ml.js";
import { jourParis } from "./_crm-calendrier.js";
import { erreurCrm } from "./_crm-stock.js";

const champs = ["name", "cip", "ref", "zip", "city", "street", "street2", "phone", "mobile", "active",
  "commercial_partner_id", "create_date", "user_id", "x_studio_tourne"];
const texte = v => String(v || "").trim() || null;
const telephone = v => {
  const numero = normaliserTelephone(texte(v) || "");
  return /^\+[1-9]\d{7,14}$/.test(numero) ? numero : null;
};

export function inscriteACreer(fiche, aujourdhui) {
  if (fiche.etat !== "eligible" || fiche.premiere_facture || !fiche.inscrit_le) return false;
  const age = jourIndex(aujourdhui) - jourIndex(fiche.inscrit_le);
  return age >= 0 && age <= 180 && (!fiche.departement || TERRITOIRE_ANNUAIRE.includes(fiche.departement));
}

export async function lireFiches({ ex, connus, verifierDelai = () => {} }) {
  async function lire(modele, methode, args, options = {}) {
    verifierDelai();
    const lignes = await ex(modele, methode, args, {
      ...options, context: { allowed_company_ids: [2], lang: "fr_FR", ...options.context },
    }, { timeoutMs: 20000 });
    verifierDelai();
    if (!Array.isArray(lignes)) throw new Error();
    return lignes;
  }
  try {
    const partenaires = new Map();
    for (const [domaine, context] of [
      [[["cip", "!=", false], ["active", "=", true]], {}],
      [[["id", "in", [...connus]]], { active_test: false }],
    ]) {
      for (let offset = 0; ; offset += 800) {
        const page = await lire("res.partner", "search_read", [domaine, champs], { context, offset, limit: 800, order: "id" });
        for (const p of page) if (p.id && (context.active_test === false || !p.commercial_partner_id || p.commercial_partner_id[0] === p.id)) partenaires.set(p.id, p);
        if (page.length < 800) break;
      }
    }
    if (!partenaires.size) return { ok: false, fiches: [], lues: 0, code: "odoo_douteux" };
    const personnes = [...partenaires.values()], commerciaux = new Map(), premieres = new Map();
    const ids = [...new Set(personnes.map(p => p.user_id?.[0]).filter(Boolean))];
    let commerciauxLus = true;
    if (ids.length) {
      try {
        for (const u of await lire("res.users", "read", [ids, ["login", "email", "active"]])) {
          const adresse = [u.email, u.login].map(texte).find(v => v && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v));
          if (u.active && adresse) commerciaux.set(u.id, adresse.toLowerCase());
        }
      } catch { verifierDelai(); commerciauxLus = false; }
    }
    const domaine = [["company_id", "=", 2], ["state", "=", "posted"], ["move_type", "in", ["out_invoice", "out_refund"]]];
    for (const f of await lire("account.move", "read_group", [domaine, ["partner_id", "invoice_date:min"], ["partner_id"]], { lazy: false }))
      if (f.partner_id && f.invoice_date) premieres.set(f.partner_id[0], f.invoice_date);
    const fiches = personnes.map(p => {
      const cp = /^\d{5}$/.test(p.zip) ? p.zip : null;
      return {
        odoo_id: p.id, nom: texte(p.name), cip: texte(p.cip), ref: texte(p.ref),
        adresse: [p.street, p.street2].filter(Boolean).join("\n") || null, code_postal: cp, ville: texte(p.city),
        departement: departement(cp), telephone: telephone(p.phone), mobile: telephone(p.mobile), active: !!p.active,
        inscrit_le: p.create_date ? jourParis(p.create_date.includes("T") ? p.create_date : p.create_date.replace(" ", "T") + "Z") : null,
        tournee: p.x_studio_tourne === 0 ? "0" : texte(p.x_studio_tourne),
        commercial_odoo_email: commerciaux.get(p.user_id?.[0]) ?? null, premiere_facture: premieres.get(p.id) ?? null,
      };
    });
    return { ok: true, fiches, lues: fiches.length, commerciaux: commerciauxLus };
  } catch {
    verifierDelai();
    return { ok: false, fiches: [], lues: 0, code: "odoo_indisponible" };
  }
}

export function classerFiches(fiches, { comptes, precedent, aujourdhui }) {
  const rendues = new Map(fiches.map(f => [f.odoo_id, f])), resultat = new Map();
  for (const { odoo_id: id } of comptes.values()) {
    if (!id) continue;
    const fiche = rendues.get(id);
    if (fiche?.active && /^2\d{6}$/.test(fiche.cip)) {
      resultat.set(id, { etat: "eligible", depuis: null, confirme: false });
      continue;
    }
    const depuis = precedent[id]?.[fiche ? "sans_cip_depuis" : "absente_depuis"] || aujourdhui;
    const confirme = depuis < aujourdhui;
    resultat.set(id, { etat: fiche ? "bloquee" : confirme ? "disparue" : "inconnu", depuis, confirme });
  }
  return resultat;
}

export function tableFusion(comptes) {
  const index = new Map(Array.from(comptes.values(), c => [c.id, c])), fusion = new Map();
  for (const c of index.values()) {
    if (!c.odoo_id || !c.fusion_vers) continue;
    let cible = c;
    for (let i = 0; i < 5 && cible?.fusion_vers; i++) cible = index.get(cible.fusion_vers);
    if (cible?.odoo_id && !cible.fusion_vers) fusion.set(c.odoo_id, cible.odoo_id);
  }
  return fusion;
}

const vide = z.strictObject({});
export async function traiter({ verbe, b, stock, deps, maintenant, u }) {
  if (!["effacer_communications", "fusionner", "defusionner"].includes(verbe)) throw erreurCrm(400, "Action inconnue.");
  const id = valider(uuid, b.id);
  valider(vide, b.filtres ?? {});
  const effacer = verbe === "effacer_communications";
  const schema = effacer ? z.strictObject({ confirmation: z.literal("EFFACER") })
    : verbe === "fusionner" ? z.strictObject({ vers: uuid }) : vide;
  const { vers } = valider(schema, b.donnees ?? {});
  if (!effacer) valider(version, b.version);
  if (!await stock.schemaLot()) throw erreurCrm(503, "Mise à jour du CRM requise.");
  const compte = await stock.lire("comptes", id);
  if (!compte) throw erreurCrm(404, "Compte introuvable.");
  if (effacer) {
    if (!compte.archive) throw erreurCrm(409, "Archivez d'abord le compte.");
    const bilan = await stock.effacerCommunications(id, u, b.action);
    if (!compte.odoo_id) return { donnees: { ...bilan, series: "aucune" } };
    try {
      const module = deps.modules?.series ?? await import("./_crm-series.js");
      if (!await module.creerSeriesCrm(deps).noterEffacement([compte.odoo_id])) throw new Error();
    } catch { throw erreurCrm(503, "Effacement incomplet : réessayez."); }
    return { donnees: { ...bilan, series: "a_la_prochaine_nuit" } };
  }
  if (vers) {
    if (compte.version !== b.version) throw erreurCrm(409, "Conflit de version : rechargez l'enregistrement.");
    let cible = vers, principal;
    for (let i = 0; cible; i++) {
      if (i >= 5 || cible === id) throw erreurCrm(400, "Chaîne de fusion invalide.");
      principal = await stock.lire("comptes", cible);
      if (!compte.odoo_id || !principal?.odoo_id || principal.archive) throw erreurCrm(400, "Fusion impossible.");
      cible = principal.fusion_vers;
    }
    const refus = await stock.toutes("oppositions", { compte_id: "eq." + id, leve_le: "is.null" });
    for (const r of refus) {
      const cibleRefus = { compte_id: principal.id, canal: r.canal };
      const date = jourParis(r.created_at).split("-").reverse().join("/");
      const motif = ["Repris de la fiche fusionnée, refus du " + date + " (" + r.source + ")", r.motif].filter(Boolean).join(" — ");
      await stock.enregistrerOpposition({ ...cibleRefus, empreinte: r.empreinte, source: r.source, motif,
        auteur_email: r.auteur_email }, u, b.action);
      if (r.canal === "tous") {
        const plans = deps.modules?.plans ?? await import("./_crm-plans.js");
        await plans.apresOpposition(cibleRefus, { stock, deps, maintenant, u });
      }
    }
  }
  const donnees = await stock.modifier("comptes", id, b.version, { fusion_vers: vers ?? null }, u, b.action);
  if (vers) {
    const plans = deps.modules?.plans ?? await import("./_crm-plans.js");
    await plans.sortirCompte({ compte_id: id, motif_sortie: "fusion" }, { stock, deps, maintenant, u });
  }
  return { donnees };
}
