import { createHash } from "node:crypto";
import { creerSeriesCrm } from "../netlify/functions/_crm-series.js";
import { calculerScores, premiereFactureCompte } from "../netlify/functions/_crm-scores.js";
import assert from "node:assert/strict";
import { creerBancCrm } from "./banc/crm-banc.mjs";
import { creerStockCrm } from "../netlify/functions/_crm-stock.js";
import { PLANS_DEFAUT as modeles } from "../netlify/functions/_crm-contenus.js";
import { ajouterJoursOuvres, jourParis } from "../netlify/functions/_crm-calendrier.js";
import { chargesPlans, REGLAGES_PLAN_DEFAUT } from "../netlify/functions/_crm-regles.js";
import { creerHandlerCrm } from "../netlify/functions/crm.js";
import { dateDe, jourIndex } from "../netlify/functions/_crm-ml.js";
import { appliquerPlans, apresActivite, apresOpposition, assigner, chargePersonnes, jourReport, sortirCompte,
  traiter, verifierActivite } from "../netlify/functions/_crm-plans.js";

let ok=0,ko=0;
async function test(nom,essai) {
  try { await essai(); ok++; }
  catch (e) { console.error("Échec",nom,e); ko++; }
}
const jour="2027-03-10", date=jour+"T06:00:00Z", direction="admin@banc.test", commercial="commercial@banc.test";
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const decalage=n=>dateDe(jourIndex(jour)+n);
const etape=(type="appel",nature="suivi",delai=0,condition=null)=>({
  cle:"etape_"+type,delai,type,nature,titre:"Étape fictive",condition,objet:"Pour {pharmacie}",
  script:"{contact} {raisons} {ecarts} {produits}",message:"Bonjour {pharmacie}, {expediteur}",
});
const defaut=(modele,motifs)=>({modele,nom:"Plan fictif "+modele,
  etapes:Object.fromEntries(motifs.split(" ").map(m=>[m,[etape(),etape("whatsapp","offre",2)]]))});
const PLANS_DEFAUT={
  reconquete:defaut("reconquete","silence perdue essai decrochage gamme baisse risque"),
  lancement:defaut("lancement","inscrite_recente inscrite_tiede inscrite_ancienne demarrage a_consolider"),
  developpement:defaut("developpement","potentiel"),
};
PLANS_DEFAUT.lancement.etapes.demarrage=[etape("whatsapp","suivi",1),
  etape("appel","suivi",20,"score_faible"),etape("tache","suivi",5,"score_faible")];
const contenus={PLANS_DEFAUT,EXPEDITEUR:"Entreprise fictive",OBJECTIONS:{}};
const rejet=(promesse,status=400)=>assert.rejects(promesse,{ status });
const ligne=(t,n=0)=>t.crm_plan_inscriptions[n];
const contacter=t=>{
  for (const i of t.crm_plan_inscriptions) if (!i.temoin) i.resultat={...i.resultat,contact_le:jour};
};
const ouverte=(t,n=1)=>t.crm_activites.find(a=>a.statut==="a_faire" && a.origine==="plan" && a.compte_id===id(n));

async function banc(nombre=1,options={}) {
  const b=await creerBancCrm({date,...options}), t=b.tables;
  const u={...b.utilisateurs.admin,role:"admin"};
  const appels={etat:0,pied:0,lien:0,brouillon:0,opposition:0};
  const etat={canaux:[{code:"whatsapp",pret:true}],email:{ouvert:true},reglages:{email:{pied:{raison:"Offre fictive"}}}};
  const derniers=[{le:jour,canal:"visite",origine:"plan",titre:"Visite fictive",resultat_code:"joint",par:"Camille"}];
  const canaux={
    etatCanaux:async()=>{ appels.etat++; return etat; },
    rendre:(texte,variables)=>texte.replace(/\{(\w+)\}/g,(_,k)=>variables[k]),
    lienWhatsapp:(numero,texte)=>numero+" "+texte,
    lienMailto:(adresse,objet,corps)=>{ appels.brouillon++; return [adresse,objet,corps].join("/"); },
    lienOpposition:({adresse})=>{ appels.lien++; return "lien fictif "+adresse; },
    piedEmail:(pied,lien)=>{ appels.pied++; return pied.raison+" "+lien; },
    opposes:async({canal,empreintes=[]})=>({ comptes:new Set((t.crm_oppositions??[]).filter(o=>!o.leve_le &&
      !o.empreinte && ["tous",canal].includes(o.canal)).map(o=>o.compte_id)),empreintes:new Set(t.crm_oppositions.filter(o=>!o.leve_le &&
        o.canal===canal && empreintes.includes(o.empreinte)).map(o=>o.empreinte)) }),
    dejaContactes:async({canal})=>new Set(t.crm_activites.filter(a=>a.canal===canal && a.resultat_code==="envoye").map(a=>a.compte_id)),
    pression:async({comptes})=>new Map(comptes.map(c=>[c,t.crm_activites.filter(a=>a.compte_id===c &&
      a.statut==="fait" && a.resultat_code!=="non_joint").length])),
    derniersContacts:async()=>derniers,MENTION_STOP:"Répondez STOP",
  };
  const deps={...b.deps,invalidationCache:false,modules:{canaux,contenus,scores:{indiceMarche:()=>1,premiereFactureCompte}}};
  const stock=creerStockCrm(deps), maintenant=deps.maintenant;
  stock.enregistrerOpposition=async()=>{ appels.opposition++; throw Error("Écriture interdite"); };
  const req={stock,deps,u,maintenant};
  const api=async(verbe,donnees={},cible={},filtres={},role="admin")=>(await traiter({...req,verbe,u:{...u,role},
    b:{action:"plans."+verbe,donnees,id:cible.id,version:cible.version,filtres}})).donnees;
  if (options.schemaLot===false) return {api};
  t.crm_activites.length=t.crm_contacts.length=0;
  t.crm_comptes=Array.from({length:nombre},(_,n)=>({...t.crm_comptes[0],id:id(n+1),odoo_id:n+1,
    nom:"Pharmacie fictive "+String(n+1).padStart(2,"0"),cip:"29900"+String(n+1).padStart(2,"0"),mobile:"+33600000001",inscrit_le:decalage(-3)}));
  for (const m of t.crm_equipe) m.capacite_jour=10;
  t.crm_modeles.push({id:id(701),nom:"demarrage",actif:true,mesures:{quartiles:[0.1,0.5,0.9],taux_de_base:0.25}},
    {id:id(702),nom:"retours",actif:true,mesures:{table:[
      {plan:"reconquete",effectif:10,positifs:3,motif:"silence",de:31,a:44,attendu:0.3},{plan:"reconquete",effectif:10,positifs:2,motif:"silence",de:45,a:59,attendu:0.2},
      {plan:"lancement",effectif:10,positifs:6,motif:"inscrite_recente",de:0,a:7,attendu:0.6}]}},
    {id:id(703),nom:"gains",actif:true,mesures:{table:[{de:0,a:0.5,source:"modele",effectif:10,frequence:0.3,attendu:0.4,gain:500}]}});
  const score=(n,motif="silence",champs={})=>{
    const plan_conseille=Object.keys(PLANS_DEFAUT).find(k=>PLANS_DEFAUT[k].etapes[motif]);
    const s={compte_id:id(n),date_calcul:jour,plan_conseille,motif_conseille:motif,recence:38,enjeu:700,
      base_mensuelle:1000,modeles:{croissance:{source:"modele"}},raisons:["Appel fictif"],...champs};
    const ancien=t.crm_scores.find(x=>x.compte_id===s.compte_id);
    if (ancien) Object.assign(ancien,s);
    else t.crm_scores.push(s);
    return ancien??s;
  };
  const plan=(code="reconquete",reglages={},etapes=PLANS_DEFAUT[code]?.etapes)=>{
    const p={...PLANS_DEFAUT[code],id:id(6000+t.crm_plans.length),version:1,code,etapes,
      reglages:{...REGLAGES_PLAN_DEFAUT[code],...reglages},etat:"actif",textes_relus_le:date,responsable_email:direction};
    t.crm_plans.push(p);
    return p;
  };
  const ctx={...req,aujourdhui:jour,date:jour,seriesParCompte:new Map(),scoresPrecedents:new Map(),
    parOdoo:new Map(t.crm_comptes.map(c=>[c.odoo_id,c.id])),
    fiches:new Map(t.crm_comptes.map(c=>[c.odoo_id,{etat:"eligible"}])),reglages:{risque:{max_semaine:10}},
    bilan:{effectifs:{}},etat:{scoresPublies:true,fichesOk:true,seriesCompletes:true}};
  const nuit=async historiqueEntrees=>{
    for (const s of t.crm_scores) s.date_calcul=ctx.date;
    const bilan=await appliquerPlans({...ctx,historiqueEntrees,plans:t.crm_plans,oppositions:t.crm_oppositions,equipe:t.crm_equipe,
      scores:new Map(t.crm_scores.map(s=>[s.compte_id,s])),comptes:new Map(t.crm_comptes.map(c=>[c.id,c])),
      modeles:ctx.modeles??Object.fromEntries(t.crm_modeles.map(m=>[m.nom,m]))});
    if (ctx.etat.scoresPublies) ctx.scoresPrecedents=new Map(t.crm_scores.map(s=>[s.compte_id,{...s}]));
    return bilan;
  };
  const finir=async(a,resultat_code,donnees={})=>{
    const fait=await stock.modifier("activites",a.id,a.version,{statut:"fait",resultat_code,realise_at:req.maintenant().toISOString()},u);
    return (await apresActivite({activite:fait,donnees:{resultat_code,...donnees},u},req)).inscription;
  };
  const opposer=canal=>t.crm_oppositions.push({id:id(9000+t.crm_oppositions.length),compte_id:id(1),canal});
  return {t,req,api,nuit,plan,score,ctx,appels,requetes:b.appels,etat,finir,opposer,derniers,canaux};
}

await test("Ancien schéma",async()=>{
  const {api}=await banc(1,{schemaLot:false});
  for (const v of ["synthese","lire","lister","action"])
    assert.deepEqual(await api(v,v==="lire"?{code:"lancement"}:{}),{schema:false});
});

await test("Préparation, aperçu et hypothèses",async()=>{
  const {t,api,score,nuit,plan}=await banc(6);
  score(1);score(2,"silence",{recence:46,enjeu:3000});score(3,"perdue");
  score(4,"potentiel",{enjeu:9000,croissance:0.2,ecart_semblables:3100});
  score(5,"inscrite_recente");score(6,"gamme");
  plan("lancement").etat="preparation";
  const {apercu:a,journal}=await nuit();
  assert.equal(journal,0);
  assert.equal(t.crm_plan_inscriptions.length+t.crm_activites.length,0);
  assert.deepEqual(a.reconquete.hypotheses,{attendu_moyen:0.25,reference_mediane:1000,ecart_median:null});
  assert.equal(a.reconquete.temoins_possibles,2);
  assert.equal(a.reconquete.enjeu_temoins,1400);
  assert.equal(a.developpement.enjeu_temoins,9000);
  assert.deepEqual(a.developpement.hypotheses,{attendu_moyen:0.4,reference_mediane:1000,ecart_median:3100});
  assert.equal(a.lancement.hypotheses.attendu_moyen,0.6);
  assert.equal((await api("lire",{code:"reconquete"})).plan.version,null);
  t.crm_scores.length=0;
  assert.equal((await nuit()).apercu.reconquete.hypotheses.attendu_moyen,null);
});

await test("Démarrage, manques, relecture, pause et reprise",async()=>{
  const {t,api,score}=await banc();
  const code="reconquete";
  t.crm_equipe.forEach(m=>m.capacite_jour=null);
  t.crm_reglages[0].moteur={suspendu:true};
  await assert.rejects(api("demarrer",{code}),e=>e.status===400 && ["responsable","relus","comparaison","répartition","suspendu"].every(m=>e.message.includes(m)));
  await rejet(api("enregistrer",{code,responsable_email:"inconnu@banc.test"}));
  let p=await api("enregistrer",{code,responsable_email:direction,relus:true});
  assert.equal(p.textes_relus_par,direction);
  p=await api("enregistrer",{code,etapes:p.etapes},p);
  assert.equal(p.textes_relus_le,null);
  p=await api("enregistrer",{code,relus:true},p);
  t.crm_reglages[0].moteur={suspendu:false};
  t.crm_equipe[0].capacite_jour=1;
  await rejet(api("demarrer",{code,temoin_pct:0},p),409);
  score(1);
  p=await api("demarrer",{code,temoin_pct:5},p);
  assert.equal(p.etat,"actif");
  assert.equal(t.crm_plan_inscriptions.length,0);
  await rejet(api("enregistrer",{code,etapes:p.etapes},p));
  p=await api("mettre_en_pause",{code},p);
  assert.equal(p.etat,"en_pause");
  assert.equal((await api("demarrer",{code,temoin_pct:0},p)).etat,"actif");
});

await test("Validation des textes et duplication",async()=>{
  const {api}=await banc();
  const code="reconquete";
  for (const type of ["email","whatsapp"]) {
    const e=etape(type);
    await assert.rejects(api("enregistrer",{code,etapes:{silence:[{...e,message:"Bonjour"}]}}),
      {status:400,message:"Le message doit dire qui écrit : gardez {expediteur}."});
    for (const [cle,texte] of [["objet","{raisons}"],["message","{expediteur} {produits}"],["script","}"],["script","{inconnue}"]])
      await rejet(api("enregistrer",{code,etapes:{silence:[{...e,[cle]:texte}]}}));
  }
  const p=await api("dupliquer",{code,motif:"perdue",nouveau_code:"libre_1",nom:"Plan fictif"});
  assert.equal(p.modele,"libre");
  assert.deepEqual(p.etapes.manuel,PLANS_DEFAUT.reconquete.etapes.perdue);
});

await test("Guide interne de revue arrondi en français",async()=>{
  const {t,plan,score,nuit}=await banc();
  plan("developpement");
  score(1,"potentiel",{ecart_detail:[{famille:"ensemble",ecart:1234.56},{famille:"fond",ecart:9.12}]});
  await nuit();
  assert.match(ouverte(t).script,/Achats courants : 1\s235 €\nFond de rayon : 9 €/);
});

await test("Sources figées, plafonds, ordre et journal",async()=>{
  const {t,plan,score,nuit}=await banc(9);
  plan();plan("lancement");plan("developpement",{taille_max:1});
  score(1);score(2,"silence",{recence:47});score(3,"inscrite_recente");
  score(4,"potentiel",{croissance:0.4,enjeu:10});score(5,"potentiel",{croissance:0.3});
  score(6,"demarrage",{anciennete:10});score(7,"demarrage",{anciennete:25,demarrage:0.4});
  score(8,"baisse");score(9,"silence",{exclusion:"bloquee"});
  const avant=t.crm_journal.length;
  const r=await nuit();
  assert.equal(r.journal,t.crm_journal.length-avant);
  assert.equal(r.entrees,7);
  assert.deepEqual(t.crm_plan_inscriptions.sort((a,b)=>a.compte_id.localeCompare(b.compte_id)).map(i=>i.attendu??null),[0.3,0.2,0.6,0.4,0.25,0.4,null]);
  assert.equal(ligne(t,2).reference??null,null);
  assert.equal(ouverte(t).auteur_email,direction);
  assert.equal((await nuit()).journal,0);
});

