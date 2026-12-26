import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { creerBancCrm, creerBlobsMemoire } from './banc/crm-banc.mjs';

let ok=0,ko=0;
const jour='2026-11-24', date=jour+'T12:00:00Z', email='admin@banc.test';
const inconnu='00000000-0000-4000-8000-999999999999';
const empreinte='a'.repeat(64);
async function test(nom,essai) {
  try { await essai(); ok++; }
  catch (err) { console.error('✗',nom,err); ko++; }
}
async function banc(options={}) {
  const b=await creerBancCrm({date,...options}), t=b.tables;
  const [a,c,d,e,f,g]=t.crm_comptes.map(r=>r.id);
  const requete=(chemin,method='GET',donnees)=>b.deps.fetch(b.deps.url+'/rest/v1/'+chemin,{
    method,body:JSON.stringify(donnees),headers:{'x-crm-action':'essai','x-crm-email':email,'x-crm-acteur':b.utilisateurs.admin.id},
  });
  async function lire(chemin,method,donnees,code) {
    const res=await requete(chemin,method,donnees), corps=await res.json();
    if (code) {
      assert.equal(corps.code,code,chemin+' '+JSON.stringify(corps).slice(0,200));
      assert.equal(res.status,({23503:409,23505:409,40001:500,23514:400,22007:400,22008:400,22003:400,'22P02':400,42703:400,PGRST204:400,PGRST202:404,PGRST205:404})[code]);
    } else {
      assert.equal(res.status,200,chemin+' '+JSON.stringify(corps.code));
      assert.ok(Array.isArray(corps));
    }
    return corps;
  }
  const rpc=(nom,p,code)=>lire('rpc/crm_'+nom,'POST',p,code);
  const creer=async(nom,p,code)=>(await lire('crm_'+nom,'POST',p,code))[0];
  return {b,t,a,c,d,e,f,g,requete,lire,rpc,creer};
}
const mode=(p_mode='nuit')=>({p_date:jour,p_mode});
const modele={nom:'essai',entraine_le:jour,mesures:{},observations:10,fiable:true,empreinte};
const plan={code:'essai',modele:'libre',nom:'Plan fictif',etat:'actif',responsable_email:email,textes_relus_le:date};
const inscription=compte_id=>({plan:plan.code,compte_id,motif:'essai',sequence:[],assigne_email:email,entree:jour});
const activite={type:'email',canal:'email',titre:'Étape fictive',assigne_email:email,auteur_email:email,objet:'Objet fictif',rang_plan:0};
const promotion={nom:'Promotion fictive',debut:jour,fin:jour,type:'mise_en_avant'};
const message={canal:'email',date_prevue:jour,statut:'valide',valide_par:email,valide_le:date,audience:'toutes'};
const objectif={periode:'2026-11',indicateur:'ventes',perimetre:'global',proposition:12,detail:{}};
const opposition=(p_compte,p_canal='tous',p_empreinte=null)=>({p_compte,p_canal,p_empreinte,p_source:'manuel',p_motif:null,p_auteur:email});

