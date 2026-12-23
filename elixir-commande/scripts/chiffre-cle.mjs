// Usage manuel : node scripts/chiffre-cle.mjs /chemin/compte-service.json
import crypto from "node:crypto";
import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { chiffrer, dechiffrer } from "../netlify/functions/_push-cles.js";

class ErreurUsage extends Error {}
const declaration = /^export const CLES = (.+);\r?$/gm;
function lireCles(source) {
  try {
    const lignes = [...source.matchAll(declaration)];
    if (lignes.length !== 1) throw new Error();
    const cles = JSON.parse(lignes[0][1]);
    if (!cles || Array.isArray(cles) || typeof cles !== "object" || Object.values(cles).some((v) => typeof v !== "string")) throw new Error();
    return cles;
  } catch { throw new ErreurUsage("Déclaration CLES illisible : objet JSON sur une seule ligne attendu."); }
}
export function majSource(source, nom, valeurChiffree) {
  const cles = { ...lireCles(source), [nom]: valeurChiffree };
  return source.replace(declaration, (ligne) => `export const CLES = ${JSON.stringify(cles)};${ligne.endsWith("\r") ? "\r" : ""}`);
}
export function preparer(json, secretHex) {
  if (typeof secretHex !== "string" || !/^[0-9a-fA-F]{64}$/.test(secretHex)) throw new ErreurUsage("CLES_SECRET illisible : 64 caractères hexadécimaux attendus.");
  try {
    if (json?.type !== "service_account" || typeof json.private_key !== "string"
      || typeof json.project_id !== "string" || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(json.project_id)
      || typeof json.client_email !== "string" || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.iam\.gserviceaccount\.com$/.test(json.client_email)) throw new Error();
    const key = crypto.createPrivateKey(json.private_key);
    if (key.asymmetricKeyType !== "rsa") throw new Error();
    // Normaliser en PKCS#8, comme attendu par configNatif.
    const pem = key.export({ type: "pkcs8", format: "pem" });
    return { valeurChiffree: chiffrer("FCM_PRIVATE_KEY", pem, secretHex), projet: json.project_id, email: json.client_email };
  } catch { throw new ErreurUsage("Compte de service illisible : JSON service_account et clé privée RSA attendus."); }
}
function main() {
  if (process.argv.length !== 3) throw new ErreurUsage("Usage : node scripts/chiffre-cle.mjs <fichier JSON du compte de service>");
  const fichier = new URL("../netlify/functions/_push-cles.js", import.meta.url);
  const source = readFileSync(fichier, "utf8"), cles = lireCles(source);
  const nouveau = !process.env.CLES_SECRET;
  if (nouveau && Object.keys(cles).length) throw new ErreurUsage("Des clés existent déjà : fournir CLES_SECRET pour conserver leur accès.");
  const secret = nouveau ? crypto.randomBytes(32).toString("hex") : process.env.CLES_SECRET;
  const resultat = preparer(JSON.parse(readFileSync(process.argv[2], "utf8")), secret);
  const miseAJour = majSource(source, "FCM_PRIVATE_KEY", resultat.valeurChiffree);
  const attendu = dechiffrer("FCM_PRIVATE_KEY", resultat.valeurChiffree, secret);
  writeFileSync(fichier, miseAJour, "utf8");
  const relu = lireCles(readFileSync(fichier, "utf8"));
  if (dechiffrer("FCM_PRIVATE_KEY", relu.FCM_PRIVATE_KEY, secret) !== attendu) throw new Error();
  if (nouveau) console.log(`Recopier ce secret dans la variable CLES_SECRET de l'hébergeur et le conserver au coffre :\n${secret}`);
  console.log(`FCM_PROJECT_ID=${resultat.projet}\nFCM_CLIENT_EMAIL=${resultat.email}\nSupprimer FCM_PRIVATE_KEY de l'hébergeur si elle y est.\nCommiter netlify/functions/_push-cles.js.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { main(); }
  catch (e) {
    console.error(e instanceof ErreurUsage ? e.message : "Impossible de lire, chiffrer ou vérifier le fichier du compte de service.");
    process.exitCode = 1;
  }
}
