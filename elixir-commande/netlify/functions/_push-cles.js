// Valeurs chiffrées AES-256-GCM produites par scripts/chiffre-cle.mjs, illisibles sans
// la variable CLES_SECRET de l'hébergeur. Ne jamais mettre une clé en clair ici.
import crypto from "node:crypto";

export const CLES = {};

const cle = (secretHex) => {
  if (typeof secretHex !== "string" || !/^[0-9a-fA-F]{64}$/.test(secretHex)) throw new Error("secret illisible");
  return Buffer.from(secretHex, "hex");
};
export function chiffrer(nom, clair, secretHex) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", cle(secretHex), iv);
  cipher.setAAD(Buffer.from(nom, "utf8"));
  const contenu = Buffer.concat([cipher.update(clair, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), contenu.toString("base64url")].join(".");
}
export function dechiffrer(nom, valeur, secretHex) {
  try {
    const key = cle(secretHex), parties = valeur.split(".");
    if (parties.length !== 4 || parties[0] !== "v1") throw new Error();
    const [iv, tag, contenu] = parties.slice(1).map((p) => {
      const b = Buffer.from(p, "base64url");
      if (b.toString("base64url") !== p) throw new Error();
      return b;
    });
    if (iv.length !== 12 || tag.length !== 16) throw new Error();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(nom, "utf8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(contenu), decipher.final()]).toString("utf8");
  } catch { throw new Error("valeur chiffrée illisible"); }
}
