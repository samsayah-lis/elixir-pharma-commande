// Banc d'essai : réponses d'exemple de « Mes commandes » (netlify/functions/mes-commandes.js), mêmes formes que le vrai
// serveur. Tout est inventé : références, dates, produits ; aucune lecture Odoo, aucune donnée réelle.
// BANC_MES_COMMANDES=vide | limite | panne | reconnexion : états à tester ; sinon 46 commandes d'exemple.
const PRODUITS = [
  ["DOLIPRANE 1000 mg cp B/8", "3400935955838"], ["SPASFON LYOC 80 mg B/10", "3400933184728"], ["EFFERALGAN 500 mg cp eff B/16", "3400931859925"],
  ["GAVISCON susp buv sachet B/24", "3400932179053"], ["SMECTA 3 g pdr sachet B/30", "3400933196769"], ["DAFALGAN 1 g cp B/8", "3400935613752"],
  ["VOLTARENE EMULGEL 1 % T/100 g", "3400934126987"], ["HUMEX RHUME cp + gél B/16", "3400936226128"], ["STREPSILS MIEL CITRON past B/24", "3400930996065"],
  ["BIAFINE émuls T/93 g", "3400931406617"], ["IMODIUM 2 mg gél B/20", "3400932069316"], ["ARNIGEL gel T/45 g", "3400935018076"],
];
const ORIGINES = ["logiciel", "site", "logiciel", "saisie", "logiciel", "site"];
const jourMoins = (n) => new Date(Date.now() - n * 86400e3).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const fr = (j) => `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}`;

// 46 commandes : les deux premières en cours, puis sorties et facturées ; une sur sept partiellement servie, une non servie
function fabrique() {
  return Array.from({ length: 46 }, (_, i) => {
    const date = jourMoins(Math.floor(i * 2.6)), nb = 1 + ((i * 7) % 9), origine = ORIGINES[i % ORIGINES.length];
    const reference = `S9${String(4120 - i * 3).padStart(5, "0")}`;
    const lignes = Array.from({ length: nb }, (_, k) => {
      const [produit, cip] = PRODUITS[(i + k * 5) % PRODUITS.length], commande = 2 + ((i + k * 3) % 11);
      const servi = i === 3 ? 0 : i < 2 ? 0 : i % 7 === 5 && k === 0 ? Math.floor(commande / 2) : commande;
      return { produit, cip, commande, servi, non_servi: i < 2 ? 0 : commande - servi, ...(i < 2 ? { a_livrer: commande } : {}) };
    });
    const sortie = jourMoins(Math.max(0, Math.floor(i * 2.6) - 1));
    const facture = `INV/2026/9${String(8800 - i * 11).padStart(4, "0")}`, bon = `EP/OUT/9${String(7300 - i * 4).padStart(4, "0")}`;
    const facturee = i >= 4, sortieFaite = i >= 2 && i !== 3;
    const etat = i < 2 ? (i ? "En préparation" : "Reçue, en attente de préparation") : i === 3 ? "Non servie (aucun produit disponible)"
      : `Sortie de l'entrepôt le ${fr(sortie)}${i % 5 === 0 ? " (Chronopost)" : " (tournée 3)"}${facturee ? ` · Facturée (${facture})` : ""}${i === 9 ? " · Avoir RINV/2026/90211" : ""}`;
    return { reference, date, heure: `${String(8 + (i % 10)).padStart(2, "0")}:${String((i * 13) % 60).padStart(2, "0")}`, origine, etat, lignes,
      sortie: sortieFaite ? sortie : null, bon: sortieFaite ? bon : null, factures: facturee && sortieFaite ? [facture] : [], avoirs: i === 9 ? ["RINV/2026/90211"] : [],
      reference_site: origine === "site" ? String(1796000000000 + i * 86400000) : null, code: i < 2 ? "en_cours" : "sortie" };
  });
}
let commandes = null;
const toutes = () => (commandes ||= fabrique());
const resume = (c) => ({ reference: c.reference, date: c.date, heure: c.heure, origine: c.origine, etat: c.etat, lignes: c.lignes.length,
  lignes_non_servies: c.lignes.filter(l => l.servi === 0 && l.non_servi > 0).length, lignes_partielles: c.lignes.filter(l => l.servi > 0 && l.non_servi > 0).length,
  factures: c.factures, avoirs: c.avoirs, reference_site: c.reference_site });