for (const [age,note,rang,appel] of [[10,null,0,false],[20,null,0,false],[21,null,2,false],[25,0.4,0,true],[25,0.5,2,false],[25,0.8,2,false],[65,0.1,null,false]]) {
  await test("Démarrage J"+age+" score "+note,async()=>{
    const {t,plan,score,nuit,finir}=await banc();
    plan("lancement");score(1,"demarrage",{anciennete:age,demarrage:note});
    await nuit();
    if (rang===null) return assert.equal(ligne(t),undefined);
    assert.deepEqual(ligne(t).sequence.map(e=>e.type),["appel","tache"]);
    assert.equal(ligne(t).rang,rang);
    assert.equal(!!ouverte(t),appel);
    if (appel) {
      assert.equal(ouverte(t).echeance,jour+"T08:00:00.000Z");
      await finir(ouverte(t),"joint");
      assert.equal(ouverte(t).echeance,decalage(1)+"T08:00:00.000Z");
    }
  });
}


await test("Tirage reproductible et exceptions, plafond risque",async()=>{
  async function tirer() {
    const {plan,score,nuit,t}=await banc(90);
    plan("reconquete",{temoin_pct:20});
    for(let n=1;n<=90;n++) score(n,n<=40?"silence":n<=60?"perdue":n<=75?"risque":"baisse",{enjeu:n>75?3000:100});
    await nuit();
    assert.equal(t.crm_plan_inscriptions.filter(i=>i.motif==="risque").length,10);
    const temoins=t.crm_plan_inscriptions.filter(i=>i.temoin);
    assert.ok(temoins.length);
    assert.ok(temoins.every(i=>i.motif!=="perdue" && i.enjeu<3000 && !t.crm_activites.some(a=>a.inscription_id===i.id)));
    return temoins.map(i=>i.compte_id);
  }
  assert.deepEqual(await tirer(),await tirer());
});

await test("Assignation, territoire, charge, ordre et responsable inactif",async()=>{
  const {t,plan,score,nuit}=await banc();
  const p=plan(), c=t.crm_comptes[0], equipe=t.crm_equipe;
  score(1);
  c.commercial_odoo_email=direction;
  assert.equal(assigner(c,p,equipe),commercial);
  c.commercial_email=null;
  assert.equal(assigner(c,p,equipe),direction);
  c.commercial_odoo_email=null;
  assert.equal(assigner(c,p,equipe),commercial);
  const a={...equipe.find(m=>m.email===commercial),email:"a@banc.test"};
  assert.equal(assigner(c,p,[...equipe,a]),a.email);
  assert.equal(assigner(c,p,[...equipe,{...a,charge:2}]),commercial);
  assert.equal(assigner({...c,departement:"95"},p,equipe),direction);
  equipe.find(m=>m.email===direction).actif=false;
  assert.ok((await nuit()).signalements.includes("sans_responsable"));
  assert.equal(t.crm_plan_inscriptions.length,0);
});

await test("Capacité, glissement et priorité des suites avant les premières actions",async()=>{
  const {t,req,plan,score,nuit,api}=await banc(5);
  const p=plan("reconquete",{horizon_planification:2});
  const m=t.crm_equipe.find(m=>m.email===commercial);
  score(1,"perdue",{enjeu:8000}); score(2);score(3,"silence",{enjeu:900});
  for (const capacite of [null,0]) {
    for (const membre of t.crm_equipe) membre.capacite_jour=capacite;
    await nuit();
    assert.equal(t.crm_activites.length,0);
  }
  m.capacite_jour=1;
  await nuit();
  assert.equal(ouverte(t,3).echeance.slice(0,10),jour);
  assert.equal(ouverte(t,2).echeance.slice(0,10),decalage(1));
  assert.equal(ouverte(t),undefined);
  assert.equal((await api("lister")).lignes.find(i=>i.compte_id===id(1)).date_estimee,decalage(6));
  Object.assign(ouverte(t,3),{statut:"fait",resultat_code:"joint",realise_at:decalage(-5)+"T12:00:00Z"});
  score(4,"silence",{enjeu:10000});
  t.crm_activites.push({id:id(301),origine:"promotion",assigne_email:commercial,echeance:jour+"T12:00:00Z",statut:"fait"});
  assert.equal((await chargePersonnes({stock:req.stock,du:jour,au:jour})).get(commercial).get(jour),2);
  m.capacite_jour=3;
  p.reglages.horizon_planification=1;
  await nuit();
  assert.equal(ouverte(t,3).rang_plan,1);
  assert.equal(ouverte(t,4),undefined);
});

for (const [type,nature,pret,ouvert,adresse,refus,canal] of [
  ["whatsapp","suivi",true,true,true,null,"whatsapp"],["whatsapp","suivi",false,true,true,null,"whatsapp"],
  ["whatsapp","offre",false,true,true,null,"email"],["whatsapp","offre",false,true,false,null,"telephone"],
  ["whatsapp","offre",false,false,true,null,"telephone"],["whatsapp","offre",true,true,true,null,"whatsapp"],
  ["email","offre",true,false,true,null,"telephone"],["email","offre",true,true,true,null,"email"],
  ["email","suivi",true,false,true,null,"email"],["appel","suivi",true,true,true,"telephone",false],
  ["visite","suivi",true,true,true,"visite",false],["tache","suivi",true,true,true,null,null],
]) await test("Canal "+[type,nature,pret,ouvert,adresse,refus,canal].join("/"),async()=>{
  const {t,plan,score,nuit,etat,appels,api,opposer,derniers}=await banc();
  etat.canaux[0].pret=pret;etat.email.ouvert=ouvert;
  if (!adresse) t.crm_comptes[0].email=null;
  if (refus) opposer(refus);
  plan("reconquete",{},{silence:[etape(type,nature)]});score(1);
  await nuit();
  assert.equal(appels.etat,1);
  const a=ouverte(t);
  if (canal===false) {
    assert.equal(a,undefined);
    return assert.equal(ligne(t).rang,1);
  }
  assert.equal(a.canal??null,canal);
  assert.ok(!a.message.includes("{"));
  assert.equal(a.lien_mailto,undefined);
  const d=await api("action",{},a);
  assert.deepEqual(d.derniers_contacts,derniers);
  if (type===canal) assert.equal(d.repli,null);
  if (canal==="whatsapp") {
    assert.equal(a.type,"tache");
    assert.ok(d.lien_whatsapp.includes("Répondez STOP"));
  }
  if (canal==="email") {
    assert.equal(d.activite.objet,"Pour Pharmacie fictive 01");
    assert.ok(d.lien_mailto.includes(d.activite.objet));
    assert.equal(appels.brouillon,1);
    assert.equal(appels.lien,nature==="offre"?1:0);
    assert.equal(appels.pied,appels.lien);
    assert.equal(d.lien_mailto.includes("lien fictif"),nature==="offre");
  }
  const lecture=await api("action",{},a,{},"lecture");
  for (const cle of ["mobile","lien_mailto","lien_whatsapp"]) assert.ok(!JSON.stringify(lecture).includes('"'+cle+'"'));
});

await test("Repli recalculé dans l'ordre et causes disparues",async()=>{
  const {t,plan,score,nuit,api,etat,opposer}=await banc();
  plan("reconquete",{},{silence:[etape("whatsapp","offre")]});score(1);
  etat.canaux[0].pret=etat.email.ouvert=false;
  await nuit();
  const a=ouverte(t),c=t.crm_comptes[0],mobile=c.mobile,adresse=c.email;
  const verifier=async raison=>assert.deepEqual((await api("action",{},a)).repli,{de:"whatsapp",raison});
  c.mobile=c.email=null;opposer("whatsapp");opposer("email");
  await verifier("aucun_mobile");
  c.mobile=mobile;await verifier("opposition_whatsapp");
  t.crm_oppositions.shift();await verifier("whatsapp_non_pret");
  etat.canaux[0].pret=true;await verifier("aucune_adresse");
  c.email=adresse;await verifier("opposition_email");
  t.crm_oppositions.length=0;await verifier("verrou_ferme");
  etat.email.ouvert=true;await verifier(null);
});

await test("STOP seulement au premier message et pression sans blocage",async()=>{
  const {t,plan,score,nuit,finir,canaux}=await banc();
  for(let n=0;n<2;n++) t.crm_activites.push({id:id(800+n),statut:"fait",origine:"promotion",canal:"visite",compte_id:id(1)});
  plan("reconquete",{},{silence:[etape("whatsapp"),{...etape("whatsapp"),cle:"deuxieme"}]});
  score(1);await nuit();
  assert.equal(ouverte(t).echeance.slice(0,10),jour);
  assert.match(ouverte(t).message,/STOP/);
  await finir(ouverte(t),"envoye");
  assert.doesNotMatch(ouverte(t).message,/STOP/);
  assert.equal((await canaux.pression({comptes:[id(1)]})).get(id(1)),3);
});

for (const resultat of ["joint","sans_suite","envoye","interesse","commande","non_joint","rappeler","refus","refus avec opposition"]) {
  await test("Résultat "+resultat,async()=>{
    const {t,req,plan,score,nuit,finir,ctx,appels}=await banc();
    plan("reconquete",{},{silence:[etape(resultat==="envoye"?"email":"appel"),etape("tache","suivi",2)]});
    score(1);await nuit();
    const a=ouverte(t);
    if (["non_joint","rappeler"].includes(resultat)) {
      for (let tentative=1;tentative<=(resultat==="non_joint"?2:1);tentative++) {
        Object.assign(a,{tentative,resultat_code:resultat});
        await apresActivite({activite:a,donnees:{resultat_code:resultat},u:req.u},req);
        assert.equal(ligne(t).rang,0);
        assert.equal(ligne(t).resultat.contact_le,undefined);
        assert.equal(t.crm_activites.length,1);
      }
      if (resultat==="rappeler") return;
    }
    const refus=resultat.startsWith("refus");
    const i=await finir(a,refus?"refus":resultat,{ne_plus_contacter:resultat.includes("avec")});
    assert.equal(i.resultat.contact_le,jour);
    if (refus) {
      assert.equal(i.motif_sortie,"refus");
      assert.equal(appels.opposition,0);
      assert.equal((await nuit()).entrees,0);
      return;
    }
    assert.equal(i.rang,1);
    if (resultat==="commande") {
      assert.equal(i.resultat.attente_jusqua,decalage(14));
      assert.equal(ouverte(t),undefined);
      ctx.aujourdhui=decalage(13);await nuit();assert.equal(ouverte(t),undefined);
      ctx.aujourdhui=decalage(14);await nuit();
    }
    assert.equal(ouverte(t).echeance.slice(0,10),decalage(resultat==="commande"?14:resultat==="interesse"?1:2));
  });
}


await test("Inscription manuelle et chaque raison de refus",async()=>{
  const {t,plan,score,api}=await banc(9);
  const code="reconquete",p=plan();
  await rejet(api("inscrire",{code,comptes:Array(101).fill(id(1))}));
  p.etat="en_pause";
  await rejet(api("inscrire",{code,comptes:[id(1)]}),409);
  p.etat="actif";
  await api("inscrire",{code,comptes:[id(1)]});
  t.crm_comptes[1].odoo_id=null;
  score(3,"silence",{exclusion:"bloquee"});score(4,"silence",{exclusion:"disparue"});
  t.crm_comptes[4].departement="69";
  t.crm_oppositions.push({compte_id:id(6),canal:"tous"});
  t.crm_comptes[6].archive=true;
  score(9);
  const r=await api("inscrire",{code,comptes:[1,2,3,4,5,6,7,10,9].map(id),motif:"silence"});
  assert.deepEqual(r.ignorees.map(i=>i.raison),["deja_inscrite","non_reliee","bloquee","disparue","hors_territoire","opposition","archive","introuvable"]);
  assert.equal(r.inscrites[0].attendu,0.3);
  assert.equal(r.inscrites[0].source,"manuel");
  assert.equal(r.inscrites[0].temoin,false);
});

await test("Suspendre, reprendre, contrôler, sortir, blocages nominatifs",async()=>{
  const {t,plan,score,nuit,api}=await banc();
  const p=plan("lancement"); score(1,"inscrite_recente");await nuit();
  const i=ligne(t),a=ouverte(t);
  await rejet(api("reprendre",{},i),409);
  await api("suspendre",{},i);
  assert.equal(a.statut,"annule");assert.equal(i.rang,0);
  await rejet(api("suspendre",{},i),409);
  p.etat="en_pause";
  await rejet(api("reprendre",{},i),409);
  p.etat="actif";
  await api("reprendre",{},i);
  assert.equal(ouverte(t),undefined);
  await nuit();
  assert.notEqual(ouverte(t).id,a.id);
  const r=await api("controler",{cle:"logiciel",fait:true},i);
  assert.equal(r.controle.logiciel.par,direction);
  assert.deepEqual(i.controle,r.controle);
  assert.equal(i.resultat?.controle,undefined);
  assert.ok((await api("action",{},ouverte(t))).inscription.controle.logiciel.fait);
  const manques=(await api("synthese")).plans.find(p=>p.code==="lancement").blocages;
  assert.deepEqual(manques.map(b=>b.code),["tournee","compte_site"]);
  assert.equal(manques[0].compte_nom,t.crm_comptes[0].nom);
  await api("sortir",{motif_sortie:"manuel"},i);
  await rejet(api("suspendre",{},i),409);
  assert.equal(i.statut,"sorti");
});

await test("Transfert par lots de 50, groupes de dix",async()=>{
  const {t,plan,score,nuit,api,req}=await banc(120);
  plan();for(let n=1;n<=120;n++) score(n);
  await nuit();
  const avancer=req.stock.avancerInscription;
  let simultanes=0,max=0;
  req.stock.avancerInscription=async(...args)=>{
    max=Math.max(max,++simultanes);
    try { return await avancer(...args); } finally { simultanes--; }
  };
  let actions=0;
  for (const restantes of [70,20,0]) {
    const r=await api("transferer",{de:commercial,vers:direction});
    actions+=r.activites;
    assert.equal(r.restantes,restantes);
    assert.equal(r.inscriptions,restantes?50:20);
  }
  assert.equal(max,10);
  assert.equal(actions,t.crm_activites.length);
  assert.ok(t.crm_activites.every(a=>a.assigne_email===direction));
});

