// ── Mode de livraison de la pharmacie connectée (bandeau « Prochaine livraison » de l'accueil) ──
//   GET → { mode: "chronopost" | "tournee" | "nuit" | null }
// La tournée est portée par la fiche Odoo de la pharmacie (res.partner.x_studio_tourne) : « CHRONOPOST », un numéro de
// tournée, « NUIT »… Seul le MODE sort d'ici (jamais le numéro de tournée) ; heures limites et jours de livraison sont
// calculés par le site (src/livraison.js, règles de Zineb du 13/12/2026). « DEROGATION » suit la règle Chronopost. Valeur absente, 0 (pharmacie nouvelle, sans commande) ou non prévue :
// null, le bandeau ne s'affiche pas — aucune promesse sans règle.
// Identité : celle de l'Assistant (identifier : jeton relu, fiche vérifiée ; admin « pour une pharmacie » : pour_odoo_id).
// Lecture seule, une seule lecture Odoo.
import { getCors } from "./cors.js";
import { rateLimit } from "./rate-limit.js";
import { identifier, depsParDefaut, DELAI_ODOO_MS } from "./_chat-perimetre.js";

const APERCU = /^[a-z0-9-]+--commandes-elixir\.netlify\.app$/;
const SOCIETE = 2;

export function modeDe(tournee) {
  const s = String(tournee ?? "").trim().toUpperCase();
  if (s === "CHRONOPOST" || s === "DEROGATION") return "chronopost";   // dérogation : règle Chronopost (Zineb, 14/12/2026)
  if (s === "NUIT") return "nuit";            // tournée de nuit : livrée avant 11 h (Zineb, 13/12/2026)
  if (/^[1-9]\d?$/.test(s)) return "tournee";   // tournées de jour : livrées avant 18 h
  return null;
}

// deps = { odoo, sb, verifierJeton, utilisateur, maintenant } — injectables pour les tests
export async function traiter(event, deps = {}) {
  const cors = getCors(event);
  const json = (code, body) => ({ statusCode: code, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(body) });
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };
  if (event.httpMethod !== "GET") return json(405, { error: "Méthode non autorisée" });
  if (APERCU.test(String(event.headers?.host || "").toLowerCase())) return json(404, { error: "introuvable" });
  const limite = rateLimit(event, 30, 60);
  if (limite) return { ...limite, headers: { ...cors, ...limite.headers, "Cache-Control": "no-store" } };
  const d = depsParDefaut(deps);
  let ctx;
  try { ctx = await identifier(event, { pour_odoo_id: event.queryStringParameters?.pour_odoo_id }, d); }
  catch (e) { return e?.identite ? json(e.status, { error: e.code === "admin_fiche" ? "fiche" : e.code }) : json(503, { error: "indisponible" }); }
  try {
    const [p] = await d.odoo("res.partner", "search_read", [[["id", "=", ctx.odooId], ["company_id", "in", [SOCIETE, false]]]],
      { fields: ["x_studio_tourne"], limit: 1, context: { lang: "fr_FR", allowed_company_ids: [SOCIETE] } }, { timeoutMs: DELAI_ODOO_MS });
    return json(200, { mode: modeDe(p?.x_studio_tourne) });
  } catch { return json(503, { error: "indisponible" }); }
}

export const handler = (event) => traiter(event);
