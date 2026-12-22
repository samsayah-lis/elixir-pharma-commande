import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { interpreter, CONFIRMATION, ECHEC } from "../src/compte/etats.js";
const lire = nom => readFileSync(new URL(`../src/${nom}`, import.meta.url), "utf8");
const succes = { ok: true, numero: 'SUP-20261222-1234', le: '2026-12-22T12:00:00Z', accuse: true };
let r = interpreter(200, succes);
assert.equal(r.etat, 'termine'); assert.equal(r.textes[0], 'Demande enregistrée (n° SUP-20261222-1234).');
assert(r.textes[1].includes('30 jours') && r.textes[1].includes('ne recevra plus de notifications'));
r = interpreter(200, { ...succes, deja: true });
assert.equal(r.textes[0], 'Votre demande n° SUP-20261222-1234 du 22 décembre 2026 est déjà enregistrée.');
r = interpreter(200, { ...succes, accuse: false }); assert(r.textes.at(-1).includes('gardez ce numéro'));
r = interpreter(200, { ...succes, accuse: false, exemple: true });
assert(r.textes[1].includes("Rien n'a été envoyé ni supprimé")); assert(!r.textes.join(' ').includes('gardez ce numéro')); assert(!r.textes.join(' ').includes('Un e-mail'));
for (const [statut, corps, attendu] of [[401, {}, 'Votre session a expiré'], [429, {}, "Trop d'essais"], [503, { message: 'Réessayez plus tard' }, 'Réessayez plus tard'], [503, {}, ECHEC], [403, { error: 'fiche' }, 'Cette demande ne peut pas être enregistrée ici pour ce compte'], [403, { error: 'admin' }, 'Cette demande ne peut pas être enregistrée ici pour ce compte'], [0, {}, ECHEC], [200, {}, ECHEC], [200, null, ECHEC], [500, { message: 'interne' }, ECHEC]]) {
  r = interpreter(statut, corps); assert.equal(r.etat, 'confirmation'); assert.equal(r.statut, statut); assert(r.erreur.startsWith(attendu));
}
assert(CONFIRMATION.includes('ne supprime pas les comptes de vos collègues'));
const app = lire('App.jsx'), panneau = lire('compte/PanneauCompte.jsx'), entree = lire('compte/entree.jsx');
const footer = app.slice(app.indexOf('  const obFooter ='), app.indexOf('  if (!onboardingDone && !showAdmin'));
assert(footer.includes('href="/confidentialite/"') && footer.includes('minHeight:44'));
assert(footer.includes('target={APPLI ? undefined : "_blank"}') && footer.includes('rel={APPLI ? undefined : "noopener"}'));
const email = app.slice(app.indexOf('{obStep === "email"'), app.indexOf('{obStep === "confirm"'));
assert.match(email, /!reconnexion && <button[^]*setObStep\("new_client"\)[^]*Pas encore client \? Devenir client/);
assert(app.includes('compteOuvert && !actingFor && compteDisponible'));
assert(app.includes('onboardingDone && !!pharmacyEmail && !actingFor && !showAdmin && !APPLI_ADMIN'));
assert(app.includes('[compteOuvert && compteDisponible, fermerCompte]'));
assert(app.includes('(compteDisponible || notif?.visible) && <GroupeCompte'));
assert(app.includes('isDesktop && !actingFor && compteDisponible'));
assert(!app.includes('from "./compte/PanneauCompte.jsx"'));
assert(entree.includes('React.lazy(() => import("./PanneauCompte.jsx")'));
assert(panneau.includes('<FocusFenetre />') && panneau.includes('aria-modal="true"'));
assert(panneau.includes('e.key === "Escape"') && panneau.includes('onClick={onClose}>Terminer'));
assert(lire('notifications/entree.jsx').includes('sansTitre = false'));
// Exécute la fermeture réelle d'App : tous ses chemins utilisent cette même fonction.
const fermerSource = app.slice(app.indexOf('  const fermerCompte ='), app.indexOf('  const ouvrirCompte ='));
for (const [envoi, termine, attendu] of [[false, false, ['fermer']], [true, false, []], [false, true, ['fermer', 'logout']]]) {
  const appels = [];
  const rendu = vm.runInNewContext(fermerSource + '\nfermerCompte();', { fermetureCompte: { current: { envoi, termine } }, setCompteOuvert: v => { assert.equal(v, false); appels.push('fermer'); }, handleLogout: () => appels.push('logout') });
  assert.deepEqual(appels, attendu);
  assert.equal(rendu, envoi ? false : undefined);   // « false » = Retour d'Android consommé sans rien fermer pendant l'envoi
}
// Exécute l'envoi réel sans navigateur : double clic, origine, succès et panne réseau.
const envoyerSource = panneau.slice(panneau.indexOf('  const envoyer ='), panneau.indexOf('  return <div role="dialog"'));
for (const plateforme of [null, 'ios', 'android']) {
  let appels = 0, liberer, vue;
  const fermeture = { current: {} };
  const contexte = { setTimeout, clearTimeout, coche: true, fermeture, vivant: { current: true }, onEnregistre() {}, setEnvoi() {}, setVue: v => { vue = v; }, interpreter, APPLI: plateforme ? { plateforme } : null,
    appel: async (url, opts) => {
      appels++; assert.equal(url, '/.netlify/functions/compte-suppression'); assert.equal(opts.method, 'POST');
      assert.deepEqual(JSON.parse(opts.body), { action: 'demander', confirmation: true, origine: plateforme ? `appli-${plateforme}` : 'site' });
      await new Promise(resolve => { liberer = resolve; });
      return { status: 200, json: async () => succes };
    } };
  const envoyer = vm.runInNewContext(envoyerSource + '\nenvoyer;', contexte);
  const premier = envoyer(); await envoyer(); assert.equal(appels, 1); assert(fermeture.current.envoi);
  liberer(); await premier; assert(fermeture.current.termine); assert.equal(vue.etat, 'termine');
  await envoyer(); assert.equal(appels, 1);
  fermeture.current = {}; contexte.appel = async () => { throw Error('hors ligne'); };
  await envoyer(); assert.equal(vue.erreur, ECHEC); assert.equal(fermeture.current.envoi, false);
}
// Présentation et reconnexion : les boutons inactifs le sont visuellement et les cibles font 44 px.
assert(panneau.includes('opacity: !coche || envoi ? 0.6 : 1, cursor: !coche || envoi ? "not-allowed" : "pointer"'));
assert(panneau.includes('opacity: envoi ? 0.6 : 1, cursor: envoi ? "not-allowed" : "pointer"'));
for (const texte of ['Supprimer mon compte', 'Annuler', 'Terminer']) {
  const bouton = panneau.match(new RegExp('<button[^]*?>' + texte + '</button>', 'g'))?.at(-1);
  assert(bouton && bouton.slice(bouton.lastIndexOf('<button')).includes('minHeight: 44'), texte);
}
assert(panneau.includes('vue.statut === 401 && <button') && panneau.includes('onClick={onReconnecter}>Se reconnecter'));
assert(app.includes('onReconnecter={() => { fermerCompte(); demanderReconnexion(); }}'));
assert(panneau.includes('if (vue.etat === "termine") terminer.current?.focus(); }, [vue.etat]'));
assert(panneau.includes('ref={terminer}'));
assert(interpreter(200, succes).textes[1].includes('Cet appareil est maintenant déconnecté'));
assert(interpreter(200, { ...succes, exemple: true }).textes[1].includes('Review account: sample request. Nothing was sent or deleted; you are only signed out.'));

