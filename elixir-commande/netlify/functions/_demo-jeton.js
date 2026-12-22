// Jeton signé par le site, refusé par toutes les fonctions réelles, lu seulement par demo.js.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const PREFIXE = "elxdemo.";
export const estJetonDemo = (j) => typeof j === "string" && j.startsWith(PREFIXE);
export const SUFFIXE = "@relecture.elixirpharma.fr";
export const MAGASINS = ["apple", "google"];
const adresse = (email) => typeof email === "string" ? email.trim().toLowerCase() : "";
export function magasinDe(email) {
  const a = adresse(email);
  return MAGASINS.find(c => a === c + SUFFIXE) || null;
}
export const estAdresseDemo = (email) => adresse(email).endsWith(SUFFIXE);
const sixChiffres = (s) => typeof s === "string" && /^\d{6}$/.test(s);
export function configDemo(env = process.env) {
  // absent, vide ou "0" : fermé volontairement ; "1" : ouvert ; toute autre valeur (« true », « 1 » suivi d'une espace…) : erreur de saisie, journalisée
  const interrupteur = env?.DEMO_OUVERT;
  if (interrupteur === undefined || interrupteur === null || interrupteur === "" || interrupteur === "0") return { ouvert: false, raison: "ferme" };
  if (interrupteur !== "1") return { ouvert: false, raison: "configuration" };
  const secret = env.DEMO_JETON_SECRET, apple = env.DEMO_CODE_APPLE, google = env.DEMO_CODE_GOOGLE;
  // secret tiré au hasard (docs/compte-demonstration.md) : 32 caractères au moins, et pas une valeur pauvre tapée à la main
  if (typeof secret !== "string" || secret.length < 32 || new Set(secret).size < 12 || !sixChiffres(apple) || !sixChiffres(google))
    return { ouvert: false, raison: "configuration" };
  return { ouvert: true, secret, codes: { apple, google } };
}
const hmac = (config, texte) => createHmac("sha256", config.secret).update(texte).digest("base64url");
const sha = (s) => createHash("sha256").update(s).digest();
export function empreinteCode(config, magasin) {
  return hmac(config, `code:${magasin}:${config.codes[magasin]}`).slice(0, 16);
}
export function codeJuste(config, magasin, saisi) {
  return !!(config?.ouvert && MAGASINS.includes(magasin) && sixChiffres(saisi) &&
    sixChiffres(config.codes?.[magasin]) && timingSafeEqual(sha(saisi), sha(config.codes[magasin])));
}
export const DUREE_S = 30 * 86400;
export const AGE_MAX_S = 90 * 86400;
// Deux instances du site n'ont pas la même horloge à la seconde : un jeton signé « dans le futur proche » reste valable.
const DERIVE_S = 120;
const horloge = () => new Date();
export function signer(config, { c, premier }, maintenant = horloge) {
  const iat = Math.floor(maintenant().getTime() / 1000);
  premier ??= iat;
  if (!config?.ouvert || !MAGASINS.includes(c) || !Number.isSafeInteger(iat) ||
    !Number.isSafeInteger(premier) || premier < 0 || premier > iat || iat >= premier + AGE_MAX_S)
    throw new Error("Signature de démonstration impossible");
  const charge = Buffer.from(JSON.stringify({ v: 1, c, e: empreinteCode(config, c), iat, premier,
    exp: Math.min(iat + DUREE_S, premier + AGE_MAX_S) })).toString("base64url");
  return `${PREFIXE}${charge}.${hmac(config, PREFIXE + charge)}`;
}
export function verifier(config, jeton, maintenant = horloge) {
  const non = (raison) => ({ ok: false, raison });
  try {
    if (!config?.ouvert) return non("ferme");
    if (!estJetonDemo(jeton) || jeton.length > 2048) return non("format");
    const morceaux = jeton.slice(PREFIXE.length).split(".");
    if (morceaux.length !== 2) return non("format");
    const [charge, signature] = morceaux;
    if (!/^[A-Za-z0-9_-]+$/.test(charge) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return non("format");
    const brut = Buffer.from(charge, "base64url"), sig = Buffer.from(signature, "base64url");
    if (brut.toString("base64url") !== charge || sig.toString("base64url") !== signature) return non("format");
    if (!timingSafeEqual(sig, Buffer.from(hmac(config, PREFIXE + charge), "base64url"))) return non("signature");
    const p = JSON.parse(brut.toString("utf8"));
    if (!p || typeof p !== "object" || Array.isArray(p)) return non("format");
    if (p.v !== 1) return non("version");
    const { c, e, iat, premier, exp } = p;
    const t = Math.floor(maintenant().getTime() / 1000);
    if (!MAGASINS.includes(c) || typeof e !== "string" || !/^[A-Za-z0-9_-]{16}$/.test(e) ||
      ![iat, premier, exp, t].every(Number.isSafeInteger) || premier < 0 || premier > iat || iat > t + DERIVE_S ||
      exp !== Math.min(iat + DUREE_S, premier + AGE_MAX_S)) return non("format");
    if (t >= exp || t >= premier + AGE_MAX_S) return non("expire");
    if (!timingSafeEqual(sha(e), sha(empreinteCode(config, c)))) return non("code");
    return { ok: true, c, iat, premier, exp };
  } catch { return non("format"); }
}
export function renouveler(config, jeton, maintenant = horloge) {
  // Une seule lecture de l'horloge, y compris à la frontière de l'expiration.
  const date = maintenant(), fixe = () => date;
  const r = verifier(config, jeton, fixe);
  // jeton signé par une instance dont l'horloge avance un peu (verifier le tolère) : « premier » est borné à l'heure lue,
  // sinon signer refuserait un premier dans le futur ; l'âge maximal ne peut que raccourcir
  return r.ok ? signer(config, { c: r.c, premier: Math.min(r.premier, Math.floor(date.getTime() / 1000)) }, fixe) : null;
}
