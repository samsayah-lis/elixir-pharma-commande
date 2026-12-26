import { jourParis } from "../../netlify/functions/_crm-calendrier.js";
import { jourIndex, dateDe } from "../../netlify/functions/_crm-ml.js";
import { creerStockCrm } from "../../netlify/functions/_crm-stock.js";
import { creerSeriesCrm } from "../../netlify/functions/_crm-series.js";
import { lireFactures } from "../../netlify/functions/crm-indicateurs-background.js";
import { creerHandlerMoteur } from "../../netlify/functions/crm-moteur-background.js";

export async function appeler(repondre, action, parametres = {}) {
  const r = await repondre({ fn: "crm", entetes: { authorization: "Bearer crm-banc-admin" },
    corps: { action, ...parametres } });
  if (![200, 202].includes(r.statut)) throw new Error(action + " " + r.statut + " " + r.texte);
  return JSON.parse(r.texte).donnees;
}

export async function passage(banc, corps = { mode: "nuit" }) {
  const r = await creerHandlerMoteur(banc.deps)({ httpMethod: "POST",
    headers: { "x-cron-secret": banc.deps.cronSecret }, body: JSON.stringify(corps) });
  if (r.statusCode !== 200) throw new Error("Passage du moteur : " + r.body);
  return JSON.parse(r.body);
}

const ages = { 9: 12, 10: 48, 11: 112, 12: 240, 15: 20 };

function quantite(id, age) {
  if (ages[id]) return 0;
  if (id === 6) return age === 75 ? 5 : 0;
  if (id === 7 && age > 28) return 0;
  if (id === 8) return age <= 100 && age % 16 === 0 ? 8 : 0;
  if (id === 13 && age >= 4 && age < 18) return 0;
  if (id === 4 && age < 38) return 0;
  if (id === 5 && age < 145) return 0;
  // Sorties échelonnées pour entraîner le modèle et dépasser trente entrées à la première vague.
  if (id >= 30 && (age < 145 + (id % 10) * 12 || age > 380 + (id % 17) * 23)) return 0;
  if (age % 2 !== 0) return 0;
  if (id === 2 && age < 30) return 20;
  if (id === 3 && age < 30) return 6;
  return id <= 18 ? 32 : 12 + id % 28;
}

async function publier(banc, debut, fin) {
  const series = creerSeriesCrm(banc.deps);
  const donnees = await lireFactures({ debut, fin, ex: banc.deps.odoo });
  const connus = new Set(banc.tables.crm_comptes.map(c => c.odoo_id));
  const fenetre = series.lignesDepuisNuit(donnees, { connus });
  const r = await series.enregistrerFenetre(fenetre, { debut, fin });
  if (!r.ok) throw new Error(r.code);
}

export async function nuitSuivante(banc, jours = 1) {
  const horloge = banc.deps.maintenant();
  const debut = jourParis(horloge);
  horloge.setUTCDate(horloge.getUTCDate() + jours);
  const fin = dateDe(jourIndex(jourParis(horloge)) - 1);
  const lignes = banc.odoo.lignesFacture;
  const dernieres = new Map(lignes.map(l => [l.partner_id[0], l]));
  for (let j = jourIndex(debut); j <= jourIndex(fin); j++) {
    for (const [id, l] of dernieres) {
      if (j - jourIndex(l.date) !== (id === 8 ? 16 : 2)) continue;
      const numero = lignes.length + 1;
      const vente = { ...l, date: dateDe(j), id: numero, move_id: [numero] };
      lignes.push(vente);
      dernieres.set(id, vente);
    }
  }
  await publier(banc, debut, fin);
  return passage(banc);
}