// Le délai fourni au fetch et son abandon rétablissent le panneau : aucune attente réelle ni réseau.
assert(app.includes('<PanneauCompte appel={(u, o) => appelAuthentifie(u, { ...o, ...delai(20000) })}'));
const borne = app.match(/<PanneauCompte appel=\{([^]*?)\} nom=/)[1];
let delaiRecu;
const appelBorne = vm.runInNewContext(borne, { delai: ms => { delaiRecu = ms; return { signal: 'abandon' }; },
  appelAuthentifie: async (u, o) => { assert.equal(o.signal, 'abandon'); assert.equal(o.method, 'POST'); throw Error('TimeoutError'); } });
let vueAbandon;
const fermetureAbandon = { current: {} };
const envoiBorne = vm.runInNewContext(envoyerSource + '\nenvoyer;', { setTimeout, clearTimeout, coche: true, fermeture: fermetureAbandon, vivant: { current: true }, setEnvoi() {}, setVue: v => { vueAbandon = v; }, interpreter, APPLI: null, appel: appelBorne, onEnregistre: () => assert.fail('abandon sans succès') });
await envoiBorne(); assert.equal(delaiRecu, 20000); assert.equal(vueAbandon.erreur, ECHEC); assert.equal(fermetureAbandon.current.envoi, false);

