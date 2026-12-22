import assert from "node:assert/strict";
import { codeProduit } from "../src/natif/code-lu.js";

// Valeurs fictives construites pour ces tests, sans référence au catalogue.
const cip = "3400999999917", gtin = "0" + cip, gs = String.fromCharCode(29);
const exemples = [
  ["9991234567890", "9991234567890"], [cip, cip], [gtin, cip],
  ["999123456789", "999123456789"], ["0999123456789", "0999123456789"],
  ["9999917", "9999917"], ["99999917", "99999917"],
  [" 3400 99999 9917 \n", cip], ["https://exemple.invalid/produit", null],
  ["", null], [null, null], [undefined, null], ["texte", null],
  ["123456", null], ["13400999999917", null],
  ["011340099999991717291231", "13400999999917"],
];
for (const prefixe of ["", "]d2", "]C1", "]Q3", gs, gs + "]d2" + gs]) {
  for (const suite of ["1729123110LOT99" + gs + "21SERIE99", "10LOT99" + gs + "21SERIE99" + gs + "17291231", "21SERIE99" + gs + "1729123110LOT99"]) {
    exemples.push([prefixe + "01" + gtin + suite, cip]);
  }
}
for (const [entree, attendu] of exemples) {
  assert.equal(codeProduit(entree), attendu, JSON.stringify(entree));
  if (attendu) assert.match(codeProduit(entree), /^\d+$/);
}
console.log(`codeProduit : ${exemples.length} cas réussis`);
