// Seul point d'entrée qui accepte elxdemo. Aucun accès aux fonctions réelles ni aux données métier.
import { getCors } from "./cors.js";
import { configDemo, verifier, renouveler } from "./_demo-jeton.js";
import { estHoteSite } from "./_api-http.js";
import { preparer, chercher } from "./_recherche.js";
import { pdfSpecimen } from "./_demo-pdf.js";
import { creerNotifications } from "./_demo-notif.js";
import { lireEtat, bornerEtat, jourParis, PAR_CODE, lignesDuCorps, commandesDe, commandePublique, signerDocument, lireDocument, JOUR } from "./_demo-etat.js";
import { OFFICINE, PRODUITS, VERSION_JEU, AFFICHAGE, MENUS, SUGGESTIONS, OFFRES } from "../../src/demo/jeu.js";
import { ROUTES, HORS_DEMO } from "../../src/demo/routes.js";
import { prochaineLivraison } from "../../src/livraison.js";
const index = PRODUITS.map(preparer);
const entete = (event, nom) => Object.entries(event.headers || {}).find(([k]) => k.toLowerCase() === nom)?.[1];
const objet = b => !!b && typeof b === "object" && !Array.isArray(b);

// Copie pure de odoo-catalog.js, tenue en parité par test-demo-contrat (aucun import métier).
export function messageRecherche(r) {
  if (r.introuvables?.length) return `${r.introuvables.length} code${r.introuvables.length > 1 ? "s" : ""} introuvable${r.introuvables.length > 1 ? "s" : ""} : ${r.introuvables.slice(0, 20).join(", ")}${r.introuvables.length > 20 ? "…" : ""}`;
  if (r.note === "autres_dosages") return "Aucun produit à ce dosage. Voici les autres présentations : vérifiez le dosage et la forme avant de commander.";
  if (r.correction) return `Résultats pour « ${r.correction} ».`;
  if (r.approche) return "Aucun nom exact : voici les produits au nom le plus proche.";
  return null;
}

