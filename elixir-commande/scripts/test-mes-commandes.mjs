// Tests de « Mes commandes » (netlify/functions/mes-commandes.js) : node scripts/test-mes-commandes.mjs
// Hors ligne : faux Odoo, faux Supabase et faux jetons de test-chat-perimetre.mjs. Aucun appel réseau, aucune écriture.
// Couvre : identité (sans jeton, compte sans fiche, compte limité, admin « pour une pharmacie ») ; liste tous canaux
// (site, logiciel, saisie) et commandes du site pas encore dans Odoo ; filtres, recherche, bornes de période ; détail ;
// cloisonnement (commande, bon ou facture d'une autre pharmacie = introuvable, aucune autorisation créée) ; bons de
// livraison (jamais un retour) ; facture (PDF d'origine seulement) ; quota de fichiers ; garde des appels Odoo
// (société 2, filtre de la fiche, lecture seule, aucun champ interdit).
import { creerFauxOdoo, jeuOdoo, creerFauxSb, fauxJetons, MAINTENANT, evenement, controlerAppels, CHAMPS_INTERDITS } from "./test-chat-perimetre.mjs";
import { traiter } from "../netlify/functions/mes-commandes.js";

const log = console.log;
console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith('{"app":"assistant"')) return; log(...a); };
let ok = 0, ko = 0;
const eq = (label, got, exp) => { if (JSON.stringify(got) === JSON.stringify(exp)) ok++; else { ko++; log("✗", label, "→", JSON.stringify(got), "attendu", JSON.stringify(exp)); } };
const vrai = (label, cond, detail = "") => { if (cond) ok++; else { ko++; log("✗", label, detail); } };

const faux = creerFauxOdoo(jeuOdoo());
const fsb = creerFauxSb();
function creerFauxStock(dejaComptes = 0) {
  const crees = [];
  return { crees, fichiers: { async creer(o) { crees.push(structuredClone(o)); return `${String(crees.length).padStart(4, "0")}${"a".repeat(28)}`; } },
    compter: { async fichiers() { return dejaComptes; } } };
}
const stock = creerFauxStock();
const deps = { odoo: faux.odoo, sb: fsb.sb, stock, maintenant: MAINTENANT, reglages: {}, ...fauxJetons };
// une adresse IP par appel : la limite de débit (40 par minute et par IP) n'est pas l'objet de ces tests, sauf le dernier
let ip = 0;
const adresse = () => ({ "x-nf-client-connection-ip": `192.0.2.${(++ip % 250) + 1}` });
const appel = async (evt, d = deps) => { const r = await traiter(evt, d); let corps = null; try { corps = JSON.parse(r.body); } catch { /* corps vide */ } return { code: r.statusCode, corps, entetes: r.headers }; };
const get = (jeton, q = {}, d = deps, extra = {}) => appel({ ...evenement(jeton, { ...adresse(), ...extra }), queryStringParameters: q }, d);
const post = (jeton, corps, d = deps) => appel({ ...evenement(jeton, adresse()), httpMethod: "POST", body: typeof corps === "string" ? corps : JSON.stringify(corps) }, d);
const refs = (r) => (r.corps?.commandes || []).map(c => c.reference);

// ── Identité ──
eq("sans jeton → 401", await get(null).then(r => [r.code, r.corps]), [401, { error: "reconnexion" }]);
eq("jeton inconnu → 401", (await get("jeton-zzz")).code, 401);
eq("compte sans ligne elixir_pharmacies → 403 fiche", await get("jeton-x").then(r => [r.code, r.corps]), [403, { error: "fiche" }]);
eq("adresse non confirmée → 401", (await get("jeton-nonconf")).code, 401);
eq("ancienne adresse (plus sur la fiche) → compte limité", await get("jeton-ancien").then(r => [r.code, r.corps]), [403, { error: "compte_limite" }]);
eq("compte sans CIP → compte limité", await get("jeton-c").then(r => [r.code, r.corps]), [403, { error: "compte_limite" }]);
eq("admin sans pharmacie choisie → 403", await get("jeton-admin").then(r => [r.code, r.corps]), [403, { error: "fiche" }]);
eq("méthode PUT → 405", (await appel({ ...evenement("jeton-a", adresse()), httpMethod: "PUT" })).code, 405);
eq("aperçu de branche → 404", (await get("jeton-a", {}, deps, { host: "deploy-preview-12--commandes-elixir.netlify.app" })).code, 404);

