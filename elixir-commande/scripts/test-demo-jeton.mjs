// Hors ligne : secrets éphémères, horloge fixe, aucun service extérieur.
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomInt } from "node:crypto";
import * as D from "../netlify/functions/_demo-jeton.js";
let n = 0;
const eq = (nom, got, exp) => { assert.deepEqual(got, exp, nom); n++; };
const code = () => String(randomInt(1000000)).padStart(6, "0");
const env = { DEMO_OUVERT: "1", DEMO_JETON_SECRET: randomBytes(32).toString("hex"), DEMO_CODE_APPLE: code(), DEMO_CODE_GOOGLE: code() };
const config = D.configDemo(env), debut = Date.parse("2026-12-22T12:00:00Z") / 1000;
const a = (jours) => () => new Date((debut + jours * 86400) * 1000);
const jeton = D.signer(config, { c: "apple" }, a(0));
const signeCharge = (p) => {
  const charge = Buffer.from(JSON.stringify(p)).toString("base64url");
  return `elxdemo.${charge}.${createHmac("sha256", config.secret).update(`elxdemo.${charge}`).digest("base64url")}`;
};
const p = JSON.parse(Buffer.from(jeton.split(".")[1], "base64url"));
eq("signature", D.verifier(config, jeton, a(0)), { ok: true, c: "apple", iat: debut, premier: debut, exp: debut + D.DUREE_S });
eq("empreinte indépendante", D.empreinteCode(config, "apple"), createHmac("sha256", config.secret).update(`code:apple:${env.DEMO_CODE_APPLE}`).digest("base64url").slice(0, 16));
eq("avant expiration", D.verifier(config, jeton, a(30 - 1 / 86400)).ok, true);
eq("expiration exacte", D.verifier(config, jeton, a(30)), { ok: false, raison: "expire" });
eq("renouvellement expiré", D.renouveler(config, jeton, a(30)), null);
let courant = jeton;
for (const jour of [20, 40, 60, 80, 89]) {
  courant = D.renouveler(config, courant, a(jour));
  eq(`glissement J${jour}`, D.verifier(config, courant, a(jour)), { ok: true, c: "apple", iat: debut + jour * 86400, premier: debut, exp: debut + Math.min(jour + 30, 90) * 86400 });
}
eq("âge maximal", D.verifier(config, courant, a(90)), { ok: false, raison: "expire" });
eq("âge maximal non renouvelable", D.renouveler(config, courant, a(90)), null);
const modifie = D.configDemo({ ...env, DEMO_CODE_APPLE: String((Number(env.DEMO_CODE_APPLE) + 1) % 1000000).padStart(6, "0") });
eq("rotation apple", D.verifier(modifie, jeton, a(0)), { ok: false, raison: "code" });
eq("google préservé", D.verifier(modifie, D.signer(config, { c: "google" }, a(0)), a(0)).ok, true);
for (const ouvert of [undefined, null, "", "0"]) eq("interrupteur fermé", D.configDemo({ ...env, DEMO_OUVERT: ouvert }), { ouvert: false, raison: "ferme" });
// valeur mal écrite : fermé aussi, mais signalé comme une erreur de configuration (visible dans les journaux)
for (const ouvert of ["true", 1, "1 ", " 1", "oui", "01"]) eq("interrupteur mal écrit", D.configDemo({ ...env, DEMO_OUVERT: ouvert }), { ouvert: false, raison: "configuration" });
for (const patch of [{ DEMO_JETON_SECRET: undefined }, { DEMO_JETON_SECRET: "x".repeat(31) }, { DEMO_CODE_APPLE: undefined }, { DEMO_CODE_GOOGLE: "12345" }, { DEMO_CODE_APPLE: 123456 }, { DEMO_CODE_GOOGLE: "123456\n" }])
  eq("configuration incomplète", D.configDemo({ ...env, ...patch }), { ouvert: false, raison: "configuration" });
eq("fermé", D.verifier({ ouvert: false }, jeton, a(0)), { ok: false, raison: "ferme" });
eq("charge modifiée", D.verifier(config, jeton.replace(jeton.split(".")[1], Buffer.from(JSON.stringify({ ...p, c: "google" })).toString("base64url")), a(0)), { ok: false, raison: "signature" });
eq("autre secret", D.verifier({ ...config, secret: randomBytes(32).toString("hex") }, jeton, a(0)), { ok: false, raison: "signature" });
eq("version", D.verifier(config, signeCharge({ ...p, v: 2 }), a(0)), { ok: false, raison: "version" });
for (const charge of [null, [], 3, "texte", { ...p, c: "inconnu" }, { ...p, iat: debut + 1 }, { ...p, premier: -1 }, { ...p, exp: p.exp + 1 }, { ...p, iat: 1.5 }])
  eq("charge mal formée", D.verifier(config, signeCharge(charge), a(0)), { ok: false, raison: "format" });
for (const hostile of ["", null, undefined, {}, [], 42, Symbol("x"), "x".repeat(10000), "elxdemo.", "elxdemo.@@.@@", "elxdemo.e30=.abc", "elxdemo.a.b.c", { toString() { throw new Error("hostile"); } }])
  eq("entrée hostile sans exception", D.verifier(config, hostile, a(0)), { ok: false, raison: "format" });
for (const [email, magasin, demo] of [[" APPLE@RELECTURE.ELIXIRPHARMA.FR ", "apple", true], [" google@relecture.elixirpharma.fr ", "google", true], ["apple@relecture.elixirpharma.fr.exemple.com", null, false], ["x@relecture.elixirpharma.fr", null, true], [null, null, false], [42, null, false]]) {
  eq("magasin", D.magasinDe(email), magasin); eq("suffixe", D.estAdresseDemo(email), demo);
}
eq("code juste", D.codeJuste(config, "apple", env.DEMO_CODE_APPLE), true);
eq("code faux", D.codeJuste(modifie, "apple", env.DEMO_CODE_APPLE), false);
for (const v of [123456, null, "12345", "1234567", "abcdef", "123456\n", {}]) eq("code mal formé", D.codeJuste(config, "apple", v), false);
eq("magasin inconnu", D.codeJuste(config, "x", env.DEMO_CODE_APPLE), false);
eq("préfixe", [jeton, "elxdemo.", "Elxdemo.x", {}, null].map(D.estJetonDemo), [true, true, false, false, false]);
// Écart d'horloge entre deux instances : signé une minute « dans le futur » accepté, cinq minutes refusé
const decale = (s) => () => new Date((debut + s) * 1000);
eq("horloge en avance d'une minute", D.verifier(config, D.signer(config, { c: "google" }, decale(60)), decale(0)).ok, true);
eq("horloge en avance de cinq minutes", D.verifier(config, D.signer(config, { c: "google" }, decale(300)), decale(0)), { ok: false, raison: "format" });
const avance = D.signer(config, { c: "apple" }, decale(60));
eq("renouvellement d'un jeton signé par une horloge en avance", D.verifier(config, D.renouveler(config, avance, decale(0)), decale(0)).ok, true);
for (const pauvre of ["a".repeat(32), " ".repeat(40), "0123456789".repeat(4), "elixir".repeat(8)])
  eq("secret trop pauvre", D.configDemo({ ...env, DEMO_JETON_SECRET: pauvre }), { ouvert: false, raison: "configuration" });
console.log(`${n} contrôles réussis`);
