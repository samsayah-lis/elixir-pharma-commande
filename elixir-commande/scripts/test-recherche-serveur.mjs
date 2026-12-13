// Hors ligne : node scripts/test-recherche-serveur.mjs
// La fonction odoo-catalog branchée sur le moteur (_recherche.js), face à un Supabase simulé : lecture paginée de
// l'index, relecture des lignes retenues (prix et stock du moment), ordre du classement, repli sur l'ancienne recherche.
process.env.SUPABASE_URL = "https://exemple.invalid";
process.env.SUPABASE_KEY = "cle-de-test";
let ok = 0, ko = 0;
const eq = (label, obtenu, attendu) => {
  if (JSON.stringify(obtenu) === JSON.stringify(attendu)) ok++;
  else { ko++; console.log("✗", label, "→", JSON.stringify(obtenu), "attendu", JSON.stringify(attendu)); }
};

// catalogue simulé : 2 350 produits de remplissage + les Doliprane du relevé
const NOMS = ["CODOLIPRANE 500 mg/30 mg (paracétamol, codéine), comprimés (B/16)", "DOLIPRANE 1 000 mg (paracétamol), comprimés (B/8)",
  "DOLIPRANE 1000 mg (paracétamol), gélules (B/8)", "DOLIPRANE 500 mg (paracétamol), comprimés (B/16)", "DOLIPRANELIQUIZ 1000MG 8 STICKS"];
const base = [];
for (let i = 0; i < 2350; i++) base.push({ cip: String(3400930000000 + i), barcode: String(3700000000000 + i), name: `PRODUIT${i} ESSAI ${i % 7} mg`, in_stock: i % 2 === 0 });
NOMS.forEach((name, i) => base.push({ cip: String(3400950000000 + i), barcode: "", name, in_stock: true }));
// fiche sans prix (0 €) : jamais montrée aux pharmacies tant qu'elle n'est pas corrigée
base.push({ cip: "3400950000099", barcode: "", name: "DOLIPRANE 300 mg SANS PRIX", in_stock: false, list_price: 0 });
base.sort((a, b) => a.cip.localeCompare(b.cip));
const prix = (p) => ({ ...p, list_price: p.list_price ?? 2.5, discounted_price: p.list_price === 0 ? null : 2.1, discount_pct: 16, price_tiers: null, earliest_expiry: null, updated_at: "2026-12-13" });

const etat = { pagesIndex: 0, lectures: 0, anciennes: 0, panneIndex: false, indexTronque: false, rupture: null, sansPaliers: false };
const reponse = (corps, { status = 200, entetes = {} } = {}) => ({ ok: status < 400, status, headers: new Headers(entetes),
  json: async () => corps, text: async () => (typeof corps === "string" ? corps : JSON.stringify(corps)) });
