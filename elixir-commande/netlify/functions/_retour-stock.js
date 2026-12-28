// Retour en stock des lignes retenues ; docs/retour-stock.md. Aucun envoi en simulation.
import { lireConfig, envoyerCommande, enVolRelais, officineRefusee } from "./_relais.js";
import { stockVendableLots } from "./_stock-vendable.js";
import { sb, kvGet, kvGetBrut, kvList, kvCreate, kvSet, kvSetSi, kvDel, fichePharmacie } from "./_lab-justif.js";
import { odoo, COMPANY_ID } from "./_odoo-rpc.js";
import { randomUUID } from "node:crypto";

const MAX_ENVOIS = 10;
const FILE_MAX = 6;
const IDENTITE_DEPUIS = Date.parse("2026-10-21T00:00:00+02:00");
const JOUR = 864e5, VERROU = "pmlr:retour:verrou", CURSEUR = "pmlr:retour:curseur";
const comparer = (a, b) => Date.parse(a.date) - Date.parse(b.date) || String(a.id).localeCompare(String(b.id));
const parse = x => typeof x === "string" ? JSON.parse(x) : x;
const lignes = o => { const x = parse(o.items); return Array.isArray(x) ? x : []; };
const enc = encodeURIComponent;
const occupee = t => ["a_envoyer", "prise", "incertaine"].includes(t?.etat);
const propre = (ref, id) => ref === String(id) || (String(ref).startsWith(`${id}P`) && /^[2-9]$|^[1-9]\d+$/.test(String(ref).slice(String(id).length + 1)));

// Une écriture concurrente de l'avis double gagne toujours contre cet avis.
async function avisRecommande(id, indices) {
  const cle = `pmlr:avis:${id}`;
  for (let n = 0; n < 3; n++) {
    const b = await kvGetBrut(cle);
    if (b?.value?.code === "double") return;
    const ls = [...new Set([...(b?.value?.code === "recommande" ? b.value.lignes || [] : []), ...indices])].sort((a, b) => a - b);
    const v = { code: "recommande", error: `${ls.length} ligne(s) revenue(s) en stock mais recommandée(s) depuis par un autre canal : à vérifier avant de synchroniser`, lignes: ls, at: new Date().toISOString() };
    if (b ? await kvSetSi(cle, v, b.maj) : await kvCreate(cle, v)) return;
  }
  throw new Error("avis modifié entre-temps");
}

