// node scripts/test-vue-produits.mjs — choix cartes / lignes des menus affichés en cartes par défaut
import { readFileSync } from "node:fs";
import { vueLue, enCartes } from "../src/vue-produits.js";
let ok = 0, ko = 0;
const eq = (nom, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`✗ ${nom} → ${JSON.stringify(a)} attendu ${JSON.stringify(b)}`); } };
eq("valeur absente : cartes", vueLue(null), "cartes");
eq("valeur inconnue : cartes", vueLue("tableau"), "cartes");
eq("lignes", vueLue("lignes"), "lignes");
eq("menu en cartes, pas de choix : cartes", enCartes(true, null), true);
eq("menu en cartes, choix lignes : lignes", enCartes(true, "lignes"), false);
eq("menu en cartes, choix cartes : cartes", enCartes(true, "cartes"), true);
eq("menu en lignes par défaut : jamais en cartes", [enCartes(false, null), enCartes(false, "cartes"), enCartes(false, "lignes")], [false, false, false]);
const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
eq("App : le sélecteur n'est rendu que pour un menu en cartes par défaut", /\{cartesParDefaut && <div role="group" aria-label="Affichage des produits"/.test(app), true);
eq("App : la grille suit le choix", /const isGridSection = enCartes\(cartesParDefaut, vueProduits\);/.test(app), true);
console.log(`${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);
