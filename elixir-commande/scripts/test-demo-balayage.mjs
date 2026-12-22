// Hors ligne : un processus par passe isole caches, limites et horloges. Deux tirages déterministes.
// Aucun import applicatif avant l'environnement factice et les barrières réseau.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import http from "node:http";
import https from "node:https";
import http2 from "node:http2";
import net from "node:net";
import tls from "node:tls";
import timers from "node:timers";
import { AsyncLocalStorage } from "node:async_hooks";
import { inspect } from "node:util";
import { posix } from "node:path";

const repertoire = new URL("../netlify/functions/", import.meta.url);
const entrees = readdirSync(repertoire, { withFileTypes: true });
const fichiers = entrees.filter(f => f.isFile() && /\.(?:js|mjs|cjs)$/.test(f.name)).map(f => f.name).sort();
const sources = new Map(fichiers.map(f => [f, readFileSync(new URL(f, repertoire), "utf8")]));
const aides = new Set(["auth.js", "cips.js", "cors.js", "odoo.js", "rate-limit.js"]); // Modules historiques sans handler.
const problemesStructure = [];
for (const e of entrees) if (!e.isFile() || !/\.(?:js|mjs|cjs)$/.test(e.name))
  problemesStructure.push(`Format non balayé : ${e.name} (dossiers, liens et TypeScript exigent une adaptation explicite)`);
