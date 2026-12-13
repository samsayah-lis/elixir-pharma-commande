// Moteur pur : seul l'index préparé appartient à l'appelant, les caches vivent le temps d'une recherche.
export function normaliser(texte) {
  return String(texte ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/œ/g, 'oe').replace(/(?<!\d)[.,]|[.,](?!\d)/g, ' ')
    .replace(/[^\p{L}\d%µ.,]/gu, ' ').replace(/\s+/g, ' ').trim();
}

const unites = {
  kg: ['masse', 1000000], g: ['masse', 1000], mg: ['masse', 1],
  'µg': ['masse', .001], mcg: ['masse', .001], microgramme: ['masse', .001], microgrammes: ['masse', .001],
  l: ['volume', 1000], cl: ['volume', 10], ml: ['volume', 1],
  '%': ['pourcent', 1], ui: ['ui', 1],
};
const nombre = '\\d+(?: \\d{3}(?!\\d))*(?:[.,]\\d+)?';
const unite = '(?:microgrammes?|mcg|µg|kg|mg|cl|ml|ui|g|l|%)(?![a-zµ])';
const conditionnements = new Set(['b', 'fl', 'eff', 'effv', 'plq', 'boite']);

export function decouper(texte) {
  // Garder les barres jusqu'à l'analyse permet de transmettre l'unité de 500/150MG.
  const source = String(texte ?? '').replace(/u\s*\.\s*i\s*\./gi, 'ui');
  const normalise = source.split('/').map(normaliser).join('/');
  const motif = new RegExp(`${nombre}(?:\\s*/\\s*${nombre})*\\s*${unite}|(?<!\\d)\\d{7,14}(?!\\d)|${nombre}|[\\p{L}µ]+|%`, 'gu');
  const jetons = [];
  let precedent = '', avantPrecedent = '';
  for (const match of normalise.matchAll(motif)) {
    const texte = match[0].trim();
    const suffixe = texte.match(new RegExp(`(${unite})$`, 'u'));
    if (/^\d{7,14}$/.test(texte)) jetons.push({ type: 'code', texte });
    else if (suffixe && /^\d/.test(texte)) {
      const [grandeur, facteur] = unites[suffixe[1]];
      for (const partie of texte.slice(0, suffixe.index).split('/')) {
        const ecrite = Number(partie.replace(/ /g, '').replace(',', '.'));
        jetons.push({ type: 'dosage', texte: partie.trim() + suffixe[1], grandeur, valeur: ecrite * facteur, ecrite });
      }
    } else if (/^\d/.test(texte) && !conditionnements.has(precedent) && !(precedent === 'de' && avantPrecedent === 'boite')) {
      jetons.push({ type: 'nombre', texte, valeur: Number(texte.replace(/ /g, '').replace(',', '.')) });
    } else jetons.push({ type: 'mot', texte });
    avantPrecedent = precedent;
    precedent = texte;
  }
  return jetons;
}

export function preparer(produit) {
  const jetons = decouper(produit.name);
  return { produit, jetons, mots: new Set(jetons.filter(j => j.type === 'mot').map(j => j.texte)),
    dosages: jetons.filter(j => j.type === 'dosage'), nombres: jetons.filter(j => j.type === 'nombre') };
}

// Damerau-Levenshtein complet (une lettre peut participer à plusieurs éditions).
export function distanceEdition(a, b, max = Math.max(a.length, b.length)) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const infini = a.length + b.length;
  const lignes = Array.from({ length: a.length + 2 }, () => new Array(b.length + 2).fill(infini));
  for (let i = 0; i <= a.length; i++) lignes[i + 1][1] = i;
  for (let j = 0; j <= b.length; j++) lignes[1][j + 1] = j;
  const dernier = new Map();
  for (let i = 1; i <= a.length; i++) {
    let colonne = 0, minimum = i;
    for (let j = 1; j <= b.length; j++) {
      const precedent = dernier.get(b[j - 1]) || 0, ancienneColonne = colonne;
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      if (!cout) colonne = j;
      const valeur = Math.min(lignes[i][j] + cout, lignes[i + 1][j] + 1, lignes[i][j + 1] + 1,
        lignes[precedent][ancienneColonne] + i - precedent - 1 + 1 + j - ancienneColonne - 1);
      lignes[i + 1][j + 1] = valeur;
      minimum = Math.min(minimum, valeur);
    }
    if (minimum > max) return max + 1;
    dernier.set(a[i - 1], i);
  }
  return Math.min(lignes[a.length + 1][b.length + 1], max + 1);
}

