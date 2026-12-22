// Hors ligne : clés générées en mémoire, APNs/FCM injectés, HTTP/2 local seulement.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http2 from "node:http2";
import { Duplex } from "node:stream";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import webpush from "web-push";
import * as N from "../netlify/functions/_push-natif.js";
import { echecPassager, traiterDifferes } from "../netlify/functions/_push-messages.js";
import * as P from "../netlify/functions/_push.js";
import { creerHandler } from "../netlify/functions/push-abonnement.js";
import { creerHandler as handlerAdmin } from "../netlify/functions/push-admin.js";
import { stockMemoire } from "./push-stock-memoire.mjs";
const vraiFetch = globalThis.fetch;
globalThis.fetch = async () => { throw new Error("réseau externe interdit"); };
let n = 0;
const eq = (nom, got, exp) => { assert.deepEqual(got, exp, nom); n++; };
const ec = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = (k) => k.export({ type: "pkcs8", format: "pem" });
const ENV = { APNS_KEY_P8: pem(ec.privateKey), APNS_KEY_ID: "ABC1234567", APNS_TEAM_ID: "DEF1234567",
  FCM_PROJECT_ID: "elixir-essai", FCM_CLIENT_EMAIL: "push@elixir-essai.iam.gserviceaccount.com", FCM_PRIVATE_KEY: pem(rsa.privateKey) };
const natif = N.configNatif(ENV), vide = N.configNatif({});
const auth = crypto.randomBytes(16).toString("base64url"), jetonA = "AB".repeat(32), jetonF = "Ab_:-09".repeat(12);
const subA = { canal: "apns", jeton: jetonA, auth }, subF = { canal: "fcm", jeton: jetonF, auth };
const ligne = (s) => ({ ...N.validerNatif(s), id: s.canal, role: "pharmacie", pharmacy_cip: "2000001", compte_email: "a@pharma.fr",
  categories: ["stock", "commandes", "infos", "offres"], installe: true, failures: 0 });
const a = ligne(subA), f = ligne(subF);
const contenu = P.charge({ categorie: "stock", titre: "De retour", corps: "Disponible", url: "/?cip=3400930000000", id: "msg-1", tag: "stock-1" });
const opts = { ttl: 600, sujet: "stock-1", delaiMs: 200 };
const reponse = (status = 200, body = {}) => new Response(JSON.stringify(body), { status });
const journaux = [], journal = (o) => journaux.push(o);
let t = Date.parse("2026-12-22T12:00:00Z");
const maintenant = () => new Date(t);
const envoi = (l, deps = {}, texte = contenu) => N.envoyerNatif(l, texte, opts, { natif, maintenant, journal, ...deps });
const decoder = (jwt, cle, dsa = false) => {
  const [h, p, s] = jwt.split(".");
  eq("signature du JWT", crypto.verify("sha256", Buffer.from(`${h}.${p}`), dsa ? { key: cle, dsaEncoding: "ieee-p1363" } : cle, Buffer.from(s, "base64url")), true);
  return { entete: JSON.parse(Buffer.from(h, "base64url")), charge: JSON.parse(Buffer.from(p, "base64url")) };
};
eq("canaux", [a.endpoint, f.endpoint, "https://fcm.googleapis.com/x", "APNS:abc", null, ""].map(N.canalDe), ["apns", "fcm", "webpush", "webpush", "webpush", "webpush"]);
eq("normalisation APNs", N.endpointNet(`apns:${jetonA}`), a.endpoint);
for (const e of [f.endpoint, "https://x/ABC", null]) eq("autres endpoints intacts", N.endpointNet(e), e);
eq("validation APNs", N.validerNatif(subA), { ok: true, endpoint: `apns:${jetonA.toLowerCase()}`, p256dh: "natif", auth, plateforme: "ios" });
eq("plateforme FCM", f.plateforme, "android");
for (const [canal, min, max, lettre] of [["apns", 64, 200, "a"], ["fcm", 64, 900, "Z"]]) {
  for (const taille of [min - 1, min, max, max + 1]) eq(`${canal} longueur`, N.validerNatif({ canal, jeton: lettre.repeat(taille), auth }).ok, taille >= min && taille <= max);
  for (const interdit of ["/", "?", "#", "%", " ", "\n", ".", "é", "\\", "@"])
    eq(`${canal} caractère interdit`, N.validerNatif({ canal, jeton: lettre.repeat(70) + interdit, auth }).ok, false);
}
for (const secret of ["", "a", "!".repeat(22), crypto.randomBytes(15).toString("base64url"), crypto.randomBytes(17).toString("base64url")])
  eq("secret invalide", N.validerNatif({ ...subA, auth: secret }).ok, false);
eq("tolérances du secret Web Push", N.validerNatif({ ...subA, auth: ` ${auth}== ` }).auth, auth);
for (const s of [null, {}, [], "x", { ...subA, canal: "webpush" }, { ...subA, jeton: 42 }]) eq("abonnement invalide", N.validerNatif(s).ok, false);
eq("absence normale", vide, { apns: { ok: false, defauts: [] }, fcm: { ok: false, defauts: [] } });
eq("configuration complète", [natif.apns.ok, natif.fcm.ok, natif.apns.topic], [true, true, "fr.elixirpharma.commande"]);
const partiel = N.configNatif({ APNS_KEY_ID: "court", FCM_PROJECT_ID: "x" });
eq("un défaut par problème", [partiel.apns.defauts.length, partiel.fcm.defauts.length], [3, 3]);
const mauvais = N.configNatif({ ...ENV, APNS_KEY_P8: "CLE-ILLISIBLE-NE-PAS-AFFICHER", FCM_PRIVATE_KEY: "AUTRE-CLE-ILLISIBLE" });
eq("clés illisibles", [mauvais.apns.ok, mauvais.fcm.ok, mauvais.apns.defauts.length, mauvais.fcm.defauts.length], [false, false, 1, 1]);
const types = N.configNatif({ ...ENV, APNS_KEY_P8: ENV.FCM_PRIVATE_KEY, FCM_PRIVATE_KEY: ENV.APNS_KEY_P8 });
eq("mauvais types", [types.apns.ok, types.fcm.ok], [false, false]);
const ec384 = crypto.generateKeyPairSync("ec", { namedCurve: "secp384r1" });
eq("mauvaise courbe", N.configNatif({ ...ENV, APNS_KEY_P8: pem(ec384.privateKey) }).apns.ok, false);
const litteraux = N.configNatif({ ...ENV, APNS_KEY_P8: ENV.APNS_KEY_P8.replace(/\n/g, "\\n"), FCM_PRIVATE_KEY: ENV.FCM_PRIVATE_KEY.replace(/\n/g, "\\n") });
eq("retours littéraux", [litteraux.apns.ok, litteraux.fcm.ok], [true, true]);
const defauts = JSON.stringify([partiel, mauvais, types].map((c) => [c.apns.defauts, c.fcm.defauts]));
for (const secret of [ENV.APNS_KEY_P8, ENV.FCM_PRIVATE_KEY, "CLE-ILLISIBLE-NE-PAS-AFFICHER", "AUTRE-CLE-ILLISIBLE"])
  eq("aucune clé dans les défauts", defauts.includes(secret), false);
