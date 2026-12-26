// Apprentissage statistique du CRM (docs/crm-plans.md, § Modèles). Fonctions pures : aucun accès réseau,
// aucune dépendance, aucune donnée dans ce fichier. Les modèles sont de petites régressions logistiques
// régularisées, entraînées sur l'historique des factures, toujours évaluées HORS ÉCHANTILLON (apprentissage
// sur le passé, essai sur les mois suivants) et comparées à une règle simple. Un modèle qui ne bat pas sa
// règle de référence est marqué « non fiable » et l'appelant retombe sur la règle.

// ─── 1. Outils numériques ────────────────────────────────────────────────────────────────────────────
export const sigmoide = z => z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
export function mediane(l) {
  if (!l.length) return 0;
  const s = [...l].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function gardeEntrees({ entrees, refus_entrees = 0 }, nombre) {
  const nuits = entrees.slice(-30).filter(n => n !== null).slice(-7);
  const plafond = nuits.length < 7 ? Infinity : Math.max(30, 3 * mediane(nuits));
  return { plafond, refus: nombre > plafond && refus_entrees < 2 };
}
export function quantile(l, f) {
  if (!l.length) return 0;
  const s = [...l].sort((a, b) => a - b);
  return s[Math.floor(f * (s.length - 1))];
}
const fini = v => Number.isFinite(v) ? v : 0;

function resoudre(A, b) { // Gauss-Jordan avec pivot partiel ; A est symétrique définie positive (pénalité L2).
  const n = b.length, M = A.map((l, i) => [...l, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c] || 1e-12;
    for (let k = c; k <= n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map(l => l[n]);
}

// Régression logistique par moindres carrés repondérés (Newton), pénalité L2 hors constante.
// Renvoie un objet sérialisable en JSON : { poids: [constante, w1…], moyennes, ecarts }.
export function entrainerLogistique(X, y, { l2 = 5, iterations = 40 } = {}) {
  if (!X.length || X.length !== y.length) throw new Error("Jeu d'apprentissage vide ou incohérent.");
  const p = X[0].length, moyennes = new Array(p).fill(0), ecarts = new Array(p).fill(0);
  for (const x of X) for (let j = 0; j < p; j++) moyennes[j] += fini(x[j]);
  for (let j = 0; j < p; j++) moyennes[j] /= X.length;
  for (const x of X) for (let j = 0; j < p; j++) ecarts[j] += (fini(x[j]) - moyennes[j]) ** 2;
  for (let j = 0; j < p; j++) ecarts[j] = Math.sqrt(ecarts[j] / X.length) || 1;
  const Z = X.map(x => { const z = new Array(p + 1); z[0] = 1; for (let j = 0; j < p; j++) z[j + 1] = (fini(x[j]) - moyennes[j]) / ecarts[j]; return z; });
  const q = p + 1, w = new Array(q).fill(0);
  for (let it = 0; it < iterations; it++) {
    const g = new Array(q).fill(0), H = Array.from({ length: q }, () => new Array(q).fill(0));
    for (let i = 0; i < Z.length; i++) {
      const z = Z[i]; let s = 0;
      for (let j = 0; j < q; j++) s += w[j] * z[j];
      const mu = sigmoide(s), r = mu - y[i], v = Math.max(mu * (1 - mu), 1e-6);
      for (let j = 0; j < q; j++) { g[j] += r * z[j]; const zj = v * z[j]; for (let k = j; k < q; k++) H[j][k] += zj * z[k]; }
    }
    for (let j = 1; j < q; j++) { g[j] += l2 * w[j]; H[j][j] += l2; }
    for (let j = 0; j < q; j++) for (let k = 0; k < j; k++) H[j][k] = H[k][j];
    const d = resoudre(H, g); let pas = 0;
    for (let j = 0; j < q; j++) { w[j] -= d[j]; pas = Math.max(pas, Math.abs(d[j])); }
    if (!w.every(Number.isFinite)) throw new Error("Apprentissage divergent.");
    if (pas < 1e-7) break;
  }
  return { poids: w, moyennes, ecarts };
}
export function probabilite(modele, x) {
  let z = modele.poids[0];
  for (let j = 0; j < modele.moyennes.length; j++) z += modele.poids[j + 1] * (fini(x[j]) - modele.moyennes[j]) / modele.ecarts[j];
  return sigmoide(z);
}
// Contribution de chaque variable au score (en unités de logit), par rapport à une pharmacie moyenne.
export function contributions(modele, x) {
  return modele.moyennes.map((m, j) => modele.poids[j + 1] * (fini(x[j]) - m) / modele.ecarts[j]);
}
// Aire sous la courbe ROC, ex æquo au rang moyen. NaN s'il manque une des deux classes.
export function auc(scores, y) {
  const o = scores.map((s, i) => [s, y[i]]).sort((a, b) => a[0] - b[0]);
  let somme = 0, pos = 0, i = 0;
  while (i < o.length) {
    let j = i; while (j < o.length && o[j][0] === o[i][0]) j++;
    const rang = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) if (o[k][1]) { somme += rang; pos++; }
    i = j;
  }
  const neg = o.length - pos;
  return pos && neg ? (somme - pos * (pos + 1) / 2) / (pos * neg) : NaN;
}
// Part des cas positifs retrouvés en ne regardant que la part « part » la mieux notée (0,05 = 5 %).
export function rappelTete(scores, y, part) {
  const k = Math.max(1, Math.round(scores.length * part)), pos = y.filter(Boolean).length;
  if (!pos) return NaN;
  return scores.map((s, i) => [s, y[i]]).sort((a, b) => b[0] - a[0]).slice(0, k).filter(v => v[1]).length / pos;
}

// ─── 2. Calendrier et séries par pharmacie ───────────────────────────────────────────────────────────
const ORIGINE = Date.UTC(2024, 0, 1);
export const jourIndex = date => Math.round((Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`) - ORIGINE) / 864e5);
export const dateDe = j => new Date(ORIGINE + j * 864e5).toISOString().slice(0, 10);
const moisDe = j => dateDe(j).slice(0, 7);

// Famille d'une ligne de facture. « courant » = hors boîtes à 1 000 € et plus et hors frais : une boîte très
// chère achetée une fois ne doit ni créer ni masquer une tendance.
export const MOTIF_GLP1 = /mounjaro|ozempic|wegovy|victoza|trulicity|saxenda|rybelsus|byetta|bydureon|foundayo|xultophy/i;
export const MOTIF_FRAIS = /frais de gestion|frais de port|frais de livraison|transport/i;
export function classerLigne({ nom = "", prixUnitaire = 0, tva21 = false }) {
  const frais = MOTIF_FRAIS.test(nom), glp = !frais && MOTIF_GLP1.test(nom), pu = Math.abs(prixUnitaire);
  return { frais, glp, tresCher: !frais && pu >= 1000, cher: !frais && !glp && tva21 && pu >= 150 };
}
// Colonnes d'un jour de série.
export const J = 0, CA = 1, COURANT = 2, CHERS = 3, GLP = 4, FOND = 5, LIGNES = 6, AVOIRS = 7;

// lignes : itérable de { id, produit, date, quantite, montant (HT signé), classe (classerLigne) }.
// Renvoie { series: Map(id → jours triés), achats: Map(id → Map(mois → Map(produit → quantité))) }.
export function construireSeries(lignes) {
  const parJour = new Map(), achats = new Map();
  for (const l of lignes) {
    if (!l.id || !l.date) continue;
    const j = jourIndex(l.date), c = l.classe || {}, m = fini(l.montant);
    let jours = parJour.get(l.id); if (!jours) parJour.set(l.id, jours = new Map());
    let v = jours.get(j); if (!v) jours.set(j, v = [j, 0, 0, 0, 0, 0, 0, 0]);
    v[CA] += m; if (!c.tresCher && !c.frais) v[COURANT] += m; if (c.cher) v[CHERS] += m; if (c.glp) v[GLP] += m;
    if (!c.cher && !c.glp && !c.frais) v[FOND] += m; v[LIGNES]++; if (m < 0) v[AVOIRS]++;
    if (!c.frais && l.produit) {
      const mois = String(l.date).slice(0, 7);
      let a = achats.get(l.id); if (!a) achats.set(l.id, a = new Map());
      let mm = a.get(mois); if (!mm) a.set(mois, mm = new Map());
      mm.set(l.produit, (mm.get(l.produit) || 0) + (m >= 0 ? Math.abs(fini(l.quantite)) : -Math.abs(fini(l.quantite))));
    }
  }
  const series = new Map();
  for (const [id, jours] of parJour) series.set(id, [...jours.values()].sort((a, b) => a[J] - b[J]));
  return { series, achats };
}
const entre = (serie, a, b) => serie.filter(v => v[J] > a && v[J] <= b); // jours de ]a ; b]
const somme = (l, k) => l.reduce((s, v) => s + v[k], 0);
const factures = l => l.filter(v => v[CA] > 0);

// ─── 3. Risque de silence et signal de baisse ────────────────────────────────────────────────────────
export const NOMS_RISQUE = ["recence", "recence_sur_rythme", "tendance_jours", "tendance_ca", "niveau_ca", "irregularite", "anciennete",
  "semaines_vides", "jours_factures", "plus_long_silence", "part_glp1", "part_fond_de_rayon", "tendance_lignes", "lignes_par_jour", "avoirs", "taux_de_service"];
export const VARIANTES_RISQUE = { base: 10, riche: 16 }; // nombre de variables gardées
// Une pharmacie est « à surveiller » à la date t si elle est établie (≥ 56 jours, ≥ 4 jours facturés en tout),
// active (≥ 3 jours facturés sur 90 jours) et pas déjà silencieuse (dernière facture ≤ 30 jours).
// service : quantité acceptée / quantité demandée du mois (0 à 1) ; 0,9 par défaut si inconnue.
export function traitsRisque(serie, t, { service = 0.9 } = {}) {
  const pos = factures(serie.filter(v => v[J] <= t));
  if (pos.length < 4) return null;
  const anciennete = t - pos[0][J];
  if (anciennete < 56) return null;
  const l90 = entre(pos, t - 90, t);
  if (l90.length < 3) return null;
  const recence = t - pos.at(-1)[J];
  if (recence > 30) return null;
  const ecarts = []; for (let i = 1; i < l90.length; i++) ecarts.push(l90[i][J] - l90[i - 1][J]);
  const rythme = Math.max(1, mediane(ecarts)), l28 = entre(pos, t - 28, t), l56 = entre(pos, t - 84, t - 28);
  const nj = l28.length, njAvant = l56.length / 2, ca = somme(l28, COURANT), caAvant = somme(l56, COURANT) / 2;
  const hebdo = []; for (let k = 0; k < 13; k++) hebdo.push(somme(entre(pos, t - 7 * (k + 1), t - 7 * k), COURANT));
  const moy = hebdo.reduce((a, b) => a + b, 0) / 13, cv = moy > 0 ? Math.sqrt(hebdo.reduce((a, b) => a + (b - moy) ** 2, 0) / 13) / moy : 0;
  const total = somme(l90, CA), lignes = somme(l28, LIGNES), lignesAvant = somme(l56, LIGNES) / 2;
  const x = [Math.log1p(recence), Math.log(recence / rythme + 0.1), Math.log((nj + 0.5) / (njAvant + 0.5)), Math.log((ca + 50) / (caAvant + 50)),
    Math.log1p(Math.max(somme(l90, COURANT), 0)), cv, Math.log1p(anciennete / 7), hebdo.slice(0, 4).filter(v => v <= 0).length, Math.log1p(nj),
    Math.log1p(Math.max(...ecarts, recence)), total > 0 ? somme(l90, GLP) / total : 0, total > 0 ? somme(l90, FOND) / total : 0,
    Math.log((lignes + 1) / (lignesAvant + 1)), Math.log1p(lignes / Math.max(nj, 1)), Math.log1p(somme(l90, AVOIRS)), fini(service)];
  return { x, recence, rythme, reference: total / 3, referenceCourant: somme(l90, COURANT) / 3, regle: Math.log(recence / rythme + 0.1) };
}
// 1 si aucune facture positive dans les « horizon » jours qui suivent t ; null si le recul manque.
export function etiquetteSilence(serie, t, fin, horizon = 45) {
  if (t + horizon > fin) return null;
  for (const v of serie) if (v[J] > t && v[J] <= t + horizon && v[CA] > 0) return 0;
  return 1;
}
// CA courant mensuel moyen des « horizon » jours qui suivent t (pour le signal de baisse et la croissance).
export function caSuivant(serie, t, fin, horizon) {
  if (t + horizon > fin) return null;
  return somme(entre(serie, t, t + horizon), COURANT) * 30 / horizon;
}

// ─── 4. Pharmacies prometteuses ──────────────────────────────────────────────────────────────────────
export const NOMS_CROISSANCE = ["anciennete", "jours_factures", "tendance_jours", "niveau_ca", "tendance_ca", "references", "fond_de_rayon", "specialites_cheres",
  "glp1", "taux_de_service", "lignes_demandees", "lignes_site", "lignes_par_jour", "ecart_semblables", "ecart_fond_semblables"];
// État d'une pharmacie active à la date t (≥ 45 jours d'ancienneté, ≥ 2 jours facturés sur 30 jours).
// ctx : { references (produits distincts sur 2 mois), service, lignesDemandees, lignesSite } — 0 si inconnu.
export function etatCroissance(serie, t, ctx = {}) {
  const pos = factures(serie.filter(v => v[J] <= t));
  if (pos.length < 4 || t - pos[0][J] < 45) return null;
  const passe = serie.filter(v => v[J] <= t), l30 = entre(passe, t - 30, t), l60 = entre(passe, t - 90, t - 30), l90 = entre(passe, t - 90, t);
  const jf = factures(l30).length; if (jf < 2) return null;
  const jfAvant = factures(l60).length / 2, courant = somme(l30, COURANT), courantAvant = somme(l60, COURANT) / 2;
  const fond = somme(l30, FOND), chers = somme(l30, CHERS), glp = somme(l30, GLP), anciennete = t - pos[0][J];
  return { courant, fond, chers, glp, jf, anciennete, reference: somme(l90, COURANT) / 3,
    x: [Math.log1p(anciennete / 30), Math.log1p(jf), Math.log((jf + 1) / (jfAvant + 1)), Math.log1p(Math.max(courant, 0)), Math.log((courant + 200) / (courantAvant + 200)),
      Math.log1p(fini(ctx.references)), Math.log1p(Math.max(fond, 0)), Math.log1p(Math.max(chers, 0)), Math.log1p(Math.max(glp, 0)), fini(ctx.service ?? 0.9),
      Math.log1p(fini(ctx.lignesDemandees)), Math.log1p(fini(ctx.lignesSite)), somme(l30, LIGNES) / Math.max(jf, 1)] };
}
// Potentiel par comparaison : pour chaque pharmacie, 3e quartile du fond de rayon et du CA courant des k
// pharmacies les plus proches par achats de spécialités chères, de GLP-1 et par ancienneté. Complète x.
export function ajouterEcartsSemblables(etats, k = 25) {
  if (etats.length < 2) { for (const e of etats) { e.potentiel = e.courant; e.ecart = 0; e.potentielFond = e.fond; e.ecartFond = 0; e.x = [...e.x.slice(0, 13), 0, 0]; } return etats; }
  const A = etats.map(e => [Math.log1p(Math.max(e.chers, 0)), Math.log1p(Math.max(e.glp, 0)), Math.log1p(e.anciennete / 30)]);
  const Z = [0, 1, 2].map(c => { const col = A.map(a => a[c]), m = col.reduce((a, b) => a + b, 0) / col.length, s = Math.sqrt(col.reduce((a, b) => a + (b - m) ** 2, 0) / col.length) || 1; return col.map(v => (v - m) / s); });
  etats.forEach((e, i) => {
    const d = [];
    for (let j = 0; j < etats.length; j++) if (j !== i) d.push([Math.hypot(Z[0][j] - Z[0][i], Z[1][j] - Z[1][i], Z[2][j] - Z[2][i]), j]);
    const proches = d.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, k).map(v => etats[v[1]]);
    e.potentielFond = quantile(proches.map(v => v.fond), 0.75); e.ecartFond = Math.max(0, e.potentielFond - e.fond);
    e.potentiel = quantile(proches.map(v => v.courant), 0.75); e.ecart = Math.max(0, e.potentiel - e.courant);
    e.x = [...e.x.slice(0, 13), Math.log1p(e.ecart), Math.log1p(e.ecartFond)];
  });
  return etats;
}

// ─── 5. Démarrage d'une nouvelle pharmacie ───────────────────────────────────────────────────────────
export const NOMS_DEMARRAGE = ["jours_factures", "niveau_ca", "lignes", "recommande", "fond_de_rayon", "glp1", "specialites_cheres", "taux_de_service", "lignes_demandees"];
// Variables lues sur les « fenetre » premiers jours (21 par défaut) après la première facture.
export function traitsDemarrage(serie, { fenetre = 21, service = 0.9, lignesDemandees = 0 } = {}) {
  const pos = factures(serie); if (!pos.length) return null;
  const t0 = pos[0][J], debut = serie.filter(v => v[J] >= t0 && v[J] < t0 + fenetre), jf = factures(debut).length;
  const recommande = factures(serie.filter(v => v[J] >= t0 + 7 && v[J] < t0 + fenetre)).length > 0 ? 1 : 0;
  return { t0, jf, courant: somme(debut, COURANT), x: [Math.log1p(jf), Math.log1p(Math.max(somme(debut, COURANT), 0)), Math.log1p(somme(debut, LIGNES)), recommande,
    Math.log1p(Math.max(somme(debut, FOND), 0)), Math.log1p(Math.max(somme(debut, GLP), 0)), Math.log1p(Math.max(somme(debut, CHERS), 0)), fini(service), Math.log1p(fini(lignesDemandees))] };
}
// « Installée » : entre le 60e et le 90e jour, au moins « seuil » € courants et « jours » jours facturés.
export function etiquetteInstallee(serie, t0, fin, { seuil = 3000, jours = 6 } = {}) {
  if (t0 + 90 > fin) return null;
  const l = serie.filter(v => v[J] >= t0 + 60 && v[J] < t0 + 90);
  return somme(l, COURANT) >= seuil && factures(l).length >= jours ? 1 : 0;
}
// Chances qu'une fiche ouverte sans commande passe seule sa première commande dans les 30 jours, selon son âge.
// delais : jours entre l'ouverture de la fiche et la première facture (fiches qui ont commandé) ;
// ages : âge en jours des fiches encore sans commande.
export function tableActivation(delais, ages, seuils = [7, 14, 30, 60, 90, 180]) {
  return seuils.map(seuil => {
    const encore = delais.filter(d => d > seuil).length + ages.filter(a => a > seuil).length;
    return { seuil, effectif: encore, probabilite: encore ? delais.filter(d => d > seuil && d <= seuil + 30).length / encore : 0 };
  });
}
export function chanceActivation(table, age) {
  let p = null;
  for (const l of table) if (age > l.seuil) p = l.probabilite;
  return p; // null : fiche trop récente pour conclure
}

// ─── 6. Entraînement avec essai rétrospectif glissant ────────────────────────────────────────────────
const debutMois = (annee, mois) => Math.round((Date.UTC(annee, mois, 1) - ORIGINE) / 864e5);
// observations : [{ t, x, y (0/1), regle (score de la règle simple, plus grand = plus de risque) }].
// Pour chaque mois d'essai, le modèle n'apprend que sur les observations dont la fenêtre de résultat était
// close avant le début du mois. Renvoie le modèle final (tout l'étiqueté) et ses mesures hors échantillon.
export function entrainerEtEvaluer(observations, { horizon, fin, l2 = 5, moisEssai = 6, minPositifs = 15, variables = null } = {}) {
  const sel = variables ? o => o.x.slice(0, variables) : o => o.x;
  const obs = observations.filter(o => o.y === 0 || o.y === 1);
  const positifs = obs.filter(o => o.y).length;
  const mesures = { observations: obs.length, positifs, taux_de_base: obs.length ? positifs / obs.length : 0, essais: 0, positifs_essai: 0,
    auc: null, auc_regle: null, rappel_5: null, rappel_5_regle: null, rappel_10: null, par_mois: [], fiable: false };
  if (positifs < minPositifs || obs.length - positifs < minPositifs) return { modele: null, mesures: { ...mesures, motif: "historique insuffisant" } };
  const d = new Date(ORIGINE + fin * 864e5), hors = [];
  for (let k = moisEssai; k >= 1; k--) {
    const a = debutMois(d.getUTCFullYear(), d.getUTCMonth() - k), b = debutMois(d.getUTCFullYear(), d.getUTCMonth() - k + 1);
    const app = obs.filter(o => o.t + horizon < a), ess = obs.filter(o => o.t >= a && o.t < b);
    const pa = app.filter(o => o.y).length;
    if (!ess.length || pa < minPositifs || app.length - pa < minPositifs) continue;
    const m = entrainerLogistique(app.map(sel), app.map(o => o.y), { l2 });
    const s = ess.map(o => probabilite(m, sel(o))), y = ess.map(o => o.y);
    mesures.par_mois.push({ mois: dateDe(a).slice(0, 7), essais: ess.length, positifs: y.filter(Boolean).length, auc: arrondi(auc(s, y)), auc_regle: arrondi(auc(ess.map(o => o.regle), y)) });
    ess.forEach((o, i) => hors.push({ s: s[i], y: o.y, regle: o.regle }));
  }
  if (hors.length) {
    const y = hors.map(o => o.y), s = hors.map(o => o.s), r = hors.map(o => o.regle);
    Object.assign(mesures, { essais: hors.length, positifs_essai: y.filter(Boolean).length, auc: arrondi(auc(s, y)), auc_regle: arrondi(auc(r, y)),
      rappel_5: arrondi(rappelTete(s, y, 0.05)), rappel_5_regle: arrondi(rappelTete(r, y, 0.05)), rappel_10: arrondi(rappelTete(s, y, 0.1)),
      groupes: groupesDeScore(hors) });
    // Fiable : mesuré sur assez de cas, nettement mieux que le hasard, et au moins aussi bon que la règle simple.
    mesures.fiable = mesures.positifs_essai >= 10 && mesures.auc >= 0.6 && mesures.auc >= (mesures.auc_regle ?? 0) - 0.01;
  } else mesures.motif = "recul insuffisant pour un essai";
  return { modele: entrainerLogistique(obs.map(sel), obs.map(o => o.y), { l2 }), mesures };
}
const arrondi = v => Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null;
// Cinq groupes de score croissant : probabilité moyenne annoncée et fréquence réellement observée.
function groupesDeScore(hors) {
  const o = [...hors].sort((a, b) => a.s - b.s), g = [];
  for (let k = 0; k < 5; k++) {
    const t = o.slice(Math.floor(k * o.length / 5), Math.floor((k + 1) * o.length / 5));
    if (t.length) g.push({ prevu: arrondi(t.reduce((a, v) => a + v.s, 0) / t.length), observe: arrondi(t.filter(v => v.y).length / t.length), effectif: t.length });
  }
  return g;
}
// Parmi plusieurs variantes évaluées, garde la mieux mesurée ; à moins de 0,01 d'AUC d'écart, la première (la plus simple).
export function choisirVariante(variantes) {
  let choix = null;
  for (const v of variantes) {
    if (!v.resultat?.modele) continue;
    if (!choix || (v.resultat.mesures.auc ?? 0) > (choix.resultat.mesures.auc ?? 0) + 0.01) choix = v;
  }
  return choix;
}
// Trois premières raisons d'un score, dans le sens demandé (« hausse » du risque par défaut).
export function raisons(modele, x, noms, { sens = 1, nombre = 3 } = {}) {
  return contributions(modele, x).map((c, j) => ({ variable: noms[j], poids: arrondi(c * sens) }))
    .filter(r => r.poids > 0.05).sort((a, b) => b.poids - a.poids).slice(0, nombre);
}

// ─── 7. Affinité pharmacie × produit (co-achats) ─────────────────────────────────────────────────────
// paniers : Map(id → Set(produit)) sur la fenêtre d'apprentissage (6 mois).
// Similarité entre deux produits = pharmacies communes / √(acheteuses de l'un × acheteuses de l'autre).
export function construireAffinite(paniers, { minPharmacies = 8, minCommunes = 3, voisins = 50 } = {}) {
  const frequence = new Map();
  for (const s of paniers.values()) for (const p of s) frequence.set(p, (frequence.get(p) || 0) + 1);
  const gardes = [...frequence].filter(([, n]) => n >= minPharmacies).map(([p]) => p), rang = new Map(gardes.map((p, i) => [p, i])), n = gardes.length;
  const dense = n <= 4000, co = dense ? new Uint16Array(n * n) : new Map();
  for (const s of paniers.values()) {
    const l = []; for (const p of s) { const r = rang.get(p); if (r !== undefined) l.push(r); }
    l.sort((a, b) => a - b);
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const k = l[i] * n + l[j];
      if (dense) { if (co[k] < 65535) co[k]++; } else co.set(k, (co.get(k) || 0) + 1);
    }
  }
  const listes = gardes.map(() => []);
  const ajouter = (a, b, c) => { if (c < minCommunes) return; const s = c / Math.sqrt(frequence.get(gardes[a]) * frequence.get(gardes[b])); listes[a].push([gardes[b], s]); listes[b].push([gardes[a], s]); };
  if (dense) { for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const c = co[a * n + b]; if (c) ajouter(a, b, c); } }
  else for (const [k, c] of co) ajouter(Math.floor(k / n), k % n, c);
  const proches = new Map();
  gardes.forEach((p, i) => proches.set(p, new Map(listes[i].sort((a, b) => b[1] - a[1]).slice(0, voisins))));
  return { proches, frequence };
}
// Affinité d'une pharmacie pour un produit : somme des similarités entre ce produit et son panier.
export function scoreAffinite(affinite, panier, produit) {
  const v = affinite.proches.get(produit); if (!v) return 0;
  let s = 0; for (const p of panier) s += v.get(p) || 0;
  return s;
}
// Audience d'une campagne : pharmacies classées par affinité pour l'un au moins des produits.
// Renvoie [{ id, score (0 à 100, rang relatif), deja (achète déjà un des produits), brut }], la plus affine d'abord.
export function audienceCampagne(affinite, paniers, produits) {
  const l = [];
  for (const [id, panier] of paniers) {
    let brut = 0, deja = false;
    for (const p of produits) { if (panier.has(p)) deja = true; brut = Math.max(brut, scoreAffinite(affinite, panier, p)); }
    l.push({ id, brut, deja, taille: panier.size });
  }
  l.sort((a, b) => b.brut - a.brut || b.taille - a.taille || (a.id < b.id ? -1 : 1));
  const n = l.length;
  return l.map((v, i) => ({ id: v.id, deja: v.deja, brut: arrondi(v.brut), score: n > 1 ? Math.round(100 * (1 - i / (n - 1))) : 100 }));
}
// Essai rétrospectif : l'affinité apprise sur « fenetre » mois classe-t-elle bien les pharmacies qui se mettent
// à acheter un produit pendant les « horizon » mois suivants ? achats : Map(id → Map(mois → Map(produit → quantité))).
export function evaluerAffinite(achats, moisFin, { fenetre = 6, horizon = 2, minNouvelles = 8, cible = 50 } = {}) {
  const decale = (m, k) => { let [a, mo] = m.split("-").map(Number); mo += k; while (mo > 12) { mo -= 12; a++; } while (mo < 1) { mo += 12; a--; } return `${a}-${String(mo).padStart(2, "0")}`; };
  const app = Array.from({ length: fenetre }, (_, k) => decale(moisFin, -k)), ess = Array.from({ length: horizon }, (_, k) => decale(moisFin, k + 1));
  const paniers = new Map(), apres = new Map();
  for (const [id, a] of achats) {
    const s = new Set(), t = new Set();
    for (const m of app) for (const [p, q] of a.get(m) || []) if (q > 0) s.add(p);
    for (const m of ess) for (const [p, q] of a.get(m) || []) if (q > 0) t.add(p);
    if (s.size >= 3) { paniers.set(id, s); apres.set(id, t); }
  }
  const aff = construireAffinite(paniers);
  let poids = 0, sAuc = 0, sTaille = 0, sRappel = 0, sHasard = 0, produits = 0;
  for (const p of aff.proches.keys()) {
    const scores = [], tailles = [], y = [];
    for (const [id, panier] of paniers) { if (panier.has(p)) continue; scores.push(scoreAffinite(aff, panier, p)); tailles.push(panier.size); y.push(apres.get(id).has(p) ? 1 : 0); }
    const n = y.filter(Boolean).length; if (n < minNouvelles) continue;
    const tete = scores.map((s, i) => [s, y[i]]).sort((a, b) => b[0] - a[0]).slice(0, cible).filter(v => v[1]).length / n;
    produits++; poids += n; sAuc += auc(scores, y) * n; sTaille += auc(tailles, y) * n; sRappel += tete * n; sHasard += Math.min(1, cible / y.length) * n;
  }
  if (!poids) return { produits: 0, fiable: false, motif: "historique insuffisant" };
  const m = { produits, nouvelles_acheteuses: poids, auc: arrondi(sAuc / poids), auc_regle: arrondi(sTaille / poids), rappel_cible: arrondi(sRappel / poids), rappel_hasard: arrondi(sHasard / poids), cible };
  return { ...m, fiable: m.auc >= 0.6 && m.rappel_cible > m.rappel_hasard };
}

// ─── 8. Apprentissage des gestes (ce qui marche, mesuré au fil de l'eau) ─────────────────────────────
// Taux de réussite d'un geste (canal, étape, gabarit) avec un a priori prudent : tant qu'il y a peu d'essais,
// l'estimation reste proche de l'a priori et l'intervalle est large.
export function estimerTaux(succes, essais, { a = 1, b = 4 } = {}) {
  const s = Math.max(0, fini(succes)), n = Math.max(s, fini(essais)), A = a + s, B = b + n - s, moyenne = A / (A + B);
  const ecart = Math.sqrt(A * B / ((A + B) ** 2 * (A + B + 1)));
  return { taux: arrondi(moyenne), bas: arrondi(Math.max(0, moyenne - 1.28 * ecart)), haut: arrondi(Math.min(1, moyenne + 1.28 * ecart)), essais: n, assez: n >= 20 };
}
// Classe des variantes : la meilleure borne basse d'abord (ce qui est prouvé), puis celles trop peu essayées.
export function classerGestes(variantes) {
  return variantes.map(v => ({ ...v, ...estimerTaux(v.succes, v.essais) })).sort((x, y) => y.bas - x.bas || y.essais - x.essais);
}
