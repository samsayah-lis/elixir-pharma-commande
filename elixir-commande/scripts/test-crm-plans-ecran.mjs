import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import { LEXIQUE, libelle } from '../src/crm/lexique.js';

const require = createRequire(import.meta.url);
// Entre deux rendus statiques du même écran, conserver les saisies et jouer les effets de lecture.
const simulation = { cases:new Map(), effets:[] };
function composant(type,cle) {
  return props => {
    const nom = type.name + ':' + (cle ?? '');
    const rang = simulation.rangs.get(nom) || 0;
    simulation.rangs.set(nom,rang+1);
    simulation.composant = nom + ':' + rang;
    simulation.position = 0;
    return type(props);
  };
}
function memoriser(creer, deps) {
  const i = simulation.composant + ':' + simulation.position++;
  const avant = simulation.cases.get(i);
  if (!avant || deps.length !== avant.deps.length || deps.some((d,n) => d !== avant.deps[n]))
    simulation.cases.set(i,{ valeur:creer(), deps });
  return simulation.cases.get(i);
}
const crochets = {
  useState(initial) {
    const caseEtat = memoriser(() => typeof initial === 'function' ? initial() : initial,[]);
    return [caseEtat.valeur, v => { caseEtat.valeur = typeof v === 'function' ? v(caseEtat.valeur) : v; }];
  },
  useRef:initial => memoriser(() => ({current:initial}),[]).valeur,
  useCallback:(f,deps) => memoriser(() => f,deps).valeur,
  useEffect(f,deps) {
    if (deps.length) memoriser(() => simulation.effets.push(f),deps);
  },
};
const compilation = await build({
  stdin:{ contents:`
    export { default as EcranPlans, Vue as Plans, Demarrage } from './src/crm/Plans.jsx';
    export { default as EcranAction, Vue as Panneau } from './src/crm/PanneauAction.jsx';
    export { default as EcranRepartition, Vue as Repartition, transferer } from './src/crm/ReglagesPlans.jsx';
  `,resolveDir:process.cwd() },
  banner:{ js:`const { creer, FragmentTest, composant, simulation:scenario } = globalThis.reactPlans;
    export const boutons = new Map(), fenetre = { location:{} };
    const window = fenetre;
    export const elements = [];
    class FormData { constructor(champs) { return new Map(Object.entries(champs)); } }
    function element(type, props, ...enfants) {
      if (props) elements.push({type,props,enfants});
      if (type === 'button' && props?.onClick) boutons.set(enfants[0],props.onClick);
      return creer(scenario.active && typeof type === 'function' ? composant(type,props?.key) : type,props,...enfants);
    }
  ` },
  bundle:true, write:false, format:'esm', platform:'node', jsxFactory:'element', jsxFragment:'FragmentTest',
  loader:{ '.css':'empty' },
  plugins:[{name:'react-partage',setup(b) {
    b.onResolve({filter:/^react$/}, () => ({path:'crochets',namespace:'essais'}));
    b.onLoad({filter:/^crochets$/,namespace:'essais'}, () => ({contents:
      `import * as react from '${pathToFileURL(require.resolve('react')).href}';
       export {createContext,useContext,useId} from '${pathToFileURL(require.resolve('react')).href}';
       const {simulation,crochets} = globalThis.reactPlans;
       ${Object.keys(crochets).map(n => 'export const '+n+' = (...args) => (simulation.active ? crochets : react).'+n+'(...args);').join('\n')}`}));
    b.onResolve({filter:/^file:/}, a => ({path:a.path,external:true}));
    b.onResolve({filter:/^react(?:\/|$)/}, a => ({path:pathToFileURL(require.resolve(a.path)).href,external:true}));
  }}],
});
globalThis.reactPlans = { creer:createElement, FragmentTest:Fragment, crochets, composant, simulation };
const { elements, EcranPlans, EcranRepartition, EcranAction, Plans, Demarrage, Panneau, Repartition, transferer, boutons, fenetre } = await import('data:text/javascript;base64,' + Buffer.from(compilation.outputFiles[0].text).toString('base64'));
delete globalThis.reactPlans;
let ok = 0, ko = 0;
async function test(nom, verifier) {
  try { await verifier(); ok++; console.log('✓',nom); }
  catch (e) { ko++; console.error('✗',nom,e.message.slice(0,1200)); }
}
const email = 'camille@exemple.test';
const membre = { id:'01', version:1, email, nom_affiche:'Camille', actif:true, capacite_jour:6, territoires:['75'] };
const calcul = { schema:true, donnees_du:'2027-03-10', suspendu:false };
const commun = { peut:() => true, utilisateur:{role:'admin',email}, ouvrir:()=>{}, fermer:()=>{}, naviguer:()=>{}, ecriture:{ recharger:()=>{} } };
const lecture = { peut:() => false, utilisateur:{role:'lecture'} };
const codes = Object.values(LEXIQUE).flatMap(f => Object.keys(f)).filter(c => c.includes('_'));
function rendre(Vue, props, suite) {
  simulation.active = suite !== undefined;
  if (!suite) simulation.cases.clear();
  simulation.rangs = new Map();
  simulation.composant = Vue.name;
  simulation.position = 0;
  simulation.effets = [];
  elements.length = 0;
  boutons.clear();
  const html = renderToStaticMarkup(createElement(Vue,{...commun,...props})).replaceAll('&#x27;',"'").replaceAll('’',"'");
  assert.doesNotMatch(html,/@|machine learning|\bauc\b|score|modèle|probabilité|undefined|NaN/i);
  for (const code of codes) assert.ok(!html.includes(code),code);
  return html;
}
const etape = { cle:'bienvenue',type:'whatsapp',nature:'suivi',delai:2,titre:'Bienvenue',script:'Bonjour {contact}',message:'Ici {expediteur}',objet:'',condition:null };
const plan = { code:'lancement',modele:'lancement',nom:'Lancement',etat:'preparation',version:1,volets:[{code:'comptes_ouverts',motifs:['inscrite_recente']}],
  responsable_email:email, textes_relus_le:'2027-03-09',reglages:{repos_jours:60,temoin_pct:0},etapes:{inscrite_recente:[etape]},
  phrase:'Une visite à préparer.',replis:[], apercu:{calcule_le:'2027-03-10',pharmacies:{inscrite_recente:26},enjeu:{inscrite_recente:1400},
    sans_compte:{inscrite_recente:3},charge:[{email,actions:20,par_jour:6}],jours_pour_ecouler:4,temoins_possibles:26,enjeu_temoins:1400} };
