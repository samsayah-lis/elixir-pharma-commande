// Tests de la fonction « favoris » (favoris de la pharmacie, d'un poste à l'autre) : node scripts/test-favoris-serveur.mjs
// Hors ligne : faux Odoo, faux Supabase et faux jetons de test-chat-perimetre.mjs ; faux stockage en mémoire et faux PostgREST.
import { creerFauxOdoo, jeuOdoo, creerFauxSb, fauxJetons, MAINTENANT, evenement } from "./test-chat-perimetre.mjs";
import { traiter, codesNets, creerStockFavoris, MAX_FAVORIS, MAX_PAR_APPEL } from "../netlify/functions/favoris.js";

const log = console.log;
console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith('{"app":"assistant"')) return; log(...a); };
console.error = () => {};
let ok = 0, ko = 0;
const eq = (label, got, exp) => { if (JSON.stringify(got) === JSON.stringify(exp)) ok++; else { ko++; log("✗", label, "→", JSON.stringify(got), "attendu", JSON.stringify(exp)); } };

// ── codesNets ──
eq("codes : nets, sans doublon, nombres admis", codesNets(["3400930000011", " 3400930000011 ", 3401234567890, "ABC-1_x"]), ["3400930000011", "3401234567890", "ABC-1_x"]);
eq("codes : liste vide admise", codesNets([]), []);
eq("codes : refus (pas une liste, texte libre, vide, objet, trop long)", [codesNets("x"), codesNets(["a b"]), codesNets([""]), codesNets([{}]), codesNets(["x".repeat(33)]), codesNets(["1,2"]), codesNets(["1)"])], [null, null, null, null, null, null, null]);
eq("codes : trop nombreux", codesNets(Array.from({ length: MAX_PAR_APPEL + 1 }, (_, i) => String(i))), null);

// ── faux stockage en mémoire (récents d'abord) ──
function fauxStock() {
  const m = new Map(); let n = 0; const journal = [];
  const de = (id) => m.get(id) || (m.set(id, new Map()), m.get(id));
  return { m, journal,
    async lister(id) { journal.push(["lister", id]); return [...de(id).entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]); },
    async ajouter(id, cips) { journal.push(["ajouter", id, cips]); for (const c of cips) if (!de(id).has(c)) de(id).set(c, ++n); },
    async retirer(id, cips) { journal.push(["retirer", id, cips]); for (const c of cips) de(id).delete(c); } };
}
const faux = creerFauxOdoo(jeuOdoo());
const stock = fauxStock();
const deps = { odoo: faux.odoo, sb: creerFauxSb().sb, maintenant: MAINTENANT, ...fauxJetons, favoris: stock };
let ip = 0;
const appel = async (jeton, methode = "GET", corps = undefined, extra = {}, d = deps) => {
  const r = await traiter({ ...evenement(jeton, { "x-nf-client-connection-ip": `192.0.2.${(++ip % 250) + 1}`, ...extra }), httpMethod: methode, body: corps === undefined ? undefined : typeof corps === "string" ? corps : JSON.stringify(corps) }, d);
  return [r.statusCode, r.body ? JSON.parse(r.body) : null];
};

eq("sans jeton → 401", await appel(null), [401, { error: "reconnexion" }]);
eq("liste vide au départ", await appel("jeton-a"), [200, { disponible: true, cips: [] }]);
eq("ajout de deux produits", await appel("jeton-a", "POST", { action: "ajouter", cips: ["3400930000011", "3400930000028"] }), [200, { disponible: true, cips: ["3400930000028", "3400930000011"] }]);
eq("ajout déjà présent : sans effet", await appel("jeton-a", "POST", { action: "ajouter", cips: ["3400930000011"] }), [200, { disponible: true, cips: ["3400930000028", "3400930000011"] }]);
eq("autre pharmacie : sa propre liste", await appel("jeton-b"), [200, { disponible: true, cips: [] }]);
eq("autre pharmacie : ajout séparé", await appel("jeton-b", "POST", { action: "ajouter", cips: ["3400930000035"] }), [200, { disponible: true, cips: ["3400930000035"] }]);
eq("la première n'a pas bougé", (await appel("jeton-a"))[1].cips, ["3400930000028", "3400930000011"]);
eq("retrait", await appel("jeton-a", "POST", { action: "retirer", cips: ["3400930000028", "inconnu"] }), [200, { disponible: true, cips: ["3400930000011"] }]);
eq("la requête ne choisit pas la pharmacie", await appel("jeton-a", "POST", { action: "ajouter", cips: ["3400930000042"], pour_odoo_id: "200", odoo_id: 200 }), [200, { disponible: true, cips: ["3400930000042", "3400930000011"] }]);
eq("… la fiche 200 n'a rien reçu", (await appel("jeton-b"))[1].cips, ["3400930000035"]);
eq("fiches écrites : celles des comptes seulement", [...new Set(stock.journal.map(j => j[1]))].sort(), [100, 200]);