await test('F1 et F2 : exclusions, expiration et publication complète',async()=>{
  const {t,rpc,a,c,lire}=await banc();
  const commencer=m=>rpc('commencer_moteur',mode(m));
  await rpc('commencer_moteur',mode('autre'),'23514');
  const [reprise]=await commencer('reprise');
  assert.deepEqual(await commencer('reprise'),[]);
  assert.deepEqual(await commencer('nuit'),[]);
  assert.equal((await commencer('envoi')).length,1);
  const publier=(p_passage,p_scores,code)=>rpc('publier_scores',{p_passage,p_scores,p_date:jour},code);
  await publier(reprise.id,[{compte_id:a}],'40001');
  t.crm_moteur_passages[0].debut=jour+'T11:39:00Z';
  const [nuit]=await commencer();
  assert.equal(t.crm_moteur_passages[0].statut,'abandonne');
  assert.equal(t.crm_moteur_passages[0].erreur_code,'delai_depasse');
  await publier(nuit.id,[],'23514');
  const score={compte_id:a,alerte:'baisse',raisons:null};
  assert.deepEqual(await publier(nuit.id,[score,{compte_id:c}]),[{ecrits:2,retires:0}]);
  await publier(nuit.id,[score,{compte_id:inconnu}],'23503');
  assert.equal(t.crm_scores.length,2);
  assert.deepEqual(await publier(nuit.id,[score]),[{ecrits:1,retires:1}]);
  assert.deepEqual(t.crm_scores[0].raisons,[]);
  assert.deepEqual(await lire('crm_comptes_suivi?select=alerte,scores_du&order=id.asc&limit=2'),
    [{alerte:'baisse',scores_du:jour},{alerte:null,scores_du:null}]);
  await lire('crm_moteur_passages?id=eq.'+nuit.id,'PATCH',{statut:'termine',fin:date});
  await publier(nuit.id,[score],'40001');
});
await test('F3 : numérotation, rétention, modèle figé',async()=>{
  const {t,rpc}=await banc();
  for (let i=1;i<=27;i++) {
    const [r]=await rpc('activer_modele',{p_modele:{...modele,fige:i===27}});
    assert.equal(r.numero,i);
  }
  await rpc('activer_modele',{p_modele:modele},'40001');
  assert.equal(t.crm_modeles.length,26);
  assert.deepEqual(t.crm_modeles.filter(r=>r.actif).map(r=>r.numero),[27]);
});
await test('F4 : inscription atomique, doublon actif et plan en préparation',async()=>{
  const {t,rpc,creer,a}=await banc();
  const entrer=(p_lignes,code)=>rpc('entrer_en_plan',{p_lignes},code);
  await creer('plans',{...plan,etat:'preparation'});
  const ligne=inscription(a);
  assert.deepEqual(await entrer([ligne]),[]);
  t.crm_plans[0].etat='actif';
  const avant=structuredClone(t.crm_journal);
  await entrer([ligne,inscription(inconnu)],'23503');
  assert.deepEqual(t.crm_plan_inscriptions,[]);
  assert.deepEqual(t.crm_journal,avant);
  assert.equal((await entrer([ligne,ligne])).length,1);
  assert.deepEqual(await entrer([ligne]),[]);
  assert.equal(t.crm_journal.at(-1).acteur_email,email);
});
await test('F5 : rang, pause, reprise, objets, sortie et annulation',async()=>{
  const {t,rpc,creer,a}=await banc();
  await creer('plans',plan);
  const [r]=await rpc('entrer_en_plan',{p_lignes:[inscription(a)]});
  const avancer=(p_changement,p_activite=null,code,p_rang_attendu=0)=>rpc('avancer_inscription',
    {p_inscription:r.id,p_rang_attendu,p_activite,p_changement},code);
  await avancer({},null,'40001',1);
  await avancer({statut:'en_cours'},null,'40001');
  await avancer({statut:'archive'},null,'23514');
  await avancer({},activite);
  const derniere=()=>t.crm_activites.at(-1);
  assert.equal(derniere().objet,activite.objet);
  await avancer({},activite,'40001');
  await avancer({statut:'en_pause'});
  assert.equal(derniere().statut,'annule');
  await avancer({},activite,'40001');
  assert.equal((await avancer({statut:'en_cours'}))[0].statut,'en_cours');
  assert.ok(!t.crm_activites.some(a=>a.inscription_id===r.id && a.statut==='a_faire'));
  await avancer({resultat:{appels:1}},{...activite,type:'appel',canal:'telephone'});
  assert.equal(derniere().objet,null);
  await avancer({statut:'sorti'},null,'23514');
  assert.equal(derniere().statut,'a_faire');
  const [sortie]=await avancer({statut:'sorti',sortie:jour,resultat:{fin:true}});
  assert.equal(sortie.statut,'sorti');
  assert.deepEqual(sortie.resultat,{appels:1,fin:true});
  assert.equal(derniere().statut,'annule');
  await avancer({},null,'40001');
});
await test('F6 et F7 : audience, verrou du message et mesure définitive',async()=>{
  const {t,rpc,creer,a}=await banc();
  const {id}=await creer('promotions',promotion);
  const figer=(p_version,p_cibles,code)=>rpc('figer_audience',{p_promotion:id,p_version,p_cibles},code);
  const cible={compte_id:a,rang:1};
  await figer(1,[cible]);
  await figer(2,[{...cible,compte_id:inconnu}],'23503');
  assert.equal(t.crm_promotion_cibles[0].compte_id,a);
  await creer('messages',{...message,promotion_id:id});
  await figer(2,[cible],'40001');
  const mesurer=(p_etat,code)=>rpc('mesurer_promotion',{p_promotion:id,p_etat,p_mesure:{},p_cibles:[{compte_id:a,ca_apres:42}]},code);
  await mesurer('autre','23514');
  assert.deepEqual(await mesurer('provisoire'),[{cibles:1}]);
  assert.equal(t.crm_promotion_cibles[0].ca_apres,null);
  await mesurer('definitive');
  await mesurer('provisoire','40001');
  assert.equal(t.crm_promotion_cibles[0].ca_apres,42);
});
await test('F8 et F9 : écarts, oppositions, doublons et rejeu',async()=>{
  const {t,rpc,creer,a,c,d,e,f,g}=await banc();
  const {id}=await creer('promotions',promotion);
  const ids=[a,c,d,e,f,g];
  await rpc('figer_audience',{p_promotion:id,p_version:1,p_cibles:ids.map((compte_id,i)=>({compte_id,rang:i+1,temoin:i===1}))});
  t.crm_comptes[2].archive=true;
  t.crm_comptes[5].statut='hors_cible';
  await creer('scores',{compte_id:e,passage_id:inconnu,date_calcul:jour,exclusion:'bloquee'});
  await rpc('enregistrer_opposition',opposition(f));
  await rpc('enregistrer_opposition',opposition(null,'email',empreinte));
  const msg={...message,promotion_id:id,audience:'cibles'};
  const m=await creer('messages',msg);
  const p={p_message:m.id,p_version:1,p_lignes:[...ids,a,t.crm_comptes[6].id].map(compte_id=>({compte_id,empreinte:''}))};
  p.p_lignes.push({compte_id:a,empreinte});
  assert.equal((await rpc('ouvrir_envois',p))[0].statut,'en_cours');
  await rpc('ouvrir_envois',p,'40001');
  assert.deepEqual(t.crm_message_envois.map(r=>[r.compte_id,r.statut]),[[a,'a_faire'],[f,'oppose'],[a,'oppose']]);
  const telephone=await creer('messages',{...msg,canal:'telephone'});
  await rpc('ouvrir_activites',{p_message:telephone.id,p_version:1,p_activites:[...ids,a].map(compte_id=>({...activite,compte_id,type:'appel',canal:'telephone'}))});
  assert.deepEqual(t.crm_activites.filter(r=>r.message_id===telephone.id).map(r=>r.compte_id),[a]);
});
await test('F10 : visite et rejeu',async()=>{
  const {rpc,t,a}=await banc();
  for (const creee of [true,false]) assert.deepEqual(await rpc('enregistrer_opposition',opposition(a,'visite')),[{creee}]);
  assert.equal(t.crm_oppositions.length,1);
  await rpc('enregistrer_opposition',opposition(a,'tous',empreinte),'23514');
  await rpc('enregistrer_opposition',opposition(inconnu),'23503');
});
await test('F11 et F12 : cible validée préservée, réalisé et objectif absent',async()=>{
  const {rpc,t,lire}=await banc();
  const proposer=(proposition,p_remplacer)=>rpc('proposer_objectifs',{p_lignes:[{...objectif,proposition}],p_remplacer});
  await proposer(10,false);
  const r=t.crm_objectifs[0];
  await lire('crm_objectifs?id=eq.'+r.id,'PATCH',{cible:20,statut:'valide',valide_par:email,valide_le:date});
  assert.deepEqual(await proposer(11,false),[{ecrits:0}]);
  assert.deepEqual(await proposer(12,true),[{ecrits:1}]);
  assert.deepEqual([r.proposition,r.cible,r.statut,r.valide_par,r.valide_le],[12,20,'valide',email,date]);
  for (const realise of [8,10]) assert.deepEqual(await rpc('publier_realises',{p_lignes:[{objectif_id:r.id,realise},{objectif_id:inconnu}]}),[{ecrits:1}]);
  assert.deepEqual(t.crm_objectifs_realises.map(a=>a.realise),[10]);
});
await test('F13 et F14 : purges ciblées et conservation du journal',async()=>{
  const {rpc,t,creer,a,c}=await banc();
  const ancien='2026-01-01', seuil='2026-06-01';
  const m=await creer('messages',message);
  for (const compte_id of [a,c]) {
    const fin=compte_id===a?ancien:jour;
    const p=await creer('promotions',{...promotion,debut:fin,fin});
    await creer('message_envois',{message_id:m.id,compte_id,created_at:fin});
    await creer('promotion_cibles',{promotion_id:p.id,compte_id,rang:1});
    await creer('scores',{compte_id,passage_id:inconnu,date_calcul:jour});
  }
  await rpc('enregistrer_opposition',opposition(c));
  const avant=structuredClone(t.crm_journal);
  await rpc('purger_promotions',{p_envois_avant:jour,p_cibles_avant:seuil},'23514');
  assert.deepEqual(await rpc('purger_promotions',{p_envois_avant:seuil,p_cibles_avant:seuil}),[{envois:1,cibles:1}]);
  await rpc('effacer_communications',{p_compte:inconnu},'23503');
  assert.deepEqual(await rpc('effacer_communications',{p_compte:c}),[{envois:1,cibles:1,scores:1}]);
  assert.equal(t.crm_scores[0].compte_id,a);
  assert.equal(t.crm_oppositions.length,1);
  assert.deepEqual(t.crm_journal,avant);
});

