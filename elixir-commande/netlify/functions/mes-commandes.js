// ── « Mes commandes » : toutes les commandes de la pharmacie, quel que soit le canal ──
// Site, logiciel de l'officine (PharmaML) et saisie par Elixir, lues dans Odoo SANS passer par le modèle de l'Assistant,
// mais avec ses contrôles : identité (identifier), filtres de la fiche (_chat-perimetre.js : une pharmacie ne voit que ses
// documents, une référence d'une autre pharmacie = référence inconnue), quota de fichiers, téléchargement par chat-fichier.
//
//   GET  ?page=&etat=&recherche=&debut=&fin=   → liste (20 par page) + commandes du site pas encore visibles dans Odoo
//   GET  ?reference=S…|EP/OUT/…|n° du site     → détail : étapes, lignes (commandé / servi / non servi), lots, pièces
//   POST { action: "bons", reference }         → autorisation de téléchargement des bons de livraison de la commande
//   POST { action: "facture", numero }         → autorisation de téléchargement d'une facture ou d'un avoir (PDF d'origine)
// Les fichiers eux-mêmes sont servis par chat-fichier (?id=<fichier_id>[&n=<rang>]) : mêmes vérifications, mêmes limites.
// Admin « pour une pharmacie » : pour_odoo_id (requête ou corps), revalidé dans Odoo par identifier.
// Rien n'est écrit dans Odoo. Jamais lus : états de paiement, soldes, prix d'achat (voir _chat-perimetre.js).
import { getCors } from "./cors.js";
import { rateLimit } from "./rate-limit.js";
import { identifier, listerCommandes, commandesSite, detailCommande, listerLivraisons, piecesPourDuplicata,
  jourParis, jourPlus, moisAvant, jourValide, BL_MAX_FICHIER } from "./_chat-perimetre.js";
import { creerStock } from "./_chat-stock.js";
import { lireReglages, fusionnerReglages, REGLAGES_DEFAUT, journalJson } from "./_chat-config.js";

const APERCU = /^[a-z0-9-]+--commandes-elixir\.netlify\.app$/;
const ETATS = new Set(["toutes", "en_cours", "sorties", "facturees", "partiellement_servies"]);
const REFERENCE = /^[A-Za-z0-9/]{3,40}$/;
const PAR_PAGE = 20;
const SITE_JOURS = 14;   // commandes du site pas encore dans Odoo : cherchées sur les 14 derniers jours

let stockDefaut = null;
// jourValide lève une exception sur une date impossible (« 2026-13-45 ») : ici, une date illisible est simplement ignorée
const jourSur = (v) => { try { return jourValide(v); } catch { return false; } };

async function reglagesDe(deps) {
  if (deps.reglages) return fusionnerReglages(deps.reglages);
  if (deps.stock?.reglages?.lire) return lireReglages(deps).catch(() => fusionnerReglages(null));
  return fusionnerReglages(REGLAGES_DEFAUT);
}
// même règle et même message que l'Assistant (_chat-outils.js, quotaFichiers) → message, ou null
async function quotaFichiers(ctx, deps, R) {
  const max = Number(R.quotas?.fichiers_jour);
  if (!Number.isFinite(max) || !deps.stock?.compter?.fichiers) return null;
  const n = await deps.stock.compter.fichiers(ctx.odooId, new Date(deps.maintenant().getTime() - 86400e3).toISOString());
  const deja = Array.isArray(n) ? n.length : Number(n) || 0;
  return deja + 1 > max ? `Limite de ${max} fichiers par 24 heures atteinte. Réessayez plus tard ou appelez Elixir au ${R.telephone}.` : null;
}

