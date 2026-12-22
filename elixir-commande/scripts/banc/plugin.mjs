import { repondreGp, reglerGp } from "./gp-banc.mjs";
import { repondreCrm } from "./crm-banc.mjs";
// ── Banc d'essai local : plugin Vite, actif seulement en développement (« npm run dev ») ──
// Répond lui-même à /.netlify/functions/* : rien n'est jamais relayé vers la production.
//  • GET  : données figées de dev-fixtures/get/ (npm run banc:capture), sinon données calculées à partir
//           d'elles (recherche locale, « Mes commandes » et suggestions de la pharmacie du banc), sinon 404.
//           Page d'accueil (accueil-offres) : dev-fixtures/accueil-offres.json (scripts/banc/fixture-accueil.mjs) ;
//           ?verifier=cip,cip (éditeur des mises en avant) : règle du serveur (_accueil-vedettes.js) sur les données figées.
//  • autres méthodes : réponse « succès » (src/dev/reponses-fictives.js, ou dev-fixtures/post/<fn>[.<action>].json
//           si présent) ; le corps reçu est journalisé dans dev-fixtures/_envois/<jour>/ (jetons jamais écrits).
//  • Assistant Elixir (fonctions chat et chat-fichier) : réponses écrites d'avance (src/dev/reponses-fictives.js, cas
//           « chat »), attente de la réponse rejouée (GET ?tour=, étape puis réponse), PDF et Excel d'essai ; « #401 »,
//           « #409 », « #429 », « #503 » ou « #erreur » dans un message essaient les écrans d'erreur.
//  • product-upload-image (photo de l'admin : catalogue, « Ajouter une photo » de l'accueil) : la photo reçue est rangée
//           dans dev-fixtures/_photos/ (jamais Supabase) et servie par le banc à /banc-photos/elixir-images/products/<clé>.<ext>,
//           avec le même en-tête de cache que le Storage (relevé le 20/10/2026 : « no-cache », revalidée à chaque
//           affichage ; l'anti-cache ?v= reste vérifiable ici). Mises en avant : cette
//           adresse locale n'est pas en https, la règle des mises en avant la refuse à la publication (aperçu seulement).
//           Stockage privé simulé (incident du 20/10/2026 : bucket elixir-images privé, toute adresse publique répondait
//           400 « Bucket not found ») : BANC_PHOTOS=prive au lancement, ou à chaud /banc-photos/_stockage?prive=1 (0 pour
//           revenir au stockage public ; sans paramètre : état actuel). Les photos restent rangées, seules leurs adresses
//           répondent 400 (code NoSuchBucket, comme le Storage) : l'admin doit refuser « ✓ Photo ajoutée » et dire
//           « stockage pas public », l'accueil retomber sur l'absence de photo. Fichier absent : 400 code NoSuchKey.
//  • config-get (POST de l'admin : affichage, menus promo, mises en avant) : la valeur publiée est gardée en mémoire et
//           relue par les GET suivants jusqu'au redémarrage du banc (le site voit ce que l'admin publie, comme en ligne ;
//           jamais de 409 ici), sans toucher aux données figées.
//  • Notifications de l'appli (push-abonnement, push-admin) : GET → clé « BANC-FICTIVE » (navigateur simulé côté page,
//           src/notifications/banc.js, ?banc_push=<scénario>) ; appareils, réglages et annonces gardés en mémoire jusqu'au
//           redémarrage, deux appareils d'exemple pour la pharmacie du banc ; rien n'est envoyé. BANC_PUSH=reconnexion :
//           statut et actions répondent 401 (écran « Se reconnecter » du panneau).
//  • peremption (« Odoo facture la remise », docs/peremption-odoo.md) : VRAI code de peremption.js et _peremption.js sur
//           un faux Odoo et un faux Supabase en mémoire (scripts/banc/peremption-banc.mjs, relevé Odoo du 20/10/2026) ;
//           odoo-catalog?expiry_months=4 et la carte Péremption de l'accueil suivent ce monde (prix du site à jour).
//           BANC_PEREMPTION_MODE, BANC_PEREMPTION_ECRITURE=1, BANC_PEREMPTION_ESSAI=1 : voir peremption-banc.mjs.
//  • contingentement (pastille de la ligne d'article, docs/contingentement-ligne.md) : quota-liste et quota-status répondus
//           avec les vraies périodes de _quota.js sur des règles d'EXEMPLE (produits non contingentés en réel, quantités
//           inventées) ; commandes du banc comptées ; BANC_QUOTA=normal|atteint|panne|dispense|off|accueil, ou à chaud
//           /banc-quota?mode=…&retard=<ms> : voir quota-banc.mjs.
//  • sections du catalogue (admin, onglet ✏️ Modifier : ajout et retrait de produits) : products-upsert écrit en mémoire
//           (jusqu'au redémarrage), products-get relit ces produits, products-sections est le VRAI code (lecture seule) sur
//           un faux Supabase : voir sections-banc.mjs.
//  • API des pharmacies (api-compte, api-admin, et /api/v1/* comme la règle de public/_redirects) : VRAI code sur un faux
//           PostgREST en mémoire, pharmacie du banc avec un accès ouvert d'avance : voir api-banc.mjs.
// Variables : BANC=0 (désactive), BANC_AUTH=legacy|otp (mode d'identification), BANC_LATENCE=<ms>, BANC_PHOTOS=prive,
// BANC_JOURNAL=<nom> (dossier du journal des envois, sinon la date du jour), BANC_CHAT=reconnexion (session sans jeton
// valide, assistant ouvert à toutes les pharmacies : « etat » répond reconnexion + ouvert, l'ouverture 401 : encart
// « Me reconnecter »).
import { preparer, chercher } from "../../netlify/functions/_recherche.js";
import { messageRecherche } from "../../netlify/functions/odoo-catalog.js";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { porteDemo } from "../../netlify/functions/_demo-porte.js";
import { estAdresseRelecture } from "../../src/demo/actif.js";
import { basename, resolve } from "node:path";
import { DOSSIER_FIXTURES, DOSSIER_GET, DOSSIER_POST, DOSSIER_ENVOIS, decoupe, nomFixture } from "./commun.mjs";
import { reponseFictive, FICHIERS_FICTIFS, accueilFictif, BONS_FICTIFS, idBonFictif } from "../../src/dev/reponses-fictives.js";
import { mesCommandesBanc } from "./mes-commandes-banc.mjs";
import { contexteMenus } from "../../netlify/functions/_accueil-selection.js";
import { cipsAVerifier, verification } from "../../netlify/functions/_accueil-vedettes.js";
import { categoriesAffichees, filtrerCategories, verifierReglages, fusionnerReglages, CATEGORIES_DEFAUT, verifierMessage, verifierProgrammation, estTransactionnel,
  categorieDuType, TYPES_MESSAGE } from "../../src/notifications/regles.js";
import { verifierModele } from "../../src/notifications/modeles.js";
import { lirePeremption, evaluerOutil, oublierMemo } from "../../netlify/functions/_accueil-outils.js";
import { mondePeremption, repondrePeremption, cataloguePeremption } from "./peremption-banc.mjs";
import { repondreSections } from "./sections-banc.mjs";
import { repondreQuota, modeQuota, razQuota, retardQuota } from "./quota-banc.mjs";
import { repondreApi } from "./api-banc.mjs";

// Variables propres au banc : aucune variable de production, aucun envoi natif réel.
const depsDemo = {
  env: { DEMO_OUVERT: "1", DEMO_CODE_APPLE: "111111", DEMO_CODE_GOOGLE: "222222", DEMO_JETON_SECRET: randomBytes(32).toString("base64url") },
  hoteAutorise: () => true, essais: new Map(), journal: () => {},
  natif: async () => ({ ok: true }),
  limite: { memoire: () => 0, durable: async () => ({ refus: null }) },
};
// Le handler importe un minuteur serveur : ne pas le charger lors de vite build.
let handlerDemo;
async function demoBanc(event) {
  handlerDemo ||= import("../../netlify/functions/demo.js").then(m => m.creerHandler(depsDemo));
  return (await handlerDemo)(event);
}

