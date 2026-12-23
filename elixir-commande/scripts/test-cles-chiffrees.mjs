// Hors ligne : clés fictives générées, commande testée dans un dossier temporaire.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { CLES, chiffrer, dechiffrer } from "../netlify/functions/_push-cles.js";
import { configNatif } from "../netlify/functions/_push-natif.js";
import { majSource, preparer } from "./chiffre-cle.mjs";

let n = 0;
const eq = (nom, obtenu, attendu) => { assert.deepEqual(obtenu, attendu, nom); n++; };
const secret = crypto.randomBytes(32).toString("hex"), autre = crypto.randomBytes(32).toString("hex");
const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const ec = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pem = rsa.privateKey.export({ type: "pkcs8", format: "pem" });
const nom = "FCM_PRIVATE_KEY", valeur = chiffrer(nom, pem, secret);
const cles = { [nom]: valeur }, env = { CLES_SECRET: secret, FCM_PROJECT_ID: "elixir-essai", FCM_CLIENT_EMAIL: "push@elixir-essai.iam.gserviceaccount.com" };
eq("aller-retour", dechiffrer(nom, valeur, secret) === pem, true);
eq("IV aléatoire", chiffrer(nom, pem, secret) !== valeur, true);
eq("secret hexadécimal majuscule", dechiffrer(nom, valeur, secret.toUpperCase()) === pem, true);
const parties = valeur.split(".");
for (const [label, nomEssai, valeurEssai, secretEssai] of [
  ["mauvais secret", nom, valeur, autre], ["autre nom", "APNS_KEY_P8", valeur, secret],
  ["tronquée", nom, valeur.slice(0, -8), secret], ["version", nom, valeur.replace("v1.", "v2."), secret],
  ["partie en trop", nom, `${valeur}.x`, secret], ["partie absente", nom, parties.slice(0, 3).join("."), secret],
  ["IV court", nom, ["v1", "YQ", ...parties.slice(2)].join("."), secret],
  ["tag court", nom, ["v1", parties[1], "YQ", parties[3]].join("."), secret],
  ["base64 incorrect", nom, `${valeur}!`, secret],
  ...[undefined, "", "g".repeat(64), secret.slice(1), `${secret}00`, ` ${secret}`].map((s) => ["secret mal formé", nom, valeur, s]),
]) {
  let message;
  try { dechiffrer(nomEssai, valeurEssai, secretEssai); } catch (e) { message = e.message; }
  eq(label, message, "valeur chiffrée illisible");
  eq("erreur sans données sensibles", [secret, autre, valeur, pem].some((s) => message.includes(s)), false);
}
const fcm = configNatif(env, cles).fcm;
eq("FCM chiffrée sans variable PEM", fcm.ok, true);
const texte = Buffer.from("notification de test");
eq("signature utilisable", crypto.verify("sha256", texte, rsa.publicKey, crypto.sign("sha256", texte, fcm.key)), true);
eq("clair prioritaire même si secret et chiffré invalides", configNatif({ ...env, CLES_SECRET: "invalide", FCM_PRIVATE_KEY: pem.replace(/\n/g, "\\n") }, { [nom]: "invalide" }).fcm.ok, true);
eq("clair invalide ne se replie pas", configNatif({ ...env, FCM_PRIVATE_KEY: "invalide" }, cles).fcm.defauts, ["FCM_PRIVATE_KEY illisible (clé privée RSA attendue)"]);
for (const [s, attendu] of [[undefined, "CLES_SECRET absente"], ["invalide", "CLES_SECRET illisible"], [autre, "FCM_PRIVATE_KEY chiffrée illisible"]]) {
  const c = configNatif({ ...env, CLES_SECRET: s }, cles).fcm;
  eq("défaut précis sans absence supplémentaire", [c.ok, c.defauts], [false, [attendu]]);
  eq("défauts sans secrets", [secret, autre, valeur, pem].some((v) => JSON.stringify(c).includes(v)), false);
}
eq("canal examiné avec uniquement le chiffré", configNatif({}, cles).fcm.defauts, ["CLES_SECRET absente", "FCM_PROJECT_ID absente", "FCM_CLIENT_EMAIL absente"]);
eq("CLES livré : uniquement des valeurs chiffrées", Object.values(CLES).every((v) => /^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$/.test(v)), true);
eq("absence inchangée", configNatif({}, {}), { apns: { ok: false, defauts: [] }, fcm: { ok: false, defauts: [] } });
eq("secret seul sans canal", configNatif({ CLES_SECRET: secret }, {}), configNatif({}, {}));
const apnsPem = ec.privateKey.export({ type: "pkcs8", format: "pem" });
const apnsChiffree = chiffrer("APNS_KEY_P8", apnsPem, secret);
eq("APNs chiffrée", configNatif({ CLES_SECRET: secret, APNS_KEY_ID: "ABC1234567", APNS_TEAM_ID: "DEF1234567" }, { APNS_KEY_P8: apnsChiffree }).apns.ok, true);
const json = { type: "service_account", private_key: pem, project_id: env.FCM_PROJECT_ID, client_email: env.FCM_CLIENT_EMAIL };
const prepare = preparer(json, secret);
eq("préparation utilisable", configNatif(env, { [nom]: prepare.valeurChiffree }).fcm.ok, true);
for (const invalide of [null, {}, { ...json, type: "autre" }, { ...json, private_key: apnsPem }, { ...json, private_key: "illisible" }, { ...json, project_id: "" }, { ...json, client_email: "" }]) {
  let message;
  try { preparer(invalide, secret); } catch (e) { message = e.message; }
  eq("compte invalide sans secret", message, "Compte de service illisible : JSON service_account et clé privée RSA attendus.");
}
// Source d'essai : le module livré, vidé de ses clés (les essais ne dépendent pas des clés réelles).
const source = readFileSync(new URL("../netlify/functions/_push-cles.js", import.meta.url), "utf8").replace(/^export const CLES = .+;$/m, "export const CLES = {};");
const avecApns = majSource(source, "APNS_KEY_P8", apnsChiffree), modifie = majSource(avecApns, nom, valeur);
eq("seule la déclaration change", modifie.replace(/^export const CLES = .+;$/m, ""), source.replace(/^export const CLES = .+;$/m, ""));
const dossier = mkdtempSync(join(tmpdir(), "test-cles-chiffrees-"));
try {
  const modulePath = join(dossier, "module.mjs");
  writeFileSync(modulePath, modifie);
  const module = await import(pathToFileURL(modulePath).href);
  eq("module importable et autres entrées conservées", module.CLES.APNS_KEY_P8 === apnsChiffree && module.CLES[nom] === valeur, true);
  eq("module modifié déchiffre", module.dechiffrer(nom, module.CLES[nom], secret) === pem, true);
  mkdirSync(join(dossier, "scripts")); mkdirSync(join(dossier, "netlify/functions"), { recursive: true });
  writeFileSync(join(dossier, "package.json"), '{"type":"module"}');
  writeFileSync(join(dossier, "scripts/chiffre-cle.mjs"), readFileSync(new URL("./chiffre-cle.mjs", import.meta.url)));
  const cible = join(dossier, "netlify/functions/_push-cles.js"), entree = join(dossier, "compte.json");
  writeFileSync(cible, source); writeFileSync(entree, JSON.stringify(json));
  const lancer = (s) => spawnSync(process.execPath, [join(dossier, "scripts/chiffre-cle.mjs"), entree], { encoding: "utf8", env: { ...process.env, CLES_SECRET: s } });
  const premier = lancer("");
  eq("CLI premier lancement", premier.status, 0);
  const secrets = premier.stdout.match(/^[0-9a-f]{64}$/gm) || [];
  eq("secret affiché une fois", secrets.length, 1);
  eq("CLI sans clé ni chiffré", /PRIVATE KEY|v1\./.test(premier.stdout + premier.stderr), false);
  eq("CLI consignes", ["FCM_PROJECT_ID=", "FCM_CLIENT_EMAIL=", "Supprimer FCM_PRIVATE_KEY", "Commiter"].every((v) => premier.stdout.includes(v)), true);
  const avant = readFileSync(cible, "utf8"), refus = lancer("");
  eq("refus nouveau secret si entrées existantes", [refus.status, refus.stderr.includes("fournir CLES_SECRET"), readFileSync(cible, "utf8") === avant], [1, true, true]);
  const reutilise = lancer(secrets[0]);
  eq("secret réutilisé sans affichage", [reutilise.status, reutilise.stdout.includes(secrets[0])], [0, false]);
  const invalide = lancer("secret-invalide");
  eq("CLI secret invalide", [invalide.status, invalide.stderr.includes("CLES_SECRET illisible"), invalide.stderr.includes("secret-invalide")], [1, true, false]);
  writeFileSync(entree, "{JSON invalide");
  const mauvaisJson = lancer(secret);
  eq("CLI JSON invalide sans contenu", [mauvaisJson.status, mauvaisJson.stderr.includes("{JSON invalide")], [1, false]);
} finally { rmSync(dossier, { recursive: true, force: true }); }
console.log(`${n} contrôles des clés chiffrées OK`);
