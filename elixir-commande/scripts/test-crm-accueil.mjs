import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { creerBancCrm } from './banc/crm-banc.mjs';
import { mesEcheances as serveur } from '../netlify/functions/_crm-synthese.js';
import { mesEcheances as ecran } from '../src/crm/logique.js';
import { chargerEcran } from '../src/crm/client.js';

globalThis.fetch = () => { throw new Error('Réseau interdit'); };
let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; }
  catch (e) { ko++; console.error('✗', nom, e.message.slice(0,800)); }
}

const date = new Date('2027-03-24T10:00:00Z'), jour = '2027-03-24';
const mois = { realise:110, projection:150, cible:190, source_cible:'objectif', phrase:'Encore 80 € pour atteindre la cible.' };
const decisions = ['message_a_envoyer','plan_pret','menu_a_masquer','objectifs','canal_a_ouvrir'].map((code,i) =>
  ({ code, texte:i ? 'Décision ' + i : '', rubrique:'Communication', sous_vue:'planning' }));
const traces = [];
const objectifs = {
  async moisEnCours(params) { traces.push(params); return mois; },
  async aDecider(params) { traces.push(params); return decisions; },
};
let historique = false;
const banc = await creerBancCrm({ date }), t = banc.tables;
banc.deps.modules = { objectifs, series:{ creerSeriesCrm:() => ({ lireEtat:nom => ({ terminee:nom === 'reprise' && historique }) }) } };
async function lire(role = 'admin', monde = banc, action = 'accueil.jour', params = {}, statut = 200) {
  const r = await monde.repondre({ fn:'crm', corps:{ action, ...params }, entetes:{ authorization:'Bearer crm-banc-' + role } });
  assert.equal(r.statut,statut,r.texte);
  return JSON.parse(r.texte).donnees;
}
const utilisateur = { role:'admin', email:banc.utilisateurs.admin.email };
const compte_id = t.crm_comptes[0].id, inscription_id = randomUUID(), promotion_id = randomUUID();
const activite = {
  id:randomUUID(), version:2, titre:'Appel de courtoisie', type:'appel', statut:'a_faire', canal:'telephone',
  echeance:'2027-03-24T12:00:00.000Z', compte_id, origine:'plan', assigne_email:utilisateur.email,
  tentative:0, inscription_id, rang_plan:1,
};
const ajouter = champs => t.crm_activites.push({ ...activite, id:randomUUID(), ...champs });
t.crm_activites.push(activite);
ajouter({ echeance:'2027-03-23T08:00:00.000Z' });
ajouter({ echeance:'2027-03-24T08:00:00.000Z' });
ajouter({ type:'tache', canal:'whatsapp', echeance:'2027-03-24T09:00:00.000Z' });
ajouter({ origine:'promotion', inscription_id:null, rang_plan:null, type:'visite', echeance:'2027-03-28T21:59:59.999Z' });
ajouter({ echeance:'2027-03-28T22:00:00.000Z' });
ajouter({ assigne_email:'autre@exemple.test' });
ajouter({ statut:'fait' });
ajouter({ origine:'saisie' });
t.crm_plans.push({ id:randomUUID(), code:'reconquete', modele:'reconquete', nom:'Reconquête' });
t.crm_plan_inscriptions.push({ id:inscription_id, plan:'reconquete', compte_id, motif:'silence', sequence:[{},{},{},{}] });
t.crm_promotions.push({ id:promotion_id, nom:'Printemps' });
t.crm_canaux.push({ code:'depliant', mode:'manuel' });
function message(canal, statut, date_prevue = jour) {
  t.crm_messages.push({ id:randomUUID(), promotion_id, canal, date_prevue, titre:'Invitation', statut, corps:'Confidentiel' });
}
message('email','brouillon');
message('site','brouillon');
message('push','valide');
message('telephone','valide');
message('visite','valide','2027-03-25');
message('whatsapp','en_cours');
message('depliant','valide');
message('email','en_cours');

