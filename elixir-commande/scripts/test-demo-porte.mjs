// Hors ligne, Node >= 22.15 : hooks d'import pour prouver le chargement paresseux et le repli fermé.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const env = { DEMO_OUVERT: "1", DEMO_JETON_SECRET: "secret-factice-de-test-uniquement-000000", DEMO_CODE_APPLE: "123456", DEMO_CODE_GOOGLE: "654321" };
process.env = { TZ: "UTC", SUPABASE_URL: "https://supabase.invalid", SUPABASE_KEY: "factice", ODOO_URL: "https://odoo.invalid",
  ODOO_APIKEY: "factice", ODOO_DB: "factice", ODOO_UID: "1", ODOO_COMPANY: "2" };
// Le minuteur de ménage existant ne doit pas retenir les processus de test.
const intervalle = globalThis.setInterval;
globalThis.setInterval = (...args) => intervalle(...args).unref();
const hote = "commandes-elixir.netlify.app", suffixe = "@relecture.elixirpharma.fr";
let numero = 0;
const evenement = (email = `apple${suffixe}`, code = env.DEMO_CODE_APPLE, ip = `192.0.2.${++numero}`, host = hote) => ({
  httpMethod: "POST", headers: { host, "x-nf-client-connection-ip": ip }, body: JSON.stringify({ email, token: code }),
});
const sources = ["send", "verify"].map(n => readFileSync(new URL(`../netlify/functions/pharmacy-otp-${n}.js`, import.meta.url), "utf8"));
const ferme = { success: false, demo: true, ferme: true, error: "Compte de relecture momentanément fermé. / Review account temporarily closed." };
const sur = r => {
  assert.notEqual(r.statusCode, 404);
  assert.equal(r.corps.success, false);
  assert.equal(r.corps.demo, true);
  for (const k of ["unknown", "token", "refresh_token"]) assert.ok(!(k in r.corps));
  return r;
};

