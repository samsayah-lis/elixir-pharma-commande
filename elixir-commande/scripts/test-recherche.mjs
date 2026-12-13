// Hors ligne : node scripts/test-recherche.mjs
import { performance } from 'node:perf_hooks';
import { normaliser, decouper, preparer, distanceEdition, chercher } from '../netlify/functions/_recherche.js';
let ok = 0, ko = 0;
function eq(label, obtenu, attendu) {
  if (JSON.stringify(obtenu) === JSON.stringify(attendu)) ok++;
  else { ko++; console.log('✗', label, '→', obtenu, 'attendu', attendu); }
}
const noms = [
  'CODOLIPRANE 500 mg/30 mg (paracétamol, codéine), comprimés (B/16)',
  'CODOLIPRANE Adulte 400 mg/20 mg (codéine, paracétamol), comprimés sécables (B/16)',
  'DOLIPRANE 1 000 mg (paracétamol), comprimés (B/8)',
  'DOLIPRANE 1 000 mg (paracétamol), comprimés effervescents sécables (B/8)',
  'DOLIPRANE 1000 mg (paracétamol), gélules (B/8)',
  'DOLIPRANE 100 mg (paracétamol), suppositoires sécables (B/10)',
  'DOLIPRANE 500 mg (paracétamol), comprimés (B/16)',
  'DOLIPRANE 2,4 % Susp buv Fl/100ml',
  'DOLIPRANE Adulte 1 000 mg (paracétamol), suppositoires (B/8)',
  'DOLIPRANELIQUIZ 1000MG 8 STICKS',
  'DOLIPRANETABS 1000MG CPR PESE PLQ/8',
  'DOLIPRANETABS 500 MG, Boite de 16 comprimés pelliculés FR',
  'DOLIPRANEVIT C 500/150MG CPR EFF16',
  'DOLITABS DOLIPRANE ORO 500MG CPR OROD B/12',
  'DAFALGAN 1G CPR EFFV B/8',
  'VENTOLINE 100 µg/dose, suspension pour inhalation (Fl/200 doses)',
  'BISEPTINE 0,25/0,025 PULV 100ML',
  'UVEDOSE 100 000 UI, solution buvable en ampoule',
];
const produits = noms.map((name, i) => ({ cip: String(3400900000011 + i * 17), barcode: String(3700000000000 + i), name, in_stock: i % 3 !== 0 }));
const index = produits.map(preparer);
const resultat = (saisie, options) => chercher(index, saisie, options);
const ids = (saisie, options) => resultat(saisie, options).produits.map(p => produits.indexOf(p)).sort((a, b) => a - b);
const dosages = texte => decouper(texte).filter(j => j.type === 'dosage').map(j => [j.grandeur, j.valeur]);
eq('normalisation', normaliser('  ŒUF Éà-Ç! (µg) 2,4 2.4 a,b c.d % '), 'oeuf ea c µg 2,4 2.4 a b c d %');
eq('NFD', normaliser('e\u0301'), 'e');
for (const texte of ['1g', '1 g', '1000 mg', '1 000 mg', '1000MG']) eq(texte, dosages(texte), [['masse', 1000]]);
for (const [texte, attendu] of [['1kg', 1000000], ['100 µg', .1], ['100 mcg', .1], ['100 microgrammes', .1], ['100 microgramme', .1]]) eq(texte, dosages(texte), [['masse', attendu]]);
for (const [texte, attendu] of [['1l', 1000], ['2cl', 20], ['3ml', 3]]) eq(texte, dosages(texte), [['volume', attendu]]);
eq('unité partagée', dosages('500/150MG'), [['masse', 500], ['masse', 150]]);
eq('unités séparées', dosages('500 mg/30 mg'), [['masse', 500], ['masse', 30]]);
eq('UI ponctuée', dosages('100 000 u.i.'), [['ui', 100000]]);
eq('décimales sans unité', decouper('2,4').map(j => [j.type, j.valeur]), [['nombre', 2.4]]);
eq('milliers sans unité', decouper('1 000').map(j => [j.type, j.valeur]), [['nombre', 1000]]);
for (const texte of ['B/16', 'Fl/200', 'EFF16', 'PLQ/8']) eq('conditionnement ' + texte, decouper(texte).every(j => j.type === 'mot'), true);
eq('préparation référence', index[0].produit === produits[0], true);
eq('préparation set', index[0].mots.has('paracetamol'), true);
eq('code 7 chiffres', decouper('1234567')[0].type, 'code');
eq('code 14 chiffres', decouper('12345678901234')[0].type, 'code');
const tous = Array.from({ length: 14 }, (_, i) => i), mille = [2, 3, 4, 8, 9, 10];
eq('tous les doliprane', ids('doliprane'), tous);
const classes = resultat('doliprane').produits.map(p => produits.indexOf(p));
eq('CODOLIPRANE en dernier', Math.min(classes.indexOf(0), classes.indexOf(1)) > Math.max(...tous.slice(2).map(i => classes.indexOf(i))), true);
for (const saisie of ['doliprane 1g', 'doliprane 1 g', 'doliprane 1000 mg', 'doliprane 1 000 mg', 'doliprane 1000mg', 'doliprane 1000', '1000 mg doliprane']) eq(saisie, ids(saisie), mille);
eq('500 mg seulement', ids('doliprane 500'), [0, 6, 11, 12, 13]);
eq('faute transposition', ids('doliparne'), tous);
eq('correction annoncée', resultat('doliparne').correction, 'doliprane');
eq('exact sans correction', resultat('doliprane').correction, undefined);
eq('accents ignorés', ids('paracetamol'), [0, 1, 2, 3, 4, 5, 6, 8]);
for (const saisie of ['codeine paracetamol', 'paracetamol codeine']) eq(saisie, ids(saisie), [0, 1]);
eq('dafalgan équivalence', ids('dafalgan 1000 mg'), [14]);
for (const saisie of ['ventoline 100 µg', 'ventoline 100 mcg', 'ventoline 0,1 mg']) eq(saisie, ids(saisie), [15]);
for (const saisie of ['uvedose 100000 ui', 'uvedose 100 000 UI', 'uvedose 100000 u.i.']) eq(saisie, ids(saisie), [17]);
for (const saisie of ['doliprane 2,4 %', 'doliprane 2.4%']) eq(saisie, ids(saisie), [7]);
eq('repli signalé', resultat('doliprane 750 mg').note, 'autres_dosages');
eq('repli sur mêmes mots', ids('doliprane 750 mg'), tous);
eq('conditionnement exclu des nombres', index[0].nombres.some(n => n.valeur === 16), false);
eq('conditionnement numérique provoque repli', resultat('doliprane 16').note, 'autres_dosages');
eq('conditionnement explicite comme mots', ids('doliprane B/16'), [0, 1, 6]);
eq('pas de substitution générique', ids('dafalgan paracetamol'), []);
eq('dosage strict', ids('100 mg'), [5]);
eq('dosage absent sans repli', resultat('750 mg'), { produits: [], total: 0 });
const inconnu = '9999999999999';
for (const separateur of [' ', ',', ';']) {
  const r = resultat([produits[4].cip, inconnu, produits[2].barcode, produits[4].barcode].join(separateur));
  eq('codes ordre sans doublon ' + separateur, r.produits, [produits[4], produits[2]]);
  eq('code absent ' + separateur, r.introuvables, [inconnu]);
}
eq('préfixe code', ids('34009000000'), [0, 1, 2, 3, 4, 5]);
eq('code unique', ids(produits[4].cip), [4]);
eq('préfixe court', resultat('34').total, produits.length);
eq('stock seul', ids('doliprane', { stockSeul: true }), tous.filter(i => produits[i].in_stock));
eq('limite', resultat('doliprane', { limite: 2 }).produits.length, 2);
eq('total avant coupe', resultat('doliprane', { limite: 2 }).total, 14);
eq('limite zéro', resultat('doliprane', { limite: 0 }).produits, []);
for (const saisie of ['', ' ', 'a', '.', '%', 'a!']) eq('saisie courte ' + saisie, resultat(saisie), { produits: [], total: 0 });
for (const [a, b, max, attendu] of [['ab', 'ba', 1, 1], ['chat', 'chats', 1, 1], ['chat', 'cat', 1, 1], ['chat', 'chut', 1, 1], ['CA', 'ABC', 2, 2], ['', 'abc', 1, 2], ['abc', 'xyz', 1, 2], ['abc', 'abc', 0, 0], ['abc', '', 3, 3]]) eq(`distance ${a}/${b}`, distanceEdition(a, b, max), attendu);
const speciaux = ['DOLIPRANE 1G', 'DOLIPRANE 500MG', 'AUTRE 1000ML', 'DOLIPRANE 1G DOLIPARNE'].map((name, i) => preparer({ name, cip: String(1000000 + i), in_stock: false }));
eq('nombre valeur écrite', chercher(speciaux, 'doliprane 1').total, 2);
eq('autre grandeur signalée', chercher(speciaux, 'autre 1000 mg').note, 'autres_dosages');
eq('exact empêche correction unanime', chercher(speciaux, 'doliparne').correction, undefined);
eq('correction conserve dosage', resultat('doliparne 1 g').correction, 'doliprane 1 g');
eq('correction avec dosage précise', ids('doliparne 1 g'), mille);
const copie = JSON.stringify(index.map(e => e.jetons));
resultat('doliparne 750 mg');
eq('index inchangé', JSON.stringify(index.map(e => e.jetons)), copie);
const codesNombreux = Array.from({ length: 201 }, (_, i) => String(8000000000000 + i));
eq('200 codes maximum', resultat(codesNombreux.join(';')).introuvables.length, 200);
eq('codes stock seul', resultat(`${produits[0].cip};${produits[1].cip}`, { stockSeul: true }).produits, [produits[1]]);
eq('nombre long sans fragmentation en codes', decouper('123456789012345').map(j => j.type), ['nombre']);
eq('grande masse avec unité explicite', dosages('1000000 mg'), [['masse', 1000000]]);
eq('conditionnement Boite de', decouper('Boite de 16').map(j => j.type), ['mot', 'mot', 'mot']);
const tri = [
  { name: 'ALPHABET', in_stock: true },
  { name: 'ALPHA ZZZ', in_stock: false },
  { name: 'ALPHA B', in_stock: true },
  { name: 'ALPHA A', in_stock: true },
  { name: 'ALPHA', in_stock: true },
  { name: 'ZZZ ALPHA', in_stock: true },
].map((p, i) => preparer({ ...p, cip: String(1000000 + i) }));
eq('score, stock, longueur et alphabet', chercher(tri, 'alpha').produits.map(p => p.name),
  ['ALPHA', 'ALPHA A', 'ALPHA B', 'ALPHA ZZZ', 'ZZZ ALPHA', 'ALPHABET']);
