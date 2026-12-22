import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { contexte, json, reseau } from "./test-demo-fonction.mjs";
import * as jeu from "../src/demo/jeu.js";
import { codeProduit } from "../src/natif/code-lu.js";
import { RE_CIP } from "../src/notifications/regles.js";
const source = p => readFileSync(new URL(p, import.meta.url), "utf8");
const normal = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const textes = o => typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(textes) : [];
const texte = normal(textes(jeu).join("\n"));
assert.equal(jeu.PRODUITS.length, 40);
assert.equal(new Set(jeu.PRODUITS.map(p => p.cip)).size, 40);
assert(!/\bimport\b/.test(source("../src/demo/jeu.js").replace(/\/\/[^\n]*/g, "")));
for (const p of jeu.PRODUITS) {
  assert.match(p.cip, /^2\d{12}$/); assert(!p.cip.startsWith("3400"));
  const somme = [...p.cip].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0);
  assert.equal(somme % 10, 0, p.cip);
  assert.equal(p.marque, "Exemple & Cie"); assert.equal(p.image_url, null);
  assert(Number.isInteger(p.pn) && p.pn > 0);
  assert(jeu.RUBRIQUES_DEMO.includes(p.section));
}
// liste produite par scripts/gen-cips.js (vide tant que le catalogue vient de la base : le contrôle utile est « aucun code en 3400 »)
const fichierCips = new URL("../netlify/functions/cips.js", import.meta.url);
if (existsSync(fichierCips)) {
  const contenu = readFileSync(fichierCips, "utf8");
  for (const p of jeu.PRODUITS) assert(!contenu.includes(p.cip));
} else console.log("netlify/functions/cips.js absent : comparaison impossible.");
// Les rubriques sont extraites du littéral SECTION_META, sans importer App.jsx ni son catalogue.
const app = source("../src/App.jsx"), meta = /const SECTION_META = \{([\s\S]*?)\n\};/.exec(app);
assert(meta);
const labels = [...meta[1].matchAll(/label:\s*"([^"]+)"/g)].map(m => normal(m[1]));
assert(labels.length >= 10);
for (const label of labels) assert(!texte.includes(label), `Rubrique réelle : ${label}`);
for (const mot of ["dentifrice", "lavant", "bebe", "clair", "ride", "fine", "zigzag", "mg", "comprime", "gelule", "sirop", "vaccin", "ordonnance", "traitement", "soulage", "guerit", "antiseptique", "pansement",
  "thermometre", "test", "masque", "preservatif", "lentilles", "complement alimentaire", "medicament", "dispositif medical", "antibacterien", "cicatris", "douleur"]) {
  assert(!new RegExp(`(?:^|[^a-z])${mot}(?:s|e|es)?(?:[^a-z]|$)`).test(texte), mot);
}
assert(!RE_CIP.test(jeu.OFFICINE.cip));
// _relais.js importe des accès réels : on recopie le contrôle, et vérifie qu'il existe toujours dans sa source.
const RE_CIP_RELAIS = /^\d{7}$/;
assert(source("../netlify/functions/_relais.js").includes('if (!/^\\d{7}$/.test(cip)) return { ok: false, code: "cip", error: "commande sans CIP de pharmacie" }'));
assert(!RE_CIP_RELAIS.test(jeu.OFFICINE.cip));
const c = contexte(), codes = new Set();
for (const brut of jeu.CODES_EXEMPLE) {
  const cip = codeProduit(brut); assert(cip); codes.add(cip);
  const d = json(await c.appel("odoo-catalog", "GET", {}, { q: cip }));
  assert.equal(d.products.length, 1); assert.equal(d.products[0].cip, cip);
  assert.equal(json(await c.appel("odoo-catalog", "GET", {}, { q: brut })).products[0].cip, cip);
}
assert.equal(codes.size, 3);
for (const q of ["brosse à dents", "brosses à dents", "brosse a dents", "gel de douche", "gant de toilette", "trousse de toilette",
  "crème pour les mains", "lait pour le corps", "baume à lèvres", "brosse à cheveux", "savon", "shampooing"]) {
  assert(json(await c.appel("odoo-catalog", "GET", {}, { q })).products.length > 0, q);
}
const petits = jeu.PRODUITS.filter(p => p.rubrique === "Coin des petits");
assert.equal(petits.length, 8);
for (const p of petits) assert(/— (Cape de bain|Serviette|Trousse de toilette|Gant de toilette|Brosse à cheveux|Peigne|Bavoir|Pochette) /.test(p.name), p.name);

assert.equal(json(await c.appel("odoo-catalog", "GET", {}, { q: "2999999999999" })).products.length, 0);
assert(jeu.PRODUITS.some(p => !p.in_stock));
assert(jeu.MENUS.some(m => m.products.some(p => p.price_tiers?.length >= 2)));
assert(app.includes('withPhotos: !!ps.withPhotos && (ps.products || []).some(pr => pr.image_url)'));
assert(source("../src/components/accueil/resolution.js").includes('null : boîte générée'));
assert.equal(reseau, 0);
console.log("demo-catalogue : 40 articles, EAN, textes, rubriques, CIP et trois lectures OK");