// Succès réel (nouveau ou déjà enregistré) : nettoyage avant l'affichage ; exemple : aucun nettoyage immédiat.
for (const corps of [succes, { ...succes, deja: true }, { ...succes, exemple: true }]) {
  const appels = [];
  const envoyer = vm.runInNewContext(envoyerSource + '\nenvoyer;', { setTimeout, clearTimeout, coche: true, fermeture: { current: {} }, vivant: { current: true }, setEnvoi() {},
    setVue: v => { if (v.etat === 'termine') appels.push('reçu'); }, interpreter, APPLI: null,
    appel: async () => ({ status: 200, json: async () => corps }), onEnregistre: () => appels.push('nettoyage') });
  await envoyer(); assert.deepEqual(appels, corps.exemple ? ['reçu'] : ['nettoyage', 'reçu']);
}
assert(app.includes('onEnregistre={enregistrerSuppression}'));
// Le panier quitte l'appareil avec la session, sans attendre « Terminer » ; la déconnexion ne coupe pas un envoi en cours.
assert(app.includes('const enregistrerSuppression = () => { deconnecterAppareil(); setQuantities({}); setSpecialItems([]); setJustifInfo({}); };'));
assert(app.includes('const handleLogout = () => {\n    if (fermetureCompte.current.envoi) return;'));
// Le reçu ne se referme ni par Échap ni par un clic à côté.
assert(panneau.includes('if (!fermeture.current.termine) onClose(); } };') && panneau.includes('onClick={() => { if (!fermeture.current.termine) onClose(); }}>'));
// Réponse qui n'arrive jamais : la borne du panneau rend la main (minuterie simulée, aucune attente réelle).
{
  let vueMuette, tic;
  const f = { current: {} };
  const muet = vm.runInNewContext(envoyerSource + '\nenvoyer;', { setTimeout: (fn, ms) => { assert.equal(ms, 22000); tic = fn; return 1; }, clearTimeout() {}, coche: true, fermeture: f, vivant: { current: true },
    setEnvoi() {}, setVue: v => { vueMuette = v; }, interpreter, APPLI: null, appel: () => new Promise(() => {}), onEnregistre: () => assert.fail('borne sans succès') });
  const p = muet(); await Promise.resolve(); tic(); await p;
  assert.equal(vueMuette.erreur, ECHEC); assert.equal(f.current.envoi, false); assert.equal(f.current.termine, false);
}
assert(entree.includes('APPLI && <button type="button" onClick={() => window.location.reload()}'));
const nettoyage = app.slice(app.indexOf('  const deconnecterAppareil ='), app.indexOf('  const handleLogout ='));
assert(!/\bset[A-Z]/.test(nettoyage));
const cles = ['session_name', 'session_email', 'session_cip', 'pharmacy_token', 'pharmacy_refresh_token'];
const ordre = [], stockage = new Set(cles);
const nettoyer = vm.runInNewContext(nettoyage + '\ndeconnecterAppareil;', { APPLI: null,
  oublierAppareilNotifications: () => { ordre.push('notifications'); }, localStorage: { removeItem: cle => { ordre.push(cle); stockage.delete(cle); } } });
nettoyer(); assert.deepEqual(ordre, ['notifications', ...cles]); assert.equal(stockage.size, 0);
nettoyer(); assert.equal(stockage.size, 0); // rejouer le nettoyage est sans effet sur une session déjà vide
const logout = app.slice(app.indexOf('  const handleLogout ='), app.indexOf('  const [envoiBloque,'));
assert(logout.includes('deconnecterAppareil();'));
for (const cle of cles) assert.equal((app.match(new RegExp('localStorage.removeItem\\("' + cle + '"\\)', 'g')) || []).length, 1);

// Accès direct : conserve l'adresse ; toutes les arrivées par recherche réinitialisent le drapeau sans modifier la zone protégée.
const direct = email.match(/onClick=\{\(\) => \{ ([^}]+) \}\}[^>]*>Pas encore client/)[1];
let ncDirect = false, etape;
const setEtape = app.slice(app.indexOf('  const setObStep ='), app.indexOf('  const [emailInput,'));
const ctx = { setNcDirect: v => { ncDirect = v; }, setObStepEtat: v => { etape = v; }, setOnboardingError() {}, setEmailInput: () => assert.fail('adresse effacée') };
vm.runInNewContext(setEtape + direct, ctx); assert(ncDirect); assert.equal(etape, 'new_client');
vm.runInNewContext('setObStep("email"); setObStep("new_client");', ctx); assert.equal(ncDirect, false);
assert(app.includes('ncDirect ? "Devenir client" : "Pharmacie non reconnue"'));
assert(app.includes('{!ncDirect && <div style={{ ...obTexte, marginBottom:24 }}>'));
assert(footer.includes('(!APPLI || obStep !== "otp") && <a'));
assert(app.includes('ex-compte-entete${hasAdminToken || APPLI_ADMIN ? "" : " ex-cible"}'));
assert.match(lire('styles/tokens.css'), /@media \(pointer: coarse\) \{\s*\.ex-compte-entete \{ margin-right: 14px; \}/);
console.log('✓ États, erreurs, relecture, accès, fermeture, délai, déconnexion immédiate et boutons du compte');