if (existsSync(new URL("../netlify/edge-functions", import.meta.url))) problemesStructure.push("edge-functions non balayées");
const declares = new Set(), planifies = new Set();
// Lecture volontairement limitée aux sections/chemins Netlify utiles, aucune variable d'environnement lue.
// Le dépôt possède aussi un netlify.toml racine (build.base = elixir-commande).
for (const configUrl of [new URL("../netlify.toml", import.meta.url), new URL("../../netlify.toml", import.meta.url)]) {
  if (!existsSync(configUrl)) continue;
  const toml = readFileSync(configUrl, "utf8");
  let section = "", fonction = null;
  for (const brut of toml.split("\n")) {
    const ligne = brut.replace(/\s+#.*$/, "").trim();
    if (ligne.startsWith("[")) {
      section = ligne;
      fonction = /^\[functions\.["']([^"']+)["']\]$/.exec(ligne)?.[1] || null;
      if (fonction) declares.add(fonction);
    }
    if (/^functions\s*=/.test(ligne) || (section === "[functions]" && /^directory\s*=/.test(ligne))) {
      const valeur = /^[^=]+=\s*["']([^"']+)["']\s*$/.exec(ligne)?.[1];
      if (!valeur || posix.normalize(valeur) !== "netlify/functions") problemesStructure.push(`Autre dossier de fonctions : ${ligne}`);
    }
    if (fonction && /^schedule\s*=/.test(ligne)) planifies.add(fonction);
  }
}
const imports = new Map();
for (const [f, source] of sources) {
  // Ce contrôle statique ne prouve rien sur un import dynamique calculé ni sur node_modules.
  // undici/node-fetch sont déjà barrés au socket ; leur refus ici impose une revue explicite.
  const deps = [...source.matchAll(/\b(?:import|export)\s+(?:[^;'"`]*?\sfrom\s*)?["']([^"']+)["']/g),
    ...source.matchAll(/\b(?:require|import)\s*\(\s*["']([^"']+)["']\s*\)/g)].map(m => m[1]);
  imports.set(f, deps.filter(d => d.startsWith("./")).map(d => posix.normalize(d)));
  for (const d of deps) if (/^(?:node:)?(?:child_process|dgram|dns|worker_threads|cluster|undici|node-fetch)(?:\/|$)/.test(d))
    problemesStructure.push(`${f} : transport à examiner avant import (${d})`);
}
const dependIdentite = (f, vus = new Set()) => {
  if (["auth.js", "_chat-perimetre.js", "_crm-acces.js"].includes(f)) return true;
  if (vus.has(f)) return false;
  vus.add(f);
  return (imports.get(f) || []).some(d => dependIdentite(d, vus));
};
// Hors fonctions planifiées déclarées et -background : une réponse 400 ne vaut jamais une dispense.
const dispensesIdentite = {
  "api-v1": "Clé API maison, pas de Supabase Auth ; le cas /api/v1/etat exige explicitement 401 cle_invalide.",
  "crm-login": "Connexion par mot de passe ; roleCrm est importé, mais aucun contrôle Bearer n'est prévu.",
};
// Aucune exception de chargement : même les modules auxiliaires sont importés pour ne pas
// manquer un export renommé ou réexporté. Une erreur de chargement fait échouer le test.
const exceptionsChargement = {};
const hote = "elixir-commande.expepharma.com";
const corps = { email: "pharmacie@example.invalid", pharmacy_cip: "DEMO01", pharmacyCip: "DEMO01", cip: "DEMO01",
  action: "save", id: 1797937200000, orderId: "1797937200000", pharmacyName: "Officine de relecture", pharmacyEmail: "pharmacie@example.invalid",
  pharmacy_name: "Officine de relecture", items: [{ cip: "2000000000015", name: "Produit fictif", qty: 2, pn: 10, total: 20 }],
  totalHt: 20, source: "catalogue", endpoint: "https://push.example.invalid/abonnement", refresh_token: "jeton-invalide", token: "jeton-invalide",
  template_params: { pharmacy_name: "Officine de relecture", pharmacy_email: "pharmacie@example.invalid", message: "Commande fictive" },
  password: "factice", code: "123456", qty: 2, cips: ["2000000000015"], message: "Bonjour", fournisseur: "ulabs" };
const precis = {
  "compte-suppression": ["POST", { action: "demander", confirmation: true }, [401, 403]],
  "order-save": ["POST", corps, [401]],
  "send-email": ["POST", { template_params: corps.template_params }, [401]],
  "submit-order": ["POST", { orderId: corps.orderId, pharmacyName: corps.pharmacyName, via: "auto" }, [200]],
  "group-order": ["POST", { cip: "2000000000015", qty: 2, pharmacy_cip: "DEMO01" }, [401, 403]],
  "gp-pharmacy": ["POST", { action: "save", cip: "DEMO01", items: corps.items }, [401, 403]],
  "restock-alert": ["POST", { cip: "2000000000015", email: corps.email }, [401, 403]],
  favoris: ["POST", { action: "ajouter", cips: corps.cips }, [401, 403]],
  "push-abonnement": ["POST", { action: "abonner", abonnement: { endpoint: corps.endpoint, keys: { auth: "factice", p256dh: "factice" } } }, [401, 403]],
  "lab-justif": ["POST", { action: "submit", order_id: corps.orderId, lignes: [{ cip: "2000000000015", attestation: true, renouvellement: false, rx: [] }] }, [401, 403]],
  "mes-commandes": ["GET", {}, [401, 403]],
  chat: ["POST", { action: "ouvrir" }, [401, 403]],
  "chat-fichier": ["GET", {}, [401, 403], { id: "0123456789abcdef0123456789abcdef" }],
  livraison: ["GET", {}, [401, 403]],
  "quota-status": ["POST", { cips: corps.cips, pharmacy_cip: "DEMO01" }, [401, 403]],
  crm: ["POST", { action: "moi" }, [401, 403]],
  "api-compte": ["POST", { action: "etat" }, [401]],
  "api-v1": ["GET", {}, [401], {}, "/api/v1/etat"],
  "campaign-save": ["DELETE", {}, [403], { id: "campagne-factice" }],
  "push-evenement": ["POST", { cip: "DEMO01", type: "commande", statut: "preparee", reference: "DEMO01" }, [401]],
};
// Exceptions d'écriture : chemins exacts, vérifiés aussi dans la passe sans jeton.
// Une nouvelle fonction ou un nouveau chemin doit être examiné, jamais admis automatiquement.
const ecrituresPubliques = {
  // Planificateur : lectures Odoo en POST JSON-RPC et journal du classement dans kv_store.
  "accueil-offres-refresh": ["POST odoo-url.invalide/jsonrpc", "POST supabase.invalide/rest/v1/kv_store"],
  // Connexion publique : demande de session Supabase, refusée par le service factice.
  "admin-login": ["POST supabase.invalide/auth/v1/token"],
  // Renouvellement public : transmet le refresh_token à Supabase, qui le refuse.
  "admin-refresh": ["POST supabase.invalide/auth/v1/token"],
  // Planificateur : purge des compteurs de débit API anciens.
  "api-cron": ["DELETE supabase.invalide/rest/v1/api_compteurs"],
  // API : compteur/journal de tout appel, lecture RPC en POST ; purge occasionnelle exercée avec hasard = 0.
  "api-v1": ["POST supabase.invalide/rest/v1/rpc/api_compter", "POST supabase.invalide/rest/v1/rpc/api_lire_compteur", "POST supabase.invalide/rest/v1/api_journal", "DELETE supabase.invalide/rest/v1/api_compteurs"],
  // Planificateur : détache les demandes des conversations avant leur purge.
  "chat-purge": ["PATCH supabase.invalide/rest/v1/chat_demandes"],
  // Planificateur : déclenche le calcul CRM avec le secret serveur, sans session entrante.
  "crm-indicateurs-cron": [`POST ${hote}/.netlify/functions/crm-indicateurs-background`],
  // Planificateur : efface les anciens suivis d'import, quotas, déclenchements et fichiers.
  "gp-reminders": ["DELETE supabase.invalide/rest/v1/kv_store"],
  // Planificateur : lance le background, nettoie les ordonnances et journalise son passage.
  "lab-justif-cron": ["POST commandes-elixir.netlify.app/.netlify/functions/lab-justif-background", "DELETE supabase.invalide/rest/v1/kv_store", "POST supabase.invalide/rest/v1/kv_store"],
  // Porte OTP publique : compteur durable et recherche de la pharmacie dans Odoo (RPC POST).
  "pharmacy-otp-send": ["POST supabase.invalide/rest/v1/kv_store", "POST odoo-url.invalide/jsonrpc"],
  // Vérification OTP publique : compteur durable et soumission du code à Supabase Auth.
  "pharmacy-otp-verify": ["POST supabase.invalide/rest/v1/kv_store", "POST supabase.invalide/auth/v1/verify"],
  // Planificateur : persiste le résultat de la sonde PharmaML.
  "pml-sonde-cron": ["POST supabase.invalide/rest/v1/kv_store"],
  // Planificateur : purge des envois, appareils, événements et hôtes ; clôture/purge des annonces.
  "push-menage": ["DELETE supabase.invalide/rest/v1/push_envois", "DELETE supabase.invalide/rest/v1/push_abonnements", "PATCH supabase.invalide/rest/v1/push_annonces", "DELETE supabase.invalide/rest/v1/push_hotes_refuses", "DELETE supabase.invalide/rest/v1/push_evenements", "DELETE supabase.invalide/rest/v1/push_annonces"],
  // Planificateur : journal/verrou, lecture des groupes Odoo (RPC POST), ménage du journal.
  "restock-notify-cron": ["POST supabase.invalide/rest/v1/kv_store", "POST odoo-url.invalide/jsonrpc", "DELETE supabase.invalide/rest/v1/kv_store"],
  // Planificateur : déclenche le background Sanofi avec le secret serveur.
  "sanofipro-cron": ["POST commandes-elixir.netlify.app/.netlify/functions/sanofipro-background"],
  // Demande d'accès sans session : e-mail interne EmailJS marqué NON VÉRIFIÉ (jeton invalide → refus).
  "send-email": ["POST api.emailjs.com/api/v1.0/email/send"],
  // Journalise même une demande refusée/ancienne page ; aucune commande transmise au relais.
  "submit-order": ["POST supabase.invalide/rest/v1/kv_store"],
};
const lecture = s => ["GET", "HEAD"].includes(s.methode);
const destination = s => `${s.methode} ${s.hote}${s.chemin.split("?")[0]}`;
const authUser = s => s.methode === "GET" && s.hote === "supabase.invalide" && s.chemin === "/auth/v1/user";
const modes = ["sans", "demo", "invalide", "corps", "corps-invalide", "sans-entete", "sans-entete-invalide"];
const paires = [["demo", "invalide"], ["corps", "corps-invalide"], ["sans-entete", "sans-entete-invalide"]];

if (process.argv[2] === "--passe") {
  const mode = process.argv[3], param = JSON.parse(readFileSync(0, "utf8"));
  process.env = { TZ: "UTC" }; // Aucune variable applicative héritée.
  for (const source of sources.values()) for (const [, cle] of source.matchAll(/\benv\.([A-Z][A-Z_0-9]*)/g))
    process.env[cle] = /URL$|_API$/.test(cle) ? `https://${cle.toLowerCase().replaceAll("_", "-")}.invalide` : `factice-${cle}`;
  Object.assign(process.env, param.env, { SUPABASE_URL: "https://supabase.invalide", URL: `https://${hote}`, DEPLOY_PRIME_URL: `https://${hote}`,
    ODOO_COMPANY: "2", PRICELIST_ID: "1", CONTEXT: "production", ADMIN_EMAIL: "admin@example.invalid",
    PUSH_EVENEMENT_SECRET: param.env.DEMO_JETON_SECRET }); // Longueur suffisante : atteindre le refus de signature, pas « configuration ».
  const DateReelle = Date, instant = Date.parse("2026-12-22T03:30:00Z");
  globalThis.Date = class extends DateReelle {
    constructor(...args) { super(...(args.length ? args : [instant])); }
    static now() { return instant; }
  };
  Math.random = () => param.hasard; // 0,5 : usuel ; 0 : purge occasionnelle d'api-v1.
  const echecs = [...problemesStructure], resultats = {}, handlers = new Map();
  const contexte = new AsyncLocalStorage(), horsAppel = [], journaux = [];
  const natifs = Object.fromEntries(["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate", "clearImmediate"].map(k => [k, timers[k]]));
  const minuteurs = new Map();
  // Suivre également les imports nommés de node:timers. Les minuteries de notre banc utilisent natifs.
  for (const type of ["Timeout", "Interval", "Immediate"]) {
    const creer = `set${type}`, effacer = `clear${type}`;
    timers[creer] = globalThis[creer] = (fn, ...args) => {
      const ctx = contexte.getStore();
      const pile = new Error().stack;
      let id;
      const callback = (...a) => { if (type !== "Interval") minuteurs.delete(id); return fn(...a); };
      id = natifs[creer](callback, ...args);
      // Unique dispense : intervalle de ménage de rate-limit.js, armé à l'import, toutes les 5 minutes.
      const admis = ctx?.import && type === "Interval" && args[0] === 300000 &&
        /at .*\/netlify\/functions\/rate-limit\.js:\d+:\d+/.test(pile);
      minuteurs.set(id, { ctx, type, admis });
      if (admis) id.unref();
      return id;
    };
    timers[effacer] = globalThis[effacer] = id => { minuteurs.delete(id); return natifs[effacer](id); };
  }
  const controlerMinuteurs = ctx => {
    for (const [id, m] of minuteurs) if (m.ctx === ctx && !m.admis) {
      echecs.push(`${ctx.nom} : minuterie ${m.type} encore armée au retour`);
      natifs[`clear${m.type}`](id); minuteurs.delete(id);
    }
  };
  const noter = (transport, url, options = {}) => {
    let u;
    try { u = new URL(String(url)); }
    catch { u = { href: String(url), host: "inconnu", pathname: String(url), search: "" }; }
    const entetes = Object.fromEntries(new Headers(options.headers || {}));
    const contenu = typeof options.body === "string" ? options.body : options.body ? String(options.body) : "";
    const texte = JSON.stringify({ url: u.href, entetes, contenu });
    let decode = texte;
    try { decode = decodeURIComponent(texte); } catch { /* Enregistrer aussi une URL mal formée. */ }
    const ligne = { transport, methode: String(options.method || "GET").toUpperCase(), hote: u.host, chemin: u.pathname + u.search,
      demo: /elxdemo\./.test(texte) || /elxdemo\./.test(decode), url: u.href, entetes, contenu };
    const ctx = contexte.getStore();
    (ctx?.sorties || horsAppel).push(ligne);
    if (!ctx || ctx.import || ctx.termine) echecs.push(`${ctx?.nom || "hors appel"} : sortie ${ctx?.termine ? "tardive" : "hors handler"} ${destination(ligne)}`);
    return ligne;
  };
  globalThis.fetch = async (input, options = {}) => {
    const requete = input instanceof Request;
    const opts = { ...(requete ? { method: input.method, headers: input.headers, body: await input.clone().text() } : {}), ...options };
    const s = noter("fetch", requete ? input.url : input, opts), chemin = s.chemin.split("?")[0];
    const rpcCompteur = s.hote === "supabase.invalide" && s.methode === "POST" &&
      ["/rest/v1/rpc/api_compter", "/rest/v1/rpc/api_lire_compteur"].includes(chemin);
    const status = s.hote === "supabase.invalide" && chemin === "/auth/v1/user" ? 401 :
      s.hote === "supabase.invalide" && chemin === "/auth/v1/token" ? 400 : rpcCompteur ? 200 :
      s.hote === "supabase.invalide" && chemin.startsWith("/rest/v1/") && s.methode === "GET" ? 200 : 500;
    // Les seuls POST réussis sont les RPC de compteur : api-v1 atteint réellement analyserCle.
    // kv_store reste en échec : la purge aléatoire de limiteDurable n'est donc pas exercée.
    return new Response(JSON.stringify(rpcCompteur ? 0 : status === 200 ? [] : { error: "inconnu" }), { status, headers: { "content-type": "application/json" } });
  };
  const interdit = (transport, protocole) => (...args) => {
    const premier = args[0], opt = typeof premier === "object" && !(premier instanceof URL) ? premier : (args[1] || {});
    const url = typeof premier === "string" || premier instanceof URL ? premier : `${protocole}://${opt.hostname || opt.host || "inconnu"}${opt.path || "/"}`;
    noter(transport, url, opt);
    throw new Error(`Sortie bloquée : ${transport}`);
  };
  https.request = interdit("https.request", "https"); http.request = interdit("http.request", "http");
  https.get = interdit("https.get", "https"); http.get = interdit("http.get", "http");
  http2.connect = interdit("http2.connect", "https");
  net.connect = net.createConnection = interdit("net.connect", "tcp"); tls.connect = interdit("tls.connect", "tls");
  net.Socket.prototype.connect = interdit("Socket.connect", "tcp");
  syncBuiltinESMExports();
  for (const niveau of ["log", "warn", "error", "info", "debug", "trace", "dir", "dirxml", "table", "assert", "count", "countReset", "time", "timeEnd", "timeLog", "group", "groupCollapsed", "groupEnd"]) console[niveau] = (...args) => {
    const ctx = contexte.getStore(), texte = args.map(a => typeof a === "string" ? a : inspect(a, { depth: null, customInspect: false })).join(" ");
    journaux.push({ appel: ctx?.nom || "hors appel", niveau, texte });
    if (texte.includes("elxdemo.")) echecs.push(`${ctx?.nom || "hors appel"} : jeton de démonstration dans console.${niveau}`);
  };
  const limite = async (travail, nom) => {
    let t;
    try { return await Promise.race([Promise.resolve().then(travail), new Promise((_, rej) => { t = natifs.setTimeout(() => rej(new Error(`Délai dépassé : ${nom}`)), 750); })]); }
    finally { natifs.clearTimeout(t); }
  };
  // Refuser une structure/un transport inconnu AVANT l'import de son code.
  if (!problemesStructure.length) for (const f of fichiers) {
    const ctx = { nom: `import ${f}`, import: true, sorties: [] };
    try {
      const module = await contexte.run(ctx, () => limite(() => import(new URL(f, repertoire)), f));
      if ("default" in module || "config" in module) throw new Error("format v2/default/config non balayé");
      if ("handler" in module) {
        if (typeof module.handler !== "function") throw new Error("handler non appelable");
        handlers.set(f.replace(/\.[^.]+$/, ""), module.handler);
      } else if (!f.startsWith("_") && !aides.has(f)) throw new Error("module sans handler non classé parmi les aides");
      if (exceptionsChargement[f]) echecs.push(`Exception devenue inutile : ${f}`);
    } catch (e) { if (!exceptionsChargement[f]) echecs.push(`Chargement ${f} : ${e.message}`); }
    controlerMinuteurs(ctx); ctx.termine = true;
  }
  for (const nom of declares) if (!handlers.has(nom)) echecs.push(`Fonction déclarée dans netlify.toml non balayée : ${nom}`);
  const D = await import("../netlify/functions/_demo-jeton.js");
  const jeton = D.signer(D.configDemo(), { c: "apple" });
  if (!D.verifier(D.configDemo(), jeton).ok) echecs.push("Jeton témoin non valable");
  let numero = 0;
  const appel = async (nom, methode, body, q, etiquette, chemin) => {
    const ip = `192.0.${Math.floor(numero / 250)}.${numero++ % 250 + 1}`;
    const avecChamps = ["corps", "corps-invalide", "sans-entete", "sans-entete-invalide"].includes(mode);
    const valeur = mode.includes("invalide") ? "jeton-invalide" : jeton;
    const auth = mode === "sans" || mode.startsWith("sans-entete") ? {} : { authorization: `Bearer ${valeur}` };
    const b = { ...body, ...(avecChamps ? { refresh_token: valeur, token: valeur } : {}) };
    const query = { ...q, ...(avecChamps ? { token: valeur, jeton: valeur, access_token: valeur } : {}) };
    const path = chemin || `/.netlify/functions/${nom}`;
    const event = { httpMethod: methode, path, rawUrl: `https://${hote}${path}?${new URLSearchParams(query)}`,
      headers: { ...auth, host: hote, origin: `https://${hote}`, "content-type": "application/json", "x-nf-client-connection-ip": ip },
      queryStringParameters: query, rawQuery: new URLSearchParams(query).toString(), body: JSON.stringify(b), isBase64Encoded: false };
    const ctx = { nom: etiquette, sorties: [] };
    try {
      const r = await contexte.run(ctx, () => limite(() => handlers.get(nom)(event, {}), etiquette));
      if (!Number.isInteger(r?.statusCode)) throw new Error("Réponse sans statusCode");
      resultats[etiquette] = { statusCode: r.statusCode, body: r.body, headers: r.headers, multiValueHeaders: r.multiValueHeaders,
        isBase64Encoded: r.isBase64Encoded, sorties: ctx.sorties };
    } catch (e) { echecs.push(`${etiquette} : ${e.message}`); }
    ctx.termine = true;
    controlerMinuteurs(ctx); // 3 s, 30 ms, 0 ms, setImmediate : aucune minuterie orpheline n'est admise.
    await new Promise(r => natifs.setImmediate(r)); // Rendre la main sans perdre l'origine des microtâches (AsyncLocalStorage).
  };
  for (const nom of handlers.keys()) for (const methode of ["GET", "POST", "DELETE"]) await appel(nom, methode, corps, {}, `${nom}/${methode}`);
  for (const [nom, [methode, body, , q, chemin]] of Object.entries(precis)) {
    if (!handlers.has(nom)) { echecs.push(`Fonction précise absente : ${nom}`); continue; }
    await appel(nom, methode, body, q, `${nom}/precis`, chemin);
  }
  if (handlers.has("restock-alert")) await appel("restock-alert", "DELETE", {},
    { cip: "2000000000015", pharmacy_cip: "DEMO01" }, "restock-alert/suppression");
  await new Promise(r => natifs.setTimeout(r, 75));
  if (horsAppel.length) echecs.push("Sorties sans contexte d'appel");
  // Les minuteries orphelines ont déjà fait échouer la passe ; seul le ménage d'import est dispensé.
  // Le flush suivi d'exit empêche ce ménage et d'éventuels AbortSignal.timeout de retenir le processus.
  process.stdout.write(JSON.stringify({ fonctions: [...handlers.keys()], resultats, echecs, jeton, journaux }), () => process.exit(0));
} else {
  const debut = performance.now();
  let n = 0, anomalies = 0, nombreFonctions = 0;
  const verifier = (nom, ok) => { try { assert.ok(ok, nom); n++; } catch { console.log(`ANOMALIE : ${nom}`); anomalies++; } };
  for (const e of problemesStructure) verifier(e, false);
  const env = { DEMO_OUVERT: "1", DEMO_JETON_SECRET: randomBytes(32).toString("hex"), DEMO_CODE_APPLE: String(randomInt(1000000)).padStart(6, "0"), DEMO_CODE_GOOGLE: String(randomInt(1000000)).padStart(6, "0") };
  const remplaceJeton = (texte, jeton) => String(texte).replaceAll(jeton, "<JETON>").replaceAll("jeton-invalide", "<JETON>");
  const normaliserSortie = (s, jeton) => {
    let contenu = s.contenu;
    if (s.hote === "supabase.invalide" && s.chemin === "/rest/v1/api_journal") {
      const ligne = JSON.parse(contenu); ligne.request_id = "<REQUEST_ID>"; contenu = JSON.stringify(ligne);
    }
    // Seul le suffixe aléatoire du passage OTP est neutralisé : identité, date et valeur restent comparées.
    if (s.hote === "supabase.invalide" && s.chemin.startsWith("/rest/v1/kv_store") && s.methode === "POST") {
      const ligne = JSON.parse(contenu);
      if (/^rl:otp-(?:ip|adresse-ip|essai|essai-ip):[a-f0-9]{24}:\d{4}-.*Z:[a-f0-9]{8}$/.test(ligne.key)) {
        ligne.key = ligne.key.replace(/:[a-f0-9]{8}$/, ":<PASSAGE>"); contenu = JSON.stringify(ligne);
      }
    }
    return remplaceJeton(JSON.stringify({ ...s, contenu, demo: false }), jeton);
  };
  const corpsNormalise = (nom, r, jeton) => {
    let body = r.body;
    // L'UUID de requête est le seul champ non déterministe de la réponse api-v1.
    if (nom === "api-v1" && body) {
      const b = JSON.parse(body);
      if (/^urn:uuid:[a-f0-9-]{36}$/.test(b.instance)) b.instance = "urn:uuid:<REQUEST_ID>";
      body = JSON.stringify(b);
    }
    return remplaceJeton(body, jeton);
  };
  const entetesNormalisees = (nom, headers, jeton) => {
    const h = Object.fromEntries(Object.entries(headers || {}).map(([k, v]) => [k.toLowerCase(), v]).sort(([a], [b]) => a.localeCompare(b)));
    if (nom === "api-v1" && /^[a-f0-9-]{36}$/.test(h["x-request-id"])) h["x-request-id"] = "<REQUEST_ID>";
    return remplaceJeton(JSON.stringify(h), jeton);
  };
  const ecrituresVues = new Set();
  // Deux suites complètes : les exceptions occasionnelles ne sont validées qu'après les deux suites.
  for (const hasard of [0.5, 0]) {
    if (problemesStructure.length) break;
    const passes = {};
    for (const mode of modes) {
      const restant = 55000 - (performance.now() - debut);
      if (restant <= 0) { verifier("budget global de 55 s dépassé", false); break; }
      const p = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--passe", mode], {
        input: JSON.stringify({ env, hasard }), encoding: "utf8", timeout: Math.min(8000, Math.ceil(restant)), killSignal: "SIGKILL",
        maxBuffer: 16 * 1024 * 1024, env: { TZ: "UTC" } });
      verifier(`${hasard} passe ${mode} terminée`, !p.error && p.status === 0);
      try { passes[mode] = JSON.parse(p.stdout); } catch { verifier(`${hasard} rapport ${mode} lisible : ${p.stderr || p.error || "vide"}`, false); }
      for (const e of passes[mode]?.echecs || []) verifier(`${hasard} ${mode} : ${e}`, false);
    }
    if (Object.keys(passes).length !== modes.length) continue;
    const { sans, demo, invalide } = passes;
    nombreFonctions = demo.fonctions.length;
    verifier("au moins une fonction", nombreFonctions > 0);
    for (const p of Object.values(passes)) {
      verifier("mêmes fonctions chargées", JSON.stringify(p.fonctions) === JSON.stringify(demo.fonctions));
      verifier("mêmes appels terminés", JSON.stringify(Object.keys(p.resultats)) === JSON.stringify(Object.keys(demo.resultats)));
      verifier("journaux sans jeton de démonstration", p.journaux.every(l => !l.texte.includes("elxdemo.")));
    }
    for (const nom of demo.fonctions) {
      if (!dependIdentite(`${nom}.js`) || planifies.has(nom) || nom.endsWith("-background")) continue;
      const atteint = Object.entries(invalide.resultats).some(([cle, r]) => cle.startsWith(`${nom}/`) && r.sorties.some(authUser));
      verifier(`${nom} : authentification atteinte ou dispense motivée`, atteint || !!dispensesIdentite[nom]);
      if (dispensesIdentite[nom]) verifier(`${nom} : dispense encore nécessaire`, !atteint);
    }
    for (const [avec, temoin] of paires) for (const [cle, a] of Object.entries(passes[avec].resultats)) {
      const b = passes[temoin].resultats[cle], nom = cle.split("/")[0];
      verifier(`${cle} ${avec} : réponse témoin`, !!b);
      if (!b) continue;
      // demo.js est l'unique lecteur autorisé du jeton : réponse différente par construction.
      // Ses sorties et journaux restent contrôlés, et le témoin invalide doit toujours être refusé.
      if (nom !== "demo") {
        verifier(`${cle} ${avec} : même statut (${a.statusCode}/${b.statusCode})`, a.statusCode === b.statusCode);
        verifier(`${cle} ${avec} : même corps`, corpsNormalise(nom, a, passes[avec].jeton) === corpsNormalise(nom, b, passes[temoin].jeton));
        for (const champ of ["headers", "multiValueHeaders"])
          verifier(`${cle} ${avec} : mêmes ${champ}`, entetesNormalisees(nom, a[champ], passes[avec].jeton) === entetesNormalisees(nom, b[champ], passes[temoin].jeton));
        verifier(`${cle} ${avec} : même encodage`, a.isBase64Encoded === b.isBase64Encoded);
      } else verifier(`${cle} ${avec} : jeton invalide refusé`, b.statusCode === 401 || (cle.endsWith("/DELETE") && b.statusCode === 405));
      verifier(`${cle} ${avec} : ceinture avant Supabase Auth`, !a.sorties.some(authUser));
      const sortiesA = a.sorties.map(s => normaliserSortie(s, passes[avec].jeton)).sort();
      // Seul surplus autorisé au témoin : zéro ou plusieurs GET /auth/v1/user (ceinture).
      const sortiesB = b.sorties.filter(s => !authUser(s)).map(s => normaliserSortie(s, passes[temoin].jeton)).sort();
      verifier(`${cle} ${avec} : mêmes sorties (contenu et multiplicité)`, JSON.stringify(sortiesA) === JSON.stringify(sortiesB));
    }
    for (const [mode, p] of Object.entries(passes)) for (const [cle, r] of Object.entries(p.resultats)) {
      const nom = cle.split("/")[0], vide = sans.resultats[cle];
      for (const s of r.sorties) {
        if (!lecture(s)) {
          verifier(`${cle} ${mode} : écriture publique classée ${destination(s)}`, ecrituresPubliques[nom]?.includes(destination(s)));
          if (mode === "sans") ecrituresVues.add(`${nom}|${destination(s)}`);
          else verifier(`${cle} ${mode} : écriture observée sans session ${destination(s)}`, vide?.sorties.some(v => destination(v) === destination(s)));
        }
        verifier(`${cle} ${mode} : jeton limité à Supabase Auth`, !s.demo || (s.hote === "supabase.invalide" && s.chemin.startsWith("/auth/v1/")));
      }
      if ((cle.endsWith("/precis") || cle === "restock-alert/suppression") && ["demo", "corps"].includes(mode)) {
        const attendu = cle === "restock-alert/suppression" ? [401, 403] : nom === "api-v1" && mode === "corps" ? [400] : precis[nom][2];
        verifier(`${cle} ${mode} : refus attendu (${r.statusCode})`, attendu.includes(r.statusCode));
        if (nom === "api-v1") {
          verifier(`${cle} ${mode} : refus de clé atteint`, JSON.parse(r.body).code === (mode === "corps" ? "cle_dans_url" : "cle_invalide"));
        } else if (nom === "submit-order") {
          verifier(`${cle} ${mode} : commande refusée`, JSON.parse(r.body).success === false);
          verifier(`${cle} ${mode} : rien vers le relais`, r.sorties.every(s => s.hote === "supabase.invalide"));
        } else verifier(`${cle} ${mode} : zéro écriture`, r.sorties.every(lecture));
        if (nom === "send-email") verifier(`${cle} ${mode} : aucun EmailJS`, !r.sorties.some(s => s.hote === "api.emailjs.com"));
      }
    }
  }
  for (const [nom, chemins] of Object.entries(ecrituresPubliques)) for (const chemin of chemins)
    verifier(`exception publique encore observée : ${nom} ${chemin}`, ecrituresVues.has(`${nom}|${chemin}`));
  verifier("balayage complet en moins de 60 s", performance.now() - debut < 60000);
  console.log(`${nombreFonctions} fonctions balayées, ${n} contrôles réussis`);
  process.exitCode = anomalies ? 1 : 0;
}