await test('F2, F5, F6 : arguments invalides prioritaires sur un état périmé',async()=>{
  const {rpc,creer,a}=await banc();
  const [passage]=await rpc('commencer_moteur',mode('reprise'));
  await rpc('publier_scores',{p_passage:passage.id,p_date:jour,p_scores:[{}]},'23514');
  await creer('plans',plan);
  const [r]=await rpc('entrer_en_plan',{p_lignes:[inscription(a)]});
  const avance={p_inscription:r.id,p_rang_attendu:1};
  for (const p of [{p_changement:{statut:'archive'}},{p_activite:[]},{p_activite:{...activite,titre:''}}])
    await rpc('avancer_inscription',{...avance,...p},'23514');
  const {id}=await creer('promotions',promotion);
  await rpc('figer_audience',{p_promotion:id,p_version:2,p_cibles:[{compte_id:a}]},'23514');
  await rpc('figer_audience',{p_promotion:id,p_version:2,p_cibles:[{compte_id:inconnu,rang:1}]},'40001');
});
await test('F2, F11, F12 : doublons internes et absence d’écriture partielle',async()=>{
  const {rpc,t,a}=await banc();
  const [nuit]=await rpc('commencer_moteur',mode());
  const score={compte_id:a};
  await rpc('publier_scores',{p_passage:nuit.id,p_date:jour,p_scores:[score,score]},'23505');
  assert.equal(t.crm_scores.length,0);
  const p_lignes=[objectif,{...objectif,proposition:7}];
  await rpc('proposer_objectifs',{p_lignes,p_remplacer:true},'23505');
  assert.equal(t.crm_objectifs.length,0);
  assert.deepEqual(await rpc('proposer_objectifs',{p_lignes}),[{ecrits:1}]);
  assert.equal(t.crm_objectifs[0].proposition,12);
  for (const objectif_id of [t.crm_objectifs[0].id,inconnu])
    await rpc('publier_realises',{p_lignes:[{objectif_id},{objectif_id}]},'23505');
  assert.deepEqual(await rpc('publier_realises',{p_lignes:[{},{}]}),[{ecrits:0}]);
});
await test('F5 : activité et changement nuls ou absents, affectation vide ignorée',async()=>{
  const {rpc,creer,a,t}=await banc();
  await creer('plans',plan);
  const [r]=await rpc('entrer_en_plan',{p_lignes:[inscription(a)]});
  const p={p_inscription:r.id,p_rang_attendu:0};
  assert.equal((await rpc('avancer_inscription',p))[0].version,2);
  assert.equal((await rpc('avancer_inscription',{...p,p_changement:null,p_activite:null}))[0].version,3);
  assert.ok(!t.crm_activites.some(v=>v.inscription_id===r.id));
  await rpc('avancer_inscription',{...p,p_activite:activite,p_changement:null});
  const [ligne]=await rpc('avancer_inscription',{...p,p_changement:{assigne_email:''}});
  assert.equal(ligne.assigne_email,email);
  assert.equal(t.crm_activites.at(-1).version,1);
});
await test('F8 et F9 : lignes incomplètes, état et canal du message',async()=>{
  const {rpc,creer,a}=await banc();
  const {id}=await creer('messages',message);
  const p={p_message:id,p_version:1};
  await rpc('ouvrir_envois',{...p,p_lignes:[{}]},'23514');
  for (const k of ['compte_id','type','titre','auteur_email'])
    await rpc('ouvrir_activites',{...p,p_message:inconnu,p_activites:[{...activite,compte_id:a,[k]:undefined}]},'23514');
  await rpc('ouvrir_activites',{...p,p_activites:[]},'23514');
  await rpc('ouvrir_activites',{...p,p_version:2,p_activites:[]},'40001');
});
await test('F9 : visite créée à zéro tentative, sans champs du plan',async()=>{
  const {rpc,t,creer,a}=await banc();
  const {id}=await creer('messages',{...message,canal:'visite'});
  const visite={...activite,type:'visite',canal:'visite',compte_id:a,tentative:4};
  const [m]=await rpc('ouvrir_activites',{p_message:id,p_version:1,p_activites:[visite]});
  assert.equal(m.envoye_le,null);
  const v=t.crm_activites.at(-1);
  assert.deepEqual([v.message_id,v.tentative,v.objet,v.rang_plan,v.inscription_id],[id,0,null,null,null]);
});
await test('F1 : borne des 20 minutes incluse et 200 passages par mode',async()=>{
  const {rpc,t}=await banc();
  const [ancien]=await rpc('commencer_moteur',mode());
  const lignes=t.crm_moteur_passages;
  lignes[0].debut=jour+'T11:40:00.001Z';
  assert.deepEqual(await rpc('commencer_moteur',mode()),[]);
  lignes[0].debut=jour+'T11:40:00Z';
  await rpc('commencer_moteur',mode('reprise'));
  assert.deepEqual([lignes[0].statut,lignes[0].version,lignes[0].erreur_code],['abandonne',2,'delai_depasse']);
  for (let i=0;i<200;i++) lignes.push({...ancien,mode:'envoi',id:inconnu.slice(0,-3)+String(i).padStart(3,'0'),statut:'termine',fin:date});
  const premier=lignes[2];
  await rpc('commencer_moteur',mode('envoi'));
  assert.equal(lignes.filter(v=>v.mode==='envoi').length,200);
  assert.ok(!lignes.includes(premier));
  assert.equal(lignes.length,202);
});
await test('Signatures PostgREST : paramètres obligatoires, facultatifs et inconnus',async()=>{
  const {rpc,t,a}=await banc();
  for (const nom of ['commencer_moteur','publier_scores','activer_modele','entrer_en_plan','avancer_inscription',
    'figer_audience','mesurer_promotion','ouvrir_envois','ouvrir_activites','proposer_objectifs','publier_realises',
    'purger_promotions','effacer_communications']) await rpc(nom,{},'PGRST202');
  await rpc('commencer_moteur',{p_mode:'nuit'},'PGRST202');
  await rpc('commencer_moteur',{...mode(),p_autre:1},'PGRST202');
  await rpc('commencer_moteur',{p_mode:'nuit',p_date:null},'23514');
  await rpc('enregistrer_opposition',{},'23514');
  await rpc('enregistrer_opposition',{p_compte:a,p_canal:'visite',p_source:'manuel'});
  assert.equal(t.crm_oppositions[0].auteur_email,null);
  assert.deepEqual(await rpc('proposer_objectifs',{p_lignes:[]}),[{ecrits:0}]);
});
await test('Références inconnues des RPC : 23503 et HTTP 409',async()=>{
  const {rpc,a,creer}=await banc();
  await creer('plans',{...plan,etat:'preparation'});
  for (const ligne of [inscription(inconnu),{...inscription(a),plan:'absent'}])
    await rpc('entrer_en_plan',{p_lignes:[ligne]},'23503');
  await rpc('avancer_inscription',{p_inscription:inconnu,p_rang_attendu:0},'23503');
  await rpc('figer_audience',{p_promotion:inconnu,p_version:1,p_cibles:[{compte_id:a,rang:1}]},'23503');
  await rpc('mesurer_promotion',{p_promotion:inconnu,p_cibles:[],p_mesure:{},p_etat:'provisoire'},'23503');
  const {id}=await creer('messages',{...message,canal:'telephone'});
  for (const [p_message,compte_id] of [[inconnu,a],[id,inconnu]]) {
    await rpc('ouvrir_envois',{p_message,p_version:1,p_lignes:[{compte_id}]},'23503');
    await rpc('ouvrir_activites',{p_message,p_version:1,p_activites:[{...activite,compte_id}]},'23503');
  }
  await rpc('enregistrer_opposition',opposition(inconnu),'23503');
  await rpc('effacer_communications',{p_compte:inconnu},'23503');
});
await test('F2, F4 et F5 : colonnes nulles présentes dans les réponses',async()=>{
  const {rpc,a,creer,lire,t}=await banc();
  const [nuit]=await rpc('commencer_moteur',mode());
  const publier=ligne=>rpc('publier_scores',{p_passage:nuit.id,p_date:jour,p_scores:[{compte_id:a,...ligne}]});
  await publier({alerte:'baisse'});
  await publier({gammes:null});
  assert.deepEqual(await lire('crm_scores?select=alerte,risque,recence,gammes'),[{alerte:null,risque:null,recence:null,gammes:[]}]);
  await creer('plans',plan);
  const [r]=await rpc('entrer_en_plan',{p_lignes:[inscription(a)]});
  const [suite]=await rpc('avancer_inscription',{p_inscription:r.id,p_rang_attendu:0,p_activite:activite});
  for (const ligne of [r,suite]) for (const k of ['reference','enjeu','score','attendu','sortie','motif_sortie'])
    assert.equal(ligne[k],null,k);
  assert.equal(t.crm_activites.at(-1).echeance,null);
});

