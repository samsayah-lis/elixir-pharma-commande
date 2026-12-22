// Node pur, aucun réseau, aucun stockage du navigateur : pont natif en mémoire.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { navigateurNatif, ecouterOuverture, creerCanaux, canalDe } from "../src/natif/notifications-natif.js";
import * as C from "../src/notifications/client.js";

const IOS = { pont: true, plateforme: "ios" }, ANDROID = { pont: true, plateforme: "android" };
const APNS = "AB".repeat(32), FCM = "AbCd_12:-".repeat(10);
let comptes = 0;
async function test(nom, fn) { await fn(); comptes++; console.log(`✓ ${nom}`); }
function pont(appli = IOS, options = {}) {
  const etat = { receive: "prompt", reponse: "granted", jeton: appli === IOS ? APNS : FCM, valeur: null,
    journal: [], ecouteurs: new Map(), canaux: [], destinations: [], delais: new Map(), mode: "ok", requetes: [], ...options };
  const push = {
    checkPermissions: async () => ({ receive: etat.receive }),
    requestPermissions: async () => { etat.journal.push("permission"); etat.receive = etat.reponse; return { receive: etat.receive }; },
    addListener: (nom, fn) => {
      etat.journal.push(nom); etat.ecouteurs.set(nom, fn);
      if (etat.retenu?.[nom]) fn(etat.retenu[nom]);
      if (nom === "pushNotificationActionPerformed" && etat.froid) fn(etat.froid);
      return { remove: () => { etat.ecouteurs.delete(nom); } };
    },
    register: () => {
      etat.journal.push("register");
      assert.equal(typeof etat.ecouteurs.get("registration"), "function");
      assert.equal(typeof etat.ecouteurs.get("registrationError"), "function");
      if (etat.mode === "throw") throw new Error("pont");
      if (etat.mode === "reject") return Promise.reject(new Error("pont"));
      if (etat.mode === "erreur") etat.ecouteurs.get("registrationError")({ error: "échec" });
      if (etat.mode === "ok") etat.ecouteurs.get("registration")({ value: etat.jeton });
    },
    unregister: async () => { etat.journal.push("unregister"); if (etat.erreurRetrait) throw new Error("déjà retiré"); },
    createChannel: async (c) => { etat.canaux.push(c); if (etat.erreurCanal) throw new Error("indisponible"); },
  };
  const w = {
    Capacitor: { isNativePlatform: () => true, getPlatform: () => appli.plateforme, Plugins: { Coquille: options.coquille === undefined ? { etat: async () => ({ fcm: true }) } : options.coquille, PushNotifications: push, Preferences: {
      get: async ({ key }) => { if (key === "elixir_notif_ouverte") return { value: etat.ouverte ?? null }; assert.equal(key, "elixir_notifications"); return { value: etat.valeur }; },
      set: async ({ key, value }) => { if (key === "elixir_notif_ouverte") { etat.ouverte = value; return; } assert.equal(key, "elixir_notifications"); etat.valeur = value; },
      remove: async ({ key }) => { assert.equal(key, "elixir_notifications"); etat.valeur = null; },
    } } },
    navigator: { userAgent: appli === IOS ? "iPhone ElixirAppli/1" : "Android ElixirAppli/1" },
    crypto: webcrypto, btoa,
    setTimeout: (fn, ms) => { assert.equal(ms, 15000); const id = Symbol(); etat.delais.set(id, fn); return id; },
    clearTimeout: (id) => etat.delais.delete(id),
    location: { origin: "https://elixir.test", href: "https://elixir.test/", assign: (u) => etat.destinations.push(u) },
    fetch: async (url, opts) => { etat.requetes.push({ url, opts }); return { json: async () => ({ role: "pharmacie" }) }; },
  };
  Object.defineProperties(w, { localStorage: { get: () => { throw new Error("stockage web interdit"); } },
    sessionStorage: { get: () => { throw new Error("stockage web interdit"); } } });
  const nav = navigateurNatif(appli, w);
  return { etat, w, nav, sub: async () => (await nav.enregistrement()).pushManager.subscribe() };
}
const propre = (etat) => { assert.equal(etat.ecouteurs.size, 2); assert.equal(etat.delais.size, 0); };