export async function passageRetour({ finAvant = Date.now() + 22000, simuler = false } = {}) {
  const cfg = await lireConfig();
  const r = { actif: cfg.autoRetour === true, examinees: 0, envoyees: [], ecartees: [], totaux: { stock: 0, age: 0 }, restantes: 0 };
  if (!simuler && !r.actif) return r;
  const temps = () => Date.now() < finAvant - 1500;
  const ecarter = (orderId, motif, i) => {
    if (motif === "stock" || motif === "age") r.totaux[motif]++;
    else r.ecartees.push({ orderId: String(orderId), ...(i === undefined ? {} : { i }), motif });
  };
  // Les lectures seules peuvent dépasser leur budget côté serveur ; aucune continuation n'envoie après le délai.
  const borner = async promesse => {
    let timer;
    try { return await Promise.race([promesse, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("budget")), Math.max(1, finAvant - Date.now() - 1500)); })]); }
    finally { clearTimeout(timer); }
  };
  if (simuler) r.commandes = [];
  let verrou;
  try {
    if (!temps()) { r.motif = "budget"; return r; }
    if (await kvGet("pmlr:pause")) { r.motif = "pause"; return r; }
    if (cfg.voie === "agent" && !(Date.now() - Date.parse((await kvGet("pmlr:agent"))?.vuA) <= 15 * 60e3)) { r.motif = "agent"; return r; }
    const b = await kvGetBrut(VERROU);
    if (b && b.value?.jusqua > Date.now()) { r.motif = "verrou"; return r; }
    if (!temps()) { r.motif = "budget"; return r; }
    if (!simuler) {
      // Suppression conditionnelle du verrou périmé, puis création seule : un seul gagnant.
      if (b) await sb(`kv_store?key=eq.${enc(VERROU)}&updated_at=eq.${enc(b.maj)}`, { method: "DELETE" });
      const v = { moi: randomUUID(), jusqua: Date.now() + 120000 };
      if (!await kvCreate(VERROU, v)) { r.motif = "verrou"; return r; }
      verrou = await kvGetBrut(VERROU);
      if (verrou?.value?.moi !== v.moi) { verrou = null; r.motif = "verrou"; return r; }
    }
    // Une fenêtre bornée côté base, sans parcourir tout l'historique. Le passage suivant reprend les retenues.
    const commandes = await borner(sb(`elixir_orders?processed=eq.false&date=gte.${enc(new Date(Date.now() - 120 * JOUR).toISOString())}&or=(source.eq.catalogue,source.is.null)&select=id,date,source,pharmacy_cip,pharmacy_name,items,processed&order=date.asc,id.asc&limit=1000`));
    if (commandes.length === 1000) r.limiteLecture = true;
    const [menus] = await borner(sb("ec_config?key=eq.admin_promos&select=value&limit=1"));
    const promos = parse(menus?.value) || [];
    const precommandes = new Set(promos.filter(p => p.sansStock).flatMap(p => (p.products || []).map(x => String(x.cip))));
    const candidats = [];
    for (const o of commandes.sort(comparer)) {
      if (!temps()) break;
      if (o.processed || (o.source || "catalogue") !== "catalogue") continue;
      const age = Date.now() - Date.parse(o.date);
      if (!(age > 30 * 60e3) || !/^\d{7}$/.test(String(o.pharmacy_cip))) continue;
      const ls = lignes(o).map((l, i) => ({ ...l, i })).filter(l => !l.synced_at && !l.handled_at && /^\d{13}$/.test(String(l.cip)) && Number.isInteger(Number(l.qty)) && Number(l.qty) >= 1);
      if (!ls.length) continue;
      r.examinees++;
      if (simuler) r.commandes.push({ orderId: String(o.id), pharmacie: o.pharmacy_name || o.pharmacy_cip });
      if (Date.parse(o.date) < IDENTITE_DEPUIS) { ecarter(o.id, "ancienne"); continue; }
      const retenues = [];
      for (const l of ls) {
        if (age > (precommandes.has(String(l.cip)) ? 120 : cfg.retourJours) * JOUR) ecarter(o.id, "age", l.i);
        else retenues.push(l);
      }
      if (retenues.length) candidats.push({ o, ls: retenues });
    }
    r.restantes = candidats.length;
    if (!temps()) { r.motif = "budget"; return r; }
    // L'index du relais couvre toutes les origines. L'aperçu reste informatif.
    let place;
    if (simuler || candidats.length) {
      try {
        // Une entrée d'index de plus de 3 h ne peut plus être une tâche en attente (échéance : 2 h au plus).
        r.enFile = (await borner(kvList("pmlr:file:", 50))).filter(x => !(Date.now() - Date.parse(x.value?.creeA) > 3 * 3600e3)).length;
        place = Math.max(0, FILE_MAX - r.enFile);
        if (simuler) r.place = place;
        else if (!place) { r.motif = "file"; return r; }
      } catch (e) {
        if (!simuler) throw e;
      }
    }
    const entree = await borner(kvGetBrut(CURSEUR).catch(() => null));
    const curseur = entree?.value;
    const enregistrerReprise = async () => {
      if (simuler) return;
      // Sans examen terminé, une interruption conserve la position précédente.
      const derniere = candidats[candidats.length - r.restantes - 1]?.o;
      try {
        if (!r.restantes) {
          if (entree) await kvDel(CURSEUR);
        } else if (derniere) {
          await kvSet(CURSEUR, { date: derniere.date, id: String(derniere.id), at: new Date().toISOString() });
        }
      } catch { /* Une panne du curseur ne remet pas en cause les envois. */ }
    };
    if (!candidats.length) { await enregistrerReprise(); return r; }
    const lire = (m, op, args, kw) => borner(odoo(m, op, args, kw, { timeoutMs: Math.max(1, Math.min(6000, finAvant - Date.now() - 1500)) }));
    let stock;
    try {
      stock = await stockVendableLots(lire, candidats.flatMap(c => c.ls.map(l => String(l.cip))));
      const vol = await borner(enVolRelais());
      for (const [cip, q] of stock) stock.set(cip, q - (vol.get(cip) || 0));
    } catch (e) {
      if (e.message === "budget") throw e;
      for (const { o } of candidats) ecarter(o.id, "odoo");
      return r;
    }
    // Les avis sont chargés une seule fois ; aucun contrôle distant par commande sans stock.
    const avis = new Map((await borner(kvList("pmlr:avis:", 500))).map(x => [x.key.slice("pmlr:avis:".length), x.value]));
    const refusOfficines = cfg.voie === "portail"
      ? new Map((await borner(kvList("pmlr:officine-refus:", 200))).map(x => [x.key.slice("pmlr:officine-refus:".length), x.value])) : new Map();
    const recontroles = new Map();
    let nombreRecontroles = 0;
    const lireTaches = async id => (await borner(kvList(`pmlr:tache:${id}`, 200))).filter(x => propre(x.key.slice("pmlr:tache:".length), id));
    const fiches = new Map();
    const lireSite = o => borner(sb(`elixir_orders?pharmacy_cip=eq.${enc(o.pharmacy_cip)}&date=gt.${enc(o.date)}&or=(source.neq.a_verifier,source.is.null)&select=id,items&limit=1000`));
    if (typeof curseur?.date === "string" && Number.isFinite(Date.parse(curseur.date)) &&
        ((typeof curseur.id === "string" && curseur.id.trim()) || Number.isFinite(curseur.id))) {
      const debut = candidats.findIndex(({ o }) => comparer(o, curseur) > 0);
      if (debut > 0) {
        const precedents = candidats.splice(0, debut);
        candidats.push(...precedents);
        r.reprise = String(candidats[0].o.id);
      }
    }
    let pretesExaminees = 0;
    for (const { o, ls } of candidats) {
      if (!temps()) { r.motif = "budget"; break; }
      if (simuler ? pretesExaminees >= 50 : r.envoyees.length >= Math.min(MAX_ENVOIS, place)) {
        if (!simuler && place < MAX_ENVOIS) r.motif = "file";
        break;
      }
      r.restantes--;
      try {
        const enStock = ls.filter(l => {
          if (stock.get(String(l.cip)) >= Number(l.qty)) return true;
          ecarter(o.id, "stock", l.i); return false;
        });
        if (!enStock.length) continue;
        pretesExaminees++;
        const avisCommande = avis.get(String(o.id));
        if (avisCommande?.code === "double") { ecarter(o.id, "double"); continue; }
        const signalees = avisCommande?.code === "recommande" && Array.isArray(avisCommande.lignes) ? avisCommande.lignes : [];
        const aVerifier = enStock.filter(l => {
          if (!signalees.includes(l.i)) return true;
          ecarter(o.id, "recommande", l.i); return false;
        });
        if (!aVerifier.length) continue;
        const prefixe = `pmlr:ligne:${o.id}:`;
        const [taches, lignesReservees] = await Promise.all([lireTaches(o.id), borner(kvList(prefixe, 200))]);
        if (!temps()) throw new Error("budget");
        if (taches.length >= 5) { ecarter(o.id, "manuel"); continue; }
        if (taches.some(x => occupee(x.value))) { ecarter(o.id, "tache"); continue; }
        const possibles = [];
        const reservations = new Map(lignesReservees.map(x => [x.key, x.value]));
        for (const l of aVerifier) {
          const reservation = reservations.get(prefixe + l.i);
          if (reservation) {
            // Seule l'expiration autorise un nouvel essai. envoyerCommande libère lui-même la réservation.
            const t = taches.find(x => x.key === `pmlr:tache:${reservation.ref}`)?.value;
            if (["refusee", "annulee", "non_envoyee"].includes(t?.etat)) { ecarter(o.id, "manuel", l.i); continue; }
            if (t?.etat !== "expiree") { ecarter(o.id, "deja", l.i); continue; }
          }
          possibles.push(l);
        }
        if (!temps()) throw new Error("budget");
        if (!possibles.length) continue;
        const cip = String(o.pharmacy_cip);
        // Différer la garde du site si le portail doit d'abord lever un refus.
        // Une erreur du site ne doit pas masquer le verdict de la fiche.
        let lectureSite;
        if (!fiches.has(cip)) {
          if (!refusOfficines.has(cip)) lectureSite = lireSite(o).catch(error => ({ error }));
          fiches.set(cip, await borner(fichePharmacie({ cip })));
        }
        const fiche = fiches.get(cip);
        if (!fiche || fiche.bloque) { ecarter(o.id, "client"); continue; }
        if (refusOfficines.has(cip)) {
          if (!temps()) throw new Error("budget");
          if (!recontroles.has(cip)) {
            let refus = true;
            if (nombreRecontroles < 3) {
              nombreRecontroles++;
              try { refus = await borner(officineRefusee(cip, { timeoutMs: Math.min(5000, finAvant - Date.now() - 1500) })); }
              catch (e) { if (e.message === "budget") throw e; /* Sinon conserver le refus. */ }
            }
            recontroles.set(cip, refus);
          }
          if (recontroles.get(cip)) { ecarter(o.id, "client"); continue; }
          if (!temps()) throw new Error("budget");
          if (!simuler) await borner(kvDel(`pmlr:officine-refus:${cip}`));
          refusOfficines.delete(cip);
        }
        let recentes = [], siteDepuis, odooIllisible = false;
        try {
          const autres = await (lectureSite || lireSite(o));
          if (autres?.error) throw autres.error;
          // Une lecture tronquée ne prouve pas l'absence de nouvelle commande.
          if (!Array.isArray(autres) || autres.length >= 1000) throw new Error("lecture");
          siteDepuis = new Set(autres.filter(x => String(x.id) !== String(o.id)).flatMap(x => lignes(x).map(l => String(l.cip))));
        } catch (e) {
          if (e.message === "budget") throw e;
          possibles.forEach(l => ecarter(o.id, "odoo", l.i)); continue;
        }
        if (!temps()) throw new Error("budget");
        try {
          const cips = possibles.map(l => String(l.cip)).filter(c => !siteDepuis.has(c));
          if (cips.length) {
            recentes = await lire("sale.order.line", "search_read", [[["order_id.partner_id", "child_of", fiche.odooId], ["company_id", "=", COMPANY_ID],
              ["state", "!=", "cancel"], ["create_date", ">", new Date(o.date).toISOString().slice(0, 19).replace("T", " ")],
              ["product_id", "in", [...new Set(cips.flatMap(c => stock.fiches.get(c) || []))]]]],
            { fields: ["pml_order_ref", "product_id"], context: { allowed_company_ids: [COMPANY_ID] } });
            if (!Array.isArray(recentes) || recentes.some(x => !Array.isArray(x.product_id) || !Number.isInteger(x.product_id[0]))) throw new Error("lecture");
          }
          // Une seule lecture de lignes par commande ; aucune si le site a déjà recommandé tous les produits.
        } catch (e) {
          if (e.message === "budget") throw e;
          recentes = []; odooIllisible = true;
        }
        // Résolution des identifiants produit déjà recueillis lors de la lecture groupée (voir stockVendableLots).
        const idx = [], recommandees = [], disponible = new Map(stock);
        for (const l of possibles) {
          if (siteDepuis.has(String(l.cip)) || recentes.some(x => !propre(x.pml_order_ref, o.id) && stock.fiches?.get(String(l.cip))?.includes(x.product_id?.[0]))) {
            ecarter(o.id, "recommande", l.i); recommandees.push(l.i);
          } else if (odooIllisible) ecarter(o.id, "odoo", l.i);
          else if (disponible.get(String(l.cip)) >= Number(l.qty)) {
            idx.push(l.i); disponible.set(String(l.cip), disponible.get(String(l.cip)) - Number(l.qty));
          } else ecarter(o.id, "stock", l.i);
        }
        if (!temps()) throw new Error("budget");
        if (!simuler && recommandees.length) await avisRecommande(o.id, recommandees);
        if (!idx.length) continue;
        if (!temps()) throw new Error("budget");
        // Relire les freins juste avant la mise en file (pause/config peuvent changer pendant les lectures).
        if (await kvGet("pmlr:pause")) { r.motif = "pause"; r.restantes++; break; }
        const config = await lireConfig();
        if (!simuler && !config.autoRetour) { r.motif = "inactif"; r.restantes++; break; }
        if (config.voie === "agent" && !(Date.now() - Date.parse((await kvGet("pmlr:agent"))?.vuA) <= 15 * 60e3)) { r.motif = "agent"; r.restantes++; break; }
        if ((await kvGet(`pmlr:avis:${o.id}`))?.code === "double") { ecarter(o.id, "double"); continue; }
        const tachesFraiches = await lireTaches(o.id);
        if (tachesFraiches.length >= 5) { ecarter(o.id, "manuel"); continue; }
        if (tachesFraiches.some(x => occupee(x.value))) { ecarter(o.id, "tache"); continue; }
        const [fraiche] = await sb(`elixir_orders?id=eq.${enc(o.id)}&select=processed,items`);
        if (!fraiche || fraiche.processed || JSON.stringify(lignes(fraiche)) !== JSON.stringify(lignes(o))) { ecarter(o.id, "modifiee"); continue; }
        if (!temps()) throw new Error("budget");
        const envoi = simuler ? { ok: true, ref: null, lignes: idx.length, idx } : await envoyerCommande({ orderId: o.id, idx, par: "auto-retour", auto: true, cipVerifie: String(o.pharmacy_cip), finAvant });
        if (!envoi.ok) { ecarter(o.id, envoi.code || "refus"); continue; }
        r.envoyees.push({ orderId: String(o.id), ref: envoi.ref, lignes: envoi.lignes });
        for (const l of ls.filter(l => envoi.idx.includes(l.i))) stock.set(String(l.cip), stock.get(String(l.cip)) - Number(l.qty));
      } catch (e) {
        if (e.message === "budget") { r.motif = "budget"; r.restantes++; }
        else { ecarter(o.id, "odoo"); r.motif = "lecture"; }
        break;
      }
    }
    await enregistrerReprise();
    return r;
  } catch (e) { r.motif = e.message === "budget" ? "budget" : "lecture"; return r; }
  finally {
    if (simuler) {
      const visibles = new Set([...r.envoyees.map(x => x.orderId), ...r.ecartees.filter(x => ["recommande", "client", "double", "manuel", "deja", "ancienne"].includes(x.motif)).map(x => x.orderId)]);
      r.commandes = r.commandes.filter(x => visibles.has(x.orderId));
    }
    if (!simuler && r.motif !== "verrou") {
      try {
        const comptes = { ...r.totaux };
        for (const x of r.ecartees) comptes[x.motif] = (comptes[x.motif] || 0) + 1;
        const resume = { ...r, ecartees: comptes, at: new Date().toISOString() };
        await kvSet("pmlr:retour:dernier", resume);
        console.log("pml-retour", JSON.stringify(resume));
      } finally { if (verrou) await sb(`kv_store?key=eq.${enc(VERROU)}&updated_at=eq.${enc(verrou.maj)}`, { method: "DELETE" }); }
    }
  }
}

// Nettoyage à la clôture admin, et à la relecture admin pour les clôtures faites par le relais.
export async function retirerAvisRetour(id) {
  const cle = `pmlr:avis:${id}`, b = await kvGetBrut(cle);
  if (b?.value?.code === "recommande") await sb(`kv_store?key=eq.${enc(cle)}&updated_at=eq.${enc(b.maj)}`, { method: "DELETE" });
}
