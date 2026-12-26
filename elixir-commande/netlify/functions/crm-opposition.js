import { lireJeton, secretsOpposition } from "./_crm-jeton.js";
import { estApercuCrm } from "./_crm-regles.js";
import { creerStockCrm } from "./_crm-stock.js";

const incomplet = "Lien incomplet : écrivez-nous ou appelez-nous.";
const indisponible = "Réessayez plus tard, ou écrivez-nous.";
const effet = "Une opposition prend effet tout de suite pour l'e-mail, WhatsApp et le téléphone. Pour une notification déjà programmée le jour même, elle prend effet au plus tard le lendemain.";
function page(statusCode, texte, entetes = {}, bouton = false) {
  return { statusCode, headers: {
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
    ...entetes,
  }, body: `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Offres par e-mail</title><style>body{font:1.15rem/1.5 system-ui;margin:10vh auto;max-width:34rem;padding:1rem}button{font:inherit;padding:.6em}</style>
<main><h1>Offres par e-mail</h1><p>${texte}</p>${statusCode === 200 ? "<p>" + effet + "</p>" : ""}${bouton ? '<form method="post"><button>Ne plus recevoir les offres</button></form>' : ""}</main></html>` };
}

export function creerHandlerOpposition(deps = {}) {
  return async event => {
    const methode = event.httpMethod;
    if (!["GET", "POST"].includes(methode)) return page(405, "Méthode refusée.", { Allow: "GET, POST" });
    if (Buffer.byteLength(event.body || "", event.isBase64Encoded ? "base64" : "utf8") > 2048)
      return page(413, "Demande trop longue.");
    if (estApercuCrm(event)) return page(400, incomplet);
    const secrets = secretsOpposition(deps.env);
    if (!secrets.length) return page(503, indisponible);
    const cible = lireJeton(event.queryStringParameters?.j, secrets);
    if (!cible) {
      console.log(JSON.stringify({ evt: "crm_opposition", code: "jeton_refuse" }));
      return page(400, incomplet);
    }
    const limiter = deps.rateLimit ?? (await import("./rate-limit.js")).rateLimit;
    const refus = await limiter(event, 120, 60);
    if (refus) return page(429, indisponible, { "Retry-After": refus.headers?.["Retry-After"] || "60" });
    if (methode === "GET") return page(200, "Confirmez votre choix pour ne plus recevoir nos offres par e-mail.", {}, true);
    try {
      const stock = creerStockCrm({ ...deps, invalidationCache: false });
      await stock.enregistrerOpposition({ ...cible, canal: "email", source: "lien" }, { id: "", email: "" }, "oppositions.lien");
      return page(200, "C'est enregistré : vous ne recevrez plus nos offres par e-mail.");
    } catch {
      return page(503, indisponible);
    }
  };
}
export const handler = creerHandlerOpposition();
