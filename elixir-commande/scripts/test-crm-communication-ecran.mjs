import { traiter as promotions } from '../netlify/functions/_crm-promotions.js';
import { PIED_EMAIL } from '../netlify/functions/_crm-contenus.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { peutAfficher } from '../src/crm/client.js';
import { droits, peut as droit } from '../netlify/functions/_crm-regles.js';
import { ajouterJoursOuvres } from '../netlify/functions/_crm-calendrier.js';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { libelle } from '../src/crm/lexique.js';

globalThis.fetch = () => { throw new Error('Réseau interdit'); };
const require = createRequire(import.meta.url);
// Conserver les saisies entre deux rendus et retrouver les gestionnaires des éléments JSX.
const elements = [], cases = new Map(), rangs = new Map(), effets = [];
let composant, position;
function etatSimule(initial) {
  const cle = composant+':'+position++;
  if (!cases.has(cle)) cases.set(cle,typeof initial === 'function' ? initial() : initial);
  return [cases.get(cle),v => cases.set(cle,typeof v === 'function' ? v(cases.get(cle)) : v)];
}
function element(type,props,...enfants) {
  const nom = typeof type === 'function' ? type.name : type;
  elements.push({nom,props:props || {},enfants});
  if (typeof type !== 'function') return createElement(type,props,...enfants);
  return createElement(parametres => {
    const id = nom+':'+(props?.key ?? '');
    const rang = rangs.get(id) || 0;
    rangs.set(id,rang+1);
    composant = id+':'+rang;
    position = 0;
    return type(parametres);
  },props,...enfants);
}
globalThis.essaiCommunication = {element,Fragment,etatSimule,effets};
const compilation = await build({
  stdin:{contents:`export * from './Communication.jsx';
    export {default as Fiche} from './FicheCompte.jsx';
    export {default as Communication} from './Communication.jsx';
    export {Vue as Canaux, default as Reglages} from './ReglagesCommunication.jsx';`,resolveDir:process.cwd()+'/src/crm'},
  bundle:true, write:false, format:'esm', platform:'node', jsxFactory:'element', jsxFragment:'Fragment',
  banner:{js:`const {element,Fragment} = globalThis.essaiCommunication;
    class FormData extends Map {
      constructor(champs) { super(Object.entries(champs)); }
      getAll(cle) { return [].concat(this.get(cle) ?? []); }
    }`}, loader:{'.css':'empty'},
  plugins:[{name:'doublures',setup(b) {
    b.onResolve({filter:/^react$/}, () => ({path:'react',namespace:'essais'}));
    b.onResolve({filter:/^file:/}, a => ({path:a.path,external:true}));
    b.onLoad({filter:/.*/,namespace:'essais'}, () => ({contents:`
      export {createContext,useContext,useId,useCallback,useRef,useMemo} from '${pathToFileURL(require.resolve('react')).href}';
      const {etatSimule,effets} = globalThis.essaiCommunication;
      export const useState = etatSimule;
      export function useEffect(f,deps) { if (deps?.length) effets.push(Object.assign(f,{deps})); }`}));
  }}],
});
const vues = await import('data:text/javascript;base64,'+Buffer.from(compilation.outputFiles[0].text).toString('base64'));
delete globalThis.essaiCommunication;
let ok=0, ko=0;
function test(nom,fn) {
  try { fn(); ok++; }
  catch(e) { ko++; console.error('✗',nom,e.message.slice(0,600)); }
}
const admin = () => true, lecture = () => false;
function rendre(nom,props,suite=false) {
  if (!suite) cases.clear();
  rangs.clear();
  composant = nom;
  position = elements.length = effets.length = 0;
  const html = renderToStaticMarkup(createElement(vues[nom],{peut:admin,...props})).replaceAll('&#x27;',"'");
  assert.doesNotMatch(html,/[\w.+-]+@[\w.-]+\.[a-z]+|machine learning|\bAUC\b|\bscore(?:s)?\b|modèles?|probabilité|undefined/i);
  assert.doesNotMatch(html.replace(/<[^>]+>/g,''),/[a-z]+_[a-z]+/i);
  return html;
}
function contient(html,...textes) {
  for (const texte of textes) assert.ok(html.includes(texte),'Absent : '+texte);
}
const jour='2026-03-04';
const raisons = {site:['inactif'],whatsapp_groupe:['inactif'],push:['notifications_fermees','notifications_incompletes','aucun_abonne'],
  email:['verrou_ferme'],whatsapp:['numero_absent','politique_non_publiee'],telephone:['capacite_absente'],visite:['capacite_absente'],colis:['inactif']};
const canaux = Object.keys(raisons).map(code => ({code,libelle:libelle('canal',code),pret:true,portee:47,actif:true,raisons:[],
  mode:['colis','whatsapp_groupe'].includes(code) ? 'manuel':['whatsapp','telephone','visite'].includes(code) ? 'assiste':'automatique'}));
const conditions = ['information','variable','reglage','secrets','pied'].map((code,i) => ({code,ok:false,qui:['direction','developpeur','admin','developpeur','admin'][i]}));
const reglages = {risque:{fort:0.25,moyen:0.04,max_semaine:17},objectifs:{part_ecart:0.47,taux_depart:{reconquete:0.12,lancement:0.13,developpement:0.14}},
  whatsapp:{numero_emetteur:'+33600000001'},email:{expediteur:'admin@exemple.test',sources:['crm'],ouvert_par:'admin@banc.test'},
  planning:{modeles:[]},textes:{},pression:{semaine_max:3},conservation:{},information:{}};
const etatCanaux = {canaux,email:{conditions,ouvert:false},opposition:{secret:true,ancien:false,essai:true,par_lien_30j:2},reglages,version:4};
const statuts = ['brouillon','valide','programme','en_cours','envoye','annule','echec'];
const alertes = ['menu_hors_ligne','canal_ferme','date_passee'];
const lignes = statuts.map((statut,i) => ({id:String(i),statut,canal:canaux[i].code,date_prevue:jour,heure_prevue:'09:00',alerte:alertes[i],titre:'Texte fictif '+i}));
const produit = {id:1,cip:'2990001',nom:'Produit fictif',classe:'medicament'};
const promotion = {id:'1',version:2,nom:'Offre fictive',type:'offre_prix',debut:jour,fin:'2026-03-25',produits:[produit],
  classe_contenu:'medicament',canaux:['whatsapp'],statut:'brouillon',responsable_email:'admin@exemple.test'};
const audience = {classement:'panier',total:80,ciblees:50,temoins:0,deja_visees_30j:7,ecartees:{pression:6,plan_perdue:4,acheteuse:20},
  joignables:{whatsapp:45,email:23,push:30,telephone:28},apercu:[{rang:1,compte_id:'1',nom:'Pharmacie fictive 01',score:0.123}]};
const fiche = {promotion,audience,messages:[],menu:{nom:'Menu fictif',etat:'en_ligne',produits:[{...produit,prix:12.34}]}};
const message = {id:'1',version:1,canal:'whatsapp',statut:'brouillon',date_prevue:jour,titre:'Titre',corps:'Bonjour',audience:'cibles'};
const donnees = {message,promotion,controles:[{code:'texte_fictif',ok:true,texte:'Contenu vérifié'}],portee:{visees:50,joignables:45}};
const afficher = (m={},props={}) => rendre('VueMessage',{etatCanaux,etat:{...donnees,message:{...message,...m}},...props});
function fauxAppel(reponses) {
  const appel = async action => ({donnees:reponses[action]});
  appel.memoire = {lire:action => reponses[action] && {valeur:{donnees:reponses[action]},date:1}};
  return appel;
}
for (const nom of ['Communication','Reglages']) {
  test(nom+' en chargement',() => contient(rendre(nom,{appel:fauxAppel({})}),'Chargement'));
  test(nom+' sans schéma',() => contient(rendre(nom,{appel:fauxAppel({'canaux.etat':{schema:false},'intelligence.etat':{schema:false}})}),'Script SQL non joué : le CRM fonctionne comme avant.'));
  test(nom+' avec les données en mémoire',() => contient(rendre(nom,{appel:fauxAppel({'canaux.etat':etatCanaux,'intelligence.etat':{schema:true},'messages.lister':{lignes:[]}})}),nom === 'Reglages' ? 'Seuils du calcul':'Aucun message prévu'));
}
for (const nom of ['Vue','Canaux','VuePromotions','VuePlanning']) {
  test(nom+' erreur et reprise',() => contient(rendre(nom,{jour,etat:{erreur:'Lecture impossible.'},recharger:()=>{}}),'Lecture impossible.','Réessayer'));
  test(nom+' vide',() => contient(rendre(nom,{jour,etat:{donnees:{lignes:[]}},recharger:()=>{}}),'Aucun'));
}
test('promotions avant calcul',() => contient(rendre('VuePromotions',{etat:{lignes:[]}}),"Le calcul n'a pas encore tourné."));
test('candidats datés',() => contient(rendre('VuePromotions',{etat:{calcule_le:jour,candidats:[{produit,penetration:0.12,acheteuses:6,cibles_potentielles:20}]}}),
  'données du 04/03','Produit fictif','Créer les promotions suggérées'));