export async function jouerMoteur(banc, { date }) {
  const { tables, odoo, deps, repondre } = banc;
  if (!await creerStockCrm(deps).schemaLot()) return passage(banc);
  const jour = jourParis(date), t = jourIndex(jour) - 1;
  const premier = new Date(dateDe(t).slice(0, 7) + "-01T00:00:00Z");
  premier.setUTCMonth(premier.getUTCMonth() - 25);
  const debut = premier.toISOString().slice(0, 10);
  odoo.taxes[0].amount = 20;
  const modele = odoo.lignesFacture[0];
  odoo.lignesFacture = [];
  odoo.produits = Array.from({ length: 8 }, (_, i) => {
    const numero = String(i + 1).padStart(2, "0"), cip = "29900" + numero;
    return { ...odoo.produits[0], id: i + 1, name: "Produit fictif " + numero, barcode: cip, default_code: cip };
  });
  let graine = 1741;
  for (const p of odoo.partenaires) {
    const { id } = p, compte = tables.crm_comptes[id - 1];
    if (id === 14) p.active = false;
    if (id === 15) p.cip = odoo.partenaires[0].cip;
    if (id === 17) p.zip = "69000";
    if (id === 18) p.mobile = false;
    p.street = compte.adresse;
    p.create_date = dateDe(t - (ages[id] ?? (id === 7 ? 35 : id === 8 ? 110 : 850))) + " 09:00:00";
    Object.assign(compte, { odoo_id: id, cip: p.cip, code_postal: p.zip, departement: p.zip.slice(0, 2),
      statut: ages[id] ? "prospect" : "client", source: "odoo" });
    for (let j = jourIndex(debut); j <= t; j++) {
      const q = quantite(id, t - j);
      if (!q) continue;
      graine = graine * 16807 % 2147483647;
      const produit = odoo.produits[graine % 8], numero = odoo.lignesFacture.length + 1;
      odoo.lignesFacture.push({ ...modele, id: numero, move_id: [numero], date: dateDe(j),
        partner_id: p.commercial_partner_id, product_id: [produit.id, produit.name], quantity: q, price_subtotal: q * 10 });
    }
  }
  await publier(banc, debut, dateDe(t));
  const reprise = await creerSeriesCrm(deps).ecrireEtat("reprise", { ancre: dateDe(t), total: 13,
    fenetres_faites: Array.from({ length: 13 }, (_, i) => i), terminee: true, lancee_le: jour,
    tentatives: 0, derniere_avancee: new Date(date).toISOString(), sauts: 0 });
  if (!reprise) throw new Error("Reprise fictive non enregistrée");
  await appeler(repondre, "oppositions.creer", { donnees: { compte_id: tables.crm_comptes[15].id,
    canal: "tous", motif: "Demande fictive" } });
  await passage(banc, { mode: "nuit", apres_reprise: true });
  await appeler(repondre, "promotions.creer", { donnees: {
    nom: "Sélection fictive du mois", type: "offre_prix", menu_cle: "promo_1",
    produits: [{ id: 1, cip: "2990001", nom: "Produit fictif 01" }], debut: jour, fin: dateDe(t + 15),
    canaux: ["site", "whatsapp_groupe", "push", "email", "whatsapp", "telephone", "visite", "colis"],
    responsable_email: banc.utilisateurs.admin.email, notes: "",
    audience: { taille: 20, exclusions: { plan_perdue: true, plan_decrochage: true, refus_recent: true, inscrites: true },
      inclure_acheteuses: true, departements: [] },
  } });
}

export async function demarrerPlan(banc, code) {
  for (const { id, version, capacite_jour } of banc.tables.crm_equipe) {
    if (capacite_jour) continue;
    await appeler(banc.repondre, "equipe.enregistrer", { id, version, donnees: { capacite_jour: 20 } });
  }
  const plan = await appeler(banc.repondre, "plans.enregistrer", { donnees: {
    code, responsable_email: banc.utilisateurs.admin.email, relus: true,
  } });
  return appeler(banc.repondre, "plans.demarrer", { version: plan.version, donnees: { code, temoin_pct: 0 } });
}