eq("clé non sérialisable", JSON.stringify(natif).includes("PRIVATE KEY"), false);
eq("topic seul partiel", N.configNatif({ APNS_TOPIC: "fr.elixirpharma.commande" }).apns.defauts.length, 3);
eq("projet/topic contrôlés", [N.configNatif({ ...ENV, FCM_PROJECT_ID: "x/../../a" }).fcm.ok, N.configNatif({ ...ENV, APNS_TOPIC: "x\r\ny" }).apns.ok], [false, false]);

// APNs JWT, en-têtes et corps, réutilisation y compris à travers les lectures de configuration.
const appelsA = [];
const fauxApns = async (url, init) => { appelsA.push({ url, init }); return reponse(); };
eq("APNs 200", await envoi(a, { http2: fauxApns }), { ok: true, statut: 200 });
const jwt1 = appelsA[0].init.headers.authorization.slice(7), jwt = decoder(jwt1, ec.publicKey, true);
eq("en-tête JWT APNs", jwt.entete, { alg: "ES256", kid: ENV.APNS_KEY_ID });
eq("charge JWT APNs", jwt.charge, { iss: ENV.APNS_TEAM_ID, iat: t / 1000 });
const entetes = appelsA[0].init.headers;
eq("APNs hôte/chemin", appelsA[0].url, `https://api.push.apple.com/3/device/${jetonA.toLowerCase()}`);
eq("APNs en-têtes", [entetes["apns-topic"], entetes["apns-push-type"], entetes["apns-priority"], entetes["apns-expiration"], entetes["apns-collapse-id"]],
  ["fr.elixirpharma.commande", "alert", "10", String(t / 1000 + 600), "stock-1"]);
eq("APNs corps", JSON.parse(appelsA[0].init.body), { aps: { alert: { title: "De retour", body: "Disponible" }, sound: "default", "thread-id": "stock" }, url: "/?cip=3400930000000", categorie: "stock", id: "msg-1" });
for (const minutes of [1, 19, 20, 49]) {
  await envoi(a, { natif: N.configNatif(ENV), maintenant: () => new Date(t + minutes * 60e3), http2: fauxApns });
  eq("JWT réutilisé avant 50 min", appelsA.at(-1).init.headers.authorization.slice(7) === jwt1, true);
}
t += 50 * 60e3; await envoi(a, { http2: fauxApns });
const jwt2 = appelsA.at(-1).init.headers.authorization.slice(7);
eq("JWT renouvelé", jwt1 !== jwt2, true);
eq("nouvel iat", decoder(jwt2, ec.publicKey, true).charge.iat, t / 1000);
await envoi(a, { http2: async () => reponse(403, { reason: "ExpiredProviderToken" }) }); await envoi(a, { http2: fauxApns });
eq("403 sans renouvellement anticipé", appelsA.at(-1).init.headers.authorization.slice(7) === jwt2, true);
await N.envoyerNatif(a, contenu, { ttl: 0, sujet: "é-".repeat(100) }, { natif, maintenant, http2: fauxApns });
eq("expiration immédiate", appelsA.at(-1).init.headers["apns-expiration"], "0");
eq("collapse <= 64 octets", Buffer.byteLength(appelsA.at(-1).init.headers["apns-collapse-id"]) <= 64, true);
for (const [statut, reason, retiree, configuration] of [[410, "Unregistered", true, false], [400, "DeviceTokenNotForTopic", false, true],
  [400, "TopicDisallowed", false, true], [403, "InvalidProviderToken", false, true], [403, "BadCertificateEnvironment", false, true],
  [429, "TooManyRequests", false, false], [500, "InternalServerError", false, true]]) {
  const r = await envoi(a, { http2: async () => reponse(statut, { reason }) });
  eq(`APNs ${statut} ${reason}`, [r.ok, r.statut, !!r.retiree, !!r.configuration], [false, statut, retiree, configuration]);
}
for (const [statut, reason, exp] of [[200, null, [true, false, false]], [410, "Unregistered", [false, true, false]], [400, "BadDeviceToken", [false, true, false]], [403, "InvalidProviderToken", [false, false, false]], [500, "InternalServerError", [false, false, false]]]) {
  const hotes = [];
  const r = await envoi(a, { http2: async (url) => { hotes.push(new URL(url).hostname); return hotes.length === 1 ? reponse(400, { reason: "BadDeviceToken" }) : reponse(statut, { reason }); } });
  eq("production puis sandbox UNE fois", hotes, ["api.push.apple.com", "api.sandbox.push.apple.com"]);
  eq("résultat sandbox", [r.ok, !!r.retiree, !!r.configuration], exp);
}
eq("APNs muet borné", (await envoi(a, { http2: () => new Promise(() => {}) })).erreur, "délai dépassé");
eq("APNs exception sans contenu", (await envoi(a, { http2: () => { throw new Error(jetonA); } })).erreur, "injoignable");
await envoi(a, { http2: async () => reponse(400, { reason: jetonA }) });
let invalide = 0;
await envoi({ ...a, endpoint: `apns:${jetonA}/pirate` }, { http2: async () => { invalide++; return reponse(); } });
eq("ligne ancienne invalide jamais envoyée", invalide, 0);

