// Hors ligne : assembly de resolution.js et de sa dépendance JSX par esbuild.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
const dossier = mkdtempSync(join(tmpdir(), "test-mon-officine-"));
let code = 0;
try {
  const sortie = await build({
    entryPoints: [fileURLToPath(new URL("../src/components/accueil/mon-officine.js", import.meta.url))],
    bundle: true, format: "esm", platform: "node", write: false, logLevel: "silent",
    plugins: [{ name: "sans-react", setup(b) {
      b.onResolve({ filter: /^react$/ }, () => ({ path: "react", namespace: "vide" }));
      b.onLoad({ filter: /.*/, namespace: "vide" }, () => ({ contents: "export default {};", loader: "js" }));
    } }],
  });
  const fichier = join(dossier, "module.mjs");
  writeFileSync(fichier, sortie.outputFiles[0].text);
  const { cadence, ligne, palier, listes } = await import(pathToFileURL(fichier).href);
  assert.equal(cadence({ avg_interval_days: 7, days_since_last: 7 }), "Tous les 7 j · Dernier achat il y a 7 j");
  assert.equal(cadence({ days_since_last: 0 }), "Dernier achat aujourd'hui");
  assert.equal(cadence({ avg_interval_days: 14 }), "Tous les 14 j");
  for (const v of [undefined, null, "", -1, NaN, Infinity, -Infinity]) assert.equal(cadence({ avg_interval_days: v, days_since_last: v }), "");
  const tiers = [{ min_qty: 24, price: 2 }, { min_qty: 12, price: 2.06 }];
  const catalogue = { premier: { label: "Premier", products: [{ cip: "A", name: "Produit A", labo: "Labo", pn: 3, pv: 4, pct: "-25%", price_tiers: tiers }] }, second: { products: [{ cip: "A", pn: 99 }] } };
  const stock = { A: { dispo: 1 } };
  const a = ligne("A", catalogue, stock, { nom: "Historique", pn: 100 });
  assert.equal(a.nom, "Produit A"); assert.equal(a.labo, "Labo"); assert.equal(a.menu.key, "premier");
  assert.equal(a.pn, 3); assert.equal(a.pv, 4); assert.equal(a.pct, 25); assert.deepEqual(a.tiers, tiers); assert.equal(a.commandable, true);
  for (const dispo of [0, false]) assert.equal(ligne("A", catalogue, { A: { dispo } }).commandable, false);
  assert.equal(ligne("A", catalogue, {}).stock, undefined);
  const absent = ligne("X", catalogue, stock, { nom: "Ancien", pn: 12, pct: 80 });
  assert.equal(absent.nom, "Ancien"); assert.equal(absent.pn, null); assert.equal(absent.pct, null); assert.equal(absent.commandable, false);
  assert.equal(ligne("X", catalogue).nom, "X");
  assert.equal(ligne("B", { m: { products: [{ cip: "B" }] } }).commandable, false);
  assert.equal(palier(tiers), "2,06 € dès 12"); assert.equal(palier(null), null); assert.equal(palier([{ min_qty: 1, price: 2 }, { min_qty: 2, price: Infinity }]), null);
  assert.equal(tiers[0].min_qty, 24);
  const groupes = listes({ renouveler: [{ cip: "A", suggested_qty: 2.6 }, { cip: "A", suggested_qty: 2.6 }, { cip: "X" }], retours: [{ cip: "alerte", retour_cip: "A", retour: true }, { cip: "alerte", retour_cip: "A", retour: true }, { cip: "X", retour: false }], favoris: new Set(["A", "X"]), masques: new Set(["X"]) }, catalogue, stock);
  assert.equal(groupes.renouveler.length, 1); assert.equal(groupes.renouveler[0].quantite, 3);
  assert.equal(groupes.retours.length, 1); assert.equal(groupes.retours[0].cip, "A"); assert.equal(groupes.retours[0].alerteCip, "alerte"); assert.equal(groupes.retours[0].quantite, 1);
  assert.equal(groupes.favoris.length, 2); assert.equal(groupes.favoris[1].commandable, false); assert.equal(groupes.favoris[0].quantite, 1);
  for (const v of [-10, 0, NaN, Infinity, undefined]) assert.equal(listes({ renouveler: [{ cip: "A", suggested_qty: v }] }, catalogue).renouveler[0].quantite, 1);
  assert.deepEqual(listes(), { renouveler: [], retours: [], attente: [], favoris: [] });
  const attente = listes({ retours: [{ cip: "ancien", retour_cip: "A", retour: true }], attente: [
    { cip: "A" }, { cip: "ancien" }, { cip: "X", product_name: "Nom historique" },
    { cip: "B", notified: true }, { cip: "C", retour: true }, null, { cip: 123 },
  ] }, catalogue);
  assert.deepEqual(attente.attente.map(l => l.cip), ["X"]);
  assert.equal(attente.attente[0].nom, "Nom historique");
  assert.equal(attente.attente[0].alerteCip, "X");
  assert.equal(listes({ attente: [{ cip: "A", product_name: "Ancien" }] }, catalogue).attente[0].nom, "Produit A");
  const source = readFileSync(new URL("../src/components/accueil/MonOfficine.jsx", import.meta.url), "utf8");
  assert.match(source, /if \(!catalogueCharge\) return null/);
  assert.doesNotMatch(source, /!premier\) return null|disabled=\{!groupes|restock-alert/);
  assert.match(source, /const actif = choix \|\| premier/);
  assert.match(source, /mo-vide/);
  assert.match(source, /En attente de retour/);
  process.stdout.write("Mon officine : 1 OK, 0 KO\n");
} catch (e) { process.stderr.write(`${e.stack}\n`); code = 1; process.stderr.write("Mon officine : 0 OK, 1 KO\n"); }
finally { rmSync(dossier, { recursive: true, force: true }); }
process.exit(code);