await test('SQL absent et entrées strictes', async () => {
  assert.deepEqual(await lire('admin',await creerBancCrm({ date, schemaLot:false })), { schema:false });
  for (const cle of ['donnees','filtres']) await lire('admin',banc,'accueil.jour',{ [cle]:{ inconnu:true } },400);
});
const sansCalcul = await lire();
await test('forme, filtres, limite, heure de Paris et passage à l’heure d’été', () => {
  assert.deepEqual(Object.keys(sansCalcul).sort(), ['a_decider','actions','alertes','calcule','demarrage','donnees_du','messages','mois','schema']);
  assert.equal(sansCalcul.calcule,false);
  assert.equal(sansCalcul.alertes,null);
  assert.equal(sansCalcul.donnees_du,null);
  const lectures = banc.appels.map(a => new URL(a.url)).filter(u => u.pathname.endsWith('/crm_activites'));
  assert.equal(lectures.length,1);
  const p = lectures[0].searchParams;
  assert.equal(p.get('limit'),'200');
  assert.equal(p.get('assigne_email'),'eq.' + utilisateur.email);
  assert.equal(p.get('statut'),'eq.a_faire');
  assert.equal(p.get('origine'),'in.(plan,promotion)');
  assert.equal(p.get('echeance'),'lt.2027-03-28T22:00:00.000Z');
  assert.ok(p.get('select') && !/\*|script|message|objet/.test(p.get('select').replace('inscription_id','')));
  const { retard, jour, semaine, total } = sansCalcul.actions;
  assert.equal(total,5);
  assert.deepEqual(retard.map(a => a.echeance),['2027-03-23T08:00:00.000Z']);
  assert.equal(jour[0].echeance,'2027-03-24T08:00:00.000Z');
  assert.equal(jour[1].canal,'whatsapp');
  assert.equal(semaine[0].origine,'promotion');
  assert.equal(semaine[0].motif,null);
  assert.deepEqual(jour.slice(2),[{ id:activite.id, version:2, type:'appel', canal:'telephone', titre:activite.titre, echeance:activite.echeance,
    tentative:0, compte_id, compte_nom:t.crm_comptes[0].nom, origine:'plan', plan_nom:'Reconquête', volet:'a_retenir', motif:'silence', rang_plan:1, etapes_total:4 }]);
});
await test('deux fabriques injectées, trois décisions dans l’ordre exact', () => {
  assert.deepEqual(sansCalcul.mois,mois);
  assert.deepEqual(sansCalcul.a_decider,decisions.slice(0,3));
  assert.equal(traces.length,2);
  assert.equal(traces[0].deps.seriesSynchrone,true);
  for (const [k,v] of Object.entries(banc.deps)) assert.equal(traces[0].deps[k],v,k);
  assert.deepEqual(traces[0].maintenant(),date);
  assert.equal(traces[0].stock,traces[1].stock);
  assert.equal(traces[1].event.httpMethod,'POST');
});
await test('messages selon les canaux et les rôles', async () => {
  const { a_valider, a_envoyer, a_marquer } = sansCalcul.messages;
  assert.deepEqual(a_valider,[{ id:t.crm_messages[0].id, titre:'Invitation', canal:'email', date_prevue:jour, promotion_nom:'Printemps' }]);
  assert.deepEqual(a_envoyer.map(m => m.canal),['telephone']);
  assert.deepEqual(a_marquer.map(m => m.canal).sort(),['depliant','whatsapp']);
  for (const role of ['lecture','commercial','service']) {
    const d = await lire(role);
    assert.deepEqual(d.messages,{ a_valider:[], a_envoyer:[], a_marquer:role === 'lecture' ? [] : a_marquer });
    assert.equal(d.actions.total,0);
    assert.deepEqual(d.a_decider,[]);
    assert.equal(d.demarrage,null);
    assert.deepEqual(d.mois,mois);
  }
  assert.equal(traces.filter(t => t.event).length,1);
});
await test('panne de chaque fabrique isolée du suivi', async () => {
  for (const cle of ['moisEnCours','aDecider']) {
    banc.deps.modules.objectifs = { ...objectifs, [cle]:async () => { throw new Error('Indisponible'); } };
    try { assert.deepEqual(await lire(),{ ...sansCalcul, [cle === 'moisEnCours' ? 'mois' : 'a_decider']:null }); }
    finally { banc.deps.modules.objectifs = objectifs; }
  }
});
await test('échéances manuelles identiques, sans plan ni promotion', () => {
  const lignes = [undefined,'saisie','plan','promotion'].flatMap(origine =>
    ['tache','rendez_vous','appel'].map(type => ({ ...activite, type, origine })));
  const resultat = serveur(lignes,utilisateur.email,date);
  assert.deepEqual(resultat,ecran(lignes,utilisateur.email,date));
  assert.deepEqual(resultat.jour,[lignes[0],lignes[1],lignes[3],lignes[4]]);
});
for (let i=0; i<55; i++) {
  const id = randomUUID();
  t.crm_comptes.push({ id, nom:'Pharmacie fictive ' + (10+i), archive:i===0, statut:i===1?'hors_cible':'client' });
  t.crm_scores.push({ compte_id:id, date_calcul:jour, alerte:i===2?'silence':'decrochage', etape_vie:i===3?'demarrage':'reguliere' });
}
const avecCalcul = await lire();
await test('alertes calculées, périmètre et plafond', () => {
  assert.equal(avecCalcul.donnees_du,jour);
  assert.equal(avecCalcul.calcule,true);
  const { decrochage, silence, demarrage } = avecCalcul.alertes;
  assert.equal(decrochage.total,52);
  assert.equal(decrochage.lignes.length,50);
  assert.equal(silence.total,1);
  assert.equal(demarrage.total,1);
});
const etape = async code => (await lire()).demarrage.etapes.find(e => e.code === code);
await test('répartition des actifs, capacité nulle, zéro et positive', async () => {
  const equipe = t.crm_equipe;
  equipe.push({ id:randomUUID(), actif:false, capacite_jour:5 });
  assert.equal((await etape('repartition')).fait,false);
  equipe[0].capacite_jour = 2;
  const repartition = await etape('repartition');
  assert.equal(repartition.fait,true);
  assert.match(repartition.texte,/1 personne sur 4 a une capacité/);
  equipe[1].capacite_jour = 0;
  assert.match((await etape('repartition')).texte,/2 personnes sur 4 ont une capacité/);
  equipe[2].capacite_jour = equipe[3].capacite_jour = 1;
  assert.equal((await etape('repartition')).texte,'Équipe et répartition réglées');
});
await test('politique nécessaire aux offres, publication à venir puis effective', async () => {
  const information = { politique_publiee_le:'2027-03-25' };
  t.crm_reglages[0].moteur = { information };
  assert.equal((await etape('politique')).fait,false);
  information.politique_publiee_le = jour;
  assert.equal((await etape('politique')).fait,true);
  delete t.crm_reglages[0].moteur;
  assert.equal((await etape('politique')).texte,"Politique de confidentialité publiée (nécessaire pour les offres par WhatsApp et l'e-mail)");
});
const tete = ['ca_total','reconquete_retenues','lancement_premieres_commandes','developpement_gain'];
const objectif = (indicateur, statut = 'valide', periode = '2027-03') => ({ id:randomUUID(), periode, indicateur, statut });
await test('objectif libre ou validation partielle ne suffisent pas', async () => {
  t.crm_objectifs.push(objectif('actions_realisees'));
  assert.equal((await etape('objectifs')).fait,false);
  t.crm_objectifs.push(objectif('ca_total'));
  assert.equal((await etape('objectifs')).fait,false);
  t.crm_objectifs.push(...tete.slice(1).map(i => objectif(i,'valide','2027-02')));
  assert.equal((await etape('objectifs')).fait,false);
  t.crm_objectifs.push(...tete.slice(1).map(i => objectif(i,'propose')));
  assert.equal((await etape('objectifs')).fait,false);
});
await test('démarrage acquis pour un mois complet, politique informative', async () => {
  assert.deepEqual(avecCalcul.demarrage.etapes.map(e => e.fait),[true,false,false,false,false,false,false]);
  historique = true;
  t.crm_equipe[0].capacite_jour = 2;
  t.crm_plans[0].textes_relus_le = date.toISOString();
  t.crm_objectifs = tete.map(i => objectif(i));
  assert.equal((await lire()).demarrage.termine,false);
  t.crm_plans[0].demarre_le = jour;
  const { demarrage } = await lire();
  assert.equal(demarrage.termine,true);
  assert.deepEqual(demarrage.etapes.map(e => e.fait),[true,true,true,true,true,false,true]);
  t.crm_objectifs.push(...tete.map(i => objectif(i,'propose','2027-04')));
  const horloge = banc.deps.maintenant(), avant = horloge.getTime();
  try {
    horloge.setTime(Date.parse('2027-04-01T10:00:00Z'));
    assert.equal((await lire()).demarrage.termine,true);
  } finally { horloge.setTime(avant); }
});
let synthese;
await test('accueil.synthese reste la seule lecture de chargerEcran', async () => {
  const appels = [];
  synthese = await chargerEcran(async action => { appels.push(action); return { donnees:await lire('admin',banc,action) }; },'accueil');
  assert.deepEqual(appels,['accueil.synthese']);
  assert.deepEqual(Object.keys(synthese).sort(),['alertes','taches']);
});