for (const origine of ["plan","promotion"]) await test("Revérification "+origine,async()=>{
  const {t,plan,score,nuit,api,opposer,req}=await banc();
  plan();const s=score(1);await nuit();
  const a=ouverte(t), c=t.crm_comptes[0];
  if (origine==="promotion") {
    a.origine=origine;a.inscription_id=null;
    a.message_id=id(302);
    t.crm_messages.push({id:a.message_id,promotion_id:id(303)});
    t.crm_promotions.push({id:id(303),nom:"Promotion fictive"});
    assert.equal((await api("action",{},a)).promotion.nom,"Promotion fictive");
  }
  assert.ok((await verifierActivite(a,req)).ok);
  for (const cas of ["telephone","tous","archive","hors_cible","bloquee"]) {
    if (cas==="telephone" || cas==="tous") opposer(cas);
    if (cas==="archive") c.archive=true;
    if (cas==="hors_cible") c.statut=cas;
    if (cas==="bloquee") s.exclusion=cas;
    const d=await api("action",{},a);
    assert.deepEqual(d.verification,await verifierActivite(a,req));
    assert.equal(d.interdit.code,({telephone:"opposition_canal",tous:"opposition_compte",archive:"archivee",
      hors_cible:"archivee",bloquee:"bloquee"})[cas]);
    assert.equal(d.verification.ok,false);
    assert.equal(d.verification.texte,t.crm_oppositions.length?"Cette pharmacie a refusé ce canal : message non envoyé.":"Cette pharmacie n'est plus à contacter.");
    assert.deepEqual(d.resultats,["sans_suite"]);
    c.archive=false;c.statut="client";t.crm_oppositions.length=0;
  }
});

await test("Opposition ciblée, puis générale, rejouée, promotion intacte",async()=>{
  const {t,plan,score,nuit,req}=await banc();
  plan(); score(1);await nuit();
  const a=ouverte(t),promo={...a,id:id(421),origine:"promotion",inscription_id:null};
  t.crm_activites.push(promo);
  for(const canal of ["telephone","telephone","tous","tous"]) {
    await apresOpposition({compte_id:id(1),canal},req);
    assert.equal(ligne(t).rang,1);
    assert.equal(a.statut,"annule");
    assert.equal(promo.statut,"a_faire");
  }
  assert.equal(ligne(t).motif_sortie,"opposition");
});

await test("Sorties concordantes, archivage, fusion, opposition et retour sans repos",async()=>{
  const {t,ctx,plan,score,nuit,opposer,req}=await banc(6);
  plan();for(let n=1;n<=6;n++) score(n);
  await nuit();
  opposer("tous");t.crm_comptes[1].archive=true;
  await sortirCompte({compte_id:id(3),motif_sortie:"fusion"},req);
  for (const [n,exclusion] of [[4,"bloquee"],[5,"disparue"],[6,"hors_territoire"]]) score(n,"silence",{exclusion});
  ctx.fiches.get(4).etat="bloquee";
  ctx.fiches.get(5).etat="disparue";
  assert.equal((await nuit()).sorties,2);
  ctx.fiches.get(4).confirme=ctx.fiches.get(5).confirme=true;
  ctx.scoresPrecedents.set(id(6),{exclusion:"hors_territoire"});
  await nuit();
  assert.deepEqual(t.crm_plan_inscriptions.map(i=>i.motif_sortie),["opposition","archive","fusion","bloquee","ineligible","ineligible"]);
  score(4,"silence",{exclusion:null});ctx.fiches.get(4).etat="eligible";
  assert.equal((await nuit()).entrees,1);
});

await test("Garde des sorties en masse",async()=>{
  const {ctx,plan,score,nuit}=await banc(11);
  plan();for(let n=1;n<=11;n++)score(n);
  await nuit();
  for(let n=1;n<=11;n++) Object.assign(ctx.fiches.get(n),{etat:"bloquee",confirme:true});
  const r=await nuit();
  assert.ok(r.signalements.includes("sorties_en_masse"));assert.equal(r.sorties,0);
});

await test("Priorité entre plans conditionnée à la place disponible",async()=>{
  const {t,plan,score,nuit}=await banc();
  plan("developpement");score(1,"potentiel");await nuit();
  const i=ligne(t),a=ouverte(t);
  score(1);const p=plan("reconquete",{taille_max:0});
  assert.equal((await nuit()).sorties,0);
  p.reglages.taille_max=1;
  const r=await nuit();
  assert.equal(i.motif_sortie,"plan_prioritaire");assert.equal(a.statut,"annule");
  assert.equal(r.entrees,1);assert.equal(r.sorties,1);
  assert.equal(ligne(t,1).plan,"reconquete");
});

for(const motif of ["silence","perdue","essai","manuel","risque","decrochage","baisse","gamme","inscrite_recente","demarrage","a_consolider","potentiel"])
  await test("Jugement "+motif+" aux dates, témoins compris",async()=>{
    const {t,ctx,plan,score,nuit,api}=await banc(2);
    const code=Object.keys(PLANS_DEFAUT).find(k=>PLANS_DEFAUT[k].etapes[motif])??"libre";
    const p=plan(code,{},motif==="manuel"?{manuel:[etape()]}:undefined);
    if (motif==="manuel") p.modele="libre";
    const n=({risque:45,decrochage:30,baisse:30,gamme:30,demarrage:90,a_consolider:30,potentiel:60})[motif]??5;
    for (const k of [1,2]) {
      score(k,motif,{anciennete:0,gammes:["fond"],modeles:{enjeu:{valeur:1000}}});
      ctx.fiches.get(k).premiere_facture=motif==="demarrage"?jour:null;
      ctx.seriesParCompte.set(id(k),Array.from({length:6},(_,j)=>[jourIndex(jour)+n-6+j,600,600,0,0,600,1,0]));
    }
    if (motif==="manuel") await api("inscrire",{code,comptes:[id(1),id(2)]});
    await nuit();
    if(motif!=="perdue") ligne(t,1).temoin=true;
    contacter(t);
    if (n>5) {
      ctx.date=ctx.aujourdhui=decalage(n-1);
      assert.equal((await nuit()).sorties,0);
    }
    ctx.date=ctx.aujourdhui=decalage(n);
    assert.equal((await nuit()).sorties,2);
    for(const i of t.crm_plan_inscriptions) {
      assert.equal(i.statut,"reussi");
      assert.equal(i.resultat.critere,motif);
      if (n>5) assert.equal(i.resultat.juge_le,decalage(n));
    }
  });

await test("Seconde échéance, comparaison et résultat sans effet",async()=>{
  const {t,ctx,plan,score,nuit,api}=await banc(3);
  plan();
  for (let k=1;k<=3;k++)score(k,"baisse");
  await nuit();
  for (const i of t.crm_plan_inscriptions) i.attendu=0.25;
  ligne(t,2).temoin=true;
  contacter(t);
  ctx.date=ctx.aujourdhui=decalage(30);
  assert.equal((await nuit()).sorties,0);
  ctx.seriesParCompte.set(id(1),[[jourIndex(jour)+58,900,900,0,0,900,1,0]]);
  ctx.date=ctx.aujourdhui=decalage(60);
  await nuit();
  assert.equal(ligne(t,1).statut,"sans_effet");
  const p=(await api("synthese")).plans[0].mesure;
  assert.deepEqual([p.observees,p.attendu,p.ecart],[1,0.5,0.5]);
  assert.equal(p.fourchette,1.645*Math.sqrt(0.375));
  assert.ok(p.comparaison.indicatif && p.comparaison.non_concluant);
});


await test("Aperçu de la dernière nuit terminée, replis, activité et tri à 36 mois",async()=>{
  const {t,plan,score,nuit,api,etat}=await banc(4);
  plan();score(1);
  for(const n of [2,3,4]) {
    score(n,"a_trier");
    t.crm_comptes[n-1].inscrit_le=n===2?"2024-04-10":"2024-03-10";
  }
  t.crm_activites.push({id:id(788),compte_id:id(4),statut:"fait",realise_at:date});
  const bilan={plans:await nuit()};
  for (const [mode,statut,j] of [["nuit","termine",1],["envoi","termine",2],["nuit","echec",3]])
    t.crm_moteur_passages.push({id:id(770+j),mode,statut,debut:decalage(j),bilan:j===1?bilan:{}});
  const lire=async()=>(await api("synthese")).plans[0];
  assert.ok(!Object.hasOwn(bilan.plans.apercu.reconquete,"jours_pour_ecouler"));
  assert.deepEqual((await lire()).apercu,{...bilan.plans.apercu.reconquete,jours_pour_ecouler:1});
  assert.deepEqual((await lire()).replis,[]);
  etat.canaux[0].pret=false;
  assert.deepEqual((await lire()).replis,[{de:"whatsapp",vers:"email",raison:"whatsapp_non_pret"}]);
  etat.email.ouvert=false;
  assert.deepEqual((await lire()).replis,[{de:"whatsapp",vers:"appel",raison:"whatsapp_non_pret"}]);
  etat.canaux[0].pret=true;
  assert.deepEqual((await lire()).replis,[]);
  t.crm_plans[0].etapes={silence:[etape("email","offre"),etape("whatsapp","suivi")]};
  assert.deepEqual((await lire()).replis,[{de:"email",vers:"appel",raison:"verrou_ferme"}]);
  const liste=await api("lister",{},{},{volet:"a_retenir"});
  assert.equal(liste.lignes[0].activite_id,ouverte(t).id);
  assert.equal(liste.lignes[0].attendu,0.3);
  const tri=await api("lister",{},{},{volet:"a_trier"});
  assert.deepEqual(tri.lignes.map(i=>i.a_archiver),[false,true,false]);
  assert.ok(tri.lignes.every(i=>i.id===null));
});

await test("Condition de visite avec ou sans réglage, témoin daté",async()=>{
  const {t,plan,score,nuit,api}=await banc(3);
  const sequence=[etape("visite","suivi",0,"enjeu_visite")];
  plan("reconquete",{},{silence:sequence});
  plan("lancement",{},{inscrite_recente:sequence});
  score(1,"silence",{enjeu:3000});score(2);score(3,"inscrite_recente",{enjeu:9000});
  await nuit();
  assert.equal(ouverte(t).canal,"visite");
  assert.equal(t.crm_activites.length,1);
  ligne(t).temoin=true;
  assert.equal((await api("action",{},ouverte(t))).inscription.fin,decalage(60));
});

for (const garde of ["suspendu","coupeCircuit","seriesEnRetard","scoresPublies"]) await test("Progression seule "+garde,async()=>{
  const {t,plan,score,nuit,ctx}=await banc(2);
  plan();score(1);await nuit();
  Object.assign(ouverte(t),{statut:"fait",realise_at:date,resultat_code:"joint"});
  ctx.etat[garde]=garde!=="scoresPublies";
  score(2);ctx.scoresPrecedents.set(id(1),t.crm_scores[0]);
  const r=await nuit();
  assert.equal(r.entrees+r.sorties,0);
  assert.equal(ouverte(t).rang_plan,1);
});

await test("Dix jours d'arrêt, puis samedi à lundi à 9 h de Paris",async()=>{
  const {t,plan,score,nuit,ctx,req,finir}=await banc(3);
  plan("reconquete",{},{silence:[etape(),etape("tache","suivi",1)]});
  plan("lancement");score(1);await nuit();
  Object.assign(ouverte(t),{statut:"fait",realise_at:date,resultat_code:"joint"});
  score(2);score(3,"demarrage",{anciennete:25,demarrage:0.2});
  const m=t.crm_equipe.find(x=>x.email===commercial);
  for (const membre of t.crm_equipe) membre.capacite_jour=0;
  await nuit();
  m.capacite_jour=10;
  ctx.aujourdhui=decalage(10);
  await nuit();
  for (const n of [1,2,3]) assert.equal(ouverte(t,n).echeance,"2027-03-22T08:00:00.000Z");
  req.maintenant=()=>new Date("2027-03-20T11:00:00Z");
  await finir(ouverte(t,2),"joint");
  assert.equal(ouverte(t,2).echeance,"2027-03-22T08:00:00.000Z");
});

await test("Reprise après chaque écriture, y compris sortie et changement de plan",async()=>{
  async function passage(coupure) {
    const {t,plan,nuit,score,req}=await banc(4);
    plan("developpement");score(1,"potentiel");score(2,"potentiel");await nuit();
    plan();score(1);t.crm_comptes[1].archive=true;score(3);score(4);
    let compteur=0;
    for (const cle of ["entrerEnPlan","avancerInscription"]) {
      const origine=req.stock[cle];
      req.stock[cle]=async(...args)=>{
        const r=await origine(...args);
        if (++compteur===coupure) throw Error("Interruption simulée");
        return r;
      };
    }
    if (coupure) await assert.rejects(nuit(),/Interruption simulée/);
    await nuit();
    assert.equal((await nuit()).journal,0);
    const etat=[t.crm_plan_inscriptions.map(i=>[i.compte_id,i.plan,i.statut,i.rang,i.version,i.motif_sortie]),
      t.crm_activites.map(a=>[a.compte_id,a.rang_plan,a.statut,a.version,a.echeance])];
    return {compteur,etat};
  }
  const reference=await passage();
  for (let n=1;n<=reference.compteur;n++) assert.deepEqual((await passage(n)).etat,reference.etat);
});

await test("Deux nuits concurrentes et clôture en concurrence avec F5",async()=>{
  const {t,plan,score,nuit,req}=await banc();
  plan();score(1);
  await Promise.all([nuit(),nuit()]);
  assert.equal(t.crm_activites.length,1);
  const a=ouverte(t);
  Object.assign(a,{statut:"fait",realise_at:date,resultat_code:"joint"});
  const avancer=req.stock.avancerInscription;
  let conflit=false;
  req.stock.avancerInscription=async(...args)=>{
    if (args[5]==="plans.moteur") {
      await apresActivite({activite:a,donnees:{resultat_code:"joint"},u:req.u},req);
      try { return await avancer(...args); } catch (e) { conflit=e.status===409;throw e; }
    }
    return avancer(...args);
  };
  await nuit();
  assert.ok(conflit);
  assert.equal(t.crm_activites.length,2);
  assert.equal(ligne(t).rang,1);
});

await test("1 200 entrées et progressions, six paquets de 200 et seconde page",async()=>{
  const {t,req,plan,score,nuit}=await banc(1200);
  const lots=[],entrer=req.stock.entrerEnPlan;
  req.stock.entrerEnPlan=(l,...args)=>{lots.push(l.length);return entrer(l,...args);};
  plan("reconquete",{},{silence:[etape()]});
  for(let n=1;n<=1200;n++)score(n);
  const m=t.crm_equipe.find(x=>x.email===commercial);
  for (const membre of t.crm_equipe) membre.capacite_jour=0;
  assert.equal((await nuit()).entrees,1200);
  assert.deepEqual(lots,[200,200,200,200,200,200]);
  m.capacite_jour=300;
  const r=await nuit();
  assert.equal(r.planifiees,1200);
  assert.equal(r.journal,2400);
  assert.ok(r.signalements.includes("journal_lourd"));
  assert.equal(new Set(t.crm_activites.map(a=>a.compte_id)).size,1200);
  t.crm_comptes[1199].archive=true;
  assert.equal((await nuit()).sorties,1);
  assert.equal(ouverte(t,1200),undefined);
});


