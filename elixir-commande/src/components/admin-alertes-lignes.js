// Rapport local des demandes reçues : aucune récupération supplémentaire.
export const LIBELLES_STOCK = {
  pret: "En stock", sans_prix: "En stock, prix manquant", rupture: "Rupture", absent: "Absent du catalogue Odoo",
};
export const etatStock = (p) => p?.pret ? "pret" : p?.en_stock ? "sans_prix" : p?.connu ? "rupture" : "absent";
const tableau = (v) => Array.isArray(v) ? v : [];
export function lignesAlertes(produits) {
  return tableau(produits).flatMap(p => {
    if (!p || !p.cip) return [];
    return tableau(p.pharmacies).flatMap(x => {
      const pharmacieCip = x?.pharmacy_cip ?? x?.cip;
      if (!pharmacieCip) return [];
      return [{ cle: `${pharmacieCip}|${p.cip}`, produit: p, pharmacie: x,
        pharmacieNom: x.nom ?? null, pharmacieCip, produitNom: p.nom ?? null,
        cip: p.cip, cipServi: p.cip_servi, depuis: x.depuis, etat: etatStock(p), prix: p.prix }];
    });
  });
}
const normaliser = (v) => String(v ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
export function filtrerLignes(lignes, texte) {
  const mots = normaliser(texte).split(/\s+/).filter(Boolean);
  return tableau(lignes).filter(l => {
    const contenu = [l.pharmacieNom, l.pharmacieCip, l.produitNom, l.cip].map(normaliser).join(" ");
    return mots.every(mot => contenu.includes(mot));
  });
}
const comparerNom = (a, b) => a == null ? (b == null ? 0 : 1) : b == null ? -1 : String(a).localeCompare(String(b), "fr", { numeric: true, sensitivity: "base" });   // « Pharmacie 2 » avant « Pharmacie 10 »
const date = (v) => Number.isFinite(Date.parse(v)) ? Date.parse(v) : Infinity;
const ordreStock = { pret: 0, sans_prix: 1, rupture: 2, absent: 3 };
export function trierLignes(lignes, tri) {
  return [...tableau(lignes)].sort((a, b) => {
    const produit = () => comparerNom(a.produitNom, b.produitNom);
    const pharmacie = () => comparerNom(a.pharmacieNom, b.pharmacieNom);
    if (tri === "date") return date(a.depuis) - date(b.depuis) || 0;
    if (tri === "stock") return ordreStock[a.etat] - ordreStock[b.etat] || produit();
    if (tri === "produit") return produit() || pharmacie();
    return pharmacie() || produit();
  });
}
export function resumeLignes(lignes) {
  const ls = tableau(lignes);
  return { lignes: ls.length, pharmacies: new Set(ls.map(l => l.pharmacieCip)).size, produits: new Set(ls.map(l => l.cip)).size };
}
export function cipsAttendus(lignes) {
  const cips = new Map();
  for (const l of tableau(lignes)) {
    if (!cips.has(l.cip)) cips.set(l.cip, new Set());
    cips.get(l.cip).add(l.pharmacieCip);
  }
  return [...cips].map(([cip, pharmacies]) => ({ cip, qty: pharmacies.size }));
}
const cellule = (v, numerique = false) => {
  let s = String(v ?? "");
  if (!numerique && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const dateFr = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric" });
export function csvLignes(lignes, maintenant = Date.now()) {
  const tete = "Pharmacie;CIP pharmacie;Produit;CIP produit;Demandée le;Jours d'attente;État du stock;Prix net HT";
  return [tete, ...tableau(lignes).map(l => {
    const debut = date(l.depuis);
    const valide = Number.isFinite(debut);
    return [l.pharmacieNom, l.pharmacieCip, l.produitNom, l.cip,
      valide ? dateFr.format(debut) : "", valide ? Math.max(0, Math.floor((maintenant - debut) / 86400e3)) : "",
      LIBELLES_STOCK[l.etat], Number.isFinite(Number(l.prix)) && l.prix != null ? Number(l.prix).toFixed(2).replace(".", ",") : ""]
      // CIP compris : celui du produit vient de la demande de la pharmacie (un vrai CIP ne commence jamais par = + - @)
      .map((v, i) => cellule(v, i === 5 || i === 7)).join(";");
  })].join("\r\n");
}