await test('F7 : mesure atomique et comptage par cible, même répétée',async()=>{
  const {rpc,creer,t,a}=await banc();
  const {id}=await creer('promotions',promotion);
  await rpc('figer_audience',{p_promotion:id,p_version:1,p_cibles:[{compte_id:a,rang:1}]});
  const p={p_promotion:id,p_etat:'definitive',p_mesure:{},p_cibles:[{compte_id:a},{compte_id:a}]};
  await rpc('mesurer_promotion',{...p,p_cibles:[{compte_id:'incorrect'}]},'22P02');
  assert.equal(t.crm_promotion_mesures.length,0);
  assert.deepEqual(await rpc('mesurer_promotion',p),[{cibles:1}]);
  assert.equal(t.crm_promotion_cibles[0].acheteuse,null);
  await rpc('mesurer_promotion',{...p,p_mesure:[]},'23514');
  await rpc('mesurer_promotion',{...p,p_cibles:[null]},'23514');
});
await test('Conversions SQL, contraintes et valeurs par défaut des réalisés',async()=>{
  const {rpc,t}=await banc();
  await rpc('commencer_moteur',{...mode(),p_date:'incorrect'},'22007');
  await rpc('purger_promotions',{p_cibles_avant:'2026-02-30',p_envois_avant:jour},'22008');
  await rpc('activer_modele',{p_modele:{...modele,observations:2147483648}},'22003');
  await rpc('activer_modele',{p_modele:{...modele,observations:-1}},'23514');
  await rpc('proposer_objectifs',{p_lignes:[{...objectif,indicateur:''}]},'23514');
  await rpc('proposer_objectifs',{p_lignes:[objectif]});
  const objectif_id=t.crm_objectifs[0].id;
  await rpc('publier_realises',{p_lignes:[{objectif_id,points:null,detail:null,realise:'2'}]});
  const [r]=t.crm_objectifs_realises;
  assert.deepEqual([r.points,r.detail,r.realise],[[],{},2]);
});

