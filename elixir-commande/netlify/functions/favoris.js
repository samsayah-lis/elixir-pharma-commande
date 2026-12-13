// ── Favoris de la pharmacie, conservés d'un poste à l'autre (étoile des tableaux de produits) ──
//   GET                                   → { disponible: true, cips: [...] }   (les plus récents d'abord)
//   POST { action: "ajouter", cips: [] }  → { disponible: true, cips: [...], plein?: true }
//   POST { action: "retirer", cips: [] }  → { disponible: true, cips: [...] }
// Table ec_favoris (sql/favoris.sql : RLS activé, AUCUNE policy), lue et écrite avec la clé serveur seulement, comme
// l'Assistant et les notifications. Tant que le fichier SQL n'a pas été joué (ou sans clé serveur) : { disponible: false }
// et le site garde ses favoris sur le poste, comme avant — rien n'est perdu.
// Identité : celle de l'Assistant (identifier : jeton relu, fiche Odoo vérifiée). La fiche vient du compte, jamais de la
// requête. L'équipe Elixir qui saisit « pour une pharmacie » ne lit ni ne modifie ses favoris (403) : ils sont à elle.
// Rien n'est lu ni écrit dans Odoo au-delà de la vérification de la fiche.
import { getCors } from "./cors.js";
import { rateLimit } from "./rate-limit.js";
import { identifier, depsParDefaut } from "./_chat-perimetre.js";

const APERCU = /^[a-z0-9-]+--commandes-elixir\.netlify\.app$/;
export const MAX_FAVORIS = 500;       // par pharmacie
export const MAX_PAR_APPEL = 200;
const CODE = /^[A-Za-z0-9_-]{1,32}$/;   // code produit du site (CIP13, EAN, CIP7, code interne) : jamais de texte libre
const lireJson = (t, d) => { try { return JSON.parse(t); } catch { return d; } };

// codes nets, sans doublon, dans l'ordre reçu ; null si la liste est illisible
export function codesNets(liste) {
  if (!Array.isArray(liste) || liste.length > MAX_PAR_APPEL) return null;
  const vus = new Set();
  for (const v of liste) {
    const s = typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
    if (!CODE.test(s)) return null;
    vus.add(s);
  }
  return [...vus];
}

// Stockage (injectable pour les tests). Erreurs sans contenu ; table absente ou clé absente : code « indisponible ».
export function creerStockFavoris(deps = {}) {
  const url = deps.url || process.env.SUPABASE_URL;
  const cle = deps.cle || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const http = deps.fetch || ((...a) => fetch(...a));
  async function sb(path, { method = "GET", body, prefer } = {}) {
    if (!cle || !url) throw Object.assign(new Error("clé serveur Supabase absente"), { code: "indisponible" });
    const headers = { apikey: cle, Authorization: `Bearer ${cle}`, "Content-Type": "application/json" };
    if (prefer) headers.Prefer = prefer;
    const res = await http(`${url}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    const text = await res.text();
    if (!res.ok) {
      const pg = lireJson(text, {})?.code;
      const schema = res.status === 404 || pg === "PGRST205" || pg === "42P01";
      throw Object.assign(new Error(`Supabase ${method} ec_favoris : HTTP ${res.status}${pg ? ` (${pg})` : ""}`), schema ? { code: "indisponible" } : {});
    }
    return text ? lireJson(text, null) : null;
  }
  const de = (odooId) => `odoo_id=eq.${Number(odooId)}`;
  return {
    async lister(odooId) {
      const rows = (await sb(`ec_favoris?${de(odooId)}&select=cip&order=created_at.desc,cip.asc&limit=${MAX_FAVORIS}`)) || [];
      return rows.map(r => String(r.cip));
    },
    // doublons ignorés (clé primaire odoo_id + cip) : deux postes qui ajoutent le même produit ne se gênent pas
    async ajouter(odooId, cips) {
      if (!cips.length) return;
      await sb("ec_favoris?on_conflict=odoo_id,cip", { method: "POST", prefer: "resolution=ignore-duplicates,return=minimal",
        body: cips.map(cip => ({ odoo_id: Number(odooId), cip })) });
    },
    async retirer(odooId, cips) {
      if (!cips.length) return;
      await sb(`ec_favoris?${de(odooId)}&cip=in.(${cips.join(",")})`, { method: "DELETE", prefer: "return=minimal" });
    },
  };
}

// deps = { odoo, sb, verifierJeton, utilisateur, maintenant, favoris } — injectables pour les tests
export async function traiter(event, deps = {}) {
  const cors = getCors(event);
  const json = (code, body) => ({ statusCode: code, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(body) });
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };
  if (event.httpMethod !== "GET" && event.httpMethod !== "POST") return json(405, { error: "Méthode non autorisée" });
  if (APERCU.test(String(event.headers?.host || "").toLowerCase())) return json(404, { error: "introuvable" });
  const limite = rateLimit(event, 60, 60);
  if (limite) return { ...limite, headers: { ...cors, ...limite.headers, "Cache-Control": "no-store" } };

  let corps = {};
  if (event.httpMethod === "POST") {
    if (String(event.body || "").length > 20_000) return json(413, { error: "requête trop longue" });
    corps = lireJson(event.body || "{}", null);
    if (!corps || typeof corps !== "object" || Array.isArray(corps)) return json(400, { error: "requête illisible" });
    if (corps.action !== "ajouter" && corps.action !== "retirer") return json(400, { error: "action inconnue" });
  }
  const cips = event.httpMethod === "POST" ? codesNets(corps.cips) : [];
  if (!cips) return json(400, { error: "codes illisibles" });

  const d = depsParDefaut(deps);
  let ctx;
  try { ctx = await identifier(event, {}, d); }   // corps jamais transmis : la fiche vient du compte
  catch (e) { return e?.identite ? json(e.status, { error: e.code === "admin_fiche" ? "admin" : e.code }) : json(503, { error: "indisponible" }); }
  if (ctx.admin) return json(403, { error: "admin" });

  const stock = d.favoris || creerStockFavoris();
  try {
    if (event.httpMethod === "GET") return json(200, { disponible: true, cips: await stock.lister(ctx.odooId) });
    if (corps.action === "retirer") {
      await stock.retirer(ctx.odooId, cips);
      return json(200, { disponible: true, cips: await stock.lister(ctx.odooId) });
    }
    // ajout : jamais plus de MAX_FAVORIS par pharmacie ; ce qui dépasse est laissé de côté et signalé (plein)
    const actuels = await stock.lister(ctx.odooId);
    const deja = new Set(actuels);
    const nouveaux = cips.filter(c => !deja.has(c));
    const place = Math.max(0, MAX_FAVORIS - actuels.length);
    await stock.ajouter(ctx.odooId, nouveaux.slice(0, place));
    const apres = await stock.lister(ctx.odooId);
    return json(200, { disponible: true, cips: apres, ...(nouveaux.length > place ? { plein: true } : {}) });
  } catch (e) {
    if (e?.code === "indisponible") return json(200, { disponible: false });
    console.error("[favoris]", e?.message || e);
    return json(503, { error: "indisponible" });
  }
}

export const handler = (event) => traiter(event);
