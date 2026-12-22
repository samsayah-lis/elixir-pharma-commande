import { createHash } from "node:crypto";
import { configNatif, validerNatif, envoyerNatif } from "./_push-natif.js";
import { charge, creerLimiteur } from "./_push-charge.js";
import { cleIp, limiteDurable } from "./rate-limit.js";
import { categoriesAffichees, PLAFOND_DEFAUT, PLAFOND_INFOS_DEFAUT } from "../../src/notifications/regles.js";
import { categoriesValides, vide } from "./_demo-etat.js";
const abreger = endpoint => endpoint.split(":")[0] + ":" + createHash("sha256").update(endpoint).digest("hex").slice(0, 32);
// Le statut et l'essai ne reçoivent pas le secret auth. On valide le canal et le jeton avec le même validateur.
function depuisEndpoint(endpoint) {
  if (typeof endpoint !== "string") return { ok: false };
  const i = endpoint.indexOf(":");
  return validerNatif({ canal: endpoint.slice(0, i), jeton: endpoint.slice(i + 1), auth: Buffer.alloc(16).toString("base64url") });
}
// deps.limite = { memoire(cle, max, secondes), durable(compteurs, secondes) }; deps.natif = envoyerNatif.
export function creerNotifications(deps) {
  const memoire = deps.limite?.memoire || creerLimiteur();
  const durable = deps.limite?.durable || limiteDurable;
  return async ({ method, b, etat, event, rep, ecrire, date }) => {
    const conf = configNatif(deps.env), natif = { apns: conf.apns.ok, fcm: conf.fcm.ok };
    if (method === "GET") return rep(200, { disponible: true, cle_publique: null, ouverture: "toutes", natif });
    const action = b.action;
    const structureNative = b.natif && typeof b.natif === "object" && !Array.isArray(b.natif) &&
      ["canal", "jeton", "auth"].every(k => typeof b.natif[k] === "string");
    const v = action === "abonner" && b.natif !== undefined ? (structureNative ? validerNatif(b.natif) : { ok: false }) : depuisEndpoint(b.endpoint || b.abonnement?.endpoint);
    const cats = etat.notif.categories;
    // comme la vraie fonction : l'appareil n'existe qu'après « abonner » (empreinte gardée dans l'état de l'appareil)
    const active = () => v.ok && etat.notif.endpoint_abrege === abreger(v.endpoint);
    const appareil = () => active() ? { id: "demo-appareil", appareil: "Appareil de relecture", plateforme: v.plateforme,
      installe: true, categories: etat.notif.categories, created_at: date.toISOString(), last_success_at: null, en_echec: false, actuel: true } : null;
    if (action === "statut") return rep(200, { disponible: true, raison: null, cle_publique: null,
      plafond_offres_7j: PLAFOND_DEFAUT, plafond_infos_7j: PLAFOND_INFOS_DEFAUT,
      categories_disponibles: categoriesAffichees(PLAFOND_DEFAUT, PLAFOND_INFOS_DEFAUT), natif,
      appareil: appareil(), autre_identite: false, appareils: active() ? [appareil()] : [] });
    if (action === "retirer" || action === "oublier") {
      const corps = { success: true, ...(action === "oublier" ? { role: "pharmacie" } : {}) };
      if (!active() && !(action === "retirer" && b.id === "demo-appareil")) return rep(200, corps);
      etat.notif = vide().notif;
      return ecrire(corps);
    }
    if (action === "renouveler") return rep(200, { success: false });
    if (!["abonner", "categories", "test"].includes(action)) return rep(400, { error: "action" });
    if (!v.ok) return rep(400, { error: "abonnement" });
    if (action !== "abonner" && !active()) return rep(404, { error: "appareil" });   // comme la vraie fonction : réglages et essai après activation
    if (action === "abonner" || action === "categories") {
      if ((action === "categories" || b.categories !== undefined) && !categoriesValides(b.categories)) return rep(400, { error: "categories" });
      etat.notif = { endpoint_abrege: abreger(v.endpoint), categories: b.categories ?? cats };
      return ecrire(action === "categories" ? { success: true, categories: etat.notif.categories } : { success: true, appareil: appareil() });
    }
    const quota = secondes => rep(429, { error: "quota", message: "Limite des notifications d’essai atteinte. Réessayez plus tard. / Test notification limit reached. Please try again later." }, { "Retry-After": String(secondes) });
    const attente = memoire(`demo-test|${cleIp(event)}`, 3, 600, date.getTime());
    if (attente) return quota(attente);
    let passage;
    const liberer = async () => { try { await passage?.liberer?.(); } catch { /* Panne kv : aucune information technique renvoyée. */ } };
    try {
      passage = await durable([{ nom: "demo-push-appareil", valeur: v.endpoint, max: 5 }, { nom: "demo-push", valeur: "global", max: 200 }], 86400);
      if (passage?.refus) return quota(passage.refus.retryAfter || 86400);
    } catch { /* Panne kv : le bouton reste protégé par la limite mémoire. */ }
    try {
      const r = await (deps.natif || envoyerNatif)({ endpoint: v.endpoint, plateforme: v.plateforme },
        charge({ categorie: "test", titre: "Elixir Pharma", corps: "Notification d'essai du compte de relecture.", url: "/?notifications=1", tag: "demo-test" }, date.getTime()),
        { ttl: 600, urgence: "high", sujet: "demo-test", delaiMs: 5000 }, { natif: conf, maintenant: () => date.getTime(), journal: deps.journal });
      if (r.ok) return rep(200, { success: true });
      await liberer();
      if (r.ignoree || r.configuration) return rep(503, { error: "natif_indisponible" });
      return rep(r.retiree ? 410 : 502, { error: r.retiree ? "expire" : "envoi" });
    } catch { await liberer(); return rep(502, { error: "envoi" }); }
  };
}