globalThis.fetch = async (url, { headers = {} } = {}) => {
  const u = new URL(url), select = u.searchParams.get("select");
  if (select === "cip,barcode,name,in_stock,list_price") {                      // lecture de l'index, par pages de 1 000
    etat.pagesIndex++;
    if (etat.panneIndex) return reponse("panne", { status: 500 });
    const [de, a] = headers.Range.split("-").map(Number);
    const lignes = base.slice(de, a + 1).map(({ cip, barcode, name, in_stock, list_price = 2.5 }) => ({ cip, barcode, name, in_stock, list_price }));
    return reponse(etat.indexTronque && de > 0 ? [] : lignes, { entetes: { "Content-Range": `${de}-${de + lignes.length - 1}/${base.length}` } });
  }
  if (u.searchParams.get("cip")?.startsWith("in.(")) {               // relecture des lignes retenues
    etat.lectures++;
    if (etat.sansPaliers && select.includes("price_tiers")) return reponse('column "price_tiers" does not exist', { status: 400 });
    const cips = u.searchParams.get("cip").slice(4, -1).split(",").map(c => c.replace(/"/g, ""));
    // ordre volontairement inversé : la fonction doit rétablir celui du classement
    return reponse(base.filter(p => cips.includes(p.cip)).reverse().map(p => prix(p.cip === etat.rupture ? { ...p, in_stock: false } : p)));
  }
  etat.anciennes++;                                                    // ancienne recherche (repli)
  const motif = (u.searchParams.get("name") || "").replace(/^ilike\.\*|\*$/g, "").toLowerCase();
  const avecPrix = u.searchParams.get("list_price") === "gt.0";
  return reponse(base.filter(p => p.name.toLowerCase().includes(motif)).map(prix).filter(p => !avecPrix || p.list_price > 0));
};

const charger = async (n) => (await import(`../netlify/functions/odoo-catalog.js?essai=${n}`)).handler;
const appel = async (handler, q, plus = {}) => {
  const r = await handler({ httpMethod: "GET", headers: {}, queryStringParameters: { q, limit: "100", ...plus } });
  return { status: r.statusCode, ...JSON.parse(r.body) };
};
const noms = (r) => r.products.map(p => p.name.split(" ")[0]);

{
  const h = await charger(1);
  const r = await appel(h, "doliprane");
  eq("doliprane : les Doliprane d'abord, Codoliprane en dernier (ordre du classement rétabli après relecture)",
    r.products.map(p => p.name.split(" ")[0]), ["DOLIPRANE", "DOLIPRANE", "DOLIPRANE", "DOLIPRANELIQUIZ", "CODOLIPRANE"]);
  eq("index lu en entier, par pages de 1 000", etat.pagesIndex, 3);
  eq("résultats relus avec leurs prix", [r.products[0].list_price, r.products[0].discounted_price, r.total], [2.5, 2.1, 5]);
  const avant = etat.pagesIndex;
  eq("doliprane 1g = doliprane 1000 = doliprane 1 000 mg", [noms(await appel(h, "doliprane 1g")).length, noms(await appel(h, "doliprane 1000")).length, noms(await appel(h, "doliprane 1 000 mg")).length], [3, 3, 3]);
  eq("index gardé en mémoire d'une recherche à l'autre", etat.pagesIndex, avant);
  const faute = await appel(h, "doliparne");
  eq("faute de frappe : résultats et phrase", [faute.products.length, faute.message, faute.correction], [5, "Résultats pour « doliprane ».", "doliprane"]);
  const dosage = await appel(h, "doliprane 750 mg");
  eq("dosage inexistant : autres présentations, signalées", [dosage.products.length, dosage.note, /dosage/.test(dosage.message)], [5, "autres_dosages", true]);
  const codes = await appel(h, "3400950000002 3400999999999 3400950000001");
  eq("codes collés : dans l'ordre, introuvables listés", [codes.products.map(p => p.cip), codes.introuvables, codes.message],
    [["3400950000002", "3400950000001"], ["3400999999999"], "1 code introuvable : 3400999999999"]);
  eq("aucun résultat : liste vide, pas d'erreur", [(await appel(h, "zzzzqqqq")).status, (await appel(h, "zzzzqqqq")).products.length], [200, 0]);
  eq("saisie d'une lettre : rien, sans lecture", (await appel(h, "d")).products.length, 0);
  // stock relu à chaque recherche : un produit tombé en rupture depuis le chargement de l'index
  etat.rupture = "3400950000001";
  eq("« en stock seulement » : stock du moment, pas celui de l'index", (await appel(h, "doliprane 1000", { stock_only: "1" })).products.map(p => p.cip), ["3400950000002", "3400950000004"]);
  eq("sans le filtre : le produit reste, marqué en rupture", (await appel(h, "doliprane 1000")).products.find(p => p.cip === "3400950000001")?.in_stock, false);
  etat.rupture = null;
  // produits sans prix : masqués aux pharmacies, visibles de l'admin (?sans_prix=1)
  const sans = await appel(h, "doliprane 300");   // le seul 300 mg est sans prix : la page propose les autres dosages, et le dit
  eq("produit sans prix : absent de la recherche", [sans.products.some(p => p.cip === "3400950000099"), sans.note], [false, "autres_dosages"]);
  eq("produit sans prix : absent aussi par son code", (await appel(h, "3400950000099")).products.length, 0);
  eq("produit sans prix : absent de « doliprane »", (await appel(h, "doliprane")).products.some(p => p.cip === "3400950000099"), false);
  eq("admin (?sans_prix=1) : le produit sans prix est trouvé", (await appel(h, "doliprane 300", { sans_prix: "1" })).products.map(p => p.cip), ["3400950000099"]);
  etat.sansPaliers = true;
  eq("colonne des paliers absente : résultats servis sans elle", (await appel(h, "doliprane 500")).products.length, 2);
  etat.sansPaliers = false;
}
{
  // index illisible : ancienne recherche, jamais une erreur
  etat.panneIndex = true; etat.anciennes = 0;
  const h = await charger(2);
  const r = await appel(h, "doliprane");
  eq("index en panne : ancienne recherche servie, sans les produits sans prix", [r.status, r.products.length, etat.anciennes], [200, 5, 1]);
  eq("index en panne, admin : produits sans prix compris", (await appel(h, "doliprane", { sans_prix: "1" })).products.length, 6);
  etat.panneIndex = false;
}
{
  // lecture incomplète de l'index : refusée (un index troué ferait croire à des produits absents)
  etat.indexTronque = true; etat.anciennes = 0;
  const h = await charger(3);
  const r = await appel(h, "doliprane");
  eq("index incomplet : refusé, ancienne recherche servie", [r.status, r.products.length, etat.anciennes], [200, 5, 1]);
  etat.indexTronque = false;
  eq("index relu à la recherche suivante", [(await appel(h, "doliprane 1g")).products.length, etat.anciennes], [3, 1]);
}
console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);