await test("Inscrite sans compte dans l’aperçu puis première facture et démarrage sans repos",async()=>{
  const {t,ctx,score,plan,nuit}=await banc();
  ctx.fiches.set(2,{etat:"eligible",inscrit_le:decalage(-3),departement:"75",commercial_odoo_email:null});
  ctx.fiches.set(3,{...ctx.fiches.get(2),departement:"13"});
  ctx.bilan.effectifs.inscrites={inscrite_recente:1};
  const a=(await nuit()).apercu.lancement;
  assert.equal(a.pharmacies.inscrite_recente,1);
  assert.deepEqual(a.sans_compte,{inscrite_recente:1});
  assert.equal(a.charge.find(m=>m.email===commercial).actions,2);
  assert.equal(a.hypotheses.attendu_moyen,0.6);
  assert.equal(a.temoins_possibles,1);
  assert.equal(t.crm_comptes.length,1);
  plan("lancement");score(1,"inscrite_recente");await nuit();
  contacter(t);
  ctx.date=ctx.aujourdhui=decalage(5);
  ctx.fiches.get(1).premiere_facture=decalage(4);
  score(1,"demarrage");
  const r=await nuit();
  assert.equal(r.sorties,1);assert.equal(r.entrees,1);
  assert.equal(ligne(t).statut,"reussi");
  assert.equal(ligne(t,1).motif,"demarrage");
});

await test("Plafond global des sept dernières valeurs comptées et issue après deux refus",async()=>{
  const {gardeEntrees}=await import("../netlify/functions/_crm-ml.js");
  const entrees=Object.freeze([100,100,10,null,11,12,null,13,14,15,16,null]);
  const recentes=[11,12,13,14,null,15,16,17];
  assert.deepEqual(gardeEntrees({entrees:[...Array(22).fill(90),...recentes]},43),{plafond:42,refus:true});
  assert.deepEqual(gardeEntrees({entrees:[90,...Array(24).fill(null),...recentes.slice(1)]},100),
    {plafond:Infinity,refus:false});
  assert.deepEqual(gardeEntrees({entrees},39),{plafond:39,refus:false});
  assert.deepEqual(gardeEntrees({entrees,refus_entrees:1},40),{plafond:39,refus:true});
  assert.deepEqual(gardeEntrees({entrees,refus_entrees:2},40),{plafond:39,refus:false});
  assert.deepEqual(gardeEntrees({entrees:entrees.slice(3)},100),{plafond:Infinity,refus:false});
});

await test("Sans historique ou après deux refus, les passages ne bloquent aucune entrée",async()=>{
  for(const historique of [undefined,{entrees:Array(7).fill(0),refus_entrees:2}]) {
    const {t,plan,score,nuit,requetes}=await banc(31);
    plan();
    for(let n=1;n<=31;n++) score(n);
    t.crm_plan_inscriptions.push({plan:"reconquete",source:"moteur",statut:"sorti"});
    for(let n=1;n<=7;n++) t.crm_moteur_passages.push({mode:"nuit",statut:"termine",debut:decalage(-n),bilan:{}});
    const r=await nuit(historique);
    assert.equal(r.entrees,31);
    assert.ok(!r.signalements.includes("entrees_en_masse"));
    assert.ok(!requetes.some(a=>a.url.includes("moteur_passages")));
  }
});

await test("Garde des entrées au huitième passage, hors territoire et hors cible",async()=>{
  const {t,plan,score,nuit}=await banc(33);
  plan("developpement");score(3,"potentiel");await nuit();
  const ancienne=ligne(t);
  for(let n=1;n<=33;n++) score(n);
  t.crm_comptes[0].departement="69";
  t.crm_comptes[1].statut="hors_cible";
  plan();
  t.crm_plan_inscriptions.push({id:id(890),plan:"reconquete",source:"moteur",statut:"sorti"});
  const r=await nuit({entrees:Array(7).fill(5),refus_entrees:0});
  assert.equal(r.entrees,0);
  assert.ok(r.signalements.includes("entrees_en_masse"));
  assert.equal(r.apercu.reconquete.pharmacies.silence,31);
  assert.equal(r.sorties,0);
  const deuxieme=await nuit({entrees:[...Array(7).fill(5),null],refus_entrees:1});
  assert.equal(deuxieme.sorties,0);
  assert.equal(deuxieme.entrees,0);
  const issue=await nuit({entrees:[...Array(7).fill(5),null,null],refus_entrees:2});
  assert.equal(issue.entrees,31);
  assert.equal(issue.sorties,1);
  assert.equal(ancienne.motif_sortie,"plan_prioritaire");
  assert.ok(!issue.signalements.includes("entrees_en_masse"));
});

await test("Rattrapage nocturne des oppositions de canal, journal exact",async()=>{
  const {t,plan,score,nuit,opposer}=await banc();
  plan();score(1);await nuit();
  const a=ouverte(t),avant=t.crm_journal.length;
  opposer("telephone");
  const r=await nuit();
  assert.equal(r.journal,t.crm_journal.length-avant);
  assert.equal(a.statut,"annule");
  assert.equal(ligne(t).rang,1);
});

await test("Le routage réel clôt le troisième non-joint et écrit une seule opposition",async()=>{
  const {t,req,plan,score,nuit,api}=await banc(4);
  plan();score(1);score(2);score(3);score(4);await nuit();
  const handler=creerHandlerCrm(req.deps);
  async function clore(a,donnees) {
    const rep=await handler({httpMethod:"POST",headers:{authorization:"Bearer crm-banc-admin"},
      body:JSON.stringify({action:"activites.terminer",id:a.id,version:a.version,donnees})});
    assert.equal(rep.statusCode,200,rep.body);
    return JSON.parse(rep.body).donnees;
  }
  for(const n of [1,2,3]) {
    const a=await clore(ouverte(t),{resultat_code:"non_joint"});
    assert.equal(a.statut,n===3?"fait":"a_faire");
    assert.equal(ligne(t).rang,n===3?1:0);
  }
  const rappel_le="2027-03-11T12:00:00Z";
  const rappel=await clore(ouverte(t,2),{resultat_code:"rappeler",rappel_le,resultat:"Note fictive"});
  assert.equal(rappel.echeance,rappel_le);
  assert.equal(rappel.resultat,jour+" — À rappeler\nNote fictive");
  assert.equal(rappel.tentative,1);
  await clore(ouverte(t,2),{resultat_code:"refus",frein:"prix",ne_plus_contacter:true});
  assert.equal(t.crm_oppositions.length,1);
  assert.equal(ligne(t,1).motif_sortie,"refus");
  for (const n of [3,4]) {
    await clore(ouverte(t,n),n===3?{resultat_code:"rappeler",rappel_le}:{resultat_code:"non_joint"});
    await clore(ouverte(t,n),{resultat_code:"interesse"});
    const i=t.crm_plan_inscriptions.find(i=>i.compte_id===id(n));
    Object.assign(i,{statut:"reussi",sortie:jour});
  }
  const terminee=t.crm_activites.find(a=>a.compte_id===id(3) && a.statut==="fait");
  assert.equal(terminee.resultat,jour+" — À rappeler");
  assert.equal(terminee.tentative,1);
  const premier=(await api("synthese")).plans[0].gestes.premier_contact;
  assert.equal(premier.non_joint.nombre,1);
  assert.equal(premier.joint.observees,1);
});

await test("Plan libre, résultat brut et séquence conservée après relecture",async()=>{
  const {t,req,plan,score,nuit,api,ctx}=await banc();
  const code="libre_1";
  plan();score(1);
  let p=await api("dupliquer",{code:"reconquete",motif:"silence",nouveau_code:code,nom:"Plan fictif"});
  p=await api("enregistrer",{code,relus:true,responsable_email:direction},p);
  p=await api("demarrer",{code,temoin_pct:20},p);
  const entrer=req.stock.entrerEnPlan;
  req.stock.entrerEnPlan=(l,...args)=>{
    assert.equal(l[0].attendu,null);
    assert.equal(l[0].temoin,false);
    return entrer(l,...args);
  };
  await api("inscrire",{code,comptes:[id(1)]});
  req.stock.entrerEnPlan=entrer;
  await api("enregistrer",{code,relus:true,etapes:{manuel:[etape("visite")]}},p);
  await nuit();
  assert.equal(ouverte(t).canal,"telephone");
  assert.equal(ligne(t).plan,code);
  contacter(t);
  ctx.date=ctx.aujourdhui=decalage(30);
  await nuit();
  assert.equal(ligne(t).statut,"sans_effet");
  assert.equal((await api("synthese")).plans.find(p=>p.code===code).mesure.ecart,null);
});

await test("Une pause du plan diffère la suite sans perdre la clôture",async()=>{
  const {t,plan,score,nuit,finir}=await banc();
  const p=plan();score(1);await nuit();
  p.etat="en_pause";
  await finir(ouverte(t),"joint");
  assert.equal(ligne(t).rang,1);
  await nuit();
  assert.equal(ouverte(t),undefined);
  p.etat="actif";
  await nuit();
  assert.equal(ouverte(t).rang_plan,1);
});

await test("La gamme et la référence restent celles de l’entrée, indice à la date du jugement",async()=>{
  const {t,req,ctx,plan,score,nuit}=await banc();
  plan();
  const s=score(1,"gamme",{gammes:["fond"],modeles:{enjeu:{valeur:2000}}});
  await nuit();
  s.gammes=["glp"];s.base_mensuelle=100;
  contacter(t);
  ctx.seriesParCompte.set(id(1),[[jourIndex(jour)+25,1500,1500,0,0,1500,1,0]]);
  req.deps.modules.scores.indiceMarche=(_,du,au,gamme)=>{
    assert.equal(du,jourIndex(jour));
    assert.equal(au,du+30);
    assert.equal(gamme,"fond");
    return 1.2;
  };
  ctx.date=ctx.aujourdhui=decalage(30);
  await nuit();
  assert.equal(ligne(t).statut,"reussi");
  assert.equal(ligne(t).resultat.reference,2000);
  assert.equal(ligne(t).resultat.indice,1.2);
});

await test("Reprise entre annulation de canal et progression de l’inscription",async()=>{
  const {t,req,plan,score,nuit,opposer}=await banc();
  plan("reconquete",{},{silence:[etape("whatsapp"),etape("visite")]});
  score(1);await nuit();
  opposer("whatsapp");
  const avancer=req.stock.avancerInscription;
  req.stock.avancerInscription=async()=>{ throw Error("Interruption simulée"); };
  await assert.rejects(nuit(),/Interruption simulée/);
  req.stock.avancerInscription=avancer;
  await nuit();
  assert.equal(ouverte(t).canal,"visite");
  assert.equal((await nuit()).journal,0);
});

for (const note of [0.1,0.7]) await test("Démarrage et scores réels de la veille, J20 à J22, note "+note,async()=>{
  const {t,ctx,plan,nuit,api,canaux,req}=await banc();
  plan("lancement");
  delete ctx.deps.modules.scores;
  canaux.joignabilite=async()=>new Map();
  ctx.fiches.get(1).premiere_facture=jour;
  const series=creerSeriesCrm(ctx.deps);
  assert.ok((await series.enregistrerFenetre({lignes:[[jourIndex(jour),1,1,10,100]]},{debut:jour,fin:decalage(21)})).ok);
  ctx.lireLignes=series.lireLignes;
  const lignes=await series.lireLignes({depuis:jour,jusqua:jour});
  ctx.seriesParCompte.set(id(1),lignes.map(([j,,,,m])=>[j,m,m,0,0,m,1,0]));
  ctx.modeles={demarrage:{fiable:false,mesures:{quartiles:[0.2,0.5,0.9],
    tranches:{regle:[{de:0,a:21,frequence:note}]}}}};
  for (const n of [20,21,22]) {
    ctx.aujourdhui=decalage(n);
    req.maintenant=()=>new Date(ctx.aujourdhui+"T06:00:00Z");
    ctx.date=decalage(n-1);
    const {scores:[s]}=await calculerScores({...ctx,plans:t.crm_plans,comptes:new Map([[id(1),t.crm_comptes[0]]]),
      parOdoo:new Map([[1,id(1)]])});
    assert.equal(s.anciennete,n-1);
    assert.equal(s.demarrage,n===22?note:null);
    t.crm_scores=[{...s,date_calcul:ctx.date}];
    await nuit();
    assert.equal(ligne(t).rang,n===22 && note>0.5?2:0);
    assert.equal(ouverte(t)?.type,n===22 && note<0.5?"appel":undefined);
    if (n<22) assert.equal((await api("lister")).lignes[0].date_estimee,decalage(22));
  }
});

for (const disponible of [true,false]) await test("Progression seule et médiane disponible en base "+disponible,async()=>{
  const {t,ctx,score,plan,nuit}=await banc();
  plan("lancement");
  const s=score(1,"demarrage",{anciennete:10});
  await nuit();
  Object.assign(s,{anciennete:24,demarrage:0.2});
  ctx.modeles={};
  ctx.etat.scoresPublies=false;
  ctx.scoresPrecedents.set(id(1),s);
  const m=t.crm_modeles[0];
  m.actif=disponible;
  await nuit();
  assert.equal(!!ouverte(t),disponible);
  assert.equal(ligne(t).rang,0);
  m.actif=true;
  ctx.etat.scoresPublies=true;
  await nuit();
  assert.equal(ouverte(t).type,"appel");
});

await test("Attendu du score, même sans table, et attendu nul explicite",async()=>{
  const {t,plan,score,api}=await banc(2);
  plan();
  t.crm_modeles[1].mesures={};
  score(1,"perdue",{modeles:{attendu:0.37}});
  score(2,"silence",{modeles:{attendu:null}});
  const r=await api("inscrire",{code:"reconquete",comptes:[id(1),id(2)]});
  assert.deepEqual(r.inscrites.map(i=>i.attendu),[0.37,null]);
});

