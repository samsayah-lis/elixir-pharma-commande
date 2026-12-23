// Valeurs chiffrées AES-256-GCM produites par scripts/chiffre-cle.mjs, illisibles sans
// la variable CLES_SECRET de l'hébergeur. Ne jamais mettre une clé en clair ici.
import crypto from "node:crypto";

export const CLES = {"FCM_PRIVATE_KEY":"v1.ymujz2uOslg0RlTn.2D9zuJILNTioov5Rm09uuA.RbAZoVx501Ekze1BmRU5f03O-xkIqLkELXyph9pxGwuGQW0A8nxsNvesgNPlr3bE6A9HEbs4GaTn2xdDWSoeE2WcL4bfqjSNXeDBqBGZm83h3PLRbbJhAOCaFf-9VecB7kWKl9uOsb7UomPmGMftPKgk-iIFATebIn-r4xnhOuUoRmS_BfddzqAI-yQC2_KHhEdvhXic0VcBJaXMM2FyMUbk1XAyEsqH2tto0zx_K9cvLiFhPDRFlUWOFo1Ch6BVx9AZA-s6KtVN1-zFrwXJh2uWxL1vZojjglDCrCogzS2yBAXNINl1ewvivg0m53Cw1fbsmZat-IcHaRdystAsJr5rPlQhFZnjpgzxZjwtlxYAUZQl_rDn-1U6DAVPKHvYQVWNfUpHLCTTrtraa-MzZrGQuORJ0R8QTFz6kZhDuv9tQdewXB4GuWV0Uf1U5-UokozpnRRunjx-mIomxandEj9qwIjqYTr9sNVbFTFM4f5fp5RDaPg9lJkTupoqjC2rCb1M1IknJvrilZfA_5xFYBVKnSrLN1y04fzwN7XbnJr-bNCNgnA4DpKwp3AaFTiXhZiqfdK0mJp-rWKxkIyihiYzQKtTU7dJGZSWAkuJm5_WSaiCJ2QhuwHHF8gHRdhZWthkc3YZTahm_bLx8ad1b5UZcPEK3S5lM6UVT5fqvUU5p1AdysKmxdeL-AMPWLWqdFXUkS3Nv8dGzjBextUEKtuZu5o0qPl4Up57w4UuHRi6YQj07Kaoov3ZJFCTUIwx1x57GxvdV3bRGOrz1oKgwEdCZgAmL-aiFDw-e4N9bm4LrGkigqyiBvMPbXqtLsGcxY6OxaoYIpi-RsOpEfgnjsjLsthi5PDBp0emI8czpCmp_ZFwE4XIIUdnks0PEpdBS5RDHvJC8AnQ50Wsu1u2qMroaOAwxLlN9rx5Rh65C2DX4FuiWA42hfVEZKThUAfUSghmnfUBqApyFe_vbN2PvMJYL73xoOUYidyE8RoOOEuRftjSwC9tR4ycL2nOX3frt7fBviic5VgpzI7V6AVtZQpsA8okny7uyXl27ewW1A2QhsDtTPCETjxV_YeJ8_9X0PhaImQQmg8uI5w6pRnbSyB295zELaRXMzImNV9AMNQJoNMjnLnEoaudd5p3e6HSZtr4qn1a1YaoGVqxb2DnTqeUkkVm9Ivk8mv-0J517FBW-bnW1zE8SH3eg5EczKzsv5F17v4qlD_uZm1IsMQ6o3SaJAcSQZEgZHzHpUZtAO21vqCgR9lTmRjWD64DFS-FMYVi3UdcrtZiaAa-tb-xomZbF9ODiDY3aFNRGyEVuNea-9Jr06YoR8fjfLMzmmlHFnaJDKsscIvZ_-fNpQfoaIzl-HOPRlcX08-1FaghBz1RcJBapOE5yQ9L_RN4UulmUKOrfKIHdVIVd1wdRIJ1etH8_FBlMWyMNhWB-gL9usMFEfQYmvA0_u6pfHb8ok4nDTrqa6wDUKt2PJcc3CC7UIPNMExuea4PyTf6qL8Rjb8xser_A8UO-9t9e6OgUcGQ9l8akqpl4pGB-2rNUyNDD2okTtFrEZi_fLOTjH8XweZZNu7ILS7cJDzKtb4OWlZD1qcRxHy9CGxE59tLpANNi_5P2AgxTX0RRIGlLbvycVl9KGlD6L4rTNO_z9pNNqHLUmA-yZ1TFzNol8Moqei0L9szsiZE1sO72ePpBSgpzs3eyZtvdQiHHYfXL9blwhWFslDKajo8ZnJKAJovAdUMOGZfsGBYk9-3GjXVCdVEm4IhD27CNjwkJdJnUeUuT86jSqoik65VNKinNP4Kz6B3uGpOEfLfYMzXRNvusZajj6ak8drgoEnKlxSgu4sntZp9co1iclI6MNAZjwW3RaY-KWOKqe3S6dW84sSSDcNAUMoMMjjbo-q4kvvRI8n4mSJRzmTEhZQsjZnCEi1lWCewyjTys9mSjhpHhbJSZyULRkDKtgDEXprevkykWskiVxrBKRRdIUbgSjkhuNPlPw5vrgUPVoM60gSkbCv2F18Pc92JRwIu38TCrOTvnrHkBWzZYiy5xzC0_m_5uGO_KTawSihF4Dy-2_RozrRH-MRNnA9LpNasUClKcDQrxhaxlXLna1d_UKvEq3uKFi9MOdl5WHO7KUQVWwmqeav_V7jmo55yIDtsW58931mAOsou0orNgBJCuH-BXb2yqDRtTJzxlYgWhbGsqGkN4Qmfi1ZB6j_qZbxbQydK3EE8X3eifPmWUcNC2hCy9XJiwfdXGDXVFoAjox5bQDgn","APNS_KEY_P8":"v1.TDlF40fzlqqFu2Zp.uTnGGpsYENkb2tcJzqB1JQ.xRj1yNH2awMiKLXo90baGX2B7dEs7DDTU626ptxGYL1SjkzEqB_PDGcLsgyfJXsp6_d4AVmAr9SPaLIfEahZUp2VtAAJwuCtfUblGU6GltO373-GeT6Ra4AopTCxUETLxE77y-4gfxRGeHZA_yufkAv98lctfGs1y1wWNRkKo3CnsD5HLlsEfPCGyg4p3P052D3RhqV1S0lzCXxfc3f6tLYE8xD5FW8Cn2wz3j-CI0byZNCCO3ET0DGzhyZvHW30jQQW2txsNO8LlVTUkbp2mE-pDRtYqa3YsVL19-7u7Crbp385PXhU_MsBAET9vysMGQ"};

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
