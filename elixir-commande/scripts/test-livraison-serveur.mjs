// Tests de la fonction « livraison » (mode de livraison de la pharmacie) : node scripts/test-livraison-serveur.mjs
// Hors ligne : faux Odoo, faux Supabase et faux jetons de test-chat-perimetre.mjs. Aucune écriture.
import { creerFauxOdoo, jeuOdoo, creerFauxSb, fauxJetons, MAINTENANT, evenement, controlerAppels } from "./test-chat-perimetre.mjs";
import { traiter, modeDe } from "../netlify/functions/livraison.js";

const log = console.log;
console.log = (...a) => { if (typeof a[0] === "string" && a[0].startsWith('{"app":"assistant"')) return; log(...a); };
let ok = 0, ko = 0;
const eq = (label, got, exp) => { if (JSON.stringify(got) === JSON.stringify(exp)) ok++; else { ko++; log("✗", label, "→", JSON.stringify(got), "attendu", JSON.stringify(exp)); } };

eq("modeDe : Chronopost, casse et espaces", ["CHRONOPOST", "chronopost", " Chronopost "].map(modeDe), ["chronopost", "chronopost", "chronopost"]);
eq("modeDe : tournées numérotées et nuit", ["1", "7", "12", "NUIT", "nuit"].map(modeDe), ["tournee", "tournee", "tournee", "nuit", "nuit"]);
eq("modeDe : dérogation → règle Chronopost, casse et espaces", ["DEROGATION", "derogation", " Derogation "].map(modeDe), ["chronopost", "chronopost", "chronopost"]);
eq("modeDe : valeurs sans règle → null", ["0", "DÉROGATION 2", "T7", "", false, null, undefined, "123", "1; DROP"].map(modeDe), [null, null, null, null, null, null, null, null, null]);

const faux = creerFauxOdoo(jeuOdoo());
const fiche = (id) => faux.tables["res.partner"].find(p => p.id === id);
fiche(100).x_studio_tourne = "3"; fiche(200).x_studio_tourne = "CHRONOPOST";
const deps = { odoo: faux.odoo, sb: creerFauxSb().sb, maintenant: MAINTENANT, ...fauxJetons };
let ip = 0;
const get = async (jeton, q = {}, extra = {}) => { const r = await traiter({ ...evenement(jeton, { "x-nf-client-connection-ip": `192.0.2.${++ip}`, ...extra }), queryStringParameters: q }, deps); return [r.statusCode, JSON.parse(r.body || "null")]; };

eq("sans jeton → 401", await get(null), [401, { error: "reconnexion" }]);
eq("pharmacie en tournée", await get("jeton-a"), [200, { mode: "tournee" }]);
eq("pharmacie en Chronopost", await get("jeton-b"), [200, { mode: "chronopost" }]);
fiche(100).x_studio_tourne = false;
eq("fiche sans tournée → null", await get("jeton-a"), [200, { mode: null }]);
fiche(100).x_studio_tourne = "DEROGATION";
eq("dérogation → règle Chronopost", await get("jeton-a"), [200, { mode: "chronopost" }]);
fiche(100).x_studio_tourne = "0";
eq("tournée 0 (pharmacie nouvelle) → null (aucune promesse sans règle)", await get("jeton-a"), [200, { mode: null }]);
fiche(100).x_studio_tourne = "NUIT";
eq("pharmacie en tournée de nuit", await get("jeton-a"), [200, { mode: "nuit" }]);
fiche(100).x_studio_tourne = "3";
eq("le numéro de tournée ne sort jamais", JSON.stringify((await get("jeton-a"))[1]).includes("3"), false);
eq("la requête ne choisit pas la pharmacie", await get("jeton-a", { pour_odoo_id: "200" }), [200, { mode: "tournee" }]);
eq("admin pour la fiche 200", await get("jeton-admin", { pour_odoo_id: "200" }), [200, { mode: "chronopost" }]);
eq("admin sans pharmacie → 403", (await get("jeton-admin"))[0], 403);
eq("compte sans fiche → 403", await get("jeton-x"), [403, { error: "fiche" }]);
eq("aperçu de branche → 404", (await get("jeton-a", {}, { host: "deploy-preview-3--commandes-elixir.netlify.app" }))[0], 404);
eq("POST → 405", (await traiter({ ...evenement("jeton-a"), httpMethod: "POST" }, deps)).statusCode, 405);
eq("Odoo en panne → 503", await (async () => { const r = await traiter({ ...evenement("jeton-a", { "x-nf-client-connection-ip": "192.0.2.240" }) },
  { ...deps, odoo: async (m, me, a, k, o) => { if ((k.fields || []).includes("x_studio_tourne")) throw new Error("panne"); return faux.odoo(m, me, a, k, o); } }); return r.statusCode; })(), 503);
eq("appels Odoo conformes (société 2, lecture seule, délai)", controlerAppels(faux.appels, [100, 200]), []);

log(`${ok} OK, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
