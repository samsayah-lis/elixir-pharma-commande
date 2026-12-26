import assert from "node:assert/strict";
let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; }
  catch (e) { ko++; console.error("✗", nom, e); }
}
import { readFileSync } from "node:fs";
import { objectifDuMois } from "../netlify/functions/_crm-objectif-mois.js";
for (const lot of [true,false]) {
  let cible = 0;
  const reglages = { jalons: { "2026-10-25": 25, "2026-10-01": 1, "2026-11-01": 40 }, objectif_mensuel_global: 60 };
  const stock = {
    schemaLot: async () => lot,
    requete: async (r,p) => {
      assert.ok(lot);
      assert.equal(r,"objectifs");
      assert.deepEqual(p,{periode:"eq.2026-10",indicateur:"eq.ca_total",perimetre:"eq.global",statut:"eq.valide",select:"cible",limit:1});
      return { lignes: cible === null ? [] : [{ cible }] };
    },
    lister: async () => ({ lignes: Object.keys(reglages).length ? [reglages] : [] }),
  };
  const verifier = (valeur, source) => test(String(source), async () =>
    assert.deepEqual(await objectifDuMois("2026-10", { stock }), { valeur, source }));
  if (lot) await verifier(0,"objectif");
  cible = null;
  await verifier(25,"jalons");
  delete reglages.jalons;
  await verifier(60,"defaut");
  delete reglages.objectif_mensuel_global;
  await verifier(null,null);
}
await test("Feuille", () => assert.doesNotMatch(readFileSync("netlify/functions/_crm-objectif-mois.js","utf8"), /import/));
console.log(`CRM objectif-mois : ${ok} ok, ${ko} ko`);
process.exit(ko ? 1 : 0);
