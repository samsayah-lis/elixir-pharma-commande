import assert from "node:assert/strict";
import { creerEtat, nouveaux, raccourcis, repartirOutils } from "../src/nav-catalogues-etat.js";

function stockage(initial = {}) {
  const valeurs = new Map(Object.entries(initial)), acces = new Set();
  return { valeurs, acces,
    getItem(cle) { acces.add(cle); return valeurs.get(cle) ?? null; },
    setItem(cle, valeur) { acces.add(cle); valeurs.set(cle, valeur); },
  };
}

try {
  const catalogue = { saisie: {}, groupees: {}, peremption: {} };
  const groupes = [{ title: "OUTILS", keys: ["groupees", "absent", "peremption", "saisie"] }];
  const avantGroupes = JSON.stringify(groupes);
  assert.deepEqual(repartirOutils(groupes, catalogue), { directs: ["saisie", "groupees"], outils: ["peremption"] });
  // Accès GP refusé (absent du catalogue) et masquage admin (absent du groupe).
  assert.deepEqual(repartirOutils(groupes, { saisie: {}, peremption: {} }), { directs: ["saisie"], outils: ["peremption"] });
  assert.deepEqual(repartirOutils([{ title: "OUTILS", keys: ["groupees"] }], catalogue), { directs: ["groupees"], outils: [] });
  assert.deepEqual(repartirOutils([], catalogue), { directs: [], outils: [] });
  assert.deepEqual(repartirOutils(groupes, {}), { directs: [], outils: [] });
  assert.deepEqual(repartirOutils([{ title: "CATALOGUES", keys: ["saisie", "groupees"] }], catalogue), { directs: [], outils: [] });
  assert.equal(JSON.stringify(groupes), avantGroupes);
  const cles = ["a", "b", "c"];
  assert.deepEqual(raccourcis(cles, ["c", "absent", "a"]), ["a", "c"]);
  assert.deepEqual(raccourcis(cles, []), []);
  assert.deepEqual(cles, ["a", "b", "c"]);
  assert.deepEqual(nouveaux(cles, null), []);
  assert.deepEqual(nouveaux(cles, ["b"]), ["a", "c"]);
  assert.deepEqual(nouveaux([], []), []);
  const disque = stockage(), etat = creerEtat(disque);
  assert.deepEqual(etat.lire(), { replie: false, epingles: [], vus: null });
  assert.strictEqual(etat.lire(), etat.lire());
  let appels = 0;
  const desabonner = etat.abonner(() => { appels++; });
  const avant = etat.lire();
  etat.initialiser(cles);
  assert.notStrictEqual(etat.lire(), avant);
  assert.equal(appels, 1);
  assert.deepEqual(nouveaux(cles, etat.lire().vus), []);
  const stable = etat.lire();
  etat.initialiser(cles);
  assert.strictEqual(etat.lire(), stable);
  assert.equal(appels, 1);
  etat.initialiser([...cles, "d"]);
  assert.strictEqual(etat.lire(), stable);
  assert.deepEqual(nouveaux([...cles, "d"], etat.lire().vus), ["d"]);
  etat.voir("d");
  assert.equal(appels, 2);
  assert.deepEqual(nouveaux([...cles, "d"], etat.lire().vus), []);
  const vu = etat.lire();
  etat.voir("d");
  assert.strictEqual(etat.lire(), vu);
  etat.epingler("b");
  assert.deepEqual(creerEtat(disque).lire().epingles, ["b"]);
  etat.epingler("b");
  assert.deepEqual(etat.lire().epingles, []);
  etat.epingler("c");
  etat.epingler("absent");
  etat.initialiser(["a", "b", "e"]);
  assert.deepEqual(etat.lire().vus, ["a", "b"]);
  assert.deepEqual(etat.lire().epingles, []);
  assert.deepEqual(nouveaux(["a", "b", "e"], etat.lire().vus), ["e"]);
  etat.basculer();
  assert.equal(etat.lire().replie, true);
  assert.equal(disque.valeurs.get("nav_cat"), "0");
  assert.deepEqual(creerEtat(disque).lire(), etat.lire());
  const compte = appels;
  desabonner();
  etat.basculer();
  assert.equal(appels, compte);
  assert.equal(creerEtat(disque).lire().replie, false);
  assert.deepEqual([...disque.acces].sort(), ["nav_cat", "nav_cat_epingles", "nav_cat_vus"]);
  for (const valeur of ["{", "null", "{}", "42", '"abc"', '[1]', '["a",null]']) {
    assert.deepEqual(creerEtat(stockage({ nav_cat: "illisible", nav_cat_epingles: valeur, nav_cat_vus: valeur })).lire(), { replie: false, epingles: [], vus: null });
  }
  const vide = creerEtat(stockage({ nav_cat_vus: "[]" }));
  vide.initialiser(["a"]);
  assert.deepEqual(nouveaux(["a"], vide.lire().vus), ["a"]);
  const refuse = creerEtat({ getItem() { throw Error("refus"); }, setItem() { throw Error("refus"); } });
  refuse.initialiser(["a"]);
  refuse.basculer();
  refuse.epingler("a");
  refuse.voir("b");
  assert.deepEqual(refuse.lire(), { replie: true, epingles: ["a"], vus: ["a", "b"] });
  assert.deepEqual(creerEtat(null).lire(), { replie: false, epingles: [], vus: null });
  process.stdout.write("Tests nav-catalogues : tout passe.\n");
  process.exit(0);
} catch (erreur) {
  process.stderr.write(`${erreur.stack}\n`);
  process.exit(1);
}
