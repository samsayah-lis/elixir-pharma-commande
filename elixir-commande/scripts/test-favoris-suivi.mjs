import assert from "node:assert/strict";
import { appliquer, composer, creerSuivi, ecart } from "../src/favoris-suivi.js";
const tick = () => new Promise(r => setImmediate(r));
const gate = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const egal = (a, b) => assert.deepEqual(new Set(a), new Set(b));
const cle = "favorites_test";
function banc(initial = [], contenu = {}) {
  const b = { serveur: new Set(initial), data: new Map(Object.entries(contenu)), appels: [], ecritures: [], heure: 0, favoris: new Set() };
  b.stockage = { getItem: k => b.data.get(k) ?? null, setItem: (k, v) => b.data.set(k, v), removeItem: k => b.data.delete(k) };
  b.appel = async corps => {
    b.appels.push(corps);
    if (b.intercepte) { const r = await b.intercepte(corps); if (r) return r; }
    if (corps) b.serveur = appliquer(b.serveur, corps.action === "ajouter" ? { plus: corps.cips } : { moins: corps.cips });
    return { status: 200, json: { disponible: true, cips: [...b.serveur] } };
  };
  const ecrire = v => { b.favoris = v; b.ecritures.push(v); b.s.suivre(cle, v, ecrire); };
  b.suivre = (v = b.favoris) => { b.favoris = new Set(v); b.s.suivre(cle, b.favoris, ecrire); };
  b.recharge = () => { b.s = creerSuivi({ appel: b.appel, stockage: b.stockage, maintenant: () => b.heure }); };
  b.recharge(); return b;
}
const tests = [];
const test = (nom, fn) => tests.push([nom, fn]);
test("écarts et application", () => {
  assert.deepEqual(ecart(["a", "b"], new Set(["b", "c"])), { plus: ["c"], moins: ["a"] });
  egal(appliquer(["a", "b"], { plus: ["c"], moins: ["a"] }), ["b", "c"]);
});
test("composer : dernière opération, annulation des bascules et codes valides", () => {
  const ajout = { plus: ["a"], moins: [] }, retrait = { plus: [], moins: ["a"] };
  // La formule garde la dernière intention ; sur l'état initial, la bascule est annulée.
  assert.deepEqual(composer(ajout, retrait), retrait);
  assert.deepEqual(composer(retrait, ajout), ajout);
  egal(appliquer([], composer(ajout, retrait)), []);
  egal(appliquer(["a"], composer(retrait, ajout)), ["a"]);
  assert.deepEqual(composer({ plus: ["a", "a", "", 123], moins: ["b", "é"] },
    { plus: ["b", "b", "avec espace"], moins: ["a", "a", "x".repeat(33)] }), { plus: ["b"], moins: ["a"] });
});
test("lecture initiale en panne : ajout et retrait survivent au rechargement", async () => {
  for (const reseau of [false, true]) for (const retirer of [false, true]) {
    const depart = retirer ? ["a", "b"] : ["a"], cible = retirer ? ["a"] : ["a", "b"];
    const b = banc(depart, { [cle + "_sync"]: "1" });
    b.intercepte = () => { if (reseau) throw Error("réseau"); return { status: 503 }; };
    b.suivre(depart); await tick(); b.suivre(cible);
    b.stockage.setItem(cle, JSON.stringify(cible)); // écriture locale de toggleFav
    assert.deepEqual(JSON.parse(b.data.get(cle + "_attente")), ecart(depart, cible));
    assert.equal(b.appels.length, 1);
    b.recharge(); b.intercepte = undefined; b.suivre(JSON.parse(b.data.get(cle))); await tick();
    egal(b.serveur, cible); egal(b.favoris, cible); assert.equal(b.data.has(cle + "_attente"), false);
  }
});
test("relecture en panne : bascules dans la minute survivent au rechargement", async () => {
  for (const retirer of [false, true]) {
    const depart = retirer ? ["a", "b"] : ["a"], cible = retirer ? ["a"] : ["a", "b"];
    const b = banc(depart, { [cle + "_sync"]: "1" }); b.suivre(depart); await tick();
    b.heure = 300001; b.intercepte = () => ({ status: 503 }); b.s.auRetour(); await tick();
    b.heure += 1000; b.suivre(cible); b.stockage.setItem(cle, JSON.stringify(cible));
    assert.deepEqual(JSON.parse(b.data.get(cle + "_attente")), ecart(depart, cible)); assert.equal(b.appels.length, 2);
    b.recharge(); b.intercepte = undefined; b.suivre(JSON.parse(b.data.get(cle))); await tick();
    egal(b.serveur, cible); egal(b.favoris, cible);
  }
});
test("retour à l'état connu : attente effacée sans toucher à sync", async () => {
  for (const pret of [false, true]) {
    const b = banc(["a"], { [cle + "_sync"]: "1" });
    if (!pret) b.intercepte = () => ({ status: 503 });
    b.suivre(["a"]); await tick();
    if (pret) { b.heure = 300001; b.intercepte = () => ({ status: 503 }); b.s.auRetour(); await tick(); }
    b.suivre(["a", "b"]); assert.ok(b.data.has(cle + "_attente"));
    b.suivre(["a"]); assert.equal(b.data.has(cle + "_attente"), false); assert.equal(b.data.get(cle + "_sync"), "1");
  }
});
test("premier passage en panne : aucune attente écrite", async () => {
  const b = banc(); b.intercepte = () => ({ status: 503 });
  let attentes = 0;
  const setItem = b.stockage.setItem;
  b.stockage.setItem = (k, v) => { if (k === cle + "_attente") attentes++; setItem(k, v); };
  b.suivre(["a"]); await tick(); b.suivre(["a", "b"]); b.suivre(["b"]);
  assert.equal(attentes, 0); assert.equal(b.data.has(cle + "_attente"), false);
});
test("attente de départ lue une fois et conservée pendant une panne", async () => {
  for (const attente of ['{"plus":["b"],"moins":["a"]}', 'invalide', '{"plus":null,"moins":[]}']) {
    const b = banc(["a"], { [cle + "_sync"]: "1", [cle + "_attente"]: attente });
    let lectures = 0;
    const getItem = b.stockage.getItem;
    b.stockage.getItem = k => { if (k === cle + "_attente") lectures++; return getItem(k); };
    b.intercepte = () => ({ status: 503 }); b.suivre(["b"]); await tick(); b.suivre(["b", "c"]); b.suivre(["b", "c"]);
    const ancien = attente.startsWith('{"plus":["b"]') ? { plus: ["b"], moins: ["a"] } : { plus: [], moins: [] };
    assert.deepEqual(JSON.parse(b.data.get(cle + "_attente")), composer(ancien, { plus: ["c"], moins: [] }));
    b.intercepte = undefined; b.heure = 60000; b.suivre(); await tick(); assert.equal(lectures, 1);
    egal(b.serveur, appliquer(["a"], composer(ancien, { plus: ["c"], moins: [] })));
  }
});
test("premier passage : union, envoi et marque", async () => {
  const b = banc(["serveur"]); b.suivre(["local"]); await tick();
  egal(b.favoris, ["serveur", "local"]); egal(b.serveur, b.favoris);
  assert.equal(b.data.get(cle + "_sync"), "1");
  assert.deepEqual(b.appels[1], { action: "ajouter", cips: ["local"] });
});
test("passage suivant : serveur fait foi", async () => {
  const b = banc(["ailleurs"], { [cle + "_sync"]: "1" }); b.suivre(["retire"]); await tick();
  egal(b.favoris, ["ailleurs"]); assert.equal(b.appels.length, 1);
});
test("bascule pendant lecture, lecture unique et dernier ecrire", async () => {
  const b = banc(["commun"]), g = gate(); b.intercepte = () => g.promise;
  b.suivre(["commun", "local"]); b.suivre(["local", "nouveau"]); b.suivre(["local", "nouveau"]);
  assert.equal(b.appels.length, 1); g.resolve(); await tick(); egal(b.serveur, ["local", "nouveau"]);
  const h = gate(); let ancien = 0, dernier = 0;
  const s = creerSuivi({ appel: () => h.promise, stockage: b.stockage, maintenant: () => 0 });
  s.suivre("favorites_autre", [], () => ancien++); s.suivre("favorites_autre", [], () => dernier++);
  h.resolve({ status: 200, json: { disponible: true, cips: ["x"] } }); await tick();
  assert.equal(ancien, 0); assert.equal(dernier, 1);
});
test("bascule pendant envoi conservée et renvoyée", async () => {
  const b = banc(), g = gate(); b.intercepte = c => c ? g.promise : undefined;
  b.suivre(["a"]); await tick(); b.suivre(["b"]); assert.equal(b.appels.length, 2);
  g.resolve(); await tick(); egal(b.serveur, ["b"]); egal(b.favoris, ["b"]);
  assert.deepEqual(b.appels.slice(2), [{ action: "ajouter", cips: ["b"] }, { action: "retirer", cips: ["a"] }]);
});
test("attente écrite avant envoi et rejouée au chargement", async () => {
  const b = banc(["a"], { [cle + "_sync"]: "1" }); b.suivre(["a"]); await tick();
  b.intercepte = c => { if (c) { assert.deepEqual(JSON.parse(b.data.get(cle + "_attente")), { plus: ["b"], moins: ["a"] }); throw Error("réseau"); } };
  b.suivre(["b"]); await tick(); assert.equal(b.appels.length, 2);
  b.recharge(); b.intercepte = undefined; b.suivre(["b"]); await tick();
  egal(b.serveur, ["b"]); assert.equal(b.data.has(cle + "_attente"), false);
});
test("échecs envoi : reprise sans boucle ou arrêt", async () => {
  for (const status of [400, 429, 503, 401, 403, 200]) {
    const b = banc(); b.intercepte = c => c ? { status, json: { disponible: status !== 200 } } : undefined;
    b.suivre(["a"]); await tick(); assert.equal(b.appels.length, 2); assert.ok(b.data.has(cle + "_attente"));
    b.intercepte = undefined; b.suivre(["a"]); await tick();
    assert.equal(b.appels.length, [401, 403, 200].includes(status) ? 2 : 3);
  }
});
test("lecture désactivée : stockage intact et aucun envoi", async () => {
  for (const status of [200, 401, 403]) {
    const b = banc([], { [cle]: '["local"]' }); b.intercepte = () => ({ status, json: { disponible: false } });
    b.suivre(["local"]); await tick(); b.heure = 900000; b.suivre(["autre"]); b.s.auRetour(); await tick();
    assert.equal(b.appels.length, 1); assert.equal(b.data.get(cle), '["local"]'); assert.equal(b.ecritures.length, 0);
  }
});
test("lecture échouée : délai de 60 secondes et lecture unique", async () => {
  for (const status of [0, 429, 503]) {
    const b = banc(); b.intercepte = () => { if (!status) throw Error("réseau"); return { status }; };
    b.suivre(["a"]); await tick(); b.heure = 59999; b.suivre(["a"]); assert.equal(b.appels.length, 1);
    b.heure = 60000; const g = gate(); b.intercepte = () => g.promise;
    b.suivre(["a"]); b.suivre(["a"]); assert.equal(b.appels.length, 2); g.resolve(); await tick(); egal(b.serveur, ["a"]);
  }
});
test("paquets de 200 : ajouts puis retraits", async () => {
  const a = Array.from({ length: 401 }, (_, i) => `ancien_${i}`), n = Array.from({ length: 401 }, (_, i) => `nouveau_${i}`);
  const b = banc(a, { [cle + "_sync"]: "1" }); b.suivre(a); await tick(); b.suivre(n); await tick();
  assert.deepEqual(b.appels.slice(1).map(c => [c.action, c.cips.length]), [["ajouter", 200], ["ajouter", 200], ["ajouter", 1], ["retirer", 200], ["retirer", 200], ["retirer", 1]]); egal(b.serveur, n);
});
test("changement de pharmacie : ancienne réponse ignorée", async () => {
  for (const envoi of [false, true]) {
    const b = banc(), g = gate(); let ecritures = 0;
    const s = creerSuivi({ appel: async c => c || !envoi ? g.promise : { status: 200, json: { disponible: true, cips: [] } }, stockage: b.stockage, maintenant: () => 0 });
    s.suivre("favorites_A", ["a"], () => ecritures++); await tick(); s.suivre("favorites_B", ["b"], () => ecritures++);
    g.resolve({ status: 200, json: { disponible: true, cips: ["b"] } }); await tick();
    assert.equal(b.data.has("favorites_A_sync"), false); assert.equal(b.data.get("favorites_B_sync"), "1"); assert.equal(ecritures, 0);
  }
});
test("auRetour : seuil strict et bascules pendant relecture", async () => {
  const b = banc(["a"], { [cle + "_sync"]: "1" }); b.suivre(["a"]); await tick(); b.serveur = new Set(["ailleurs"]);
  b.heure = 300000; b.s.auRetour(); assert.equal(b.appels.length, 1);
  b.heure = 300001; const g = gate(); b.intercepte = () => g.promise;
  b.s.auRetour(); b.s.auRetour(); b.suivre(["a", "local"]); assert.equal(b.appels.length, 2);
  g.resolve(); await tick(); egal(b.favoris, ["ailleurs", "local"]); egal(b.serveur, b.favoris);
});
test("codes hors format conservés localement, jamais envoyés", async () => {
  const invalides = ["", "avec espace", "é", "a".repeat(33), 123];
  assert.deepEqual(ecart([], invalides), { plus: [], moins: [] });
  const b = banc(["serveur"], { [cle + "_sync"]: "1" }); b.suivre(["ancien", ...invalides]); await tick();
  egal(b.favoris, ["serveur", ...invalides]); b.suivre(["valide-_", ...invalides]); await tick();
  for (const c of b.appels.filter(Boolean)) assert.ok(c.cips.every(v => typeof v === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(v)));
  egal(b.favoris, ["valide-_", ...invalides]);
});
test("stockage et appel qui lèvent : suivre ne lève jamais", async () => {
  const leve = () => { throw Error("bloqué"); };
  for (const appel of [leve, async () => ({ status: 200, json: { disponible: true, cips: ["a"] } })]) {
    const s = creerSuivi({ appel, stockage: { getItem: leve, setItem: leve, removeItem: leve }, maintenant: () => 0 });
    assert.doesNotThrow(() => s.suivre(cle, ["a"], leve)); await tick(); assert.doesNotThrow(() => s.suivre(cle, ["b"], leve)); await tick();
  }
});
test("aucun rendu si inchangé, même après retour", async () => {
  const b = banc(["a"]); b.suivre(["a"]); await tick(); b.suivre(["a"]); b.heure = 300001; b.s.auRetour(); await tick();
  assert.equal(b.ecritures.length, 0); assert.equal(b.appels.length, 2);
});
test("serveur plein : adoption sans boucle", async () => {
  const b = banc(); b.intercepte = c => c ? { status: 200, json: { disponible: true, cips: [], plein: true } } : undefined;
  b.suivre(["a"]); await tick(); egal(b.favoris, []); assert.equal(b.appels.length, 2);
});
try {
  for (const [nom, fn] of tests) { await fn(); process.stdout.write(`OK — ${nom}\n`); }
  process.stdout.write(`${tests.length} tests réussis.\n`); process.exit(0);
} catch (erreur) { process.stderr.write(`${erreur.stack}\n`); process.exit(1); }