await test("Gains de la règle brute, source incompatible et gain médian figé",async()=>{
  const {t,plan,score,api,nuit}=await banc(2);
  const code="developpement";
  plan(code);
  const table=t.crm_modeles[2].mesures.table;
  table[0]={...table[0],source:"regle",de:0,a:5,attendu:0.1};
  table.push({...table[0],de:5,a:10,attendu:0.4,gain:450});
  score(1,"silence",{croissance:0.3,modeles:{croissance:{source:"regle",regle:5},enjeu:{formule:"gain_median",valeur:450}}});
  score(2,"silence",{croissance:0.3});
  const r=await api("inscrire",{code,comptes:[id(1),id(2)],motif:"potentiel"});
  assert.deepEqual(r.inscrites.map(i=>i.attendu),[0.4,null]);
  await nuit();
  const i=ligne(t);
  assert.equal(i.resultat.gain_median,450);
  contacter(t);
  Object.assign(i,{statut:"reussi",sortie:jour});
  i.resultat.gain=1200;
  const gain=async()=>(await api("synthese")).plans.find(p=>p.code===code).developpement_gain;
  assert.equal(await gain(),1020);
  delete i.resultat.gain_median;
  assert.equal(await gain(),null);
  table[0].source="modele";
  assert.equal(await gain(),1000);
});

await test("Phrases de Reconquête, charge, gestes et CA préservé",async()=>{
  const {t,plan,score,nuit,api}=await banc(12);
  const synthese=async()=>(await api("synthese")).plans[0];
  t.crm_moteur_passages.push({mode:"nuit",statut:"termine",debut:jour,bilan:{plans:{apercu:{
    reconquete:{pharmacies:{silence:13,baisse:1,perdue:31},charge:[{email:commercial,actions:120}]}}}}});
  assert.equal((await synthese()).phrase,"14 pharmacies à retenir et 31 perdues à rappeler ; toutes les étapes demandent 12 jours ouvrés à la répartition réglée, autres plans actifs compris.");
  plan();
  for(let n=1;n<=12;n++) score(n);
  await nuit();
  const clore=(i,attendu)=>Object.assign(i,{statut:"reussi",sortie:jour,attendu});
  contacter(t);
  clore(ligne(t),0.7);
  assert.equal((await synthese()).phrase,"1 retour ce mois-ci ; environ 1 se serait produit sans action.");
  t.crm_plan_inscriptions.forEach((i,n)=>clore(i,n<7?1:0));
  for (const [n,resultat] of ["Rappeler","Non joint","Non joint"].entries())
    Object.assign(ouverte(t,n+1),{statut:"fait",tentative:1,resultat:jour+" — "+resultat,
      resultat_code:n===2?"non_joint":"interesse",realise_at:date});
  const p=await synthese();
  assert.equal(p.phrase,"12 retours ce mois-ci ; environ 7 se seraient produits sans action.");
  assert.equal(p.reconquete_ca_preserve,5000);
  assert.equal(p.gestes.premier_contact.joint.nombre,1);
  assert.equal(p.gestes.premier_contact.non_joint.nombre,2);
  assert.equal(p.gestes.canaux.telephone.taux,2/3);
  assert.deepEqual((await api("synthese")).charge.find(m=>m.email===commercial).jours[0],{jour,prevues:7,faites:3});
});

await test("Observation à J25 hors file",async()=>{
  const {plan,score,nuit,api}=await banc();
  plan("lancement");score(1,"demarrage",{anciennete:25,demarrage:0.8});
  await nuit();
  const p=(await api("synthese")).plans.find(p=>p.code==="lancement");
  assert.deepEqual([p.file,p.jours_pour_ecouler],[0,0]);
});

await test("Une suite à quinze jours laisse la place du jour libre",async()=>{
  const {t,plan,score,nuit,api}=await banc(2);
  const p=plan("reconquete",{horizon_planification:1},{silence:[etape(),etape("appel","suivi",15)]});
  t.crm_equipe.find(m=>m.email===commercial).capacite_jour=1;
  score(1);score(2);await nuit();
  const hier=decalage(-1)+"T08:00:00Z";
  Object.assign(ouverte(t),{statut:"fait",resultat_code:"joint",realise_at:hier,echeance:hier});
  p.reglages.horizon_planification=0;
  await nuit();
  const liste=(await api("lister")).lignes;
  assert.equal(liste.find(i=>i.compte_id===id(1)).date_estimee,"2027-03-31");
  assert.equal(liste.find(i=>i.compte_id===id(2)).date_estimee,jour);
});

await test("Taille obligatoire pour le Développement",async()=>{
  const {api}=await banc();
  const reglages={...REGLAGES_PLAN_DEFAUT.developpement};
  delete reglages.taille_max;
  await assert.rejects(api("enregistrer",{code:"developpement",reglages}),
    {status:400,message:"Indiquez le nombre d'inscriptions actives au maximum."});
});

await test("Répartition au fil des vingt entrées du secteur",async()=>{
  const {t,plan,score,nuit}=await banc(20);
  plan();
  const autre="a@banc.test";
  t.crm_equipe.push({...t.crm_equipe.find(m=>m.email===commercial),email:autre,id:id(999)});
  for(const [n,c] of t.crm_comptes.entries()) {
    c.commercial_email=c.commercial_odoo_email=null;
    score(n+1);
  }
  await nuit();
  for(const email of [commercial,autre])
    assert.equal(t.crm_plan_inscriptions.filter(i=>i.assigne_email===email).length,10);
});

await test("Lecture exclue du secteur, du commercial, de la responsabilité et du transfert",async()=>{
  const {t,api,plan,score,nuit}=await banc();
  const lecture="lecture@banc.test", p=plan();
  const lecteur=t.crm_equipe.find(m=>m.email===lecture);
  lecteur.territoires=["75"];
  const equipe=[lecteur,t.crm_equipe.find(m=>m.email===direction)];
  for(const c of [{departement:"75"},{commercial_email:lecture},{commercial_odoo_email:lecture}])
    assert.equal(assigner(c,p,equipe),direction);
  await rejet(api("transferer",{de:commercial,vers:lecture}));
  await rejet(api("enregistrer",{code:p.code,responsable_email:lecture},p));
  p.responsable_email=lecture;score(1);
  assert.ok((await nuit()).signalements.includes("sans_responsable"));
});

await test("Opposition téléphone sur l'empreinte du mobile seul",async()=>{
  const {t,req,plan,score,nuit}=await banc();
  const c=t.crm_comptes[0];
  c.telephone=null;
  plan("reconquete",{},{silence:[etape()]});score(1);
  t.crm_oppositions.push({canal:"telephone",compte_id:id(2),
    empreinte:createHash("sha256").update("telephone|"+c.mobile).digest("hex")});
  await nuit();
  assert.equal(ouverte(t),undefined);
  assert.equal(ligne(t).rang,1);
  assert.equal((await verifierActivite({compte_id:c.id,canal:"telephone",origine:"plan"},req)).code,"opposition");
});
for(const [motif,seuil,jours,fin] of [
  ["baisse",1020,1,60],["decrochage",1020,1,60],["gamme",720,1,60],["potentiel",1380,1,90],
  ["a_consolider",1500,4,60],["demarrage",3000,6,90],["risque",1,1,45],
]) await test("Dernier jugement, seuil et jours facturés pour "+motif,async()=>{
  const {t,ctx,plan,nuit,score}=await banc(3);
  ctx.deps.modules.scores.indiceMarche=()=>1.2;
  plan(Object.keys(PLANS_DEFAUT).find(k=>PLANS_DEFAUT[k].etapes[motif]));
  for (const n of [1,2,3]) {
    score(n,motif,{anciennete:0,gammes:["fond"],modeles:{enjeu:{valeur:1000}}});
    if (motif==="demarrage") ctx.fiches.get(n).premiere_facture=jour;
  }
  await nuit();
  for (const n of [1,2,3]) {
    const total=seuil+(n===2?-1:1);
    ctx.seriesParCompte.set(id(n),Array.from({length:jours-(n===3?1:0)},(_,k)=>{
      const montant=k?1:total-jours+1+(n===3?1:0);
      return [jourIndex(jour)+fin-1-k,montant,montant,0,0,montant,1,0];
    }));
  }
  ctx.aujourdhui=ctx.date=decalage(fin-1);
  contacter(t);
  assert.equal((await nuit()).sorties,0);
  ctx.aujourdhui=ctx.date=decalage(fin);
  assert.equal((await nuit()).sorties,3);
  for(const i of t.crm_plan_inscriptions) {
    assert.equal(i.statut,i.compte_id===id(1)?"reussi":"sans_effet");
    assert.equal(i.resultat.juge_le,decalage(fin));
    if (["baisse","decrochage","gamme","potentiel"].includes(motif)) {
      assert.equal(i.resultat.indice,1.2);
      assert.equal(i.resultat.gain,i.resultat.valeur-1200);
    }
  }
});

await test("Facture du jour de l'appel, veille, avoir, hors délai et saisie manuelle",async()=>{
  const {t,ctx,plan,nuit,score,api,finir}=await banc(5);
  plan();
  for(let n=1;n<=5;n++) score(n,"perdue");
  await api("inscrire",{code:"reconquete",comptes:[id(5)],motif:"perdue"});
  await nuit();
  for(let n=1;n<=5;n++) await finir(ouverte(t,n),"commande");
  for(const [n,j,m] of [[1,0,850],[2,-1,850],[3,1,-850],[4,61,850],[5,0,850]])
    ctx.seriesParCompte.set(id(n),[[jourIndex(jour)+j,m,m,0,0,m,1,0]]);
  ctx.aujourdhui=ctx.date=decalage(1);
  assert.equal((await nuit()).sorties,0);
  assert.equal(ligne(t).resultat.contact_le,jour);
  ctx.aujourdhui=ctx.date=decalage(61);
  await nuit();
  assert.equal(t.crm_plan_inscriptions.filter(i=>i.statut==="sans_effet").length,5);
});

for (const [anciennete,autre,entrees] of [[59,false,0],[60,false,1],[59,true,1],[60,true,1]])
  await test("Repos à "+anciennete+" jours, autre plan "+autre,async()=>{
    const {t,plan,score,nuit}=await banc();
    plan();score(1);
    t.crm_plan_inscriptions.push({id:id(711),compte_id:id(1),statut:"sans_effet",motif:"perdue",
      plan:autre?"lancement":"reconquete",sortie:decalage(-anciennete)});
    assert.equal((await nuit()).entrees,entrees);
  });

await test("Inscription manuelle conservée malgré un plan plus urgent",async()=>{
  const {t,plan,score,api,nuit}=await banc();
  plan("developpement");plan();score(1);
  await api("inscrire",{code:"developpement",comptes:[id(1)]});
  const r=await nuit();
  assert.deepEqual([r.sorties,r.entrees,ligne(t).plan],[0,0,"developpement"]);
});

await test("Inscrite à 180 jours admise, 181 refusée",async()=>{
  const {t,plan,score,nuit}=await banc(2);
  plan("lancement");
  for(const n of [1,2]) {
    score(n,"inscrite_ancienne");
    t.crm_comptes[n-1].inscrit_le=decalage(-179-n);
  }
  assert.equal((await nuit()).entrees,1);
  assert.equal(ligne(t).compte_id,id(1));
});

await test("Onzième risque au sixième puis au septième jour",async()=>{
  const {ctx,plan,score,nuit}=await banc(11);
  plan();
  for(let n=1;n<=11;n++) score(n,"risque");
  assert.equal((await nuit()).entrees,10);
  for(const j of [6,7]) {
    ctx.aujourdhui=ctx.date=decalage(j);
    assert.equal((await nuit()).entrees,j===6?0:1);
  }
});

await test("Vendredi avant le lundi de Pâques",async()=>{
  const {t,plan,score,nuit,req,finir}=await banc();
  plan("reconquete",{},{silence:[etape(),etape("tache","suivi",1)]});
  score(1);await nuit();
  req.maintenant=()=>new Date("2027-03-26T14:00:00Z");
  await finir(ouverte(t),"joint");
  assert.equal(ouverte(t).echeance,"2027-03-30T07:00:00.000Z");
});

await test("Liste filtrée, deuxième page, transfert limité au plan et délai par personne",async()=>{
  const {t,plan,score,nuit,api}=await banc(6);
  plan("reconquete",{horizon_planification:0});
  plan("lancement",{horizon_planification:0});
  t.crm_equipe.find(m=>m.email===commercial).capacite_jour=2;
  for(let n=1;n<=4;n++) score(n,"silence",{enjeu:1000-n});
  score(5,"perdue");score(6,"inscrite_recente");
  await nuit();
  assert.equal((await api("synthese")).plans[0].jours_pour_ecouler,6);
  const r=await api("lister",{},{},{plan:"reconquete",motif:"silence",statut:"en_attente",assigne_email:commercial,page:2,limite:2});
  assert.equal(r.total,4);
  assert.deepEqual(r.lignes.map(i=>i.compte_id),[id(3),id(4)]);
  assert.equal((await api("transferer",{de:commercial,vers:direction,plan:"reconquete"})).inscriptions,5);
  assert.equal(t.crm_plan_inscriptions.find(i=>i.plan==="lancement").assigne_email,commercial);
});

await test("WhatsApp privilégie le contact principal et refuse les fixes",async()=>{
  const {t,plan,score,nuit,api}=await banc(2);
  plan("reconquete",{},{silence:[etape("whatsapp")]});
  score(1);score(2);
  t.crm_contacts.push({id:id(720),compte_id:id(1),actif:true,principal:true,mobile:"+33600000002"});
  Object.assign(t.crm_comptes[1],{mobile:null,telephone:"+33100000002",email:null});
  await nuit();
  assert.match((await api("action",{},ouverte(t))).lien_whatsapp,/^\+33600000002 /);
  assert.equal(ouverte(t,2).canal,"telephone");
  assert.equal((await api("action",{},ouverte(t,2))).lien_whatsapp,null);
});

await test("Première vague préservée pendant le blocage d’un autre plan",async()=>{
  const {t,plan,score,nuit}=await banc(64);
  plan();plan("lancement");
  for(let n=1;n<=64;n++) score(n,n<=32?"silence":"inscrite_recente");
  for(const [code,source] of [["reconquete","moteur"],["lancement","manuel"]])
    t.crm_plan_inscriptions.push({plan:code,source,statut:"sorti"});
  const r=await nuit({entrees:Array(7).fill(0),refus_entrees:1});
  assert.ok(r.signalements.includes("entrees_en_masse"));
  assert.equal(r.entrees,32);
  assert.equal(t.crm_plan_inscriptions.filter(i=>i.source==="moteur" && i.plan==="lancement").length,32);
});

await test("Un aperçu ne charge pas les personnes du plan actif",async()=>{
  const {t,plan,score,nuit}=await banc(3);
  plan("lancement",{horizon_planification:0});
  t.crm_equipe.push({...t.crm_equipe.find(m=>m.email===commercial),email:"a@banc.test",id:id(901)});
  for(const c of t.crm_comptes) c.commercial_email=c.commercial_odoo_email=null;
  score(1);score(2,"inscrite_recente");
  await nuit();
  assert.equal(ligne(t).assigne_email,"a@banc.test");
  score(3,"inscrite_recente");
  await nuit();
  assert.equal(ligne(t,1).assigne_email,commercial);
});

