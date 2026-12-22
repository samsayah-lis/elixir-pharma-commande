import assert from "node:assert/strict";
process.env = { GP_ADMIN_MAIL: "equipe@exemple.test", GP_KEY_SECRET: "secret-factice", TZ: "UTC" };
globalThis.fetch = () => { throw new Error("Réseau interdit"); };
const intervalle = globalThis.setInterval;
globalThis.setInterval = (...a) => intervalle(...a).unref();
const { traiter } = await import("../netlify/functions/compte-suppression.js");
globalThis.setInterval = intervalle;
const { numeroDemande, dateParis, empreinte, A_FAIRE, echapper, borner, mailRappel, causeEnvoi, messageRappel } = await import("../netlify/functions/_compte-suppression.js");
const date = new Date("2026-12-31T23:30:00Z"), email = "titulaire@exemple.test", cip = "9999999";
const alea = n => { assert.equal(n, 2); return Buffer.from("ab12", "hex"); };
let ip = 0;
const evenement = () => ({ httpMethod: "POST", headers: { authorization: "Bearer jeton-factice", "x-nf-client-connection-ip": `192.0.2.${++ip}` }, body: JSON.stringify({ action: "demander", confirmation: true }) });
function contexte(overrides = {}) {
  const mails = [], ecritures = [], lectures = [], journaux = [];
  const deps = { verifier: async () => ({ email: email.toUpperCase(), cip }), maintenant: () => date, alea,
    envoyerMail: async m => { mails.push(m); return { sent: true }; },
    kv: { lire: async k => { lectures.push(k); return null; }, ecrire: async (...a) => { ecritures.push(a); } },
    lirePharmacie: async adresse => { assert.equal(adresse, email); return { name: "Officine <script> & exemple" }; },
    journal: o => journaux.push(o), ...overrides };
  return { deps, mails, ecritures, lectures, journaux };
}
async function appel(c, event = evenement(), statut = 200) {
  const r = await traiter(event, c.deps);
  assert.equal(r.statusCode, statut); assert.equal(r.headers["Cache-Control"], "no-store");
  assert.equal(c.journaux.length, event.httpMethod === "OPTIONS" ? 0 : 1);   // la pré-requête du navigateur ne laisse pas de ligne
  const trace = JSON.stringify(c.journaux).toLowerCase();   // l'identité rend l'adresse en majuscules : comparaison sans casse
  for (const secret of [email, cip, "jeton-factice"]) assert(!trace.includes(secret.toLowerCase()));
  return r.body ? JSON.parse(r.body) : null;
}
for (const [method, host, statut] of [["OPTIONS", "", 200], ["GET", "", 405], ["POST", "test--commandes-elixir.netlify.app", 404]]) {
  const c = contexte({ verifier: () => assert.fail("identité appelée") }), e = evenement(); e.httpMethod = method; e.headers.host = host;
  await appel(c, e, statut); assert.equal(c.mails.length, 0);
}
for (const [identite, statut, code] of [[null, 401, "reconnexion"], [{ isAdmin: true }, 403, "admin"], [{ cip: " " }, 403, "fiche"], ["panne", 503, "indisponible"]]) {
  for (const jeton of ["", "Bearer invalide"]) {
    const c = contexte({ verifier: async t => { assert.equal(t, jeton.replace("Bearer ", "")); if (identite === "panne") throw { indisponible: true }; return identite; } });
    const e = evenement(); e.headers.authorization = jeton;
    Object.defineProperty(e, "body", { get() { assert.fail("corps lu avant identité"); } });
    assert.equal((await appel(c, e, statut)).error, code);
    assert.equal(c.mails.length + c.ecritures.length + c.lectures.length, 0);
  }
}
for (const [body, statut] of [["x".repeat(2001), 413], ["{", 400], ["null", 400], ['{"action":"demander"}', 400], ['{"action":"autre","confirmation":true}', 400], ['{"action":"demander","confirmation":"true"}', 400]]) {
  const c = contexte(); assert.equal((await appel(c, { ...evenement(), body }, statut)).error, "requete");
  assert.equal(c.mails.length + c.ecritures.length + c.lectures.length, 0);
}
const c = contexte(), e = evenement(); e.body = JSON.stringify({ action: "demander", confirmation: true, email: "intrus@exemple.test", origine: "appli-ios" });
const r = await appel(c, e);
assert.deepEqual(r, { ok: true, numero: "SUP-20270101-AB12", le: date.toISOString(), accuse: true });
assert.equal(c.mails.length, 2); assert.equal(c.mails[0].to, "equipe@exemple.test"); assert.equal(c.mails[0].replyTo, email);
assert.equal(c.mails[1].to, email); assert.equal(c.mails[1].replyTo, "equipe@exemple.test");
for (const texte of [r.numero, email, cip, "Appli iPhone", "À faire", ...A_FAIRE]) assert(c.mails[0].html.includes(echapper(texte)));
assert(c.mails[0].html.includes("&lt;script&gt;")); assert(!c.mails[0].html.includes("<script>"));
assert(!JSON.stringify(c.mails).includes("intrus@exemple.test"));
assert.match(c.ecritures[0][0], /^compte_suppr:[a-f0-9]{32}$/);
assert.deepEqual(c.ecritures.map(([, v]) => v), [{ numero: r.numero, le: r.le, attente: true }, { numero: r.numero, le: r.le }]); assert(!JSON.stringify(c.ecritures).includes(email));
assert.equal(c.journaux[0].code, "demande");
for (const mode of ["refus", "exception", "delai", "cle_absente", "http_429"]) {
  let envois = 0;
  const c = contexte({ envoyerMail: () => { envois++; if (mode === "exception") throw new Error(email); return mode === "delai" ? new Promise(() => {}) : { sent: false, reason: mode === "cle_absente" ? "RESEND_API_KEY absent des variables Netlify"  : mode === "http_429" ? "HTTP 429" : `${email} ${cip} jeton-factice` }; } });
  const debut = Date.now(); assert.equal((await appel(c, evenement(), 503)).error, "envoi");
  if (mode === "delai") assert(Date.now() - debut >= 3900 && Date.now() - debut < 5000);
  // Échec connu : la marque provisoire est réécrite avec « echec » (verrou levé). Délai dépassé : issue inconnue, le verrou reste.
  assert.deepEqual(c.ecritures.map(([, v]) => v), [{ numero: r.numero, le: r.le, attente: true }, ...(mode === "delai" ? [] : [{ numero: r.numero, le: r.le, attente: true, echec: true }])]);
  assert.equal(envois, 1); assert.equal(c.journaux[0].code, "envoi"); assert.equal(c.journaux[0].cause, mode); assert.equal(c.journaux[0].numero, r.numero);
}
for (const delai of [false, true]) {
  let n = 0; const c = contexte({ envoyerMail: () => ++n === 1 ? { sent: true } : delai ? new Promise(() => {}) : { sent: false } });
  const debut = Date.now();
  assert.equal((await dansDelai(() => appel(c), 3500)).accuse, false); assert.equal(c.ecritures.length, 2); assert.equal(n, 2);
  assert(Date.now() - debut < 3500, "accusé borné à 3 s");
}
for (const jours of [1, 30, 31]) {
  const c = contexte(); c.deps.kv.lire = async () => ({ numero: r.numero, le: new Date(date - jours * 86400e3).toISOString() });
  const reponse = await appel(c); assert.equal(!!reponse.deja, jours < 30); assert.equal(c.mails.length, jours < 30 ? 1 : 2);
}
for (const operation of ["lire", "ecrire"]) {
  const c = contexte(); c.deps.kv[operation] = async () => { throw new Error(email); };
  assert.equal((await appel(c)).ok, true); assert.equal(c.mails.length, 2);
}
for (const origine of ["appli-android", "inconnue"]) {
  const c = contexte({ lirePharmacie: async () => { throw new Error("panne"); } });
  await appel(c, { ...evenement(), body: JSON.stringify({ action: "demander", confirmation: true, origine }) });
  assert(c.mails[0].html.includes(origine === "appli-android" ? "Appli Android" : "Site"));
  assert(c.mails[0].subject.includes(email));
}
// Stock partagé en mémoire : les assertions portent sur l'état effectivement conservé.
function stock(initial = null) {
  let valeur = initial;
  const ecritures = [];
  return { lire: async () => valeur, ecrire: async (cle, v) => { valeur = v; ecritures.push([cle, v]); },
    valeur: () => valeur, ecritures };
}
const ancienne = { numero: "SUP-20261230-CDEF", le: new Date(date - 86400e3).toISOString() };
const sansFiche = () => assert.fail("le rappel ne lit pas la fiche");
const memoire = stock(ancienne);
for (const rappelAttendu of [true, false]) {
  const c = contexte({ kv: memoire, lirePharmacie: sansFiche });
  const reponse = await appel(c);
  assert.deepEqual(reponse, { ok: true, deja: true, ...ancienne });
  assert.equal(c.mails.length, rappelAttendu ? 1 : 0);
  if (rappelAttendu) {
    assert(c.mails[0].subject.startsWith("Rappel —")); assert(c.mails[0].subject.includes(ancienne.numero));
    assert.equal(c.mails[0].to, "equipe@exemple.test"); assert.equal(c.mails[0].replyTo, email);
    for (const texte of [email, cip, "Site", ancienne.numero, "(Paris)", "Si la première demande a été annulée"]) assert(c.mails[0].html.includes(texte));
  }
  assert.deepEqual(memoire.valeur(), { ...ancienne, rappel: date.toISOString() });
  assert.equal(memoire.ecritures.length, 1);
}
for (const rappel of [new Date(date - 86400e3 - 1).toISOString(), new Date(+date + 1000).toISOString(), "illisible"]) {
  const kv = stock({ ...ancienne, rappel });
  const c = contexte({ kv, lirePharmacie: sansFiche });
  assert.equal((await appel(c)).deja, true); assert.equal(c.mails.length, 1); assert.equal(kv.valeur().rappel, date.toISOString());
}
for (const [reason, cause] of [["HTTP 429", "http_429"], ["RESEND_API_KEY absent des variables Netlify", "cle_absente"], [`Recipient absent ${email}`, "refus"], ["envoi impossible (fetch failed)", "reseau"], [email, "refus"]]) {
  const kv = stock(ancienne), c = contexte({ kv, lirePharmacie: sansFiche, envoyerMail: async () => ({ sent: false, reason }) });
  const refus = await appel(c, evenement(), 503);
  // La demande d'origine reste enregistrée : le message le dit, avec son numéro, et l'appareil reste connecté (503).
  assert.equal(refus.error, "envoi"); assert.equal(refus.numero, ancienne.numero); assert.equal(refus.message, messageRappel(ancienne.numero));
  assert(refus.message.includes("déjà enregistrée"));
  assert.deepEqual(kv.valeur(), ancienne); assert.equal(kv.ecritures.length, 0);
  assert.equal(c.journaux[0].cause, cause); assert.equal(causeEnvoi(reason), cause);
}
// Réponse perdue, la pharmacie recommence dans les 10 minutes : « déjà enregistrée », sans déranger l'équipe.
for (const [age, rappels] of [[11000, 0], [599999, 0], [600000, 1]]) {
  const jeune = { ...ancienne, le: new Date(date - age).toISOString() }, kv = stock(jeune);
  const c = contexte({ kv, lirePharmacie: sansFiche });
  assert.equal((await appel(c)).deja, true); assert.equal(c.mails.length, rappels); assert.equal(kv.ecritures.length, rappels);
}
// Lecture en échec alors qu'une marque définitive existe : rien n'est écrit avant l'envoi, donc rien n'est écrasé si l'envoi échoue.
{
  const kv = stock(ancienne); kv.lire = async () => { throw new Error(email); };
  const c = contexte({ kv, envoyerMail: async () => ({ sent: false, reason: "HTTP 500" }) });
  assert.equal((await appel(c, evenement(), 503)).error, "envoi");
  assert.deepEqual(kv.valeur(), ancienne); assert.equal(kv.ecritures.length, 0);
}
// Refus : le journal dit lequel (valeurs fermées), jamais qui.
{
  const c = contexte({ verifier: async () => null }); await appel(c, evenement(), 401);
  assert.deepEqual(c.journaux[0], { evt: "compte_suppression", code: "erreur", statut: 401, motif: "reconnexion" });
}
// Échappement du rappel, y compris les champs provenant de l'identité.
const rappelHtml = mailRappel({ ...ancienne, email: "<script>@exemple.test", cip: "<script>", origine: "appli-ios" }).html;
assert(!rappelHtml.includes("<script>")); assert(rappelHtml.includes("&lt;script&gt;")); assert(rappelHtml.includes("Appli iPhone"));
for (const [age, echec] of [[0], [9999], [10000], [11000], [2000, true]]) {
  const initiale = { ...ancienne, le: new Date(date - age).toISOString(), attente: true, ...(echec ? { echec } : {}) }, kv = stock(initiale);
  const c = contexte({ kv });
  if (age < 10000 && !echec) {
    assert.equal((await appel(c, evenement(), 503)).error, "envoi"); assert.equal(c.journaux[0].cause, "en_cours");
    assert.equal(c.mails.length, 0); assert.equal(kv.ecritures.length, 0); assert.deepEqual(kv.valeur(), initiale);
  } else {   // 10 s passées, ou échec connu de l'essai précédent (essai refait 2 s après) : même numéro, envoi tenté
    const resultat = await appel(c); assert.equal(resultat.numero, ancienne.numero); assert.equal(resultat.le, date.toISOString());
    assert(c.mails[0].subject.includes(ancienne.numero));
    assert.deepEqual(kv.ecritures.map(([, v]) => v), [
      { numero: ancienne.numero, le: date.toISOString(), attente: true }, { numero: ancienne.numero, le: date.toISOString() },
    ]);
  }
}
for (const initiale of [{ ...ancienne, numero: "SUP-X" }, { ...ancienne, le: new Date(+date + 1000).toISOString() }, { ...ancienne, le: "illisible" },
  { ...ancienne, attente: true, le: new Date(date - 30 * 86400e3).toISOString() }]) {
  const kv = stock(initiale), c = contexte({ kv });
  const resultat = await appel(c); assert.equal(resultat.numero, r.numero); assert.notEqual(resultat.numero, initiale.numero);
  assert.equal(c.mails.length, 2); assert.equal(resultat.deja, undefined);
}
// Ordre : la marque provisoire est visible avant le premier envoi ; la définitive avant l'accusé.
{
  const kv = stock(); let envois = 0;
  const c = contexte({ kv, envoyerMail: async () => {
    assert.deepEqual(kv.valeur(), { numero: r.numero, le: r.le, ...(envois++ === 0 ? { attente: true } : {}) });
    return { sent: true };
  } });
  await appel(c); assert.equal(envois, 2);
}
// Chaque phase muette est bornée ; le garde-fou externe fait échouer rapidement une suppression de borne.
async function dansDelai(operation, maximum) {
  let t;
  const debut = performance.now();
  try {
    const resultat = await Promise.race([operation(), new Promise((_, rejeter) => { t = setTimeout(() => rejeter(new Error("borne dépassée")), maximum); })]);
    assert(performance.now() - debut < maximum); return resultat;
  } finally { clearTimeout(t); }
}
const muet = () => new Promise(() => {});
for (const phase of ["provisoire", "definitive", "fiche", "lecture", "rappel"]) {
  const kv = stock(phase === "rappel" ? ancienne : null), ecrire = kv.ecrire;
  kv.ecrire = (cle, v) => (phase === "provisoire" && v.attente) || (phase === "definitive" && !v.attente) || phase === "rappel" ? muet() : ecrire(cle, v);
  if (phase === "lecture") kv.lire = muet;
  const c = contexte({ kv, ...(phase === "fiche" ? { lirePharmacie: muet } : {}) });
  assert.equal((await dansDelai(() => appel(c), 2500)).ok, true);
}
// Deux écritures muettes consécutives : deux bornes de 1,5 s, soit 3 s au total.
{
  const c = contexte({ kv: { lire: async () => null, ecrire: muet } });
  assert.equal((await dansDelai(() => appel(c), 3500)).ok, true);
}
// Deux appels à la même milliseconde, les deux lectures avant toute écriture : pas de verrou en base, donc deux numéros et deux
// e-mails à l'équipe. Comportement ACCEPTÉ (docs/appli-stores.md, section 12) : ce test le fige, il ne le souhaite pas.
{
  const kv = stock(); let n = 0;
  const hasard = () => Buffer.from(++n === 1 ? "ab12" : "cd34", "hex");
  const a = contexte({ kv, alea: hasard }), b = contexte({ kv, alea: hasard });
  const [ra, rb] = await Promise.all([appel(a), appel(b)]);
  assert.notEqual(ra.numero, rb.numero);
  assert.equal([...a.mails, ...b.mails].filter(m => m.to === "equipe@exemple.test").length, 2);
}
// Écriture définitive en échec : la demande est partie (200), le journal le signale.
{
  const kv = stock(), ecrire = kv.ecrire; kv.ecrire = (cle, v) => v.attente ? ecrire(cle, v) : Promise.reject(new Error(email));
  const c = contexte({ kv }); assert.equal((await appel(c)).ok, true); assert.equal(c.journaux[0].marque, "non_ecrite");
}
// Les lectures concurrentes sont ordonnées pour que la seconde observe l'écriture provisoire de la première.
{
  const kv = stock(); let lectures = 0, liberer;
  const provisoire = new Promise(resolve => { liberer = resolve; }), ecrire = kv.ecrire;
  kv.lire = async () => { if (++lectures === 2) await provisoire; return kv.valeur(); };
  kv.ecrire = async (cle, v) => { await ecrire(cle, v); if (v.attente) liberer(); };
  const a = contexte({ kv }), b = contexte({ kv });
  const [ra, rb] = await Promise.all([appel(a), appel(b, evenement(), 503)]);
  assert.equal(ra.ok, true); assert.equal(rb.error, "envoi");
  const equipe = [...a.mails, ...b.mails].filter(m => m.to === "equipe@exemple.test");
  assert.equal(equipe.length, 1); assert(equipe[0].subject.includes(ra.numero));
}
// Exception inattendue : conserver le type pour diagnostiquer, jamais le message.
{
  const c = contexte({ alea: () => { throw new TypeError(`${email} ${cip} jeton-factice`); } });
  assert.equal((await appel(c, evenement(), 503)).error, "indisponible");
  assert.deepEqual(c.journaux[0], { evt: "compte_suppression", code: "erreur", statut: 503, motif: "indisponible", name: "TypeError" });
}
// Quota mémoire : le septième appel est refusé avant toute nouvelle vérification.
const quota = evenement(); let verifications = 0;
for (let i = 0; i < 7; i++) {
  const c = contexte({ verifier: async () => { verifications++; return null; } });
  await appel(c, quota, i < 6 ? 401 : 429);
}
assert.equal(verifications, 6);
// Le budget global raccourcit les étapes suivantes : une identité lente ne lance pas un envoi après l'échéance.
const horloge = Date.now; let temps = 0;
Date.now = () => temps;
try {
  const c = contexte({ verifier: async () => { temps = 9001; return { email, cip }; } });
  await appel(c, evenement(), 503);
  assert.equal(c.mails.length + c.ecritures.length + c.lectures.length, 0);
} finally { Date.now = horloge; }
// Budget presque consommé : la borne globale réduit celle de l'accusé et retire sa minuterie.
Date.now = () => temps;
try {
  temps = 0;
  let envois = 0;
  const c = contexte({ envoyerMail: () => { if (++envois === 1) { temps = 8500; return { sent: true }; } return muet(); } });
  const resultat = await dansDelai(() => appel(c), 750);
  assert.equal(resultat.accuse, false); assert.equal(envois, 2);
} finally { Date.now = horloge; }
assert.equal(numeroDemande(date, alea), "SUP-20270101-AB12"); assert.equal(dateParis(date), "01/01/2027");
assert.match(empreinte(email), /^[a-f0-9]{32}$/); assert.notEqual(empreinte(email, "autre"), empreinte(email));
// Les enveloppes retirent leurs propres minuteurs sur succès, exception et délai.
const minuterie = globalThis.setTimeout, retirer = globalThis.clearTimeout, actifs = new Set();
globalThis.setTimeout = (...a) => { const t = minuterie(...a); actifs.add(t); return t; };
globalThis.clearTimeout = t => { actifs.delete(t); retirer(t); };
try {
  assert.equal(await borner(() => 1, 10), 1);
  await assert.rejects(borner(() => { throw new Error("test"); }, 10));
  await assert.rejects(borner(() => new Promise(() => {}), 10));
  await appel(contexte()); assert.equal(actifs.size, 0);
} finally { globalThis.setTimeout = minuterie; globalThis.clearTimeout = retirer; }
console.log("compte-suppression : tous les contrôles réussis (sans réseau)");