// Photos envoyées à product-upload-image sur le banc (hors git, comme toutes les données du banc)
const DOSSIER_PHOTOS = resolve(DOSSIER_FIXTURES, "_photos", "products");
const TYPES_PHOTO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Pharmacie du banc (identité renvoyée à l'identification) ; remplaçable par dev-fixtures/pharmacie.json
const PHARMACIE_BANC = { name: "PHARMACIE DU BANC D'ESSAI", cip: "9999999", email: "" };

// ── lecture des données figées (gardées en mémoire tant que le fichier ne change pas) ──
const cache = new Map();
function litJson(fichier) {
  if (!existsSync(fichier)) return undefined;
  const t = statSync(fichier).mtimeMs;
  const c = cache.get(fichier);
  if (c && c.t === t) return c.v;
  const v = JSON.parse(readFileSync(fichier, "utf8"));
  cache.set(fichier, { t, v });
  return v;
}
const fige = (chemin) => litJson(resolve(DOSSIER_GET, nomFixture(chemin)));
const pharmacieBanc = () => ({ ...PHARMACIE_BANC, ...(litJson(resolve(DOSSIER_GET, "../pharmacie.json")) || {}) });
const produits = () => fige("products-get")?.products || [];
const stocks = () => fige("stock-get")?.stocks || {};

// Catalogue Odoo pour la recherche locale : résultats de recherche capturés + catalogue curaté
function catalogueLocal() {
  const parCip = new Map();
  const st = stocks();
  for (const p of produits()) if (p.cip) parCip.set(p.cip, {
    cip: p.cip, barcode: p.cip, name: p.name, list_price: p.pv ?? null, discounted_price: p.pn ?? null,
    discount_pct: p.pct ?? null, price_tiers: p.price_tiers || null, in_stock: st[p.cip] ? st[p.cip].dispo > 0 : true,
    available: st[p.cip]?.stock ?? null, earliest_expiry: null,
  });
  const fichiers = Object.values(litJson(resolve(DOSSIER_GET, "../_capture.json"))?.entrees || {}).map(e => e.fichier);
  for (const f of fichiers) if (f.startsWith("odoo-catalog__")) for (const p of litJson(resolve(DOSSIER_GET, f))?.products || []) if (p.cip) parCip.set(p.cip, p);
  return [...parCip.values()];
}

// Commandes enregistrées sur le banc depuis son démarrage (pour « Mes commandes »)
const commandesDuBanc = [];
// Configurations publiées par l'admin sur le banc depuis son démarrage : clé → { value, updated_at }
const configsDuBanc = new Map();

// Échantillon stable de produits (avec prix) d'une ou plusieurs sections
const echantillon = (sections, n, decalage = 0) => produits().filter(p => sections.includes(p.section) && p.pn != null).slice(decalage, decalage + n);

function commandesFictives(cip) {
  const jour = 86400e3, maintenant = Date.now();
  const ligne = (p, q) => ({ cip: p.cip, name: p.name, qty: q, pn: p.pn, total: Math.round(p.pn * q * 100) / 100 });
  const commande = (n, il_y_a, lignes, extra = {}) => ({
    id: 1700000000000 + n, date: new Date(maintenant - il_y_a * jour).toISOString(), pharmacyName: pharmacieBanc().name,
    pharmacyCip: cip, isClient: true, items: lignes, totalHt: Math.round(lignes.reduce((t, l) => t + l.total, 0) * 100) / 100,
    nbLignes: lignes.length, processed: true, source: "catalogue", ...extra,
  });
  return [
    ...commandesDuBanc.filter(o => !o.pharmacyCip || o.pharmacyCip === cip).slice().reverse(),
    commande(3, 2, echantillon(["otc"], 4, 10).map((p, i) => ligne(p, 6 * (i + 1))), { processed: false }),
    commande(2, 9, echantillon(["expert", "stratege"], 3).map((p, i) => ligne(p, i + 1))),
    commande(1, 23, echantillon(["master", "molnlycke"], 5).map(p => ligne(p, 12))),
  ];
}

// Admin, onglet Commandes : BANC_COMMANDES=<n> fabrique n commandes d'exemple (pharmacies d'exemple, produits du banc,
// tirage fixe : mêmes commandes à chaque lancement) pour essayer l'écran avec du volume. Environ 1 sur 12 en attente,
// 1 sur 40 partielle, quelques saisies Elixir ; aucune donnée réelle. Gardées en mémoire : « Traiter » ne les modifie pas.
let commandesAdmin = null;
function commandesAdminFictives() {
  const n = Math.min(2000, Math.max(0, parseInt(process.env.BANC_COMMANDES || "0", 10) || 0));
  if (!n) return [];
  if (commandesAdmin) return commandesAdmin;
  const produits = echantillon(["otc", "expert", "stratege", "master"], 60), heure = 3600e3, maintenant = Date.now();
  let graine = 20261213;
  const alea = () => (graine = (graine * 1103515245 + 12345) % 2147483648) / 2147483648;
  commandesAdmin = Array.from({ length: n }, (_, k) => {
    const [name, cip] = PHARMACIES_EXEMPLE[Math.floor(alea() * PHARMACIES_EXEMPLE.length)];
    const attente = k % 12 === 0 && k < 240, partielle = k % 40 === 5 && k < 240;
    const date = new Date(maintenant - k * 1.7 * heure - alea() * heure).toISOString();
    const items = Array.from({ length: 1 + Math.floor(alea() * 9) }, (_, i) => {
      const p = produits[Math.floor(alea() * produits.length)], qty = 1 + Math.floor(alea() * 12);
      return { cip: p.cip, name: p.name, qty, pn: p.pn, total: Math.round(p.pn * qty * 100) / 100,
        ...(partielle && i === 0 ? { synced_at: date, synced_ref: `BANC-${k}` } : {}) };
    });
    return { id: 1690000000000 + (n - k), date, pharmacyName: name, pharmacyCip: cip, pharmacyEmail: `officine${k % 97}@exemple.fr`, isClient: true,
      items, nbLignes: items.length, totalHt: Math.round(items.reduce((t, l) => t + l.total, 0) * 100) / 100,
      processed: !attente && !partielle, source: k % 25 === 3 ? "api" : "catalogue", ...(k % 30 === 7 ? { enteredBy: "equipe@exemple.fr" } : {}) };
  });
  return commandesAdmin;
}

// GET sans donnée figée exacte : réponses calculées
function getCalcule(fn, q) {
  const banc = pharmacieBanc();
  switch (fn) {
    case "products-get": return { products: [] };
    case "config-get": return { key: q.key, value: null };
    case "campaign-get": return [];
    case "stock-get": {
      if (!q.cips) return { stocks: {}, updatedAt: null };
      const st = stocks(), out = {};
      for (const c of q.cips.split(",")) if (st[c]) out[c] = st[c];
      return { stocks: out, updatedAt: fige("stock-get")?.updatedAt || null };
    }
    case "odoo-catalog": {
      if (q.count === "1") { const c = catalogueLocal(); return { total: c.length, in_stock: c.filter(p => p.in_stock).length, updated_at: null }; }
      if (q.expiry_months) return { products: [], total: 0 };
      const terme = String(q.q || "").trim().toLowerCase();
      if (terme.length < 2) return { products: [], total: 0 };
      const limite = Math.min(parseInt(q.limit) || 50, 200);
      // même moteur que la production (netlify/functions/_recherche.js), sur le catalogue figé du banc
      const r = chercher(catalogueLocal().filter(p => q.sans_prix === "1" || Number(p.list_price) > 0).map(preparer), String(q.q || ""), { limite, stockSeul: q.stock_only === "1" });
      const message = messageRecherche(r);
      return { products: r.produits, total: r.total, ...(message ? { message } : {}), ...(r.note ? { note: r.note } : {}),
        ...(r.correction ? { correction: r.correction } : {}), ...(r.introuvables?.length ? { introuvables: r.introuvables } : {}) };
    }
    // tableau de bord de l'admin (onglet « Aujourd'hui ») : recherches et prévisions d'EXEMPLE, aucune donnée réelle
    case "search-track":
      if (q.zero_results) return { zero_results: [["creme mains karite", 9], ["brosse a dents bambou", 6], ["tire-lait manuel", 4], ["gel douche surgras 1l", 3]].map(([query, count]) => ({ query, count })) };
      if (q.trending) return { trending: [["doliprane", 41, 12], ["serum physiologique", 33, 8], ["masque ffp2", 21, 4], ["biseptine", 17, 3]].map(([query, count, avg_results]) => ({ query, count, avg_results })) };
      return undefined;
    case "ml-recommend": {
      if (q.mode === "calcul") {
        if (!calculMlBanc) return { calcul: null };
        if (calculMlBanc.lectures++ === 0) return { calcul: { etat: "en_cours", debut: calculMlBanc.debut } };
        return { calcul: { etat: "termine", debut: calculMlBanc.debut, fin: new Date().toISOString(), duree_ms: 3000,
          resultat: { success: true, commandes_lues: 120, derniere_commande: calculMlBanc.debut,
            associations: { computed: 12 }, patterns: { computed: 30 }, ruptures: { computed: 7, source: "odoo" }, segments: { computed: 8, source: "odoo" } } } };
      }
      if (q.mode === "ruptures") return { predictions: echantillon(["otc"], 7, 20).map((p, i) => ({ cip: p.cip, name: p.name, ...(i % 3 === 2 ? {} : { odoo_tmpl_id: 9000 + i }), stock: [0, 0, 0, 30, 18, 60, 45][i],
        velocity: [3.2, 2.1, 2.4, 3.5, 1.6, 4.4, 3.1][i], days_before_rupture: [0, 0, 0, 7, 11, 14, 14][i], level: i < 3 ? "rupture" : i === 3 ? "critical" : "warning",
        order_count: 30 - i * 3, list_price: p.pv || p.pn, updated_at: new Date(Date.now() - 26 * 3600e3).toISOString() })) };
      if (q.mode === "segments") return { segments: PHARMACIES_EXEMPLE.map(([name, cip], i) => ({ pharmacy_cip: cip, pharmacy_name: name,
        segment: ["regulier", "dormant", "gros_generaliste", "parapharmacie", "nouveau"][i % 5], score: 90 - i * 6, total_orders: i % 5 === 4 ? 1 : 4 + i * 2,
        total_ca: 5200 - i * 380, avg_basket: 410 - i * 15, product_diversity: 22 - i, days_since_last: [3, 46, 8, 31, 2, 64, 12, 19][i % 8],
        avg_interval_days: i % 5 === 4 ? null : [7, 14, 10, 12, 9, 21, 15, 30][i % 8], updated_at: new Date(Date.now() - 26 * 3600e3).toISOString() })) };
      if (q.mode === "reorder") {
        if (q.pharmacy_cip !== banc.cip) return { suggestions: [] };
        return { suggestions: echantillon(["otc", "master"], 6, 3).map((p, i) => ({ cip: p.cip, name: p.name, section: p.section, pn: p.pn,
          suggested_qty: 6, avg_interval_days: 21, days_since_last: 20 + i, should_reorder: true, confidence: 0.8, order_count: 5 })) };
      }
      if (q.cip) {   // ventes croisées : d'autres produits de la même section
        const p0 = produits().find(p => p.cip === q.cip);
        const recs = p0 ? produits().filter(p => p.section === p0.section && p.cip !== p0.cip && p.pn != null).slice(0, parseInt(q.limit) || 3) : [];
        return { recommendations: recs.map(p => ({ cip: p.cip, lift: 1.8, confidence: 0.4, name: p.name, section: p.section, pn: p.pn, image_url: p.image_url || null })) };
      }
      if (q.mode === "ruptures") return { predictions: [] };
      if (q.mode === "segments") return { segments: [] };
      return { status: "ok" };
    }
    case "order-list":
      if (q.source) return { orders: [] };
      if (q.pharmacy_cip && q.pharmacy_cip === banc.cip) return { orders: commandesFictives(banc.cip) };
      return { orders: [...commandesDuBanc.slice().reverse(), ...commandesAdminFictives()] };
    case "restock-alert": return q.action === "expiry_discounts" ? [] : alertesBanc(banc);
    case "restock-notify": return alertesRetourBanc();
    case "group-order": return [];
    case "lab-justif": return { products: {} };
    case "supplier-code-refs": return { refs: {}, byCip: {} };
    // recherche de l'admin (pilote des notifications, saisie pour une pharmacie) : pharmacies d'exemple et pharmacie du banc
    case "admin-pharmacy-find": {
      const t = String(q.q || "").trim().toLowerCase();
      const toutes = [...PHARMACIES_EXEMPLE.map(([name, cip], i) => ({ odoo_id: 9100 + i, name, cip, city: "Ville d'exemple", zip: "", phone: "", emails: [], odoo_emails: [], has_account: true })),
        { odoo_id: 9999, name: banc.name, cip: banc.cip, city: "Banc d'essai", zip: "", phone: "", emails: [banc.email || "banc@exemple.fr"], odoo_emails: [], has_account: true }];
      return { pharmacies: t.length < 2 ? [] : toutes.filter(p => `${p.name} ${p.cip} ${p.city}`.toLowerCase().includes(t)) };
    }
    // notifications : clé fictive → la page simule le navigateur (aucun vrai abonnement)
    case "push-abonnement": return { disponible: true, cle_publique: "BANC-FICTIVE", ouverture: pushBanc.reglages.ouverture };
    // page d'accueil : vrai classement des 15 jours figé (dev-fixtures/accueil-offres.json, écrit par
    // scripts/banc/fixture-accueil.mjs depuis la fixture produit de l'étude), sinon le classement fictif des aperçus
    case "accueil-offres": {
      const base = litJson(resolve(DOSSIER_FIXTURES, "accueil-offres.json")) ?? accueilFictif();
      return q.verifier ? { ...base, verification: verificationBanc(q.verifier) } : base;
    }
    default: return undefined;
  }
}

// Alertes « M'avertir du retour » du banc (docs/alertes-retour.md), tirées du catalogue local, stables d'un appel à l'autre :
// pharmacie du banc → 2 produits en stock « De retour en stock » (avertis hier) et 1 alerte active sur un produit en rupture ;
// admin → tableau de bord de mise en service (demandes déjà enregistrées, envois automatiques suspendus, aucun passage
// encore), pharmacies anonymes ; « Activer » bascule les envois automatiques en mémoire jusqu'au redémarrage du banc.
const enStockBanc = () => catalogueLocal().filter(p => p.in_stock && Number(p.discounted_price ?? p.list_price) > 0).sort((a, b) => String(a.name).localeCompare(String(b.name)));
function alertesBanc(banc) {
  const jour = 86400e3, t = Date.now();
  const retours = enStockBanc().slice(3, 5).map((p, i) => ({ pharmacy_cip: banc.cip, cip: p.cip, product_name: p.name, created_at: new Date(t - (9 + i) * jour).toISOString(),
    notified: true, notified_at: new Date(t - jour).toISOString(), retour: true, retour_cip: p.cip }));
  const rupture = catalogueLocal().find(p => !p.in_stock);
  return [...retours, ...(rupture ? [{ pharmacy_cip: banc.cip, cip: rupture.cip, product_name: rupture.name, created_at: new Date(t - 2 * jour).toISOString(), notified: false, notified_at: null, retour: false }] : [])];
}
// « Envoyer maintenant » sur le banc : aucun e-mail, mais le tableau de bord passe à l'état « après le premier passage »
// (avertis récemment, journal) jusqu'au redémarrage du banc
let passageBanc = null;
let reglagesBanc = { lisibles: true, actif: false, mise_en_service: null };
function activerBanc(actif) {
  const at = new Date().toISOString();
  reglagesBanc = { lisibles: true, actif: actif === true, mise_en_service: reglagesBanc.mise_en_service || (actif === true ? at : null) };
  return { success: true, actif: reglagesBanc.actif, mise_en_service: reglagesBanc.mise_en_service };
}
function envoiAlertesBanc() {
  const avant = alertesRetourBanc();
  const t = new Date().toISOString();
  const pretes = avant.produits.filter(p => p.pret);
  const lignes = [
    ...pretes.flatMap(p => p.pharmacies.map(x => ({ pharmacie: x.nom, pharmacy_cip: x.cip, cip: p.cip, produit: p.nom, issue: "envoye", prix: p.prix }))),
    ...Array.from({ length: avant.totaux.anciennes }, (_, i) => ({ pharmacie: `PHARMACIE ANONYME ${20 + i}`, pharmacy_cip: String(9000020 + i), cip: avant.produits[i % avant.produits.length].cip,
      produit: avant.produits[i % avant.produits.length].nom, issue: "ancienne" })),
    ...(avant.produits[1] ? [{ pharmacie: null, pharmacy_cip: "9000031", cip: avant.produits[1].cip, produit: avant.produits[1].nom, issue: "destinataire" }] : []),
  ];
  const envoyes = new Set(lignes.filter(l => l.issue === "envoye").map(l => l.pharmacy_cip)).size;
  passageBanc = { at: t, source: "admin", mode: "complet", envoyes, pharmacies: envoyes, produits: lignes.filter(l => l.issue === "envoye").length,
    closes: { ancienne: avant.totaux.anciennes, destinataire: avant.totaux.closes_destinataire, echec: 0, interrompu: 0 }, echecs: 0, deja_pris: 0, restants: 0, reportes: 0,
    ecartees: 0, hors_fenetre: false, suspendu: false, plafond: false, panne: null, done: true, erreurs: [], lignes };
  const { lignes: _l, ...chiffres } = passageBanc;
  return { ...chiffres, erreurs: ["banc d'essai : aucun e-mail envoyé"] };
}
function alertesRetourBanc() {
  const jour = 86400e3, t = Date.now(), d = (n) => new Date(t - n * jour).toISOString();
  const stock = enStockBanc(), rupture = catalogueLocal().filter(p => !p.in_stock);
  const prix = (p) => Number(p.discount_pct > 0 ? p.discounted_price : p.list_price) || null;
  const ph = (n, j) => ({ nom: `PHARMACIE ANONYME ${n}`, cip: String(9000000 + n), depuis: d(j) });
  const produit = (p, pret, pharmacies) => ({ cip: p.cip, nom: p.name, connu: true, en_stock: pret, prix: pret ? prix(p) : null, pret,
    plus_ancienne: pharmacies.reduce((m, x) => x.depuis < m ? x.depuis : m, pharmacies[0].depuis), pharmacies, attente: pharmacies.length });
  const produits = [
    ...(rupture[0] ? [produit(rupture[0], false, [ph(1, 41), ph(2, 33), ph(3, 20), ph(4, 12), ph(5, 6)])] : []),
    ...(stock[0] ? [produit(stock[0], true, [ph(6, 52), ph(7, 18), ph(2, 9)])] : []),
    ...(rupture[1] ? [produit(rupture[1], false, [ph(8, 27), ph(9, 4)])] : []),
    ...(stock[1] ? [produit(stock[1], true, [ph(10, 15), ph(1, 3)])] : []),
    ...(stock[2] ? [produit(stock[2], true, [ph(11, 8)])] : []),
    ...(rupture[2] ? [produit(rupture[2], false, [ph(12, 2)])] : []),
  ];
  const prets = produits.filter(p => p.pret);
  const commun = { mode: "complet", regles: { age_max_jours: 60, recent_jours: 14, essais_max: 3, fenetre: { de: 7, a: 21 }, dans_fenetre: true, plafond_jour: 150, adresse_heures: 24 },
    reglages: { ...reglagesBanc, seuil_anciennes: new Date((reglagesBanc.mise_en_service ? Date.parse(reglagesBanc.mise_en_service) : t) - 60 * jour).toISOString() },
    prochain_passage: (() => { const h = new Date(t); h.setUTCMinutes(50, 0, 0); for (let i = -1; i < 72; i++) { const x = h.getTime() + i * 3600e3; if (x > t && new Date(x).getUTCHours() % 3 === 0) return new Date(x).toISOString(); } return null; })() };
  if (passageBanc) {   // après « Envoyer maintenant » : demandes averties retirées de l'attente, journal rempli, un envoi à vérifier
    const restent = produits.filter(p => !p.pret);
    const lignes = passageBanc.lignes;
    const aVerifier = stock[3] ? [{ pharmacy_cip: "9000013", pharmacie: "PHARMACIE ANONYME 13", cip: stock[3].cip, produit: stock[3].name, issue: "interrompu",
      at: passageBanc.at, email: "pharmacie13@exemple.test" }] : [];
    return { ...commun, envoyes_jour: passageBanc.envoyes, deja_envoye: true,
      totaux: { en_attente: restent.reduce((n, p) => n + p.attente, 0), pharmacies_en_attente: 8, anciennes: 0, futures: 0, alertes_pretes: 0, emails_prets: 0,
        emails_reportes: 0, closes_destinataire: 0, produits_prets: 0 },
      produits: restent, recents: lignes.map(l => ({ at: passageBanc.at, source: "admin", ...l })),
      passages: [{ ...passageBanc, lignes: lignes.length }], dernier: { ...passageBanc, lignes: lignes.length }, a_verifier: aVerifier };
  }
  return { ...commun, envoyes_jour: 0, deja_envoye: false,
    totaux: { en_attente: produits.reduce((n, p) => n + p.attente, 0), pharmacies_en_attente: 12, anciennes: 9, futures: 0,
      alertes_pretes: prets.reduce((n, p) => n + p.attente, 0), emails_prets: 5, emails_reportes: 0, closes_destinataire: 1, produits_prets: prets.length },
    produits, recents: [], passages: [], dernier: null, a_verifier: [] };
}

// Éditeur des mises en avant (?verifier=) : offre et motifs par la règle du serveur, avec le catalogue, les produits
// curatés, les menus promo, l'affichage et les justificatifs figés du banc
function verificationBanc(liste) {
  const valeur = (k) => { const v = fige(`config-get?key=${k}`)?.value; return typeof v === "string" ? JSON.parse(v) : v; };
  const promos = valeur("admin_promos") || [];
  const catalogue = Object.fromEntries(catalogueLocal().map(p => [p.cip, p]));
  const justifs = new Set(Object.keys(fige("lab-justif?action=products")?.products || {}));
  return verification(cipsAVerifier(liste), { catalogue, curees: produits().filter(p => p.active !== false), promos, justifs,
    menus: contexteMenus({ displayConfig: valeur("display_config") || {}, promos, campagnes: [] }) });
}

// favoris suivis d'un poste à l'autre : liste en mémoire (vidée au redémarrage) ; BANC_FAVORIS=absent (stockage pas installé :
// le site garde ses favoris sur le poste) | panne (503) ; à chaud : favoris?banc_favoris=absent | panne | ok
let favorisBanc = ["3400930000011"], favorisMode = null;
function reponseFavoris(query, corps) {
  if (query?.banc_favoris) favorisMode = query.banc_favoris === "ok" ? null : query.banc_favoris;
  const mode = favorisMode || process.env.BANC_FAVORIS || "";
  if (mode === "panne") return { statut: 503, corps: { error: "indisponible" }, source: "fictif (favoris)" };
  if (mode === "absent") return { statut: 200, corps: { disponible: false }, source: "fictif (favoris)" };
  const cips = Array.isArray(corps?.cips) ? corps.cips.map(String) : [];
  if (corps?.action === "ajouter") favorisBanc = [...cips.filter(c => !favorisBanc.includes(c)).reverse(), ...favorisBanc];
  if (corps?.action === "retirer") favorisBanc = favorisBanc.filter(c => !cips.includes(c));
  return { statut: 200, corps: { disponible: true, cips: favorisBanc }, source: "fictif (favoris)" };
}
let livraisonBanc = null;   // mode de livraison choisi à chaud (livraison?banc_livraison=…)
// GET : priorité à la configuration du banc, puis donnée figée, puis calcul
function reponseGet(url) {
  const { fn, query } = decoupe(url);
  const banc = pharmacieBanc();
  if (fn === "config-get" && query.key === "pharmacy_auth_mode" && process.env.BANC_AUTH)
    return { statut: 200, corps: { key: "pharmacy_auth_mode", value: process.env.BANC_AUTH === "legacy" ? "legacy" : "otp" }, source: "banc" };
  if (fn === "config-get" && configsDuBanc.has(query.key)) return { statut: 200, corps: { key: query.key, ...configsDuBanc.get(query.key) }, source: "publié sur le banc" };
  if ((fn === "order-list" || fn === "ml-recommend") && query.pharmacy_cip === banc.cip) return { statut: 200, corps: getCalcule(fn, query), source: "calculé" };
  // bandeau « Prochaine livraison » : BANC_LIVRAISON=chronopost | tournee (défaut) | nuit | aucune ; à chaud : livraison?banc_livraison=… (gardé jusqu'au redémarrage)
  if (fn === "livraison") { if (query.banc_livraison) livraisonBanc = query.banc_livraison; const m = livraisonBanc || process.env.BANC_LIVRAISON || "tournee"; return { statut: 200, corps: { mode: ["chronopost", "tournee", "nuit"].includes(m) ? m : null }, source: "fictif (livraison)" }; }
  if (fn === "favoris") return reponseFavoris(query, null);
  if (fn === "mes-commandes") return mesCommandesBanc({ methode: "GET", query, fichiers: FICHIERS_FICTIFS });   // « Mes commandes » tous canaux : exemples inventés
  const f = fige(url);
  if (f !== undefined) return { statut: 200, corps: f, source: "figé" };
  const c = getCalcule(fn, query);
  if (c !== undefined) return { statut: 200, corps: c, source: "calculé" };
  return { statut: 404, corps: { error: `Banc d'essai : aucune donnée figée pour ${fn} (npm run banc:capture, ou dev-fixtures/get/${nomFixture(url)})` }, source: "absent" };
}

// ── journal des envois : jamais de jeton ; les très longs textes (ordonnances en base64) résumés ──
const resume = (x) => {
  if (typeof x === "string" && x.length > 2000) return `«${x.length} caractères, sha256 ${createHash("sha256").update(x).digest("hex").slice(0, 16)}»`;
  if (Array.isArray(x)) return x.map(resume);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, resume(v)]));
  return x;
};
let numero = 0;
function journalise({ methode, url, fn, corps, entetes }) {
  const d = new Date();
  // un dossier par jour, ou par série nommée (BANC_JOURNAL=avant / apres) pour compare-envois.mjs
  const jour = String(process.env.BANC_JOURNAL || "").replace(/[^\w.-]/g, "") || d.toISOString().slice(0, 10);
  const dossier = resolve(DOSSIER_ENVOIS, jour);
  mkdirSync(dossier, { recursive: true });
  const action = corps && typeof corps === "object" && typeof corps.action === "string" ? `-${corps.action.replace(/[^\w-]/g, "")}` : "";
  const nom = `${d.toTimeString().slice(0, 8).replace(/:/g, "")}-${String(d.getMilliseconds()).padStart(3, "0")}-${String(++numero).padStart(4, "0")}-${fn}${action}.json`;
  writeFileSync(resolve(dossier, nom), JSON.stringify({ date: d.toISOString(), methode, url, fonction: fn,
    autorisation: entetes.authorization ? "présente" : "absente", corps: resume(corps) }, null, 2));
  return `${jour}/${nom}`;
}