await test("Historique du rappel et motifs de non-contact",async()=>{
  const {t,api,plan,score,nuit,opposer}=await banc();
  plan();score(1);await nuit();
  const a=ouverte(t), lire=()=>api("action",{},a);
  a.notes="Rappeler le matin";
  assert.equal((await lire()).activite.notes,a.notes);
  assert.equal((await lire()).interdit,null);
  ligne(t).temoin=true;
  assert.equal((await lire()).interdit.code,"temoin");
  ligne(t).temoin=false;
  opposer("telephone");
  assert.deepEqual((await lire()).interdit,{code:"opposition_canal",libelle:"Cette pharmacie a demandé à ne plus être appelée."});
  opposer("tous");
  assert.equal((await lire()).interdit.code,"opposition_compte");
});

await test("Première facture du compte fusionné antérieure à J60",async()=>{
  const {ctx,plan,score,nuit,t}=await banc();
  plan("lancement");score(1,"demarrage");
  ctx.fiches.get(1).premiere_facture=jour;
  ctx.parOdoo.set(2,id(1));
  ctx.fiches.set(2,{etat:"eligible",premiere_facture:decalage(-61)});
  await nuit();
  assert.equal(t.crm_plan_inscriptions.length,0);
});

await test("Synthèse sans les témoins dans les effectifs et l'enjeu",async()=>{
  const {t,api,plan,score,nuit}=await banc(2);
  plan();score(1);score(2);await nuit();
  ligne(t,1).temoin=true;
  const [p]=(await api("synthese")).plans;
  assert.deepEqual(p.effectifs.silence,{en_cours:1});
  assert.equal(p.temoins,1);
  assert.equal(p.enjeu,700);
});

await test("Seuil de visite vidé, conservé à null après relecture",async()=>{
  const {api}=await banc();
  const code="reconquete";
  await api("enregistrer",{code,reglages:{...REGLAGES_PLAN_DEFAUT[code],enjeu_visite:null}});
  assert.equal((await api("lire",{code})).plan.reglages.enjeu_visite,null);
});

await test("Délai de réussite vidé, seule la durée maximale borne le plan libre",async()=>{
  const {api,score,nuit,t}=await banc();
  const code="libre_1";
  score(1);
  let p=await api("dupliquer",{code:"reconquete",motif:"silence",nouveau_code:code,nom:"Plan fictif"});
  p=await api("enregistrer",{code,relus:true,responsable_email:direction,
    reglages:{...REGLAGES_PLAN_DEFAUT.libre,reussite_jours:null}},p);
  assert.equal((await api("lire",{code})).plan.reglages.reussite_jours,null);
  await api("demarrer",{code,temoin_pct:0},p);
  await api("inscrire",{code,comptes:[id(1)]});
  await nuit();
  assert.equal((await api("action",{},ouverte(t))).inscription.fin,null);
  contacter(t);
  assert.equal((await api("action",{},ouverte(t))).inscription.fin,decalage(60));
});

await test("Plafond retiré hors Développement, clé absente et entrées sans limite",async()=>{
  const {api,plan,score,nuit,t}=await banc(2);
  const p=plan("reconquete",{taille_max:1});
  await api("enregistrer",{code:p.code,reglages:REGLAGES_PLAN_DEFAUT.reconquete},p);
  assert.ok(!Object.hasOwn((await api("lire",{code:p.code})).plan.reglages,"taille_max"));
  score(1);score(2);await nuit();
  assert.equal(t.crm_plan_inscriptions.length,2);
});

await test("Observation explicite ou séquence vide, plafond et sortie de l’observation",async()=>{
  const {plan,score,nuit,t,api,ctx}=await banc(3);
  const p=plan("reconquete",{taille_max:1,observation:["baisse"]},{baisse:[etape()],silence:[],essai:[etape()]});
  score(1,"baisse");score(2);score(3,"essai");
  const a=(await nuit()).apercu.reconquete;
  assert.deepEqual(a.en_observation,{baisse:1,silence:1});
  assert.deepEqual(a.pharmacies,{essai:1});
  assert.equal(a.temoins_possibles,1);
  assert.equal(t.crm_plan_inscriptions.length,1);
  await assert.rejects(api("inscrire",{code:p.code,comptes:[id(2)],motif:"silence"}),
    {status:400,message:"Ce motif n'a aucune étape : ajoutez-en une dans le plan, ou choisissez un autre motif."});
  await assert.rejects(api("enregistrer",{code:p.code,reglages:{...p.reglages,observation:["manuel"]}},p),
    {status:400,message:"Motif inconnu."});
  const modifie=await api("enregistrer",{code:p.code,reglages:{...p.reglages,observation:[],taille_max:2}},p);
  assert.equal(modifie.textes_relus_le,p.textes_relus_le);
  ctx.date=ctx.aujourdhui=decalage(1);
  assert.equal((await nuit()).entrees,1);
  assert.equal(ligne(t,1).motif,"baisse");
});

await test("Observation sans compte et démarrage devenu vide à la copie",async()=>{
  const {plan,score,nuit,ctx}=await banc();
  plan("lancement",{observation:["inscrite_recente"]},{inscrite_recente:[etape()],demarrage:[etape()]});
  ctx.fiches.set(2,{etat:"eligible",inscrit_le:decalage(-3),departement:"75"});
  ctx.fiches.get(1).premiere_facture=decalage(-10);
  score(1,"demarrage");
  const r=await nuit(), a=r.apercu.lancement;
  assert.deepEqual(a.en_observation,{demarrage:1,inscrite_recente:1});
  assert.deepEqual([r.entrees,a.pharmacies,a.sans_compte,a.temoins_possibles],[0,{},{},0]);
});

for (const cas of ["risque","pause","rappeler","non_joint","en_pause","temoin","contact","observation","manuel"])
  await test("Conseil plus urgent, deux dates et protection · "+cas,async()=>{
    const {plan,score,nuit,ctx,t,api,finir}=await banc();
    const p=plan();
    score(1,"baisse");
    if (cas==="manuel") await api("inscrire",{code:p.code,comptes:[id(1)]});
    await nuit();
    const i=ligne(t), a=ouverte(t);
    if (cas==="pause") p.etat="en_pause";
    if (cas==="en_pause") await api("suspendre",{},i);
    if (cas==="temoin") i.temoin=true;
    if (cas==="contact" || cas==="observation") await finir(a,"joint");
    if (cas==="observation") p.reglages.observation=["silence"];
    if (["non_joint","rappeler"].includes(cas)) Object.assign(a,{tentative:1,resultat_code:cas});
    score(1,cas==="risque"?"risque":"silence");
    for (const n of [1,2]) {
      ctx.date=ctx.aujourdhui=decalage(n);
      const r=await nuit();
      const change=cas==="non_joint" && n===1;
      assert.deepEqual([r.sorties,r.entrees],[+change,+change]);
      assert.deepEqual(r.apercu.reconquete.en_observation,{});
    }
    if (cas==="non_joint") {
      assert.equal(i.motif_sortie,"conseil_change");
      assert.equal(a.statut,"annule");
      assert.equal(ligne(t,1).motif,"silence");
    } else assert.equal(i.sortie,null);
  });

await test("Commande spontanée, deux dates distinctes, aucun repos ni réussite",async()=>{
  const {plan,score,nuit,ctx,t,api}=await banc();
  plan();score(1);await nuit();
  ctx.seriesParCompte.set(id(1),[[jourIndex(jour)+1,850,850,0,0,850,1,0]]);
  score(1,null);
  ctx.date=ctx.aujourdhui=decalage(1);
  for(let n=0;n<2;n++) assert.equal((await nuit()).sorties,0);
  ctx.date=ctx.aujourdhui=decalage(2);
  assert.equal((await nuit()).sorties,1);
  assert.equal(ligne(t).motif_sortie,"conseil_change");
  const p=(await api("synthese")).plans[0];
  assert.deepEqual([p.nombre,p.observees,p.sans_contact,p.attendu,p.par_motif.silence.sans_contact],[0,0,1,null,1]);
  score(1);ctx.date=ctx.aujourdhui=decalage(3);
  assert.equal((await nuit()).entrees,1);
});

for (const cas of ["preparation","observation","actif"])
  await test("Motif d’origine observé et plan plus urgent · "+cas,async()=>{
    const {plan,score,nuit,t,ctx}=await banc();
    const p=plan("developpement"), cible=plan();
    score(1,"potentiel");await nuit();
    const action=ouverte(t);
    p.reglages.observation=["potentiel"];
    if (cas==="preparation") cible.etat=cas;
    if (cas==="observation") cible.reglages.observation=["baisse"];
    score(1,"baisse");ctx.date=ctx.aujourdhui=decalage(1);
    const r=await nuit();
    assert.equal(ligne(t).motif_sortie,"conseil_change");
    assert.equal(action.statut,"annule");
    assert.equal(r.entrees,cas==="actif"?1:0);
    assert.deepEqual(r.apercu.developpement.en_observation,cas==="preparation"?{potentiel:1}:{});
    if (cas==="actif") assert.equal(ligne(t,1).plan,cible.code);
    if (cas==="observation") assert.deepEqual(r.apercu.reconquete.en_observation,{baisse:1});
  });

for (const cas of ["concurrence","plafond abaissé","responsable inactif","destination observée"])
  await test("Rentrée prioritaire ou inscription conservée · "+cas,async()=>{
    const {plan,score,nuit,t,ctx}=await banc(2);
    const p=plan();
    score(1,"baisse");
    if (cas==="plafond abaissé") score(2);
    await nuit();
    const i=t.crm_plan_inscriptions.find(x=>x.compte_id===id(1)), action=ouverte(t);
    p.reglages.taille_max=1;
    if (cas==="concurrence") score(2,"silence");
    if (cas==="responsable inactif") t.crm_equipe.find(m=>m.email===direction).actif=false;
    if (cas==="destination observée") p.reglages.observation=["perdue"];
    score(1,"perdue");ctx.date=ctx.aujourdhui=decalage(1);
    const r=await nuit(), rentre=cas==="concurrence";
    assert.deepEqual([r.sorties,r.entrees],[+rentre,+rentre]);
    if (rentre) {
      assert.equal(i.motif_sortie,"conseil_change");
      assert.deepEqual([ligne(t,1).compte_id,ligne(t,1).motif],[id(1),"perdue"]);
    } else {
      assert.equal(i.sortie,null);
      assert.equal(ouverte(t).id,action.id);
    }
  });

for (const motif of ["manuel","fusion","opposition"])
  await test("Premier contact récupéré après progression interrompue · "+motif,async()=>{
    const {plan,score,nuit,t,req,api}=await banc(2);
    plan();score(1);await nuit();
    const {modules}=req.deps;
    let interruption=false, instant=new Date(decalage(-1)+"T23:30:00Z");
    req.deps.maintenant=()=>instant;
    modules.plans={apresActivite:(d,r)=>apresActivite(d,{...r,stock:{...r.stock,
      avancerInscription:async()=>{interruption=true;throw Error("Interruption simulée");}}})};
    const handler=creerHandlerCrm(req.deps);
    async function appeler(action,donnees,{id,version}={}) {
      const rep=await handler({httpMethod:"POST",headers:{authorization:"Bearer crm-banc-admin"},
        body:JSON.stringify({action,id,version,donnees})});
      assert.equal(rep.statusCode,200,rep.body);
    }
    const a=ouverte(t);
    await appeler("activites.terminer",{resultat_code:"joint"},a);
    assert.equal(a.statut,"fait");
    assert.ok(!ligne(t).resultat?.contact_le);
    assert.ok(interruption);
    instant=new Date(decalage(1)+"T06:00:00Z");
    delete modules.plans;
    delete modules.canaux;
    if (motif==="manuel") await appeler("plans.sortir",{motif_sortie:motif},ligne(t));
    if (motif==="fusion") await appeler("comptes.fusionner",{vers:id(2)},t.crm_comptes[0]);
    if (motif==="opposition") await appeler("oppositions.creer",{compte_id:id(1),canal:"tous",motif:"Demande fictive"});
    assert.equal(ligne(t).motif_sortie,motif);
    const p=(await api("synthese")).plans[0];
    assert.deepEqual([p.nombre,p.sans_contact],[1,0]);
    assert.equal(ligne(t).resultat.contact_le,jour);
  });

for (const n of [0,1,2,3])
  await test("Comparaison avec "+n+" suivis sans action sur 20",async()=>{
    const {plan,score,nuit,t,api}=await banc(40);
    plan();for(let j=1;j<=40;j++) score(j);
    await nuit();
    t.crm_plan_inscriptions.forEach((i,j)=>Object.assign(i,{sortie:jour,temoin:j>=20,
      statut:j>=20?"reussi":"sorti",resultat:j>=n && j<20?{contact_le:jour}:{}}));
    const m=(await api("synthese")).plans[0].mesure;
    assert.ok(m.comparaison.haut<0);
    assert.equal(m.comparaison.non_concluant,n>=2);
    assert.deepEqual([m.nombre,m.sans_contact,m.observees],[20-n,n,0]);
    assert.ok(Math.abs(m.attendu-0.3*(20-n))<1e-8 && m.ecart===-m.attendu);
  });

await test("Inscription manuelle en observation, action puis jugement depuis le contact",async()=>{
  const {plan,score,nuit,t,ctx,req,api,finir}=await banc(2);
  const p=plan("reconquete",{observation:["silence"],temoin_pct:100});
  score(1);score(2);await nuit();
  const {inscrites:[i]}=await api("inscrire",{code:p.code,comptes:[id(1)],motif:"silence"});
  assert.deepEqual([i.source,i.temoin,i.attendu],["manuel",false,0.3]);
  ctx.date=ctx.aujourdhui=decalage(1);
  assert.deepEqual((await nuit()).apercu.reconquete.en_observation,{silence:1});
  assert.equal(t.crm_plan_inscriptions.length,1);
  req.maintenant=()=>new Date(decalage(1)+"T09:00:00Z");
  await finir(ouverte(t),"joint");
  for (const n of [60,61]) {
    ctx.date=ctx.aujourdhui=decalage(n);
    assert.equal((await nuit()).sorties,n===61?1:0);
  }
  assert.equal(ligne(t).resultat.juge_le,decalage(61));
  assert.equal((await api("synthese")).plans[0].mesure.nombre,1);
});

await test("Passage en observation avant action, retour immédiat sur un autre motif",async()=>{
  const {plan,score,nuit,ctx,t}=await banc();
  const p=plan();score(1,"baisse");await nuit();
  p.reglages.observation=["baisse"];
  ctx.date=ctx.aujourdhui=decalage(1);
  assert.deepEqual((await nuit()).apercu.reconquete.en_observation,{baisse:1});
  assert.equal(ligne(t).motif_sortie,"conseil_change");
  score(1);ctx.date=ctx.aujourdhui=decalage(2);
  assert.equal((await nuit()).entrees,1);
});