// ── refus ──
eq("admin (même pour une pharmacie) → 403", [(await appel("jeton-admin"))[0], (await appel("jeton-admin", "POST", { action: "ajouter", cips: ["1"], pour_odoo_id: "100" }))[0]], [403, 403]);
eq("… et rien n'est écrit", stock.journal.filter(j => j[0] === "ajouter" && j[2].includes("1")).length, 0);
eq("compte sans fiche → 403", await appel("jeton-x"), [403, { error: "fiche" }]);
eq("action inconnue → 400", (await appel("jeton-a", "POST", { action: "vider" }))[0], 400);
eq("codes illisibles → 400", (await appel("jeton-a", "POST", { action: "ajouter", cips: ["a b"] }))[0], 400);
eq("codes absents → 400", (await appel("jeton-a", "POST", { action: "ajouter" }))[0], 400);
eq("corps illisible → 400", (await appel("jeton-a", "POST", "{"))[0], 400);
eq("corps tableau → 400", (await appel("jeton-a", "POST", "[]"))[0], 400);
eq("corps trop long → 413", (await appel("jeton-a", "POST", JSON.stringify({ action: "ajouter", cips: [], x: "y".repeat(21000) })))[0], 413);
eq("PUT → 405", (await appel("jeton-a", "PUT"))[0], 405);
eq("aperçu de branche → 404", (await appel("jeton-a", "GET", undefined, { host: "deploy-preview-3--commandes-elixir.netlify.app" }))[0], 404);

// ── plafond par pharmacie ──
{
  const s = fauxStock();
  const d = { ...deps, favoris: s };
  for (let i = 0; i < MAX_FAVORIS - 1; i++) s.m.set(100, (s.m.get(100) || new Map()).set(`P${i}`, i));
  const [code, rep] = await appel("jeton-a", "POST", { action: "ajouter", cips: ["N1", "N2", "P0"] }, {}, d);
  eq("plafond : un seul ajouté, le reste signalé", [code, rep.cips.length, rep.plein, rep.cips.includes("N1"), rep.cips.includes("N2")], [200, MAX_FAVORIS, true, true, false]);
  const [, rep2] = await appel("jeton-a", "POST", { action: "ajouter", cips: ["P0"] }, {}, d);
  eq("plafond : un favori déjà présent n'est pas « plein »", [rep2.cips.length, rep2.plein], [MAX_FAVORIS, undefined]);
}

// ── stockage indisponible : le site garde ses favoris sur le poste ──
const indispo = () => { throw Object.assign(new Error("table absente"), { code: "indisponible" }); };
eq("table absente → disponible:false (lecture)", await appel("jeton-a", "GET", undefined, {}, { ...deps, favoris: { lister: indispo, ajouter: indispo, retirer: indispo } }), [200, { disponible: false }]);
eq("table absente → disponible:false (ajout)", await appel("jeton-a", "POST", { action: "ajouter", cips: ["1"] }, {}, { ...deps, favoris: { lister: indispo, ajouter: indispo, retirer: indispo } }), [200, { disponible: false }]);
const panne = () => { throw new Error("HTTP 500"); };
eq("panne de la base → 503", await appel("jeton-a", "GET", undefined, {}, { ...deps, favoris: { lister: panne } }), [503, { error: "indisponible" }]);

// ── stockage réel sur un faux PostgREST : adresses, clé serveur, corps ──
{
  const appels = [];
  const http = async (url, o) => { appels.push({ url, methode: o.method, cle: o.headers.apikey, auth: o.headers.Authorization, prefer: o.headers.Prefer || null, corps: o.body ? JSON.parse(o.body) : null });
    return { ok: true, status: 200, text: async () => (o.method === "GET" ? JSON.stringify([{ cip: "B" }, { cip: "A" }]) : "") }; };
  const s = creerStockFavoris({ url: "https://base.test", cle: "cle-serveur", fetch: http });
  eq("lecture : liste de codes", await s.lister(100), ["B", "A"]);
  await s.ajouter(100, ["A", "C"]); await s.retirer(100, ["A", "C"]); await s.ajouter(100, []); await s.retirer(100, []);
  eq("3 appels (listes vides : aucun)", appels.length, 3);
  eq("lecture : fiche imposée, tri, plafond", appels[0].url, `https://base.test/rest/v1/ec_favoris?odoo_id=eq.100&select=cip&order=created_at.desc,cip.asc&limit=${MAX_FAVORIS}`);
  eq("ajout : doublons ignorés", [appels[1].url, appels[1].methode, appels[1].prefer, appels[1].corps], ["https://base.test/rest/v1/ec_favoris?on_conflict=odoo_id,cip", "POST", "resolution=ignore-duplicates,return=minimal", [{ odoo_id: 100, cip: "A" }, { odoo_id: 100, cip: "C" }]]);
  eq("retrait : borné à la fiche", [appels[2].url, appels[2].methode], ["https://base.test/rest/v1/ec_favoris?odoo_id=eq.100&cip=in.(A,C)", "DELETE"]);
  eq("clé serveur partout", appels.every(a => a.cle === "cle-serveur" && a.auth === "Bearer cle-serveur"), true);
  const absent = creerStockFavoris({ url: "https://base.test", cle: "k", fetch: async () => ({ ok: false, status: 404, text: async () => JSON.stringify({ code: "PGRST205" }) }) });
  eq("table absente → code indisponible", await absent.lister(1).catch(e => e.code), "indisponible");
  const sansCle = creerStockFavoris({ url: "https://base.test", cle: "", fetch: http });
  const avant = process.env.SUPABASE_SERVICE_ROLE_KEY; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  eq("clé serveur absente → code indisponible", await sansCle.lister(1).catch(e => e.code), "indisponible");
  if (avant !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = avant;
  const refus = creerStockFavoris({ url: "https://base.test", cle: "k", fetch: async () => ({ ok: false, status: 500, text: async () => "secret interne" }) });
  eq("panne : erreur sans contenu de la réponse", await refus.lister(1).catch(e => [e.code, /secret/.test(e.message)]), [undefined, false]);
}

log(`${ok} OK, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
