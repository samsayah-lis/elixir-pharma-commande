import { DEMO } from "./demo/actif.js";
// Liens externes du groupe « Outils » (demande de Zineb, 13/12/2026) : le logiciel d'étiquettes, et le catalogue PDF
// dont l'adresse est collée dans l'admin (Affichage → display_config.liens.cataloguePdf). Sans adresse https valable,
// pas de lien « Catalogue PDF ». Chaque lien : [libellé, adresse, icône].
export const adresseLien = u => (typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u.trim()) ? u.trim() : null);
export const liensOutils = dc => DEMO ? [] : [
  ["Étiquettes promo", "https://etiquettes.expepharma.com", "etiquette"],
  ...(adresseLien(dc?.liens?.cataloguePdf) ? [["Catalogue PDF", adresseLien(dc.liens.cataloguePdf), "document"]] : []),
];