// deps = { stock, odoo, sb, verifierJeton, utilisateur, maintenant, reglages } — injectables pour les tests
export async function traiter(event, deps = {}) {
  const cors = getCors(event);
  const json = (code, body) => ({ statusCode: code, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(body) });
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };
  if (event.httpMethod !== "GET" && event.httpMethod !== "POST") return json(405, { error: "Méthode non autorisée" });
  if (APERCU.test(String(event.headers?.host || "").toLowerCase())) return json(404, { error: "introuvable" });
  const limite = rateLimit(event, 40, 60);
  if (limite) return { ...limite, headers: { ...cors, ...limite.headers, "Cache-Control": "no-store" } };

  const t0 = Date.now();
  const q = event.queryStringParameters || {};
  let corps = {};
  if (event.httpMethod === "POST") { try { corps = JSON.parse(event.body || "{}") || {}; } catch { return json(400, { error: "corps illisible" }); } }
  const d = { maintenant: () => new Date(), ...deps, stock: deps.stock || (stockDefaut ||= creerStock()) };
  const action = event.httpMethod === "POST" ? String(corps.action || "") : q.reference ? "detail" : "liste";
  const fin = (code, http, corpsReponse) => { journalJson({ evt: "mes_commandes", action, code, ms: Date.now() - t0 }); return json(http, corpsReponse); };

  let ctx;
  try { ctx = await identifier(event, { pour_odoo_id: q.pour_odoo_id ?? corps.pour_odoo_id }, d); }
  catch (e) {
    if (e?.identite) return json(e.status, { error: e.code === "admin_fiche" ? "fiche" : e.code });
    journalJson({ evt: "mes_commandes", action, code: "identite_erreur", type: String(e?.name || "Error").slice(0, 40) });
    return json(503, { error: "indisponible" });
  }
  // compte sans CIP sur sa fiche, ou adresse qui n'est plus sur la fiche : aucun document (comme l'Assistant)
  if (ctx.mode !== "complet") return fin("compte_limite", 403, { error: "compte_limite" });

  try {
    const R = await reglagesDe(d);
    const auj = jourParis(d.maintenant());

    if (action === "liste") {
      const plancher = moisAvant(auj, R.profondeur.commandes_mois);
      let debut = jourSur(q.debut) && q.debut > plancher ? q.debut : plancher;
      const finPeriode = jourSur(q.fin) && q.fin < auj ? q.fin : auj;
      if (debut > finPeriode) debut = finPeriode;
      const etat = ETATS.has(q.etat) ? q.etat : "toutes";
      const recherche = String(q.recherche || "").trim().slice(0, 60) || null;
      const page = Math.min(500, Math.max(1, parseInt(q.page) || 1));
      const r = await listerCommandes(ctx, { debut, fin: finPeriode, etat, recherche, page, parPage: PAR_PAGE }, d);
      // commandes passées sur le site et pas encore visibles dans Odoo (transmission en cours, à vérifier…) : page 1, sans filtre
      let enAttente = [];
      if (page === 1 && !recherche && (etat === "toutes" || etat === "en_cours")) {
        const depuis = jourPlus(auj, -SITE_JOURS);
        enAttente = (await commandesSite(ctx, { debut: depuis > debut ? depuis : debut, fin: finPeriode }, d).catch(() => []))
          .filter(s => s.etat !== "dans_odoo")
          .map(s => ({ reference_site: s.reference_site, date: s.date, heure: s.heure, origine: s.origine, lignes: s.lignes, etat: s.libelle }));
      }
      return fin("ok", 200, {
        periode: { debut, fin: finPeriode }, total: r.total, page, pages: Math.max(1, Math.ceil(r.total / PAR_PAGE)), limite: !!r.limite,
        commandes: r.commandes.map(c => ({ reference: c.reference, date: c.date, heure: c.heure, origine: c.origine, etat: c.etat, lignes: c.lignes,
          lignes_non_servies: c.lignes_non_servies, lignes_partielles: c.lignes_partielles, factures: c.factures, avoirs: c.avoirs || [],
          reference_site: c.commande_site_id || null })),
        en_attente: enAttente,
      });
    }

    if (action === "detail") {
      const reference = String(q.reference || "").trim();
      if (!REFERENCE.test(reference)) return fin("introuvable", 404, { error: "introuvable" });
      const r = await detailCommande(ctx, reference, d);
      if (!r) return fin("introuvable", 404, { error: "introuvable" });
      return fin("ok", 200, {
        commandes: r.commandes.map(c => ({ reference: c.reference, date: c.date, heure: c.heure, origine: c.origine, etat: c.etat, etapes: c.etapes,
          entierement_non_servie: !!c.entierement_non_servie,
          lignes: c.lignes.map(l => ({ produit: l.produit, cip: l.cip, commande: l.commande, servi: l.servi, non_servi: l.non_servi, ...(l.a_livrer ? { a_livrer: l.a_livrer } : {}) })),
          lots: c.lots, factures: c.factures, avoirs: c.avoirs || [], livraisons: c.livraisons, retours: c.retours, reference_site: c.commande_site_id || null })),
        site: r.site && !r.commandes.length ? { reference_site: r.site.reference_site, date: r.site.date, heure: r.site.heure, origine: r.site.origine,
          lignes: r.site.lignes, etat: r.site.libelle, produits: r.site.produits } : null,
      });
    }

    if (action === "bons") {
      const reference = String(corps.reference || "").trim();
      if (!/^S\d{3,}$/.test(reference)) return fin("introuvable", 404, { error: "introuvable" });
      const r = await listerLivraisons(ctx, { debut: moisAvant(auj, R.profondeur.factures_mois), fin: auj, recherche: reference, page: 1 }, d);
      if (!r.total || !r.bons.length) return fin("aucun", 200, { fichier_id: null, bons: [], message: "Aucun bon de livraison pour cette commande : elle n'est pas encore sortie de l'entrepôt." });
      let ids = r.ensemble?.length ? r.ensemble : r.bons.map(b => b.id);
      if (r.bons.some(b => !ids.includes(b.id))) ids = r.bons.map(b => b.id);
      ids = ids.slice(0, BL_MAX_FICHIER);
      const bons = r.bons.filter(b => ids.includes(b.id)).map(b => ({ numero: b.numero, date: b.date, rang: ids.indexOf(b.id), renvoi: !!b.renvoi, reste_a_livrer: !!b.reste_a_livrer }));
      const quota = await quotaFichiers(ctx, d, R);
      if (quota) return fin("quota", 200, { fichier_id: null, bons, message: quota });
      const fichier_id = await d.stock.fichiers.creer({ odoo_id: ctx.odooId, type: "bl", params: { picking_ids: ids }, ttl_min: 15, usages_max: Math.min(60, 3 * (bons.length + 1)) });
      return fin("ok", 200, { fichier_id, bons, ensemble: ids.length });
    }

    if (action === "facture") {
      const numero = String(corps.numero || "").trim().slice(0, 40);
      if (!numero) return fin("introuvable", 404, { error: "introuvable" });
      const { pieces } = await piecesPourDuplicata(ctx, { numero }, d);
      if (pieces.length !== 1) return fin("introuvable", 404, { error: "introuvable" });
      const p = pieces[0];
      if (!p.pdf_disponible) return fin("sans_pdf", 200, { fichier_id: null, numero: p.numero, message: "Ce document n'a pas encore été émis au format PDF. Contactez Elixir pour l'obtenir." });
      const quota = await quotaFichiers(ctx, d, R);
      if (quota) return fin("quota", 200, { fichier_id: null, numero: p.numero, message: quota });
      const fichier_id = await d.stock.fichiers.creer({ odoo_id: ctx.odooId, type: "facture", params: { move_id: p.id, numero: p.numero }, ttl_min: 15, usages_max: 3 });
      return fin("ok", 200, { fichier_id, numero: p.numero });
    }

    return fin("action_inconnue", 400, { error: "action inconnue" });
  } catch (e) {
    journalJson({ evt: "mes_commandes", action, code: "erreur", type: String(e?.name || "Error").slice(0, 40), ms: Date.now() - t0 });
    return json(503, { error: "indisponible" });
  }
}

export const handler = (event) => traiter(event);