const require = createRequire(import.meta.url);
const compilation = await build({
  stdin:{ contents:"export { gestes } from 'react'; export * from './Quotidien.jsx'; export { Vue as Demarrage } from './Demarrage.jsx';", resolveDir:process.cwd()+'/src/crm' },
  bundle:true, write:false, format:'esm', platform:'node', jsx:'automatic', loader:{ '.css':'empty' },
  plugins:[{ name:'react-partage', setup(b) {
    b.onResolve({ filter:/^react$/ }, () => ({ path:'react', namespace:'gestes' }));
    b.onResolve({ filter:/^\.\/PanneauAction$/ }, () => ({ path:'panneau', namespace:'gestes' }));
    b.onLoad({ filter:/^panneau$/, namespace:'gestes' }, () => ({
      contents:"import { gestes } from 'react'; export default function Panneau(props) { gestes.panneau = props; return null; }",
    }));
    b.onLoad({ filter:/^react$/, namespace:'gestes' }, () => ({
      contents:`import * as React from '${pathToFileURL(require.resolve('react')).href}';
        export const { createContext, useId, useRef } = React;
        export const gestes = {};
        export const useContext = contexte => gestes.actif ? [] : React.useContext(contexte);
        export const useState = valeur => (gestes.etat || React.useState)(valeur);
        export const useEffect = (...args) => (gestes.effet || React.useEffect)(...args);`,
    }));
    b.onResolve({ filter:/^file:/ }, a => ({ path:a.path, external:true }));
    b.onResolve({ filter:/^react(?:\/|$)/ }, a => ({ path:pathToFileURL(require.resolve(a.path)).href, external:true }));
  } }],
});
const vues = await import('data:text/javascript;base64,' + Buffer.from(compilation.outputFiles[0].text).toString('base64'));
function rendre(nom, props) {
  const html = renderToStaticMarkup(createElement(vues[nom],{ utilisateur, peut:() => true, ecriture:{}, ...props })).replaceAll('&#x27;',"'");
  assert.doesNotMatch(html,/@|[a-z]+_[a-z]+|Reconquête|undefined|Confidentiel/);
  return html;
}
await test('écran complet depuis les deux lectures, ordre et alertes', () => {
  const reponses = { 'accueil.synthese':synthese, 'accueil.jour':avecCalcul };
  const appel = async action => ({ donnees:reponses[action] });
  appel.memoire = { lire:action => ({ valeur:{ donnees:reponses[action] }, date:1 }) };
  const html = rendre('Accueil',{ appel });
  let position = -1;
  for (const titre of ['Mes actions','Messages du jour','Mois en cours','À décider','Mes tâches et rendez-vous','Alertes']) {
    assert.ok(html.indexOf(titre)>position,titre);
    position = html.indexOf(titre);
  }
  assert.match(html,/données du 24\/03/);
  assert.match(html,/Silence inhabituel/);
  assert.match(html,/Objectif validé/);
  reponses['accueil.jour'] = { schema:false };
  const avecBandeau = rendre('Accueil',{ appel, calcul:{ schema:false } });
  assert.match(avecBandeau,/Démarrage du CRM.*<button[^>]*>Script SQL à jouer<.*À faire/s);
  assert.equal(avecBandeau.match(/<button disabled/g)?.length,6);
  assert.doesNotMatch(avecBandeau,/Script SQL non joué/);
  const lecture = rendre('Accueil',{ appel, calcul:{ schema:false }, utilisateur:{ role:'lecture' } });
  assert.doesNotMatch(lecture,/Script SQL|Démarrage du CRM/);
  assert.match(avecBandeau,/Mes tâches et rendez-vous/);
  assert.match(html,/sans activité depuis 30 jours/);
  assert.doesNotMatch(html,/Sans achat depuis 30 jours/);
  assert.match(html,/WhatsApp : vous envoyez, le CRM prépare\./);
});
await test('chargement, échec, SQL absent et calcul en attente préservent les anciennes listes', () => {
  for (const [props, motif] of [[{ chargement:true },/crm-squelette/],[{ erreur:'erreur_interne' },/Réessayer/],
    [{ etat:{ schema:false } },/Script SQL non joué : le CRM fonctionne comme avant\./],
    [{ etat:sansCalcul },/Le calcul n'a pas encore tourné\./]]) {
    const html = rendre('VueJour',{ synthese, ...props });
    assert.match(html,motif);
    assert.match(html,/Mes tâches et rendez-vous/);
    assert.match(html,/Sans achat depuis 30 jours/);
  }
});
await test('lecture sans actions ni décisions', async () => {
  const html = rendre('VueJour',{ etat:await lire('lecture'), utilisateur:{ role:'lecture' }, peut:() => false });
  assert.match(html,/Aucune action/);
  assert.doesNotMatch(html,/À décider|Démarrage du CRM|Messages du jour/);
});
await test('assistant à chaque étape et à la fin', () => {
  const { etapes } = sansCalcul.demarrage;
  for (let n=0; n<etapes.length; n++) {
    const html = rendre('Demarrage',{ etat:{ etapes:etapes.map((e,i) => ({ ...e, fait:i<n })), termine:false } });
    assert.equal((html.match(/>Fait</g) || []).length,n);
    assert.equal(html.split('<li>').length-1,7);
    assert.ok(html.includes(etapes[n].texte));
  }
  assert.equal(rendre('Demarrage',{ etat:{ etapes, termine:true } }),'');
});
await test('décisions indisponibles ou liste vide', () => {
  const html = rendre('VueJour',{ etat:{ ...avecCalcul, a_decider:null } });
  assert.match(html,/Décisions indisponibles pour le moment.*Réessayer/s);
  assert.doesNotMatch(html,/Aucune décision/);
  assert.match(rendre('VueJour',{ etat:{ ...avecCalcul, a_decider:[] } }),/Aucune décision/);
});
await test('actualisation en échec, actions et alertes conservées', () => {
  const html = rendre('VueJour',{ etat:avecCalcul, synthese, erreur:'Indisponible' });
  assert.match(html,/Impossible d'actualiser le suivi du jour.*Réessayer.*Mes actions.*Silence inhabituel/s);
  assert.doesNotMatch(html,/Sans achat depuis 30 jours/);
  assert.match(rendre('VueJour',{ synthese, erreur:'Indisponible' }),/Impossible de charger le suivi du jour/);
});
const enrichie = { ...activite, ...avecCalcul.actions.jour.find(a => a.id === activite.id) };
await test('pastille enrichie, statut en lecture seule et identité masquée', () => {
  for (const [statut,mention] of [['a_faire','À faire'],['fait','Terminée'],['annule','Annulée']]) {
    const html = rendre('ListeActivites',{ lignes:[{ ...enrichie, statut }] });
    assert.match(html,/Plan : Clientes à retenir · étape 2 sur 4/);
    assert.ok(html.includes(mention),mention);
    assert.ok(html.includes(statut === 'a_faire' ? 'Terminer' : 'Voir le résultat'));
    assert.doesNotMatch(html,/Statut|<select/);
  }
});
await test('25 activités de plan, deux lectures supplémentaires pour toute la page', async () => {
  const monde = await creerBancCrm({ date });
  const page = async () => {
    monde.appels.length = 0;
    return lire('admin',monde,'activites.lister',{ filtres:{ page:1, limite:25 } });
  };
  const anciennes = await page(), avant = monde.appels.length;
  const cles = ['plan_nom','volet','motif','etapes_total'];
  assert.ok(anciennes.lignes.every(a => cles.every(c => !(c in a))));
  assert.ok(!monde.appels.some(a => /crm_(plans|plan_inscriptions)\?/.test(a.url)));
  monde.tables.crm_plans.push(t.crm_plans[0]);
  monde.tables.crm_activites = Array.from({ length:25 }, () => {
    const id = randomUUID();
    monde.tables.crm_plan_inscriptions.push({ ...t.crm_plan_inscriptions[0], id });
    return { ...activite, id:randomUUID(), inscription_id:id };
  });
  const { lignes } = await page();
  assert.equal(lignes.length,25);
  assert.equal(monde.appels.length,avant+2);
  for (const a of lignes) assert.deepEqual(cles.map(c => a[c]),['Reconquête','a_retenir','silence',4]);
  const appels = [];
  await simuler('ListeActivites',{ lignes, ecriture:{}, appel:async action => { appels.push(action); return {}; } },
    ({ afficher }) => { afficher(); });
  assert.deepEqual(appels,[]);
  monde.tables.crm_activites[0].origine = 'promotion';
  const mixte = (await page()).lignes.find(a => a.origine === 'promotion');
  assert.ok(cles.every(c => !(c in mixte)));
});
// Sans DOM, rejouer les composants et les effets dont les dépendances ont changé.
async function simuler(nom, props, verifier) {
  const { gestes } = vues, valeurs = [], effets = [], boutons = [];
  let indice, rang;
  gestes.actif = true;
  gestes.etat = initial => {
    const i = indice++;
    if (!(i in valeurs)) valeurs[i] = typeof initial === 'function' ? initial() : initial;
    return [valeurs[i], v => { valeurs[i] = typeof v === 'function' ? v(valeurs[i]) : v; }];
  };
  gestes.effet = (executer, deps) => {
    const i = rang++, avant = effets[i];
    if (avant && deps.every((d,j) => Object.is(d,avant.deps[j]))) return;
    avant?.arreter?.();
    effets[i] = { deps, arreter:executer() };
  };
  function parcourir(element) {
    if (Array.isArray(element)) return element.map(parcourir).join('');
    if (!element?.props) return typeof element === 'string' ? element : '';
    const { type, props } = element;
    if (typeof type === 'function') return parcourir(type(props));
    const texte = parcourir(props.children);
    if (type === 'button' && !props.disabled) boutons.push({ texte, clic:props.onClick });
    return texte;
  }
  function afficher() {
    indice = rang = boutons.length = 0;
    gestes.panneau = null;
    return parcourir(createElement(vues[nom],{ utilisateur, peut:() => true, ...props }));
  }
  function cliquer(libelle) {
    const bouton = boutons.find(b => b.texte.includes(libelle));
    assert.equal(typeof bouton?.clic,'function',libelle);
    bouton.clic();
  }
  try { await verifier({ afficher, cliquer, gestes }); }
  finally {
    for (const effet of effets) effet.arreter?.();
    for (const cle of Object.keys(gestes)) delete gestes[cle];
  }
}

await test('Accueil sans synthèse, ouverture, fermeture et relecture du jour', async () => {
  const appels = [], destinations = [];
  let suivi = avecCalcul;
  const appel = async action => {
    appels.push(action);
    if (action === 'accueil.synthese') throw new Error('Synthèse indisponible');
    return { donnees:suivi };
  };
  const naviguer = (...args) => destinations.push(args);
  await simuler('Accueil',{ appel, naviguer },async ({ afficher, cliquer, gestes }) => {
    afficher();
    await new Promise(resolve => setTimeout(resolve,170));
    assert.match(afficher(),/Synthèse indisponible.*Mes actions/s);
    cliquer(activite.titre);
    afficher();
    assert.equal(gestes.panneau.activiteId,avecCalcul.actions.retard[0].id);
    suivi = { ...avecCalcul, actions:{ retard:[], jour:[], semaine:[], total:0 } };
    gestes.panneau.fermer();
    afficher();
    await new Promise(resolve => setImmediate(resolve));
    assert.match(afficher(),/Aucune action prévue/);
    assert.equal(gestes.panneau,null);
    assert.deepEqual(appels,['accueil.jour','accueil.synthese','accueil.jour']);
    for (const e of avecCalcul.demarrage.etapes) cliquer(e.texte);
    cliquer('Décision 1');
    assert.deepEqual(destinations,[
      ['Réglages',null,'calcul'],['Réglages',null,'calcul'],['Réglages',null,'repartition'],
      ["Plans d'action",null,null],['Tableau de bord',null,'objectifs'],['Réglages',null,'canaux'],
      ["Plans d'action",null,null],['Communication',null,'planning'],
    ]);
  });
});
await test('réessayer après une panne des décisions', async () => {
  let lectures = 0;
  const ecriture = { recharger:() => lectures++ };
  await simuler('VueJour',{ etat:{ ...avecCalcul, a_decider:null }, ecriture },({ afficher, cliquer }) => {
    afficher();
    cliquer('Réessayer');
    assert.equal(lectures,1);
  });
});
await test('première étape sans SQL vers le calcul', async () => {
  let destination;
  await simuler('Demarrage',{ etat:{ schema:false }, naviguer:(...args) => { destination = args; } },({ afficher, cliquer }) => {
    afficher();
    cliquer('Script SQL à jouer');
    assert.deepEqual(destination,['Réglages',null,'calcul']);
  });
});
await test('Terminer ouvre le panneau, aucune clôture ni lecture de détail pour la pastille', async () => {
  const appels = [];
  const appel = async action => { appels.push(action); return { donnees:{} }; };
  const ecriture = { enregistrer:appel, recharger:() => appels.push('relecture') };
  await simuler('ListeActivites',{ lignes:[enrichie,{ ...activite, id:randomUUID() }], appel, ecriture },({ afficher, cliquer, gestes }) => {
    afficher();
    cliquer('Terminer');
    afficher();
    assert.equal(gestes.panneau.activiteId,activite.id);
    assert.deepEqual(appels,[]);
    gestes.panneau.fermer();
    assert.deepEqual(appels,['relecture']);
  });
});
await test('filtre initial des activités à faire', async () => {
  let filtres;
  const appel = async (action, params) => {
    if (action === 'activites.lister') filtres = params.filtres;
    return { donnees:{ lignes:[], total:0 } };
  };
  await simuler('Activites',{ appel },async ({ afficher }) => {
    afficher();
    await new Promise(resolve => setTimeout(resolve,170));
    assert.equal(filtres.statut,'a_faire');
  });
});
await test('1 200 comptes notés, toutes les pages comptent', async () => {
  const monde = await creerBancCrm({ date });
  monde.deps.modules = banc.deps.modules;
  for (let i=0; i<1200; i++) {
    const id = randomUUID();
    monde.tables.crm_comptes.push({ id, nom:'Pharmacie fictive ' + (100+i), archive:false, statut:'client' });
    monde.tables.crm_scores.push({ compte_id:id, date_calcul:jour, alerte:'silence' });
  }
  const { silence } = (await lire('admin',monde)).alertes;
  assert.equal(silence.total,1200);
  assert.equal(silence.lignes.length,50);
});
await test('plus de 200 actions, total exact et détail borné', async () => {
  for (let i=0; i<201; i++) ajouter({});
  const id = 'ffffffff-ffff-4fff-bfff-ffffffffffff';
  ajouter({ id, echeance:'2027-03-22T08:00:00.000Z' });
  const d = await lire();
  assert.equal(d.actions.total,207);
  assert.equal(d.actions.retard[0].id,id);
  assert.equal(d.actions.retard.length + d.actions.jour.length + d.actions.semaine.length,200);
  assert.match(rendre('VueJour',{ etat:d }),/200 premières actions/);
});
console.log(`CRM accueil : ${ok} ok, ${ko} ko`);
process.exit(ko ? 1 : 0);
