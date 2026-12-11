// Lecture seule, aucune disponibilité publiée pour les quantités qui passent.
import { getCors } from "./cors.js";
import { json, sb, eq, jetonVerifie } from "./_gp.js";
import { reponseIndisponible } from "./auth.js";
import { rateLimit } from "./rate-limit.js";
import { controleStock } from "./_stock-limite.js";
export const handler = async event => {
  const cors = getCors(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };
  if (event.httpMethod !== "POST") return json(cors, 405, { error: "Méthode non autorisée" });
  const limited = rateLimit(event, 30, 60);
  if (limited) return { ...limited, headers: { ...cors, ...limited.headers } };
  try {
    const user = await jetonVerifie(event);
    if (!user) return json(cors, 401, { error: "reconnexion" });
    if (!user.isAdmin) {
      const mail = String(user.email || "").trim().toLowerCase();
      const [compte] = mail ? await sb(`elixir_pharmacies?email=${eq(mail)}&select=cip&limit=1`) : [];
      if (!compte) return json(cors, 403, { error: "fiche" });
    }
    let b;
    try { b = JSON.parse(event.body || "{}"); } catch { return json(cors, 400, { error: "JSON invalide" }); }
    if (!Array.isArray(b?.lignes) || b.lignes.length > 300 || b.lignes.some(l => !/^\d{7,13}$/.test(l?.cip) || !Number.isInteger(l.qty) || l.qty < 1)) return json(cors, 400, { error: "Lignes invalides (300 au plus)" });
    if (process.env.CONTEXT === "deploy-preview") return json(cors, 200, { stock: {} });
    const c = await controleStock({ items: b.lignes.map(({ cip, qty }) => ({ cip, qty })), source: "catalogue" });
    return json(cors, 200, { stock: Object.fromEntries(c.over.map(o => [o.cip, { max: o.max }])) });
  } catch (e) {
    if (e?.indisponible) return reponseIndisponible(cors);
    return json(cors, 502, { error: "Lecture du stock impossible" });
  }
};
