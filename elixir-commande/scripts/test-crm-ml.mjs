import assert from "node:assert/strict";
import {
  classerLigne, construireSeries, traitsRisque, entrainerEtEvaluer, construireAffinite, estimerTaux,
} from "../netlify/functions/_crm-ml.js";

let ok = 0, ko = 0;
function test(nom, fn) {
  try { fn(); ok++; }
  catch (e) { ko++; console.error("✗", nom, e); }
}
const arrondir = valeurs => valeurs.map(x => Number(x.toFixed(7)));

test("Séries triées, frais, spécialité chère et avoir signé", () => {
  const ligne = (date, produit, quantite, montant, nom = "") => ({
    id: 1, produit, date, quantite, montant,
    classe: classerLigne({ nom, prixUnitaire: Math.abs(montant / quantite), tva21: true }),
  });
  const { series, achats } = construireSeries([
    ligne("2024-02-01", 2, 1, 1200), ligne("2024-01-01", 1, 3, 60),
    ligne("2024-01-01", 1, 1, -20), ligne("2024-01-01", 3, 1, 5, "Transport fictif"),
  ]);
  assert.deepEqual(series.get(1), [[0, 45, 40, 0, 0, 40, 3, 1], [31, 1200, 0, 1200, 0, 0, 1, 0]]);
  assert.deepEqual(achats.get(1), new Map([["2024-01", new Map([[1, 2]])], ["2024-02", new Map([[2, 1]])]]));
});

test("Risque à 90 jours et exclusion des ventes futures", () => {
  const serie = [0, 20, 40, 60, 80, 100].map(j => [j, 120, 100, 20, 0, 100, 2, 0]);
  assert.equal(traitsRisque(serie, 55), null);
  const { x, recence, rythme, reference, referenceCourant } = traitsRisque(serie, 90);
  assert.deepEqual([recence, rythme, reference, referenceCourant], [10, 20, 160, 400 / 3]);
  assert.deepEqual(arrondir(x), [2.3978953, -0.5108256, -0.2876821, -0.2876821, 5.9939614, 1.2649111,
    2.6288008, 3, 0.6931472, 3.0445224, 0, 0.8333333, -0.2876821, 1.0986123, 0, 0.9]);
});

test("Régression et six mois de validation chronologique, graine 42", () => {
  let graine = 42;
  const hasard = () => (graine = (Math.imul(1664525, graine) + 1013904223) >>> 0) / 2 ** 32;
  const observations = Array.from({ length: 360 }, (_, t) => {
    const a = hasard(), b = hasard();
    return { t, x: [a, b], y: Number(a + hasard() > 1), regle: b };
  });
  const { modele, mesures: m } = entrainerEtEvaluer(observations, { fin: 366, horizon: 20 });
  assert.deepEqual(arrondir(modele.poids), [-0.0147611, 1.5432181, -0.0300781]);
  assert.deepEqual([m.positifs, m.essais, m.positifs_essai, m.auc, m.auc_regle, m.rappel_5, m.rappel_10, m.fiable],
    [178, 178, 89, 0.859, 0.498, 0.079, 0.169, true]);
  assert.deepEqual(m.par_mois.map(v => v.auc), [0.89, 0.867, 0.756, 0.858, 0.862, 0.994]);
  assert.equal(entrainerEtEvaluer(observations.slice(0, 10), { fin: 366, horizon: 20 }).modele, null);
});

test("Affinités symétriques et référence trop rare", () => {
  const paniers = new Map(Array.from({ length: 12 }, (_, i) => [i + 1, new Set(i < 4 ? [1, 3] : i < 8 ? [1, 2] : [2])]));
  const { frequence, proches } = construireAffinite(paniers);
  assert.deepEqual([...frequence], [[1, 8], [3, 4], [2, 8]]);
  assert.deepEqual(proches, new Map([[1, new Map([[2, 0.5]])], [2, new Map([[1, 0.5]])]]));
});

test("Taux lissé et intervalle, avec et sans essais", () => {
  assert.deepEqual(estimerTaux(7, 25), { taux: 0.267, bas: 0.165, haut: 0.368, essais: 25, assez: true });
  assert.deepEqual(estimerTaux(0, 0), { taux: 0.2, bas: 0, haut: 0.409, essais: 0, assez: false });
});

console.log("Calcul CRM —", ok, "ok,", ko, "ko");
process.exit(ko ? 1 : 0);