await test("autorisation dans le geste, écouteurs avant register, APNs et secret persistés", async () => {
  const { nav, etat } = pont(); await nav.canalPret(true);
  assert.equal(nav.permission(), "default"); assert.equal(typeof nav.permission(), "string");
  const reg = await nav.enregistrement();
  assert.equal(await nav.enregistrer(), reg); assert.equal(await nav.pret(), reg);
  const promesse = reg.pushManager.subscribe();
  assert.deepEqual(etat.journal, ["registration", "registrationError", "permission"]);
  const sub = await promesse;
  assert.deepEqual(etat.journal, ["registration", "registrationError", "permission", "register"]);
  assert.equal(sub.endpoint, `apns:${APNS.toLowerCase()}`);
  assert.equal(sub.options, undefined);
  assert.equal(nav.permission(), "granted");
  assert.equal(Buffer.from(sub.natif.auth, "base64url").length, 16);
  assert.deepEqual(sub.toJSON(), { endpoint: sub.endpoint, keys: { auth: sub.natif.auth } });
  assert.deepEqual(JSON.parse(etat.valeur), sub.natif); propre(etat);
});
await test("secret réutilisé pour le même jeton, renouvelé pour un autre, relance et retrait", async () => {
  const { nav, sub, etat, w } = pont(); await nav.canalPret(true);
  const premier = await sub(); assert.equal((await sub()).natif.auth, premier.natif.auth);
  etat.jeton = APNS.toLowerCase(); assert.equal((await sub()).natif.auth, premier.natif.auth);
  etat.jeton = "CD".repeat(32); const nouveau = await sub(); assert.notEqual(nouveau.natif.auth, premier.natif.auth);
  const relance = navigateurNatif(IOS, w); const reg = await relance.enregistrement();
  assert.deepEqual((await reg.pushManager.getSubscription()).toJSON(), nouveau.toJSON());
  etat.erreurRetrait = true; await nouveau.unsubscribe();
  assert.equal(etat.valeur, null); assert.equal(await reg.pushManager.getSubscription(), null);
  assert.equal(etat.journal.at(-1), "unregister");
});
await test("refus, prompt et rationale traduits sans register", async () => {
  for (const reponse of ["denied", "prompt", "prompt-with-rationale"]) {
    const { nav, sub, etat } = pont(); await nav.canalPret(true); etat.reponse = reponse;
    await assert.rejects(sub(), { name: "NotAllowedError" });
    assert.equal(nav.permission(), reponse === "denied" ? "denied" : "default");
    assert.equal(etat.journal.includes("register"), false); propre(etat);
  }
});
await test("échecs et délai borné gardent les écouteurs permanents", async () => {
  for (const mode of ["erreur", "throw", "reject", "delai"]) {
    const { nav, sub, etat } = pont(); await nav.canalPret(true); etat.mode = mode;
    const attente = sub(); const rejet = assert.rejects(attente);
    if (mode === "delai") { for (let i = 0; i < 10; i++) await Promise.resolve(); for (const fn of etat.delais.values()) fn(); }
    await rejet; assert.equal(etat.valeur, null); propre(etat);
  }
});
await test("canal fermé par défaut et revérifié après l’autorisation : jamais register", async () => {
  for (const appli of [IOS, ANDROID]) {
    const { nav, sub, etat } = pont(appli);
    assert.equal(nav.env().canalPret, false);
    await assert.rejects(sub(), { code: "indisponible" });
    await nav.canalPret(true); const attente = sub(); await nav.canalPret(false);
    await assert.rejects(attente, { code: "indisponible" });
    assert.equal(etat.journal.includes("register"), false);
    await nav.canalPret(true); assert.equal((await sub()).natif.canal, canalDe(appli));
  }
});
await test("lecture illisible, autorisation révoquée et rafraîchissement synchrone", async () => {
  const { nav, sub, etat } = pont(); await nav.canalPret(true); await sub();
  const reg = await nav.enregistrement(); etat.receive = "denied";
  assert.equal(await reg.pushManager.getSubscription(), null); assert.equal(nav.permission(), "denied");
  etat.receive = "granted"; await nav.rafraichir(); assert.equal(nav.permission(), "granted");
  for (const valeur of [null, "illisible", "{}", JSON.stringify({ canal: "fcm", jeton: FCM, auth: "a".repeat(22) }),
    JSON.stringify({ canal: "apns", jeton: APNS, auth: "court" })]) {
    etat.valeur = valeur; assert.equal(await reg.pushManager.getSubscription(), null);
  }
});
await test("toucher à froid, écoute unique, adresse identique, absente ou interdite", () => {
  const { etat, w } = pont(); etat.froid = { notification: { data: { url: "/?commandes=1" } } };
  ecouterOuverture(IOS, w); ecouterOuverture(IOS, w);
  assert.equal(etat.journal.filter((x) => x === "pushNotificationActionPerformed").length, 1);
  const toucher = etat.ecouteurs.get("pushNotificationActionPerformed");
  for (const url of ["/", "/admin", "/?outil=inconnu", "https://autre.test/?commandes=1", "//autre.test/", undefined]) toucher({ notification: { data: { url } } });
  toucher({}); toucher(null); toucher({ notification: { data: { url: "/?menu=promo_1" } } });
  assert.deepEqual(etat.destinations, ["/?commandes=1", "/?menu=promo_1"]);
  ecouterOuverture(IOS, {});
});
await test("quatre canaux Android seulement, erreurs isolées", async () => {
  const { etat, w } = pont(ANDROID); globalThis.window = w;
  try {
    await creerCanaux(IOS); assert.equal(etat.canaux.length, 0);
    etat.erreurCanal = true; await creerCanaux(ANDROID);
    assert.deepEqual(etat.canaux.map(({ id, name, importance }) => [id, name, importance]),
      [["commandes", "Commandes", 4], ["stock", "Retours en stock", 4], ["offres", "Offres et nouveautés", 3], ["infos", "Informations", 3]]);
  } finally { delete globalThis.window; }
});
await test("client natif sans VAPID ni réseau avant l’autorisation, test, catégories, retrait et oubli", async () => {
  for (const prepare of [true, false]) {
    const { nav, etat } = pont(); await nav.canalPret(true); C.installerNavigateur(nav);
    const recus = [];
    const api = { role: "pharmacie", appeler: async (action, corps) => { recus.push({ action, corps }); return { statut: 200, corps: { success: true } }; } };
    if (prepare) await C.preparer();
    const activation = C.activer({ api }); assert.equal(etat.journal[2], "permission");
    assert.equal((await activation).etat, "abonne");
    const abonner = recus[0].corps;
    assert.equal(abonner.natif.canal, "apns"); assert.equal(abonner.abonnement, undefined);
    assert.equal(abonner.appareil.libelle, "iPhone · application"); assert.equal(etat.requetes.length, 0);
    assert.equal((await C.envoyerTest({ api })).etat, "ok");
    assert.equal((await C.changerCategories({ api, categories: ["stock"] })).ok, true);
    assert.equal(recus.at(-1).corps.endpoint, `apns:${APNS.toLowerCase()}`);
    const { sub, reg } = await C.abonnementLocal();
    assert.equal(await C.renouvelerCle({ sub, reg, cle: "illisible" }), sub);
    await C.preparer(); assert.equal(etat.valeur !== null, true);
    await C.oublier(reg); assert.equal(etat.valeur, null);
    assert.deepEqual(JSON.parse(etat.requetes[0].opts.body), { action: "oublier", endpoint: sub.endpoint, auth: sub.natif.auth });
    await C.reactiver({ api }); assert.equal((await C.desactiver({ api })).ok, true); assert.equal(etat.valeur, null);
  }
});
await test("400 natif efface sans retenter, 503 rend indisponible, canal fermé bloque le client", async () => {
  for (const statut of [400, 503]) {
    const { nav, etat } = pont(); await nav.canalPret(true); C.installerNavigateur(nav);
    const r = await C.activer({ api: { appeler: async () => ({ statut, corps: { error: statut === 400 ? "abonnement" : "natif_indisponible" } }) } });
    assert.equal(r.etat, statut === 400 ? "echec" : "indisponible");
    assert.equal(etat.journal.filter((x) => x === "register").length, 1);
    if (statut === 400) assert.equal(etat.valeur, null);
    await nav.canalPret(false); assert.equal((await C.activer()).etat, "indisponible");
    assert.equal(etat.journal.filter((x) => x === "register").length, 1);
  }
});
await test("jeton retenu et erreur périmée vidés avant register, double émission ignorée", async () => {
  const { nav, sub, etat } = pont(IOS, { retenu: { registration: { value: "CD".repeat(32) }, registrationError: { error: "ancien" } } });
  await nav.canalPret(true);
  assert.equal((await sub()).natif.jeton, APNS.toLowerCase());
  etat.ecouteurs.get("registration")({ value: APNS });
  etat.ecouteurs.get("registrationError")({ error: "périmé" });
  etat.jeton = "EF".repeat(32);
  assert.equal((await sub()).natif.jeton, etat.jeton.toLowerCase());
  assert.equal(etat.journal.filter(x => x === "registration").length, 1);
  propre(etat);
});
await test("deux attentes simultanées partagent un seul register", async () => {
  const { nav, sub, etat } = pont(); await nav.canalPret(true);
  const resultats = await Promise.all([sub(), sub()]);
  assert.equal(resultats[0].endpoint, resultats[1].endpoint);
  assert.equal(etat.journal.filter(x => x === "register").length, 1);
  propre(etat);
});
await test("canal prêt attend la réponse unique du binaire et le oui du serveur", async () => {
  let repondre, lectures = 0;
  const { nav } = pont(ANDROID, { coquille: { etat: () => { lectures++; return new Promise(r => { repondre = r; }); } } });
  const attente = nav.canalPret(true);
  assert.equal(nav.env().canalPret, false);
  repondre({ fcm: true }); await attente; assert.equal(nav.env().canalPret, true);
  await nav.canalPret(false); assert.equal(nav.env().canalPret, false);
  await nav.canalPret(true); assert.equal(nav.env().canalPret, true); assert.equal(lectures, 1);
});
await test("sans Firebase : canal fermé, ni register ni unregister, Preferences effacées", async () => {
  for (const coquille of [null, { etat: async () => ({ fcm: false }) }, { etat: async () => ({}) },
    { etat: () => { throw Error("absent"); } }, { etat: async () => { throw Error("absent"); } }]) {
    const { nav, sub, etat } = pont(ANDROID, { coquille });
    await nav.canalPret(true); assert.equal(nav.env().canalPret, false);
    await assert.rejects(sub(), { code: "indisponible" });
    etat.valeur = JSON.stringify({ canal: "fcm", jeton: FCM, auth: "a".repeat(22) });
    await (await (await nav.enregistrement()).pushManager.gardee()).unsubscribe();
    assert.equal(etat.valeur, null);
    assert.equal(etat.journal.includes("register"), false); assert.equal(etat.journal.includes("unregister"), false);
  }
});
await test("gardee sans autorisation et vérification silencieuse du jeton", async () => {
  const { nav, sub, etat } = pont(); await nav.canalPret(true);
  const ancien = await sub(), reg = await nav.enregistrement();
  etat.receive = "denied";
  assert.equal(await reg.pushManager.getSubscription(), null);
  assert.deepEqual((await reg.pushManager.gardee()).toJSON(), ancien.toJSON());
  assert.equal(await nav.verifierJeton(), null);
  etat.receive = "granted";
  assert.equal(await nav.verifierJeton(), null);
  etat.jeton = "CD".repeat(32);
  const changement = await nav.verifierJeton();
  assert.deepEqual(changement.ancien.toJSON(), ancien.toJSON());
  assert.equal(changement.nouveau.natif.jeton, etat.jeton.toLowerCase());
  assert.notEqual(changement.nouveau.natif.auth, ancien.natif.auth);
  assert.deepEqual(JSON.parse(etat.valeur), changement.nouveau.natif);
  etat.mode = "erreur"; const gardee = etat.valeur;
  assert.equal(await nav.verifierJeton(), null); assert.equal(etat.valeur, gardee);
  await nav.retablirJeton(changement); assert.deepEqual(JSON.parse(etat.valeur), ancien.natif);
  assert.equal(etat.journal.filter(x => x === "permission").length, 1);
});
await test("toucher rejoué ignoré sur Android, y compris après recréation de l'activité ; jamais sur iPhone", async () => {
  const tic = () => new Promise(r => setImmediate(r));
  let garde = null;
  for (let i = 0; i < 2; i++) {
    const { w, etat } = pont(ANDROID, { ouverte: garde });
    ecouterOuverture(ANDROID, w);
    const toucher = etat.ecouteurs.get("pushNotificationActionPerformed");
    const evenement = { notification: { id: "notification-1", data: { url: "/?commandes=1" } } };
    toucher(evenement); await tic(); toucher(evenement); await tic();
    assert.equal(etat.destinations.length, i === 0 ? 1 : 0);
    toucher({ notification: { id: "notification-2-" + i, data: { url: "/?commandes=1" } } }); await tic();
    assert.equal(etat.destinations.length, i === 0 ? 2 : 1);
    garde = "notification-1";
  }
  // iPhone : l'identifiant est celui du regroupement, deux notifications d'une même commande le partagent
  const { w, etat } = pont(IOS);
  ecouterOuverture(IOS, w);
  const toucher = etat.ecouteurs.get("pushNotificationActionPerformed");
  const evenement = { notification: { id: "commande-12", data: { url: "/?commandes=1" } } };
  toucher(evenement); await tic(); toucher(evenement); await tic();
  assert.equal(etat.destinations.length, 2); assert.equal(etat.ouverte, undefined);
});
await test("installation native à la demande : partagée, sans pont ignorée, échec réessayable", async () => {
  const source = readFileSync(new URL("../src/notifications/client.js", import.meta.url), "utf8");
  const bloc = source.slice(source.indexOf("let installationNative"), source.indexOf("export function installerNavigateur"))
    .replace("export function", "function").replace('import("../natif/notifications-natif.js")', "charger()");
  for (const APPLI of [null, { pont: false }, IOS, ANDROID]) {
    let charges = 0, installs = 0;
    const ctx = { APPLI, nav: null, charger: async () => { charges++; if (charges === 1) throw Error("hors ligne"); return { navigateurNatif: a => ({ plateforme: a.plateforme }) }; },
      installerNavigateur: n => { ctx.nav = n; installs++; } };
    vm.runInNewContext(bloc, ctx);
    if (!APPLI?.pont) { await ctx.preparerNavigateur(); assert.equal(charges, 0); continue; }
    await assert.rejects(ctx.preparerNavigateur(), /hors ligne/);
    const a = ctx.preparerNavigateur(), b = ctx.preparerNavigateur(); assert.equal(a, b);
    await a; await ctx.preparerNavigateur(); assert.equal(charges, 2); assert.equal(installs, 1); assert.equal(ctx.nav.plateforme, APPLI.plateforme);
  }
  const demarrage = readFileSync(new URL("../src/notifications/demarrage.js", import.meta.url), "utf8");
  assert.match(demarrage, /await preparerNavigateur\(\);\s*await navigateur\(\)/);
  const entree = readFileSync(new URL("../src/notifications/entree.jsx", import.meta.url), "utf8");
  assert.match(entree, /await m.preparerNavigateur\(\); return import\(".\/Notifications.jsx"\)/);
  assert.match(entree, /await m.preparerNavigateur\(\); return m.oublier\(await m.navigateur\(\)/);
});
console.log(`\n${comptes} groupes OK, 0 échec`);
