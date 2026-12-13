import assert from "node:assert/strict";
import { cleTexte, cataloguesCorrespondants } from "../src/recherche-catalogues.js";

const catalogue = {
  svr: { label: "Solaire SVR 2027" },
  coree: { label: "✨ Skincare Corée" },
  cartons: { label: "🔥🔥Centrale OTC / Para", subtitle: "Cartons standard – Top 50 rotations nationales" },
  vaseline: { label: "🧴 Offre Gamme Vaseline" },
};
const cles = Object.keys(catalogue);
let controles = 0;
function egal(actuel, attendu) { assert.deepEqual(actuel, attendu); controles++; }
const chercher = requete => cataloguesCorrespondants(catalogue, cles, requete);

try {
  egal(cleTexte(" 🔥Été—CORÉE / SVR!  "), "ete coree svr");
  for (const [requete, attendu] of [
    ["svr", ["svr"]], ["corée", ["coree"]], ["coree", ["coree"]],
    ["carton standard", ["cartons"]], ["cartons standards", ["cartons"]],
    ["carton satdard", ["cartons"]], ["vaseline", ["vaseline"]],
    ["carton corée", []], ["3400930000011", []], ["340 093", []],
    ["a", []], ["✨ a !", []], ["", []], ["svt", []],
    ["vasel", ["vaseline"]], ["vsaeline", ["vaseline"]],
    ["vasline", ["vaseline"]], ["vaseeline", ["vaseline"]],
    ["vazeline", ["vaseline"]], ["vazelinz", ["vaseline"]],
    ["vzzzlizz", []], ["corxe", ["coree"]], ["cxxee", []],
    ["carton 51", []], [null, []], [42, []],
  ]) egal(chercher(requete), attendu);

  const ordre = {
    faute1: { label: "Vazeline" }, exact1: { label: "Vaseline" },
    faute2: { label: "Vaseline", subtitle: "soins" }, exact2: { label: "Vaselinerie" },
    exact3: { label: "Vaseline" },
  };
  ordre.faute2.label = "Vaselime";
  egal(cataloguesCorrespondants(ordre, Object.keys(ordre), "vaseline"), ["exact1", "exact2", "exact3", "faute1"]);
  egal(cataloguesCorrespondants(ordre, Object.keys(ordre), "vaseline", 5), ["exact1", "exact2", "exact3", "faute1", "faute2"]);
  egal(cataloguesCorrespondants(ordre, Object.keys(ordre), "vaseline", 1), ["exact1"]);
  egal(cataloguesCorrespondants(ordre, Object.keys(ordre), "vaseline", 0), []);
  egal(cataloguesCorrespondants(catalogue, ["absente", "coree", "svr"], "svr"), ["svr"]);
  egal(cataloguesCorrespondants(catalogue, ["svr", "svr"], "svr"), ["svr"]);
  for (const valeur of [null, 42]) {
    egal(cleTexte(valeur), "");
    egal(cataloguesCorrespondants(valeur, cles, "svr"), []);
    egal(cataloguesCorrespondants(catalogue, valeur, "svr"), []);
    egal(cataloguesCorrespondants({ mauvais: valeur }, ["mauvais"], "svr"), []);
    egal(cataloguesCorrespondants({ mauvais: { label: valeur, subtitle: valeur } }, ["mauvais"], "svr"), []);
  }
  process.stdout.write(`${controles} contrôles réussis.\n`);
} catch (erreur) {
  process.stderr.write(`${erreur.stack}\n`);
  process.exit(1);
}
process.exit(0);