// OAuth/FCM : signature RS256, cache concurrent, expiration, messages et classification des erreurs.
const appelsF = []; let oauth = 0;
const fauxFcm = async (url, init) => { appelsF.push({ url, init }); return url === "https://oauth2.googleapis.com/token" ? reponse(200, { access_token: `acces-${++oauth}`, expires_in: 3600 }) : reponse(); };
const rf = await Promise.all(Array.from({ length: 10 }, () => envoi(f, { transport: fauxFcm })));
eq("10 FCM un OAuth", [rf.every((r) => r.ok), oauth], [true, 1]);
const demande = appelsF[0], formulaire = new URLSearchParams(demande.init.body);
eq("OAuth méthode/type", [demande.init.method, demande.init.headers["Content-Type"]], ["POST", "application/x-www-form-urlencoded"]);
eq("grant OAuth", formulaire.get("grant_type"), "urn:ietf:params:oauth:grant-type:jwt-bearer");
const assertion = decoder(formulaire.get("assertion"), rsa.publicKey);
eq("OAuth alg", assertion.entete.alg, "RS256");
eq("OAuth charge", assertion.charge, { iss: ENV.FCM_CLIENT_EMAIL, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: demande.url, iat: t / 1000, exp: t / 1000 + 3600 });
eq("FCM URL", appelsF[1].url, "https://fcm.googleapis.com/v1/projects/elixir-essai/messages:send");
eq("FCM autorisation", appelsF[1].init.headers.Authorization, "Bearer acces-1");
eq("FCM corps", JSON.parse(appelsF[1].init.body), { message: { token: jetonF, notification: { title: "De retour", body: "Disponible" }, data: { url: "/?cip=3400930000000", categorie: "stock", id: "msg-1" }, android: { ttl: "600s", collapse_key: "stock-1", notification: { channel_id: "stock", tag: "stock-1" } } } });
t += 3539e3; await envoi(f, { transport: fauxFcm, natif: N.configNatif(ENV) }); eq("cache avant marge", oauth, 1);
t += 1000; await envoi(f, { transport: fauxFcm }); eq("renouvellement marge 60s", oauth, 2);
for (const categorie of ["commandes", "infos", "offres", "test", null]) {
  await envoi(f, { transport: fauxFcm }, P.charge({ categorie, titre: "t", url: "/" }));
  const m = JSON.parse(appelsF.at(-1).init.body).message;
  eq("canal Android", m.android.notification.channel_id, ["infos", "offres"].includes(categorie) ? categorie : "commandes");
  eq("données chaînes, absentes omises", m.data, { url: "/", ...(categorie ? { categorie } : {}) });
}
const erreurFcm = (code) => ({ error: { status: "NOT_FOUND", message: jetonF, details: [{ "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError", errorCode: code }] } });
for (const [statut, code, retiree, configuration] of [[404, "UNREGISTERED", true, false], [404, "NOT_FOUND", false, false], [400, "INVALID_ARGUMENT", false, true], [401, "UNAUTHENTICATED", false, true], [403, "PERMISSION_DENIED", false, true], [403, "SENDER_ID_MISMATCH", false, true], [429, "QUOTA_EXCEEDED", false, true], [500, "INTERNAL", false, true]]) {
  const r = await envoi(f, { transport: async () => reponse(statut, erreurFcm(code)) });
  eq(`FCM ${statut} ${code}`, [r.ok, r.statut, !!r.retiree, !!r.configuration], [false, statut, retiree, configuration]);
}
for (const [i, transport] of [async () => reponse(403, { error: jetonF }), async () => { throw new Error(jetonF); }, async () => reponse(200, {}), () => new Promise(() => {})].entries()) {
  const r = await envoi(f, { natif: N.configNatif({ ...ENV, FCM_PROJECT_ID: `elixir-oauth-${i}` }), transport });
  eq("échec OAuth configuration", [r.configuration, !!r.retiree, r.statut, r.passager], [true, false, 0, [false, true, false, true][i]]);
}
eq("FCM 403 même avec détails malformés", (await envoi(f, { transport: async () => reponse(403, { error: { details: [null] } }) })).configuration, true);
eq("FCM délai ordinaire", (await envoi(f, { transport: () => new Promise(() => {}) })).erreur, "délai dépassé");
eq("FCM exception ordinaire", (await envoi(f, { transport: () => { throw new Error(jetonF); } })).configuration, undefined);

