// Jeu inventé, sans import ni lecture du navigateur, du serveur ou de l'horloge.
export const VERSION_JEU = 1;
export const OFFICINE = Object.freeze({ name: "Pharmacie de démonstration", cip: "DEMO01", ville: "Ville d'exemple" });
export const MARQUE = "Exemple & Cie";
export const RUBRIQUES_DEMO = Object.freeze(["promo_demo_toilette", "promo_demo_visage", "promo_demo_petits", "promo_demo_sourire", "promo_demo_accessoires"]);
const rayons = [
  ["demo_toilette", "Atelier toilette", ["Savon Nuage de papier", "Gel de douche Ruban bleu", "Shampooing Confetti", "Lait pour le corps Étoffe", "Crème pour les mains Origami", "Bain moussant Pointillé", "Savon liquide Filigrane", "Gommage pour le corps Mosaïque"]],
  ["demo_visage", "Carnet du visage", ["Crème pour le visage Carnet carré", "Lait démaquillant Papier lune", "Gel pour le visage Ruban violet", "Huile démaquillante Encre rose", "Lotion pour le visage Motif étoilé", "Baume à lèvres Croquis", "Mousse pour le visage Trait léger", "Gommage pour le visage Petit carré"]],
  ["demo_petits", "Coin des petits", ["Cape de bain Petit pli", "Serviette Mini nuage", "Trousse de toilette Petit ruban", "Gant de toilette Carré tissé", "Brosse à cheveux Petit pompon", "Peigne Mini boucle", "Bavoir Petit dessin", "Pochette Mini pois"]],
  ["demo_sourire", "Rituel du sourire", ["Brosse à dents Chevron bleu", "Brosse à dents Chevron rose", "Gobelet Virgule verte", "Support de brosse à dents Virgule orange", "Gobelet de toilette Carré bleu", "Étui à brosse à dents Petit tube", "Brosse à dents Pli violet", "Étui à brosse à dents Virgule mauve"]],
  ["demo_accessoires", "Objets du quotidien", ["Trousse de toilette Grand pli", "Peigne Ligne courbe", "Brosse à cheveux Boucle ronde", "Miroir de poche Petit cercle", "Porte-savon Carré creux", "Gant de toilette Grand pois", "Serviette pour les mains Ruban gris", "Bandeau pour les cheveux Nœud léger"]],
];
function ean(n) {
  const base = `20000000${String(n).padStart(4, "0")}`;
  const somme = [...base].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return base + (10 - somme % 10) % 10;
}
export const PRODUITS = rayons.flatMap(([id, rubrique, noms], r) => noms.map((nom, i) => {
  const n = r * 8 + i + 1, cip = ean(n), pn = [6, 8, 10, 12][i % 4];
  const available = n % 9 === 0 ? 0 : [4, 12, 36, 80][i % 4];
  return { cip, barcode: cip, name: `${MARQUE} — ${nom}`, marque: MARQUE, rubrique, section: `promo_${id}`,
    active: true, pv: pn, pn, pct: 0, remise_eur: 0, colis: 1, image_url: null,
    price_tiers: r === 0 ? [{ min_qty: 6, price: pn - 1, pct: Math.round(100 / pn) }, { min_qty: 12, price: pn - 2, pct: Math.round(200 / pn) }] : null,
    list_price: pn, discounted_price: pn, discount_pct: 0, in_stock: available > 0, available };
}));
export const MENUS = rayons.map(([id, name]) => ({ id, name, active: true, description: "Articles inventés pour le compte de relecture", products: PRODUITS.filter(p => p.section === `promo_${id}`) }));
export const AFFICHAGE = { customSections: [], labels: {}, subtitles: {}, icons: {}, accueil: { masque: false } };
export const COMMANDES_EXEMPLE = [1, 2, 4, 6, 9, 13, 19, 25].map((jours_avant, i) => ({
  id: `DEMO-${String(i + 1).padStart(3, "0")}`, jours_avant,
  statut: ["en_cours", "sorties", "facturees", "partiellement_servies"][i % 4],
  lignes: [[PRODUITS[i * 3].cip, 2 + i], [PRODUITS[i * 3 + 1].cip, 3]],
}));
export const CODES_EXEMPLE = [PRODUITS[0].cip, PRODUITS[10].cip, `]d2010${PRODUITS[20].cip}1728123110DEMO`];
export const SUGGESTIONS = PRODUITS.slice(1, 7).map(p => ({ cip: p.cip, name: p.name, section: p.section, pn: p.pn,
  suggested_qty: 6, avg_interval_days: 21, days_since_last: 22, should_reorder: true, confidence: 0.8, order_count: 4 }));
export const OFFRES = PRODUITS.filter(p => p.in_stock).slice(0, 6).map((p, i) => ({
  cip: p.cip, nom: p.name, nom_court: p.name, nom_panier: p.name, image_url: null,
  boite: { marque: MARQUE, dosage: null, forme: p.rubrique, labo: null },
  pv: p.pv, pn: p.pn, pct: p.pct, remise_eur: 0, price_tiers: p.price_tiers,
  regle_qte: { step: 1, min: 1, multiple: 1, libelle: null }, lot: { qte: 1, pu: p.pn, total: p.pn },
  stock: { en_stock: true, niveau: "ok" }, menu: { key: p.section, label: p.rubrique },
  popularite: null, famille: p.name.slice(MARQUE.length + 3), labo: MARQUE, tendance_pct: 0, nouveau: false,
  serie_15j: [0.2, 0.4, 0.3, 0.5, 0.6, 0.4, 0.5, 0.3, 0.6, 0.7, 0.5, 0.6, 0.8, 0.7, 1], variantes: [], rang: i + 1,
}));