// ── Liste tous canaux ──
const liste = await get("jeton-a");
eq("liste : 200", liste.code, 200);
eq("liste : jamais mise en cache", liste.entetes["Cache-Control"], "no-store");
eq("liste : période = 6 mois jusqu'à aujourd'hui", liste.corps.periode, { debut: "2026-04-19", fin: "2026-10-19" });
eq("liste : commandes de A, la plus récente d'abord", refs(liste), ["S300005", "S300004", "S300008", "S300009", "S300003", "S300002", "S300001", "S300010"]);
eq("liste : total et pages", [liste.corps.total, liste.corps.page, liste.corps.pages], [8, 1, 1]);
vrai("liste : les trois origines sont des libellés connus", liste.corps.commandes.every(c => ["site", "logiciel", "saisie"].includes(c.origine)));
eq("liste : une commande du site est reconnue", liste.corps.commandes.find(c => c.reference === "S300002")?.origine, "site");
eq("liste : factures portées par la commande", liste.corps.commandes.find(c => c.reference === "S300003")?.factures, ["INV/2026/40002", "INV/2026/40003"]);
eq("liste : avoir porté par la commande", liste.corps.commandes.find(c => c.reference === "S300010")?.avoirs, ["RINV/2026/00502"]);
eq("liste : commandes du site pas encore dans Odoo", liste.corps.en_attente.map(s => s.reference_site), ["1792400000000", "1792600000000", "1792300000000"]);
vrai("liste : aucune commande d'une autre pharmacie", !JSON.stringify(liste.corps).includes("S300006") && !JSON.stringify(liste.corps).includes("1792500000000"));
vrai("liste : pas de libellé venu d'une commande non vérifiée", !JSON.stringify(liste.corps).includes("rappel de lot"));

eq("filtre « en cours »", refs(await get("jeton-a", { etat: "en_cours" })), ["S300005"]);
eq("filtre « facturées » : pas de commandes en attente du site", (await get("jeton-a", { etat: "facturees" })).corps.en_attente, []);
vrai("filtre inconnu → toutes", refs(await get("jeton-a", { etat: "x' or 1=1" })).length === 8);
eq("recherche par référence", refs(await get("jeton-a", { recherche: "S300003" })), ["S300003"]);
eq("recherche : commande d'une autre pharmacie → rien", refs(await get("jeton-a", { recherche: "S300006" })), []);
eq("recherche : pas de commandes en attente mêlées", (await get("jeton-a", { recherche: "S300003" })).corps.en_attente, []);
eq("période choisie", refs(await get("jeton-a", { debut: "2026-09-01", fin: "2026-09-30" })), ["S300009", "S300003", "S300002", "S300001"]);
eq("période : plus ancienne que la profondeur → ramenée à 6 mois", (await get("jeton-a", { debut: "2020-01-01" })).corps.periode.debut, "2026-04-19");
eq("période : date illisible ignorée", (await get("jeton-a", { debut: "hier", fin: "2026-13-45" })).corps.periode, { debut: "2026-04-19", fin: "2026-10-19" });
eq("page hors bornes → liste vide, total inchangé", await get("jeton-a", { page: "9" }).then(r => [refs(r), r.corps.total, r.corps.en_attente]), [[], 8, []]);
eq("pharmacie B ne voit que les siennes", refs(await get("jeton-b")), ["S300006"]);