eq('ET logique sans correspondance', ids('doliprane introuvable'), []);
eq('correction et repli explicites', resultat('doliparne 750 mg').note, 'autres_dosages');
eq('unités incompatibles sans repli seul', resultat('100 ui').total, 0);
eq('tolérance de dosage', chercher([preparer({ name: 'TEST 0.1000005 mg' })], 'test 0.1 mg').note, undefined);
eq('tolérance dépassée signalée', chercher([preparer({ name: 'TEST 0.10001 mg' })], 'test 0.1 mg').note, 'autres_dosages');
eq('codes limite et total', resultat(`${produits[1].cip};${produits[2].cip}`, { limite: 1 }).total, 2);
eq('codes limite appliquée', resultat(`${produits[1].cip};${produits[2].cip}`, { limite: 1 }).produits, [produits[1]]);
// Vocabulaire unique compris : le cache ne suffit pas à lui seul.
const bases = ['AMOXICILLINE', 'IBUPROFENE', 'DICLOFENAC', 'DORZOLAMIDE', 'DOPAMINE', 'DEXERYL', 'DOLIPRANE', 'DAFALGAN', 'VENTOLINE', 'UVEDOSE'];
function lettres(n) { let mot = ''; do { mot = String.fromCharCode(97 + n % 26) + mot; n = Math.floor(n / 26); } while (n); return mot; }
const grand = Array.from({ length: 30000 }, (_, i) => preparer({
  cip: String(3400000000000 + i), barcode: String(3700000000000 + i), in_stock: i % 2 === 0,
  name: `${bases[i % bases.length]} ${[100, 500, 1000][Math.floor(i / 10) % 3]}MG ${['comprimés', 'gélules', 'solution'][i % 3]} laboratoire${lettres(i)} B/16`,
}));
for (const saisie of ['doliprane 1g', 'doliparne']) {
  const debut = performance.now(), r = chercher(grand, saisie), duree = performance.now() - debut;
  console.log(`Performance ${JSON.stringify(saisie)} : ${duree.toFixed(1)} ms (${r.total} résultats)`);
  eq('performance ' + saisie, duree < 150, true);
  eq('résultats performance ' + saisie, r.total, saisie.includes('1g') ? 1000 : 3000);
}
// ── Ajouts du chef : noms voisins, douchette, message ──
{
  const voisins = ['LAMICTAL 100 mg, comprimés dispersibles (B/30)', 'LAMISIL 250 mg, comprimés (B/28)', 'LAMISILATE 1 % crème',
    'PREVISCAN 20 mg, comprimés (B/30)', 'PREVISCAL 500 mg cpr B/60'].map((name, i) => preparer({ cip: String(3400911111110 + i), barcode: '', name, in_stock: true }));
  const noms2 = (q) => chercher(voisins, q).produits.map(p => p.name.split(' ')[0]);
  eq('nom exact : jamais le nom voisin (previscan)', noms2('previscan'), ['PREVISCAN']);
  eq('nom exact : jamais le nom voisin (previscal)', noms2('previscal'), ['PREVISCAL']);
  eq('début de nom : les seuls qui commencent ainsi', noms2('lamis').sort(), ['LAMISIL', 'LAMISILATE']);
  const faute = chercher(voisins, 'lamcital');
  eq('faute de frappe : seulement quand rien d’exact', [faute.produits.map(p => p.name.split(' ')[0]), faute.correction, faute.approche], [['LAMICTAL'], 'lamictal', true]);
  eq('recherche exacte : pas de drapeau « approche »', chercher(voisins, 'lamictal').approche, undefined);
  eq('dosage absent + faute : autres dosages signalés', [chercher(voisins, 'lamcital 25 mg').note, chercher(voisins, 'lamcital 25 mg').produits.length], ['autres_dosages', 1]);
  eq('dosage seul inconnu : rien (pas de repli sans mot)', chercher(voisins, '750 mg').produits.length, 0);
  // douchette : Datamatrix « 01 » + 0 + CIP13 + péremption (17) + lot (10)
  eq('douchette : Datamatrix → CIP13', chercher(voisins, '010340091111111217270131102A45B').produits.map(p => p.cip), ['3400911111112']);
  eq('douchette : préfixe de symbologie ]d2', chercher(voisins, ']d2010340091111111217270131102A45B').produits.map(p => p.cip), ['3400911111112']);
  eq('douchette : CIP13 seul', chercher(voisins, '3400911111113').produits.map(p => p.cip), ['3400911111113']);
  // CIP7 : contenu dans le CIP13 (34009 + CIP7 + clé)
  const sept = ['3400935955838', '3400941533969', '3760000000017'].map((cip, n) => preparer({ cip, barcode: '', name: `PRODUIT ${'ABC'[n]} 10 mg`, in_stock: true }));
  eq('CIP7 seul → le produit', chercher(sept, '3595583').produits.map(p => p.cip), ['3400935955838']);
  eq('CIP7 et CIP13 collés ensemble', chercher(sept, '4153396 3400935955838 9999999').produits.map(p => p.cip), ['3400941533969', '3400935955838']);
  eq('CIP7 inconnu listé parmi les introuvables', chercher(sept, '4153396 9999999').introuvables, ['9999999']);
  eq('un code EAN hors 34009 n’a pas de CIP7', chercher(sept, '0000000').produits.length, 0);
  const { messageRecherche } = await import('../netlify/functions/odoo-catalog.js');
  eq('message : autre dosage', /dosage/.test(messageRecherche({ note: 'autres_dosages', correction: 'x' })), true);
  eq('message : correction', messageRecherche({ correction: 'doliprane', approche: true }), 'Résultats pour « doliprane ».');
  eq('message : codes introuvables', messageRecherche({ introuvables: ['3400900000001', '3400900000002'] }), '2 codes introuvables : 3400900000001, 3400900000002');
  eq('message : rien à dire', messageRecherche({ produits: [] }), null);
}
console.log(`\n${ok} OK, ${ko} KO`);
process.exitCode = ko ? 1 : 0;