const litCorps = (req) => new Promise((ok, ko) => {
  const morceaux = [];
  req.on("data", (m) => morceaux.push(m));
  req.on("end", () => ok(Buffer.concat(morceaux).toString("utf8")));
  req.on("error", ko);
});

// product-upload-image : mêmes contrôles et même réponse que la fonction ({ success, image_url }), fichier sur le banc
function photoBanc(corps) {
  const { cip, imageBase64, mimeType, image_url: distante } = corps && typeof corps === "object" ? corps : {};
  if (!cip) return { statut: 400, corps: { error: "cip requis" }, source: "fictif" };
  if (distante) return { corps: { success: true, image_url: distante }, source: "fictif" };
  if (!imageBase64) return { statut: 400, corps: { error: "image_url ou imageBase64 requis" }, source: "fictif" };
  const cle = String(cip);
  if (!/^[\w-]{1,80}$/.test(cle)) return { statut: 400, corps: { error: "Banc d'essai : clé de photo inattendue" }, source: "fictif" };
  const ext = TYPES_PHOTO[mimeType] || "jpg";
  mkdirSync(DOSSIER_PHOTOS, { recursive: true });
  writeFileSync(resolve(DOSSIER_PHOTOS, `${cle}.${ext}`), Buffer.from(String(imageBase64), "base64"));
  return { corps: { success: true, image_url: `/banc-photos/elixir-images/products/${cle}.${ext}` }, source: "fictif (photo rangée sur le banc)" };
}

