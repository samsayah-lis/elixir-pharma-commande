export function cleTexte(s) {
  return typeof s === "string" ? s.toLowerCase().normalize("NFD")
    .replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim() : "";
}

const singulier = mot => mot.length > 3 ? mot.replace(/[sx]$/, "") : mot;

// Damerau-Levenshtein : les transpositions voisines comptent pour une édition.
function distance(a, b) {
  const plafond = a.length + b.length;
  const d = Array.from({ length: a.length + 2 }, () => Array(b.length + 2).fill(0));
  const derniere = new Map();
  d[0][0] = plafond;
  for (let i = 0; i <= a.length; i++) { d[i + 1][0] = plafond; d[i + 1][1] = i; }
  for (let j = 0; j <= b.length; j++) { d[0][j + 1] = plafond; d[1][j + 1] = j; }
  for (let i = 1; i <= a.length; i++) {
    let colonne = 0;
    for (let j = 1; j <= b.length; j++) {
      const ligne = derniere.get(b[j - 1]) || 0;
      const precedente = colonne;
      const cout = a[i - 1] === b[j - 1] ? 0 : 1;
      if (!cout) colonne = j;
      d[i + 1][j + 1] = Math.min(d[i][j] + cout, d[i + 1][j] + 1, d[i][j + 1] + 1,
        d[ligne][precedente] + i - ligne - 1 + 1 + j - precedente - 1);
    }
    derniere.set(a[i - 1], i);
  }
  return d[a.length + 1][b.length + 1];
}

function proche(mot, texte) {
  if (mot.length < 5 || /^\p{N}+$/u.test(mot)) return false;
  const seuil = mot.length >= 7 ? 2 : 1;
  return [texte, ...[-1, 0, 1].map(delta => texte.slice(0, mot.length + delta))]
    .some(debut => Math.abs(mot.length - debut.length) <= seuil && distance(mot, debut) <= seuil);
}

export function cataloguesCorrespondants(catalogue, cles, requete, max = 4) {
  const texte = cleTexte(requete);
  if (texte.replace(/ /g, "").length < 2 || /^[\p{N} ]+$/u.test(texte)
    || !catalogue || typeof catalogue !== "object" || !Array.isArray(cles)) return [];
  const mots = texte.split(" ").map(singulier);
  const exacts = [], toleres = [];
  for (const cle of new Set(cles)) {
    if (typeof cle !== "string" || !Object.hasOwn(catalogue, cle)) continue;
    const menu = catalogue[cle];
    if (!menu || typeof menu !== "object") continue;
    const termes = `${cleTexte(menu.label)} ${cleTexte(menu.subtitle)}`.trim().split(/ +/).map(singulier);
    const manquants = mots.filter(mot => !termes.some(terme => terme.startsWith(mot)));
    if (!manquants.length) exacts.push(cle);
    else if (manquants.every(mot => termes.some(terme => proche(mot, terme)))) toleres.push(cle);
  }
  return [...exacts, ...toleres].slice(0, Math.max(0, Math.floor(max) || 0));
}
