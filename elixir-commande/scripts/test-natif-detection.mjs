// Détection native hors ligne, sans dépendance ni navigateur.
import assert from "node:assert/strict";
import { lireAppli, APPLI, plugin } from "../src/natif/detection.js";

let ok = 0, ko = 0;
function test(nom, f) {
  try { f(); ok++; console.log("✓", nom); }
  catch (e) { ko++; console.error("✗", nom, e.message); }
}
const fenetre = (ua, Capacitor) => ({ navigator: { userAgent: ua }, Capacitor });
const pont = (plateforme) => ({ isNativePlatform: () => true, getPlatform: () => plateforme });
const piege = Object.defineProperty({}, "Capacitor", { get() { throw new Error("Accès refusé"); } });
for (const [nom, w, attendu] of [
  ["navigateur ordinaire", fenetre("Mozilla"), null],
  ["fenêtre absente", undefined, null],
  ["accès au pont piégé", piege, null],
  ["pont web", fenetre("Mozilla", { isNativePlatform: () => false }), null],
  ["pont iOS", fenetre("Mozilla", pont("ios")), { pont: true, plateforme: "ios" }],
  ["pont Android", fenetre("Mozilla", pont("android")), { pont: true, plateforme: "android" }],
  ["iPhone sans pont", fenetre("iPhone ElixirAppli/1"), { pont: false, plateforme: "ios" }],
  ["Android sans pont", fenetre("Android ElixirAppli/1"), { pont: false, plateforme: "android" }],
  ["plateforme web, repli Android", fenetre("Android", pont("web")), { pont: true, plateforme: "android" }],
  ["plateforme web, repli iOS", fenetre("Mozilla", pont("web")), { pont: true, plateforme: "ios" }],
  ["plateforme du pont prioritaire", fenetre("Android ElixirAppli/1", pont("ios")), { pont: true, plateforme: "ios" }],
  ["méthode du pont piégée", fenetre("Mozilla", { isNativePlatform() { throw new Error("Refus"); } }), null],
]) test(nom, () => assert.deepEqual(lireAppli(w), attendu));
test("APPLI sans fenêtre", () => assert.equal(APPLI, null));
const initial = Object.getOwnPropertyDescriptor(globalThis, "window");
try {
  test("plugin sans fenêtre", () => assert.equal(plugin("App"), null));
  globalThis.window = {};
  test("plugin absent", () => assert.equal(plugin("App"), null));
  const app = {};
  globalThis.window = { Capacitor: { Plugins: { App: app } } };
  test("plugin présent", () => assert.equal(plugin("App"), app));
  globalThis.window = piege;
  test("plugin piégé", () => assert.equal(plugin("App"), null));
} finally {
  if (initial) Object.defineProperty(globalThis, "window", initial);
  else delete globalThis.window;
}
console.log(`\n${ok} OK, ${ko} échec(s)`);
process.exitCode = ko ? 1 : 0;