let calculMlBanc = null;

let suppressionMode = "ok";
function reponseSuppression(query) {
  if (["ok", "deja", "panne"].includes(query?.banc_suppression)) suppressionMode = query.banc_suppression;
  if (suppressionMode === "panne") return { statut: 503, corps: { error: "envoi", message: "Votre demande n'a pas pu être enregistrée : réessayez dans un instant, ou écrivez à pharmacien@elixirpharma.fr." }, source: "fictif (suppression)" };
  return { statut: 200, corps: { ok: true, numero: "SUP-BANC-0001", le: new Date().toISOString(), accuse: true,
    ...(suppressionMode === "deja" ? { deja: true } : {}) }, source: "fictif (suppression)" };
}
function reponsePost({ fn, methode, corps, query }) {
  if (fn === "compte-suppression" && methode === "POST") return reponseSuppression(query);
  const action = corps && typeof corps === "object" && typeof corps.action === "string" ? corps.action : "";
  const perso = (action ? litJson(resolve(DOSSIER_POST, `${fn}.${action}.json`)) : undefined) ?? litJson(resolve(DOSSIER_POST, `${fn}.json`));
  if (perso !== undefined) return { corps: perso, source: "post personnalisé" };
  if (fn === "ml-recommend" && action === "compute") {
    const depuis = new Date().toISOString();
    calculMlBanc = { debut: depuis, lectures: 0 };
    return { statut: 202, corps: { lance: true, depuis }, source: "fictif (en mémoire)" };
  }
  if (fn === "chat") return reponseChatBanc(corps && typeof corps === "object" ? corps : {});
  if (fn === "favoris") return reponseFavoris(null, corps && typeof corps === "object" ? corps : {});
  if (fn === "mes-commandes") return mesCommandesBanc({ methode: "POST", corps: corps && typeof corps === "object" ? corps : {}, fichiers: FICHIERS_FICTIFS });
  if (fn === "push-abonnement") return reponsePushBanc(corps && typeof corps === "object" ? corps : {});
  if (fn === "push-admin") return reponsePushAdminBanc(corps && typeof corps === "object" ? corps : {});
  if (fn === "product-upload-image") return photoBanc(corps);
  if (fn === "restock-notify" && corps?.action === "envoyer") return { corps: envoiAlertesBanc(), source: "fictif (aucun e-mail)" };
  if (fn === "restock-notify" && corps?.action === "activer") return { corps: activerBanc(corps.actif), source: "fictif (en mémoire)" };
  const r = reponseFictive({ fn, methode, corps, pharmacie: pharmacieBanc(), admin: true });
  if (fn === "config-get" && corps && typeof corps === "object" && typeof corps.key === "string" && r?.success)
    configsDuBanc.set(corps.key, { value: corps.value ?? null, updated_at: r.updated_at ?? null });
  // « Mes commandes » montre les commandes passées sur le banc
  if (fn === "order-save" && corps && typeof corps === "object" && Array.isArray(corps.items)) commandesDuBanc.push({ ...corps, date: corps.date || new Date().toISOString() });
  return { corps: r, source: "fictif" };
}

// ── Notifications de l'appli : appareils, réglages et annonces du banc (en mémoire, rien n'est envoyé) ──
const JOUR_MS = 86400e3;
const ilYa = (j) => new Date(Date.now() - j * JOUR_MS).toISOString();
const pushBanc = {
  reglages: fusionnerReglages({ ouverture: "toutes", pilote_cips: [], plafond_offres_7j: 2 }),
  envois: {},      // CIP → envois des messages composés sur le banc (historique « Par pharmacie »)
  modeles: [],     // modèles enregistrés sur le banc
  appareils: null,   // id → appareil (créés au premier appel : la pharmacie du banc peut venir de dev-fixtures/pharmacie.json)
  admin: new Map(),
  annonces: [],
  retirees: new Set(),   // pharmacies d'exemple dont l'admin a retiré les appareils (retirer_pharmacie)
  n: 0,
};
function appareilsBanc() {
  if (pushBanc.appareils) return pushBanc.appareils;
  const cip = pharmacieBanc().cip;
  const a = (id, appareil, plateforme, installe, categories, jours, extra = {}) => [id, { id, endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, cip, appareil, plateforme,
    installe, categories, created_at: ilYa(jours), last_success_at: ilYa(1), failures: 0, ...extra }];
  pushBanc.appareils = new Map([
    a("banc-comptoir", "Ordinateur · Chrome", "ordinateur", false, ["stock", "commandes", "infos", "offres"], 12),
    a("banc-titulaire", "iPhone · application", "ios", true, ["stock", "offres"], 30, { failures: 4, last_success_at: ilYa(9) }),
    // scénario « abonne » de la page (?banc_push=abonne) : cet appareil est déjà connu du banc
    a("banc-abonne", "Ordinateur · Chrome", "ordinateur", false, ["stock", "commandes", "infos", "offres"], 3),
  ]);
  return pushBanc.appareils;
}
const publicBanc = (d, endpoint) => ({ id: d.id, appareil: d.appareil, plateforme: d.plateforme, installe: d.installe, categories: d.categories, created_at: d.created_at,
  last_success_at: d.last_success_at, en_echec: d.failures >= 3, ...(endpoint !== undefined ? { actuel: d.endpoint === endpoint } : {}) });