await test("Vague refusée, aucune sortie sur changement de conseil",async()=>{
  const {plan,score,nuit,ctx,t}=await banc(32);
  plan();score(1,"baisse");await nuit();
  for(let n=1;n<=32;n++) score(n);
  ctx.date=ctx.aujourdhui=decalage(1);
  const r=await nuit({entrees:Array(7).fill(0)});
  assert.ok(r.signalements.includes("entrees_en_masse"));
  assert.deepEqual([r.sorties,r.entrees,ligne(t).motif],[0,0,"baisse"]);
});

await test("Plan en pause, J70 sans action et jugement à J100 après contact à J40",async()=>{
  const {plan,score,nuit,ctx,t,req,finir,api}=await banc(2);
  const p=plan();score(1);score(2);await nuit();
  p.etat="en_pause";
  req.maintenant=()=>new Date(decalage(39)+"T22:30:00Z");
  await finir(ouverte(t),"joint");
  assert.equal(ligne(t).resultat.contact_le,decalage(40));
  for (const n of [70,99,100]) {
    ctx.date=ctx.aujourdhui=decalage(n);
    assert.equal((await nuit()).sorties,n===100?1:0);
  }
  assert.equal(ligne(t).statut,"sans_effet");
  assert.equal(ligne(t).resultat.juge_le,decalage(100));
  assert.equal(ligne(t,1).sortie,null);
  assert.equal((await api("synthese")).plans[0].mesure.nombre,1);
});

await test("Séquence sautée, jamais contactée avec repos",async()=>{
  const {plan,score,nuit,ctx,t}=await banc();
  plan("lancement");score(1,"demarrage",{anciennete:25,demarrage:0.8});
  await nuit();
  assert.equal(ligne(t).rang,ligne(t).sequence.length);
  for(const n of [89,90,91]) {
    ctx.date=ctx.aujourdhui=decalage(n);
    const r=await nuit();
    assert.deepEqual([r.sorties,r.entrees],[n===90?1:0,0]);
  }
  assert.equal(ligne(t).motif_sortie,"jamais_contactee");
});

await test("Bilan et gestes limités aux actions faites, comparaison sur toutes les suivies",async()=>{
  const {plan,score,nuit,t,api}=await banc(3);
  plan();for(let n=1;n<=3;n++) score(n);
  await nuit();
  for(const i of t.crm_plan_inscriptions) Object.assign(i,{statut:"sorti",sortie:jour});
  Object.assign(ligne(t),{statut:"reussi",resultat:{contact_le:jour}});
  ligne(t,2).temoin=true;
  Object.assign(ouverte(t,2),{statut:"fait",realise_at:date});
  const p=(await api("synthese")).plans[0];
  assert.deepEqual([p.nombre,p.sans_contact,p.observees,p.attendu,p.reconquete_ca_preserve],[1,1,1,0.3,700]);
  assert.deepEqual(p.gestes.canaux,{});
  assert.equal(p.mesure.comparaison.traitees.taux,0.5);
});

await test("À urgence égale la Reconquête passe avant le plus gros enjeu du Lancement",async()=>{
  const {plan,score,nuit,t}=await banc(2);
  for(const m of t.crm_equipe) m.capacite_jour=1;
  plan("lancement",{horizon_planification:1});plan("reconquete",{horizon_planification:1});
  score(1,"inscrite_recente",{enjeu:9000});score(2,"silence",{enjeu:100});
  await nuit();
  assert.deepEqual(t.crm_activites.map(a=>a.compte_id),[id(2)]);
});

await test("Le panneau restitue les notes des essais et du rappel",async()=>{
  const {plan,score,nuit,t,api}=await banc();
  plan();score(1);await nuit();
  const a=ouverte(t);
  a.resultat=jour+" — Non joint\nRappeler demain matin";
  assert.equal((await api("action",{},a)).activite.notes,a.resultat);
});

await test("Progression interrompue, date de Paris conservée après la seconde action",async()=>{
  const {plan,score,nuit,t,ctx,req,finir}=await banc();
  plan();score(1,"baisse");await nuit();
  Object.assign(ouverte(t),{statut:"fait",resultat_code:"joint",realise_at:jour+"T23:30:00Z"});
  score(1,"silence");
  ctx.date=ctx.aujourdhui=decalage(2);
  assert.equal((await nuit()).sorties,0);
  assert.equal(ligne(t).resultat.contact_le,decalage(1));
  req.maintenant=()=>new Date(decalage(4)+"T10:00:00Z");
  await finir(ouverte(t),"envoye");
  assert.equal(ligne(t).resultat.contact_le,decalage(1));
  ctx.date=ctx.aujourdhui=decalage(60);
  assert.equal((await nuit()).sorties,0);
  ctx.date=ctx.aujourdhui=decalage(61);
  assert.equal((await nuit()).sorties,1);
});

await test("Facture du jour de l’entrée admise pour le témoin seul",async()=>{
  const {plan,score,nuit,t,ctx,finir}=await banc(2);
  plan();score(1);score(2);await nuit();
  ligne(t,1).temoin=true;
  await finir(ouverte(t),"joint");
  for (const n of [1,2]) ctx.seriesParCompte.set(id(n),[[jourIndex(jour),850,850,0,0,850,1,0]]);
  ctx.date=ctx.aujourdhui=decalage(1);
  assert.equal((await nuit()).sorties,1);
  assert.equal(ligne(t,1).statut,"reussi");
  assert.equal(ligne(t).sortie,null);
});

await test("Potentiel déclassé puis conseil plus urgent en observation, inscription conservée",async()=>{
  const {plan,score,nuit,t,ctx}=await banc();
  plan("developpement");plan("reconquete",{observation:["baisse"]});
  score(1,"potentiel");await nuit();
  for (const n of [1,2,3,4]) {
    score(1,n<3?null:"baisse");
    ctx.date=ctx.aujourdhui=decalage(n);
    const r=await nuit();
    assert.deepEqual([r.sorties,r.entrees,r.apercu.reconquete.en_observation],[0,0,{}]);
  }
  assert.equal(ligne(t).plan,"developpement");
});

await test("Conseil plus urgent le jour même, puis gel et reprise du calcul",async()=>{
  const {plan,score,nuit,t,ctx}=await banc();
  plan();score(1,"baisse");await nuit();
  score(1,"silence");
  for (const n of [0,1,2,3]) {
    ctx.date=ctx.aujourdhui=decalage(n);
    ctx.etat.suspendu=n===1;
    ctx.etat.coupeCircuit=n===2;
    const r=await nuit();
    assert.deepEqual([r.sorties,r.entrees],n===3?[1,1]:[0,0]);
  }
  assert.equal(ligne(t,1).motif,"silence");
});

function seul(t,capacite) {
  t.crm_equipe=t.crm_equipe.filter(m=>m.email===commercial);
  t.crm_equipe[0].capacite_jour=capacite;
}
const retard=(t,n,champs={})=>{
  if(champs.origine==null) t.crm_messages.push({id:id(4000+n)});
  return {id:id(3000+n),version:1,origine:"promotion",message_id:id(4000+n),assigne_email:commercial,
  statut:"a_faire",echeance:"2027-03-02T08:00:00Z",resultat:"Note fictive",...champs};
};
const replacer=api=>api("replanifier",{email:commercial});

await test("Nuit ordinaire : les essais de la veille ne décalent aucune échéance",async()=>{
  const {t,score,plan,nuit}=await banc(5);
  seul(t,2);
  plan().responsable_email=commercial;
  for(let n=1;n<=5;n++) score(n);
  t.crm_activites.push(retard(t,1,{echeance:decalage(1)+"T13:00:00Z",resultat:decalage(-1)+" — Non joint"}));
  await nuit();
  assert.deepEqual(t.crm_activites.slice(1).map(a=>a.echeance).sort(),
    [jour,jour,decalage(1),decalage(2),decalage(2)].map(j=>j+"T08:00:00.000Z"));
});

await test("Jour du report : exclure l'action traitée et réserver l'essai avant le retard",async()=>{
  const {t,req}=await banc();
  seul(t,1);
  const action=retard(t,1,{echeance:date});
  t.crm_activites=[action,retard(t,2)];
  assert.equal(await jourReport(action,req),decalage(1));
  t.crm_activites.push(retard(t,3,{echeance:decalage(5)+"T08:00:00Z",resultat:jour+" — À rappeler"}));
  assert.equal(await jourReport(action,req),decalage(2));
});

for (const essais of [0,2]) await test("Second calcul à 17 h 30 après trois actions faites et "+essais+" essais",async()=>{
  const {t,score,plan,nuit}=await banc(4,{date:jour+"T16:30:00Z"});
  seul(t,5);
  plan().responsable_email=commercial;
  for(let n=1;n<=4;n++) score(n);
  for(let n=1;n<=3;n++) t.crm_activites.push(retard(t,n,{statut:"fait",echeance:date,realise_at:date}));
  for(let n=1;n<=essais;n++) t.crm_activites.push(retard(t,3+n,{
    echeance:decalage(1)+"T13:00:00Z",resultat:jour+" — Non joint",resultat_code:"non_joint"}));
  await nuit();
  const dates=()=>t.crm_activites.filter(a=>a.origine==="plan").map(a=>a.echeance.slice(0,10)).sort();
  const attendues=essais?[decalage(1),decalage(1),decalage(1),decalage(2)]:[jour,jour,decalage(1),decalage(1)];
  assert.deepEqual(dates(),attendues);
  await nuit();
  assert.deepEqual(dates(),attendues);
});

for (const faites of [4,3]) await test("Second calcul à 17 h 30 après "+faites+" actions du jour et une de la veille terminée aujourd'hui",async()=>{
  const {t,score,plan,nuit}=await banc(2,{date:jour+"T16:30:00Z"});
  seul(t,5);
  plan().responsable_email=commercial;
  score(1);
  score(2);
  for(let n=1;n<=faites;n++) t.crm_activites.push(retard(t,n,{statut:"fait",echeance:date,realise_at:date}));
  t.crm_activites.push(retard(t,5,{statut:"fait",echeance:decalage(-1)+"T08:00:00Z",realise_at:date}));
  await nuit();
  const dates=t.crm_activites.filter(a=>a.origine==="plan").map(a=>a.echeance.slice(0,10)).sort();
  assert.deepEqual(dates,[faites===4?decalage(1):jour,decalage(1)]);
});

await test("Charge avec équipe : seul le retard terminé ce jour à Paris prend une place supplémentaire",async()=>{
  const {t,req}=await banc();
  seul(t,5);
  const fait={statut:"fait",realise_at:decalage(-1)+"T23:00:00.000Z"};
  t.crm_activites=[
    retard(t,1,{...fait,origine:"plan"}),
    retard(t,2,{...fait,realise_at:decalage(-1)+"T22:59:59.999Z"}),
    retard(t,3,{...fait,echeance:date}),
    retard(t,4,{...fait,echeance:decalage(1)+"T08:00:00Z"}),
  ];
  const options={stock:req.stock,du:jour,au:decalage(1)};
  const simple=await chargePersonnes(options);
  assert.deepEqual(simple.get(commercial),new Map([[jour,1],[decalage(1),1]]));
  const charge=await chargePersonnes({...options,equipe:t.crm_equipe});
  assert.deepEqual(charge.get(commercial),new Map([[jour,2],[decalage(1),1]]));
});

await test("Jour du report : le retard terminé aujourd'hui décale le retard encore ouvert",async()=>{
  const {t,req}=await banc();
  seul(t,1);
  const action=retard(t,1,{echeance:date});
  t.crm_activites=[action,retard(t,2),retard(t,3,{statut:"fait",realise_at:date})];
  assert.equal(await jourReport(action,req),decalage(2));
});

await test("Essais du jour, rappel convenu et replanification sans dépassement ni second déplacement",async()=>{
  const {t,api,req}=await banc();
  seul(t,4);
  const demain=decalage(1)+"T09:00:00Z";
  t.crm_activites=[
    retard(t,1,{origine:"plan",echeance:demain,resultat:jour+" — Non joint\n"+jour+" — Non joint\nNote"}),
    retard(t,2,{echeance:demain,resultat_code:"rappeler",resultat:"Note\n"+jour+" — À rappeler"}),
    retard(t,3,{echeance:jour+"T15:00:00Z",resultat_code:"rappeler",resultat:jour+" — À rappeler"}),
    retard(t,4,{echeance:demain,resultat:jour+" — Non joint hier\nNote "+jour+" — À rappeler\n"+decalage(-1)+" — Non joint"}),
  ];
  const charge=await chargePersonnes({stock:req.stock,du:jour,au:jour,equipe:t.crm_equipe});
  assert.equal(charge.get(commercial).get(jour),3);
  t.crm_activites.push(retard(t,5),retard(t,6));
  assert.equal((await replacer(api)).replanifiees,2);
  assert.deepEqual(t.crm_activites.map(a=>a.echeance.slice(0,10)),[decalage(1),decalage(1),jour,decalage(1),jour,decalage(1)]);
  assert.equal((await replacer(api)).replanifiees,0);
});

await test("Replanifier distingue les personnes inactives ou inconnues",async()=>{
  const {t,api}=await banc();
  seul(t,0);
  Object.assign(t.crm_equipe[0],{actif:false,role:"lecture"});
  for(const email of [commercial,"inconnue@exemple.test"])
    await assert.rejects(api("replanifier",{email}),{status:400,message:"Cette personne n'est pas active dans l'équipe : transférez ses actions ou réactivez-la."});
});

await test("Singulier à zéro sur la carte de Reconquête",async()=>{
  const {t,plan,score,nuit,api}=await banc();
  const phrase=async()=>(await api("synthese")).plans[0].phrase;
  t.crm_moteur_passages.push({mode:"nuit",statut:"termine",debut:jour,bilan:{plans:{apercu:{
    reconquete:{pharmacies:{silence:1,perdue:0},charge:[]}}}}});
  assert.match(await phrase(),/0 perdue à rappeler/);
  plan();score(1);await nuit();contacter(t);
  Object.assign(ligne(t),{statut:"sorti",sortie:jour,attendu:0.2});
  assert.equal(await phrase(),"0 retour ce mois-ci ; environ 0 se serait produit sans action.");
});

await test("Les cinq rangs ignorent les capacités nulles ou à zéro, sans réattribuer la fiche",async()=>{
  const {t,score,plan,nuit}=await banc();
  const p=plan(), c=t.crm_comptes[0];
  Object.assign(c,{commercial_email:commercial,commercial_odoo_email:commercial,departement:"75"});
  for(const m of t.crm_equipe) m.capacite_jour=null;
  const autre=t.crm_equipe.find(m=>m.role==="service_client");
  autre.capacite_jour=4;
  autre.territoires=[];
  assert.equal(assigner(c,p,t.crm_equipe),autre.email);
  t.crm_equipe.find(m=>m.email===commercial).capacite_jour=0;
  t.crm_equipe.find(m=>m.email===direction).capacite_jour=4;
  assert.equal(assigner(c,p,t.crm_equipe),direction);
  autre.territoires=["75"];
  score(1);await nuit();
  assert.equal(ligne(t).assigne_email,autre.email);
  assert.equal(c.commercial_email,commercial);
});