await test('F4 et F9 : contraintes avant la résolution des conflits',async()=>{
  const {rpc,creer,t,a}=await banc();
  await creer('plans',plan);
  const ligne=inscription(a);
  await rpc('entrer_en_plan',{p_lignes:[ligne,{...ligne,source:'autre'}]},'23514');
  assert.equal(t.crm_plan_inscriptions.length,0);
  const {id}=await creer('messages',{...message,canal:'telephone'});
  const v={...activite,compte_id:a,type:'appel',canal:'telephone'};
  await rpc('ouvrir_activites',{p_message:id,p_version:1,p_activites:[v,{...v,type:'autre'}]},'23514');
  assert.ok(!t.crm_activites.some(r=>r.message_id===id));
  assert.equal(t.crm_messages[0].statut,'valide');
});
await test('F1 et F8 : une seule ouverture lors de deux appels concurrents',async()=>{
  const {rpc,creer,a,t}=await banc();
  const passages=await Promise.all([1,2].map(()=>rpc('commencer_moteur',mode())));
  assert.equal(passages.flat().length,1);
  const {id}=await creer('messages',message);
  const p={p_message:id,p_version:1,p_lignes:[{compte_id:a}]};
  await Promise.all([rpc('ouvrir_envois',p),rpc('ouvrir_envois',p,'40001')]);
  assert.equal(t.crm_message_envois.length,1);
});