function reponsePushBanc(b) {
  if (process.env.BANC_PUSH === "reconnexion" && b.action !== "oublier") return { statut: 401, corps: { error: "reconnexion" }, source: "fictif (BANC_PUSH)" };
  const liste = appareilsBanc();
  const parEndpoint = (e) => [...liste.values()].find(d => d.endpoint === e) || null;
  const ok = (corps) => ({ corps, source: "fictif (notifications du banc)" });
  switch (b.action) {
    case "statut": {
      const actuel = b.endpoint ? parEndpoint(b.endpoint) : null;
      // l'appareil « abonne » n'apparaît que s'il est celui de la page (sinon : deux appareils d'exemple)
      const visibles = [...liste.values()].filter(d => d.id !== "banc-abonne" || (actuel && actuel.id === "banc-abonne"));
      return ok({ disponible: true, raison: null, cle_publique: "BANC-FICTIVE", plafond_offres_7j: pushBanc.reglages.plafond_offres_7j, plafond_infos_7j: pushBanc.reglages.plafond_infos_7j,
        categories_disponibles: categoriesAffichees(pushBanc.reglages.plafond_offres_7j, pushBanc.reglages.plafond_infos_7j), appareil: actuel ? publicBanc(actuel) : null, autre_identite: false,
        appareils: visibles.map(d => publicBanc(d, b.endpoint || null)),
        // appli native essayée sur le banc (coquille pointée sur ce serveur) : les deux canaux sont réputés configurés
        natif: { apns: process.env.BANC_NATIF !== "0", fcm: process.env.BANC_NATIF !== "0" } });
    }
    case "abonner": {
      // appli native : { natif: { canal, jeton, auth } } → même adresse que le serveur réel (apns:<jeton> / fcm:<jeton>)
      const e = b.natif && /^(apns|fcm)$/.test(b.natif.canal) && typeof b.natif.jeton === "string" ? `${b.natif.canal}:${b.natif.jeton}` : String(b.abonnement?.endpoint || "");
      if (!e) return { statut: 400, corps: { error: "abonnement" }, source: "fictif" };
      const ex = parEndpoint(e);
      const id = ex?.id || `banc-${++pushBanc.n}`;
      liste.set(id, { ...(ex || {}), id, endpoint: e, cip: pharmacieBanc().cip, appareil: b.appareil?.libelle || "Appareil", plateforme: b.appareil?.plateforme || "autre",
        installe: !!b.appareil?.installe, categories: filtrerCategories(b.categories) ?? ex?.categories ?? CATEGORIES_DEFAUT, created_at: ex?.created_at || new Date().toISOString(),
        last_success_at: ex?.last_success_at || null, failures: 0 });
      return ok({ success: true, appareil: publicBanc(liste.get(id)) });
    }
    case "categories": {
      const d = parEndpoint(b.endpoint);
      if (!d) return { statut: 404, corps: { error: "appareil" }, source: "fictif" };
      d.categories = filtrerCategories(b.categories) || [];
      return ok({ success: true, categories: d.categories });
    }
    case "test": { const d = parEndpoint(b.endpoint); if (d) d.last_success_at = new Date().toISOString(); return d ? ok({ success: true }) : { statut: 404, corps: { error: "appareil" }, source: "fictif" }; }
    case "retirer": {
      if (b.id) liste.delete(String(b.id)); else { const d = parEndpoint(b.endpoint); if (d) liste.delete(d.id); }
      return ok({ success: true });
    }
    case "oublier": { const d = parEndpoint(b.endpoint); if (d) liste.delete(d.id); return ok({ success: true, role: d ? "pharmacie" : null }); }
    default: return ok({ success: true });
  }
}
// Statistiques d'exemple de l'admin : pharmacies fictives (aucune donnée réelle) + appareils du banc
// [nom, CIP, plateformes des appareils, alertes, ville, adresses de compte (e-mail de secours, fictives)] ; sans appareil :
// joignables par e-mail de secours seulement (message unitaire)
const PHARMACIES_EXEMPLE = [
  ["PHARMACIE DES ARCADES", "2000001", ["android"], ["stock", "commandes", "infos", "offres"], "Versailles", 2], ["PHARMACIE DU MARCHÉ", "2000002", ["ios", "ordinateur"], ["stock", "offres"], "Le Chesnay", 1],
  ["PHARMACIE DE LA GARE", "2000003", ["ios"], ["stock", "commandes", "infos", "offres"], "Saint-Cyr-l'École", 1], ["GRANDE PHARMACIE CENTRALE", "2000004", ["android", "android", "ordinateur"], ["stock", "commandes"], "Paris", 3],
  ["PHARMACIE DU PARC", "2000005", ["ordinateur"], ["offres"], "Viroflay", 1], ["PHARMACIE SAINT-LOUIS", "2000006", ["ios"], ["stock", "commandes", "infos", "offres"], "Versailles", 2],
  ["PHARMACIE DES TILLEULS", "2000007", [], [], "Rambouillet", 2], ["PHARMACIE DU CENTRE", "2000008", [], [], "Plaisir", 0],
];
const ilYaH = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const adressesExemple = (cip, n) => Array.from({ length: n }, (_, i) => `${["co", "ti", "ad"][i]}…@…fr`);
// pharmacie d'exemple (ou du banc) → forme « chercher » de push-admin (joignabilité, adresses masquées)
function joignabiliteBanc(cip) {
  const banc = pharmacieBanc();
  if (cip === banc.cip) {
    const ap = [...appareilsBanc().values()].filter(d => d.id !== "banc-abonne");
    return { cip, nom: banc.name, ville: "Banc d'essai", appareils: ap.length, plateformes: [...new Set(ap.map(d => d.plateforme))], categories: [...new Set(ap.flatMap(d => d.categories))],
      derniere_visite: ilYaH(5), derniere_notification: ilYa(1), en_echec: ap.filter(d => d.failures >= 3).length, adresses: 1, adresses_masquees: ["ba…@…fr"], raison: null };
  }
  const p = PHARMACIES_EXEMPLE.find(x => x[1] === cip);
  if (!p) return null;
  const [nom, , plat, cats, ville, n] = p;
  const retiree = pushBanc.retirees.has(cip);
  const raison = pushBanc.reglages.ouverture === "toutes" ? null : pushBanc.reglages.ouverture === "pilote" ? (pushBanc.reglages.pilote_cips.includes(cip) ? null : "hors_pilote") : "fermee";
  return { cip, nom, ville, appareils: retiree ? 0 : plat.length, plateformes: retiree ? [] : [...new Set(plat)], categories: retiree ? [] : cats,
    derniere_visite: plat.length && !retiree ? ilYaH(6 + Number(cip.slice(-1)) * 9) : null, derniere_notification: plat.length && !retiree ? ilYa(Number(cip.slice(-1))) : null,
    en_echec: 0, adresses: n, adresses_masquees: adressesExemple(cip, n), raison };
}
const cipsExemple = () => [...PHARMACIES_EXEMPLE.map(p => p[1]), pharmacieBanc().cip];
function etatAdminBanc(endpoint) {
  const pharmacies = PHARMACIES_EXEMPLE.filter(p => p[2].length).map(([nom, cip, plateformes, categories]) => ({ cip, nom, appareils: plateformes.length, plateformes: [...new Set(plateformes)], categories, en_echec: 0 }));
  const banc = [...appareilsBanc().values()].filter(d => d.id !== "banc-abonne");
  if (banc.length) pharmacies.push({ cip: pharmacieBanc().cip, nom: pharmacieBanc().name, appareils: banc.length, plateformes: [...new Set(banc.map(d => d.plateforme))],
    categories: [...new Set(banc.flatMap(d => d.categories))], en_echec: banc.filter(d => d.failures >= 3).length });
  const plateformes = { ios: 0, android: 0, ordinateur: 0, autre: 0 };
  for (const p of PHARMACIES_EXEMPLE) for (const x of p[2]) plateformes[x]++;
  for (const d of banc) plateformes[d.plateforme] = (plateformes[d.plateforme] || 0) + 1;
  const parCat = { stock: 0, commandes: 0, infos: 0, offres: 0 };
  for (const p of pharmacies) for (const c of p.categories) parCat[c]++;
  pharmacies.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  return { disponible: true, service: { vapid_publique: true, vapid_privee: true, vapid_paire: true, sujet: true, sujet_defaut: false, cle_serveur: true, cron_secret: true,
    tables: true, tables_messages: true, defauts: [] }, sujet_affiche: "mailto:pharmacien@elixirpharma.fr", cle_publique: "BANC-FICTIVE", reglages: pushBanc.reglages,
    stats: { pharmacies: pharmacies.length, appareils: Object.values(plateformes).reduce((a, b) => a + b, 0), par_categorie: parCat, par_plateforme: plateformes,
      installes: 3, en_echec: banc.filter(d => d.failures >= 3).length, vus_30j: 9 },
    pharmacies: pharmacies.filter(p => !pushBanc.retirees.has(p.cip)), mes_appareils: [...pushBanc.admin.values()].map(d => publicBanc(d, endpoint || null)),
    hotes_refuses: [], appareil_inconnu: endpoint ? ![...pushBanc.admin.values(), ...appareilsBanc().values()].some(d => d.endpoint === endpoint) : null };
}
// messages d'exemple de l'historique (types, e-mail de secours, programmation)
const MESSAGES_EXEMPLE = () => [
  { id: "banc-ex-5", type: "communication", categorie: "infos", titre: "Horaires du 11 novembre", corps: "Le 11 novembre, les commandes reçues avant 10 h partiront le jour même.",
    url: "/", audience: "toutes", cips: null, nb_cips: 0, admin_email: "pharmacien@elixirpharma.fr", statut: "envoyee", nb_visees: 3, nb_plafonnees: 1, nb_pharmacies: 2, nb_appareils: 2,
    nb_reussis: 2, nb_echecs: 0, nb_retires: 0, programme_pour: ilYaH(20), en_file_le: ilYaH(20), started_at: ilYaH(20), created_at: ilYa(2), finished_at: ilYaH(20) },
  { id: "banc-ex-4", type: "reclamation", categorie: "commandes", titre: "Réclamation traitée", corps: "Votre réclamation EN-601-2026-118 est traitée. Une question : 01 86 04 39 95.",
    url: "/?commandes=1", audience: "une", cips: ["2000007"], nb_cips: 1, destinataire_nom: "PHARMACIE DES TILLEULS", repli_email: true, email_statut: "envoye", nb_emails: 2,
    admin_email: "pharmacien@elixirpharma.fr", statut: "envoyee", nb_visees: 0, nb_plafonnees: 0, nb_pharmacies: 0, nb_appareils: 0, nb_reussis: 0, nb_echecs: 0, nb_retires: 0,
    created_at: ilYaH(26), finished_at: ilYaH(26) },
  { id: "banc-ex-3", type: "communication", categorie: "infos", titre: "Fermeture exceptionnelle", corps: "Elixir Pharma sera fermé le 1er novembre. Les commandes reçues ce jour-là partiront le 2 novembre.",
    url: "/", audience: "toutes", cips: null, nb_cips: 0, admin_email: "pharmacien@elixirpharma.fr", statut: "envoyee", nb_visees: 3, nb_plafonnees: 0, nb_pharmacies: 3, nb_appareils: 3,
    nb_reussis: 3, nb_echecs: 0, nb_retires: 0, created_at: ilYa(2), finished_at: ilYa(2) },
  { id: "banc-ex-2", type: "promotion", categorie: "offres", titre: "Vaseline : précommande ouverte", corps: "13 références à prix net, livraison début novembre.", url: "/", audience: "toutes", cips: null, nb_cips: 0,
    admin_email: "pharmacien@elixirpharma.fr", statut: "envoyee", nb_visees: 6, nb_plafonnees: 0, nb_pharmacies: 6, nb_appareils: 9, nb_reussis: 8, nb_echecs: 1, nb_retires: 0,
    created_at: ilYa(3), finished_at: ilYa(3) },
  { id: "banc-ex-1", type: "promotion", categorie: "offres", titre: "Culottes menstruelles remboursées", corps: "20 références Claripharm, remboursées sur prescription.", url: "/?outil=saisie", audience: "liste", cips: ["2000001", "2000003"], nb_cips: 2,
    admin_email: "pharmacien@elixirpharma.fr", statut: "envoyee", nb_visees: 2, nb_plafonnees: 0, nb_pharmacies: 2, nb_appareils: 2, nb_reussis: 2, nb_echecs: 0, nb_retires: 0,
    created_at: ilYa(9), finished_at: ilYa(9) }];