await test("Aperçu sans attribution puis capacité relue sans nouveau calcul",async()=>{
  const {t,score,nuit,api}=await banc(2);
  seul(t,null);
  t.crm_equipe[0].territoires=[];
  for(const c of t.crm_comptes) Object.assign(c,{commercial_email:null,commercial_odoo_email:null});
  t.crm_comptes[0].commercial_email=commercial;
  score(1);score(2);
  const plans=await nuit();
  const a=plans.apercu.reconquete;
  const n=PLANS_DEFAUT.reconquete.etapes.silence.length;
  assert.equal(a.charge.find(c=>!c.email)?.actions,n);
  t.crm_moteur_passages.push({mode:"nuit",statut:"termine",debut:jour,bilan:{plans}});
  t.crm_equipe[0].capacite_jour=4;
  const p=(await api("synthese")).plans[0];
  assert.equal(p.apercu.charge.find(c=>c.email===commercial).par_jour,4);
  assert.equal(p.etapes_restantes,2*n);
  assert.equal(p.jours_pour_ecouler,null);
  assert.equal(p.apercu.jours_pour_ecouler,null);
});

await test("La pause libère les dates et les suites, sans effacer une action ouverte",async()=>{
  const {t,plan,api}=await banc(3);
  seul(t,1);
  const premier=plan();
  plan("lancement");
  t.crm_plan_inscriptions=[1,2,3].map(n=>({id:id(700+n),compte_id:id(n),assigne_email:commercial,
    plan:n===3?"lancement":"reconquete",motif:n===3?"inscrite_tiede":"silence",rang:0,entree:decalage(-10),
    statut:n===1?"en_cours":"en_attente",sequence:[{delai:0},{delai:1}]}));
  t.crm_activites=[retard(t,1,{origine:"plan",inscription_id:id(701),rang_plan:0,echeance:date})];
  const dates=async()=>Object.fromEntries((await api("lister")).lignes.map(i=>[i.compte_id,i.date_estimee]));
  const avant=await dates();
  assert.ok(avant[id(2)]);
  premier.etat="en_pause";
  const apres=await dates();
  assert.equal(apres[id(2)],null);
  assert.equal(apres[id(3)],decalage(1));
  assert.ok(apres[id(3)]<avant[id(3)]);
});

await test("Un rappel passé puis replacé cède la place à une action plus ancienne",async()=>{
  const {t,api}=await banc();
  seul(t,1);
  t.crm_activites=[retard(t,1,{resultat_code:"rappeler",resultat:"2027-03-01 — À rappeler"})];
  await replacer(api);
  t.crm_activites.push(retard(t,2));
  await replacer(api);
  assert.deepEqual(t.crm_activites.map(a=>a.echeance.slice(0,10)),[decalage(1),jour]);
  t.crm_activites[0].resultat+="\n2027-03-10 — À rappeler\nNote fictive";
  t.crm_activites.push(retard(t,3),retard(t,4));
  await replacer(api);
  assert.equal(t.crm_activites[0].echeance.slice(0,10),decalage(1));
});

await test("Replanification interdite en lecture seule malgré la capacité",async()=>{
  const {t,api}=await banc();
  seul(t,4);
  t.crm_equipe[0].role="lecture";
  t.crm_activites=[retard(t,1)];
  await assert.rejects(replacer(api),e=>e.status===400 && e.message==="Cette personne est en lecture seule : transférez ses actions ou changez son rôle.");
});

await test("Replanifier exige uniquement une adresse et respecte les échéances déjà terminées",async()=>{
  const {t,api}=await banc();
  seul(t,1);
  t.crm_activites=[retard(t,1),retard(t,2,{statut:"fait",echeance:date,realise_at:decalage(-1)+"T11:00:00Z"})];
  await rejet(api("replanifier",{email:commercial,plan:"reconquete"}));
  await rejet(api("replanifier",{email:"invalide"}));
  assert.equal((await replacer(api)).jusqu_au,decalage(1));
  assert.equal(t.crm_activites[1].version,1);
});

await test("120 retards, trois lots, mêmes actions et un seul ajout à chaque historique",async()=>{
  const {t,api,req}=await banc();
  seul(t,7);
  t.crm_activites=Array.from({length:120},(_,n)=>{
    if(n%2===0) return retard(t,n);
    const inscription_id=id(5000+n);
    t.crm_plan_inscriptions.push({id:inscription_id,compte_id:id(1)});
    return retard(t,n,{origine:"plan",message_id:null,compte_id:id(1),inscription_id});
  });
  const modifier=req.stock.modifier;
  req.stock.modifier=(r,id,v,d,...suite)=>{
    assert.deepEqual(Object.keys(d).sort(),["echeance","resultat"]);
    assert.equal(v,1);
    return modifier(r,id,v,d,...suite);
  };
  for (const [nombre,reste] of [[50,70],[50,20],[20,0],[0,0]]) {
    const bilan=await replacer(api);
    assert.equal(bilan.replanifiees,nombre);
    assert.equal(bilan.restantes,reste);
  }
  assert.equal(t.crm_activites.length,120);
  for(const [n,a] of t.crm_activites.entries()){
    assert.equal(a.id,id(3000+n));
    assert.equal(a.statut,"a_faire");
    assert.equal(a.resultat,"Note fictive\n2027-03-10 — Replanifiée (prévue le 2027-03-02)");
    assert.equal(jourParis(a.echeance),ajouterJoursOuvres(jour,Math.floor(n/7)));
  }
});

await test("Les rappels futurs sont fixes, les autres actions ne sont jamais avancées",async()=>{
  const {api,t}=await banc();
  seul(t,1);
  t.crm_activites=[retard(t,1,{resultat_code:"rappeler",echeance:"2027-03-02T14:30:00Z"}),
    retard(t,2,{resultat_code:"rappeler",echeance:"2027-03-11T13:45:00Z"}),
    retard(t,3,{echeance:"2027-03-12T13:00:00Z"}),retard(t,4,{echeance:"2027-04-02T07:00:00Z"}),
    retard(t,5,{statut:"fait",realise_at:date}),retard(t,6,{origine:"saisie",message_id:null})];
  assert.deepEqual(await replacer(api),{replanifiees:2,restantes:0,jusqu_au:"2027-03-15"});
  assert.deepEqual(t.crm_activites.map(a=>a.echeance),["2027-03-12T14:30:00.000Z","2027-03-11T13:45:00Z",
    "2027-03-15T13:00:00.000Z","2027-04-02T07:00:00Z","2027-03-02T08:00:00Z","2027-03-02T08:00:00Z"]);
  assert.deepEqual(await replacer(api),{replanifiees:0,restantes:0,jusqu_au:null});
});

await test("Une clôture concurrente garde son résultat et ne bloque pas le lot",async()=>{
  const {t,req,api}=await banc();
  t.crm_activites=[retard(t,1),retard(t,2)];
  const modifier=req.stock.modifier;
  req.stock.modifier=async(r,cle,v,d,u,a)=>{
    if(cle===id(3001)) await modifier(r,cle,v,{statut:"fait",resultat:"Terminée"},u);
    return modifier(r,cle,v,d,u,a);
  };
  assert.equal((await replacer(api)).replanifiees,1);
  assert.equal(t.crm_activites[0].resultat,"Terminée");
  assert.equal(t.crm_activites[1].version,2);
});

await test("K9 et L4 : capacité zéro puis quatre, deux nuits et replanification pendant le calcul",async()=>{
  const {t,req,ctx,nuit,plan,score,api}=await banc(28);
  seul(t,4);
  plan().responsable_email=commercial;
  for(let n=1;n<=28;n++) score(n);
  await nuit();
  const ids=t.crm_activites.map(a=>a.id);
  assert.equal(ids.length,20);
  ctx.aujourdhui=ctx.date=decalage(7);
  req.maintenant=()=>new Date(ctx.aujourdhui+"T07:00:00Z");
  t.crm_equipe[0].capacite_jour=0;
  await nuit();
  await assert.rejects(replacer(api),{status:400,message:"Réglez d'abord la capacité de cette personne."});
  t.crm_equipe[0].capacite_jour=4;
  for(let n=0;n<2;n++){
    assert.equal((await nuit()).planifiees,0);
    assert.equal((await api("synthese")).charge[0].a_replanifier,20);
  }
  const toutes=req.stock.toutes;
  let pendant;
  req.stock.toutes=async(r,f)=>{
    const lignes=await toutes(r,f);
    if(r==="activites" && !f.statut && !pendant) pendant=await replacer(api);
    return lignes;
  };
  assert.equal((await nuit()).planifiees,0);
  assert.equal(pendant.replanifiees,20);
  assert.deepEqual(t.crm_activites.map(a=>a.id),ids);
  assert.equal((await api("synthese")).charge[0].a_replanifier,0);
  assert.equal((await replacer(api)).replanifiees,0);
  assert.ok(t.crm_activites.every(a=>a.version===2 && a.statut==="a_faire"));
});

await test("L1 : samedi avant Pâques, huit retards à 9 h après le changement d’heure",async()=>{
  const {t,req,api}=await banc();
  seul(t,2);
  req.maintenant=()=>new Date("2027-03-27T07:00:00Z");
  t.crm_activites=Array.from({length:8},(_,n)=>retard(t,n));
  assert.equal((await replacer(api)).replanifiees,8);
  for(const [n,a] of t.crm_activites.entries())
    assert.equal(a.echeance,ajouterJoursOuvres("2027-03-30",Math.floor(n/2))+"T07:00:00.000Z");
});

await test("K10 : trois semaines sans traitement, dates estimées après les retards et leurs suites",async()=>{
  const {t,req,plan,nuit,score,api}=await banc(6);
  seul(t,1);
  plan("reconquete",{horizon_planification:2}).responsable_email=commercial;
  for(let n=1;n<=6;n++) score(n);
  await nuit();
  req.maintenant=()=>new Date(decalage(21)+"T07:00:00Z");
  const file=await api("lister",{},{},{statut:"en_attente"});
  assert.deepEqual(file.lignes.map(i=>i.date_estimee),["2027-04-06","2027-04-07","2027-04-12","2027-04-13"]);
});

await test("Charge commune : promotions, conditions, témoins, préparation et pause",()=>{
  const plans=["actif","actif","preparation","en_pause"].map((etat,code)=>({etat,code}));
  const inscription={statut:"en_cours",assigne_email:commercial,sequence:[{}, {}, {condition:"score_faible"}],rang:1};
  const inscriptions=[{...inscription,plan:0},{...inscription,plan:1},{...inscription,plan:3},
    {...inscription,plan:1,temoin:true},{...inscription,plan:0,statut:"en_pause"}];
  const charges=capacite_jour=>chargesPlans(plans,[{email:commercial,capacite_jour}],inscriptions,[{origine:"promotion",statut:"a_faire",assigne_email:commercial}],
    {2:{charge:[{email:commercial,actions:4}]}});
  assert.deepEqual([...charges(2).values()],[{etapes:2,jours_pour_ecouler:3},{etapes:2,jours_pour_ecouler:3},
    {etapes:4,jours_pour_ecouler:5},{etapes:2,jours_pour_ecouler:4}]);
  assert.ok([...charges(0).values()].every(c=>c.jours_pour_ecouler===null));
});

async function simuler(b,jours) {
  const {t,ctx,req,nuit,finir}=b;
  for(let n=1;n<=jours;n++){
    ctx.aujourdhui=ctx.date=dateDe(jourIndex("2027-01-04")+n);
    req.maintenant=()=>new Date(ctx.date+"T10:00:00Z");
    await nuit();
    const dues=t.crm_activites.filter(a=>a.statut==="a_faire" && jourParis(a.echeance)<=ctx.date);
    assert.ok(dues.length<=4);
    for(const a of dues) await finir(a,a.canal==="telephone"?"joint":a.canal?"envoye":"sans_suite");
  }
}

await test("Dix silences puis dix potentiels, dix puis vingt jours pour une seule personne",async()=>{
  const {t,plan,score,nuit,api}=await banc(20);
  seul(t,4);
  plan("reconquete",{},modeles.reconquete.etapes).responsable_email=commercial;
  for(let n=1;n<=20;n++) score(n,n<=10?"silence":"potentiel");
  await nuit();
  assert.equal((await api("synthese")).plans[0].jours_pour_ecouler,10);
  plan("developpement",{},modeles.developpement.etapes).responsable_email=commercial;
  await nuit();
  const actifs=(await api("synthese")).plans.filter(p=>p.etat==="actif");
  assert.deepEqual(actifs.map(p=>[p.etapes_restantes,p.jours_pour_ecouler]),[[40,20],[40,20]]);
});

await test("K7 : les dix inscriptions de Développement gardent leur place après 40 actions",async()=>{
  const b=await banc(60);
  seul(b.t,4);
  const p=b.plan("developpement",{taille_max:10},modeles.developpement.etapes);
  p.responsable_email=commercial;
  for(let n=1;n<=60;n++) b.score(n,"potentiel");
  await simuler(b,85);
  assert.equal(b.t.crm_plan_inscriptions.length,10);
  assert.equal(b.t.crm_activites.filter(a=>a.statut==="fait").length,40);
  p.reglages.taille_max+=10;
  assert.equal((await b.nuit()).entrees,10);
});

await test("K8 : deux plans, même durée et les 80 actions des quatre premières semaines en Reconquête",async()=>{
  const b=await banc(100);
  seul(b.t,4);
  for(const code of ["reconquete","developpement"]) b.plan(code,{},modeles[code].etapes).responsable_email=commercial;
  for(let n=1;n<=100;n++) b.score(n,n<=60?"baisse":"potentiel");
  await simuler(b,28);
  const faites=b.t.crm_activites.filter(a=>a.statut==="fait");
  assert.equal(faites.length,80);
  const reconquete=new Set(b.t.crm_plan_inscriptions.filter(i=>i.plan==="reconquete").map(i=>i.id));
  assert.ok(faites.every(a=>reconquete.has(a.inscription_id)));
  const actifs=(await b.api("synthese")).plans.filter(p=>p.etat==="actif");
  const jours=Math.ceil(actifs.reduce((n,p)=>n+p.etapes_restantes,0)/4);
  assert.ok(jours>0);
  assert.deepEqual(actifs.map(p=>p.jours_pour_ecouler),[jours,jours]);
});

console.log("Plans CRM : "+ok+" ok, "+ko+" ko");
process.exit(ko ? 1 : 0);
