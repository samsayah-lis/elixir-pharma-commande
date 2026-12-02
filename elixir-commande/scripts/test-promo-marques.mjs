// Hors ligne : données synthétiques, rendu React côté serveur, aucun accès au catalogue.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { transformWithEsbuild } from 'vite';
import { estBestSeller, cleLabo, labosDuMenu, commandesLabo, libellesLabo, trierLabos } from '../src/labo-menu.js';
import { T } from '../src/theme.js';
let ok = 0;
function test(nom, fn) { fn(); ok++; console.log(`✓ ${nom}`); }
const products = [
  { name: 'Z sérum', labo: 'Éclat', detail: 'Hydratation <douce>' },
  { name: 'B crème', labo: 'Beauty' },
  { name: 'A sérum', labo: ' ECLAT ' },
  { name: 'Sans marque' },
  { name: 'A crème', labo: 'Beauty' },
];
const [cles, labos] = labosDuMenu(products);
test('2 marques normalisées : commandes Marque et compteurs', () => {
  assert.equal(commandesLabo(true, labos.length), true);
  assert.deepEqual(labos.map(l => [l.cle, l.n]), [['beauty', 2], ['eclat', 2]]);
  assert.deepEqual(libellesLabo(true), { nom: 'Marque', tous: 'Toutes les marques', absent: 'Marque non renseignée', ordre: 'Ordre du menu', pluriel: 'Marques' });
});
test('0 ou 1 marque : aucune commande promo (accents, casse, espaces ignorés)', () => {
  for (const ps of [[], [{}], [products[0], products[2], products[3]]]) assert.equal(commandesLabo(true, labosDuMenu(ps)[1].length), false);
  assert.equal(cleLabo(' Éclat  Paris '), 'eclat paris');
});
test('OTC : commandes dès un labo, libellés inchangés', () => {
  assert.equal(commandesLabo(false, 1), true);
  assert.deepEqual(libellesLabo(false), { nom: 'Laboratoire', tous: 'Tous les laboratoires', absent: 'Laboratoire non renseigné', ordre: 'A–Z', pluriel: 'Laboratoires' });
});
test('tri promo stable, inconnus en dernier, objets et tableau source conservés', () => {
  const avant = [...products], tries = trierLabos(products, labos, cles, true);
  assert.deepEqual(tries.map(p => products.indexOf(p)), [1, 4, 0, 2, 3]);
  tries.forEach(p => assert.strictEqual(p, products[products.indexOf(p)]));
  assert.deepEqual(products, avant);
  assert.deepEqual(trierLabos([products[2], products[4]], labos, cles, true), [products[4], products[2]]);
});
test('OTC : noms triés dans chaque laboratoire', () => {
  assert.deepEqual(trierLabos(products, labos, cles, false).map(p => products.indexOf(p)), [4, 1, 2, 0, 3]);
});
const src = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const composant = src.slice(src.indexOf('function DetailProduit('), src.indexOf('// Remise affichée'));
const { code } = await transformWithEsbuild(composant, 'detail.jsx', { loader: 'jsx', jsx: 'transform' });
const Detail = new Function('React', 'T', `${code}; return DetailProduit;`)(React, T);
test('detail : rendu discret, texte échappé, retour à la ligne possible', () => {
  const html = renderToStaticMarkup(React.createElement(Detail, { produit: products[0] }));
  assert.match(html, /font-size:12px/);
  assert.match(html, /white-space:normal/);
  assert.match(html, /Hydratation &lt;douce&gt;/);
  assert.ok(html.includes(`color:${T.inkSoft}`));
});
test('detail absent, vide ou espaces : aucun élément ajouté', () => {
  for (const detail of [undefined, null, '', '  ']) assert.equal(renderToStaticMarkup(React.createElement(Detail, { produit: { detail } })), '');
});
test('detail raccordé à la grille et aux tableaux mobile et promo', () => {
  for (const [de, fin] of [['{gridWithPhoto.length > 0 && (', '{gridWithoutPhoto.length > 0 && ('], ['/* ── VUE MOBILE', '/* chiffres tabulaires'], ['{cat.isPromo && <>', '{/* Qty input']]) {
    const bloc = src.slice(src.indexOf(de), src.indexOf(fin, src.indexOf(de)));
    assert.match(bloc, /<DetailProduit produit=\{p\} \/>/);
  }
});
// Vérifie aussi le branchement des choix indépendants, du défaut et de l'adresse dans App.
test('promo : défaut Marque, tri=menu, adresse labo, replaceState et historique raccordés', () => {
  assert.match(src, /choixPromos\[activeTab\]\?\.tri !== false/);
  assert.match(src, /triMenu \? "" : "menu"/);
  assert.match(src, /u.searchParams.set\("labo", laboAdresse\)/);
  assert.match(src, /u.searchParams.delete\("labo"\)/);
  assert.match(src, /window.history.replaceState\(window.history.state, "", url\)/);
  assert.match(src, /setChoixPromos\(prev => .*tri: p.get\("tri"\) !== "menu", labo: p.get\("labo"\)/);
  assert.match(src, /cat\?\.isPromo \? configLoaded : !productsLoading/);
});
// Exécuter le bloc réel de sélection/adresse avec des hooks synchrones : pas de navigateur ni réseau.
function selection({ promo = true, ps = products, choix = {}, charge = true, search = '', remise = false, favoris = false, bestSeller = false } = {}) {
  const effets = [], changements = [], ecouteurs = {};
  const menu = promo ? 'promo_test' : 'otc';
  const location = new URL(`https://exemple.test/?menu=${menu}&tri=menu&labo=inconnue`);
  const contexte = {
    LABO_SECTIONS: ['otc'], activeTab: menu, cat: { isPromo: promo, products: ps, sansStock: true },
    useMemo: fn => fn(), useCallback: fn => fn, useEffect: fn => effets.push(fn),
    estBestSeller, labosDuMenu, commandesLabo, libellesLabo, cleLabo, trierLabos,
    choixPromos: { [menu]: choix }, filtreLabo: '', triLabo: false,
    setChoixPromos: fn => changements.push(fn({ [menu]: choix })), setFiltreLabo: () => {}, setTriLabo: () => {},
    configLoaded: charge, productsLoading: !charge, search, filterRemise: remise, filterBestSeller: bestSeller,
    showFavOnly: favoris, favorites: new Set(['2']), filterStock: 'all', stockData: {},
    window: { location, history: { state: null, replaceState: (_s, _t, url) => { location.href = new URL(url, location).href; } },
      addEventListener: (evt, fn) => { ecouteurs[evt] = fn; }, removeEventListener: () => {} },
  };
  const bloc = src.slice(src.indexOf('  const laboActif ='), src.indexOf('  // Split grille/tableau'));
  const resultat = new Function(...Object.keys(contexte), `${bloc}; return { filteredProducts, modeLabo, commandesMarque, nombreBestSellers, bestSellerActif };`)(...Object.values(contexte));
  effets.forEach(fn => fn());
  return { ...resultat, location, changements, ecouteurs };
}
test('intégration : défaut promo, ordre du menu et OTC A–Z', () => {
  assert.deepEqual(selection().filteredProducts, [products[1], products[4], products[0], products[2], products[3]]);
  const menu = selection({ choix: { tri: false } });
  assert.deepEqual(menu.filteredProducts, products);
  assert.equal(menu.modeLabo, false);
  assert.equal(menu.location.searchParams.get('tri'), 'menu');
  assert.equal(selection({ promo: false }).modeLabo, false);
  assert.equal(selection({ ps: [products[0], products[2]] }).commandesMarque, false);
});
test('intégration : filtre normalisé, adresse, marque inconnue et chargement', () => {
  const marque = selection({ choix: { labo: 'ECLAT' } });
  assert.deepEqual(marque.filteredProducts, [products[0], products[2]]);
  assert.equal(marque.location.searchParams.get('labo'), 'Éclat');
  assert.equal(marque.location.searchParams.has('tri'), false);
  const inconnu = selection({ choix: { labo: 'inconnue' } });
  assert.equal(inconnu.location.searchParams.has('labo'), false);
  assert.equal(inconnu.changements[0].promo_test.labo, '');
  const attente = selection({ ps: [], charge: false, choix: { labo: 'Beauty' } });
  assert.equal(attente.location.searchParams.get('labo'), 'Beauty');
  assert.equal(attente.changements.length, 0);
});
test('intégration : filtres avant regroupement et retour historique', () => {
  const ps = products.map((p, i) => ({ ...p, cip: String(i), pct: i === 2 ? 10 : 0 }));
  assert.deepEqual(selection({ ps, search: 'sérum', remise: true, favoris: true }).filteredProducts, [ps[2]]);
  const historique = selection();
  historique.location.search = '?menu=promo_autre&tri=menu&labo=Beauty';
  historique.ecouteurs.popstate();
  assert.deepEqual(historique.changements.at(-1).promo_autre, { tri: false, labo: 'Beauty' });
});
// 02/12/2026 — Demande de Zineb : variantes de note et filtre dans le bloc réel d’App.
for (const [note, attendu] of [['Best-seller', true], ['BEST SELLER', true], ['Bestseller', true], ['  Best-seller  ', true], ['Nouveauté · best seller', true], ['Précommande · colis de 6', false], ['Nouveauté', false], ['Produit sous quota', false], [undefined, false]]) {
  test(`best-seller : ${note ?? 'note absente'}`, () => assert.equal(estBestSeller({ note }), attendu));
}
test('best-sellers : total du menu, filtrage avant marques et cumul des filtres', () => {
  const ps = products.map((p, i) => ({ ...p, cip: String(i), pct: i === 2 ? 10 : 0, note: [0, 2, 4].includes(i) ? 'Best-seller' : '' }));
  const resultat = selection({ ps, bestSeller: true });
  assert.equal(resultat.nombreBestSellers, 3);
  assert.deepEqual(resultat.filteredProducts, [ps[4], ps[0], ps[2]]);
  assert.deepEqual(selection({ ps, bestSeller: false }).filteredProducts, [ps[1], ps[4], ps[0], ps[2], ps[3]]);
  const cumul = selection({ ps, bestSeller: true, search: 'sérum', remise: true, favoris: true, choix: { labo: 'ECLAT' } });
  assert.equal(cumul.nombreBestSellers, 3);
  assert.deepEqual(cumul.filteredProducts, [ps[2]]);
});
test('best-sellers : choix actif sans effet dans un menu sans best-seller', () => {
  const resultat = selection({ bestSeller: true });
  assert.equal(resultat.nombreBestSellers, 0);
  assert.equal(resultat.bestSellerActif, false);
  assert.deepEqual(resultat.filteredProducts, selection().filteredProducts);
  assert.equal(selection({ ps: [], bestSeller: true }).bestSellerActif, false);
});
const pastille = src.slice(src.indexOf('{nombreBestSellers > 0 && <button'), src.indexOf('</button>}', src.indexOf('{nombreBestSellers > 0 && <button')) + '</button>}'.length);
const { code: codePastille } = await transformWithEsbuild(`function Pastille({ nombreBestSellers, bestSellerActif }) { return <>${pastille}</>; }`, 'pastille.jsx', { loader: 'jsx', jsx: 'transform' });
const Pastille = new Function('React', 'Icone', 'filtreStyle', `${codePastille}; return Pastille;`)(React, ({ nom }) => React.createElement('svg', { 'data-icone': nom }), {});
test('best-sellers : pastille conditionnelle rendue avec compteur et aria-pressed', () => {
  // Le rendu du JSX réel vérifie aussi l’absence de pastille quand le menu n’en contient pas.
  for (const [nombreBestSellers, bestSellerActif] of [[3, true], [3, false], [0, false]]) {
    const html = renderToStaticMarkup(React.createElement(Pastille, { nombreBestSellers, bestSellerActif }));
    if (!nombreBestSellers) assert.equal(html, '');
    else {
      assert.match(html, /Best-sellers uniquement/);
      assert.match(html, /\(3\)/);
      assert.ok(html.includes(`aria-pressed="${bestSellerActif}"`));
      assert.match(html, /data-icone="flamme"/);
    }
  }
});
console.log(`${ok} OK, 0 échec(s)`);