// envois d'exemple d'une pharmacie (historique « Par pharmacie », bloc de la fiche)
function envoisExemple(cip) {
  const banc = pharmacieBanc().cip;
  if (cip === "2000001" || cip === banc) return [
    { id: 9003, categorie: "commandes", type: "commande", titre: "Commande expédiée", source: "entrepot", nb_appareils: 1, nb_reussis: 1, email: null, created_at: ilYaH(20) },
    { id: 9002, categorie: "infos", type: "communication", titre: "Fermeture exceptionnelle", source: "message", message: true, nb_appareils: 1, nb_reussis: 1, email: null, created_at: ilYa(2) },
    { id: 9001, categorie: "stock", type: null, titre: "De retour en stock", source: "stock", nb_appareils: 1, nb_reussis: 1, email: null, created_at: ilYa(4) },
    { id: 9000, categorie: "offres", type: "promotion", titre: "Culottes menstruelles remboursées", source: "message", message: true, nb_appareils: 1, nb_reussis: 1, email: null, created_at: ilYa(9) }];
  if (cip === "2000007") return [{ id: 9010, categorie: "commandes", type: "reclamation", titre: "Réclamation traitée", source: "message", message: true, nb_appareils: 0, nb_reussis: 0, email: "envoye", created_at: ilYaH(26) }];
  return [];
}
// matin 8 h à venir (heure de Paris), pour l'exemple d'un événement différé
const prochain8h = () => { const d = new Date(); d.setUTCHours(6, 0, 0, 0); if (d.getTime() < Date.now()) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString(); };
const EVENEMENTS_EXEMPLE = () => [
  { cle: "entrepot-S04530-reliquat", pharmacy_cip: "2000006", type: "commande", statut: "reliquat", reference: "S04530", titre: "Reliquat sur votre commande", recu_le: ilYaH(1),
    traite_le: null, resultat: "differe", nb_appareils: null, nb_reussis: null, a_envoyer_le: prochain8h() },
  { cle: "entrepot-EN-601-2026-131-recue", pharmacy_cip: "2000003", type: "reclamation", statut: "recue", reference: "EN-601-2026-131", titre: "Réclamation reçue", recu_le: ilYaH(3),
    traite_le: ilYaH(3), resultat: "envoye", nb_appareils: 1, nb_reussis: 1 },
  { cle: "entrepot-S04512-expediee", pharmacy_cip: "2000001", type: "commande", statut: "expediee", reference: "S04512", titre: "Commande expédiée", recu_le: ilYaH(20),
    traite_le: ilYaH(20), resultat: "envoye", nb_appareils: 1, nb_reussis: 1 },
  { cle: "entrepot-TK-2026-77-resolu", pharmacy_cip: "2000008", type: "ticket", statut: "resolu", reference: "TK-2026-77", titre: "Demande traitée", recu_le: ilYa(2),
    traite_le: ilYa(2), resultat: "aucun_appareil", nb_appareils: 0, nb_reussis: 0 }];
// estimation d'un message sur les pharmacies d'exemple (même calcul que destinataires de _push.js, sans plafond réel)
function estimationBanc(b) {
  const type = TYPES_MESSAGE[b.type] ? b.type : "promotion";
  const categorie = categorieDuType(type);
  const audience = ["une", "liste", "toutes"].includes(b.audience) ? b.audience : "toutes";
  const cips = audience === "toutes" ? cipsExemple() : (Array.isArray(b.cips) ? b.cips.map(String) : []);
  const fiches = cips.map(joignabiliteBanc).filter(Boolean);
  const fermee = pushBanc.reglages.ouverture === "fermee";
  const recoit = fiches.filter(p => !p.raison && p.categories.includes(categorie));
  const plafond = categorie === "offres" ? { max: pushBanc.reglages.plafond_offres_7j, fenetre: "7 jours" } : categorie === "infos" ? { max: pushBanc.reglages.plafond_infos_7j, fenetre: "7 jours" }
    : { max: pushBanc.reglages.plafond_commandes_jour, fenetre: "24 heures" };
  // exemple : la PHARMACIE DU MARCHÉ a déjà reçu ses offres de la semaine
  const plafonnees = categorie === "offres" ? recoit.filter(p => p.cip === "2000002").length : 0;
  const out = { categorie, visees: fermee ? 0 : recoit.length, plafonnees: fermee ? 0 : plafonnees, recevront: fermee ? 0 : recoit.length - plafonnees,
    appareils: fermee ? 0 : recoit.filter(p => p.cip !== "2000002" || categorie !== "offres").reduce((n, p) => n + p.appareils, 0), fermee, plafond, plafond_offres_7j: pushBanc.reglages.plafond_offres_7j,
    sans_appareil: fiches.filter(p => !p.appareils).length, alerte_coupee: fiches.filter(p => p.appareils && !p.raison && !p.categories.includes(categorie)).length,
    hors_ouverture: fermee ? 0 : fiches.filter(p => p.raison === "hors_pilote").length };
  // e-mail de secours : même règle que le serveur (jamais pour une Promotion ; Communication : alerte coupée → non)
  if (audience === "une" && fiches[0]) {
    const p = fiches[0];
    const telephone = !fermee && !p.raison && p.categories.includes(categorie) && p.plateformes.some(x => x === "ios" || x === "android");
    const raison = type === "promotion" ? "type" : categorie === "infos" && p.appareils && !p.categories.includes("infos") ? "alerte_coupee" : !p.adresses ? "aucune_adresse" : null;
    out.email = { adresses: p.adresses, masquees: p.adresses_masquees, permis: !raison, raison, telephone };
  }
  return out;
}
function reponsePushAdminBanc(b) {
  const ok = (corps, statut = 200) => ({ statut, corps, source: "fictif (notifications du banc)" });
  switch (b.action) {
    case "etat": return ok(etatAdminBanc(b.endpoint));
    case "reglages": { const v = verifierReglages(b.reglages || {}); if (!v.ok) return ok({ erreurs: v.erreurs }, 400); pushBanc.reglages = v.reglages; return ok({ reglages: v.reglages }); }
    case "abonner_admin": {
      const e = String(b.abonnement?.endpoint || "");
      const ex = [...pushBanc.admin.values()].find(d => d.endpoint === e);
      const id = ex?.id || `banc-admin-${++pushBanc.n}`;
      pushBanc.admin.set(id, { id, endpoint: e, appareil: b.appareil?.libelle || "Appareil", plateforme: b.appareil?.plateforme || "autre", installe: !!b.appareil?.installe,
        categories: [], created_at: ex?.created_at || new Date().toISOString(), last_success_at: null, failures: 0 });
      return ok({ success: true, appareil: publicBanc(pushBanc.admin.get(id)) });
    }
    case "retirer_admin": { for (const [id, d] of pushBanc.admin) if (id === b.id || d.endpoint === b.endpoint) pushBanc.admin.delete(id); return ok({ success: true }); }
    case "test": return ok(pushBanc.admin.size ? { envoyes: pushBanc.admin.size, echecs: 0, retires: 0 } : { envoyes: 0, echecs: 0, retires: 0, aucun: true });
    case "apercu": {
      const m = b.message || { ...(b.annonce || {}), type: "promotion" };
      const v = verifierMessage({ ...m, audience: estTransactionnel(m.type) ? "une" : "toutes", cips: ["0000000"], repli_email: false, programme_pour: null });
      if (!v.ok) return ok({ erreurs: v.erreurs }, 400);
      return ok(pushBanc.admin.size ? { envoyes: pushBanc.admin.size, echecs: 0, retires: 0 } : { envoyes: 0, echecs: 0, retires: 0, aucun: true }); }
    case "estimer": return ok(estimationBanc(b));
    case "chercher": {
      if (Array.isArray(b.cips)) return ok({ pharmacies: b.cips.map(String).map(joignabiliteBanc).filter(Boolean) });
      const t = String(b.q || "").trim().toLowerCase();
      if (t.length < 2) return ok({ pharmacies: [] });
      return ok({ pharmacies: cipsExemple().map(joignabiliteBanc).filter(p => p && `${p.nom} ${p.cip} ${p.ville}`.toLowerCase().includes(t)).slice(0, 20) });
    }
    case "envoyer": {
      const v = verifierMessage(b.message || { ...(b.annonce || {}), type: "promotion" });
      if (!v.ok) return ok({ erreurs: v.erreurs }, 400);
      const deja = pushBanc.annonces.find(a => a.idem === b.idem);
      if (deja) return ok({ annonce: deja, deja: true });
      const m = v.message;
      const prog = m.programme_pour ? verifierProgrammation(m.programme_pour) : null;
      if (prog && !prog.ok) return ok({ erreurs: prog.erreurs }, 400);
      if (!prog && pushBanc.reglages.ouverture === "fermee" && !(m.audience === "une" && m.repli_email)) return ok({ error: "fermee" }, 409);
      const e = estimationBanc({ type: m.type, audience: m.audience, cips: m.cips });
      const une = m.audience === "une" ? joignabiliteBanc(m.cips[0]) : null;
      const email = m.repli_email ? (e.email?.telephone ? "non_requis" : e.email?.raison === "alerte_coupee" ? "alerte_coupee" : une?.adresses ? "envoye" : "aucune_adresse") : null;
      const maintenant = new Date().toISOString();
      const a = { id: `banc-${Date.now()}`, idem: b.idem, ...m, nb_cips: m.cips?.length || 0, destinataire_nom: une?.nom || null, admin_email: "pharmacien@elixirpharma.fr", source: "admin",
        ...(prog ? { statut: "programmee", programme_pour: prog.iso, created_at: maintenant }
          : { statut: "envoyee", erreur: null, nb_visees: e.visees, nb_plafonnees: e.plafonnees, nb_pharmacies: e.recevront, nb_appareils: e.appareils, nb_reussis: e.appareils,
            nb_echecs: 0, nb_retires: 0, email_statut: email, nb_emails: email === "envoye" ? une.adresses : email ? 0 : null, created_at: maintenant, finished_at: maintenant }) };
      pushBanc.annonces.unshift(a);
      if (!prog) for (const cip of (m.cips || [])) (pushBanc.envois[cip] ||= []).unshift({ id: Date.now() + Math.random(), categorie: m.categorie, type: m.type, titre: m.titre, source: "message", message: true,
        nb_appareils: joignabiliteBanc(cip)?.categories.includes(m.categorie) ? joignabiliteBanc(cip).appareils : 0, nb_reussis: joignabiliteBanc(cip)?.categories.includes(m.categorie) ? joignabiliteBanc(cip).appareils : 0,
        email: m.audience === "une" && email !== "non_requis" ? email : null, created_at: maintenant });
      return prog ? ok({ annonce: a, programmee: true }) : ok({ annonce: a }, 202);
    }
    case "message": { const a = pushBanc.annonces.find(x => x.id === b.id); return a ? ok({ annonce: a }) : ok({ error: "inconnu" }, 404); }
    case "annuler": {
      const a = pushBanc.annonces.find(x => x.id === b.id && ["programmee", "en_file"].includes(x.statut));
      if (!a) return ok({ error: "statut" }, 409);
      Object.assign(a, { statut: "annulee", annule_at: new Date().toISOString(), annule_par: "pharmacien@elixirpharma.fr" });
      return ok({ annonce: a });
    }
    case "relancer": return ok({ error: "statut" }, 409);
    case "historique": {
      if (b.cip) {
        const p = joignabiliteBanc(String(b.cip));
        return ok({ cip: String(b.cip), nom: p?.nom || null, envois: [...(pushBanc.envois[b.cip] || []), ...envoisExemple(String(b.cip))],
          appareils: p ? { appareils: p.appareils, plateformes: p.plateformes, categories: p.categories, derniere_visite: p.derniere_visite, derniere_notification: p.derniere_notification, en_echec: p.en_echec }
            : { appareils: 0, plateformes: [], categories: [] }, adresses: p?.adresses || 0 });
      }
      const prog = pushBanc.annonces.filter(a => a.statut === "programmee").sort((x, y) => x.programme_pour.localeCompare(y.programme_pour));
      return ok({ annonces: [...prog, ...pushBanc.annonces.filter(a => a.statut !== "programmee"), ...MESSAGES_EXEMPLE()] });
    }
    case "evenements": return ok({ evenements: EVENEMENTS_EXEMPLE().map(e => ({ ...e, pharmacie_nom: joignabiliteBanc(e.pharmacy_cip)?.nom || null })) });
    case "modeles": return ok({ modeles: pushBanc.modeles });
    case "modele_enregistrer": {
      const v = verifierModele(b.modele || {});
      if (!v.ok) return ok({ erreurs: v.erreurs }, 400);
      const meme = pushBanc.modeles.find(m => m.nom.toLowerCase() === v.modele.nom.toLowerCase());
      if (meme && b.remplacer !== true) return ok({ error: "doublon" }, 409);
      if (meme) { Object.assign(meme, v.modele, { updated_at: new Date().toISOString() }); return ok({ modele: meme, remplace: true }); }
      const m = { id: `banc-modele-${++pushBanc.n}`, ...v.modele, admin_email: "pharmacien@elixirpharma.fr", created_at: new Date().toISOString() };
      pushBanc.modeles.push(m); pushBanc.modeles.sort((x, y) => x.nom.localeCompare(y.nom, "fr"));
      return ok({ modele: m });
    }
    case "modele_supprimer": { pushBanc.modeles = pushBanc.modeles.filter(m => m.id !== b.id); return ok({ success: true }); }
    case "pharmacie": {
      const banc = b.cip === pharmacieBanc().cip ? [...appareilsBanc().values()].filter(d => d.id !== "banc-abonne").map(d => publicBanc(d)) : [];
      return ok({ appareils: banc, raison: null, disponible: true });
    }
    case "retirer_pharmacie": {
      let n = 0;
      if (b.cip === pharmacieBanc().cip) for (const [id] of appareilsBanc()) { if (!b.id || b.id === id) { appareilsBanc().delete(id); n++; } }
      else if (!pushBanc.retirees.has(b.cip)) { pushBanc.retirees.add(b.cip); n = PHARMACIES_EXEMPLE.find(p => p[1] === b.cip)?.[2].length || 0; }
      return ok({ success: true, retires: n });
    }
    default: return ok({ success: true });
  }
}

