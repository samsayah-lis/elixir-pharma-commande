import assert from "node:assert/strict";
let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; }
  catch (e) { ko++; console.error("✗", nom, e); }
}
import { empreinte, fabriquerJeton, lireJeton, normaliserAdresse, secretsOpposition } from "../netlify/functions/_crm-jeton.js";
import { createHash } from "node:crypto";
const actuel = "a".repeat(32), ancien = "b".repeat(32);
const secrets = secretsOpposition({ CRM_OPPOSITION_SECRET: actuel, CRM_OPPOSITION_SECRET_ANCIEN: ancien });
const d = { compte_id: "00000000-0000-4000-8000-000000000001", empreinte: empreinte("email","TEST@EXEMPLE.TEST") };
const jeton = fabriquerJeton(d, secrets[0]);
await test("Aller-retour", () => {
  assert.equal(jeton.length, 87);
  assert.deepEqual(lireJeton(jeton, secrets), d);
});
for (const faux of [jeton.slice(1),jeton+"A",jeton.slice(0,30)+(jeton[30]==="A"?"B":"A")+jeton.slice(31),jeton.slice(0,-1)+"="])
  await test("Jeton altéré", () => assert.equal(lireJeton(faux, secrets), null));
await test("Rotation", () => {
  assert.deepEqual(secrets, [actuel, ancien]);
  assert.deepEqual(lireJeton(fabriquerJeton(d, ancien), secrets), d);
  assert.equal(lireJeton(jeton, [ancien]), null);
  assert.deepEqual(secretsOpposition({ CRM_OPPOSITION_SECRET: actuel.slice(1), CRM_OPPOSITION_SECRET_ANCIEN: ancien }), []);
  assert.deepEqual(secretsOpposition({}), []);
});
await test("Empreinte stable", () => assert.equal(d.empreinte, createHash("sha256").update("email|test@exemple.test").digest("hex")));
await test("Normalisation", () => {
  assert.equal(normaliserAdresse("email"," TEST @Exemple.test "), "test@exemple.test");
  for (const canal of ["whatsapp","telephone"]) assert.equal(normaliserAdresse(canal,"06 00 00 00 01"), "+33600000001");
  for (const canal of ["email","whatsapp","telephone","site"]) {
    assert.equal(normaliserAdresse(canal,"invalide"), null);
    assert.equal(empreinte(canal,null), null);
  }
});
console.log(`CRM jeton : ${ok} ok, ${ko} ko`);
process.exit(ko ? 1 : 0);
