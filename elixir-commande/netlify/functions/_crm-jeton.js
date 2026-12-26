import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { normaliserTelephone } from "./_crm-regles.js";

export function normaliserAdresse(canal, valeur) {
  if (typeof valeur !== "string") return null;
  if (canal === "email") {
    const adresse = valeur.toLowerCase().replace(/\s/g, "");
    return /^[^@]+@[^@.]+(?:\.[^@.]+)*\.[a-z]{2,}$/.test(adresse) ? adresse : null;
  }
  if (!["whatsapp", "telephone"].includes(canal)) return null;
  const numero = normaliserTelephone(valeur);
  return /^\+33[1-9]\d{8}$/.test(numero) ? numero : null;
}

export function empreinte(canal, valeur) {
  const adresse = normaliserAdresse(canal, valeur);
  return adresse && createHash("sha256").update(`${canal}|${adresse}`).digest("hex");
}

const utilisable = secret => typeof secret === "string" && secret.length >= 32;
export function secretsOpposition(env = process.env) {
  const { CRM_OPPOSITION_SECRET: actuel, CRM_OPPOSITION_SECRET_ANCIEN: ancien } = env;
  return utilisable(actuel) ? [actuel, ancien].filter(utilisable) : [];
}
const signature = (corps, secret) => createHmac("sha256", secret).update(corps).digest().subarray(0, 16);

export function fabriquerJeton({ compte_id, empreinte }, secret) {
  if (!utilisable(secret) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(compte_id) || !/^[a-f0-9]{64}$/i.test(empreinte))
    throw new Error("Paramètres du jeton invalides.");
  const corps = Buffer.from("01" + compte_id.replaceAll("-", "") + empreinte, "hex");
  return Buffer.concat([corps, signature(corps, secret)]).toString("base64url");
}

export function lireJeton(jeton, secrets) {
  if (typeof jeton !== "string" || !/^[\w-]{87}$/.test(jeton)) return null;
  const octets = Buffer.from(jeton, "base64url");
  if (octets[0] !== 1 || octets.toString("base64url") !== jeton) return null;
  let valide = false;
  for (const secret of secrets.filter(utilisable))
    if (timingSafeEqual(octets.subarray(49), signature(octets.subarray(0, 49), secret))) valide = true;
  if (!valide) return null;
  const bornes = [1, 5, 7, 9, 11, 17];
  const compte_id = bornes.slice(1).map((fin, i) => octets.toString("hex", bornes[i], fin)).join("-");
  return { compte_id, empreinte: octets.toString("hex", 17, 49) };
}