const base=await banc();
const {a,c,creer}=base;
const {id:promotion_id}=await creer('promotions',promotion);
const {id:message_id}=await creer('messages',{...message,promotion_id});
const {id:objectif_id}=await creer('objectifs',objectif);
await creer('plans',plan);
const {id:inscription_id}=await creer('plan_inscriptions',inscription(a));
const etape={...activite,compte_id:a,origine:'plan',inscription_id,statut:'a_faire'};
const appel={...activite,compte_id:a,origine:'promotion',message_id,statut:'a_faire'};
const modeleActif={...modele,numero:1,actif:true};
const score={compte_id:a,passage_id:inconnu,date_calcul:jour};
const cible={promotion_id,compte_id:a,rang:1};
const mesure={promotion_id,etat:'provisoire'};
const envoi={message_id,compte_id:a,empreinte};
const canal={code:'visite',libelle:'Visite'};
const oppose={compte_id:a,canal:'visite',source:'manuel'};
const passage={mode:'nuit',date_calcul:jour};
for (const [table,ligne] of Object.entries({activites:etape,modeles:modeleActif,scores:score,promotion_cibles:cible,
  promotion_mesures:mesure,canaux:canal,message_envois:envoi,oppositions:oppose,objectifs_realises:{objectif_id},moteur_passages:passage}))
  await creer(table,ligne);
await creer('activites',appel);
for (const [nom,table,ligne] of [
  ['étape','activites',{...etape,statut:'fait'}],
  ['ouverte','activites',{...etape,rang_plan:1}],
  ['message','activites',appel],
  ['passage actif','moteur_passages',passage],
  ['score','scores',score],
  ['numéro','modeles',{...modeleActif,actif:false}],
  ['actif','modeles',{...modeleActif,numero:2}],
  ['plan','plans',plan],
  ['inscription active','plan_inscriptions',inscription(a)],
  ['inscription et compte','plan_inscriptions',{...inscription(a),id:inscription_id,statut:'sorti',sortie:jour}],
  ['cible','promotion_cibles',cible],
  ['mesure','promotion_mesures',mesure],
  ['canal','canaux',canal],
  ['envoi','message_envois',envoi],
  ['opposition','oppositions',oppose],
  ['objectif','objectifs',objectif],
  ['réalisé','objectifs_realises',{objectif_id}],
]) await test('23505 / 409 : '+nom,()=>creer(table,ligne,'23505'));

