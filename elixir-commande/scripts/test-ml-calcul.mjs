// Hors ligne : secret, horloge, verrou, état et calcul fictifs.
import assert from "node:assert/strict";
process.env.CRON_SECRET = "secret-fictif";
globalThis.fetch = async () => { throw new Error("Réseau interdit"); };
const { creerHandler } = await import("../netlify/functions/ml-calcul-background.js");
const { lancerCalcul, recalculer } = await import("../netlify/functions/ml-recommend.js");
const { suivreCalcul } = await import("../src/components/admin-suggestions.js");
const { lireActivite, lireVentes } = await import("../netlify/functions/_activite-odoo.js");
let ok = 0, ko = 0;
async function test(nom, fn) { try { await fn(); ok++; console.log(`OK ${nom}`); } catch (e) { ko++; console.error(`KO ${nom}`, e); } }
const T = Date.parse("2026-12-01T12:00:00Z"), iso = t => new Date(t).toISOString();
const event = { headers: { "x-cron-secret": "secret-fictif" } };
let etats, journaux, horloge, occupe, calculs;
function depsDe(calcul = async () => ({ success: true, commandes_lues: 12 })) {
  etats = []; journaux = []; horloge = T; occupe = false; calculs = 0;
  return { maintenant: () => new Date(horloge), journal: o => journaux.push(o), kvSet: async (k, v) => { assert.equal(k, "ml:calcul"); etats.push(v); },
    avecVerrou: async (fn, duree, cle) => { assert.equal(duree, 14 * 60000); assert.equal(cle, "ml:lock"); return occupe ? { occupe: true } : { resultat: await fn() }; },
    recalculer: async deps => { calculs++; assert.equal(deps.delaiOdooMs, 60000); horloge += 2000; return calcul(); } };
}
await test("403 sans secret ou avec mauvais secret : aucune écriture", async () => {
  const h = creerHandler(depsDe());
  for (const headers of [{}, { "x-cron-secret": "faux" }]) assert.equal((await h({ headers })).statusCode, 403);
  assert.equal(etats.length, 0); assert.equal(calculs, 0);
});
await test("en_cours puis termine, durée et résultat", async () => {
  const h = creerHandler(depsDe()); assert.deepEqual(await h(event), { statusCode: 200, body: "" });
  assert.deepEqual(etats, [{ etat: "en_cours", debut: iso(T) }, { etat: "termine", debut: iso(T), fin: iso(T + 2000), duree_ms: 2000, resultat: { success: true, commandes_lues: 12 } }]);
  assert.deepEqual(journaux, [{ code: "termine", duree_ms: 2000 }]);
});
for (const code of ["lecture", "autre"]) await test(`erreur ${code} : message public sans donnée`, async () => {
  const h = creerHandler(depsDe(async () => { throw Object.assign(new Error("donnée confidentielle fictive"), { code }); }));
  assert.equal((await h(event)).statusCode, 200);
  assert.equal(etats[1].etat, "erreur"); assert.equal(etats[1].message, code === "lecture" ? "Lecture des commandes impossible : rien n'a été recalculé." : "Calcul interrompu : réessayez.");
  assert(!JSON.stringify([etats, journaux]).includes("confidentielle"));
});
await test("verrou occupé : aucun état écrit, aucun calcul", async () => {
  const h = creerHandler(depsDe()); occupe = true; assert.equal((await h(event)).statusCode, 200);
  assert.equal(etats.length, 0); assert.equal(calculs, 0); assert.deepEqual(journaux, [{ code: "occupe" }]);
});
await test("stockage ou verrou indisponible : réponse autorisée toujours 200", async () => {
  const d = depsDe(); d.kvSet = async () => { throw new Error("panne"); };
  assert.equal((await creerHandler(d)(event)).statusCode, 200); assert.equal(calculs, 0);
  d.avecVerrou = async () => { throw new Error("panne"); };
  assert.equal((await creerHandler(d)(event)).statusCode, 200);
});
await test("lancement : secret requis, URL contrôlée, POST et réponse 202", async () => {
  let appels = 0;
  const http = async (url, opts) => { appels++; assert(url.endsWith("/.netlify/functions/ml-calcul-background")); assert(!url.includes("malveillant"));
    assert.equal(opts.method, "POST"); assert.equal(opts.headers["x-cron-secret"], "secret-fictif"); return { status: 202 }; };
  assert.equal(await lancerCalcul({}, { secret: "", http }), false); assert.equal(appels, 0);
  assert.equal(await lancerCalcul({ headers: { host: "malveillant.test" } }, { http }), true);
  assert.equal(await lancerCalcul({}, { http: async () => ({ ok: false, status: 500 }) }), false);
  assert.equal(await lancerCalcul({}, { http: async () => { throw new Error("panne"); } }), false);
});
await test("recalculer : lecture impossible lève code lecture sans écriture", async () => {
  await assert.rejects(recalculer({ lireActivite: async () => [], lireVentes: async () => [] }), e => e.code === "lecture");
});
await test("délais Odoo injectés dans chaque lecture", async () => {
  const deps = { delaiOdooMs: 60000, odoo: async (...args) => { assert.equal(args[4].timeoutMs, 60000); return []; } };
  await lireActivite(deps); await lireVentes(deps);
});
function suivi(lire, extra = {}) {
  let t = T;
  return suivreCalcul({ lire, depuis: iso(T), pauseMs: 10, maxMs: 30, maintenant: () => t, attendre: async ms => { t += ms; }, ...extra });
}
await test("suivi terminé", async () => {
  assert.deepEqual(await suivi(async () => ({ etat: "termine", fin: iso(T), resultat: { computed: 2 } })), { etat: "termine", resultat: { computed: 2 } });
});
await test("suivi erreur", async () => {
  assert.deepEqual(await suivi(async () => ({ etat: "erreur", fin: iso(T), message: "Calcul interrompu : réessayez." })), { etat: "erreur", message: "Calcul interrompu : réessayez." });
});
await test("état ancien et lecture en échec ignorés", async () => {
  let n = 0;
  assert.deepEqual(await suivi(async () => {
    n++; if (n === 1) return { etat: "erreur", fin: iso(T - 1) };
    if (n === 2) throw new Error("panne");
    return { etat: "termine", fin: iso(T + 20), resultat: 42 };
  }), { etat: "termine", resultat: 42 }); assert.equal(n, 3);
});
await test("délai dépassé, état absent ou calcul en cours", async () => {
  for (const calcul of [null, { etat: "en_cours" }, { etat: "termine", fin: "invalide" }]) assert.deepEqual(await suivi(async () => calcul), { etat: "attente" });
});
await test("annulation du suivi", async () => {
  await assert.rejects(suivi(async () => { throw new DOMException("Annulé", "AbortError"); }), { name: "AbortError" });
});
console.log(`${ok} OK, ${ko} échec(s)`);
process.exitCode = ko ? 1 : 0;