const egal = (a, b) => Math.abs(a - b) <= 1e-6;
// CIP7 (ancien code à 7 chiffres) : il est contenu dans le CIP13 « 34009 + CIP7 + clé »
const cip7 = (cip) => (/^34009\d{8}$/.test(cip || '') ? cip.slice(5, 12) : null);
function comparerMot(saisie, mot, approche) {
  if (mot === saisie) return 100;
  if (saisie.length >= 2 && mot.startsWith(saisie)) return 60;
  if (saisie.length >= 3 && mot.includes(saisie)) return 25;
  if (!approche || saisie.length < 4 || !/^\p{L}+$/u.test(saisie)) return 0;
  const max = saisie.length >= 8 ? 2 : 1;
  if (mot.length < saisie.length - max) return 0;
  // Une faute initiale ou une transposition initiale reste possible.
  if (saisie[0] !== mot[0] && saisie[0] !== mot[1] && saisie[1] !== mot[0] && saisie[1] !== mot[1]) return 0;
  return distanceEdition(saisie, mot.slice(0, saisie.length), max) <= max ||
    (Math.abs(saisie.length - mot.length) <= max && distanceEdition(saisie, mot, max) <= max) ? 15 : 0;
}

// approche : tolère une faute de frappe par mot. Jamais au premier passage : un nom seulement voisin (deux médicaments
// aux noms proches) ne doit pas se glisser parmi des résultats exacts.
function classer(index, jetons, stockSeul, approche = false) {
  const caches = jetons.map(() => new Map());
  const premier = jetons.find(j => j.type === 'mot')?.texte;
  const resultats = [];
  for (const entree of index) {
    if (stockSeul && !entree.produit.in_stock) continue;
    let score = 0, accepte = true;
    const correspondances = [];
    for (let i = 0; i < jetons.length; i++) {
      const jeton = jetons[i];
      let meilleur = 0, motTrouve;
      if (jeton.type === 'dosage') {
        if (entree.dosages.some(d => d.grandeur === jeton.grandeur && egal(d.valeur, jeton.valeur))) meilleur = 100;
      } else if (jeton.type === 'nombre') {
        if (entree.nombres.some(n => egal(n.valeur, jeton.valeur)) || entree.dosages.some(d =>
          egal(d.ecrite, jeton.valeur) || (d.grandeur === 'masse' && egal(d.valeur, jeton.valeur)))) meilleur = 100;
      } else if (jeton.type === 'code') {
        if (entree.produit.cip === jeton.texte || entree.produit.barcode === jeton.texte) meilleur = 100;
      } else {
        for (const mot of entree.mots) {
          let points = caches[i].get(mot);
          if (points === undefined) { points = comparerMot(jeton.texte, mot, approche); caches[i].set(mot, points); }
          if (points > meilleur) { meilleur = points; motTrouve = mot; }
          if (meilleur === 100) break;
        }
      }
      if (!meilleur) { accepte = false; break; }
      correspondances.push({ score: meilleur, mot: motTrouve });
      score += meilleur;
    }
    if (!accepte) continue;
    const debut = entree.mots.values().next().value;
    if (premier && debut && (premier === debut || (premier.length >= 2 && debut.startsWith(premier)))) score += 30;
    if (entree.produit.in_stock) score += 10;
    resultats.push({ produit: entree.produit, score, correspondances });
  }
  return resultats.sort((a, b) => b.score - a.score || Number(!!b.produit.in_stock) - Number(!!a.produit.in_stock) ||
    a.produit.name.length - b.produit.name.length || a.produit.name.localeCompare(b.produit.name, 'fr'));
}

function corriger(jetons, resultats, saisie) {
  if (!resultats.length) return undefined;
  const remplacements = new Map();
  jetons.forEach((jeton, i) => {
    if (jeton.type !== 'mot' || !resultats.every(r => r.correspondances[i].score === 15)) return;
    const frequences = new Map();
    for (const r of resultats) {
      const mot = r.correspondances[i].mot;
      frequences.set(mot, (frequences.get(mot) || 0) + 1);
    }
    const choix = [...frequences].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))[0][0];
    remplacements.set(jeton.texte, choix);
  });
  if (!remplacements.size) return undefined;
  // Conserver unités, séparateurs et conditionnements de la saisie originale.
  return saisie.replace(/\p{L}+/gu, mot => remplacements.get(normaliser(mot)) ?? mot);
}