export function creerHandler(deps = {}) {
  const env = deps.env || process.env, maintenant = deps.maintenant || (() => new Date());
  const journal = deps.journal || (o => console.log(JSON.stringify(o)));
  const notifications = creerNotifications({ ...deps, env, maintenant, journal });
  return async event => {
    const headers = { ...getCors(event), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Demo-Etat", "Access-Control-Expose-Headers": "X-Demo-Etat, Content-Disposition" };
    const rep = (statusCode, corps, extra = {}) => ({ statusCode, headers: { ...headers, ...extra }, body: JSON.stringify(corps) });
    const f = typeof event.queryStringParameters?.f === "string" ? event.queryStringParameters.f : "";
    try {
      const method = event.httpMethod || "GET";
      if (method === "OPTIONS") return { statusCode: 204, headers, body: "" };
      const config = configDemo(env);
      if (!config.ouvert || !(deps.hoteAutorise || estHoteSite)(event)) return rep(404, { error: "indisponible" });
      const date = maintenant(), t = date.getTime(), fixe = () => date;
      const jeton = /^Bearer\s+(.+)$/i.exec(entete(event, "authorization") || "")?.[1];
      const session = verifier(config, jeton, fixe);
      if (!session.ok) return rep(401, { error: "demo_refus", raison: session.raison });
      const q = event.queryStringParameters || {};
      if (!f) return rep(400, { error: "fonction manquante" });
      if (HORS_DEMO.includes(f)) return rep(403, { error: "hors_demo" });   // jamais 404 « indisponible » : réservé à la porte fermée (le front purge alors la session)
      if (!ROUTES.includes(f)) { journal({ evt: "demo_route_inconnue" }); return rep(200, {}); }
      let b = {};
      if (event.body) {
        if (event.body.length > 65536) return rep(413, { error: "requete trop longue" });
        try { b = JSON.parse(event.body); } catch { return rep(400, { error: "JSON invalide" }); }
        if (!objet(b)) return rep(400, { error: "JSON invalide" });
      }
      const recu = entete(event, "x-demo-etat"), etat = lireEtat(recu, t);
      if (recu !== undefined && recu !== bornerEtat(etat)) headers["X-Demo-Etat"] = bornerEtat(etat);
      const ecrire = corps => rep(200, corps, { "X-Demo-Etat": bornerEtat(etat) });
      switch (f) {
        case "etat": return rep(200, { ok: true, magasin: session.c, expire: session.exp, version_jeu: VERSION_JEU });
        case "admin-refresh": {
          const token = renouveler(config, jeton, fixe);
          return token ? rep(200, { success: true, token, refresh_token: token, expires_in: verifier(config, token, fixe).exp - Math.floor(t / 1000) })
            : rep(401, { error: "demo_refus", raison: "expire" });
        }
        case "products-get": return rep(200, { products: PRODUITS });
        case "stock-get": return rep(200, { stocks: Object.fromEntries(PRODUITS.filter(p => typeof q.cips !== "string" || !q.cips || q.cips.split(",").includes(p.cip))
          .map(p => [p.cip, { dispo: p.in_stock ? 1 : 0, ...(!q.cips ? { stock: p.available } : {}) }])), updatedAt: date.toISOString() });
        case "config-get": {
          const key = (typeof q.key === "string" ? q.key : typeof b.key === "string" ? b.key : "").slice(0, 100);
          const valeurs = { display_config: AFFICHAGE, admin_promos: MENUS, pharmacy_auth_mode: "otp" };
          return rep(200, { key, value: Object.hasOwn(valeurs, key) ? valeurs[key] : {}, updated_at: date.toISOString() });
        }
        case "campaign-get": return rep(200, q.id ? null : []);
        case "supplier-code-refs": return rep(200, { refs: {}, byCip: {} });
        case "quota-liste": return rep(200, { produits: {} });
        case "quota-status": return rep(200, { exempt: false, products: {} });
        case "promo-limites": return rep(200, { limites: {} });
        case "stock-limite": return rep(200, { stock: {} });
        case "group-order": return rep(200, method === "GET" ? [] : { success: true });
        case "gp-pharmacy": return rep(200, { allowed: false });
        case "gp-upload": return rep(403, { error: "Analyse indisponible dans le compte de relecture" });
        case "chat": if (b.action === "etat") return rep(200, { disponible: false, mode: null, raison: null });
          return rep(503, { error: "indisponible", message: "Assistant indisponible dans le compte de relecture." });
        case "api-compte": return rep(403, { error: "lecture_seule", raison: "demo", message: "Accès API indisponible dans le compte de relecture." });
        case "lab-justif": {
          const action = b.action || q.action;
          if (method === "GET" || action === "products") return rep(200, { products: {} });
          if (["submit", "mes_demandes"].includes(action)) return rep(200, { demandes: [] });
          if (action === "commander") return rep(200, { order_id: null, items: [], demandes: [] });
          if (action === "rx_upload") return rep(200, { id: null });
          if (action === "config_get") return rep(200, { config: { labs: {} }, defaut: { labs: {} } });
          if (action === "config_save") return rep(200, { config: { labs: {} } });
          if (action === "list") return rep(200, { demandes: [], total: 0 });
          if (action === "suivi") return rep(200, { suivi: null, suiviBrut: [], commande: null, mail: null });
          if (action === "send") return rep(200, { demande: null, lance: false });
          if (action === "ignore") return rep(200, { demande: null });
          if (action === "preview") return rep(200, { sujet: "", corps: "", a: "", cc: "" });
          if (action === "rx_get") return rep(200, { name: "", mime: "", data_base64: "" });
          if (action === "test_mail") return rep(200, { sujet: "", a: "" });
          if (action === "test_portail") return rep(200, { commandesDuJour: 0, sources: { infosoft: 0, portail: 0 } });
          if (action === "run") return rep(200, { journal: [] });
          if (action === "product_lookup") return rep(200, { odooId: null });
          return rep(200, { success: true });
        }
        case "peremption": return rep(200, (q.action || b.action) === "prix" ? { produits: [] }
          : { produits: [], total: 0, facturees: 0, remises: 0, masques: [], retirees: [], etat: "ok", seuil_annonce_pct: 5, maj: date.toISOString() });
        case "odoo-catalog": {
          if (q.count === "1") return rep(200, { total: PRODUITS.length, in_stock: PRODUITS.filter(p => p.in_stock).length, updated_at: date.toISOString() });
          if (q.expiry_months || q.expiry || q.expiry_cips) return rep(200, { products: [], total: 0 });
          const r = chercher(index, String(q.q || "").slice(0, 2000), { limite: Math.max(1, Math.min(200, parseInt(q.limit) || 50)), stockSeul: q.stock_only === "1" });
          const message = messageRecherche(r);
          return rep(200, { products: r.produits, total: r.total, ...(r.note ? { note: r.note } : {}), ...(r.correction ? { correction: r.correction } : {}), ...(r.introuvables?.length ? { introuvables: r.introuvables } : {}), ...(r.approche ? { approche: r.approche } : {}), ...(message ? { message } : {}) });
        }
        case "search-track": return rep(200, { ok: true });
        case "ml-recommend": return rep(200, q.mode === "reorder" ? { suggestions: SUGGESTIONS, source: "site" }
          : q.cip ? { recommendations: PAR_CODE.has(q.cip) ? PRODUITS.filter(p => p.cip !== q.cip && p.in_stock).slice(0, 3).map(p => ({ cip: p.cip, name: p.name, section: p.section, pn: p.pn, image_url: null, lift: 1.8, confidence: 0.4 })) : [] }
          : { status: "ok" });
        case "accueil-offres": {
          const jours = Array.from({ length: 15 }, (_, i) => new Date(t - (14 - i) * JOUR).toISOString().slice(0, 10));
          return rep(200, { version: 1, genere_le: date.toISOString(), periode: { du: jours[0], au: jours[14], jours }, slides: OFFRES, reserves: [], perime: false, apercu: true, vedettes: { maj: date.toISOString(), repli: true, defilement: true, items: [] } });
        }
        case "livraison": return rep(200, { mode: "tournee", prochaine: prochaineLivraison("tournee", date) });
        case "compte-suppression": return rep(200, { ok: true, exemple: true, numero: "SUP-EXEMPLE", le: date.toISOString(), accuse: false });
        case "favoris": {
          if (method === "POST") {
            if (!["ajouter", "retirer"].includes(b.action) || !Array.isArray(b.cips)) return rep(400, { error: "action inconnue" });
            const codes = b.cips.filter(c => PAR_CODE.has(c));
            etat.favoris = b.action === "retirer" ? etat.favoris.filter(c => !codes.includes(c)) : [...new Set([...codes, ...etat.favoris])];
            return ecrire({ disponible: true, cips: etat.favoris });
          }
          return rep(200, { disponible: true, cips: etat.favoris });
        }
        case "restock-alert": {
          if (q.action === "expiry_discounts") return rep(200, []);
          if (["POST", "DELETE"].includes(method)) {
            const code = method === "DELETE" ? q.cip : b.cip;
            if (!PAR_CODE.has(code)) return rep(400, { error: "cip requis" });
            etat.alertes = method === "DELETE" ? etat.alertes.filter(c => c !== code) : [...new Set([...etat.alertes, code])];
            return ecrire({ success: true });
          }
          return rep(200, etat.alertes.map(cip => ({ cip, product_name: PAR_CODE.get(cip).name, notified: false, retour: false })));
        }
        case "order-save": {
          if (b.verifier === true) return rep(200, { success: true, admin: false });
          const lignes = lignesDuCorps(b.items);
          if (!lignes.length) return rep(400, { success: false, error: "commande sans ligne" });
          const id = Math.max(t, ...etat.commandes.map(c => c.id + 1));
          etat.commandes.unshift({ id, t, lignes });
          return ecrire({ success: true, id });
        }
        case "send-email": return rep(200, { success: true });
        case "submit-order": return rep(200, { queued: false });
        case "order-list": case "mes-commandes": {
          let toutes = commandesDe(etat, t);
          if (f === "order-list") {
            toutes = toutes.filter(c => (!q.reference || c.reference === q.reference || String(c.id) === q.reference) &&
              (!q.etat || q.etat === "toutes" || c.statut === q.etat) && (!q.source || c.source === q.source) &&
              (!q.debut || jourParis(c.date) >= q.debut) && (!q.fin || jourParis(c.date) <= q.fin));
            if (q.recherche) toutes = toutes.filter(c => [c.reference, ...c.items.flatMap(l => [l.cip, l.name])].join(" ").toLocaleLowerCase("fr").includes(String(q.recherche).toLocaleLowerCase("fr")));
            return rep(200, { orders: toutes });
          }
          if (method === "POST") {
            if (!["bons", "facture"].includes(b.action)) return rep(400, { error: "action inconnue" });
            const c = toutes.find(c => c.reference === (b.reference || b.numero));
            if (!c) return rep(404, { error: "introuvable" });
            const fichier_id = signerDocument(c, config, session, t);
            return rep(200, b.action === "bons" ? { fichier_id, bons: [{ numero: c.reference, date: jourParis(c.date), rang: 0, renvoi: false, reste_a_livrer: false }], ensemble: 1 } : { fichier_id, numero: c.reference });
          }
          if (q.reference) {
            const c = toutes.find(c => c.reference === q.reference || String(c.id) === q.reference);
            return c ? rep(200, { commandes: [commandePublique(c, true)], site: null }) : rep(404, { error: "introuvable" });
          }
          const debut = /^\d{4}-\d{2}-\d{2}$/.test(q.debut) ? q.debut : jourParis(t - 180 * JOUR);
          const fin = /^\d{4}-\d{2}-\d{2}$/.test(q.fin) ? q.fin : jourParis(date);
          toutes = toutes.filter(c => jourParis(c.date) >= debut && jourParis(c.date) <= fin && (!q.etat || q.etat === "toutes" || c.statut === q.etat));
          if (q.recherche) { const recherche = String(q.recherche).toLocaleLowerCase("fr"); toutes = toutes.filter(c => [c.reference, ...c.items.flatMap(l => [l.cip, l.name])].join(" ").toLocaleLowerCase("fr").includes(recherche)); }
          const page = Math.max(1, Math.min(500, parseInt(q.page) || 1));
          return rep(200, { periode: { debut, fin }, total: toutes.length, page, pages: Math.max(1, Math.ceil(toutes.length / 20)), limite: false,
            commandes: toutes.slice((page - 1) * 20, page * 20).map(c => commandePublique(c)), en_attente: [] });
        }
        case "chat-fichier": {
          const c = lireDocument(q.id, config, session, t);
          if (!c || (q.n !== undefined && q.n !== "0")) return rep(404, { error: "introuvable" });
          return { statusCode: 200, headers: { ...headers, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${c.reference}.pdf"` },
            isBase64Encoded: true, body: Buffer.from(await pdfSpecimen(c, date)).toString("base64") };
        }
        case "push-abonnement": return await notifications({ method, b, etat, event, rep, ecrire, date });
        default: return rep(200, {});
      }
    } catch {
      try { journal({ evt: "demo_erreur", f }); } catch { /* Un journal défaillant ne doit pas rejeter la requête. */ }
      return rep(500, { error: "erreur" });
    }
  };
}
export const handler = creerHandler();