// ── Détail ──
const det = await get("jeton-a", { reference: "S300005" });
eq("détail : 200, une commande", [det.code, det.corps.commandes.length, det.corps.site], [200, 1, null]);
eq("détail : lignes commandé / servi / non servi", det.corps.commandes[0].lignes, [{ produit: "DOLIPRANE 1000 mg cp B/8", cip: "3400930000011", commande: 10, servi: 6, non_servi: 4 }]);
eq("détail : étapes", det.corps.commandes[0].etapes.map(e => [e.cle, e.fait]), [["recue", true], ["preparation", true], ["sortie", false], ["facturee", false]]);
eq("détail : commande d'une autre pharmacie → 404", await get("jeton-a", { reference: "S300006" }).then(r => [r.code, r.corps]), [404, { error: "introuvable" }]);
eq("détail : référence inconnue → même réponse", await get("jeton-a", { reference: "S999999" }).then(r => [r.code, r.corps]), [404, { error: "introuvable" }]);
eq("détail : référence mal formée → 404", (await get("jeton-a", { reference: "S300005'); --" })).code, 404);
const detSite = await get("jeton-a", { reference: "1792400000000" });
eq("détail : commande du site pas encore dans Odoo", [detSite.code, detSite.corps.commandes.length, detSite.corps.site?.reference_site], [200, 0, "1792400000000"]);
eq("détail : commande du site d'une autre pharmacie → 404", (await get("jeton-a", { reference: "1792500000000" })).code, 404);

// ── Bons de livraison ──
const bons = await post("jeton-a", { action: "bons", reference: "S300003" });
eq("bons : autorisation créée, le retour reçu n'en fait pas partie", [bons.code, bons.corps.bons.map(b => b.numero), bons.corps.ensemble], [200, ["EP/OUT/1003"], 1]);
eq("bons : autorisation = fiche, 15 min, bons de la commande seulement", stock.crees.at(-1), { odoo_id: 100, type: "bl", params: { picking_ids: [5003] }, ttl_min: 15, usages_max: 6 });
vrai("bons : identifiant de fichier renvoyé", /^[0-9a-f]{32}$/.test(bons.corps.fichier_id || ""));
const bons10 = await post("jeton-a", { action: "bons", reference: "S300010" });
eq("bons : deux sorties de la même commande, rang de chacune", bons10.corps.bons.map(b => [b.numero, b.rang]).sort(), [["EP/OUT/1013", stock.crees.at(-1).params.picking_ids.indexOf(5013)], ["EP/OUT/1014", stock.crees.at(-1).params.picking_ids.indexOf(5014)]]);
let avant = stock.crees.length;
const pasSortie = await post("jeton-a", { action: "bons", reference: "S300005" });
eq("bons : commande pas encore sortie → message, aucune autorisation", [pasSortie.code, pasSortie.corps.fichier_id, pasSortie.corps.bons, stock.crees.length], [200, null, [], avant]);
const bonsAutre = await post("jeton-a", { action: "bons", reference: "S300006" });
eq("bons : commande d'une autre pharmacie → même réponse qu'une commande sans bon", [bonsAutre.corps.fichier_id, bonsAutre.corps.bons, bonsAutre.corps.message, stock.crees.length], [null, [], pasSortie.corps.message, avant]);
eq("bons : référence qui n'est pas une commande → 404", (await post("jeton-a", { action: "bons", reference: "EP/OUT/1006" })).code, 404);