export function chercher(index, saisie, { limite = 100, stockSeul = false } = {}) {
  saisie = String(saisie ?? '');
  // Douchette sur le Datamatrix d'une boîte : « 01 » + code à 14 chiffres (0 + CIP13), puis péremption, lot… → le CIP13
  const lu = saisie.replace(/\s/g, '').match(/^(?:\][A-Za-z]\d)?01(\d{14})[0-9A-Za-z]{2,}$/);
  if (lu) saisie = lu[1].replace(/^0/, '');
  const normalise = normaliser(saisie);
  if (normalise.replace(/[^\p{L}\d]/gu, '').length < 2) return { produits: [], total: 0 };
  const jetons = decouper(saisie);
  if (!jetons.length) return { produits: [], total: 0 };
  const couper = produits => ({ produits: produits.slice(0, Math.max(0, limite)), total: produits.length });
  const codesSeuls = jetons.every(j => j.type === 'code');
  if (codesSeuls && jetons.length >= 2) {
    const codes = [...new Set(jetons.slice(0, 200).map(j => j.texte))];
    const parCode = new Map();
    for (const { produit } of index) {
      if (stockSeul && !produit.in_stock) continue;
      for (const code of new Set([produit.cip, produit.barcode, cip7(produit.cip)])) {
        if (!code) continue;
        if (!parCode.has(code)) parCode.set(code, []);
        parCode.get(code).push(produit);
      }
    }
    const produits = [], vus = new Set(), introuvables = [];
    for (const code of codes) {
      if (!parCode.has(code)) introuvables.push(code);
      for (const produit of parCode.get(code) || []) {
        // Le CIP est l'identité catalogue ; le barcode peut désigner le même produit.
        const identite = produit.cip || produit.barcode;
        if (!vus.has(identite)) { vus.add(identite); produits.push(produit); }
      }
    }
    return { ...couper(produits), introuvables };
  }
  if ((codesSeuls && jetons.length === 1) || /^\d[\d\s.,;/-]*$/.test(saisie.trim())) {
    const prefixe = saisie.replace(/\D/g, '');
    if (prefixe.length < 2) return { produits: [], total: 0 };
    return couper(index.filter(e => (!stockSeul || e.produit.in_stock) &&
      ([e.produit.cip, e.produit.barcode].some(c => c?.startsWith(prefixe)) || (prefixe.length === 7 && cip7(e.produit.cip) === prefixe)))
      .map(e => e.produit).sort((a, b) => a.name.localeCompare(b.name, 'fr')));
  }
  // Quatre passages, du plus strict au plus large ; on s'arrête au premier qui trouve :
  //   1. tous les jetons, mots exacts ;  2. tous les jetons, faute de frappe tolérée ;
  //   3. sans dosage ni nombre (note « autres_dosages ») ;  4. idem, faute de frappe tolérée.
  const sansDosage = jetons.filter(j => !['dosage', 'nombre'].includes(j.type));
  const repli = sansDosage.length && sansDosage.length < jetons.length && sansDosage.some(j => j.type === 'mot');
  let actifs = jetons, note, approche = false;
  let resultats = classer(index, jetons, stockSeul);
  if (!resultats.length) { resultats = classer(index, jetons, stockSeul, true); approche = resultats.length > 0; }
  if (!resultats.length && repli) {
    actifs = sansDosage;
    resultats = classer(index, actifs, stockSeul);
    if (!resultats.length) { resultats = classer(index, actifs, stockSeul, true); approche = resultats.length > 0; }
    if (resultats.length) note = 'autres_dosages';
  }
  const correction = approche ? corriger(actifs, resultats.slice(0, Math.max(0, limite)), saisie) : undefined;
  if (correction) {
    // La correction explicite retrouve aussi les correspondances incluses (CODOLIPRANE).
    const corriges = decouper(correction).filter(j => !note || !['dosage', 'nombre'].includes(j.type));
    const exacts = classer(index, corriges, stockSeul);
    if (exacts.length) resultats = exacts;
  }
  return { ...couper(resultats.map(r => r.produit)), ...(note ? { note } : {}), ...(correction ? { correction } : {}),
    ...(approche ? { approche: true } : {}) };
}