const etapes = (c) => [
  { cle: "recue", libelle: "Reçue", date: c.date, fait: true }, { cle: "preparation", libelle: "En préparation", date: null, fait: c.etat !== "Reçue, en attente de préparation" },
  { cle: "sortie", libelle: "Sortie de l'entrepôt", date: c.sortie, fait: !!c.sortie }, { cle: "facturee", libelle: "Facturée", date: c.factures.length ? c.sortie : null, fait: c.factures.length > 0 }];
const EN_ATTENTE = () => [{ reference_site: "1797900000000", date: jourMoins(0), heure: "08:42", origine: "site", lignes: 3, etat: "En cours de transmission à notre système de préparation" }];

export function mesCommandesBanc({ methode, query = {}, corps = {}, fichiers }) {
  const mode = process.env.BANC_MES_COMMANDES || "";
  const rep = (statut, c) => ({ statut, corps: c, source: "fictif (mes-commandes)" });
  if (mode === "reconnexion") return rep(401, { error: "reconnexion" });
  if (mode === "limite") return rep(403, { error: "compte_limite" });
  if (mode === "panne") return rep(503, { error: "indisponible" });
  const liste = mode === "vide" ? [] : toutes();
  if (methode === "POST") {
    if (corps.action === "bons") {
      const c = liste.find(x => x.reference === corps.reference);
      if (!c) return rep(404, { error: "introuvable" });
      if (!c.bon) return rep(200, { fichier_id: null, bons: [], message: "Aucun bon de livraison pour cette commande : elle n'est pas encore sortie de l'entrepôt." });
      return rep(200, { fichier_id: fichiers.bl, bons: [{ numero: c.bon, date: c.sortie, rang: 0, renvoi: false, reste_a_livrer: false }], ensemble: 1 });
    }
    if (corps.action === "facture") {
      const connu = liste.some(c => c.factures.includes(corps.numero) || c.avoirs.includes(corps.numero));
      if (!connu) return rep(404, { error: "introuvable" });
      if (String(corps.numero).startsWith("RINV")) return rep(200, { fichier_id: null, numero: corps.numero, message: "Ce document n'a pas encore été émis au format PDF. Contactez Elixir pour l'obtenir." });
      return rep(200, { fichier_id: fichiers.facture, numero: corps.numero });
    }
    return rep(400, { error: "action inconnue" });
  }
  if (query.reference) {
    const c = liste.find(x => x.reference === query.reference);
    if (!c) return rep(404, { error: "introuvable" });
    return rep(200, { commandes: [{ reference: c.reference, date: c.date, heure: c.heure, origine: c.origine, etat: c.etat, etapes: etapes(c),
      entierement_non_servie: c.lignes.every(l => l.servi === 0 && l.non_servi > 0), lignes: c.lignes,
      lots: c.sortie ? c.lignes.filter(l => l.servi > 0).slice(0, 3).map((l, k) => ({ produit: l.produit, cip: l.cip, lot: `L${4100 + k}`, peremption: "2028-06-30", quantite: l.servi })) : [],
      factures: c.factures, avoirs: c.avoirs, livraisons: c.bon ? [{ numero: c.bon, date: c.sortie }] : [], retours: [], reference_site: c.reference_site }], site: null });
  }
  const etat = query.etat || "toutes", q = String(query.recherche || "").trim().toLowerCase();
  const filtre = liste.filter(c => (etat === "toutes" || (etat === "en_cours" ? c.code === "en_cours" : etat === "sorties" ? !!c.sortie : etat === "facturees" ? c.factures.length > 0
    : c.lignes.some(l => l.non_servi > 0 && c.code !== "en_cours")))
    && (!q || c.reference.toLowerCase().includes(q) || c.lignes.some(l => l.produit.toLowerCase().includes(q) || l.cip.includes(q)))
    && (!query.debut || c.date >= query.debut) && (!query.fin || c.date <= query.fin));
  const page = Math.max(1, parseInt(query.page) || 1);
  return rep(200, { periode: { debut: query.debut || jourMoins(183), fin: query.fin || jourMoins(0) }, total: filtre.length, page, pages: Math.max(1, Math.ceil(filtre.length / 20)), limite: false,
    commandes: filtre.slice((page - 1) * 20, page * 20).map(resume), en_attente: page === 1 && !q && mode !== "vide" && (etat === "toutes" || etat === "en_cours") ? EN_ATTENTE() : [] });
}