// Mélange Web Push/APNs/FCM et base.
const vapid = webpush.generateVAPIDKeys();
const conf = P.configPush({ VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, SUPABASE_URL: "https://essai.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "essai" });
const cles = conf.cles, ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
const w = { ...a, id: "web", endpoint: "https://fcm.googleapis.com/fcm/send/essai", p256dh: ecdh.getPublicKey().toString("base64url"), auth };
let webRecus = 0;
const transportMixte = async (url, init) => { if (url === w.endpoint) { webRecus++; eq("web aes128gcm", init.headers["Content-Encoding"], "aes128gcm"); return reponse(201); } return fauxFcm(url, init); };
const groupe = async (lignes, extras = {}, o = {}) => {
  const stock = stockMemoire({ lignes });
  const r = await P.envoyerAAppareils(stock.db.ab.slice(), contenu, { cles, ...opts, ...o }, { stock, natif, maintenant, journal, transport: transportMixte, http2: fauxApns, ...extras });
  return { r, stock };
};
const compte = (r) => [r.envoyes, r.echecs, r.retires, r.ignores];
{
  const { r, stock } = await groupe([w, a, f]); eq("trois canaux", compte(r), [3, 0, 0, 0]);
  eq("base succès", stock.db.ab.every((l) => l.failures === 0 && l.last_success_at === maintenant().toISOString()), true); eq("un Web Push", webRecus, 1);
}
{
  const avant = journaux.length;
  const { r, stock } = await groupe([w, { ...a, failures: 99 }, { ...a, id: "a2" }, f], { natif: vide });
  eq("natifs absents ignorés", compte(r), [1, 0, 0, 3]);
  eq("lignes intactes", [stock.db.ab.length, stock.db.ab.find((l) => l.id === a.id).failures, stock.db.supprimes], [4, 99, []]);
  eq("un journal par canal", journaux.slice(avant).filter((o) => o.evt === "push_envoi"), [{ evt: "push_envoi", code: "natif_non_configure", canal: "apns" }, { evt: "push_envoi", code: "natif_non_configure", canal: "fcm" }]);
}
{
  let appels = 0; const avant = journaux.length;
  const { r, stock } = await groupe([w, ...Array.from({ length: 5 }, (_, i) => ({ ...a, id: `c${i}`, failures: 9 }))], { http2: async () => { appels++; return reponse(403, { reason: "InvalidProviderToken" }); } }, { parallele: 1 });
  eq("403 sans échec/retrait", [compte(r), stock.db.ab.slice(1).map((l) => l.failures)], [[1, 0, 0, 5], [9, 9, 9, 9, 9]]);
  eq("arrêt canal, journal unique", [appels, journaux.slice(avant).filter((o) => o.code === "natif_configuration").length], [1, 1]);
}
{
  const { r, stock } = await groupe([w, a, f], { http2: () => { throw new Error(jetonA); } });
  eq("exception isolée", compte(r), [2, 1, 0, 0]); eq("échec incrémenté", stock.db.ab.find((l) => l.id === a.id).failures, 1);
}
{
  const { r, stock } = await groupe([w, a, f], { http2: async () => reponse(410, { reason: "Unregistered" }), transport: async (url, init) => url === w.endpoint ? transportMixte(url, init) : reponse(404, erreurFcm("UNREGISTERED")) });
  eq("retraits natifs", [compte(r), stock.db.ab.map((l) => l.id)], [[1, 0, 2, 0], ["web"]]);
}
{
  const { r, stock } = await groupe([{ ...a, failures: 9 }, f], { http2: async () => reponse(429), transport: async () => reponse(400, erreurFcm("INVALID_ARGUMENT")) });
  eq("filet ordinaire", [compte(r), stock.db.ab.map((l) => [l.id, l.failures])], [[0, 1, 0, 1], [["apns", 10], ["fcm", 0]]]);
}
// Une erreur de jeton reste locale, même si le second hôte refuse notre clé.
for (const sandbox of [403, 400, 429, 503, "reseau"]) {
  let appels = 0;
  const { r, stock } = await groupe([{ ...a, failures: 99 }, { ...a, id: "suivant" }], { http2: async () => {
    appels++;
    if (appels === 1) return reponse(400, { reason: "BadDeviceToken" });
    if (appels === 2) { if (sandbox === "reseau") throw new Error("réseau"); return reponse(sandbox, { reason: "BadEnvironmentKeyIdInToken" }); }
    return reponse();
  } }, { parallele: 1 });
  eq("sandbox isolé, appareil suivant servi", [compte(r), appels, stock.db.ab.length, stock.db.ab[0].failures], [[1, 1, 0, 0], 3, 2, 100]);
}
{
  const { r, stock } = await groupe([a, { ...a, id: "suivant" }], { http2: async () => reponse(400, { reason: "DeviceTokenNotForTopic" }) });
  eq("mauvais topic sans retrait", [compte(r), stock.db.supprimes], [[0, 0, 0, 2], []]);
  let appels = 0;
  const g = await groupe([f, { ...f, id: "suivant" }], { transport: async () => ++appels === 1 ? reponse(403, erreurFcm("SENDER_ID_MISMATCH")) : reponse() }, { parallele: 1 });
  eq("mauvais projet ambigu isolé", compte(g.r), [1, 0, 0, 1]);
}
for (const statut of [503, 401]) {
  const configNative = N.configNatif({ ...ENV, FCM_PROJECT_ID: `elixir-panne-${statut}` });
  const transport = async () => reponse(statut);
  const direct = await envoi(f, { natif: configNative, transport });
  eq("OAuth classement passager", [direct.configuration, direct.passager], [true, statut === 503]);
  const stock = stockMemoire({ lignes: [f, { ...f, id: "suivant" }], horloge: maintenant });
  const r = await P.notifierPharmacie("2000001", "commandes", { titre: "t" }, { stock, config: conf, natif: configNative, transport, maintenant, journal });
  eq("OAuth remonté sans changer raison", [r.envoyes, r.echecs, r.ignores, r.passagers, r.raison, echecPassager(r)], [0, 0, 2, statut === 503 ? 2 : 0, statut === 503 ? null : "configuration", true]);
  eq("panne passagère hors plafond", stock.db.envois[0].nb_appareils, 0);
  const date = new Date("2026-12-22T09:00:00Z");
  await stock.evenements.reserver({ cle: "differe-natif", empreinte: "differe-natif", resultat: "differe", recu_le: date.toISOString(), a_envoyer_le: date.toISOString(), pharmacy_cip: "2000001" });
  const bilan = await traiterDifferes({ stock, maintenant: () => date, notifier: async () => r, journal });
  eq("différé selon nature OAuth", bilan.reportes, 1);
  if (statut === 503) {
    eq("report dix minutes", stock.db.evenements[0].a_envoyer_le, "2026-12-22T09:10:00.000Z");
    const fin = await traiterDifferes({ stock, maintenant: () => new Date("2026-12-23T09:00:00Z"), notifier: async () => r, journal });
    eq("différé expiré malgré échéance reportée", [fin.reportes, stock.db.evenements[0].resultat], [0, "erreur"]);
  }
}
for (const [statut, reason] of [[429, "TooManyProviderTokenUpdates"], [503, "ServiceUnavailable"]]) {
  const { r, stock } = await groupe([a, { ...a, id: "suivant" }], { http2: async () => reponse(statut, { reason }) }, { parallele: 1 });
  eq("APNs canal passager intact", [r.passagers, compte(r), stock.db.ab.length], [2, [0, 0, 0, 2], 2]);
}
// B1–B4 : classification complète, sans requête extérieure.
for (const statut of [408, 429]) {
  const r = await envoi(f, { natif: N.configNatif({ ...ENV, FCM_PROJECT_ID: `elixir-oauth-limit-${statut}` }), transport: async () => reponse(statut) });
  eq("B1 OAuth limite passagère certaine", [r.configuration, r.passager, !!r.ambigu], [true, true, false]);
}
for (const [appareil, statut, raison, passager] of [
  [a, 400, "DeviceTokenNotForTopic", false], [a, 503, "ServiceUnavailable", true], [a, 429, "TooManyProviderTokenUpdates", true],
  [f, 403, "SENDER_ID_MISMATCH", false], [f, 400, "INVALID_ARGUMENT", false], [f, 500, "INTERNAL", true],
  [f, 503, "UNAVAILABLE", true], [f, 429, "QUOTA_EXCEEDED", true],
]) {
  const r = await envoi(appareil, { http2: async () => reponse(statut, { reason: raison }), transport: async () => reponse(statut, erreurFcm(raison)) });
  eq("B2/B4 configuration ambiguë", [r.configuration, r.ambigu, !!r.passager, !!r.retiree], [true, true, passager, false]);
}
for (const appareil of [a, f]) {
  for (const silence of [false, true]) {
    const panne = () => { if (silence) return new Promise(() => {}); throw new Error("réseau"); };
    const { r, stock } = await groupe([appareil], { http2: panne, transport: panne }, { delaiMs: 10 });
    eq("B3/C2 réseau production : échec et passager", [r.echecs, r.passagers, r.ignores, stock.db.ab[0].failures], [1, 1, 0, 1]);
    const date = "2026-12-22T09:00:00.000Z";
    await stock.evenements.reserver({ cle: "differe-reseau", empreinte: "differe-reseau", recu_le: date, a_envoyer_le: date, resultat: "differe" });
    const differe = await traiterDifferes({ stock, maintenant: () => new Date(date), journal, notifier: async () => ({ ...r, raison: null }) });
    eq("D1 réseau APNs/FCM : report", differe.reportes, 1);
  }
}
for (const statut of [429, 503]) {
  const date = "2026-12-22T09:00:00.000Z";
  const stock = stockMemoire({ lignes: [f], horloge: () => new Date(date) });
  await stock.evenements.reserver({ cle: "differe-fcm", empreinte: "differe-fcm", recu_le: date, a_envoyer_le: date,
    resultat: "differe", pharmacy_cip: "2000001", type: "commande" });
  const bilan = await traiterDifferes({ stock, config: conf, natif, maintenant: () => new Date(date), journal,
    transport: async (url) => url.includes("oauth2") ? reponse(200, { access_token: "test", expires_in: 3600 }) : reponse(statut, erreurFcm(statut === 429 ? "QUOTA_EXCEEDED" : "UNAVAILABLE")) });
  eq("D1 FCM passager via notifierPharmacie : report dix minutes", [bilan.reportes, stock.db.evenements[0].a_envoyer_le], [1, "2026-12-22T09:10:00.000Z"]);
}
for (const statut of [400, 503]) {
  let appels = 0;
  const { r } = await groupe(Array.from({ length: 300 }, (_, i) => ({ ...a, id: `isole-${i}` })), {
    http2: async () => ++appels === 1 ? reponse(statut, { reason: statut === 400 ? "DeviceTokenNotForTopic" : "ServiceUnavailable" }) : reponse(),
  });
  eq("C1 un ambigu sur 300 n'arrête pas le canal", [r.envoyes, r.echecs, r.ignores, appels], [299, 0, 1, 300]);
}
for (const codes of [[503, 503, 503], [503, 503, 200, 503, 503, 200]]) {
  let appels = 0;
  const { r, stock } = await groupe(Array.from({ length: 8 }, (_, i) => ({ ...a, id: `serie-${i}` })), {
    http2: async () => reponse(codes[appels++] || 200, { reason: "ServiceUnavailable" }),
  }, { parallele: 1 });
  eq("C1 trois ambigus ou succès intermédiaire", [appels, r.envoyes, r.ignores, r.passagers, r.configurations], codes.length === 3 ? [3, 0, 8, 8, 0] : [8, 4, 4, 4, 0]);
  eq("C1 aucune ligne imputée", stock.db.ab.every((l) => l.failures === 0), true);
}
{
  let appels = 0;
  const { r } = await groupe([a, { ...a, id: "suivant" }], { http2: async () => { appels++; return reponse(403); } }, { parallele: 1 });
  eq("C3 configuration certaine arrête immédiatement", [appels, r.configurations, r.ignores, r.passagers], [1, 2, 2, 0]);
  for (const raison of ["InvalidProviderToken", "DeviceTokenNotForTopic"]) {
    const stock = stockMemoire({ lignes: [a], horloge: maintenant });
    const r = await P.notifierPharmacie("2000001", "commandes", { titre: "t" }, { stock, config: conf, natif, maintenant,
      http2: async () => reponse(raison === "InvalidProviderToken" ? 403 : 400, { reason: raison }), journal });
    eq("C3 configuration certaine ou ambiguë sans plafond", [r.raison, stock.db.envois[0].nb_appareils], [raison === "InvalidProviderToken" ? "configuration" : null, 0]);
  }
  const reprise = stockMemoire({ lignes: [a], reglages: { ouverture: "toutes", plafond_commandes_24h: 1 }, horloge: maintenant });
  const optsReprise = { stock: reprise, config: conf, natif, maintenant, journal, http2: async () => reponse(403, { reason: "InvalidProviderToken" }) };
  for (let i = 0; i < 10; i++) {
    const r = await P.notifierPharmacie("2000001", "commandes", { titre: "t", tag: `cle-${i}` }, optsReprise);
    eq("C3 dix refus certains sans plafond", [r.raison, echecPassager(r)], ["configuration", true]);
  }
  const repare = await P.notifierPharmacie("2000001", "commandes", { titre: "t" }, { ...optsReprise, http2: fauxApns });
  eq("C3 après correction de clé, notification servie", [repare.envoyes, repare.raison], [1, null]);
  const stock = stockMemoire({ lignes: [a, f], horloge: maintenant });
  const id = (await stock.annonces.creer({ titre: "t", corps: "c", url: "/", audience: "toutes", statut: "en_file", categorie: "offres" })).annonce.id;
  await P.diffuserAnnonce(id, { stock, config: conf, natif, maintenant, journal, http2: async () => reponse(503), transport: async () => reponse(503) });
  const annonce = await stock.annonces.lire(id);
  eq("C4 avertissement admin sans nouveau statut", [annonce.statut, annonce.erreur], ["envoyee", "2 appareil(s) non joint(s), dont 2 ignoré(s) ; 2 panne(s) passagère(s)."]);
}
eq("hoteDe tolérant", [P.hoteDe(a.endpoint), P.hoteDe(f.endpoint), P.hoteDe(w.endpoint)], [null, null, "fcm.googleapis.com"]);
eq("statistiques", P.statistiques([a, f], maintenant()).stats.par_plateforme, { ios: 1, android: 1, ordinateur: 0, autre: 0 });
await assert.rejects(() => P.envoyerAAppareils([a], contenu, {}, { natif }), { code: "configuration" }); n++;

// Vérification des points d'entrée automatiques et de la tolérance du stockage/ménage.
{
  const stock = stockMemoire({ lignes: [a, f], horloge: maintenant });
  const r = await P.notifierPharmacie("2000001", "stock", { titre: "t", corps: "c" }, { stock, config: conf, natif, http2: fauxApns, transport: fauxFcm, maintenant, journal });
  eq("notifierPharmacie natif", [r.envoyes, r.echecs, r.retires], [2, 0, 0]);
  const id = (await stock.annonces.creer({ titre: "t", corps: "c", url: "/", audience: "toutes", statut: "en_file", categorie: "offres" })).annonce.id;
  const d = await P.diffuserAnnonce(id, { stock, config: conf, natif, http2: fauxApns, transport: fauxFcm, maintenant, journal });
  eq("diffuserAnnonce natif", [d.envoyes, d.echecs, d.retires], [2, 0, 0]);
  await P.menage({ stock, maintenant, journal });
  eq("ménage garde les appareils natifs actifs", stock.db.ab.length, 2);
}
{
  const { r, stock } = await groupe([w, { ...f, failures: 9 }], { transport: async (url, init) => url === w.endpoint ? transportMixte(url, init) : reponse(401, erreurFcm("UNAUTHENTICATED")) });
  eq("FCM 401 conserve failures", [compte(r), stock.db.ab.find((l) => l.id === f.id).failures], [[1, 0, 0, 1], 9]);
}
const urlsStock = [];
const stockHttp = P.creerStockPush({ url: "https://essai.supabase.co", cle: "essai", fetch: async (url) => { urlsStock.push(url); return reponse(200, []); } });
await stockHttp.abonnements.parEndpoint(a.endpoint);
eq("lecture native filtre encodé", urlsStock[0].includes(`endpoint=eq.${encodeURIComponent(a.endpoint)}`), true);

// Vrai moteur HTTP/2 en clair sur deux Duplex en mémoire (aucun port nécessaire dans le bac à sable).
const serveur = http2.createServer({ settings: { maxConcurrentStreams: 1 } }), sessionsServeur = new Set(), recuesH2 = [];
serveur.on("session", (s) => { sessionsServeur.add(s); s.on("error", () => {}); s.on("close", () => sessionsServeur.delete(s)); });
let mode = "ok", connexions = 0, refus = 0, departs = 0, goaways = 0, premiereMuette = null, essaisSandbox = 0;
serveur.on("stream", (stream, headers) => {
  stream.on("error", () => {}); let body = "";
  stream.setEncoding("utf8"); stream.on("data", (m) => { body += m; });
  stream.on("end", () => {
    recuesH2.push({ headers, body });
    if (mode === "muet") return;
    if (mode === "muet-premier") {
      premiereMuette ||= stream.session;
      if (stream.session === premiereMuette) return;
    }
    if (mode === "interdit") { stream.respond({ ":status": 403 }); stream.end(JSON.stringify({ reason: "InvalidProviderToken" })); return; }
    if ((mode === "goaway" || mode === "goaway-refus") && goaways++ === 0) {
      stream.session.goaway(http2.constants.NGHTTP2_NO_ERROR, mode === "goaway" ? stream.id : 0);
      if (mode === "goaway-refus") stream.close(http2.constants.NGHTTP2_REFUSED_STREAM);
      else setTimeout(() => { if (!stream.destroyed) { stream.respond({ ":status": 200 }); stream.end("{}"); } }, 10);
      return;
    }
    if (mode === "sandbox-perdu") {
      if (String(headers[":authority"]).startsWith("api.sandbox")) { stream.session.destroy(); return; }
      if (essaisSandbox++ < 4) { stream.respond({ ":status": 400 }); stream.end(JSON.stringify({ reason: "BadDeviceToken" })); return; }
    }
    if ((mode === "refus" && refus++ === 0) || mode === "refus-toujours") { stream.close(http2.constants.NGHTTP2_REFUSED_STREAM); return; }
    if (mode === "lent") { setTimeout(() => { if (!stream.destroyed) { stream.respond({ ":status": 200 }); stream.end("{}"); } }, 5); return; }
    if (mode === "sandbox" && String(headers[":authority"]).split(":")[0] === "api.push.apple.com") {
      stream.respond({ ":status": 400 }); stream.end(JSON.stringify({ reason: "BadDeviceToken" })); return;
    }
    if (mode === "coupe") { stream.close(http2.constants.NGHTTP2_INTERNAL_ERROR); return; }
    if (!stream.session) return;   // flux d'un essai précédent, arrivé après la fermeture de sa session
    if ((mode === "depart" && departs++ === 0) || mode === "depart-toujours") { stream.session.destroy(); return; }
    stream.respond({ ":status": 200 }); stream.end("{}");
  });
});
const sessionsClient = [], tuyaux = [];
const moduleH2 = { connect: (origine) => {
  connexions++;
  let client, distant;
  client = new Duplex({ read() {}, write(c, e, cb) { distant.push(c); cb(); }, final(cb) { distant.push(null); cb(); } });
  distant = new Duplex({ read() {}, write(c, e, cb) { client.push(c); cb(); }, final(cb) { client.push(null); cb(); } });
  tuyaux.push(client, distant);
  serveur.emit("connection", distant);
  const s = http2.connect(origine.replace("https:", "http:"), { createConnection: () => client });
  sessionsClient.push(s); return s;
} };
try {
  const { r } = await groupe(Array.from({ length: 8 }, (_, i) => ({ ...a, id: `h${i}` })), { http2: moduleH2 });
  eq("HTTP/2 8 requêtes une session", [r.envoyes, connexions, recuesH2.length], [8, 1, 8]);
  eq("sessions fermées", sessionsClient.every((s) => s.closed || s.destroyed), true);
  eq("HTTP/2 chemin méthode corps", [recuesH2[0].headers[":path"], recuesH2[0].headers[":method"], JSON.parse(recuesH2[0].body).url], [`/3/device/${jetonA.toLowerCase()}`, "POST", "/?cip=3400930000000"]);
  mode = "lent";
  const rafale = await groupe(Array.from({ length: 20 }, (_, i) => ({ ...a, id: `rafale-${i}` })), { http2: moduleH2 }, { delaiMs: 2000 });
  eq("20 flux sur limite 1 avec latence", compte(rafale.r), [20, 0, 0, 0]);
  mode = "refus";
  eq("flux refusé rejoué", [(await groupe([a], { http2: moduleH2 })).r.envoyes, refus], [1, 2]);
  mode = "refus-toujours";
  const avantRefus = recuesH2.length;
  eq("rejeu une seule fois", [(await groupe([a], { http2: moduleH2 })).r.echecs, recuesH2.length - avantRefus], [1, 2]);
  mode = "sandbox";
  const avantConnexions = connexions;
  eq("HTTP/2 sandbox succès", (await groupe([{ ...a, id: "s1" }, { ...a, id: "s2" }], { http2: moduleH2 })).r.envoyes, 2);
  eq("HTTP/2 une session par hôte", connexions - avantConnexions, 2);
  mode = "muet"; eq("HTTP/2 délai", (await groupe([a], { http2: moduleH2 }, { delaiMs: 50 })).r.parLigne.get(a.id).erreur, "délai dépassé");
  mode = "muet";
  const avantFile = recuesH2.length;
  const fileBornee = await groupe(Array.from({ length: 20 }, (_, i) => ({ ...a, id: `attente-${i}` })), { http2: moduleH2 }, { delaiMs: 30 });
  eq("délai couvre aussi la file", [fileBornee.r.echecs, recuesH2.length - avantFile < 20], [20, true]);
  const sessions = N.creerSessions(moduleH2);
  const attentes = Array.from({ length: 20 }, () => sessions.envoyer("https://api.push.apple.com/test", { headers: {}, body: "{}" }, 10000));
  sessions.fermerSessions();
  eq("fermeture rejette aussi toute la file", (await Promise.allSettled(attentes)).every((r) => r.status === "rejected"), true);
  mode = "coupe"; eq("HTTP/2 interruption", (await groupe([a], { http2: moduleH2 })).r.echecs, 1);
  // Connexion fermée par le fournisseur : l'appareil en cours échoue, les suivants repartent sur une connexion neuve
  mode = "depart";
  let avantDepart = connexions;
  const depart = await groupe(Array.from({ length: 3 }, (_, i) => ({ ...a, id: `depart-${i}` })), { http2: moduleH2 }, { parallele: 20 });
  eq("connexion perdue : un échec, les suivants sur une connexion neuve", [depart.r.envoyes, depart.r.echecs, connexions - avantDepart], [2, 1, 2]);
  // Le fournisseur ferme toutes les connexions : trois essais par hôte, puis canal arrêté (panne passagère, lignes intactes)
  mode = "depart-toujours"; avantDepart = connexions;
  const refuse = await groupe(Array.from({ length: 6 }, (_, i) => ({ ...a, id: `ferme-${i}` })), { http2: moduleH2 }, { parallele: 20 });
  eq("connexions refusées : trois essais puis canal arrêté, panne passagère", [refuse.r.envoyes, refuse.r.echecs, refuse.r.retires, refuse.r.ignores, refuse.r.passagers, connexions - avantDepart], [0, 3, 0, 3, 6, 3]);
  // A2 : GOAWAY gracieux et rejeu d'un flux explicitement refusé sur la nouvelle connexion.
  for (const m of ["goaway", "goaway-refus"]) {
    mode = m; goaways = 0;
    const avant = connexions;
    const g = await groupe(Array.from({ length: 3 }, (_, i) => ({ ...a, id: `goaway-${i}` })), { http2: moduleH2 });
    eq("A2 GOAWAY ne perd aucun appareil", [g.r.envoyes, g.r.echecs, connexions - avant], [3, 0, 2]);
  }
  // A3 : la file garde son délai initial sur la nouvelle connexion, l'actif expiré n'est pas rejoué.
  mode = "muet-premier";
  const muet = N.creerSessions(moduleH2), avantMuet = connexions;
  const premier = muet.envoyer("https://api.push.apple.com/test", { headers: {}, body: "{}" }, 20).catch((e) => e.name);
  const suivant = muet.envoyer("https://api.push.apple.com/test", { headers: {}, body: "{}" }, 200);
  eq("A3 session muette remplacée pour la file", [await premier, (await suivant).statut, connexions - avantMuet], ["TimeoutError", 200, 2]);
  muet.fermerSessions();
  mode = "muet";
  const avantSilence = connexions;
  const silence = await groupe(Array.from({ length: 60 }, (_, i) => ({ ...a, id: `muet-${i}` })), { http2: moduleH2 }, { delaiMs: 20 });
  eq("A3 soixante appareils : trois connexions au plus", [connexions - avantSilence, silence.r.passagers, silence.r.retires], [3, 60, 0]);
  // Les flux du test précédent (connexions muettes détruites) peuvent encore arriver au faux serveur : attendre qu'ils
  // soient comptés avant de relever le compteur, sinon le test compte une requête qui n'est pas la sienne.
  await new Promise((ok) => setTimeout(ok, 60));
  mode = "interdit";
  const avantInterdit = recuesH2.length;
  const interdit = await groupe(Array.from({ length: 20 }, (_, i) => ({ ...a, id: `403-${i}` })), { http2: moduleH2 });
  eq("A4 premier 403 partagé sans émission de la file", [recuesH2.length - avantInterdit, interdit.r.ignores, interdit.r.configurations, interdit.r.echecs], [1, 20, 20, 0]);
  mode = "sandbox-perdu";
  const avantSandbox = connexions;
  const sandbox = await groupe(Array.from({ length: 14 }, (_, i) => ({ ...a, id: `sandbox-${i}` })), { http2: moduleH2 }, { parallele: 1 });
  eq("A5 plafond sandbox isolé des dix iPhone sains", [sandbox.r.envoyes, sandbox.r.echecs, sandbox.r.ignores, sandbox.r.passagers, connexions - avantSandbox], [10, 4, 0, 0, 4]);
  eq("toutes sessions fermées", sessionsClient.every((s) => s.closed || s.destroyed), true);
} finally { for (const s of sessionsServeur) s.destroy(); for (const d of tuyaux) d.destroy(); serveur.close(); }

// API pharmacie : identité/plafond/preuve/débit/aperçu, aucune donnée technique dans les réponses.
const reponses = []; let numero = 0;
const event = (body, identite = "a", extras = {}) => ({ httpMethod: "POST", body: JSON.stringify(body), headers: { host: "elixir-commande.expepharma.com", authorization: `Bearer ${identite}`, "x-nf-client-connection-ip": `10.0.0.${++numero}`, ...extras } });
const stockApi = stockMemoire();
const depsApi = { stock: stockApi, natif, config: () => conf, maintenant, journal, http2: fauxApns, transport: fauxFcm,
  verifierJeton: async (j) => ({ email: `${j}@pharma.fr`, cip: j === "a" ? "2000001" : "2000002", isAdmin: false }) };
const handler = creerHandler(depsApi);
const appel = async (body, identite = "a", h = handler, extras = {}) => { const r = await h(event(body, identite, extras)); reponses.push(r.body); return { statut: r.statusCode, corps: JSON.parse(r.body) }; };
const abonner = { action: "abonner", natif: subA, appareil: { plateforme: "ordinateur", installe: false } };
eq("abonner nouveau", (await appel(abonner)).statut, 200);
eq("natif sans offres par défaut", stockApi.db.ab[0].categories, ["stock", "commandes", "infos"]);
eq("plateforme imposée", [stockApi.db.ab[0].plateforme, stockApi.db.ab[0].installe, stockApi.db.ab[0].p256dh], ["ios", true, "natif"]);
eq("même appareil", [(await appel(abonner)).statut, stockApi.db.ab.length], [200, 1]);
eq("statut APNs majuscules", (await appel({ action: "statut", endpoint: `apns:${jetonA}` })).corps.appareils[0].actuel, true);
eq("drapeaux", (await appel({ action: "statut" })).corps.natif, { apns: true, fcm: true });
eq("catégories natives", (await appel({ action: "categories", endpoint: `apns:${jetonA}`, categories: ["stock"] })).corps, { success: true, categories: ["stock"] });
await appel(abonner);
eq("même identité conserve catégories", stockApi.db.ab[0].categories, ["stock"]);
await appel({ ...abonner, categories: ["stock", "offres"] });
eq("choix explicite respecté", stockApi.db.ab[0].categories, ["stock", "offres"]);
eq("catégories autre identité", (await appel({ action: "categories", endpoint: a.endpoint, categories: [] }, "b")).statut, 404);
eq("autre identité refusée", (await appel(abonner, "b")).corps.error, "autre_identite");
eq("reprise explicite", [(await appel({ ...abonner, remplacer: true }, "b")).statut, stockApi.db.ab[0].pharmacy_cip], [200, "2000002"]);
eq("reprise sans offres", stockApi.db.ab[0].categories, ["stock", "commandes", "infos"]);
eq("test natif", (await appel({ action: "test", endpoint: `apns:${jetonA}` }, "b")).corps, { success: true });
const indisponible = creerHandler({ ...depsApi, natif: vide });
eq("abonner non configuré", await appel(abonner, "a", indisponible), { statut: 503, corps: { error: "natif_indisponible" } });
eq("test non configuré", await appel({ action: "test", endpoint: a.endpoint }, "b", indisponible), { statut: 503, corps: { error: "natif_indisponible" } });
const mauvaiseConf = creerHandler({ ...depsApi, http2: async () => reponse(403, { reason: "InvalidProviderToken" }) });
eq("test configuration refusée", await appel({ action: "test", endpoint: a.endpoint }, "b", mauvaiseConf), { statut: 503, corps: { error: "natif_indisponible" } });
eq("natif invalide", await appel({ action: "abonner", natif: { ...subA, jeton: "x" } }), { statut: 400, corps: { error: "abonnement" } });
const avantRenouveler = JSON.stringify(stockApi.db.ab);
for (const body of [{ ancien: { endpoint: a.endpoint, auth }, abonnement: { endpoint: w.endpoint, keys: { p256dh: w.p256dh, auth } } }, { ancien: { endpoint: w.endpoint, auth }, abonnement: { endpoint: f.endpoint } }, { ancien: { endpoint: a.endpoint, auth }, natif: subF }])
  eq("renouveler natif refusé", (await appel({ action: "renouveler", ...body })).corps, { success: false });
eq("renouveler sans écriture", JSON.stringify(stockApi.db.ab), avantRenouveler);
eq("oublier mauvaise preuve", (await appel({ action: "oublier", endpoint: a.endpoint, auth: "faux" })).corps, { success: true, role: null });
eq("oublier bonne preuve majuscule", (await appel({ action: "oublier", endpoint: `apns:${jetonA}`, auth })).corps, { success: true, role: "pharmacie" }); eq("retiré", stockApi.db.ab.length, 0);
await appel({ action: "abonner", natif: subF, categories: ["offres"] });
eq("nouvelle ligne choix explicite respecté", stockApi.db.ab[0].categories, ["offres"]);
eq("Android forcé", stockApi.db.ab[0].plateforme, "android");
eq("test FCM", (await appel({ action: "test", endpoint: f.endpoint })).statut, 200);
await appel({ action: "retirer", endpoint: f.endpoint }); eq("retirer FCM", stockApi.db.ab.length, 0);
for (let i = 0; i < 10; i++) await appel({ ...abonner, natif: { ...subA, jeton: i.toString(16).repeat(64) } });
eq("plafond partagé", (await appel({ ...abonner, natif: { ...subA, jeton: "f".repeat(64) } })).corps.error, "trop_d_appareils");
eq("réabonnement au plafond", (await appel({ ...abonner, natif: { ...subA, jeton: "0".repeat(64) } })).statut, 200);
const avantApercu = stockApi.db.appels.length;
eq("aperçu neutre", (await appel({ action: "statut" }, "a", handler, { host: "deploy-preview-42--commandes-elixir.netlify.app" })).corps.natif, { apns: false, fcm: false });
await appel(abonner, "a", handler, { host: "deploy-preview-42--commandes-elixir.netlify.app" }); eq("aperçu sans accès", stockApi.db.appels.length, avantApercu);
const debit = creerHandler(depsApi); let rd;
for (let i = 0; i < 11; i++) rd = await appel({ action: "oublier", endpoint: a.endpoint, auth: "faux" }, "a", debit, { "x-nf-client-connection-ip": "192.0.2.1" }); eq("débit natif", rd.statut, 429);
const ht = creerHandler(depsApi);
for (let i = 0; i < 4; i++) rd = await appel({ action: "test", endpoint: `apns:${"0".repeat(64)}` }, "a", ht); eq("quota test natif", rd.statut, 429);
eq("GET public inchangé", JSON.parse((await handler({ httpMethod: "GET", headers: {} })).body), { disponible: true, cle_publique: conf.cle_publique, ouverture: "toutes" });
const admin = handlerAdmin({ ...depsApi, verifierAdmin: async () => ({ admin: { email: "admin@elixir.fr" } }) });
eq("état admin", (await appel({ action: "etat" }, "a", admin)).corps.natif, { apns: { ok: true, defauts: [] }, fcm: { ok: true, defauts: [] } });
eq("état aperçu neutre", (await appel({ action: "etat" }, "a", admin, { host: "deploy-preview-42--commandes-elixir.netlify.app" })).corps.natif, vide);
for (const texte of [...reponses, JSON.stringify(journaux)]) {
  eq("aucun jeton/secret dans réponses/journaux", [jetonA, jetonA.toLowerCase(), jetonF, auth, ENV.APNS_KEY_P8, ENV.FCM_PRIVATE_KEY].some((s) => texte.includes(s)), false);
  eq("aucune propriété sensible", /"(?:endpoint|auth|p256dh)"\s*:/.test(texte), false);
}
// Empaquetage Netlify Node 18 et import du résultat.
const dossier = mkdtempSync(join(tmpdir(), "test-push-natif-"));
try {
  const sortie = join(dossier, "push-abonnement.mjs");
  await build({ entryPoints: [new URL("../netlify/functions/push-abonnement.js", import.meta.url).pathname], outfile: sortie, bundle: true, platform: "node", target: "node18", format: "esm", logLevel: "silent",
    banner: { js: 'import { createRequire as ___creerRequire } from "node:module"; const require = ___creerRequire(import.meta.url);' } });
  const module = await import(pathToFileURL(sortie).href); eq("handler empaqueté", typeof module.handler, "function");
  eq("paquet exécuté", JSON.parse((await module.creerHandler(depsApi)(event({ action: "statut" }))).body).natif, { apns: true, fcm: true });
} finally { rmSync(dossier, { recursive: true, force: true }); globalThis.fetch = vraiFetch; }
console.log(`${n} contrôles natifs OK (APNs, OAuth/FCM, HTTP/2 local, API, empaquetage Node 18)`);
// Comme test-push-serveur : rate-limit.js importe un intervalle de ménage permanent.
process.exit(0);
