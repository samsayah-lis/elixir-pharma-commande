// Choix du pharmacien entre cartes et lignes (Zineb, 13/12/2026) : proposé seulement dans les menus affichés en cartes
// par défaut ; un menu en lignes par défaut reste en lignes, sans alternative. Le choix (clé « vue_produits » du poste)
// vaut pour tous les menus en cartes.
export const vueLue = v => (v === "lignes" ? "lignes" : "cartes");
export const enCartes = (cartesParDefaut, vue) => !!cartesParDefaut && vueLue(vue) !== "lignes";
