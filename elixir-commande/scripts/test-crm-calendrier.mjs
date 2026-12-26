import assert from "node:assert/strict";
let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; }
  catch (e) { ko++; console.error("✗", nom, e); }
}
import { joursOuvres, bornesMois } from "../src/crm/logique.js";
import { ajouterJoursOuvres, joursOuvresEntre, feries, instantParis, partiesParis, dansFenetreEnvoi } from "../netlify/functions/_crm-calendrier.js";

for (const annee of [2026,2027,2028]) {
  await test("Fériés " + annee, () => assert.equal(new Set(feries(annee)).size, 11));
  for (let m = 1; m <= 12; m++) {
    const { debut, fin } = bornesMois(`${annee}-${String(m).padStart(2,"0")}-01`);
    await test(debut, () => assert.equal(joursOuvresEntre(debut, fin), joursOuvres(debut, fin)));
  }
}
await test("Pont du 1er mai", () => {
  assert.equal(ajouterJoursOuvres("2026-04-30", 1), "2026-05-04");
  assert.equal(ajouterJoursOuvres("2026-05-01", 0), "2026-05-04");
});
for (const [jour, utc] of [["03-28","07"],["03-30","06"],["10-24","06"],["10-26","07"]])
  await test(jour, () => assert.equal(instantParis("2026-" + jour,"08:30").toISOString(), `2026-${jour}T${utc}:30:00.000Z`));
await test("Minuit à Paris", () => assert.deepEqual(partiesParis("2026-07-03T22:04:00Z"), { jour:"2026-07-04", heure:0, minute:4, js:6 }));
for (const [jour, heure, attendu] of [["04","07:59",false],["04","08:00",true],["04","19:59",true],["04","20:00",false],
  ["02","09:00",true],["03","09:00",false],["01","09:00",false]])
  await test(jour + heure, () => assert.equal(dansFenetreEnvoi(instantParis("2026-05-" + jour, heure)), attendu));
console.log(`CRM calendrier : ${ok} ok, ${ko} ko`);
process.exit(ko ? 1 : 0);
