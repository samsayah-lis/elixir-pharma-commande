import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "espree";

const fonctions = new URL("../netlify/functions/", import.meta.url);
const methodes = new Set(["toSorted", "toReversed", "toSpliced", "with", "union", "intersection",
  "difference", "symmetricDifference", "isSubsetOf", "isSupersetOf", "isDisjointFrom"]);
const statiques = new Set(["Object.groupBy", "Map.groupBy", "Array.fromAsync", "Promise.withResolvers",
  "import.meta.dirname", "import.meta.filename"]);

function examiner(noeud, erreurs) {
  if (!noeud || typeof noeud !== "object") return;
  if (noeud.type === "MemberExpression") {
    const { property, computed, object } = noeud;
    const nom = computed ? property.value : property.name;
    const cible = object.type === "MetaProperty" ? "import.meta" : object.name;
    if ((methodes.has(nom) && !(cible === "z" && nom === "union")) || statiques.has(cible + "." + nom)) erreurs.push(nom + " ligne " + noeud.loc.start.line);
  }
  for (const valeur of Object.values(noeud)) examiner(valeur, erreurs);
}

let ok = 0, ko = 0;
for (const fichier of readdirSync(fonctions).filter(f => /^(_crm-.*|crm-moteur-background|crm-opposition)\.js$/.test(f))) {
  try {
    const erreurs = [];
    examiner(parse(readFileSync(new URL(fichier, fonctions), "utf8"),
      { ecmaVersion: "latest", sourceType: "module", loc: true }), erreurs);
    assert.deepEqual(erreurs, []);
    ok++;
  } catch (e) { console.error(fichier, e.message); ko++; }
}
console.log("Node 18", ok, "ok", ko, "ko");
process.exit(ko ? 1 : 0);