// ── Assistant Elixir : conversation du banc (docs/assistant-contrat.md, « API HTTP ») ──
// POST chat : réponse écrite d'avance ; pour « message », seul le tour_id part tout de suite et la réponse est servie
// par l'attente (GET ?tour=) : une étape d'abord (texte du serveur, d'après la carte), puis la réponse.
const ETAPES_FICTIVES = {
  document: "Je recherche vos factures…", documents: "Je recherche vos factures…", releve: "Je prépare votre relevé…",
  commande: "Je consulte vos commandes…", bons_livraison: "Je recherche vos bons de livraison…", recap_retour: "Je prépare le récapitulatif de votre demande…",
  transmission: "Je transmets votre demande à l'équipe Elixir…",
};
const toursDuBanc = new Map();   // tour_id → { message, erreur, etape, appels }
const ERREURS_CHAT = {
  "#401": [401, { error: "reconnexion" }], "#409": [409, { error: "tour_en_cours" }],
  "#410": [410, { error: "conversation_fermee", message: "Banc d'essai : conversation fermée ailleurs (exemple) : une nouvelle conversation s'ouvre." }],
  "#429": [429, { error: "quota", message: "Banc d'essai : quota de messages atteint (exemple), réessayez dans une heure." }],
  "#503": [503, { error: "indisponible", message: "Banc d'essai : l'assistant est momentanément indisponible (exemple)." }],
};
function reponseChatBanc(corps) {
  if (process.env.BANC_CHAT === "reconnexion") {   // le vrai parcours : etat → bouton + encart, ouverture → 401
    return corps.action === "etat" ? { statut: 200, corps: { disponible: false, mode: null, raison: "reconnexion", ouvert: true }, source: "fictif" }
      : { statut: 401, corps: { error: "reconnexion" }, source: "fictif" };
  }
  const texte = String(corps.texte || "");
  const essai = corps.action === "message" && Object.keys(ERREURS_CHAT).find((k) => texte.includes(k));
  if (essai) { const [statut, c] = ERREURS_CHAT[essai]; return { statut, corps: c, source: "fictif" }; }
  const r = reponseFictive({ fn: "chat", corps, pharmacie: pharmacieBanc(), admin: true });
  if (corps.action !== "message" || !r.tour_id) return { corps: r, source: "fictif" };
  const type = r.message?.ui_actions?.[0]?.type;
  if (toursDuBanc.size > 200) toursDuBanc.delete(toursDuBanc.keys().next().value);
  toursDuBanc.set(r.tour_id, { message: r.message, erreur: texte.includes("#erreur"), etape: ETAPES_FICTIVES[type] || null, appels: 0 });
  return { statut: 202, corps: { tour_id: r.tour_id }, source: "fictif" };
}
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function attenteFictive(q) {
  const t = toursDuBanc.get(q.tour);
  if (!t) return { statut: 404, corps: { error: "tour_inconnu" }, source: "fictif" };
  t.appels++;
  await pause(t.appels === 1 ? 700 : 1200);
  if (t.appels === 1) return { statut: 200, corps: { statut: "en_cours", etape: t.etape, message: null }, source: "fictif" };
  return { statut: 200, corps: t.erreur ? { statut: "erreur", etape: null, message: null } : { statut: "termine", etape: null, message: t.message }, source: "fictif" };
}

// GET chat-fichier : PDF d'une page ou classeur Excel d'essai, servis comme les vrais (attachment, no-store, nosniff)
function pdfFictif(lignes) {
  const texte = (l) => `(${l.replace(/[^\x20-\x7e]/g, "?").replace(/[\\()]/g, "\\$&")}) '`;
  const flux = ["BT", "/F1 13 Tf", "72 790 Td", "20 TL", ...lignes.map(texte), "ET"].join("\n");
  const objets = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(flux, "latin1")} >>\nstream\n${flux}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const positions = objets.map((o, i) => { const p = Buffer.byteLength(pdf, "latin1"); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${positions.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}
async function fichierFictif(q) {
  const id = String(q.id || "");
  const mention = ["Elixir Pharma - banc d'essai de l'Assistant Elixir", "Document fictif : aucune donnee reelle."];
  if (id === FICHIERS_FICTIFS.releve_xlsx) {
    const X = await import("xlsx");
    const XLSX = X.utils ? X : X.default;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[mention[0]], [mention[1]], [], ["Document", "Date", "Total TTC"],
      ["INV/2026/90412", "fictif", 1234.56], ["INV/2026/90388", "fictif", 487.2], ["RINV/2026/09021", "fictif", -86.4]]), "Relevé");
    return { corps: XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", nom: "Releve_banc_essai.xlsx" };
  }
  if (id === FICHIERS_FICTIFS.releve_pdf) return { corps: pdfFictif([...mention, "Releve des factures et avoirs emis (fictif)"]), type: "application/pdf", nom: "Releve_banc_essai.pdf" };
  if (id === FICHIERS_FICTIFS.facture) return { corps: pdfFictif([...mention, "Duplicata de facture INV/2026/90412 (fictif)"]), type: "application/pdf", nom: "Duplicata_INV_2026_90412.pdf" };
  // bons de livraison : VRAI duplicata (_chat-bl.js) sur les bons fictifs ; ?n=<rang> : un seul bon de l'autorisation
  const tous = BONS_FICTIFS(), seul = tous.findIndex((_, i) => id === idBonFictif(i));
  if (id === FICHIERS_FICTIFS.bl || seul >= 0) {
    const autorises = seul >= 0 ? [tous[seul]] : tous;
    const rang = q.n === undefined || q.n === "" ? null : Number(q.n);
    if (rang !== null && !(Number.isInteger(rang) && rang >= 0 && rang < autorises.length)) return null;
    const { blPdf, nomFichierBl } = await import("../../netlify/functions/_chat-bl.js");
    const odoo = (jour, heure) => new Date(`${jour}T${heure}:00`).toISOString().slice(0, 19).replace("T", " ");   // heure locale du banc → UTC
    const bons = (rang === null ? autorises : [autorises[rang]]).map((b, i) => ({ id: i + 1, numero: b.numero, date_done: odoo(b.date, b.heure),
      origine: b.renvoi ? "Retour de EP/IN/31007" : b.commande, commande: b.commande, reference_client: b.commande ? "BC 4821 (fictif)" : null, renvoi: b.renvoi,
      adresse: { nom: "PHARMACIE D'ESSAI", rue: "1 rue de l'Essai", rue2: null, cp: "75001", ville: "PARIS", pays: "France" },
      lignes: b.lignes.map((l) => ({ ...l, unite: "Unité(s)" })), restes: b.restes.map((r) => ({ ...r, unite: "Unité(s)" })) }));
    return { corps: await blPdf(bons), type: "application/pdf", nom: nomFichierBl(bons) };
  }
  return null;
}
function envoieFichier(res, f, log) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Banc", encodeURIComponent("fictif"));
  if (!f) { res.statusCode = 404; res.setHeader("Content-Type", "application/json; charset=utf-8"); return res.end(JSON.stringify({ error: "introuvable" })); }
  log(`GET chat-fichier → fichier d'essai ${f.nom}`);
  res.statusCode = 200;
  res.setHeader("Content-Type", f.type);
  res.setHeader("Content-Disposition", `attachment; filename="${f.nom}"`);
  return res.end(f.corps);
}

