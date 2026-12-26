import { creerBancCrm, repondreCrm } from './banc/crm-banc.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LEXIQUE, libelle } from '../src/crm/lexique.js';

globalThis.fetch = () => { throw new Error('Réseau interdit'); };
let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; }
  catch (e) { ko++; console.error('✗',nom,e.message.slice(0,600)); }
}

const require = createRequire(import.meta.url);
const chemin = nom => pathToFileURL(require.resolve(nom)).href;
const noms = ['Objectifs','Analyse','ReglagesCalcul'];
// Les événements sont captés à la création des éléments, avant que le rendu statique les retire.
const compilation = await build({
  stdin:{contents:noms.map(n => `export { Vue as ${n}, default as Ecran${n} } from './${n}.jsx';`).join('\n') +
    "\nexport { observer } from 'react/jsx-runtime'; export { reprendre } from 'react';",resolveDir:process.cwd()+'/src/crm'},
  bundle:true, write:false, format:'esm', platform:'node', jsx:'automatic', loader:{'.css':'empty'},
  plugins:[{name:'evenements',setup(b) {
    b.onResolve({filter:/^react$/}, () => ({path:'react',namespace:'etats'}));
    // Entre deux rendus statiques d'un parcours, rejouer les changements d'état des événements.
    b.onLoad({filter:/.*/,namespace:'etats'}, () => ({contents:`
      export * from '${chemin('react')}';
      import * as react from '${chemin('react')}';
      let etats, rang;
      export function reprendre(memoire) { etats = memoire; rang = 0; }
      export function useEffect(effet, deps) {
        if (etats?.effets) etats.effets.push(effet);
        else react.useEffect(effet,deps);
      }
      export function useState(initial) {
        if (!etats) return react.useState(initial);
        const i = rang++, memoire = etats;
        const [valeur] = react.useState(memoire.has(i) ? memoire.get(i) : initial);
        return [valeur, v => memoire.set(i, typeof v === 'function' ? v(memoire.has(i) ? memoire.get(i) : valeur) : v)];
      }
    `}));
    b.onResolve({filter:/^react\/jsx-runtime$/}, () => ({path:'jsx',namespace:'rendu'}));
    b.onResolve({filter:/^file:/}, a => ({path:a.path,external:true}));
    b.onLoad({filter:/.*/,namespace:'rendu'}, () => ({contents:`
      import * as react from '${chemin('react/jsx-runtime')}';
      export const Fragment = react.Fragment;
      let voir;
      export function observer(fn) { voir = fn; }
      const suivre = creer => (type, props, cle) => {
        voir?.(type,props);
        return creer(type,props,cle);
      };
      export const jsx = suivre(react.jsx), jsxs = suivre(react.jsxs);
    `}));
  }}],
});
const vues = await import('data:text/javascript;base64,'+Buffer.from(compilation.outputFiles[0].text).toString('base64'));
const admin = () => true;
const lecture = () => false;
const compteId = '00000000-0000-4000-8000-000000000001';
const utilisateur = {role:'admin',email:'admin@exemple.test'};
const appel = async () => { throw new Error('Lecture inattendue'); };
function rendre(nom, donnees, props={}, observer) {
  vues.reprendre(props.etats);
  vues.observer(observer);
  const html = renderToStaticMarkup(createElement(vues[nom],{
    etat:{donnees},peut:admin,appel,compteId,utilisateur,version:2,...props,
  })).replaceAll('&#x27;',"'");
  if (!props.texteEquipe) assert.doesNotMatch(html,/(?<!\p{L})(?:scores?|modèles?|auc|probabilités?|machine learning)(?!\p{L})|@|[a-z]_[a-z]/iu);
  return html;
}
const contenu = html => html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const compter = (html,chaine) => html.split(chaine).length-1;
for (const nom of noms) {
  await test(nom+' : chargement', () => assert.match(rendre('Ecran'+nom),/Chargement…/));
  await test(nom+' : script absent', () => assert.match(rendre(nom,{schema:false}),/Script SQL non joué : le CRM fonctionne comme avant\./));
  await test(nom+' : erreur', () => assert.match(rendre(nom,null,{etat:{erreur:'Lecture impossible.'}}),/Lecture impossible.*Réessayer/));
  await test(nom+' : vide', () => assert.match(rendre(nom,{}),/Le calcul n'a pas encore tourné\./));
}

const date = '2027-03-09';
const libelles = ["Chiffre d'affaires",'Pharmacies retenues','Premières commandes','Gain du développement','Perdues revenues',"Chiffre d'affaires préservé"];
const codes = ['ca_total','reconquete_retenues','lancement_premieres_commandes','developpement_gain','reconquete_retours','reconquete_ca_preserve'];
const lignes = codes.map((indicateur,i) => ({
  objectif:{id:String(i+1),version:1,indicateur,libelle:libelles[i],perimetre:i ? 'plan:'+indicateur.split('_')[0] : 'global',
    statut:'propose',proposition:20,unite:[0,3,5].includes(i) ? 'eur' : null},
  realise:i === 4 ? 25 : 12, attendu:7, projection:30,
}));
const phrase = 'Pour tenir la cible il faut 20 actions par semaine ; la répartition réglée en permet 15 pour tous les plans.';
const synthese = {periode:'2027-03',donnees_du:date,tete:lignes.slice(0,4),suivis:lignes.slice(4),
  jours_ouvres:{passes:7,total:23},mois:{realise:10,projection:30,cible:40,source_cible:'jalons'},
  moyens:[{plan:'reconquete',etat:'actif',phrase,file:8,capacite_jour:3,jours_pour_ecouler:3,actions:{faites:2,prevues:4}}],
  pourquoi:[{plan:'lancement',freins:{prix:2}}]};
const objectifs = (d={},props,observer) => rendre('Objectifs',{...synthese,...d},props,observer);
for (const [niveau,ton] of Object.entries({vert:'ok',orange:'attention',rouge:'danger',gris:'neutre'})) {
  await test('Trois feux '+niveau, () => {
    const feux = Object.fromEntries(['ca','plans','actions'].map(k => [k,{niveau,texte:'Repère'}]));
    assert.equal(compter(objectifs({feux}).split('À décider')[0],'crm-ton-'+ton),3);
  });
}
await test('Aucune décision', () => assert.match(objectifs(),/Rien à décider cette semaine/));
const decisions = Object.keys(LEXIQUE.a_decider);
assert.equal(decisions.length,13);
await test('Inscriptions pas encore commencées dans les moyens', () => {
  assert.match(contenu(objectifs()),/Pas encore commencées 8/);
  const hypotheses = {source:'mesure',file:3};
  assert.match(contenu(objectifs({tete:[{...lignes[1],hypotheses}]})),/Pas encore commencées 3/);
});
await test('Charge commune et aide à la replanification', () => {
  assert.deepEqual(LEXIQUE.a_decider.retards_a_replanifier,{libelle:'Actions en retard à replanifier',
    infobulle:'Replacez-les dans la capacité depuis la répartition.'});
  assert.match(objectifs(),/Capacité par jour, tous plans.*Jours nécessaires, toutes étapes et autres plans actifs compris/s);
});
for (const code of decisions) await test('Décision '+code, () => {
  const html = objectifs({a_decider:[{code}]});
  assert.ok(html.includes(libelle('a_decider',code)));
  assert.match(html,/>Voir<\/button>/);
});
await test('Ordre du serveur et trois boutons', () => {
  const html = objectifs({a_decider:[{code:'plan_pret',texte:'Premier choix'},{code:'sql',texte:'Deuxième choix'},{code:'objectifs',texte:'Dernier choix'}]});
  assert.match(html,/Premier choix.*Deuxième choix.*Dernier choix/);
  assert.equal(compter(html,'>Voir<'),3);
});
for (const valide of [false,true]) await test('Quatre cibles '+(valide?'validées':'proposées'), () => {
  const html = objectifs(valide ? {tete:synthese.tete.map(l => ({...l,objectif:{...l.objectif,statut:'valide',cible:22}}))} : {});
  const [haut,bas] = html.split('Indicateurs suivis');
  assert.equal(compter(haut,'<h4>'),4);
  assert.equal(compter(haut,valide ? '>Validé<' : '>Proposé<'),4);
  assert.equal(haut.includes('Valider les objectifs'),!valide);
  for (const nom of libelles.slice(0,4)) assert.ok(haut.includes('<h4>'+nom+'</h4>'));
  for (const nom of libelles.slice(4)) { assert.ok(bas.includes(nom)); assert.ok(!haut.includes(nom)); }
  assert.match(contenu(haut),/Pharmacies retenues .*Observé 12 Attendu sans action 7 Écart 5/);
  assert.match(contenu(bas),/Perdues revenues .*Observé 25 Attendu sans action 7 Écart 18/);
  assert.ok(html.includes(phrase));
  assert.match(html,/Sans correction de saison : pas encore deux années comparables\./);
  assert.match(html,/données du 09\/03.*Trajectoire.*Projection.*Cible.*Jalon.*Pourquoi.*Prix/);
  assert.doesNotMatch(html,/<h1/);
});
for (const source of ['hypothese_de_depart','mesure']) await test('Hypothèses '+source, () => {
  const html = objectifs({tete:[{...lignes[1],hypotheses:{source,n:38,taux:0.2,taux_naturel:0.075}}]});
  assert.match(contenu(html),/Réussite 20 % · Sans action 7,5 %/);
  assert.ok(html.includes(source === 'mesure' ? 'mesuré sur 38 inscriptions' : 'hypothèse de départ'));
  assert.ok(html.includes("Pas encore de proposition pour ce plan : le calcul n'a pas assez d'historique."));
});
await test('ECR-01 · attente du premier calcul pour les quatre cartes seulement ensemble', () => {
  const attente = "Pas encore de proposition : elle arrive au prochain calcul de la nuit, si l'historique suffit.";
  for (const [instant,periodes] of [
    ['2026-12-31T22:59:00Z',['2026-11','2026-12','2027-01','2027-02']],
    ['2026-12-31T23:00:00Z',['2026-12','2027-01','2027-02','2027-03']],
  ]) {
    for (const [i,periode] of periodes.entries()) {
      const html = objectifs({tete:[],periode},{maintenant:new Date(instant)});
      const propose = i === 1 || i === 2;
      assert.equal(compter(html,attente),propose ? 4 : 0,instant+' · '+periode);
      assert.equal(compter(html,'Aucune proposition pour ce mois.'),propose ? 0 : 4);
    }
  }
  const html = objectifs({tete:synthese.tete.slice(0,3)});
  assert.ok(!html.includes(attente));
  assert.match(html,/Gain du développement.*pas assez d'historique/);
});
await test('Durée inconnue en préparation', () => {
  assert.match(objectifs({moyens:[{plan:'reconquete',etat:'preparation',jours_pour_ecouler:null}]}),
    /Durée inconnue : choisissez un responsable et réglez la répartition ; le délai sera calculé cette nuit/);
});
await test('ECR-02 · capacité sans accès aux réglages', () => {
  const html = objectifs({tete:[],moyens:[{plan:'reconquete',capacite_jour:0}]},{peut:lecture});
  assert.ok(html.includes("Pas encore de proposition : la capacité de l'équipe n'est pas encore réglée par l'administrateur."));
  assert.doesNotMatch(html,/Réglages › Répartition/);
});
await test('Sans capacité réglée, la carte le dit au lieu d’invoquer l’historique', () => {
  const html = objectifs({tete:[],moyens:[{plan:'reconquete',capacite_jour:0},{plan:'lancement',capacite_jour:8},{plan:'developpement',capacite_jour:8}]});
  assert.equal(html.split("réglez d'abord la capacité de l'équipe").length - 1, 2);
  assert.equal(html.split("Pas encore de proposition pour ce plan : le calcul n'a pas assez d'historique.").length - 1, 2);
});
await test('Objectif libre et périmètre personnel', () => {
  const suivis = [{objectif:{id:'7',indicateur:'libre_1',perimetre:'personne:admin@exemple.test',libelle:'Visites',unite:'jours'}}];
  assert.match(objectifs({suivis}),/Visites.*Modifier cet objectif.*Ajouter un objectif libre/);
  assert.doesNotMatch(objectifs({suivis},{peut:lecture,utilisateur:{role:'lecture'}}),/Visites|objectif libre/);
});
const plans = [{code:'lancement',etat:'actif',nom:'Lancement'},{code:'reconquete',etat:'preparation',nom:'Plan en préparation'}];
const analyse = (score={},d={},props={},observer) => rendre('Analyse',{calcule:true,score:{date_calcul:date,...score},...d},{plans,...props},observer);
for (const risque_niveau of ['faible','moyen','fort']) await test('Risque '+risque_niveau, () => {
  const html = analyse({risque_niveau,risque:0.323,risque_frequence:0.2,risque_taux_de_base:0.05,etape_vie:'demarrage',anciennete:12,demarrage:null});
  assert.ok(html.includes(libelle('risque_niveau',risque_niveau)+' : environ 1 pharmacie sur 5 dans ce cas cesse de commander dans les 45 jours, contre 1 sur 20 en moyenne.'));
  assert.match(html,/Trop tôt pour conclure\./);
  assert.doesNotMatch(html,/\bfort\b|%|0.323/);
});
for (const n of [0,1,2]) await test(n+' écarts', () => {
  const ecart_detail = ['ensemble','fond'].slice(0,n).concat('glp').map(famille => ({famille,ecart:80,repere:150}));
  const html = analyse({ecart_detail});
  assert.equal(compter(html,'Piste de discussion, pas un montant à gagner.'),n);
  assert.equal(html.includes('Achats courants'),n>0);
  assert.equal(html.includes('Fond de rayon'),n===2);
  assert.doesNotMatch(html,/glp/i);
});
await test('Développement sans calcul et produits', () => {
  const html = analyse({plan_conseille:'developpement',croissance:null,raisons:['Achats espacés'],produits:[{id:1,nom:'Produit fictif'}]});
  assert.ok(html.includes("Classement par l'écart aux pharmacies semblables seulement : pas encore de calcul."));
  assert.match(html,/Achats espacés.*Produit fictif/);
  assert.doesNotMatch(analyse({plan_conseille:'developpement',croissance:0}),/Classement/);
});
const inscription = {id:'1',plan:'lancement',motif:'a_consolider',statut:'en_cours',entree:date,rang:0,sequence:[{titre:'Appel de courtoisie'}]};
await test('Suivi, historique et ouverture du panneau', () => {
  let ouvrir, id;
  const html = analyse({},{inscription,historique:[{...inscription,statut:'sorti',motif_sortie:'refus'}]},
    {activite:{id:'2',titre:'Appeler',echeance:date},ouvrirAction:v => { id = v; }},
    (type,p) => { if (type === 'button' && p.children[0] === 'Prochaine action · ') ouvrir = p.onClick; });
  assert.match(html,/Plan en cours.*Étape 1 sur 1.*Appel de courtoisie.*Prochaine action.*Retirée du plan.*Refus/);
  ouvrir(); assert.equal(id,'2');
});
await test('Témoin et blocage', () => {
  const html = analyse({},{inscription:{...inscription,temoin:true}},{reglage:{duree_max_jours:90}});
  assert.match(html,/Témoin jusqu'au 08\/05 : ne pas solliciter pour cette action\./);
  assert.doesNotMatch(html,/Prochaine action/);
  const blocage = analyse({exclusion:'bloquee'});
  assert.match(blocage,/Bloquée, hors plans/);
  assert.doesNotMatch(blocage,/Inscrire dans un plan/);
});
await test('Cinq derniers contacts', () => {
  const derniers_contacts = Array.from({length:6},(_,i) => ({le:date,canal:'telephone',titre:'Contact '+i,resultat_code:'non_joint',par:'a@banc.test'}));
  const html = analyse({},{derniers_contacts});
  assert.equal(compter(html,'Pas jointe'),5);
  assert.match(html,/Contact 0.*Contact 4/);
  assert.doesNotMatch(html,/Contact 5/);
});
await test('Doublon et inscription indépendante', () => {
  const html = analyse({},{doublon_possible:true});
  assert.match(html,/Doublon possible à trancher\..*href=.*rapprochements.*Inscrire dans un plan.*Lancement/);
  assert.doesNotMatch(html,/Plan en préparation/);
  assert.doesNotMatch(analyse({},{doublon_possible:false}),/Doublon possible|rapprochements/);
});
const essai = {periodes:4,positifs:32,reperes_modele:12,reperes_regle:7,taille_tete:50};
const debut = date+'T08:30:00Z';
const reprise = {terminee:false,fenetres_faites:7,total:13,derniere_avancee:debut};
const calcul = (d={},props,observer) => rendre('ReglagesCalcul',{schema:true,donnees_du:date,reprise,...d},props,observer);
for (const statut of ['termine','echec','abandonne']) await test('Passage '+statut, () => {
  const dernier = {mode:'nuit',statut,debut,signalements:['coupe_circuit'],erreur_code:statut === 'echec' ? 'odoo_indisponible' : null,
    etapes:[{etape:'modeles',statut:'ok',duree_ms:2100},{etape:'scores',statut:'saute',duree_ms:20}]};
  const html = calcul({dernier});
  assert.ok(html.includes(libelle('statut_passage',statut)));
  assert.match(html,/Données inhabituelles.*Calcul de la nuit.*Calculs.*Faite.*2,1 s.*Prévisions.*Sautée.*20 ms/);
  if (statut === 'echec') assert.ok(html.includes('Odoo ne répondait pas'));
});
await test('Historique, interruption, blocage et tailles', () => {
  const mois = Array.from({length:13},(_,i) => ({
    mois:new Date(Date.UTC(2026,2+i,1)).toISOString().slice(0,7),lignes:75,octets:951,maj:debut,
  }));
  const html = calcul({series:{mois},memoire_mo:120});
  assert.deepEqual([...html.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m => m[1]),
    ['mars 2027','février 2027','janvier 2027','décembre 2026','novembre 2026','octobre 2026','septembre 2026',
      'août 2026','juillet 2026','juin 2026','mai 2026','avril 2026','mars 2026']);
  assert.match(html,/Historique en cours de chargement : 7 fenêtres sur 13.*120 Mo.*mars 2027.*951 octets/);
  assert.match(calcul({alerte:{code:'reprise_interrompue'}}),/Relancer.*historique interrompu/);
  assert.match(calcul({reprise:{...reprise,bloquee:true}}),/historique bloqué/);
  assert.match(calcul({suspendu:true}),/Tout est suspendu.*Reprendre/);
});
await test('Essai en semaines et durée réelle', () => {
  const html = calcul({modeles:[{nom:'risque',fiable:true,essai},{nom:'baisse',fiable:false,essai:{...essai,reperes_modele:3}}]});
  assert.ok(html.includes("Sur les 4 derniers mois d'essai, 32 pharmacies ont été dans ce cas ; le calcul en avait signalé 12 à l'avance, une règle simple 7."));
  assert.match(html,/Ce que le calcul repère.*Calcul fiable.*tête de liste : oui.*Règle simple appliquée.*tête de liste : non/);
});
const conserve = {nom:'risque',fiable:true,conserve:true,entraine_le:date,essai,fige:false};
const premier = {nom:'demarrage',fiable:false,conserve:false,entraine_le:date,fige:false,
  essai:{...essai,positifs:4,reperes_modele:2,reperes_regle:1}};
await test('Essai, fiabilité et conservation', () => {
  const ancien = calcul({modeles:[conserve]});
  assert.match(ancien,/Calcul fiable.*Calcul du 09\/03 conservé\./);
  assert.doesNotMatch(ancien,/Mis à jour|Règle simple appliquée/);
  const nouveau = calcul({modeles:[premier]});
  assert.match(nouveau,/Calcul non fiable.*Règle simple appliquée.*Mis à jour le 09\/03/);
  assert.doesNotMatch(nouveau,/conservé/);
});
await test('Tableaux sans observation', () => {
  const html = calcul({modeles:['gestes','retours','activation','gains'].map(nom => ({nom,fiable:false,essai:null,conserve:false}))});
  assert.equal(compter(html,'crm-ton-neutre">Pas encore de données'),4);
  assert.doesNotMatch(html,/Calcul non fiable|Règle simple appliquée/);
});
await test('Suspension confirmée avec la version des réglages', async () => {
  let clic = false, confirmer, appel;
  const html = calcul({}, {ecriture:{enregistrer:(...args) => { appel = args; }}}, (type,p) => {
    if (type !== 'button' || p.children !== 'Tout suspendre') return;
    if (!clic) { clic = true; p.onClick(); }
    else confirmer = p.onClick;
  });
  assert.match(html,/<dialog.*notifications programmées.*Annuler/);
  assert.equal(appel,undefined);
  await confirmer();
  assert.deepEqual(appel,['intelligence.suspendre',undefined,{version:2}]);
});
await test('Tout refaire exige la saisie exacte et une confirmation', async () => {
  let saisi = false, clic = false, confirmer, appel;
  assert.match(calcul(),/Saisissez TOUT REFAIRE.*disabled="">Tout refaire/);
  const html = calcul({}, {ecriture:{enregistrer:(...args) => { appel = args; }}}, (type,p) => {
    if (p.label === 'Saisissez TOUT REFAIRE' && !saisi) { saisi = true; p.onChange({target:{value:'TOUT REFAIRE'}}); }
    if (type !== 'button' || p.children !== 'Tout refaire' || p.disabled) return;
    if (!clic) { clic = true; p.onClick(); }
    else confirmer = p.onClick;
  });
  assert.match(html,/<dialog.*progression actuelle/);
  await confirmer();
  assert.deepEqual(appel.slice(0,2),['intelligence.reprise',{tout_refaire:true,confirmation:'TOUT REFAIRE'}]);
});
for (const [bouton,action] of [['Recalculer','lancer'],["Reprise de l'historique",'reprise']]) await test('Refus pendant un passage · '+bouton, async () => {
  const d = {en_cours:{mode:'nuit',debut}};
  let cliquer;
  const refus = 'Un calcul tourne depuis 09:30.';
  const appel = async (nom,{donnees}) => {
    assert.equal(nom,'intelligence.'+action); assert.deepEqual(donnees,{});
    throw Object.assign(new Error(refus),{status:409});
  };
  const ecriture = {async enregistrer(nom,donnees) {
    try { await appel(nom,{donnees}); } catch (e) { assert.equal(e.status,409); this.message = e.message; }
  }};
  ecriture.enregistrer = ecriture.enregistrer.bind(ecriture);
  calcul(d,{ecriture},(type,p) => { if (type === 'button' && p.children === bouton && !p.disabled) cliquer = p.onClick; });
  await cliquer();
  assert.ok(calcul(d,{ecriture}).includes(refus));
});
await test('Validation groupée des quatre versions après confirmation', () => {
  let soumis = false, confirmer, enregistrement;
  const Formulaire = globalThis.FormData;
  try {
    globalThis.FormData = class { get(id) { return String(20+Number(id)); } };
    const html = objectifs({},{ecriture:{enregistrer:(...args) => { enregistrement = args; }}},(type,p) => {
      if (type === 'form' && !soumis) { soumis = true; p.onSubmit({preventDefault() {}}); }
      if (type === 'button' && p.children === 'Valider') confirmer = p.onClick;
    });
    assert.match(html,/<dialog.*Pharmacies retenues : 22.*Gain du développement : 24/);
    assert.equal(enregistrement,undefined);
    confirmer();
    assert.deepEqual(enregistrement,['objectifs.valider',{objectifs:synthese.tete.map(({objectif:o},i) =>
      ({id:o.id,version:1,cible:21+i}))}]);
  } finally { globalThis.FormData = Formulaire; }
});
await test('Inscription dans un plan actif malgré le doublon', async () => {
  let clic = false, confirmer, enregistrement;
  const html = analyse({},{doublon_possible:true},{ecriture:{enregistrer:(...args) => { enregistrement = args; }}},(type,p) => {
    if (type !== 'button') return;
    if (p.children === 'Lancement' && !clic) { clic = true; p.onClick(); }
    if (p.children === 'Inscrire') confirmer = p.onClick;
  });
  assert.match(html,/<dialog.*Plan choisi : Lancement/);
  assert.equal(enregistrement,undefined);
  await confirmer();
  assert.deepEqual(enregistrement,['plans.inscrire',{code:'lancement',comptes:[compteId]}]);
});
await test('Lectures des écrans montés et absence de seconde synthèse du tableau', () => {
  const reponses = {'intelligence.etat':{schema:true,donnees_du:date},'reglages.lire':{version:2},
    'objectifs.synthese':synthese,'plans.synthese':{plans},'comptes.lire':{id:compteId,version:1},
    'intelligence.compte':{calcule:true,score:{etape_vie:'reguliere',date_calcul:date}}};
  const lectures = [];
  const fauxAppel = async action => ({donnees:reponses[action]});
  fauxAppel.memoire = {lire(action) {
    lectures.push(action);
    return {valeur:{donnees:reponses[action]},date:1};
  }};
  const props = {appel:fauxAppel};
  assert.match(rendre('EcranObjectifs',null,props),/Les quatre objectifs/);
  assert.match(rendre('EcranAnalyse',null,props),/Régulière/);
  assert.match(rendre('EcranReglagesCalcul',null,props),/État du calcul/);
  assert.ok(!lectures.includes('tableau.synthese'));
  reponses['intelligence.etat'] = {schema:false};
  reponses['objectifs.synthese'] = {schema:false};
  lectures.length = 0;
  for (const nom of noms) assert.match(rendre('Ecran'+nom,null,props),/Script SQL non joué/);
  assert.deepEqual(lectures,['objectifs.synthese','intelligence.etat','intelligence.etat']);
});
await test('Raisons du serveur et erreurs sans jargon ni adresse', () => {
  const html = analyse({raisons:['Probabilité, score, modèle, AUC, machine learning et a@exemple.test']});
  assert.match(html,/Membre de l’équipe/);
  calcul({},{ecriture:{message:'Refus pour a@exemple.test'}});
});
await test('Droits hors administration', () => {
  for (const peut of [lecture,(r,a) => r === 'plans' && a === 'inscrire']) {
    const html = objectifs({},{peut}) + analyse({},{},{peut}) + calcul({alerte:{code:'reprise_interrompue'}},{peut});
    assert.doesNotMatch(html,/Valider|Fusion|Défusion|Recalculer|Tout suspendre|Tout refaire|Relancer|Reprise de l'historique/);
  }
});
function parcours(nom, donnees, props={}) {
  const etats = new Map(), elements = [], appels = [];
  const ecriture = {recharger() {},enregistrer:(...args) => { appels.push(args); }};
  function afficher() {
    elements.length = 0;
    return rendre(nom,donnees,{etats,ecriture,...props},(type,p) => elements.push({type,p}));
  }
  function trouver(predicat) {
    const element = elements.find(({type,p}) => predicat(type,p));
    assert.ok(element,'Élément absent : '+predicat);
    return element.p;
  }
  function clic(nom) {
    const p = trouver((t,p) => t === 'button' && p.children === nom && !p.disabled);
    return p.onClick();
  }
  async function soumettre(valeurs, classe) {
    const form = trouver((t,p) => t === 'form' && (p.className || p.id) === classe);
    const original = globalThis.FormData;
    try {
      globalThis.FormData = class { get(nom) { return valeurs[nom]; } };
      await form.onSubmit({preventDefault() {},currentTarget:{reset() {}}});
    } finally { globalThis.FormData = original; }
  }
  async function charger() {
    etats.effets = [];
    const html = afficher();
    for (const effet of etats.effets) effet();
    delete etats.effets;
    await new Promise(resolve => setImmediate(resolve));
    return html;
  }
  return {afficher,trouver,clic,soumettre,appels,charger};
}
function enMemoire(reponses, lectures=[]) {
  const appel = async action => ({donnees:reponses[action]});
  appel.memoire = {lire(action,params) {
    lectures.push([action,params]);
    if (action in reponses) return {valeur:{donnees:reponses[action]},date:1};
  },vider() {}};
  return appel;
}
await test('Noms des plans renommés dans les trois emplacements', () => {
  const nom = 'Reconquête de printemps';
  const html = objectifs({moyens:[{...synthese.moyens[0],nom}],pourquoi:[{plan:'reconquete',nom,freins:{prix:2}}]});
  assert.equal(compter(html,nom),3);
  assert.match(objectifs(),/Reconquête · Démarré/);
});
await test('Effectifs sans projection même avec un ancien serveur', () => {
  const suivis = ['pharmacies_actives','whatsapp_joignables','joignables_whatsapp'].map((indicateur,i) =>
    ({objectif:{indicateur,id:String(i),libelle:'Effectif',perimetre:'global'},realise:1,projection:3.14}));
  const html = objectifs({suivis}).split('Indicateurs suivis')[1];
  assert.equal(compter(html,'<dt>Réalisé'),3);
  assert.doesNotMatch(html,/Projection|3,14|Modifier cet objectif/);
});
for (const [choix,perimetre] of [['global','global'],['personne','personne:'+utilisateur.email],['0','plan:reconquete']]) {
  await test('Création libre · '+choix, async () => {
    const p = parcours('Objectifs',synthese);
    p.afficher();
    p.trouver(t => t === 'select').onChange({target:{value:choix}});
    p.afficher();
    if (choix === 'personne') {
      p.trouver(t => t.name === 'ChoixPersonne').onChange(utilisateur.email);
      p.afficher();
    }
    await p.soumettre({nom:'Visites',unite:'€',cible:'12',realise:'4'},'crm-grille');
    const indicateur = p.appels[0][1].indicateur;
    assert.match(indicateur,/^libre_[a-f0-9]{20}$/);
    assert.deepEqual(p.appels,[['objectifs.enregistrer',{periode:synthese.periode,perimetre,indicateur,
      libelle:'Visites',unite:'eur',cible:12,realise_saisi:4},undefined]]);
  });
}
const libre = {id:compteId,version:3,libelle:'Nouveau modèle de vitrine',unite:'modèles',realise_saisi:4,
  cible:12,indicateur:'libre_1',perimetre:'global'};
for (const vider of [true,false]) await test(vider ? 'Effacer unité et réalisé' : 'Libellé et unité intacts à la modification', async () => {
  const objectif = vider ? {...libre,libelle:'Visites',unite:'jours'} : libre;
  const p = parcours('Objectifs',{...synthese,suivis:[{objectif,realise:4}]},{texteEquipe:!vider});
  const html = p.afficher();
  assert.ok(html.includes('<h4>'+objectif.libelle+'</h4>'));
  const valeur = nom => p.trouver((t,p) => t === 'input' && p.name === nom).defaultValue;
  assert.equal(valeur('nom'),objectif.libelle);
  assert.equal(valeur('unite'),objectif.unite);
  await p.soumettre({nom:valeur('nom'),unite:vider ? '' : valeur('unite'),realise:vider ? '' : '4',cible:'15'},'crm-grille');
  assert.deepEqual(p.appels,[['objectifs.enregistrer',{periode:synthese.periode,indicateur:'libre_1',perimetre:'global',
    libelle:objectif.libelle,unite:vider ? null : objectif.unite,realise_saisi:vider ? null : 4,cible:15},objectif]]);
});
await test('Titres, produit et plan saisis par l’équipe', () => {
  const titre = 'Envoyer le modèle de contrat et le score de la quinzaine';
  const html = analyse({produits:[{id:1,nom:'Modèle fictif'}]},{inscription},{texteEquipe:true,
    plans:[{code:'lancement',nom:'Nouveau modèle'}],activite:{titre,id:'2',echeance:date}});
  assert.ok(html.includes(titre));
  assert.match(html,/Modèle fictif.*Nouveau modèle/);
});
const valide = {...lignes[0],objectif:{...lignes[0].objectif,statut:'valide',cible:120}};
await test('Correction isolée d’une cible validée après confirmation', async () => {
  const d = {...synthese,tete:[valide,...synthese.tete.slice(1)]};
  assert.doesNotMatch(objectifs(d,{peut:lecture}),/Corriger la cible/);
  const p = parcours('Objectifs',d);
  p.afficher(); p.clic('Corriger la cible');
  const html = p.afficher();
  assert.doesNotMatch(html,/<form[^>]*>(?:(?!<\/form>)[\s\S])*<form/);
  assert.equal(p.trouver((t,p) => t === 'input' && p.name === 'cible').defaultValue,120);
  await p.soumettre({cible:'150'});
  assert.match(contenu(p.afficher()),/Ancienne cible 120 € · nouvelle cible 150 €/);
  assert.equal(p.appels.length,0);
  p.clic('Corriger');
  assert.deepEqual(p.appels,[['objectifs.valider',{objectifs:[{id:'1',version:1,cible:150}]}]]);
});
await test('Mois partiel, mois valide et proposition à la bonne période', async () => {
  const lectures = [], periode = '2027-04', reponses = {'objectifs.synthese':{...synthese,periode}};
  const memoire = enMemoire(reponses,lectures);
  const ecritures = [];
  const appel = Object.assign(async (...args) => { ecritures.push(args); return {donnees:{ecrits:1}}; },{memoire:memoire.memoire});
  const p = parcours('EcranObjectifs',null,{appel});
  const saisir = value => p.trouver((t,p) => t === 'input' && p.type === 'month').onChange({target:{value}});
  assert.match(p.afficher(),/type="month"/);
  saisir('0002-03');
  assert.match(p.afficher(),/value="0002-03"/);
  assert.ok(lectures.every(([,params]) => !params.filtres.periode));
  saisir(periode); p.afficher();
  assert.deepEqual(lectures.at(-1),['objectifs.synthese',{filtres:{periode}}]);
  await p.clic('Recalculer les propositions');
  assert.deepEqual(ecritures,[['objectifs.proposer',{donnees:{periode}}]]);
});
await test('Champ du mois présent au chargement et après erreur', async () => {
  const p = parcours('EcranObjectifs',null,{appel:async () => { throw new Error('Période refusée.'); }});
  assert.match(await p.charger(),/type="month".*Chargement…/);
  assert.match(p.afficher(),/type="month".*Période refusée.*Réessayer/);
});
await test('Conflit de validation visible après enregistrement', async () => {
  const appel = Object.assign(async () => ({donnees:{valides:[],conflits:['1']}}),enMemoire({'objectifs.synthese':synthese}));
  const p = parcours('EcranObjectifs',null,{appel});
  p.afficher();
  await p.soumettre({1:'10',2:'12',3:'13',4:'15'},'crm-validation');
  p.afficher(); p.clic('Valider');
  await new Promise(resolve => setImmediate(resolve));
  assert.match(p.afficher(),/Certains objectifs ont été modifiés entre-temps. Vérifiez les cibles restantes/);
});
await test('Décisions réservées ou accessibles en lecture', () => {
  const a_decider = [{code:'objectifs'},{code:'reprise_bloquee',rubrique:'Réglages'},
    {code:'message_a_valider',reserve:'admin',rubrique:'Communication',sous_vue:'planning'}];
  assert.doesNotMatch(objectifs({a_decider},{peut:lecture}),/À décider|>Voir</);
  const publique = {code:'blocages_lancement',rubrique:"Plans d'action",sous_vue:null};
  assert.match(objectifs({a_decider:[publique]},{peut:lecture}),/À décider.*>Voir</);
});
await test('Décision sur un autre mois et sous-vue de communication', () => {
  const appels = [];
  for (const decision of [{code:'objectifs'},{code:'objectifs',periode:'2027-05'},
    {code:'message_a_valider',rubrique:'Communication',sous_vue:'planning'}]) {
    const p = parcours('Objectifs',{...synthese,a_decider:[decision]},{periodeChoisie:synthese.periode,
      changer:v => appels.push(v),naviguer:(...args) => appels.push(args)});
    p.afficher(); p.clic('Voir');
  }
  assert.deepEqual(appels,['','2027-05',['Communication',null,'planning']]);
});
await test('Risque élevé et moyenne absente', () => {
  const risque = {risque_niveau:'fort',risque_frequence:0.9};
  assert.match(analyse({...risque,risque_taux_de_base:0.05}),/environ 9 pharmacies sur 10 dans ce cas cessent de commander dans les 45 jours, contre 1 sur 20 en moyenne\./);
  assert.match(analyse({...risque,risque_frequence:0.25}),/1 pharmacie sur 4 dans ce cas cesse de commander dans les 45 jours\./);
});
await test('Témoin risque à 45 jours', () => {
  assert.match(analyse({},{inscription:{...inscription,plan:'reconquete',motif:'risque',temoin:true}},
    {reglage:{duree_max_jours:90}}),/Témoin jusqu'au 23\/04/);
});
const compte = {id:compteId,version:2,odoo_id:1,nom:'Pharmacie fictive 01',statut:'client'};
await test('Sans calcul, sans historique, en attente ou rattachée', () => {
  function fiche(donnees_du,c,vers=null) {
    return rendre('EcranAnalyse',null,{appel:enMemoire({'intelligence.etat':{schema:true,donnees_du},
      'intelligence.compte':{calcule:false,score:null,fusion:{vers,depuis:[]}},'comptes.lire':c,'plans.synthese':{plans}})});
  }
  assert.match(fiche(null,compte),/Le calcul n'a pas encore tourné.*Actualiser/);
  for (const c of [{...compte,odoo_id:null},{...compte,statut:'prospect'}]) {
    const html = fiche(date,c);
    assert.match(html,/Pas d'historique d'achats : aucune analyse possible pour cette fiche\./);
    assert.doesNotMatch(html,/Actualiser/);
  }
  assert.match(fiche(date,compte),/Pas encore de prévision pour cette pharmacie\./);
  assert.doesNotMatch(fiche(date,compte)+fiche(null,compte,'2'),/Actualiser/);
});
await test('Recherche de la fiche principale, fusion et défusion', () => {
  const principale = {...compte,id:'00000000-0000-4000-8000-000000000002',nom:'Pharmacie fictive 02',odoo_id:2};
  const prospect = {...compte,id:'3',nom:'Pharmacie fictive 03',odoo_id:null};
  const sansOdoo = analyse({},{},{compte:prospect});
  assert.match(sansOdoo,/utilisez les rapprochements de l'annuaire/);
  assert.doesNotMatch(sansOdoo,/Rechercher/);
  const appel = enMemoire({'comptes.lister':{lignes:[compte,prospect,principale]}});
  const p = parcours('Analyse',{calcule:false},{appel,compte});
  p.afficher();
  p.trouver(t => t === 'form').onSubmit({preventDefault() {},currentTarget:{elements:{nom:{value:'Pharmacie'}}}});
  const html = p.afficher();
  assert.doesNotMatch(html,/Pharmacie fictive 0[13]/);
  p.trouver((t,p) => t === 'button' && p.children[0] === principale.nom).onClick();
  assert.match(p.afficher(),/Rattacher Pharmacie fictive 01 à Pharmacie fictive 02/);
  p.clic('Fusionner');
  assert.deepEqual(p.appels,[['comptes.fusionner',{vers:principale.id},compte]]);
  const q = parcours('Analyse',{fusion:{vers:principale.id,depuis:[]}},{compte});
  q.afficher(); q.clic('Défusionner');
  assert.match(q.afficher(),/Détacher cette fiche/);
  q.trouver((t,p) => t === 'button' && p.children === 'Défusionner' && p.type === 'button').onClick();
  assert.deepEqual(q.appels,[['comptes.defusionner',undefined,compte]]);
});
await test('Motif de refus d’inscription', async () => {
  const p = parcours('Analyse',{calcule:true,score:{}},{plans,ecriture:{
    enregistrer:async () => ({ignorees:[{compte_id:compteId,raison:'deja_inscrite'}]})}});
  p.afficher(); p.clic('Lancement'); p.afficher(); await p.clic('Inscrire');
  assert.match(p.afficher(),/Déjà suivie par un plan/);
});
await test('Liens facultatifs de la fiche', () => {
  const d = {inscription,derniers_contacts:[{origine:'promotion',canal:'email',le:date,titre:'Offre fictive'}]};
  assert.doesNotMatch(analyse({},d),/Voir les plans|Voir les activités|Voir les promotions/);
  const appels = [];
  const p = parcours('EcranAnalyse',null,{naviguer:(...args) => appels.push(args),appel:enMemoire({
    'intelligence.etat':{schema:true,donnees_du:date},'intelligence.compte':{...d,activite:null},
    'comptes.lire':compte,'plans.synthese':{plans}})});
  p.afficher();
  for (const b of ['Voir les plans','Voir les activités','Voir les promotions']) p.clic(b);
  assert.deepEqual(appels,[["Plans d'action"],['Activités'],['Communication',null,'promotions']]);
});
await test('Sans activité incluse, recherche par inscription parmi deux actions ouvertes', async () => {
  const lignes = ['autre',inscription.id].map((inscription_id,i) => ({
    id:String(i+1),inscription_id,titre:'Appel fictif '+i,echeance:date,statut:'a_faire',
  }));
  const appel = enMemoire({'intelligence.etat':{schema:true,donnees_du:date},'comptes.lire':compte,
    'plans.synthese':{plans},'intelligence.compte':{inscription,calcule:true,score:{}},
    'activites.lister':{lignes,total:2,limite:100}});
  let ouvert;
  const p = parcours('EcranAnalyse',null,{appel,ouvrirAction:id => { ouvert = id; }});
  await p.charger();
  assert.match(p.afficher(),/Prochaine action · Appel fictif 1/);
  p.trouver((t,p) => t === 'button' && p.children[0] === 'Prochaine action · ').onClick();
  assert.equal(ouvert,'2');
});
await test('Reprendre après confirmation', async () => {
  const p = parcours('ReglagesCalcul',{suspendu:true});
  p.afficher(); p.clic('Reprendre'); p.afficher();
  await p.trouver((t,p) => t === 'button' && p.children === 'Reprendre' && p.type === 'button').onClick();
  assert.deepEqual(p.appels,[['intelligence.reprendre',undefined,{version:2}]]);
});

const banc = await creerBancCrm({date:'2027-03-10T12:00:00Z'});
async function lire(action,params={},repondre=banc.repondre) {
  const r = await repondre({fn:'crm',corps:{action,...params},entetes:{authorization:'Bearer crm-banc-admin'}});
  assert.equal(r.statut,200,r.texte.slice(0,200));
  return JSON.parse(r.texte).donnees;
}
await test('Banc · Objectifs avec objectif libre enregistré', async () => {
  const periode = '2027-03';
  const donnees = {periode,indicateur:'libre_1',perimetre:'global',libelle:'Visites fictives',cible:12,unite:'eur',realise_saisi:4};
  await lire('objectifs.enregistrer',{donnees});
  const d = await lire('objectifs.synthese',{filtres:{periode}});
  assert.match(rendre('EcranObjectifs',null,{appel:enMemoire({'objectifs.synthese':d})}),/Visites fictives.*Modifier cet objectif/);
});
await test('Banc · calcul conservé et premier essai non mesurable', async () => {
  for (const {essai,conserve:maintenu,...modele} of [conserve,premier]) {
    banc.tables.crm_modeles.push({...modele,actif:true,mesures:{essai,conserve:maintenu,taux_de_base:0.05}});
  }
  const d = await lire('intelligence.etat');
  const html = rendre('EcranReglagesCalcul',null,{appel:enMemoire({'intelligence.etat':d,'reglages.lire':await lire('reglages.lire')})});
  assert.match(html,/Calcul du 09\/03 conservé/);
  assert.match(html,/Règle simple appliquée/);
});
await test('Banc · risque et ouverture de la bonne action parmi deux', async () => {
  const id = compteId, autre = '00000000-0000-4000-8000-000000000011';
  const i = {...inscription,id:'00000000-0000-4000-8000-000000000012',compte_id:id,sortie:null};
  banc.tables.crm_scores.push({compte_id:id,date_calcul:date,risque_niveau:'fort',risque_frequence:0.2});
  banc.tables.crm_plan_inscriptions.push(i);
  const actions = [autre,i.id].map((inscription_id,n) => ({
    id:'00000000-0000-4000-8000-00000000002'+n,inscription_id,compte_id:id,origine:'plan',statut:'a_faire',
    titre:'Appel fictif '+n,echeance:date,
  }));
  banc.tables.crm_activites.push(...actions);
  const reponses = {};
  for (const action of ['intelligence.etat','intelligence.compte','comptes.lire','plans.synthese'])
    reponses[action] = await lire(action,['intelligence.compte','comptes.lire'].includes(action) ? {id} : {});
  let ouvert;
  const p = parcours('EcranAnalyse',null,{appel:enMemoire(reponses),ouvrirAction:v => { ouvert = v; }});
  assert.match(p.afficher(),/contre 1 sur 20 en moyenne.*Prochaine action · Appel fictif 1/);
  p.trouver((t,p) => t === 'button' && p.children[0] === 'Prochaine action · ').onClick();
  assert.equal(ouvert,actions[1].id);
});
await test('Banc partagé · historique de ventes', async () => {
  const d = await lire('intelligence.etat',{},repondreCrm);
  assert.ok(Array.isArray(d.series.mois));
  assert.match(rendre('ReglagesCalcul',d),/Historique des ventes/);
});
console.log('Écrans objectifs, analyse et calcul · '+ok+' ok, '+ko+' ko');
process.exit(ko ? 1 : 0);
