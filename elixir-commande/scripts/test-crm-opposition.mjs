import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname, basename } from "node:path";
import { creerHandlerOpposition } from "../netlify/functions/crm-opposition.js";
import { fabriquerJeton, empreinte } from "../netlify/functions/_crm-jeton.js";
import { creerBancCrm } from "./banc/crm-banc.mjs";

let ok = 0, ko = 0;
async function test(nom, f) {
  try { await f(); ok++; }
  catch (e) { console.error(nom, e); ko++; }
}
await test("Aucune dépendance d'identité", () => {
  const vus = new Set();
  function visiter(f, chemin = []) {
    const suite = [...chemin, basename(f)];
    assert(!["auth.js", "_crm-acces.js", "_chat-perimetre.js"].includes(basename(f)), suite.join(" → "));
    if (vus.has(f)) return;
    vus.add(f);
    const source = readFileSync(f, "utf8");
    const imports = [...source.matchAll(/\b(?:import|export)\s+(?:[^;'"`]*?\sfrom\s*)?["']([^"']+)["']/g),
      ...source.matchAll(/\b(?:require|import)\s*\(\s*["']([^"']+)["']\s*\)/g)];
    for (const [, d] of imports) if (d.startsWith(".")) visiter(resolve(dirname(f), d), suite);
  }
  visiter(resolve("netlify/functions/crm-opposition.js"));
});
const { deps, appels, tables } = await creerBancCrm();
const compte_id = tables.crm_comptes[0].id;
const j = fabriquerJeton({ compte_id, empreinte: empreinte("email", "contact@banc.test") }, deps.env.CRM_OPPOSITION_SECRET);
let cache = 0, debit = 0;
const handler = creerHandlerOpposition({ ...deps, cacheMagasin: new Proxy({}, { get() { cache++; } }),
  rateLimit(e, max, sec) { assert.deepEqual([max, sec], [120,60]); debit++; return null; } });
const appel = (httpMethod, options = {}) => handler({ httpMethod, headers: {}, queryStringParameters: { j }, ...options });
appels.length = 0;
for (const [nom, methode, options, statut] of [
  ["signature", "POST", { queryStringParameters: { j: j.slice(0,40) + (j[40] === "a" ? "b" : "a") + j.slice(41) } }, 400],
  ["alphabet", "POST", { queryStringParameters: { j: "?" } }, 400],
  ["méthode", "PUT", {}, 405], ["taille", "POST", { body: "é".repeat(1025) }, 413],
  ["aperçu", "POST", { headers: { host: "branche--commandes-elixir.netlify.app" } }, 400],
  ["confirmation", "GET", {}, 200],
]) await test(nom, async () => {
  const journal = [], log = console.log;
  if (nom === "signature") console.log = (...args) => journal.push(args);
  let r;
  try { r = await appel(methode, options); }
  finally { console.log = log; }
  if (nom === "signature") assert.deepEqual(journal, [[JSON.stringify({ evt: "crm_opposition", code: "jeton_refuse" })]]);
  if (methode === "GET") assert.match(r.body, /tout de suite.*WhatsApp.*téléphone.*déjà programmée.*au plus tard le lendemain/);
  assert.equal(r.statusCode, statut);
  assert.equal(appels.length, 0);
  assert.equal(debit, methode === "GET" ? 1 : 0);
  if (methode === "GET") assert.match(r.body, /<form method="post">/);
  assert.deepEqual(r.headers["Cache-Control"], "no-store");
  assert.equal(r.headers["X-Robots-Tag"], "noindex");
  assert.equal(r.headers["Referrer-Policy"], "no-referrer");
  assert.equal(r.headers["Content-Security-Policy"], "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'");
});
for (const [nom, d, statut] of [["secret", { env: {} }, 503], ["débit", { rateLimit: () => ({}) }, 429],
  ["base", { fetch: async () => { throw Error(); } }, 503]]) await test(nom, async () => {
  assert.equal((await creerHandlerOpposition({ ...deps, ...d })({ httpMethod: "POST", queryStringParameters: { j } })).statusCode, statut);
  assert.equal(appels.length, 0);
});
await test("Limiteur en mémoire par adresse IP", async () => {
  const page = creerHandlerOpposition({ ...deps, rateLimit: undefined });
  const demande = ip => page({ httpMethod: "GET", headers: { "x-nf-client-connection-ip": ip }, queryStringParameters: { j } });
  for (let i = 0; i < 120; i++) assert.equal((await demande("192.0.2.1")).statusCode, 200);
  assert.equal((await demande("192.0.2.1")).statusCode, 429);
  assert.equal((await demande("192.0.2.2")).statusCode, 200);
  assert.equal(appels.length, 0);
});
await test("Clic unique et rejeu JSON", async () => {
  const r = await appel("POST", { body: "List-Unsubscribe=One-Click" });
  assert.equal(r.statusCode, 200);
  assert.equal(appels.length, 1);
  assert.match(appels[0].url, /rpc\/crm_enregistrer_opposition/);
  assert.deepEqual(await appel("POST", { body: "{}" }), r);
  assert.equal(appels.length, 2);
  assert.equal(tables.crm_oppositions.length, 1);
  assert.equal(tables.crm_oppositions[0].source, "lien");
  assert.equal(cache, 0);
});
await test("Ancien secret après rotation", async () => {
  const ancien = "ancien-secret-fictif-".repeat(2);
  const env = { ...deps.env, CRM_OPPOSITION_SECRET_ANCIEN: ancien };
  assert.notEqual(ancien, env.CRM_OPPOSITION_SECRET);
  const cible = { compte_id, empreinte: empreinte("email", "ancien@banc.test") };
  const avant = tables.crm_oppositions.length;
  const r = await creerHandlerOpposition({ ...deps, env })({ httpMethod: "POST",
    queryStringParameters: { j: fabriquerJeton(cible, ancien) } });
  assert.equal(r.statusCode, 200);
  assert.equal(tables.crm_oppositions.length, avant + 1);
  assert.equal(tables.crm_oppositions.at(-1).empreinte, cible.empreinte);
});
console.log("Opposition", { ok, ko });
process.exit(ko ? 1 : 0);