export default function bancEssai() {
  return {
    name: "elixir-banc-essai",
    apply: "serve",   // jamais dans « vite build »
    configureServer(server) {
      if (process.env.BANC === "0") return;
      const log = (m) => server.config.logger.info(`[banc] ${m}`, { timestamp: true });
      const latence = Math.max(0, parseInt(process.env.BANC_LATENCE) || 0);
      if (!existsSync(DOSSIER_GET)) server.config.logger.warn("[banc] aucune donnée figée : lancez « npm run banc:capture » (lectures GET de la production, une fois)");
      // stockage des photos privé (simulation) : bascule à chaud, sans redémarrer le banc
      let stockagePrive = process.env.BANC_PHOTOS === "prive";
      if (stockagePrive) log("stockage des photos PRIVÉ (BANC_PHOTOS=prive) : les adresses /banc-photos/ répondent 400 « Bucket not found »");
      server.middlewares.use("/banc-photos/_stockage", (req, res) => {
        const p = new URLSearchParams(String(req.url || "").split("?")[1] || "").get("prive");
        if (p === "1" || p === "0") { stockagePrive = p === "1"; log(`stockage des photos ${stockagePrive ? "PRIVÉ (adresses en 400)" : "public"}`); }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify({ stockage: stockagePrive ? "prive" : "public" }));
      });
      // photos envoyées sur le banc (product-upload-image) : « no-cache », comme le Storage (relevé du 20/10/2026)
      server.middlewares.use("/banc-photos/elixir-images/products", (req, res) => {
        const nom = basename(String(req.url || "").split("?")[0]);   // clé [\w-] : rien à décoder
        const ext = /^[\w-]{1,80}\.(jpg|png|webp)$/.exec(nom)?.[1];
        const fichier = resolve(DOSSIER_PHOTOS, nom);
        // réponses d'erreur du Storage (relevé du 20/10/2026) : 400 en JSON, lisible d'une autre origine, jamais mise en
        // cache ; bucket privé ou absent → code NoSuchBucket, fichier absent d'un bucket public → code NoSuchKey (lus par
        // diagnostiquerStockage et la sonde d'avant l'envoi, photo-manuelle.js)
        const erreur = (corps) => {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("Access-Control-Allow-Origin", "*");
          return res.end(JSON.stringify({ statusCode: "404", ...corps }));
        };
        if (stockagePrive) return erreur({ error: "Bucket not found", message: "Bucket not found", code: "NoSuchBucket" });
        if (!ext || !existsSync(fichier)) return erreur({ error: "not_found", message: "Object not found", code: "NoSuchKey" });
        res.setHeader("Content-Type", ext === "jpg" ? "image/jpeg" : `image/${ext}`);
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Access-Control-Allow-Origin", "*");
        return res.end(readFileSync(fichier));
      });
      server.middlewares.use("/banc-gp", (req, res) => {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        try { res.end(JSON.stringify(reglerGp(new URLSearchParams(String(req.url || "").split("?")[1] || "")))); }
        catch (e) { res.statusCode = 400; res.end(JSON.stringify({ error: e.message })); }
      });
      // contingentement : scénario à chaud (quota-banc.mjs) ; sans paramètre, scénario actuel
      if (modeQuota() !== "normal") log(`contingentement : scénario ${modeQuota()} (BANC_QUOTA)`);
      server.middlewares.use("/banc-quota", (req, res) => {
        const p = new URLSearchParams(String(req.url || "").split("?")[1] || ""), m = p.get("mode");
        if (m && modeQuota(m) === m) log(`contingentement : scénario ${m}`);
        if (p.get("raz") === "1") { razQuota(); log("contingentement : commandes du banc remises à zéro"); }
        if (p.has("retard")) log(`contingentement : quota-status répond après ${retardQuota(p.get("retard"))} ms`);
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify({ mode: modeQuota(), retard: retardQuota() }));
      });
      // API des pharmacies : /api/v1/* servi par le vrai routeur (réponses brutes : problem+json, en-têtes de débit)
      server.middlewares.use("/api/v1", async (req, res) => {
        try {
          const brut = await litCorps(req);
          const r = await repondreApi({ fn: "api-v1", methode: String(req.method || "GET").toUpperCase(), url: `/api/v1${req.url || ""}`, corps: brut || null, entetes: req.headers });
          res.statusCode = r.statut;
          for (const [k, v] of Object.entries(r.entetes)) res.setHeader(k, v);
          res.setHeader("X-Banc", encodeURIComponent(r.source));
          res.end(r.texte);
        } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: `Banc d'essai : ${e.message}` })); }
      });
      server.middlewares.use("/.netlify/functions", async (req, res) => {
        const methode = String(req.method || "GET").toUpperCase();
        const url = req.url || "/";
        const envoie = (statut, corps, source) => {
          res.statusCode = statut;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("X-Banc", encodeURIComponent(source));
          res.end(JSON.stringify(corps));
        };
        try {
          if (latence) await new Promise(r => setTimeout(r, latence));
          if (methode === "OPTIONS") { res.statusCode = 204; return res.end(); }
          if (decoupe(url).fn === "demo") {
            const r = await demoBanc({ httpMethod: methode, headers: req.headers,
              queryStringParameters: decoupe(url).query, body: await litCorps(req) });
            res.statusCode = r.statusCode;
            for (const [k, v] of Object.entries(r.headers || {})) res.setHeader(k, v);
            return res.end(r.isBase64Encoded ? Buffer.from(r.body, "base64") : r.body);
          }
          if (methode === "GET" || methode === "HEAD") {
            const { fn: f, query: q } = decoupe(url);
            if (f === "chat-fichier") return envoieFichier(res, await fichierFictif(q), log);
            if (f === "peremption") { const r = await repondrePeremption({ methode: "GET", url, corps: null }); if (r) return envoie(r.statut, r.corps, r.source); }
            if (f === "products-get" || f === "products-sections") {
              const r = await repondreSections({ methode: "GET", fn: f, query: q, entetes: req.headers, produits, catalogue: catalogueLocal });
              if (r) return envoie(r.statut, r.corps, r.source);
            }
            if (f === "quota-liste") { const r = repondreQuota({ methode: "GET", fn: f }); return envoie(r.statut, r.corps, r.source); }
            if (f === "api-admin") { const r = await repondreApi({ fn: f, methode, url, corps: null, entetes: req.headers }); return envoie(r.statut, JSON.parse(r.texte), r.source); }
            if (f === "odoo-catalog" && q.expiry_months) { const c = await cataloguePeremption(); if (c) return envoie(200, c, "banc péremption (prix du site à jour)"); }
            if (f === "accueil-offres" && !q.verifier && mondePeremption()) {
              // carte « Péremption courte » : règle du serveur sur la page du monde du banc (remises facturées seulement)
              const r = reponseGet(url);
              const m = mondePeremption(); if (m.pret) await m.pret;
              oublierMemo();
              const lu = await lirePeremption({ peremption: () => m.X.etatPublic(), maintenant: () => Date.now() });
              const ev = evaluerOutil("peremption", { outils: { peremption: lu }, menus: { caches: new Set() } }, Date.now());
              const corps = { ...r.corps, ...(r.corps?.outils_etat ? { outils_etat: { ...r.corps.outils_etat, peremption: ev } } : {}),
                vedettes: r.corps?.vedettes ? { ...r.corps.vedettes, items: r.corps.vedettes.items.map(i => (i.outil === "peremption" ? { ...i, chiffres: ev.chiffres } : i)) } : r.corps?.vedettes };
              return envoie(200, corps, "figé + carte Péremption du banc");
            }
            const r = f === "chat" && q.tour ? await attenteFictive(q) : reponseGet(url);
            if (r.statut !== 200) log(`GET ${url.slice(0, 120)} → ${r.statut} (${r.source})`);
            return envoie(r.statut, r.corps, r.source);
          }
          const { fn } = decoupe(url);
          const brut = await litCorps(req);
          let corps; try { corps = brut ? JSON.parse(brut) : null; } catch { corps = brut; }
          if (["pharmacy-otp-send", "pharmacy-otp-verify"].includes(fn) && estAdresseRelecture(corps?.email)) {
            const r = await porteDemo(fn === "pharmacy-otp-send" ? "envoi" : "verification",
              { event: { httpMethod: methode, headers: req.headers }, email: corps.email, code: corps.token }, depsDemo);
            return envoie(r.statusCode, r.corps, "porte de relecture (vrai code)");
          }
          const gp = await repondreGp({ fn, methode, corps });
          if (gp) return envoie(gp.statut, gp.corps, gp.source);
          const crm = await repondreCrm({ fn, methode, corps: brut, entetes: req.headers });
          if (crm) return envoie(crm.statut, JSON.parse(crm.texte || "null"), crm.source);
          const fichier = journalise({ methode, url, fn, corps, entetes: req.headers });
          if (fn === "peremption") {
            const rp = await repondrePeremption({ methode, url, corps });
            if (rp) { log(`${methode} peremption (${corps?.action || "?"}) → ${rp.statut} (vrai code, faux Odoo), journal ${fichier}`); return envoie(rp.statut, rp.corps, rp.source); }
          }
          if (fn === "products-upsert") {
            const rs = await repondreSections({ methode, fn, corps, entetes: req.headers, produits, catalogue: catalogueLocal, campagnes: () => fige("campaign-get") || [] });
            if (rs) { log(`${methode} products-upsert (${corps?.action || "?"}) ${corps?.product?.cip || ""} → ${rs.statut} (mémoire du banc), journal ${fichier}`); return envoie(rs.statut, rs.corps, rs.source); }
          }
          const ra = await repondreApi({ fn, methode, url, corps: brut, entetes: req.headers });
          if (ra) { log(`${methode} ${fn} (${corps?.action || "?"}) → ${ra.statut} (vrai code, mémoire du banc), journal ${fichier}`); return envoie(ra.statut, JSON.parse(ra.texte), ra.source); }
          const rq = repondreQuota({ methode, fn, commandes: commandesDuBanc });
          if (rq) {
            if (rq.retard) await new Promise(r => setTimeout(r, rq.retard));   // lecture Odoo lente (/banc-quota?retard=…)
            log(`${methode} ${fn} → ${rq.statut} (${rq.source}), journal ${fichier}`); return envoie(rq.statut, rq.corps, rq.source);
          }
          const r = reponsePost({ fn, methode, corps, query: Object.fromEntries(new URL(url, "http://banc.local").searchParams) });
          log(`${methode} ${fn}${corps?.action ? ` (${corps.action})` : ""} → rien n'est parti, journal ${fichier}`);
          return envoie(r.statut || 200, r.corps, r.source);
        } catch (e) {
          server.config.logger.error(`[banc] ${methode} ${url} : ${e.message}`);
          return envoie(500, { error: `Banc d'essai : ${e.message}` }, "erreur");
        }
      });
    },
  };
}