const ligne = { id:'01',compte_id:'01',compte_nom:'Pharmacie fictive 01',plan:plan.code,motif:'inscrite_recente',statut:'en_attente',rang:0,assigne_email:email,date_estimee:'2027-03-12' };
const charge = [{...membre,jours:[{jour:'2027-03-10',prevues:3,faites:1}]}];
function plans(changements = {}, props = {}, capacites = charge) {
  const detail = {...plan,...changements};
  return rendre(Plans,{ calcul,detail,etat:{donnees:{'plans.synthese':{plans:[detail],charge:capacites},'equipe.noms':{membres:[membre]}}},...props });
}
for (const vue of [Plans,Panneau,Repartition]) await test(vue.name + ' · chargement et erreur',() => {
  assert.match(rendre(vue,{etat:{chargement:true}}),/Chargement/);
  assert.match(rendre(vue,{etat:{erreur:'Lecture impossible'}}),/Lecture impossible/);
});
await test('Absence du script ou de calcul',() => {
  for (const vue of [Plans,Repartition]) assert.match(rendre(vue,{etat:{donnees:{schema:false}}}),/Script SQL non joué : le CRM fonctionne comme avant\./);
  assert.match(plans({},{calcul:{schema:true}}),/Le calcul n'a pas encore tourné\./);
});
await test('Écrans vides avec une action',() => {
  const etat = {donnees:{'plans.synthese':{plans:[],charge:[]},'equipe.noms':{membres:[]},equipe:[]}};
  assert.match(rendre(Plans,{etat,calcul}),/Aucun plan disponible.*Actualiser/);
  assert.match(rendre(Repartition,{etat,calcul}),/Ajoutez une personne.*Voir l'équipe/);
  assert.match(rendre(Panneau,{etat}),/indisponible.*Fermer/);
});
await test('Les trois cartes et le volet choisi',() => {
  const liste = ['reconquete','lancement','developpement'].map(code => ({
    ...plan,code,modele:code,nom:libelle('modele_plan',code),etat:'actif',
  }));
  const etat = { donnees:{'plans.synthese':{plans:liste,charge},'equipe.noms':{membres:[membre]}} };
  const html = rendre(Plans,{etat,calcul,code:'lancement',detail:liste[1]});
  assert.equal(html.match(/<article>/g).length,3);
  assert.match(html,/Comptes ouverts/);
});
await test('Préparation, aperçu, file vide et pause',() => {
  assert.match(plans(),/En préparation.*26 pharmacies.*Aperçu.*Camille.*20 actions.*4 jours ouvrés/s);
  assert.match(plans({etat:'actif'},{onglet:'attente'}),/Démarré.*file d'attente est vide/s);
  assert.match(plans({etat:'en_pause'},{choix:'0'}),/En pause.*Relancer/s);
  assert.match(plans({etat:'actif'},{onglet:'attente',lignes:[ligne]}),/Date estimée · 12\/03/);
});
await test('Tri manuel et pastille conditionnelle',() => {
  const tri = [true,false].map((a_archiver,n) => ({...ligne,id:null,compte_id:String(n),statut:null,entree:'2023-01-10',a_archiver}));
  const html = plans({etat:'actif'},{onglet:'tri',tri});
  assert.match(html,/ouvert le 10\/01\/2023/);
  assert.equal(html.match(/À archiver/g).length,1);
  assert.equal(html.match(/>Classer</g).length,2);
});
await test('Canaux avant et après démarrage',() => {
  for (const etat of ['preparation','actif']) {
    assert.match(plans({etat,replis:[{de:'whatsapp',vers:'appel',raison:'whatsapp_non_pret'}]}),/Les offres par WhatsApp de ce plan partiront en appel : le canal WhatsApp n'est pas prêt\.\s*<\/p><button>Canaux/);
    assert.doesNotMatch(plans({etat}),/Les offres par|>Canaux</);
  }
});
await test('Une raison lisible par compte ignoré',() => {
  const ignorees = Object.keys(LEXIQUE.raison_ignoree).map((raison,compte_id) => ({raison,compte_id}));
  const comptes = ignorees.map(i => ({id:i.compte_id,nom:'Pharmacie fictive 0' + i.compte_id}));
  const html = plans({etat:'actif'},{bilan:{ignorees,comptes,inscrites:[]}});
  for (const i of ignorees) assert.ok(html.includes('<li>' + comptes[i.compte_id].nom + ' · ' + libelle('raison_ignoree',i.raison) + '</li>'));
  assert.match(html,/Compte non relié à Odoo/);
});
await test('Prérequis et choix explicite, y compris zéro',() => {
  for (const html of [plans(),plans({responsable_email:null},{choix:'0'}),plans({textes_relus_le:null},{choix:'5'}),
    plans({},{choix:'10'},[]),plans({},{choix:'10',calcul:{...calcul,suspendu:true}}),plans({},{choix:'0',calcul:{schema:true}})]) {
    assert.doesNotMatch(html,/>Démarrer</);
    assert.match(html,/Avant de démarrer<\/h3><ul><li>/);
  }
  assert.match(plans({},{choix:'0'}),/>Démarrer</);
});
await test('Estimation et demande de confirmation',() => {
  const html = plans({},{choix:'10'});
  assert.match(html,/3 pharmacies ne seront volontairement pas contactées pendant la période\./);
  assert.match(html,/Sans groupe de comparaison, le gain affiché est une estimation avant \/ pendant, pas une preuve\./);
  assert.match(html,/Enjeu mensuel des pharmacies qui ne seront pas appelées · 140\s€/);
  for (const choix of ['0','10']) {
    let confirmation;
    rendre(Demarrage,{plan,choix,calcul,charge,membres:[membre],demander:(...args) => { confirmation = args; }});
    assert.equal(confirmation,undefined);
    boutons.get('Démarrer')();
    assert.equal(confirmation[2],'plans.demarrer');
    assert.deepEqual(confirmation[3],{code:'lancement',temoin_pct:Number(choix)});
    if (choix === '10') assert.match(confirmation[1],/3 pharmacies.*140\s€/);
  }
});
await test('Éditeur, variables, objet et erreur du serveur',() => {
  const message = 'Le message doit dire qui écrit : gardez {expediteur}.';
  const html = plans({},{ecriture:{message}});
  assert.doesNotMatch(html,/json|>Objet</i);
  assert.ok(html.includes(message));
  assert.match(html,/Aperçu des variables.*\{expediteur\}.*Ici Camille/s);
  assert.match(plans({etapes:{inscrite_recente:[{...etape,type:'email'}]}}),/>Objet</);
});
const activite = {id:'01',version:7,titre:'Appel de bienvenue',statut:'a_faire',canal:'telephone',script:'Bonjour',message:'Bienvenue',assigne_email:email};
const lien_mailto = 'mailto:contact@exemple.test?subject=Bonjour%20ici&body=Texte%0A';
const donnees = { activite, inscription:ligne, verification:{ok:true}, resultats:['joint','refus','rappeler','sans_suite'],
  compte:{id:'01',nom:ligne.compte_nom,telephone:'+33600000001'},contact:{nom:'Dominique',mobile:'+33600000002'},
  lien_whatsapp:'https://wa.me/33600000002',lien_mailto,blocages:[{code:'compte_site',libelle:'À débloquer'}] };
const panneau = (changements = {}, props = {}) => rendre(Panneau,{etat:{donnees:{...donnees,...changements}},...props});
for (const canal of ['telephone','whatsapp','email','visite',null]) await test('Canal · ' + (canal || 'tâche'),() => {
  const html = panneau({activite:{...activite,canal}});
  assert.equal(html.includes('tel:'),canal === 'telephone');
  assert.equal(html.includes('Ouvrir WhatsApp'),canal === 'whatsapp');
  assert.equal(html.includes('Copier le message'),['whatsapp','email'].includes(canal));
  assert.equal(html.includes("Ouvrir le brouillon d'e-mail"),canal === 'email');
  if (canal === 'email') {
    let ouvert;
    fenetre.location.assign = url => { ouvert = url; };
    boutons.get("Ouvrir le brouillon d'e-mail")();
    assert.equal(ouvert,lien_mailto);
  }
  assert.match(html,/Résultat obligatoire.*<select required.*disabled="">Terminer/s);
});
await test('File du jour et ouverture du panneau par identifiant d’activité',() => {
  let id;
  const action = {...activite,id:'02',inscription_id:ligne.id,statut:'a_faire',echeance:'2027-03-09T08:00:00Z'};
  const props = {lignes:[{...ligne,statut:'en_cours'}],activites:[action],aujourdHui:'2027-03-10',ouvrirAction:valeur => {id = valeur;}};
  assert.match(plans({etat:'actif'},props),/Pharmacie fictive 01.*Camille.*Appel de bienvenue.*En retard/);
  boutons.get(action.titre)();
  assert.equal(id,action.id);
  const fin = {...action,statut:'fait',resultat_code:'non_joint'};
  assert.match(plans({etat:'actif'},{...props,activites:[fin],onglet:'faites'}),/Pas jointe/);
});
await test('Vérification et témoin',() => {
  const html = panneau({verification:{ok:false,texte:'Compte archivé'}});
  assert.match(html,/Ne pas contacter : Compte archivé.*Sans suite/);
  assert.doesNotMatch(html,/Appeler|>Jointe<|>Refus<|Modifier le contact/);
  const temoin = panneau({inscription:{...ligne,temoin:true,sortie:'2027-04-20'}});
  assert.match(temoin,/Témoin jusqu'au 20\/04 : ne pas solliciter pour cette action\./);
  assert.doesNotMatch(temoin,/Appeler|Terminer/);
});
await test('Tournée automatique, deux cases à cocher',() => {
  const html = panneau();
  assert.match(html,/Prête à commander \?.*Tournée · contrôle automatique.*attribuer une tournée.*Compte du site.*Logiciel/);
  assert.equal(html.match(/type="checkbox"/g).length,2);
});
for (const raison of Object.keys(LEXIQUE.raison_repli)) await test('Repli · ' + raison,() => {
  assert.ok(panneau({repli:{de:'whatsapp',raison}}).includes('Prévu par WhatsApp ; appel à la place : ' + libelle('raison_repli',raison) + '.'));
});
await test('Aucune cause restante, aucune phrase',() => assert.doesNotMatch(panneau({repli:{de:'email',raison:null}}),/Prévu par/));
await test('Opposition uniquement avec canal et refus',() => {
  for (const resultat of Object.keys(LEXIQUE.resultat)) for (const canal of [null,'telephone']) {
    const html = panneau({activite:{...activite,canal},resultats:[resultat]},{resultat});
    assert.equal(html.includes('Ne plus contacter par ce canal'),!!canal && resultat === 'refus');
    if (resultat === 'refus') assert.match(html,/Frein obligatoire.*required/);
    if (resultat === 'rappeler') assert.match(html,/datetime-local/);
  }
});
await test('Cinq derniers contacts nommés',() => {
  const derniers_contacts = Array.from({length:6},(_,n) => ({par:'Camille',titre:'Conversation ' + n,canal:'telephone',resultat_code:'non_joint'}));
  const html = panneau({derniers_contacts});
  assert.equal(html.match(/Camille/g).length,5);
  assert.doesNotMatch(html,/Conversation 5/);
});
const repartition = { calcul,etat:{donnees:{equipe:[{...membre,capacite_jour:null}],'plans.synthese':{charge}}},inscriptions:[ligne,ligne] };
await test('Aperçu sans personne fictive, accords à zéro et à un',() => {
  for (const n of [0,1]) {
    const html = plans({apercu:{...plan.apercu,charge:[{email,actions:n,par_jour:4},{email:null,actions:45}],jours_pour_ecouler:n}});
    assert.doesNotMatch(html,/45 actions|capacité non réglée/);
    assert.ok(html.includes(n + ' action · 4 par jour'));
    assert.ok(html.includes(n + ' jour ouvré,'));
    assert.ok(plans({etat:'actif',jours_pour_ecouler:n},{onglet:'attente',lignes:[ligne]}).includes(n + ' jour ouvré,'));
    const carte = rendre(Repartition,{...repartition,inscriptions:[ligne].slice(0,n),reste:n});
    assert.ok(carte.includes(n + ' action attend :'));
    assert.ok(carte.includes(n + ' inscription restante<'));
  }
});
await test('Pas de bouton pour la personne en lecture seule même pour un administrateur',() => {
  const etat = {donnees:{equipe:[{...membre,role:'lecture'}],'plans.synthese':{charge:[{...charge[0],a_replanifier:12}]}}};
  assert.doesNotMatch(rendre(Repartition,{calcul,etat}),/Replanifier/);
});
await test('Capacité vide et charge',() => {
  const html = rendre(Repartition,repartition);
  assert.match(html,/4 ou 5 actions par jour si ce n'est qu'une partie de votre travail, 8 si c'est l'essentiel.*2 actions attendent : capacité non réglée.*name="capacite"[^>]*value="".*Prévues.*Faites/);
});
await test('Transfert seulement vers une autre personne active, habilitée et disponible',() => {
  const autre = {...membre,id:'02',nom_affiche:'Alex',email:'alex@exemple.test'};
  const vue = equipe => rendre(Repartition,{calcul,etat:{donnees:{equipe,'plans.synthese':{charge}}}});
  assert.doesNotMatch(vue([membre]),/Transférer/);
  for (const cas of [{actif:false},{role:'lecture'},{capacite_jour:0},{capacite_jour:null}]) {
    const html = vue([membre,{...autre,...cas}]);
    assert.doesNotMatch(html.split('</article>')[0],/Transférer/);
    assert.equal(html.match(/>Transférer</g).length,1);
  }
  assert.equal(vue([membre,autre]).match(/>Transférer</g).length,2);
});
await test('Durées de toutes les étapes dans l’aperçu et dans la file',() => {
  assert.match(plans(),/Toutes les étapes, autres plans actifs compris · 4 jours ouvrés, sans compter les nouvelles pharmacies/);
  assert.match(plans({etat:'actif',jours_pour_ecouler:56},{onglet:'attente',lignes:[ligne]}),
    /Toutes les étapes, tous plans actifs confondus · 56 jours ouvrés, sans compter les nouvelles pharmacies/);
});
await test('Replanifier, confirmation, lots successifs et bilan',async () => {
  const lots = [{replanifiees:50,restantes:12,jusqu_au:'2027-01-29'},{replanifiees:12,restantes:0,jusqu_au:'2027-01-13'}];
  let relectures = 0, bilan = '';
  const ecriture = {recharger:()=>relectures++,enregistrer:async (action,d) => {
    assert.equal(action,'plans.replanifier');
    assert.deepEqual(d,{email});
    return lots.shift();
  }};
  const vue = (n,props={},suite) => rendre(Repartition,{calcul,ecriture,annoncer:texte=>{bilan=texte;},...props,etat:{donnees:{equipe:[membre],
    'plans.synthese':{charge:[{...charge[0],a_replanifier:n}]}}}},suite);
  assert.doesNotMatch(vue(0),/Replanifier/);
  assert.doesNotMatch(vue(62,lecture),/Replanifier/);
  assert.match(vue(62,{},false),/Replanifier 62 actions/);
  boutons.get('Replanifier ')();
  assert.match(vue(62,{},true),/Les actions en retard seront replacées à partir d'aujourd'hui, les plus anciennes d'abord. D'autres actions peuvent glisser. Les rappels convenus à venir gardent leur date./);
  boutons.get('Confirmer')();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(lots.length,0);
  assert.equal(relectures,1);
  assert.equal(bilan,"62 actions replanifiées, jusqu'au 29/01/2027.");
});
await test('Transfert répété et reste affiché',async () => {
  const valeurs = [62,12,0];
  const parametres = {de:email,vers:'alex@exemple.test'};
  const enregistrer = async (action,d) => {
    assert.equal(action,'plans.transferer');
    assert.deepEqual(d,parametres);
    return {restantes:valeurs.shift()};
  };
  await transferer(enregistrer,parametres,reste => assert.ok(rendre(Repartition,{...repartition,reste}).includes(reste + (reste > 1 ? ' inscriptions restantes' : ' inscription restante'))));
  assert.equal(valeurs.length,0);
});
await test('Arrêt du transfert en cas d’erreur, sans masquer le reste',async () => {
  const valeurs = [{restantes:13},null];
  let appels = 0, reste;
  await transferer(async () => valeurs[appels++],{de:email,vers:'alex@exemple.test'},n => { reste = n; });
  assert.equal(appels,2);
  assert.equal(reste,13);
});
await test('Lecture seule sur les trois écrans',() => {
  const html = [plans({},lecture),plans({etat:'actif'},{...lecture,lignes:[ligne],onglet:'suivi'}),rendre(Repartition,{...repartition,...lecture}),
    ...['telephone','whatsapp','email'].map(canal => panneau({activite:{...activite,canal},lien_mailto:undefined,lien_whatsapp:undefined,contact:{nom:'Dominique'}},lecture)),
    panneau({activite:{...activite,canal:'whatsapp'}},lecture)].join('');
  assert.doesNotMatch(html,/336000|wa\.me|brouillon|Terminer|Copier le message|Inscrire des|Enregistrer|Suspendre|Transférer|Démarrer|Modifier le contact|Mettre en pause/);
});

const active = {...ligne,statut:'en_cours',date_estimee:null,enjeu:600,etape_titre:'Bienvenue',version:4};
const autre = {...active,id:'02',compte_id:'02',compte_nom:'Pharmacie fictive 02',assigne_email:'alex@exemple.test'};
const action = {...activite,inscription_id:active.id,echeance:'2027-03-12T14:30:00Z',origine:'plan'};
const demarre = {...plan,etat:'actif',observees:15,attendu:7.01,ecart:7.99,fourchette:3.77};
await test('Carte limitée aux inscriptions en attente et onglet avec les suites',()=>{
  const lignes = [ligne,{...autre,etapes_total:2}];
  const html = plans(demarre,{lignes,onglet:'attente'});
  assert.match(html,/Pas encore commencées<\/dt><dd>1</);
  assert.match(html,/File d'attente.*Pharmacie fictive 02/s);
  assert.match(plans({...demarre,file:0},{lignes}),/Pas encore commencées<\/dt><dd>0</);
});

await test('Accords du bilan et de la comparaison',()=>{
  for (const n of [0,1,2]) {
    const bilan = {inscrites:Array(n).fill(ligne),ignorees:[]};
    assert.ok(plans(demarre,{bilan}).includes(n+(n>1?' inscriptions enregistrées.':' inscription enregistrée.')));
  }
  const comparaison = {traitees:{nombre:10,taux:0},temoins:{nombre:10,taux:1},difference:-1,bas:-1,haut:0};
  assert.match(plans({...demarre,mesure:{comparaison,sans_contact:1}}),/Comparaison non concluante : 1 suivi fermé avant toute action\./);
});

await test('Carte mensuelle, fourchette, témoins hors charge et entonnoir',() => {
  const lignes = [active,{...autre,temoin:true,enjeu:5000},
    {...autre,id:'03',statut:'reussi',temoin:true,sortie:'2027-03-01'},
    {...active,id:'04',statut:'reussi',sortie:'2027-02-01'}];
  const html = plans(demarre,{lignes,aujourdHui:'2027-03-12'});
  assert.match(html,/En cours<\/dt><dd>1.*Groupe de comparaison<\/dt><dd>1.*Enjeu mensuel<\/dt><dd>600\s€/);
  assert.match(html,/Réussites du mois<\/dt><dd>15.*Attendues sans action<\/dt><dd>7.*Écart<\/dt><dd>8 \(± 4\)/);
  assert.match(html,/Par motif et par étape.*Bienvenue<\/dt><dd>1/);
  assert.doesNotMatch(html,/Les témoins ont vu/);
  assert.match(plans({...demarre,ecart:null}),/Écart<\/dt><dd>—/);
});
for (const [nombre,bas,haut] of [[10,-0.02,0.65],[25,-0.01,0.45],[25,0.17,0.57]]) {
  await test('Comparaison · ' + nombre + ' témoins, borne basse ' + bas,() => {
    const comparaison = {traitees:{nombre:25,taux:0.6},temoins:{nombre,taux:0.2},difference:0.4,
      bas,haut,indicatif:nombre<20,non_concluant:bas<=0};
    const html = plans({...demarre,mesure:{comparaison}});
    assert.ok(html.includes('Groupe de comparaison · 90 derniers jours'));
    assert.ok(html.includes('60 % sur 25 · Témoins · 20 % sur ' + nombre));
    assert.ok(html.includes('40 points · Intervalle à 90 % de ' + Math.round(100*bas) + ' à ' + Math.round(100*haut) + ' points'));
    assert.equal(html.includes('indicatif'),nombre<20);
    assert.equal(html.includes('non concluant'),bas<=0);
    assert.ok(html.includes('Les témoins ont vu les canaux de groupe (menu du site, groupe WhatsApp, dépliant).'));
  });
}
await test('Gestes du serveur · jointe au troisième essai, sans suite et mesures par motif',() => {
  const par_motif = {inscrite_recente:{nombre:60,observees:50,attendu:38,ecart:12,fourchette:4.2}};
  const gestes = {premier_contact:{joint:{nombre:40,observees:30,taux_net:-0.05},
    non_joint:{nombre:20,observees:20,taux_net:0.7,hypothese:true}},
    canaux:{telephone:{nombre:60,taux:1},visite:{nombre:0}}};
  const html = plans({...demarre,par_motif,gestes},{onglet:'gestes',lignes:[{...active,statut:'reussi'}],
    activites:[{...action,statut:'fait',tentative:2,resultat_code:'joint'}]});
  assert.match(html,/90 derniers jours.*60<\/td><td>50<\/td><td>38<\/td><td>12 \(± 4\)/);
  assert.match(html,/Premier contact · joint.*40<\/td><td>75 %<\/td><td>-5 points/);
  assert.match(html,/Premier contact · non joint.*20<\/td><td>100 % · hypothèse de départ<\/td><td>70 points/);
  assert.match(html,/Contact abouti · Téléphone.*60<\/td><td>100 %/);
  assert.doesNotMatch(html,/Contact abouti · Visite|>Moi<|>Tous<|>Volet</);
  assert.match(plans({...demarre,gestes:{premier_contact:{joint:{nombre:1,observees:0,taux_net:null}}}},{onglet:'gestes'}),
    /Premier contact · joint.*0 %<\/td><td>—/);
});
await test('Deux blocages sur une seule inscription, même compte réinscrit',() => {
  const blocages = [{code:'tournee',libelle:'À débloquer : attribuer une tournée'},
    {code:'logiciel',libelle:'À débloquer : vérifier le logiciel'}].map(b => ({...b,compte_id:active.compte_id,compte_nom:active.compte_nom,inscription_id:active.id}));
  const html = plans({...demarre,blocages},{onglet:'blocages',lignes:[active,autre,{...active,id:'03',statut:'sorti'}]});
  assert.equal(html.match(/Pharmacie fictive 01/g).length,1);
  assert.doesNotMatch(html,/Pharmacie fictive 02/);
  for (const b of blocages) assert.ok(html.includes('crm-ton-attention">' + b.libelle + '</span>'));
});
await test('Noms limités à 80, titre et objet à 120, limite effacée',() => {
  const html = plans({reglages:{taille_max:null},etapes:{inscrite_recente:[{...etape,type:'email'}]}});
  assert.equal(html.match(/name="nom"[^>]*maxlength="80"/gi).length,2);
  assert.equal(html.match(/maxlength="120"/gi).length,2);
  assert.match(html,/name="taille_max"[^>]*placeholder="Sans limite"/);
});
await test('Enjeu nommé et durée inconnue faute de capacité',() => {
  const html = plans({apercu:{...plan.apercu,charge:[{email,actions:2,par_jour:null}],jours_pour_ecouler:null}});
  assert.match(html,/26 pharmacies · enjeu mensuel 1\s400\s€/);
  assert.match(html,/2 actions · capacité non réglée.*Durée inconnue : choisissez un responsable et réglez la répartition ; le délai sera calculé cette nuit\./);
});
await test('Replis explicites et anciens, avec et sans offre par e-mail',() => {
  const etapes = {inscrite_recente:[{...etape,nature:'offre'}]};
  const replis = ['whatsapp_non_pret','verrou_ferme'];
  const html = plans({etapes,replis});
  assert.match(html,/Les offres par WhatsApp de ce plan partiront en appel/);
  assert.doesNotMatch(html,/Les offres par e-mail/);
  assert.doesNotMatch(plans({replis}),/Les offres par/);
  for (const liste of [['whatsapp_non_pret'],[{de:'whatsapp',vers:'email',raison:'whatsapp_non_pret'}]])
    assert.match(plans({etapes,replis:liste}),/Les offres par WhatsApp de ce plan partiront par e-mail : le canal WhatsApp n'est pas prêt\./);
  assert.match(plans({replis:[{de:'email',vers:'appel',raison:'verrou_ferme'}]}),/Les offres par e-mail de ce plan partiront en appel : l'e-mail commercial n'est pas ouvert\./);
});
await test('Petit groupe · aucun enjeu fictif même dans la confirmation',() => {
  let texte;
  const html = rendre(Demarrage,{plan:{...plan,apercu:{...plan.apercu,temoins_possibles:1}},choix:'10',calcul,charge,membres:[membre],
    demander:(_,t) => { texte=t; }});
  boutons.get('Démarrer')();
  for (const phrase of [html,texte]) {
    assert.ok(phrase.includes('Ce plan est trop petit pour un groupe de comparaison à ce pourcentage : aucune pharmacie ne sera mise de côté.'));
    assert.doesNotMatch(phrase,/€|0 pharmacies/);
  }
});
await test('Rappel à l’heure de Paris dans les deux vues et historique des essais',() => {
  assert.match(plans(demarre,{lignes:[active],activites:[action],aujourdHui:'2027-03-12'}),/Échéance · 12\/03.*15:30/);
  assert.match(panneau({activite:{...action,notes:'2027-03-10 — À rappeler\n2027-03-11 — Replanifiée (prévue le 2027-03-09)\nRappeler le titulaire'}}),/Bienvenue · 12\/03.*15:30.*Historique de cette action.*crm-notes">10\/03\/2027 — À rappeler\n11\/03\/2027 — Replanifiée \(prévue le 2027-03-09\)\nRappeler le titulaire.*Résultat obligatoire/i);
  assert.doesNotMatch(panneau(),/Historique de cette action/);
});
await test('Contrôles des trois motifs à tout rang, hors reconquête',() => {
  for (const [motif,rang] of [['inscrite_tiede',0],['inscrite_recente',1],['inscrite_ancienne',2],['silence',0]]) {
    const html = panneau({inscription:{...active,motif,rang}});
    assert.equal(html.match(/type="checkbox"/g)?.length || 0,motif === 'silence' ? 0 : 2);
  }
});
await test('Site automatique, à confirmer ou confirmé à la main',() => {
  const html = panneau({blocages:[]});
  assert.match(html,/Compte du site · contrôle automatique.*crm-ton-ok/);
  assert.equal(html.match(/type="checkbox"/g).length,1);
  assert.match(panneau(),/type="checkbox"\/>Compte du site/);
  assert.match(panneau({blocages:[],inscription:{...active,controle:{compte_site:{fait:true}}}}),/checked=""\/>Compte du site/);
});
await test('Relecture · contrôles, contact et résultat désactivés',() => {
  const html = panneau({},{etat:{donnees,rafraichissement:true},resultat:'joint'});
  assert.equal(html.match(/type="checkbox" disabled/g).length,2);
  assert.match(html,/disabled="">Enregistrer le contact.*disabled="">Terminer/);
});
await test('Raison précise et ancien refus téléphonique',() => {
  const verification = {ok:false,code:'opposition',texte:'Cette pharmacie a refusé ce canal : message non envoyé.'};
  for (const html of [panneau({verification}),panneau({interdit:{code:'opposition_canal',libelle:'Cette pharmacie a demandé à ne plus être appelée.'}})]) {
    assert.match(html,/Ne pas contacter : Cette pharmacie a demandé à ne plus être appelée\./);
    assert.doesNotMatch(html,/message non envoyé|Appeler|>Jointe</);
  }
  assert.match(panneau({verification,interdit:{code:'bloquee',libelle:'Bloquée dans Odoo'}}),/Ne pas contacter : Bloquée dans Odoo/);
});

// Les lectures sont résolues entre deux rendus. Les appels traversent useEcriture.
async function monter(Ecran, options = {}) {
  const appels = [];
  const detail = options.plan || demarre;
  const reponses = {
    'intelligence.etat':calcul, 'equipe.noms':{membres:[membre]}, 'plans.synthese':{plans:options.plans || [detail],charge:options.charge || charge},
    'plans.lire':{plan:detail}, 'plans.action':{...donnees,activite:action,inscription:active},
    'comptes.lister':{lignes:[{id:ligne.compte_id,nom:ligne.compte_nom}]},
    'equipe.lister':{lignes:[membre],total:1,limite:100},
  };
  async function appel(nom,params) {
    appels.push([nom,params]);
    if (nom === 'plans.replanifier') return {donnees:await options.lot()};
    if (options.echec?.(nom,params)) throw new Error('Connexion indisponible.');
    if (nom === 'plans.lire' && options.plans) return {donnees:{plan:options.plans.find(p => p.code === params.donnees.code)}};
    if (nom === 'plans.lister') return {donnees:{lignes:params.filtres.volet ? [] : [active,autre],total:2}};
    if (nom === 'activites.lister') return {donnees:{lignes:params.filtres.statut === 'fait' ? [] : [
      {...action,echeance:'2020-03-12T14:30:00Z'},{...action,id:'02',inscription_id:autre.id,titre:'Autre appel',echeance:'2020-03-12T14:30:00Z'},
      {...action,id:'03',titre:'Appel futur',echeance:'2099-03-12T14:30:00Z'}],total:3,limite:100}};
    return {donnees:reponses[nom] || {}};
  }
  let suite = false;
  const actualiser = async () => {
    for (let n=0;n<10;n++) {
      const html = rendre(Ecran,{appel,activiteId:action.id,...options.props},suite);
      suite = true;
      if (!simulation.effets.length) return html;
      for (const effet of simulation.effets) effet();
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.fail('Lectures répétées');
  };
  const html = await actualiser();
  appels.length = 0;
  return {html,appels,actualiser};
}
const trouver = condition => elements.find(({type,props}) => condition(type,props))?.props;
const soumettre = (champs,index = 0) => elements.filter(e => e.type === 'form')[index].props.onSubmit({
  preventDefault() {}, currentTarget:champs,
});
const choisirResultat = valeur => trouver((t,p) => t === 'select' && p.required).onChange({target:{value:String(valeur)}});

for (const [resultat,champs,attendu] of [
  ['refus',{frein:'0'},{frein:Object.keys(LEXIQUE.frein)[0]}],
  ['refus',{frein:'1',opposition:'on'},{frein:Object.keys(LEXIQUE.frein)[1],ne_plus_contacter:true}],
  ['rappeler',{date:'2027-03-12T15:30'},{rappel_le:new Date('2027-03-12T15:30').toISOString()}],
]) await test('Clôture confirmée · ' + resultat + (champs.opposition ? ' avec opposition' : ''),async () => {
  let ferme = 0;
  const {html,appels,actualiser} = await monter(EcranAction,{props:{fermer:() => ferme++}});
  assert.match(html,/disabled="">Terminer/);
  choisirResultat(donnees.resultats.indexOf(resultat));
  await actualiser();
  soumettre({note:'Essai',...champs},1);
  assert.match(await actualiser(),/Confirmer le résultat/);
  assert.deepEqual(appels,[]);
  await boutons.get('Confirmer')();
  assert.deepEqual(appels,[['activites.terminer',{id:action.id,version:7,donnees:{resultat_code:resultat,resultat:'Essai',...attendu}}]]);
  assert.equal(ferme,1);
});
function annulerDialogueInterieur() {
  const dialogues = elements.filter(e => e.type === 'dialog');
  assert.equal(dialogues.length,2);
  let stop = false;
  const evenement = {preventDefault() {},stopPropagation() { stop = true; }};
  dialogues[1].props.onCancel(evenement);
  trouver((t,p) => t === 'div' && p.onCancel)?.onCancel(evenement);
  if (!stop) dialogues[0].props.onCancel(evenement);
}
await test('Échap dans l’aide conserve le tiroir',async () => {
  let ferme = 0;
  const {actualiser} = await monter(EcranAction,{props:{fermer:() => ferme++}});
  boutons.get('?')();
  await actualiser();
  annulerDialogueInterieur();
  assert.equal(ferme,0);
  assert.equal((await actualiser()).match(/<dialog/g).length,1);
});
await test('Annulation imbriquée et clôture en échec gardent le panneau',async () => {
  let ferme = 0;
  const {appels,actualiser} = await monter(EcranAction,{props:{fermer:() => ferme++},echec:n => n === 'activites.terminer'});
  choisirResultat(0);
  await actualiser();
  soumettre({note:'Essai'},1);
  await actualiser();
  annulerDialogueInterieur();
  assert.equal(ferme,0);
  assert.deepEqual(appels,[]);
  assert.doesNotMatch(await actualiser(),/Confirmer le résultat/);
  soumettre({note:'Essai'},1);
  await actualiser();
  await boutons.get('Confirmer')();
  assert.equal(ferme,0);
  assert.match(await actualiser(),/Connexion indisponible/);
});
await test('Contrôle logiciel avec la version de l’inscription',async () => {
  const {appels} = await monter(EcranAction);
  await elements.filter(e => e.props.type === 'checkbox')[1].props.onChange({target:{checked:true}});
  assert.deepEqual(appels,[['plans.controler',{id:active.id,version:4,donnees:{cle:'logiciel',fait:true}}]]);
});
await test('Démarrer seulement après confirmation, version comprise',async () => {
  const {appels,actualiser} = await monter(EcranPlans,{plan});
  trouver((t,p) => t === 'select' && p.value === '' && !p.name && p.onChange && !p.required).onChange({target:{value:'10'}});
  await actualiser();
  boutons.get('Démarrer')();
  assert.match(await actualiser(),/crm-confirmation.*140\s€/);
  assert.deepEqual(appels,[]);
  await boutons.get('Confirmer')();
  assert.deepEqual(appels,[['plans.demarrer',{id:undefined,version:1,donnees:{code:plan.code,temoin_pct:10}}]]);
});
await test('Enregistrer une étape modifiée, relecture réinitialisée et plafond vidé',async () => {
  const {appels,actualiser} = await monter(EcranPlans,{plan:{...plan,reglages:{...plan.reglages,taille_max:80}}});
  trouver((t,p) => t === 'input' && p.type === 'checkbox' && 'required' in p).onChange({target:{checked:true}});
  await actualiser();
  trouver((t,p) => t === 'input' && p.value === 'Bienvenue').onChange({target:{value:'Nouvelle étape'}});
  await actualiser();
  soumettre({nom:plan.nom,taille_max:'',repos_jours:'60'},1);
  assert.match(await actualiser(),/crm-confirmation/);
  assert.deepEqual(appels,[]);
  await boutons.get('Confirmer')();
  assert.deepEqual(appels,[['plans.enregistrer',{id:undefined,version:1,donnees:{code:plan.code,nom:plan.nom,responsable_email:email,
    reglages:(({taille_max:_,...r}) => r)(plan.reglages),relus:false,etapes:{inscrite_recente:[{...etape,titre:'Nouvelle étape'}]}}}]]);
});
for (const panne of [false,true]) await test('Une relecture en fin de lots, panne : '+panne,async () => {
  let n = 0, terminer;
  const attente = new Promise(resolve => { terminer = resolve; });
  const {appels,actualiser} = await monter(EcranRepartition,{charge:[{...charge[0],a_replanifier:62}],
    echec:nom=>panne && n===2 && nom==='plans.synthese',lot:async () => {
    if (++n === 1) return {replanifiees:50,restantes:12,jusqu_au:'2027-01-29'};
    await attente;
    if (panne) throw Object.assign(new Error('Connexion indisponible.'),{status:409});
    return {replanifiees:12,restantes:0,jusqu_au:'2027-01-30'};
  }});
  boutons.get('Replanifier ')();
  await actualiser();
  boutons.get('Confirmer')();
  await new Promise(resolve => setImmediate(resolve));
  await actualiser();
  assert.deepEqual(appels.map(([nom])=>nom),['plans.replanifier','plans.replanifier']);
  terminer();
  await new Promise(resolve => setImmediate(resolve));
  const html = await actualiser();
  if (panne) assert.ok(html.includes('Réessayer'));
  for (const action of ['plans.synthese','plans.lister','equipe.lister','intelligence.etat'])
    assert.equal(appels.filter(([nom])=>nom===action).length,1,action);
  assert.ok(html.includes(panne ? '50 actions replanifiées, puis arrêt : Connexion indisponible. Cliquez de nouveau pour continuer.' :
    "62 actions replanifiées, jusqu'au 30/01/2027."));
});
await test('Capacité vide envoyée nulle et transfert vers soi exclu',async () => {
  const {appels,actualiser,html} = await monter(EcranRepartition);
  assert.doesNotMatch(html,/<option[^>]*>Camille/);
  soumettre({capacite:'',territoires:'75'});
  await actualiser();
  assert.deepEqual(appels,[]);
  await boutons.get('Confirmer')();
  assert.deepEqual(appels,[['equipe.enregistrer',{id:membre.id,version:1,donnees:{capacite_jour:null,territoires:['75']}}]]);
});
for (const Ecran of [EcranPlans,EcranRepartition]) await test(Ecran.name + ' · réessayer après lecture impossible',async () => {
  let erreur = true;
  const {html,actualiser} = await monter(Ecran,{echec:(nom,p) => erreur && nom === 'plans.lister' && (Ecran === EcranRepartition || p.filtres.volet === 'a_trier')});
  assert.match(html,/Connexion indisponible.*Réessayer/);
  erreur = false;
  boutons.get('Réessayer')();
  assert.doesNotMatch(await actualiser(),/Connexion indisponible|Chargement/);
});
await test('Moi, échéance future, historique borné et fermeture avec ou sans écriture',async () => {
  const {html,actualiser,appels} = await monter(EcranPlans);
  assert.match(html,/Appel de bienvenue.*Autre appel/);
  assert.doesNotMatch(html,/Appel futur/);
  boutons.get('Moi')();
  const moi = await actualiser();
  assert.match(moi,/Appel de bienvenue/);
  assert.doesNotMatch(moi,/Autre appel/);
  boutons.get('Gestes')();
  await actualiser();
  assert.deepEqual(appels,[]);
  boutons.get('Terminées')();
  await actualiser();
  assert.equal(appels.length,1);
  const {filtres} = appels[0][1];
  assert.equal(filtres.statut,'fait');
  assert.equal(Date.parse(filtres.echeance_fin)-Date.parse(filtres.echeance_debut),29*86400000);
  boutons.get('À faire')();
  await actualiser();
  for (const ecrire of [false,true]) {
    boutons.get('Appel de bienvenue')();
    await actualiser();
    if (ecrire) {
      await elements.filter(e => e.props.type === 'checkbox').at(-1).props.onChange({target:{checked:true}});
      await actualiser();
    }
    appels.length = 0;
    boutons.get('Fermer')();
    await actualiser();
    assert.equal(appels.some(([n]) => n === 'plans.synthese'),ecrire);
    assert.ok(!appels.some(([,p]) => p?.filtres?.statut === 'fait'));
    if (!ecrire) assert.deepEqual(appels,[]);
  }
});
await test('Changer de plan quitte les lectures de Terminées',async () => {
  const second = {...demarre,code:'reconquete',modele:'reconquete',nom:'Reconquête'};
  const {actualiser,appels} = await monter(EcranPlans,{plans:[demarre,second]});
  boutons.get('Terminées')();
  await actualiser();
  appels.length = 0;
  boutons.get(second.nom)();
  assert.match(await actualiser(),/aria-selected="true"[^>]*>À faire/);
  boutons.get('Mettre en pause')();
  assert.match(await actualiser(),/Les pharmacies jamais contactées attendent la relance.*Celles déjà contactées restent jugées à leur date/);
  await boutons.get('Confirmer')();
  await actualiser();
  assert.ok(appels.some(([n]) => n === 'plans.synthese'));
  assert.ok(!appels.some(([,p]) => p?.filtres?.statut === 'fait'));
});
await test('Observation sans relecture et sans modification des étapes',async () => {
  const {appels,actualiser} = await monter(EcranPlans,{plan});
  trouver((t,p) => t === 'input' && p.type === 'checkbox' && !('required' in p)).onChange({target:{checked:true}});
  assert.match(await actualiser(),/· en observation/);
  soumettre({nom:plan.nom,repos_jours:'60'},1);
  await actualiser();
  await boutons.get('Confirmer')();
  const d = appels[0][1].donnees;
  assert.deepEqual(d.reglages.observation,['inscrite_recente']);
  assert.equal(d.relus,false);
  assert.ok(!d.etapes);
});

const avertissement = 'Ce motif est en observation : seules les pharmacies que vous inscrivez ici seront appelées.';
await test('Motif observé proposé seulement pour inscrire, séquence vide écartée, hors bilan visible',async () => {
  const detail = {...demarre,etapes:{inscrite_tiede:[etape],inscrite_ancienne:[],inscrite_recente:[etape]},
    reglages:{...plan.reglages,observation:['inscrite_tiede']},sans_contact:7,mesure:{sans_contact:9},
    apercu:{...plan.apercu,en_observation:{inscrite_tiede:34}}};
  const {actualiser,html} = await monter(EcranPlans,{plan:detail});
  assert.match(html,/34 en observation : repérées, sans action/);
  assert.match(html,/7 suivis fermés avant toute action : non comptés dans le bilan/);
  assert.match(html,/9 suivis fermés avant toute action/);
  boutons.get('Inscrire des pharmacies')();
  const rendu = await actualiser();
  const listes = rendu.match(/<select name="motif".*?<\/select>/g);
  assert.equal(listes.length,2);
  assert.deepEqual(listes.map(l=>l.match(/<option/g).length),[2,1]);
  assert.match(listes[1],/moins d/);
  assert.match(listes[0],/\(en observation\)/);
  assert.ok(rendu.includes(avertissement));
  trouver((t,p)=>t==='select' && p.name==='motif' && p.onChange).onChange({target:{value:'1'}});
  assert.ok(!(await actualiser()).includes(avertissement));
});

await test('Confirmation pour une seule pharmacie',async()=>{
  const {actualiser} = await monter(EcranPlans);
  boutons.get('Inscrire des pharmacies')();
  await actualiser();
  trouver((t,p)=>t==='input' && p.type==='checkbox' && p.checked===false && 'disabled' in p).onChange();
  await actualiser();
  soumettre({motif:'0'});
  assert.match(await actualiser(),/Inscrire 1 pharmacie à ce plan \?/);
});

await test('Relancer dans un motif observé avec étapes',()=>{
  const detail = {...demarre,reglages:{...plan.reglages,observation:['inscrite_ancienne']}};
  const tri = [{...ligne,id:null,statut:null,entree:'2023-01-10'}];
  for (const suite of [[],[etape]]) {
    const html = plans({...detail,etapes:{inscrite_ancienne:suite}},{onglet:'tri',tri});
    assert.equal(html.includes('Relancer (en observation)'),!!suite.length);
    assert.equal(html.includes(avertissement),!!suite.length);
  }
});

for (const sans_contact of [0,1,2,3])
  await test('Comparaison · '+sans_contact+' suivis sans action sur 20',()=>{
    const comparaison = {traitees:{nombre:20,taux:0},temoins:{nombre:20,taux:1},difference:-1,
      bas:-1,haut:-0.8,non_concluant:sans_contact>=2};
    const html = plans({...demarre,sans_contact:4,mesure:{comparaison,sans_contact}});
    assert.equal(html.includes('Comparaison non concluante : '+sans_contact+' suivis fermés avant toute action.'),sans_contact>=2);
  });
console.log(ok + ' ok, ' + ko + ' ko');
process.exit(ko ? 1 : 0);