for (const [table,ligne,cle] of [
  ['comptes',{nom:'Pharmacie fictive 01'},'fusion_vers'],
  ['activites',etape,'inscription_id'],['activites',appel,'message_id'],
  ['scores',score,'compte_id'],['plan_inscriptions',inscription(c),'plan'],['plan_inscriptions',inscription(c),'compte_id'],
  ['promotion_cibles',cible,'promotion_id'],['promotion_cibles',cible,'compte_id'],
  ['promotion_mesures',mesure,'promotion_id'],['messages',message,'promotion_id'],
  ['message_envois',envoi,'message_id'],['message_envois',envoi,'compte_id'],
  ['oppositions',oppose,'compte_id'],['objectifs_realises',{},'objectif_id'],
]) await test('23503 / 409 : '+table+'.'+cle,()=>creer(table,{...ligne,[cle]:cle==='plan'?'absent':inconnu},'23503'));
await test('Clé composée et syntaxe UUID',async()=>{
  await creer('activites',{...etape,compte_id:c},'23503');
  await creer('scores',{...score,compte_id:'invalide'},'22P02');
  await base.lire('crm_comptes?id=eq.invalide','GET',undefined,'22P02');
});
await test('PostgREST strict même sur une table vide et site en lecture seule',async()=>{
  const {requete,lire}=await banc();
  for (const [chemin,methode] of [['crm_scores?ca=autre.2'],['crm_comptes','DELETE'],['crm_inconnue'],
    ['rpc/crm_inconnue','POST'],['ec_config','POST'],['elixir_pharmacies','PATCH']]) await assert.rejects(requete(chemin,methode));
  assert.ok(JSON.parse((await lire('ec_config?key=in.(admin_promos)'))[0].value)[0].products.length);
  assert.equal((await lire('elixir_pharmacies?odoo_id=in.(1,2)')).length,2);
  assert.equal((await lire('crm_comptes?mobile=is.null&odoo_id=not.is.null&nom=ilike.*01*')).length,1);
});
await test('Schéma ancien : ressources, lectures et écritures',async()=>{
  const {rpc,lire}=await banc({schemaLot:false});
  await lire('crm_moteur_passages','GET',undefined,'PGRST205');
  await lire('crm_comptes_suivi','GET',undefined,'PGRST205');
  await rpc('commencer_moteur',mode(),'PGRST202');
  assert.equal((await lire('crm_comptes')).length,60);
  for (const chemin of ['crm_comptes?select=id,mobile','crm_activites?objet=is.null','crm_equipe?order=capacite_jour.asc',
    'crm_reglages?select=options:moteur->plans','crm_comptes?or=(tournee.eq.0,archive.eq.false)'])
    await lire(chemin,'GET',undefined,'42703');
  await lire('crm_comptes','PATCH',{inscrit_le:jour},'PGRST204');
  await lire('crm_activites','POST',{origine:'plan'},'PGRST204');
});
await test('Colonnes absentes omises et pages de mille avec et sans id',async()=>{
  const {t,lire}=await banc({volume:'grand'});
  assert.equal(t.crm_comptes.length,3000);
  assert.deepEqual(await lire('crm_comptes?select=id,mobile&limit=1'),[{id:t.crm_comptes[0].id}]);
  assert.ok(t.crm_activites.every(r=>!('origine' in r)));
  t.crm_scores=t.crm_comptes.map(({id})=>({...score,compte_id:id})).reverse();
  await lire('crm_scores?order=id.asc','GET',undefined,'42703');
  for (const [table,cle] of [['comptes','id'],['scores','compte_id']]) {
    const ids=[];
    for (let offset=0;offset<=3000;offset+=1000) {
      const page=await lire('crm_'+table+'?order='+cle+'.asc&limit=1000&offset='+offset);
      assert.equal(page.length,offset===3000?0:1000);
      ids.push(...page.map(r=>r[cle]));
    }
    assert.deepEqual(ids,t.crm_comptes.map(r=>r.id).sort());
  }
  for (const table of ['scores','promotion_cibles','promotion_mesures','objectifs_realises'])
    assert.ok(!('id' in base.t['crm_'+table][0]));
});
await test('Dépendances et lancement différé du moteur',async()=>{
  const sansSeries=!existsSync(new URL('./banc/crm-banc-series.mjs',import.meta.url));
  const {b,t}=await banc({moteur:sansSeries});
  const {deps}=b;
  assert.equal(b.moteurJoue,false);
  assert.equal(deps.seriesMagasin,b.seriesMagasin);
  assert.deepEqual({...deps.push,config:deps.push.config()},{config:{ok:false},stock:null,lancer:null,envoyer:null});
  assert.equal(deps.env.CRM_OPPOSITION_SECRET.length,40);
  assert.equal(deps.env.CONTEXT,'production');
  assert.equal(deps.pauseEmailMs,0);
  assert.equal(deps.pauseRepriseMs,0);
  const url=deps.siteUrl+'/.netlify/functions/crm-moteur-background';
  assert.equal((await deps.fetch(url,{method:'POST'})).status,403);
  assert.equal((await deps.fetch(url,{method:'POST',headers:{'x-cron-secret':'cron-fictif'}})).status,202);
  assert.deepEqual(b.appels.at(-1),{url,method:'POST'});
  assert.deepEqual(t.crm_moteur_passages,[]);
});
await test('Odoo : domaines, première facture, lecture des tables en mémoire',async()=>{
  const {b}=await banc(), ex=b.deps.odoo, o=b.odoo;
  o.lignesFacture.push({...o.lignesFacture[0],id:100,date:'2026-01-01'});
  const groupes=await ex('account.move','read_group',[[['company_id','=',2],['move_type','in',['out_invoice','out_refund']],['state','=','posted']],['invoice_date:min'],['partner_id']]);
  assert.equal(groupes.find(g=>g.partner_id[0]===1).invoice_date,'2026-01-01');
  for (const filtre of [['cip','=','2990001'],['id','in',[1]],['commercial_partner_id','in',[1]]])
    assert.deepEqual(await ex('res.partner','search_read',[[filtre]]),[o.partenaires[0]]);
  assert.deepEqual(await ex('res.partner','search_read',[[['commercial_partner_id','in',[1]],['active','=',true],
    ['email','!=',false],['company_id','in',[2,false]]],['email']]),[{id:1,email:o.partenaires[0].email}]);
  assert.deepEqual(await ex('account.move.line','search',[[['date','<=','2026-01-01']]]),[100]);
  for (const [modele,cle] of [['account.move.line','lignesFacture'],['res.users','utilisateurs'],['product.product','produits'],['account.tax','taxes']])
    assert.deepEqual(await ex(modele,'read',[[1]]),[o[cle][0]]);
});
await test('Ordre des valeurs nulles avec et sans nullslast',async()=>{
  const {t,lire,a,c}=await banc();
  t.crm_scores.push({compte_id:a,enjeu:10},{compte_id:c,enjeu:20});
  for(const sens of ['asc','desc','asc.nullslast','desc.nullslast']){
    const lignes=await lire('crm_comptes_suivi?order=enjeu.'+sens+',id.asc');
    const valeurs=lignes.map(l=>l.enjeu);
    const nulles=Array(lignes.length-2).fill(null);
    const nombres=sens.startsWith('desc')?[20,10]:[10,20];
    assert.deepEqual(valeurs,sens==='desc'?[...nulles,...nombres]:[...nombres,...nulles]);
  }
});
await test('Blobs : étiquettes, concurrence, préfixes et suppression',async()=>{
  const magasin=creerBlobsMemoire(), k='mois/01';
  assert.equal(await magasin.getWithMetadata(k),null);
  const {etag}=await magasin.set(k,JSON.stringify({n:1}),{onlyIfNew:true,metadata:{version:1}});
  assert.deepEqual(await magasin.getWithMetadata(k,{type:'json'}),{data:{n:1},etag,metadata:{version:1}});
  assert.equal((await magasin.set(k,'{}', {onlyIfNew:true})).modified,false);
  const suite=await magasin.set(k,JSON.stringify({n:2}),{onlyIfMatch:etag});
  assert.equal(suite.modified,true);
  assert.equal((await magasin.set(k,'{}', {onlyIfMatch:etag})).modified,false);
  await magasin.setJSON('autre',{});
  assert.deepEqual((await magasin.list({prefix:'mois/'})).blobs,[{key:k,etag:suite.etag}]);
  assert.equal((await magasin.setJSON(k,{n:3},{onlyIfNew:true})).modified,true);
  assert.equal((await magasin.setJSON(k,{n:4},{onlyIfMatch:etag})).modified,true);
  assert.deepEqual(await magasin.get(k),{n:4});
  await magasin.delete(k);
  assert.equal(await magasin.get(k),null);
});
console.log('CRM banc : '+ok+' ok, '+ko+' ko');
process.exit(ko ? 1 : 0);