// ── Factures ──
const facture = await post("jeton-a", { action: "facture", numero: "INV/2026/40001" });
eq("facture : autorisation créée", [facture.code, facture.corps.numero], [200, "INV/2026/40001"]);
eq("facture : autorisation = fiche, pièce, 3 usages", stock.crees.at(-1), { odoo_id: 100, type: "facture", params: { move_id: 1001, numero: "INV/2026/40001" }, ttl_min: 15, usages_max: 3 });
avant = stock.crees.length;
eq("facture d'une autre pharmacie → 404", await post("jeton-a", { action: "facture", numero: "INV/2026/40050" }).then(r => [r.code, r.corps, stock.crees.length]), [404, { error: "introuvable" }, avant]);
eq("facture d'une autre société → 404", (await post("jeton-a", { action: "facture", numero: "INV/2026/90001" })).code, 404);
eq("facture en brouillon → 404", (await post("jeton-a", { action: "facture", numero: "INV/2026/40004" })).code, 404);
eq("facture sans numéro → 404", (await post("jeton-a", { action: "facture" })).code, 404);
const sansPdf = await post("jeton-a", { action: "facture", numero: "RINV/2026/00501" });
eq("avoir sans PDF émis → message, aucune autorisation", [sansPdf.code, sansPdf.corps.fichier_id, !!sansPdf.corps.message, stock.crees.length], [200, null, true, avant]);

// ── Quota de fichiers (20 par 24 h par défaut) ──
const plein = creerFauxStock(20);
const q1 = await post("jeton-a", { action: "bons", reference: "S300003" }, { ...deps, stock: plein });
eq("quota atteint : bons listés mais aucune autorisation", [q1.corps.fichier_id, q1.corps.bons.length, /^Limite de 20 fichiers/.test(q1.corps.message), plein.crees.length], [null, 1, true, 0]);
const q2 = await post("jeton-a", { action: "facture", numero: "INV/2026/40001" }, { ...deps, stock: plein });
eq("quota atteint : facture refusée avec message", [q2.corps.fichier_id, /^Limite de 20 fichiers/.test(q2.corps.message), plein.crees.length], [null, true, 0]);

// ── Actions et corps ──
eq("action inconnue → 400", (await post("jeton-a", { action: "supprimer" })).code, 400);
eq("corps illisible → 400", (await post("jeton-a", "{pas du json")).code, 400);
eq("le corps ne choisit pas la pharmacie", refs(await appel({ ...evenement("jeton-a", adresse()), queryStringParameters: { pour_odoo_id: "200" } })), refs(liste));

// ── Admin « pour une pharmacie » ──
eq("admin pour la fiche 100 : ses commandes", refs(await get("jeton-admin", { pour_odoo_id: "100" })), refs(liste));
eq("admin pour la fiche 200", refs(await get("jeton-admin", { pour_odoo_id: "200" })), ["S300006"]);
eq("admin, fiche inconnue → 403", (await get("jeton-admin", { pour_odoo_id: "999999" })).code, 403);
eq("admin, bons par le corps", (await post("jeton-admin", { action: "bons", reference: "S300003", pour_odoo_id: 100 })).corps.bons.length, 1);

// ── Garde : lecture seule, société 2, filtre de la fiche, aucun champ interdit ──
eq("appels Odoo conformes", controlerAppels(faux.appels, [100, 200]), []);
vrai("aucune écriture dans Odoo", faux.appels.every(a => ["search_read", "search_count", "search"].includes(a.method)));
vrai("aucun champ interdit dans une réponse", ![liste, det, detSite, bons, facture].some(r => CHAMPS_INTERDITS.some(c => new RegExp(`"${c}"`).test(JSON.stringify(r.corps)))));
vrai("aucun prix ni montant dans la liste", !/"(prix|montant|total_ht|amount[a-z_]*|price[a-z_]*)"/.test(JSON.stringify(liste.corps)));

// ── Limite de débit : 40 par minute et par adresse ──
let dernier = 0;
for (let i = 0; i < 42; i++) dernier = (await traiter({ ...evenement("jeton-a", { "x-nf-client-connection-ip": "198.51.100.7" }), queryStringParameters: { etat: "en_cours" } }, deps)).statusCode;
eq("au-delà de 40 appels par minute → 429", dernier, 429);

log(`${ok} OK, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
