// Usage manuel : CLES_SECRET=<secret de l'hébergeur> node scripts/chiffre-cle-apns.mjs /chemin/AuthKey_XXXXXXXXXX.p8
// Chiffre la clé de notifications d'Apple (.p8) dans netlify/functions/_push-cles.js, sans jamais l'afficher.
import crypto from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { chiffrer, dechiffrer } from "../netlify/functions/_push-cles.js";
import { majSource } from "./chiffre-cle.mjs";

const NOM = "APNS_KEY_P8";
try {
  if (process.argv.length !== 3) throw new Error("Usage : CLES_SECRET=… node scripts/chiffre-cle-apns.mjs <fichier AuthKey_….p8>");
  const secret = process.env.CLES_SECRET;
  if (typeof secret !== "string" || !/^[0-9a-fA-F]{64}$/.test(secret)) throw new Error("CLES_SECRET absente ou illisible : 64 caractères hexadécimaux attendus (la valeur posée chez l'hébergeur).");
  const fichier = new URL("../netlify/functions/_push-cles.js", import.meta.url);
  const source = readFileSync(fichier, "utf8");
  // Le secret doit être celui qui a chiffré les clés déjà en place, sinon elles deviendraient illisibles en production.
  const deja = JSON.parse(source.match(/^export const CLES = (.+);\r?$/m)[1]);
  for (const [n, v] of Object.entries(deja)) if (n !== NOM) {
    try { dechiffrer(n, v, secret); } catch { throw new Error(`Ce CLES_SECRET n'ouvre pas la clé ${n} déjà en place : ce n'est pas celui de l'hébergeur. Rien n'a été modifié.`); }
  }
  let cle;
  try { cle = crypto.createPrivateKey(readFileSync(process.argv[2], "utf8")); } catch { throw new Error("Fichier .p8 illisible."); }
  if (cle.asymmetricKeyType !== "ec" || cle.asymmetricKeyDetails?.namedCurve !== "prime256v1") throw new Error("Ce fichier n'est pas une clé de notifications d'Apple (clé P-256 attendue).");
  const pem = cle.export({ type: "pkcs8", format: "pem" });
  const valeur = chiffrer(NOM, pem, secret);
  if (dechiffrer(NOM, valeur, secret) !== pem) throw new Error("Vérification du chiffrement échouée. Rien n'a été modifié.");
  writeFileSync(fichier, majSource(source, NOM, valeur), "utf8");
  console.log("Clé Apple chiffrée et rangée dans netlify/functions/_push-cles.js. Elle n'a pas été affichée.");
} catch (e) { console.error(e.message || "Échec."); process.exitCode = 1; }
