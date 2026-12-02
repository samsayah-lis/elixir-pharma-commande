// 02/12/2026 — Zineb : contrôles hors ligne du PVC et de l'absence de données pro.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformWithEsbuild } from 'vite';
import * as fonctions from '../src/vue-client.js';
import * as labos from '../src/labo-menu.js';
import { T, R, ui } from '../src/theme.js';
const { pvcDe, typeDe, nomSansMarque, avecVueClient } = fonctions;
let ok = 0;
function test(nom, fn) { fn(); ok++; console.log(`✓ ${nom}`); }
for (const [detail, prix, type] of [
  ['Huile nettoyante purifiante · PVC 25,00 €', '25,00 €', 'Huile nettoyante purifiante'],
  ['Masque tissu hydratant · PVC 40-50 €', '40 à 50 €', 'Masque tissu hydratant'],
  ['Masque tissu hydratant · PVC 4-5 €', '4 à 5 €', 'Masque tissu hydratant'],
  ['Sérum · PVC\u00a0:\u202f12,90\u00a0€', '12,90 €', 'Sérum'],
  ['Soin · PVC 9 €', '9 €', 'Soin'],
  ['Crème régénérante au PDRN', null, 'Crème régénérante au PDRN'],
  ['Masque de nuit lèvres', null, 'Masque de nuit lèvres'],
  [undefined, null, ''],
]) test(`PVC/type : ${detail}`, () => { assert.equal(pvcDe({ detail }), prix); assert.equal(typeDe({ detail }), type); });
for (const [name, labo, attendu] of [['Anua – Huile 200 ml', 'Anua', 'Huile 200 ml'], ['ECLAT – Sérum', 'Éclat', 'Sérum'], ['Nom sans préfixe', 'Anua', 'Nom sans préfixe'], ['Autre – Soin', 'Anua', 'Autre – Soin']]) {
  test(`nom : ${name}`, () => assert.equal(nomSansMarque({ name, labo }), attendu));
}
const products = ['Huile · PVC 25,00 €', 'Masque · PVC 40-50 €', 'Crème régénérante au PDRN'].map((detail, i) => ({ id: i + 1, name: `Anua – Produit ${i}`, labo: 'Anua', detail, note: i === 0 ? 'Best-seller' : null, pn: 12.96, pv: 18.43, pct: 37, cip: '8809640735622', price_tiers: [{ label: 'dès 6', pn: 11.23 }] }));
test('détection réservée aux promos avec PVC', () => {
  assert.equal(avecVueClient({ isPromo: true, products }), true);
  for (const cat of [null, {}, { products }, { isPromo: true }, { isPromo: true, products: [products[2]] }]) assert.equal(avecVueClient(cat), false);
});
async function compiler(fichier, contexte) {
  const src = readFileSync(new URL(fichier, import.meta.url), 'utf8').replace(/^import .*;\n/gm, '').replace('export default function VueClient', 'function VueClient').replace('export function Lightbox', 'function Lightbox').replace('export default function ProductMedia', 'function ProductMedia');
  const { code } = await transformWithEsbuild(src, 'test.jsx', { loader: 'jsx', jsx: 'transform' });
  return new Function(...Object.keys(contexte), `${code}; return ${fichier.includes('VueClient') ? 'VueClient' : 'Lightbox'};`)(...Object.values(contexte));
}
const contexte = { React, ...React, T, R, ui, ...fonctions, ...labos, Icone: () => null, Lightbox: () => null };
const VueClient = await compiler('../src/components/VueClient.jsx', contexte);
test('rendu client : noms et PVC seulement, aucun champ professionnel', () => {
  const html = renderToStaticMarkup(React.createElement(VueClient, { cat: { label: 'Skincare Corée', subtitle: 'Prix dégressifs fournisseur SECRET', products }, onClose: () => {} }));
  for (const interdit of ['12,96', '12.96', '18,43', '18.43', '11,23', '11.23', '8809640735622', 'dès', 'HT', 'SECRET', 'dégressifs', 'panier']) assert.ok(!html.includes(interdit), interdit);
  // Les pourcentages CSS de mise en page ne sont pas des remises affichées.
  const texte = html.replace(/<[^>]*>/g, '');
  assert.ok(!texte.includes('%'));
  for (const texte of ['25,00 €', '40 à 50 €', 'Produit 0', 'Produit 1', 'Produit 2']) assert.ok(html.includes(texte));
  assert.equal((html.match(/<article/g) || []).length, 3);
  assert.equal((html.match(/>Prix de vente conseillé</g) || []).length, 2);
});
for (const [nom, etats, nombre] of [
  ['recherche nom', ['produit 1', '', false, null, {}], 1],
  ['recherche marque', ['ANUA', '', false, null, {}], 3],
  ['marque absente', ['', 'autre', false, null, {}], 0],
  ['best-sellers', ['', '', true, null, {}], 1],
  ['cumul des filtres', ['produit 1', 'anua', true, null, {}], 0],
]) {
  let i = 0;
  const Filtre = await compiler('../src/components/VueClient.jsx', { ...contexte, useState: () => [etats[i++], () => {}] });
  test(nom, () => {
    const html = renderToStaticMarkup(React.createElement(Filtre, { cat: { label: 'Skincare Corée', products }, onClose: () => {} }));
    assert.equal((html.match(/<article/g) || []).length, nombre);
    if (!nombre) assert.ok(html.includes('Aucun produit ne correspond'));
  });
}
const Lightbox = await compiler('../src/components/ProductMedia.jsx', contexte);
test('visionneuse : options absentes inchangées et légende du produit courant', () => {
  const props = { photos: [{ src: '/photo-a.jpg' }, { src: '/photo-b.jpg' }], index: 1, onClose: () => {}, onIndex: () => {} };
  const avant = renderToStaticMarkup(React.createElement(Lightbox, props));
  assert.ok(avant.includes('max-height:86vh'));
  assert.ok(!avant.includes('640px'));
  const apres = renderToStaticMarkup(React.createElement(Lightbox, { ...props, grand: true, legendes: ['Première', 'Anua · Soin · Prix de vente conseillé 25,00 €'] }));
  assert.ok(apres.includes('640px'));
  assert.ok(apres.includes('Anua · Soin · Prix de vente conseillé 25,00 €'));
  assert.ok(!apres.includes('Première'));
});
console.log(`${ok} OK, 0 échec(s)`);