// Chaque témoin tourne dans un processus neuf : mêmes IP, horloge et caches de limiteurs.
if (process.argv[2] === "--temoin") {
  const mode = process.argv[3];
  if (mode === "ouvert") Object.assign(process.env, env);
  if (mode === "malforme") Object.assign(process.env, env, { DEMO_CODE_APPLE: "invalide" });
  const instant = Date.parse("2026-12-22T12:00:00Z"), DateReelle = Date;
  globalThis.Date = class extends DateReelle {
    constructor(...args) { super(...(args.length ? args : [instant])); }
    static now() { return instant; }
  };
  Math.random = () => 0.5;
  let importsPorte = 0;
  registerHooks({
    resolve(specifier, contexte, suivant) {
      if (specifier.endsWith("/_demo-porte.js")) { importsPorte++; throw new Error("Import interdit dans le témoin pharmacie"); }
      return suivant(specifier, contexte);
    },
    load(url, contexte, suivant) {
      const r = suivant(url, contexte);
      if (mode === "avant" && /pharmacy-otp-(send|verify)\.js$/.test(url)) {
        let source = String(r.source);
        const debut = source.indexOf("  if (email.endsWith(SUFFIXE_RELECTURE))");
        const fin = source.indexOf("\n  // ", debut);
        source = source.slice(0, debut) + source.slice(fin);
        source = source.replace(/\/\/ Compte de relecture[^\n]*\nconst SUFFIXE_RELECTURE = [^\n]*\n/, "");
        return { ...r, source };
      }
      return r;
    },
  });
  const traces = [];
  let appels = [], cas;
  globalThis.fetch = async (url, options = {}) => {
    appels.push({ url: String(url), options });
    const u = new URL(url);
    let body = [], status = 200;
    if (u.pathname.includes("elixir_pharmacies")) body = cas === "inconnu" ? [] : [{ name: "Pharmacie témoin", cip: "2000001" }];
    if (u.pathname === "/jsonrpc") body = { result: [] };
    if (u.pathname.startsWith("/auth/")) {
      status = cas === "erreur" ? 400 : 200;
      body = status === 400 ? { msg: "Refus témoin" } : { access_token: "session-factice", refresh_token: "renouvellement-factice", expires_in: 3600 };
    }
    return new Response(JSON.stringify(body), { status });
  };
  const send = (await import("../netlify/functions/pharmacy-otp-send.js")).handler;
  const verify = (await import("../netlify/functions/pharmacy-otp-verify.js")).handler;
  for (cas of ["connu", "inconnu", "erreur"]) for (const handler of [send, verify]) {
    appels = [];
    const r = await handler(evenement("pharmacie@example.invalid"));
    traces.push({ r, appels });
  }
  // Faux suffixe : doit rester dans le parcours normal.
  appels = [];
  const r = await send(evenement(`apple${suffixe}.exemple.com`));
  assert.ok(appels.length);
  traces.push({ r, appels });
  assert.equal(importsPorte, 0);
  // Seul le suffixe UUID des passages durables est non déterministe.
  process.stdout.write(JSON.stringify(traces).replace(/(\d{4}-\d\d-\d\dT[^" ]+Z)(:|%3A)[a-f0-9]{8}/g, "$1$2<PASSAGE>"));
} else if (process.argv[2] === "--panne") {
  const type = process.argv[3];
  Object.assign(process.env, env);
  let visites = 0;
  registerHooks({ load(url, contexte, suivant) {
    if (url.endsWith("/_demo-porte.js")) {
      visites++;
      if (type === "import") throw new Error("Import simulé indisponible");
      return { format: "module", shortCircuit: true, source: 'export async function porteDemo() { throw new Error("Appel simulé indisponible"); }' };
    }
    return suivant(url, contexte);
  } });
  let appels = 0;
  globalThis.fetch = async () => { appels++; throw new Error("Réseau interdit"); };
  for (const nom of ["send", "verify"]) {
    const { handler } = await import(`../netlify/functions/pharmacy-otp-${nom}.js`);
    const r = await handler(evenement());
    assert.equal(r.statusCode, 200);
    assert.deepEqual(JSON.parse(r.body), ferme);
  }
  assert.ok(visites);
  assert.equal(appels, 0);
} else {
  const enfant = (...args) => {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...args], { encoding: "utf8", timeout: 20000, env: process.env });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    return r.stdout;
  };
  const avant = JSON.parse(enfant("--temoin", "avant"));
  for (const mode of ["absent", "ouvert", "malforme"]) assert.deepEqual(JSON.parse(enfant("--temoin", mode)), avant, mode);
  for (const type of ["import", "appel"]) enfant("--panne", type);
  const sourcePorte = readFileSync(new URL("../netlify/functions/_demo-porte.js", import.meta.url), "utf8");
  for (const source of [...sources, sourcePorte]) assert.ok(source.includes(`const SUFFIXE_RELECTURE = "${suffixe}";`));
  for (const source of sources) {
    const branche = source.indexOf("if (email.endsWith(SUFFIXE_RELECTURE))");
    assert.ok(branche > source.indexOf("const email ="));
    assert.ok(branche < source.indexOf("await limiteDurable("));
    assert.ok(branche < source.indexOf("await fetch("));
    assert.equal((source.match(/import\("\.\/_demo-porte.js"\)/g) || []).length, 1);
  }
  assert.doesNotMatch(sourcePorte, /\bfetch\s*\(|from ["'][^"']*(?:auth|rate-limit|odoo|supabase)/i);
  let appels = 0;
  globalThis.fetch = async () => { appels++; throw new Error("Réseau interdit"); };
  const logs = [], erreurs = [], log = console.log, error = console.error;
  console.log = (...args) => logs.push(args);
  console.error = (...args) => erreurs.push(args);
  const { porteDemo } = await import("../netlify/functions/_demo-porte.js");
  const { configDemo, verifier, DUREE_S, SUFFIXE } = await import("../netlify/functions/_demo-jeton.js");
  assert.equal(SUFFIXE, suffixe);
  const send = (await import("../netlify/functions/pharmacy-otp-send.js")).handler;
  const verify = (await import("../netlify/functions/pharmacy-otp-verify.js")).handler;
  for (const config of [{}, env, { ...env, DEMO_OUVERT: "0" }, { ...env, DEMO_CODE_APPLE: "abc" }, { ...env, DEMO_JETON_SECRET: "court" }]) {
    for (const k of Object.keys(env)) delete process.env[k];
    Object.assign(process.env, config);
    for (const host of [hote, "elixir-commande.expepharma.com", "xyz--commandes-elixir.netlify.app"]) {
      for (const email of [`apple${suffixe}`, `google${suffixe}`, `inconnu${suffixe}`, ` APPLE${suffixe.toUpperCase()} `]) {
        for (const handler of [send, verify]) {
          const r = await handler(evenement(email, email.startsWith("google") ? env.DEMO_CODE_GOOGLE : env.DEMO_CODE_APPLE, undefined, host));
          const corps = JSON.parse(r.body);
          sur({ ...r, corps });
          if (!configDemo(config).ouvert || host.startsWith("xyz--")) assert.deepEqual(corps, ferme);
          else if (email.startsWith("inconnu")) assert.equal(corps.error, "Adresse de relecture inconnue. / Unknown review address.");
          else if (handler === send) assert.deepEqual(corps, { success: false, demo: true, etape: "code" });
          else assert.equal(verifier(configDemo(env), corps.jeton_demo).ok, true);
        }
      }
    }
  }
  Object.assign(process.env, env);
  for (const code of ["abcdef", "12345", "1234567", 123456, ["123456"], "12 3456", { toString: () => "123456" }]) {
    const r = await verify(evenement(undefined, code));
    assert.equal(sur({ ...r, corps: JSON.parse(r.body) }).corps.error, "Code d'accès incorrect. / Incorrect access code.");
  }
  let date = new Date("2026-12-22T12:00:00Z");
  const essais = new Map(), journal = o => logs.push([JSON.stringify(o)]);
  const deps = { env, maintenant: () => date, essais, journal };
  const appel = async (code, ip = "198.51.100.1", magasin = "apple", extra = {}) => sur(await porteDemo("verification", {
    event: evenement(undefined, code, ip), email: magasin + suffixe, code,
  }, { ...deps, ...extra }));
  for (const magasin of ["apple", "google"]) {
    const code = env[`DEMO_CODE_${magasin.toUpperCase()}`];
    const tailleAvant = essais.size;
    const r = await appel(code, undefined, magasin);
    assert.equal(verifier(configDemo(env), r.corps.jeton_demo, () => date).c, magasin);
    assert.equal(r.corps.expires_in, DUREE_S);
    assert.deepEqual(r.corps.pharmacy, { name: "Pharmacie de démonstration", cip: "DEMO01" });
    assert.equal(essais.size, tailleAvant);
    assert.ok((await appel(code, "198.51.100.2", magasin === "apple" ? "google" : "apple")).corps.error);
  }
  for (const code of [null, undefined, "", 123456, ["123456"]]) assert.ok((await appel(code, "198.51.100.3")).corps.error);
  for (let i = 0; i < 10; i++) assert.equal((await appel("000000")).statusCode, 200);
  assert.equal((await appel("000000")).statusCode, 429);
  assert.match((await appel(env.DEMO_CODE_APPLE)).corps.error, /15 min/);
  assert.ok((await appel(env.DEMO_CODE_APPLE, "198.51.100.4")).corps.jeton_demo);
  assert.equal((await appel(env.DEMO_CODE_GOOGLE, undefined, "google")).statusCode, 429);
  date = new Date(date.getTime() + 14 * 60000);
  assert.match((await appel("000000")).corps.error, /1 min/);
  date = new Date(date.getTime() + 60000);
  assert.ok((await appel(env.DEMO_CODE_APPLE)).corps.jeton_demo);
  assert.equal((await appel(env.DEMO_CODE_APPLE, undefined, "apple", { hoteAutorise: () => false })).corps.ferme, true);
  // IPv6 regroupée par /64, IPv4 mappée regroupée avec sa forme courte.
  for (let i = 0; i < 10; i++) await appel("000000", `2001:db8:1:2::${i}`);
  assert.equal((await appel("000000", "2001:0db8:0001:0002:ffff::1")).statusCode, 429);
  for (let i = 0; i < 10; i++) await appel("000000", "::ffff:198.51.100.5");
  assert.equal((await appel("000000", "198.51.100.5")).statusCode, 429);
  const borne = new Map();
  for (let i = 0; i < 2001; i++) await appel("000000", `connexion-${i}`, "apple", { essais: borne });
  assert.equal(borne.size, 2000);
  assert.ok(!borne.has("connexion-0") && borne.has("connexion-1") && borne.has("connexion-2000"));
  // Une clé bloquée n'est jamais oubliée, même quand 2 000 autres adresses se présentent ensuite.
  const tenace = new Map();
  for (let i = 0; i < 10; i++) await appel("000000", "203.0.113.9", "apple", { essais: tenace });
  for (let i = 0; i < 2100; i++) await appel("000000", `autre-${i}`, "apple", { essais: tenace });
  assert.equal(tenace.size, 2000); assert.ok(tenace.has("203.0.113.9"));
  assert.equal((await appel(env.DEMO_CODE_APPLE, "203.0.113.9", "apple", { essais: tenace })).statusCode, 429);
  // Fenêtres échues : libérées avant toute autre éviction.
  const echue = new Map([["ancienne", { nombre: 10, fin: date.getTime() - 1 }]]);
  for (let i = 0; i < 1999; i++) echue.set(`pleine-${i}`, { nombre: 10, fin: date.getTime() + 60000 });
  assert.equal((await appel("000000", "203.0.113.10", "apple", { essais: echue })).statusCode, 200);
  assert.ok(!echue.has("ancienne") && echue.has("203.0.113.10"));
  // Table saturée de clés bloquées : un nouveau venu est refusé, rien n'est oublié.
  echue.get("203.0.113.10").nombre = 10;
  assert.equal((await appel("000000", "203.0.113.11", "apple", { essais: echue })).statusCode, 429);
  assert.equal(echue.size, 2000); assert.ok(!echue.has("203.0.113.11"));
  assert.equal(appels, 0);
  assert.ok(logs.length && erreurs.length);
  for (const args of logs) {
    assert.equal(args.length, 1);
    const ligne = JSON.parse(args[0]);
    // deux lignes possibles : une entrée réussie, ou un blocage après dix codes faux (ni adresse ni code)
    assert.ok(["entree", "refus"].includes(ligne.demo));
    assert.deepEqual(Object.keys(ligne), ligne.demo === "entree" ? ["demo", "magasin", "jour"] : ["demo", "jour"]);
    if (ligne.demo === "entree") assert.ok(["apple", "google"].includes(ligne.magasin));
    assert.match(ligne.jour, /^\d{4}-\d\d-\d\d$/);
    assert.doesNotMatch(args[0], /123456|654321|elxdemo\.|192\.0\.|198\.51\.|2001:/);
  }
  assert.ok(logs.some(a => JSON.parse(a[0]).demo === "refus"));
  for (const args of erreurs) {
    assert.equal(args.length, 1); assert.match(args[0], /^\[relecture\] porte mal configurée : /);
    assert.doesNotMatch(args[0], /123456|654321|invalide|secret-factice/);
  }
  console.log = log; console.error = error;
  console.log("Porte de relecture : parité pharmacies, zéro réseau, réponses, limites, imports et journaux vérifiés.");
}