for (const mode of ['mois','semaine','liste']) test('planning '+mode,() => {
  const html = rendre('Vue',{etat:{donnees:{lignes}},mode,jour,canaux});
  contient(html,'Planning','Promotions','Mois','Semaine','Liste',...statuts.map(k => libelle('statut_message',k)),...alertes.map(k => libelle('alerte_message',k)));
  if (mode === 'liste') contient(html,'Exporter en CSV','Imprimer');
  else assert.equal(html.match(/<article/g).length,mode === 'mois' ? 31:5);
});
test('trimestre et semaine à cheval sur deux années',() => {
  assert.deepEqual(vues.periode('2026-12-31','liste'),{du:'2026-10-01',au:'2026-12-31',precedent:'2026-07-01',suivant:'2027-01-01'});
  assert.equal(vues.periode('2027-01-02','semaine').du,'2026-12-28');
});
test('CSV',() => {
  for (const s of ['=1','+1','-1','@test']) assert.equal(vues.celluleCsv(s),'"\''+s+'"');
  assert.equal(vues.celluleCsv('a";b'),'"a"";b"');
});
test('planning enregistré en jours ouvrés, sans recopier les textes',() => {
  const messages = ['2026-04-02','2026-04-03','2026-04-07'].map(date_prevue => ({...message,date_prevue,heure_prevue:'09:45'}));
  const resultat = vues.planningSauve({debut:'2026-04-03'},messages,'Essai',1);
  assert.deepEqual(resultat.lignes,[-1,0,1].map(decalage => ({canal:'whatsapp',audience:'cibles',taille:null,heure:'09:45',decalage})));
});
test('responsable proposé par son nom dans le formulaire et sur la fiche',() => {
  const appel = fauxAppel({
    'equipe.noms':{membres:[{email:promotion.responsable_email,nom_affiche:'Responsable fictif',actif:true}]},
    'promotions.menus':{menus:[]},'promotions.lire':fiche,'promotions.audience':audience,
    'promotions.mesure':{etat:'en_cours',mesure:null,phrases:[]}
  });
  for (const selection of [{},promotion]) contient(rendre('PromotionEquipe',{appel,selection,canaux,etatCanaux}),'Responsable fictif');
});
test('commercial sans seuils, avec proposition de planning',() => {
  const etat = {...etatCanaux,reglages:null};
  assert.doesNotMatch(rendre('Canaux',{etat} ),/Seuils du calcul/);
  const html = rendre('VueFiche',{etat:fiche,etatCanaux:etat,canaux,peut:(r,a) => a === 'proposer'});
  contient(html,'Proposer un planning');
  assert.doesNotMatch(html,/Arrêter la liste|Archiver|Enregistrer comme/);
});
test('groupe de comparaison par blocs',() => {
  const html = rendre('VueFiche',{etat:{...fiche,promotion:{...promotion,temoin_pct:10}},canaux});
  contient(html,'5 pharmacies ne seront volontairement pas contactées pendant la période.');
});
for (const etat of ['en_ligne','masque','echu','introuvable']) test('menu '+etat,() => {
  const html = rendre('VueFiche',{etat:{...fiche,menu:{...fiche.menu,etat}},etatCanaux,canaux});
  contient(html,libelle('etat_menu',etat),'12,34','tarif et disponibilité seulement','Proposer un planning',
    '7 des 50 cibles ont déjà été visées par une promotion depuis 30 jours.','6 pharmacies écartées car déjà sollicitées.',
    '0 pharmacie ne sera volontairement pas contactée pendant la période.',
    'Sans groupe de comparaison, le gain affiché est une estimation avant / pendant, pas une preuve.',
    'Arrêter la liste des destinataires',libelle('ecart_audience','plan_perdue'),'Pharmacie fictive 01');
  assert.doesNotMatch(html,/name="prix"|0\.123/);
});
for (const temoins of [0,12,25]) for (const etat of ['provisoire','definitive']) test('bilan '+etat+' '+temoins,() => {
  const phrases = temoins ? ['Les témoins ont vu les canaux de groupe (menu du site, groupe WhatsApp, dépliant).',temoins < 20 ? 'indicatif':'non concluant']
    : ['Évolution avant / pendant, corrigée du marché : indicative.'];
  if (etat === 'definitive') phrases.push(temoins ? 'Les achats ont ensuite baissé.':'Les achats se sont ensuite maintenus.','8 nouvelles acheteuses parmi les 50 ciblées');
  phrases.push('Observation fictive du serveur.');
  const bilan = {etat,phrases,mesure:{temoins,taux:{ciblees:0.3,temoins:0.2},ecart:temoins ? {valeur:0.1,bas:-0.1,haut:0.3,conclusion:'non_concluant'} : null,
    ca:{difference:100},ensemble:{ca_avant:115,ca_pendant:99,ca_apres:etat === 'definitive' ? 321:null},non_ciblees:{ca_pendant:30,acheteuses_pendant:2}}};
  const html = rendre('VueFiche',{etat:{...fiche,bilan},peut:lecture,canaux});
  contient(html,...phrases,'pour mémoire');
  if (!temoins) assert.doesNotMatch(html,/gain|Effet du ciblage/i);
  if (etat === 'definitive') contient(html,'Après','321');
  else assert.doesNotMatch(html,/après|ensuite|321/i);
});
test('contrôles et aperçu isolé',() => {
  const html = afficher({},{apercu:{document:'<p>Fictif</p>'}});
  contient(html,'Contenu vérifié','atteindra 45 pharmacies sur 50 ciblées','Attestation du pharmacien','7 / 700 caractères');
  assert.match(html,/<iframe[^>]+sandbox=""[^>]+srcDoc="&lt;p&gt;/i);
  assert.match(html,/<textarea[^>]*readonly/i);
  assert.match(html,/<input[^>]*readonly[^>]*value="Titre"/i);
});
test('limites notification',() => contient(afficher({canal:'push'}),'5 / 60','7 / 160'));
test('courriel fermé',() => contient(afficher({canal:'email'}),"Prêt, en attente de l'ouverture du canal.",'Objet sur une ligne'));
test('envoi ouvert et reprise',() => {
  const props = {etatCanaux:{...etatCanaux,email:{ouvert:true}}};
  contient(afficher({canal:'email',statut:'valide'},props),'Envoyer');
  contient(afficher({canal:'email',statut:'en_cours',pris_le:'2026-03-04T10:00:00Z'},props),'Reprendre l’envoi');
  assert.doesNotMatch(afficher({canal:'email',statut:'en_cours',pris_le:new Date().toISOString()},props),/Reprendre l’envoi/);
});
const ligne = {id:'2',compte_id:'1',version:1,compte_nom:'Pharmacie fictive 02',statut:'a_faire',mobile:'+33600000002',lien_whatsapp:'https://wa.me/33600000002',texte:'Texte à copier'};
for (const statut_effectif of ['a_faire','oppose','bloque','sans_coordonnee','reporte','envoye','echec']) test('WhatsApp '+statut_effectif,() => {
  const html = afficher({statut:'en_cours'},{envois:{lignes:[{...ligne,statut_effectif,detail:'fin_promotion'}],total:101}});
  contient(html,libelle('statut_envoi',statut_effectif),'Page 1 / 2');
  if (statut_effectif === 'a_faire') contient(html,ligne.mobile,ligne.lien_whatsapp,'Copier','Marquer comme envoyé','Échec','Ne plus contacter');
  else assert.doesNotMatch(html,/33600000002|wa\.me|Copier|Texte à copier/);
  assert.equal(html.includes('Ne plus contacter'),statut_effectif !== 'oppose');
  if (statut_effectif === 'echec') contient(html,"Promotion terminée avant l'envoi");
});
for (const erreur of ["Cette pharmacie n'est plus à contacter.","Déjà sollicitée cette semaine : à reprendre plus tard.",
  "Un envoi est en cours, réessayez dans quelques minutes.","Ce canal ne se marque pas à la main.","Le message doit dire qui écrit : gardez {expediteur}."]) {
  test(erreur,() => contient(rendre('Retour',{message:erreur}),erreur));
}
test('Bilan partiel des appels de promotion',() => {
  const html = afficher({canal:'telephone',statut:'envoye',bilan:{faites:2,sans_capacite:1}});
  contient(html,'Pharmacies sans personne disponible : vérifiez le responsable et la répartition');
});
test('bilan e-mail',() => {
  const html = afficher({canal:'email',statut:'envoye',bilan:{envoyes:38,echecs:3,a_verifier:1,opposes:2,bloques:1,pression:0}},
    {envois:{total:1,lignes:[{...ligne,statut_effectif:'en_cours'}]}});
  contient(html,'à vérifier','Pharmacie fictive 02','<dd>38</dd>');
  assert.doesNotMatch(html,/33600000002|wa\.me|Copier|Marquer|>Envoyé<\/button/);
});
for (const erreur_code of ['annonce_erreur','aucun_envoi']) test('échec '+erreur_code,() =>
  contient(afficher({erreur_code,statut:'echec'}),libelle('erreur_message',erreur_code)));
test('manuel uniquement',() => {
  contient(afficher({canal:'colis',statut:'valide'}),'Marquer comme fait');
  for (const canal of ['push','email','telephone','visite','site']) assert.doesNotMatch(afficher({canal,statut:'valide'}),/Marquer comme fait/);
});
for (const pret of [true,false]) test('état des canaux '+pret,() => {
  const html = rendre('Canaux',{etat:{...etatCanaux,canaux:canaux.map(c => ({...c,pret,raisons:pret ? [] : raisons[c.code]}))}});
  contient(html,'WhatsApp : vous envoyez, le CRM prépare.',...canaux.map(c => c.libelle),pret ? 'Prêt':'Non prêt',
    ...conditions.flatMap(c => [libelle('condition_email',c.code),libelle('qui',c.qui)]));
  if (!pret) contient(html,...Object.values(raisons).flat().map(x => libelle('raison_canal',x)));
  contient(html,'Seuils du calcul','1 pharmacie sur','value="4"','value="25"','value="17"','value="47"','value="12"','value="13"','value="14"','Appels de précaution par semaine');
});
test('lecture',() => {
  const html = afficher({statut:'en_cours'},{peut:lecture,envois:{lignes:[{...ligne,statut_effectif:'a_faire'}],total:1}})+
    rendre('Canaux',{etat:{...etatCanaux,reglages:null},peut:lecture})+
    rendre('VueFiche',{etat:fiche,peut:lecture})+rendre('Vue',{etat:{donnees:{lignes}},jour,peut:lecture});
  assert.doesNotMatch(html,/3360000000|wa\.me|Seuils du calcul|Enregistrer|Créer|Nouveau message|Modifier|Valider|Dupliquer|Décaler|Copier|Envoyer|Ne plus contacter|Archiver|Proposer un planning/);
});

function trouver(nom,filtre=()=>true) {
  const cible = elements.find(x => x.nom === nom && filtre(x.props,x.enfants));
  assert.ok(cible,'Élément absent : '+nom);
  return cible.props;
}
const bouton = texte => trouver('button',(_,enfants) => enfants[0] === texte);
function cliquer(texte) {
  const b = bouton(texte);
  assert.ok(!b.disabled,texte+' désactivé');
  b.onClick();
}
function soumettre(champs,texte) {
  function contientTexte(noeud) {
    if (Array.isArray(noeud)) return noeud.some(contientTexte);
    if (noeud?.props) return contientTexte(noeud.props.children);
    return noeud === texte;
  }
  trouver('form',(_,enfants) => contientTexte(enfants)).onSubmit({preventDefault(){},currentTarget:champs});
}
function monter(nom,props) {
  let suite = false;
  return () => {
    const html = rendre(nom,props,suite);
    suite = true;
    return html;
  };
}
const envois = {lignes:[{...ligne,statut_effectif:'a_faire'}],total:1};
const atteint = '2020-03-04';
const valide = {statut:'valide',date_prevue:atteint};
const enCours = {...valide,statut:'en_cours'};
const demandes = [], ecritures = [];
const gestes = {demander:(...args)=>demandes.push(args),ecrire:(...args)=>ecritures.push(args)};
function confirmer(texte,operation,donnees,objet) {
  demandes.length = ecritures.length = 0;
  cliquer(texte);
  assert.deepEqual(ecritures,[]);
  assert.equal(demandes.length,1);
  assert.deepEqual(demandes[0].slice(2,5),[operation,donnees,objet]);
  return demandes[0];
}
function monterMessage(m,props={}) {
  return monter('VueMessage',{etatCanaux,...gestes,etat:{...donnees,promotion:null,message:m},...props});
}
for (const [canal,etat,texte,operation,params] of [
  ['push',{},'Valider','valider',{}],['push',valide,'Envoyer','envoyer'],
  ['whatsapp',valide,'Préparer les envois','envoyer'],['telephone',valide,'Créer les activités','envoyer'],
  ['colis',valide,'Marquer comme fait','marquer',{fait:true}],['push',valide,'Annuler le message','annuler'],
  ...['whatsapp','push','email','telephone'].map(c => [c,enCours,"Arrêter l'envoi",'annuler']),
]) test('confirmation '+texte+' '+canal,() => {
  const m = {...message,...etat,canal};
  monterMessage(m)();
  confirmer(texte,'messages.'+operation,params,m);
});
test('attestation requise, puis transmise après confirmation',() => {
  const vue = monter('VueMessage',{etatCanaux,etat:donnees,...gestes});
  vue();
  const saisir = valeur => trouver('Champ',p => p.label.startsWith('Attestation')).onChange({target:{value:valeur}});
  saisir('   ');
  vue();
  assert.ok(bouton('Valider').disabled);
  saisir(' Pharmacien fictif ');
  vue();
  contient(confirmer('Valider','messages.valider',{attestation_nom:'Pharmacien fictif'},message)[1],'Pharmacien fictif');
});
test('validation bloquée si contrôle en échec',() => {
  monterMessage(message,{etat:{message,controles:[{code:'texte',ok:false,texte:'À corriger'}]}})();
  assert.ok(bouton('Valider').disabled);
});
for (const [canal,texte] of [['push','Envoyer'],['colis','Marquer comme fait'],['whatsapp','Préparer les envois']])
  test('date future '+canal,() => {
    monterMessage({...message,...valide,canal,date_prevue:'2099-12-31'})();
    assert.ok(bouton(texte).disabled);
  });
test('verrou e-mail aux deux étapes',() => {
  for (const [statut,texte] of [['brouillon','Valider'],['valide','Envoyer']]) {
    const m = {...message,...valide,canal:'email',statut};
    monterMessage(m)();
    assert.ok(bouton(texte).disabled);
    monterMessage(m,{etatCanaux:{...etatCanaux,email:{ouvert:true}}})();
    confirmer(texte,'messages.'+(statut === 'valide' ? 'envoyer':'valider'),statut === 'valide' ? undefined : {},m);
  }
});
test('WhatsApp · confirmation explicite, succès et échec',() => {
  const m = {...message,...enCours};
  monterMessage(m,{envois})();
  for (const statut of ['envoye','echec']) {
    const [titre,texte,,,,action] = confirmer(statut === 'envoye' ? 'Marquer comme envoyé':'Échec','messages.marquer',
      {envoi_id:ligne.id,version_envoi:ligne.version,statut},m);
    contient(texte,ligne.compte_nom);
    if (statut === 'envoye') {
      assert.equal(titre,"Confirmer que vous l'avez envoyé");
      contient(texte,"Le CRM n'envoie rien : confirmez seulement après avoir envoyé ce message depuis WhatsApp.");
      assert.equal(action,"Je l'ai envoyé");
    } else assert.equal(titre,'Signaler un échec');
  }
});
test('avis de suspension sans geste WhatsApp ni coordonnées',() => {
  const html = afficher(enCours,{envois:{avis:'Diffusion suspendue.',lignes:[{id:'2',statut_effectif:'a_faire',compte_nom:ligne.compte_nom}]}});
  contient(html,'Diffusion suspendue.',ligne.compte_nom,"Arrêter l'envoi");
  assert.doesNotMatch(html,/Copier|Marquer comme envoyé|wa\.me|>Échec</);
  contient(afficher({statut:'echec'},{envois:{lignes:[{...ligne,statut_effectif:'echec',detail:'arrete'}]}}),'Envoi arrêté.');
});
test('arrêt de la liste même après le message du site, avec témoins',() => {
  const etat = {...fiche,messages:[{...message,canal:'site',statut:'envoye'}]};
  const vue = monter('VueFiche',{etat,canaux,...gestes});
  vue();
  trouver('select',p => p.value === 0).onChange({target:{value:'10'}});
  vue();
  contient(confirmer('Arrêter la liste des destinataires','promotions.cibler',{temoin_pct:10},promotion)[1],'5 pharmacies');
  etat.messages = [{...message,...valide}];
  assert.doesNotMatch(vue(),/Arrêter la liste/);
});
test('arrêt de la liste sans témoin',() => {
  rendre('VueFiche',{etat:fiche,...gestes});
  confirmer('Arrêter la liste des destinataires','promotions.cibler',{temoin_pct:0},promotion);
});
for (const role of ['admin','commercial','service_client','lecture']) test('droits de '+role,() => {
  const peut = (r,a,m) => droit({role},a,r,m);
  const direction = role === 'admin', edition = direction || role === 'commercial', equipe = role !== 'lecture';
  for (const [m,medicament,texte,droitGeste] of [
    [{canal:'push'},false,'Valider',direction],[{},true,'Valider',direction],
    [{...valide,canal:'push'},false,'Envoyer',direction],[valide,false,'Préparer les envois',direction],
    [{...valide,canal:'colis'},false,'Marquer comme fait',equipe],[enCours,false,"Arrêter l'envoi",direction],
  ]) {
    const html = afficher(m,{peut,etat:{message:{...message,...m},promotion:medicament ? promotion:null},envois:m === enCours ? envois:null});
    const visible = (nom,attendu) => assert.equal(html.includes('>'+nom+'</button>'),attendu,role+' · '+nom);
    visible(texte,droitGeste);
    visible('Dupliquer',edition);
    visible('Annuler le message',direction && m !== enCours);
    visible('Décaler',edition && m !== enCours);
    visible('Enregistrer le brouillon',edition && m !== enCours);
    assert.equal(html.includes('<fieldset disabled'),!edition || m === enCours);
    assert.equal(html.includes('Attestation du pharmacien'),direction && medicament);
    visible('Marquer comme envoyé',equipe && m === enCours);
    if (!equipe) assert.doesNotMatch(html,/wa\.me|33600000002|Copier|Ne plus contacter|Échec<\/button>/);
  }
  const html = rendre('Canaux',{etat:etatCanaux,peut});
  assert.equal(html.includes('Ouvrir le canal'),direction);
  assert.equal(rendre('VueFiche',{etat:fiche,peut}).includes('Arrêter la liste'),direction);
});
test('message enregistré avec date et heure',() => {
  const m = {...message,canal:'push'};
  monterMessage(m)();
  ecritures.length = 0;
  soumettre({date:jour,heure:'11:15',audience:'cibles',notes:'Note'},'Enregistrer le brouillon');
  assert.deepEqual(ecritures[0].slice(0,3),['messages.modifier',{canal:'push',date_prevue:jour,heure_prevue:'11:15',audience:'cibles',notes:'Note',titre:'Titre',corps:'Bonjour'},m]);
});

function modifierPromotion(changements={}) {
  const p = {...promotion,menu_cle:'menu',...changements};
  const appel = fauxAppel({'promotions.menus':{menus:[{...fiche.menu,cle:'menu'}]},'promotions.lire':{...fiche,promotion:p},
    'equipe.noms':{membres:[{email:p.responsable_email,nom_affiche:'Responsable fictif'}]}});
  const vue = monter('PromotionEquipe',{selection:p,canaux,appel,...gestes});
  vue();
  cliquer('Modifier');
  return vue;
}
test('produit du menu sans recherche libre',() => {
  const html = modifierPromotion()();
  contient(html,'Produit du menu');
  assert.doesNotMatch(html,/Rechercher par nom ou CIP/);
});
test('responsable retiré et clés strictes des produits',() => {
  const vue = modifierPromotion();
  vue();
  trouver('ChoixPersonne').onChange('');
  vue();
  ecritures.length = 0;
  soumettre({nom:promotion.nom,debut:jour,fin:promotion.fin,canal:['whatsapp'],taille:'40',departements:'75, 92'},'Enregistrer');
  const [action,d] = ecritures[0];
  assert.equal(action,'promotions.modifier');
  assert.equal(d.responsable_email,null);
  assert.deepEqual(d.produits,[{id:1,cip:'2990001',nom:'Produit fictif'}]);
  assert.deepEqual(d.audience.departements,['75','92']);
  assert.equal(d.menu_cle,'menu');
});
test('mise en avant de médicament impossible dès la création',() => {
  const html = rendre('PromotionEquipe',{selection:{produits:[produit]},appel:fauxAppel({}),canaux,...gestes});
  contient(html,'Un médicament se communique par son tarif : rattachez un menu du site.','Rechercher par nom ou CIP');
  assert.ok(bouton('Enregistrer').disabled);
  ecritures.length = 0;
  soumettre({departements:''},'Enregistrer');
  assert.equal(ecritures.length,0);
});
test('départements et longueurs des textes',() => {
  const html = modifierPromotion()();
  contient(html,'Départements (numéros séparés par des virgules, par exemple 75, 92)');
  const champ = nom => trouver('input',p => p.name === nom);
  const motif = new RegExp('^(?:'+champ('departements').pattern+')$');
  assert.equal(champ('departements').title,'Saisissez des numéros de département, par exemple 75, 92');
  for (const valeur of ['','75, 92','971 75']) assert.match(valeur,motif);
  for (const valeur of ['Paris','1','1234']) assert.doesNotMatch(valeur,motif);
  for (const [k,v] of Object.entries({accroche:200,conditions:500,objectif:500,notes:2000})) assert.equal(champ(k).maxLength,v);
});
for (const [classement,phrase] of [['affinite','Classement par affinité avec les produits.'],['panier','Classement par taille du panier.'],
  ['figee','Liste arrêtée : ordre conservé.'],[undefined,null]]) test('classement '+classement,() => {
  const html = rendre('VueFiche',{etat:{...fiche,audience:{...audience,classement}},calcul:{modeles:[{nom:'affinite',fiable:classement !== 'affinite'}]}});
  if (phrase) contient(html,phrase);
  assert.doesNotMatch(html.replace(phrase,''),/Classement par|ordre conservé/);
});
test('planning type sans annulation ni échec',() => {
  for (const statut of ['annule','echec']) {
    const retire = {...message,statut,canal:'site',id:'3'};
    const etat = {...fiche,messages:[message,retire]};
    rendre('VueFiche',{etat,etatCanaux,...gestes});
    ecritures.length = 0;
    soumettre({nom:{value:'Essai'}},'Enregistrer comme planning type');
    const [action,d] = ecritures[0];
    assert.equal(action,'canaux.regler');
    assert.deepEqual(d.valeur.modeles[0].lignes.map(l => l.canal),['whatsapp']);
    assert.doesNotMatch(rendre('VueFiche',{etat:{...etat,messages:[retire]},etatCanaux}),/Enregistrer comme planning type/);
  }
});
for (const [debut,dates] of [['2026-08-01',['2026-08-03','2026-08-04','2026-08-05']],['2026-05-01',['2026-05-04','2026-05-05','2026-05-06']]])
  test('dates reproposées depuis '+debut,() => {
    const sauve = vues.planningSauve({debut},dates.map(date_prevue=>({...message,date_prevue})),'Fictif');
    assert.deepEqual(sauve.lignes.map(l => ajouterJoursOuvres(debut,l.decalage)),dates);
    assert.deepEqual(sauve.lignes.map(l => l.decalage),[0,2,3]);
  });
test('plannings de la direction proposés au commercial',() => {
  const props = {etatCanaux:{...etatCanaux,reglages:null},peut:(r,a)=>droit({role:'commercial'},a,r),...gestes};
  const nom = 'Planning fictif';
  for (const code of ['planning_1','planning_2']) {
    const html = rendre('VueFiche',{...props,etat:{...fiche,plannings_types:[{nom,lignes:[],code}]}});
    contient(html,nom);
    assert.doesNotMatch(html,/Enregistrer comme planning type/);
    const option = trouver('option',(_,enfants)=>enfants[0] === nom);
    ecritures.length = 0;
    soumettre({planning:option},'Proposer un planning');
    assert.deepEqual(ecritures[0],['promotions.proposer',{modele:code},promotion]);
  }
  contient(rendre('VueFiche',{...props,etat:fiche}),"Lancement d'une offre",'Découverte','Présentation en officine');
});
const mesure = {ensemble:{indice:1.0345678,attendu_naturel:0.12}};
test('effet moyen des promotions terminées',() => {
  const effet_moyen = {valeur:0.15,bas:0.02,haut:0.25,conclusion:'concluant'};
  const bilan = {etat:'definitive',mesure,effet_moyen};
  const html = rendre('VueFiche',{etat:{...fiche,bilan}}).replaceAll('\u00a0',' ');
  contient(html,'Moyenne des promotions terminées · écart 15 % (2 % à 25 %, intervalle à 90 %). '+libelle('conclusion','concluant'));
  bilan.effet_moyen = null;
  assert.doesNotMatch(rendre('VueFiche',{etat:{...fiche,bilan}}),/Moyenne des promotions/);
});
test('indice et taux en français',() => {
  for (const [indice,texte] of [[1.0345678,'+3 %'],[null,'—'],[0.95,'-5 %']]) {
    const bilan = {etat:'definitive',mesure:{ensemble:{...mesure.ensemble,indice}}};
    const html = rendre('VueFiche',{etat:{...fiche,bilan}}).replaceAll('\u00a0',' ');
    contient(html,'Évolution du marché · '+texte+' · Ce qui se serait produit sans action · 12 %');
    assert.doesNotMatch(html,/1\.0345678|Indice du marché|Taux naturel/);
  }
});
test('canaux renommé et ajouté dans audience et mesure',() => {
  const canaux = [{code:'whatsapp',libelle:'Contact individuel'},{code:'canal_123',libelle:'Affiche comptoir'}];
  const bilan = {etat:'definitive',mesure:{...mesure,canaux:{whatsapp:{},canal_123:{}}}};
  const html = rendre('VueFiche',{canaux,etat:{...fiche,bilan,audience:{...audience,joignables:{whatsapp:2,canal_123:3}}}});
  for (const c of canaux) contient(html,'<dt>'+c.libelle+'</dt>','<p>'+c.libelle+' ·');
});
test('promotion sans démarrage',() => {
  for (const statut of ['brouillon','planifiee']) {
    const bilan = {etat:'en_cours',mesure:null,phrases:[]};
    const html = rendre('VueFiche',{etat:{...fiche,bilan,promotion:{...promotion,statut}}});
    contient(html,'Pas encore démarrée');
    assert.doesNotMatch(html,/Mesure en cours/);
  }
});
test('bilans de notification en clair',() => {
  const bilan = {nb_visees:20,nb_plafonnees:1,nb_pharmacies:15,nb_appareils:20,nb_reussis:19,nb_echecs:1,nb_retires:0,nb_emails:0};
  const html = afficher({statut:'envoye',canal:'push',bilan});
  contient(html,'Pharmacies visées','Déjà trop sollicitées','Pharmacies atteintes','Appareils','Envois réussis','Échecs','Appareils retirés');
  assert.equal(html.match(/<dt>/g).length,7);
  assert.doesNotMatch(html,/Nb |emails/i);
});
for (const statut of ['envoye','annule','echec']) test('message terminé '+statut,() => {
  const etat = {...donnees,message:{...message,statut},controles:[{code:'date',ok:false,texte:'Date passée'}]};
  assert.doesNotMatch(afficher({},{etat}),/atteindra|À revoir|Date passée/);
});
test('portée indisponible jusque dans la confirmation',() => {
  const m = {...message,...valide,canal:'push'};
  const html = monterMessage(m,{etat:{message:m,portee:null}})();
  contient(html,'Portée indisponible pour le moment.');
  contient(confirmer('Envoyer','messages.envoyer',undefined,m)[1],'Portée indisponible pour le moment.');
});

test('semaine du samedi, colonne commune avec le dimanche',() => {
  const samedi = '2027-01-02';
  assert.equal(vues.periode(samedi,'semaine').au,'2027-01-03');
  const lignes = [samedi,'2027-01-03'].map((date_prevue,i) => ({...message,date_prevue,id:String(i),titre:'Fictif '+i}));
  let selection;
  const html = rendre('VuePlanning',{jour:samedi,mode:'semaine',etat:{donnees:{lignes}},ouvrir:m=>{selection=m;}});
  contient(html,'Week-end','02/01','03/01','Fictif 0','Fictif 1','2026','2027');
  assert.doesNotMatch(html,/Aucun message/);
  assert.equal(html.match(/<article/g).length,6);
  assert.equal(html.match(/crm-creneau/g).length,5);
  for (const m of lignes) {
    trouver('button',(_,enfants)=>enfants.includes(m.titre)).onClick();
    assert.equal(selection,m);
  }
});
test('date proposée hors période',() => {
  for (const [aujourdHui,date_prevue] of [['2026-04-04','2026-04-04'],['2026-01-01','2026-03-02']]) {
    let selection;
    rendre('VuePlanning',{jour,aujourdHui,mode:'semaine',etat:{donnees:{lignes:[]}},ouvrir:m=>{selection=m;}});
    cliquer('Nouveau message');
    assert.deepEqual(selection,{date_prevue});
  }
});
test('premier mars un dimanche, une seule case par message',() => {
  const html = rendre('VuePlanning',{jour,etat:{donnees:{lignes}}});
  const articles = html.match(/<article.*?<\/article>/g);
  contient(articles[0],'grid-column:7');
  for (const m of lignes) assert.deepEqual(articles.flatMap((a,i)=>a.includes(m.titre) ? [i+1]:[]),[4]);
});
test('tri dans les deux sens',() => {
  const lignes = ['Zulu','Alpha'].map((titre,i)=>({...message,titre,id:String(i)}));
  const vue = monter('VuePlanning',{jour,mode:'liste',etat:{donnees:{lignes}}});
  vue();
  cliquer('Message');
  assert.match(vue(),/Alpha.*Zulu/);
  cliquer('Message');
  assert.match(vue(),/Zulu.*Alpha/);
});
test('CSV complet',() => {
  assert.equal(vues.fichierCsv([['Date','Message'],[jour,'=1']]),'\uFEFF"Date";"Message"\r\n"2026-03-04";"\'=1"');
});
test('impression de la période avec année',() => {
  const css = readFileSync('src/crm/communication.css','utf8').split('@media print')[1];
  contient(css,'.crm-actions:not(:has(h2))','.crm-planning .crm-actions:has(h2) > button { display:none; }');
  contient(rendre('VuePlanning',{jour,mode:'liste',etat:{donnees:{lignes}}}),'<h2>01/01 – 31/03 2026</h2>');
});
test('les clés des blocs changent indépendamment',() => {
  function cles(etat) {
    rendre('Canaux',{etat});
    assert.equal(trouver('section',p=>p.className === 'crm-communication').key,undefined);
    return Object.fromEntries(elements.filter(x=>x.nom === 'Bloc').map(x=>[x.props.titre,x.props.key]));
  }
  const avant = cles(etatCanaux);
  const apres = cles({...etatCanaux,version:5,reglages:{...reglages,pression:{semaine_max:5}}});
  for (const [titre,cle] of Object.entries(avant)) {
    assert.ok(cle);
    assert.equal(apres[titre] !== cle,titre === 'Fréquence des sollicitations',titre);
  }
});
test('réinitialiser le formulaire après ajout de canal',() => {
  function cle(liste) {
    rendre('Canaux',{etat:{...etatCanaux,canaux:liste}});
    return trouver('Canal',p=>!p.canal).key;
  }
  assert.notEqual(cle(canaux),cle([...canaux,{...canaux[0],code:'canal_123',libelle:'Affiche'}]));
});
test('seuils inversés à l’enregistrement',() => {
  const appels = [];
  rendre('Canaux',{etat:etatCanaux,enregistrer:(...args)=>appels.push(args)});
  soumettre({fort:'5',moyen:'20',max_semaine:'9'},'Appels de précaution');
  assert.deepEqual(appels,[['canaux.regler',{cle:'risque',valeur:{fort:0.2,moyen:0.05,max_semaine:9}},{version:4}]]);
});
const pret = {...etatCanaux,email:{ouvert:false,conditions:conditions.map(c=>({...c,ok:c.code !== 'reglage'}))}};
test('ouverture bloquée sans expéditeur ou si une autre condition manque',() => {
  for (const etat of [etatCanaux,{...pret,reglages:{...reglages,email:{...reglages.email,expediteur:null}}}]) {
    contient(rendre('Canaux',{etat}),"Réunissez d'abord les conditions ci-dessus.");
    assert.ok(bouton('Ouvrir le canal').disabled);
  }
});
test('conditions de l’e-mail traduites en cas de refus',() => {
  const html = rendre('Canaux',{etat:pret,message:'Conditions manquantes : variable, pied'});
  contient(html,'Conditions manquantes : Activation technique · Pied de message complet');
  assert.doesNotMatch(html,/variable, pied/);
});
for (const ouvert of [false,true]) test('confirmation du verrou '+ouvert,() => {
  const appels = [];
  const etat = ouvert ? {...etatCanaux,email:{conditions,ouvert}} : pret;
  const vue = monter('Canaux',{etat,enregistrer:(...args)=>appels.push(args)});
  const texte = ouvert ? 'Fermer le canal':'Ouvrir le canal';
  vue();
  cliquer(texte);
  assert.deepEqual(appels,[]);
  contient(vue(),'<dialog');
  trouver('Confirmation').annuler();
  vue();
  assert.deepEqual(appels,[]);
  cliquer(texte);
  vue();
  trouver('Confirmation').confirmer();
  assert.deepEqual(appels,[['canaux.'+(ouvert ? 'fermer':'ouvrir'),undefined,{version:4}]]);
});
const refus = {
  hors_fenetre:"Hors des heures d'envoi : de 8 h à 20 h, ni dimanche ni jour férié.",
  en_cours:'Une autre notification',fermee:'Les notifications sont fermées',configuration:'Les notifications ne sont pas configurées',
  programmation:'Cette date ou cette heure',trop_de_programmes:'Trop de notifications',lancement:"L'envoi n'a pas pu démarrer",
  inactif:'Le canal est désactivé',trop_de_cips:'500 pharmacies au plus',message:'Le contenu du message',contenu:'Le contenu du message',
  idem:'Cette notification existe déjà',idem_reutilise:'Cette notification existe déjà',apercu:'Indisponible sur un aperçu',
  arrete:'Envoi arrêté',sans_capacite:'Aucune activité créée',
};
for (const [code,texte] of Object.entries(refus)) test('refus '+code,()=>contient(rendre('Retour',{message:code}),texte));
for (const code of ['fermee','trop_de_programmes','contenu','motif_inconnu']) test('notification refusée '+code,() => {
  const html = afficher({...valide,canal:'push',bilan:{refus:code}});
  contient(html,"Cette notification n'est pas partie : "+(refus[code] || 'motif à vérifier avec le développeur'));
});
async function essai(nom,fn) {
  try { await fn(); ok++; }
  catch(e) { ko++; console.error('✗',nom,e.message.slice(0,600)); }
}
const attendre = () => new Promise(resolve=>setImmediate(resolve));
await essai('lectures accessoires en erreur, liste disponible',async () => {
  const reponses = {'canaux.etat':etatCanaux,'intelligence.etat':{schema:true},'promotions.lister':{lignes:[{...promotion,messages:{}}]}};
  const lectures = [];
  async function appel(action) {
    lectures.push(action);
    if (!reponses[action]) throw new Error('Lecture impossible.');
    return {donnees:reponses[action]};
  }
  appel.memoire = fauxAppel(reponses).memoire;
  const vue = monter('Communication',{appel,sousVue:'promotions'});
  contient(vue(),'Nouvelle promotion',promotion.nom,'Chargement');
  for (const effet of effets) effet();
  await attendre();
  contient(vue(),'Nouvelle promotion',promotion.nom,'Lecture impossible.','Réessayer');
  assert.ok(!lectures.includes('intelligence.etat'));
  cliquer('Réessayer');
  vue();
  for (const effet of effets) effet();
  await attendre();
  assert.equal(lectures.filter(x=>x === 'promotions.candidats').length,2);
});
await essai('Communication · de la sélection au refus d’envoi',async () => {
  const m = {...message,...valide,canal:'push'};
  const reponses = {'canaux.etat':etatCanaux,'intelligence.etat':{schema:true},'messages.lister':{lignes:[m]},
    'messages.lire':{...donnees,message:m,promotion:null},'messages.apercu':{}};
  const appels = [];
  async function appel(action,params) {
    appels.push([action,params]);
    throw Object.assign(new Error('hors_fenetre'),{status:409});
  }
  appel.memoire = {...fauxAppel(reponses).memoire,vider(){}};
  const vue = monter('Communication',{appel});
  vue();
  trouver('Planning').ouvrir(m);
  vue();
  cliquer('Envoyer');
  assert.deepEqual(appels,[]);
  contient(vue(),'<dialog','Confirmez-vous');
  trouver('Confirmation').confirmer();
  await attendre();
  assert.deepEqual(appels,[['messages.envoyer',{id:m.id,version:m.version,donnees:undefined}]]);
  contient(vue(),refus.hors_fenetre);
});
test('planning accessible sans lecture du calcul',() => {
  const appel = fauxAppel({'canaux.etat':etatCanaux,'messages.lister':{lignes:[]}});
  contient(rendre('Communication',{appel}),'Aucun message prévu','Nouveau message');
});
await essai('WhatsApp · action du dialogue et refus rédigé dans la fiche',async () => {
  const m = {...message,...enCours};
  const reponses = {'canaux.etat':etatCanaux,'intelligence.etat':{schema:true},'messages.lister':{lignes:[m]},
    'messages.lire':{...donnees,message:m},'messages.apercu':{},'messages.envois':envois};
  const appels = [];
  const erreur = "Cette pharmacie n'est plus à contacter.";
  async function appel(action,params) {
    if (reponses[action]) return {donnees:reponses[action]};
    appels.push([action,params]);
    throw Object.assign(new Error(erreur),{status:409});
  }
  appel.memoire = {...fauxAppel(reponses).memoire,vider(){}};
  const vue = monter('Communication',{appel});
  vue();
  trouver('Planning').ouvrir(m);
  vue();
  for (const effet of effets) effet();
  await attendre();
  vue();
  cliquer('Marquer comme envoyé');
  const html = vue();
  contient(html,"Confirmer que vous l'avez envoyé","Je l'ai envoyé");
  assert.doesNotMatch(html,/Confirmer l['’]envoi/);
  assert.deepEqual(appels,[]);
  cliquer("Je l'ai envoyé");
  await attendre();
  assert.deepEqual(appels,[['messages.marquer',{id:m.id,version:m.version,
    donnees:{envoi_id:ligne.id,version_envoi:ligne.version,statut:'envoye'}}]]);
  contient(vue(),erreur);
});
await essai('Refus en cours, historique replié puis ouvert',async()=>{
  const appels=[];
  const id='1';
  const actif={id:'2',canal:'telephone',source:'manuel',origine:'action',created_at:jour};
  const leve={id:'3',canal:'push',source:'manuel',created_at:jour,leve_le:jour,leve_motif:'Demande datée'};
  const appel=async(action,params)=>{
    if (action!=='oppositions.lister') return {donnees:action==='comptes.lire' ? {id,nom:'Pharmacie fictive 01'}:null};
    appels.push(params.filtres);
    const lignes=params.filtres.actives?[actif]:[actif,leve];
    return {donnees:{lignes,total:lignes.length,rapprochement_incomplet:!params.filtres.actives}};
  };
  appel.memoire=fauxAppel({'comptes.lire':{id,nom:'Pharmacie fictive 01'}}).memoire;
  const vue=monter('Fiche',{id,appel,utilisateur:{role:'admin'}});
  vue();
  for (const effet of effets) effet();
  await attendre();
  const html=vue();
  contient(html,'Résultat d’une action','Téléphone','04/03/2026');
  assert.doesNotMatch(html,/Demande datée/);
  assert.deepEqual(appels,[{compte_id:id,actives:true,page:1}]);
  trouver('details',x=>x.onToggle).onToggle({currentTarget:{open:true}});
  vue();
  for (const effet of effets) effet();
  await attendre();
  contient(vue(),'Saisi par l’équipe','Demande datée','Liste peut-être incomplète');
  assert.deepEqual(appels.at(-1),{compte_id:id,page:1});
});
test('Essai du lien et pied par défaut',() => {
  for (const essai of [true,false]) {
    const html = rendre('Canaux',{etat:{...etatCanaux,opposition:{...etatCanaux.opposition,essai}}});
    contient(html,'Essai du lien : '+(essai ? 'réussi':'échoué'));
    assert.doesNotMatch(html,/Essai réussi/);
    assert.equal(trouver('input',x=>x.name==='raison').defaultValue,PIED_EMAIL.raison);
  }
});
const refusFictifs = ['email','tous'].map((canal,i)=>({
  id:String(i+1),canal,created_at:jour,source:i?'manuel':'lien',origine:i?'action':undefined,
  compte:{id:String(i+1),nom:'Pharmacie fictive 0'+(i+1),ville:'Ville fictive',cip:'299000'+(i+1)}
}));
test('CT-4 · conseil pour une notification sous l’accroche',()=>{
  contient(modifierPromotion()(),'Restez sous 80 caractères si vous prévoyez une notification (160 caractères en tout).');
  assert.equal(trouver('input',p=>p.name==='accroche').maxLength,200);
});
test('CT-6 · moyens proposés par le planning',()=>{
  contient(rendre('VueFiche',{etat:fiche,etatCanaux,canaux}),
    "Seuls les canaux prêts et cochés dans la promotion seront ajoutés en brouillon (tous les canaux prêts du planning si aucun n'est coché).");
});
test('ECR-05 · onglet accessible quand la liste est interdite',()=>{
  rendre('Vue',{etat:{donnees:{lignes}},jour,peut:lecture,sousVue:'refus'});
  const onglet=trouver('button',(p,enfants)=>p.role==='tab' && enfants[0]==='Planning');
  assert.equal(onglet['aria-selected'],true);
  assert.equal(onglet.tabIndex,0);
});
async function actualiser(vue) {
  vue();
  for (const effet of effets) effet();
  await attendre();
  return vue();
}
const avertissement="Liste peut-être incomplète : les adresses du site n'ont pas pu être relues. Réessayez plus tard.";
await essai('ECR-03 · reprise puis dédoublonnage par refus et compte',async()=>{
  const pages=[];
  const [a,b]=refusFictifs;
  const appel=async(_, {filtres:{page}})=>{
    pages.push(page);
    const total=pages.length===1 ? 101 : 102;
    return {donnees:{total,lignes:page===1 ? Array.from({length:100},(_,i)=>({...a,id:String(i+1)})) : [a,{...a,compte:b.compte}]}};
  };
  const vue=monter('Canaux',{etat:etatCanaux,appel});
  const html=await actualiser(vue);
  assert.deepEqual(pages,[1,2,1,2]);
  contient(html,'101 résultats');
  cliquer('Suivant');
  contient(vue(),b.compte.nom);
});
await essai('ECR-03 · trois essais au plus',async()=>{
  let total=100;
  const appel=async()=>({donnees:{total:++total,lignes:refusFictifs}});
  const html=await actualiser(monter('Canaux',{etat:etatCanaux,appel}));
  contient(html,'La liste a changé pendant la lecture. Réessayez.','Réessayer');
  assert.equal(total,106);
  assert.ok(bouton('Exporter la liste').disabled);
});
for (const status of [400,503]) await essai('Lecture des refus pendant un réglage rejeté · '+status,async()=>{
  let lectures=0, interrompre;
  const appel=async action=>{
    if (action==='canaux.regler') throw Object.assign(new Error('Réglage refusé.'),{status});
    if (action==='canaux.etat') return {donnees:etatCanaux};
    if (!lectures++) return new Promise((_,rejeter)=>{ interrompre=rejeter; });
    return {donnees:{total:2,lignes:refusFictifs}};
  };
  appel.memoire={...fauxAppel({'canaux.etat':etatCanaux}).memoire,
    vider:()=>interrompre(new Error('Données actualisées entre-temps. Réessayez.'))};
  const vue=monter('Reglages',{appel});
  vue();
  for (const effet of effets) effet();
  soumettre({fort:'5',moyen:'20',max_semaine:'9'},'Appels de précaution');
  await attendre();
  contient(vue(),'Réglage refusé.','2 résultats');
  assert.equal(lectures,2);
});
await essai('Pas de relance automatique sur une autre erreur',async()=>{
  let lectures=0;
  const appel=async()=>{ lectures++; throw new Error('Lecture impossible.'); };
  contient(await actualiser(monter('Canaux',{etat:etatCanaux,appel})),'Lecture impossible.');
  assert.equal(lectures,1);
});
await essai('ECR-04 · une écriture relance la lecture et efface son erreur',async()=>{
  const erreur='Données actualisées entre-temps. Réessayez.';
  let appels=0;
  const appel=async()=>{
    if (appels++ < 2) throw new Error(erreur);
    return {donnees:{total:2,lignes:refusFictifs}};
  };
  const props={etat:etatCanaux,appel,revision:0};
  const vue=monter('Canaux',props);
  contient(await actualiser(vue),erreur);
  assert.equal(appels,2);
  const avant=effets.find(e=>e.deps.includes(appel));
  props.revision++;
  vue();
  const apres=effets.find(e=>e.deps.includes(appel));
  assert.notDeepEqual(apres.deps,avant.deps);
  apres();
  assert.ok(!vue().includes(erreur));
  await attendre();
  contient(vue(),'2 résultats');
});
await essai('ECR-11 · liste complète, avertissement conservé sur plusieurs pages',async()=>{
  const appel=async(_, {filtres:{page}})=>({donnees:{total:101,lignes:refusFictifs,rapprochement_incomplet:page===1}});
  contient(await actualiser(monter('Canaux',{etat:etatCanaux,appel})),avertissement,refusFictifs[0].compte.nom);
});
function ficheRefus(liste,creation,archive=false) {
  const c={id:'1',nom:'Pharmacie fictive 01',archive};
  const appel=async action=>{
    if (action==='oppositions.lister') return {donnees:liste()};
    if (action==='oppositions.creer' && creation instanceof Error) throw creation;
    return {donnees:action==='comptes.lire' ? c : action==='oppositions.creer' ? creation : null};
  };
  appel.memoire={...fauxAppel({'comptes.lire':c}).memoire,vider(){}};
  return monter('Fiche',{id:c.id,appel,utilisateur:{role:'admin'}});
}
await essai('ECR-06 · attente, erreur et nouvelle tentative sans bloquer la saisie',async()=>{
  let panne=true;
  const vue=ficheRefus(()=>{ if (panne) throw new Error('Lecture impossible.'); return {lignes:[],total:0}; });
  assert.match(vue(),/Sollicitations.*Chargement…/);
  contient(await actualiser(vue),'Lecture impossible.','Réessayer','Enregistrer un refus');
  cliquer('Enregistrer un refus');
  contient(vue(),'Motif facultatif');
  panne=false;
  cliquer('Réessayer');
  contient(await actualiser(vue),'Aucun refus en cours.');
});
await essai('Effacement possible pendant la lecture des refus et après son échec',async()=>{
  const vue=ficheRefus(()=>{ throw new Error('Lecture impossible.'); },null,true);
  contient(vue(),'Chargement…','Effacer les communications');
  cliquer('Effacer les communications');
  contient(vue(),'Confirmer l’effacement');
  contient(await actualiser(vue),'Lecture impossible.','Effacer les communications','Confirmer l’effacement');
  soumettre({confirmation:'EFFACER'},'Confirmer l’effacement');
  await attendre();
  assert.ok(!vue().includes('Confirmer l’effacement'));
});
for (const conflit of [true,false]) await essai('Création après levée · '+(conflit?'409':'doublon'),async()=>{
  const rejet='Cette fiche est rattachée à une autre : enregistrez le refus sur la fiche principale.';
  const vue=ficheRefus(()=>({lignes:refusFictifs,total:2}),
    conflit ? Object.assign(new Error(rejet),{status:409}) : {creee:false});
  await actualiser(vue);
  cliquer('Lever ce refus');
  vue();
  soumettre({motif:'Demande datée'},'Confirmer la levée');
  vue();
  cliquer('Lever');
  await attendre();
  contient(await actualiser(vue),'Enregistré.');
  const lecture=()=>effets.find(e=>e.deps.includes('comptes.lire'));
  const avant=lecture();
  cliquer('Enregistrer un refus');
  vue();
  soumettre({motif:''},'Enregistrer');
  const pendant=vue();
  await attendre();
  const html=vue();
  contient(html,'Motif facultatif',conflit ? rejet : "Un refus est déjà en place pour ce moyen : rien n'a été ajouté.");
  assert.ok(!html.includes('Enregistré.') && !pendant.includes('Enregistré.'));
  assert.notDeepEqual(lecture().deps,avant.deps);
});
await essai('ECR-07 · doublon sans faux succès ni fermeture',async()=>{
  const vue=ficheRefus(()=>({lignes:refusFictifs,total:2}),{creee:false});
  await actualiser(vue);
  cliquer('Enregistrer un refus');
  vue();
  soumettre({motif:''},'Enregistrer');
  await attendre();
  const html=vue();
  contient(html,"Un refus est déjà en place pour ce moyen : rien n'a été ajouté.",'Motif facultatif');
  assert.doesNotMatch(html,/Enregistré\./);
});
await essai('ECR-08 · refus levé ailleurs pendant la saisie',async()=>{
  let lignes=refusFictifs.slice(0,1);
  const vue=ficheRefus(()=>({lignes,total:lignes.length}));
  await actualiser(vue);
  cliquer('Lever ce refus');
  contient(vue(),'Confirmer la levée');
  lignes=[];
  assert.doesNotMatch(await actualiser(vue),/Confirmer la levée/);
});
await essai('ECR-09 · motif long dans un paragraphe réductible',async()=>{
  const motif='a'.repeat(900);
  const html=await actualiser(ficheRefus(()=>({lignes:[{...refusFictifs[0],motif}],total:1})));
  assert.match(html,/crm-sollicitations[^>]*>.*<p>[^]*a{900}<\/p>/);
  const css=readFileSync('src/crm/crm.css','utf8');
  assert.match(css,/\.crm-sollicitations p\s*\{[^}]*min-width:\s*0;[^}]*overflow-wrap:\s*anywhere/);
});
await essai('ECR-11 · fiche partielle avec saisie disponible',async()=>{
  const vue=ficheRefus(()=>({lignes:refusFictifs,total:2,rapprochement_incomplet:true}));
  contient(await actualiser(vue),avertissement,'Enregistrer un refus','Lien d’opposition');
});
await essai('Refus en cours : pagination, filtre sur toute la liste et export exact',async()=>{
  const appels=[];
  const lignes=Array.from({length:99},(_,i)=>({...refusFictifs[0],id:String(i+3),canal:'visite'}));
  lignes.push(...refusFictifs);
  const appel=async(action,{filtres})=>{
    assert.equal(action,'oppositions.lister');
    appels.push(filtres);
    return {donnees:{lignes:lignes.slice((filtres.page-1)*100,filtres.page*100),total:101}};
  };
  const vue=monter('Canaux',{etat:etatCanaux,appel});
  vue();
  for (const effet of effets) effet();
  await attendre();
  contient(vue(),'Page 1 / 2','Pharmacie fictive 01','Lien d’opposition','#crm/compte/1');
  assert.deepEqual(appels,[{actives:true,page:1},{actives:true,page:2}]);
  cliquer('Suivant');
  contient(vue(),'Page 2 / 2','Pharmacie fictive 02','Résultat d’une action');
  trouver('select',x=>x.value==='').onChange({target:{value:'email'}});
  const html=vue();
  contient(html,'Page 1 / 1','Pharmacie fictive 01');
  contient(html,'Pharmacie fictive 02','Tous les moyens','2 résultats');
  assert.doesNotMatch(html,/<td>Visite<\/td>/);
  const fichiers=[];
  const documentAvant=globalThis.document, creer=URL.createObjectURL;
  try {
    globalThis.document={createElement:()=>({click(){}})};
    URL.createObjectURL=fichier=>{fichiers.push(fichier);return 'blob:fictif';};
    cliquer('Exporter la liste');
    trouver('select',x=>x.value==='email').onChange({target:{value:''}});
    vue();
    cliquer('Exporter la liste');
  } finally {
    URL.createObjectURL=creer;
    if (documentAvant) globalThis.document=documentAvant;
    else delete globalThis.document;
  }
  const lire=async fichier=>Buffer.from(await fichier.arrayBuffer()).toString();
  const complet=await lire(fichiers[1]);
  assert.equal(complet.split('\r\n').length,102);
  assert.equal(await lire(fichiers[0]),'\uFEFF"Pharmacie";"Ville";"CIP";"Moyen";"Date";"Origine"\r\n'+
    '"Pharmacie fictive 01";"Ville fictive";"2990001";"E-mail";"04/03/2026";"Lien d’opposition"\r\n'+
    '"Pharmacie fictive 02";"Ville fictive";"2990002";"Tous les moyens";"04/03/2026";"Résultat d’une action"');
});
for (const role of ['admin','commercial','service_client','lecture']) {
  const autorisations = droits({role});
  const peut = (r,a,l) => peutAfficher(autorisations,{role},r,a,l);
  const admin = role === 'admin';
  test('Liste des refus · '+role,()=>{
    const appel=fauxAppel({});
    const html=rendre('Canaux',{etat:etatCanaux,appel,peut});
    assert.equal(html.includes('Refus en cours'),role!=='lecture');
    assert.equal(html.includes('Exporter la liste'),role!=='lecture');
    assert.doesNotMatch(rendre('Canaux',{etat:{schema:false},appel,peut}),/Refus en cours/);
  });
  test('Onglet des refus dans Communication · '+role,()=>{
    // Les Réglages sont réservés à l'administration : l'onglet ouvre la liste aux autres rôles autorisés.
    const html=rendre('Vue',{etat:{},peut,naviguer(){},children:'contenu'});
    assert.equal(html.includes('Refus en cours'),role!=='lecture');
    assert.match(html,/Planning/);
  });
  await essai('Planning entre serveur et écran · '+role, async () => {
    const p = {...promotion,type:'mise_en_avant',classe_contenu:'hors_medicament',canaux:['push']};
    const modele = {nom:'Découverte du mois',code:'decouverte_du_mois',lignes:[
      {canal:'push',decalage:0,heure:'10:00',audience:'cibles',taille:null}]};
    const stock = {schemaLot:async()=>true,lire:async()=>p,configSite:async()=>({}),toutes:async()=>[],
      reglagesMoteur:async()=>({moteur:{planning:{modeles:[modele]},textes:{}}}),creer:async(_,m)=>m};
    const deps = {modules:{canaux:{etatCanaux:async()=>({canaux:[{code:'push',pret:true}]})}}};
    const api = async (action,donnees,l) => (await promotions({stock,deps,u:{role},maintenant:()=>new Date(),
      verbe:action.split('.')[1],b:{action,id:l.id,version:l.version,donnees}})).donnees;
    const etat = await api('promotions.lire',undefined,p);
    const html = rendre('VueFiche',{etat:{...etat,audience},etatCanaux,peut,...gestes});
    assert.equal(html.includes('Proposer un planning'),admin || role==='commercial');
    if (!admin && role!=='commercial') return;
    for (const nom of ["Lancement d'une offre",modele.nom]) {
      const option = trouver('option',(_,enfants)=>enfants[0]===nom);
      ecritures.length=0;
      soumettre({planning:option},'Proposer un planning');
      const resultat = await api(...ecritures[0]);
      assert.equal(resultat.messages[0].canal,'push');
      assert.equal(ecritures[0][1].modele,nom===modele.nom ? modele.code:'lancement');
    }
  });
  await essai('STOP après envoi · '+role,async()=>{
    const m={...message,statut:'envoye'};
    const envois={total:1,lignes:[{...ligne,statut_effectif:'envoye'}]};
    const reponses={'canaux.etat':etatCanaux,'messages.lister':{lignes:[m]},
      'messages.lire':{...donnees,message:m},'messages.apercu':{},'messages.envois':envois};
    const appels=[];
    const appel=async(action,params)=>{
      if (reponses[action]) return {donnees:reponses[action]};
      appels.push([action,params]);
      return {donnees:{creee:true}};
    };
    appel.memoire={...fauxAppel(reponses).memoire,vider(){}};
    const vue=monter('Communication',{appel,peut});
    vue();
    trouver('Planning').ouvrir(m);
    vue();
    for (const effet of effets) effet();
    await attendre();
    assert.equal(vue().includes('Ne plus contacter'),role!=='lecture');
    if (role!=='lecture') {
      cliquer('Ne plus contacter');
      contient(vue(),'par WhatsApp ?');
      assert.deepEqual(appels,[]);
      trouver('Confirmation',()=>true).confirmer();
      await attendre();
      assert.deepEqual(appels,[['oppositions.creer',{donnees:{compte_id:'1',canal:'whatsapp'}}]]);
    }
    envois.lignes[0].oppose=true;
    assert.doesNotMatch(afficher(m,{peut,envois}),/Ne plus contacter/);
  });
  function compte(archive=true,schema=true) {
    const appels=[];
    const c={id:'1',nom:'Pharmacie fictive 01',archive};
    const refus={id:'2',version:4,source:'lien',canal:'email',created_at:jour};
    const reponses={'comptes.lire':c,'intelligence.etat':{schema},'oppositions.lister':schema ?
      {lignes:[refus],total:1}:{schema:false}};
    const appel=async (action,params)=>{
      appels.push([action,params]);
      return {donnees:action==='comptes.effacer_communications' ?
        {envois:2,cibles:3,scores:1,series:'a_la_prochaine_nuit'}:reponses[action]};
    };
    appel.memoire={...fauxAppel(reponses).memoire,vider(){}};
    return {vue:monter('Fiche',{id:c.id,appel,peut,utilisateur:{role}}),appels};
  }
  test('Refus par canal et refus global · '+role,()=>{
    assert.doesNotMatch(compte(true,false).vue(),/Sollicitations/);
    const {vue,appels}=compte();
    const html=vue();
    contient(html,'Sollicitations');
    assert.equal(html.includes('Enregistrer un refus'),role!=='lecture');
    if (role==='lecture') return;
    contient(html,'E-mail','Lien d’opposition','Refus levés');
    cliquer('Enregistrer un refus');
    const formulaire=vue();
    contient(formulaire,'Téléphone','WhatsApp','Visite','Notification');
    assert.equal(formulaire.includes('Tous les moyens'),admin);
    const canal=admin?'tous':'telephone';
    trouver('select',x=>x.name==='canal').onChange({target:{value:canal}});
    vue();
    if (admin) {
      soumettre({motif:'  '},'Enregistrer');
      assert.deepEqual(appels,[]);
    }
    soumettre({motif:admin?'Demande globale':''},'Enregistrer');
    assert.deepEqual(appels,[['oppositions.creer',{donnees:{compte_id:'1',canal,...(admin && {motif:'Demande globale'})}}]]);
  });
  test('Levée confirmée · '+role,()=>{
    const {vue,appels}=compte();
    assert.equal(vue().includes('Lever ce refus'),admin);
    if (!admin) return;
    cliquer('Lever ce refus');
    contient(vue(),'demande datée');
    soumettre({motif:'  '},'Confirmer la levée');
    assert.doesNotMatch(vue(),/Lever ce refus \?/);
    soumettre({motif:'Demande datée'},'Confirmer la levée');
    assert.deepEqual(appels,[]);
    vue();
    cliquer('Lever');
    assert.deepEqual(appels,[['oppositions.lever',{id:'2',version:4,donnees:{motif:'Demande datée'}}]]);
  });
  await essai('Effacement · '+role,async()=>{
    const actif=compte(false).vue();
    assert.doesNotMatch(actif,/Effacer les communications/);
    if (admin) contient(actif,"Archivez d'abord le compte");
    const {vue,appels}=compte();
    assert.equal(vue().includes('Effacer les communications'),admin);
    if (!admin) return;
    cliquer('Effacer les communications');
    vue();
    soumettre({confirmation:'effacer'},'Confirmer l’effacement');
    assert.deepEqual(appels,[]);
    soumettre({confirmation:'EFFACER'},'Confirmer l’effacement');
    await attendre();
    assert.deepEqual(appels,[['comptes.effacer_communications',{id:'1',version:undefined,donnees:{confirmation:'EFFACER'}}]]);
    contient(vue(),'2 envois','3 cibles','1 fiche',"L'historique de ventes sera retiré au prochain calcul de la nuit.");
  });
}
console.log('Communication · '+ok+' ok, '+ko+' ko');
process.exit(ko ? 1 : 0);
