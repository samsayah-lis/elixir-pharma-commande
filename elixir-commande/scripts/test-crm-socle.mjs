import assert from "node:assert/strict";
let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; }
  catch (e) { ko++; console.error("✗", nom, e); }
}
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { creerBancCrm, creerBlobsMemoire } from "./banc/crm-banc.mjs";
import { stockMemoire } from "./push-stock-memoire.mjs";
import { jourReport } from "../netlify/functions/_crm-plans.js";
import { creerHandlerCrm } from "../netlify/functions/crm.js";
import { creerStockCrm, erreurCrm } from "../netlify/functions/_crm-stock.js";
import { actionsLot, ACTEUR_SYSTEME } from "../netlify/functions/_crm-regles.js";
import { lancerMoteur, alerterAdmins } from "../netlify/functions/crm-indicateurs-background.js";

globalThis.fetch = () => { throw new Error("Réseau interdit"); };
const date = new Date("2026-04-30T09:00:00Z");
const generation = magasin => [...magasin.entrees].find(([k]) => k.endsWith("/generation"))?.[1].data.numero || 0;
const apercu = "test--commandes-elixir.netlify.app";
const api = deps => {
  const h = creerHandlerCrm(deps);
  return async (action, options = {}, statut = 200, role = "admin", host = "") => {
    const r = await h({ httpMethod:"POST", headers:{ authorization:"Bearer crm-banc-"+role, host }, body:JSON.stringify({action,...options}) });
    assert.equal(r.statusCode, statut, action + " " + r.body.slice(0,200));
    const b = JSON.parse(r.body);
    return statut >= 400 ? b.error : b.donnees;
  };
};
await test("Routage et gardes", async () => {
  const b = await creerBancCrm({date});
  let appels = 0;
  const modules = Object.fromEntries(["scores","plans","fiches","canaux","promotions","objectifs","accueil"].map(nom =>
    [nom, { traiter: async ({u,ressource,verbe,b,stock,deps,maintenant,event}) => {
      appels++;
      assert.equal(deps.seriesSynchrone,true);
      assert.ok(u.email && stock.requete && deps.modules && maintenant && event.headers);
      assert.equal(b.action,ressource+"."+verbe);
      return { donnees:{nom,mobile:"+33600000001"}, statut:verbe==="lancer"?202:200 };
    } }]));
  const appel = api({...b.deps,modules});
  for (const action of actionsLot.filter(a => a !== "equipe.noms")) {
    const r = action.split(".")[0];
    const nom = ({intelligence:"scores",comptes:"fiches",messages:"canaux",oppositions:"canaux"})[r] ?? r;
    assert.equal((await appel(action,{},action==="intelligence.lancer"?202:200)).nom,nom);
  }
  assert.deepEqual(await appel("plans.action",{},200,"lecture"),{nom:"plans"});
  const avant = appels;
  await appel("plans.replanifier",{donnees:{email:b.utilisateurs.commercial.email}},403,"commercial");
  await appel("messages.envoyer",{},403,"lecture",apercu);
  await appel("oppositions.creer",{donnees:{canal:"tous"}},403,"commercial");
  for (const a of ["messages.valider","messages.envoyer","messages.marquer","promotions.cibler","intelligence.lancer","intelligence.reprise"])
    assert.equal(await appel(a,{},409,"admin",apercu),"Indisponible sur un aperçu : rien n'est envoyé ni calculé ici.");
  assert.equal(appels,avant);
});
await test("Intelligence transmet le mode synchrone aux séries sans modifier les dépendances", async () => {
  const b = await creerBancCrm({date});
  let recu;
  const series = { creerSeriesCrm(deps) {
    recu = deps.seriesSynchrone;
    return { sante: async () => ({mois:[]}), lireEtat: async () => null };
  } };
  const options = {...b.deps,seriesSynchrone:false,modules:{series}};
  await api(options)("intelligence.etat");
  assert.equal(recu,true);
  assert.equal(options.seriesSynchrone,false);
});
await test("Messages de conflit transmis à l’écran", async () => {
  const b = await creerBancCrm({date});
  const message = "Un calcul tourne depuis 04:30.";
  const appel = api({...b.deps,modules:{scores:{traiter:async () => { throw erreurCrm(409,message); }}}});
  assert.equal(await appel("intelligence.reprise",{},409),message);
  assert.equal(await appel("comptes.modifier",{id:b.tables.crm_comptes[0].id,version:2,donnees:{notes:"Test"}},409),
    "Conflit de version : rechargez l'enregistrement.");
});
await test("Équipe sans ligne admin", async () => {
  const b = await creerBancCrm({date}), appel = api(b.deps);
  b.tables.crm_equipe = b.tables.crm_equipe.filter(m => m.email !== b.utilisateurs.admin.email);
  b.tables.crm_equipe[0].actif = false;
  b.tables.crm_equipe[0].nom_affiche = b.tables.crm_equipe[0].email;
  b.tables.crm_equipe[1].nom_affiche = " ";
  for (const role of ["admin","commercial","service","lecture"]) {
    const { membres, moi } = await appel("equipe.noms",{},200,role);
    assert.deepEqual(moi.email,b.utilisateurs[role].email);
    assert.doesNotMatch(moi.nom_affiche,/@/);
    if (role==="admin") assert.equal(moi.nom_affiche,"Membre de l'équipe");
    assert.ok(membres.every(m => !m.nom_affiche.includes("@")));
    assert.equal(membres.filter(m => m.nom_affiche==="Membre de l'équipe").length,2);
    assert.equal(membres.length,b.tables.crm_equipe.length);
    assert.ok(membres.some(m => !m.actif));
    for (const m of membres) assert.deepEqual(Object.keys(m).sort(),["actif","email","nom_affiche","role"]);
  }
  await appel("equipe.lister",{},403,"lecture");
  const {id,version} = b.tables.crm_reglages[0];
  await appel("reglages.enregistrer",{id,version,donnees:{moteur:{}}},400);
});

async function activite({origine="plan",canal="telephone",tentative=0,panne,heure=date}={}) {
  const b = await creerBancCrm({date:heure}), t = b.tables, ordre = [];
  const compte_id = t.crm_comptes[0].id, id = randomUUID(), ref = randomUUID();
  const a = { id, version:1, compte_id, origine, canal, tentative, statut:"a_faire", titre:"Action fictive", type:"appel",
    assigne_email:b.utilisateurs.admin.email, auteur_email:b.utilisateurs.admin.email };
  if (origine==="plan") {
    a.inscription_id = ref;
    t.crm_plan_inscriptions.push({id:ref,compte_id});
  }
  if (origine==="promotion") {
    a.message_id = ref;
    t.crm_messages.push({id:ref});
  }
  t.crm_activites.push(a);
  const plans = {
    jourReport, verifierActivite: async () => { ordre.push("verification"); return {ok:panne!=="verification",texte:"Cette pharmacie n'est plus à contacter."}; },
    apresActivite: async ({activite}) => { ordre.push(activite.statut); if (panne==="apres") throw new Error(); },
    apresOpposition: async d => { ordre.push(d); },
  };
  const appel = api({...b.deps,modules:{plans},fetch:async (url,opts) => {
    if (url.includes("/crm_enregistrer_opposition")) {
      ordre.push("opposition");
      if (panne==="opposition") return Response.json({code:"23503"},{status:409});
    }
    if (opts.method==="PATCH") ordre.push("écriture");
    return b.deps.fetch(url,opts);
  }});
  const agir = (donnees,statut=200,verbe="terminer") => appel("activites."+verbe,{id,version:t.crm_activites.find(l=>l.id===id).version,donnees},statut);
  return { agir, ordre, t, compte_id, cache:b.cacheMagasin };
}
for (const origine of ["plan","promotion","saisie"]) await test("Non joint, lendemain plein : "+origine,async()=>{
  const {agir,t}=await activite({origine});
  const a=t.crm_activites.at(-1);
  t.crm_equipe.find(m=>m.email===a.assigne_email).capacite_jour=1;
  t.crm_activites.push({id:randomUUID(),origine:"promotion",assigne_email:a.assigne_email,statut:"a_faire",echeance:"2026-05-04T07:00:00Z"});
  await agir({resultat_code:"non_joint"});
  const report=t.crm_activites.find(x=>x.id===a.id);
  assert.equal(report.tentative,1);
  assert.equal(report.echeance,origine==="saisie"?"2026-05-04T12:00:00.000Z":"2026-05-05T12:00:00.000Z");
});
await test("Clôture du plan après deux appels sans réponse", async () => {
  const {agir} = await activite();
  await agir({resultat_code:"non_joint"});
  await agir({resultat_code:"non_joint"});
  const fin = await agir({resultat_code:"joint",resultat:"Contact établi"});
  assert.equal(fin.resultat,"2026-04-30 — Non joint\n2026-04-30 — Non joint\nContact établi");
});
await test("Promotion reportée avec note puis clôturée sans note", async () => {
  const {agir} = await activite({origine:"promotion"});
  await agir({resultat_code:"non_joint"});
  const report = await agir({resultat_code:"rappeler",rappel_le:"2026-05-04T13:00:00Z",resultat:"Après-midi"});
  assert.equal(report.resultat,"2026-04-30 — Non joint\n2026-04-30 — À rappeler\nAprès-midi");
  assert.equal((await agir({resultat_code:"joint",resultat:" "})).resultat,report.resultat);
});
await test("La note remplace le résultat d’une activité manuelle", async () => {
  const {agir} = await activite({origine:"saisie"});
  await agir({resultat_code:"non_joint"});
  assert.equal((await agir({resultat:"Contact établi"})).resultat,"Contact établi");
});
for (const origine of ["plan","promotion","saisie"]) await test("Champs réservés " + origine, async () => {
  const {agir,ordre} = await activite({origine});
  if (origine!=="saisie") {
    assert.equal(await agir({},400),"Choisissez un résultat pour cette action.");
    for (const statut of ["fait","annule"]) await agir({statut},400,"modifier");
  }
  for (const cle of "origine canal inscription_id rang_plan message_id script message objet tentative resultat_code frein".split(" "))
    await agir({[cle]:"test"},400,"modifier");
  assert.deepEqual(ordre,[]);
});
for (const [code,tentative,canal,echeance] of [
  ["joint",0,"telephone"],["sans_suite",0,null],["envoye",0,"whatsapp"],["interesse",0,null],["commande",0,"visite"],
  ["non_joint",0,"telephone","2026-05-04T12:00:00.000Z"],["non_joint",1,"telephone","2026-05-04T07:00:00.000Z"],
  ["non_joint",2,"telephone"],["rappeler",3,"telephone","2026-05-04T13:00:00Z"],["refus",0,"email"],
]) await test(code + " " + tentative, async () => {
  const {agir,ordre,cache} = await activite({canal,tentative,heure:tentative===1?new Date("2026-04-30T10:00:00Z"):date});
  const a = await agir({resultat_code:code,frein:code==="refus"?"prix":undefined,rappel_le:code==="rappeler"?echeance:undefined});
  assert.equal(a.statut,echeance?"a_faire":"fait");
  assert.equal(a.resultat_code,code);
  if (echeance) {
    assert.equal(a.tentative,tentative+1);
    assert.equal(a.echeance,echeance);
    if (code==="non_joint") assert.match(a.resultat,/2026-04-30/);
  } else assert.ok(a.realise_at);
  assert.deepEqual(ordre,[...(code==="envoye"?["verification"]:[]),"écriture",a.statut]);
  assert.equal(generation(cache),1);
});
await test("Contrôles avant écriture", async () => {
  const {agir,ordre} = await activite();
  for (const d of [{resultat_code:"envoye"},{resultat_code:"refus"},{resultat_code:"joint",ne_plus_contacter:true},
    ...[undefined,"2026-04-01T10:00:00Z","2026-07-01T10:00:00Z"].map(rappel_le=>({resultat_code:"rappeler",rappel_le}))]) await agir(d,400);
  assert.deepEqual(ordre,[]);
  assert.equal(await (await activite({tentative:9})).agir({resultat_code:"rappeler",rappel_le:"2026-05-01T12:00:00Z"},400),"Trop de reports.");
  assert.equal(await (await activite({canal:null})).agir({resultat_code:"refus",frein:"prix",ne_plus_contacter:true},400),"Cette action n'a pas de canal à refuser.");
});
for (const origine of ["plan","promotion"]) await test("Opposition " + origine, async () => {
  const {agir,ordre,t,compte_id,cache} = await activite({origine});
  await agir({resultat_code:"refus",frein:"prix",ne_plus_contacter:true});
  assert.deepEqual(ordre,["opposition","écriture",...(origine==="plan"?["fait"]:[]),{compte_id,canal:"telephone"}]);
  assert.equal(t.crm_oppositions.length,1);
  const o = t.crm_oppositions[0];
  assert.deepEqual([o.compte_id,o.canal,o.source,o.motif],[compte_id,"telephone","manuel","prix"]);
  assert.equal(generation(cache),1);
});
for (const panne of ["verification","opposition","apres"]) await test("Panne " + panne, async () => {
  const {agir,ordre,cache} = await activite({panne,canal:"email"});
  if (panne==="opposition") await agir({resultat_code:"refus",frein:"prix",ne_plus_contacter:true},400);
  else if (panne==="verification") assert.equal(await agir({resultat_code:"envoye"},409),"Cette pharmacie n'est plus à contacter.");
  else await agir({resultat_code:"sans_suite"});
  assert.deepEqual(ordre,panne==="apres"?["écriture","fait"]:[panne]);
  assert.equal(generation(cache),panne==="apres"?1:0);
});
const faux = fetch => creerStockCrm({fetch,url:"https://base.exemple.test",cle:"fictive",cacheMagasin:creerBlobsMemoire()});
for (const [code,status,attendu,texte] of [
  ["23503",409,400,/inexistante/],["23514",400,400,/invalide/],["22P02",400,400,/invalide/],
  ["23505",400,409,/existe déjà/],["40001",500,409,/a changé entre-temps/],[null,409,409,/existe déjà/],[null,500,503,/indisponible/],
]) await test("Erreur SQL "+code+" "+status, async () => {
  const stock = faux(async () => Response.json({code},{status}));
  await assert.rejects(stock.requete("comptes",{}), e => e.status===attendu && texte.test(e.message));
});
for (const code of ["PGRST205","PGRST202","42P01","42703"]) await test("Sonde "+code, async () => {
  let ms = 0, n = 0;
  const stock = creerStockCrm({url:"https://base.exemple.test",cle:"fictive",maintenant:()=>new Date(ms),
    fetch:async () => ++n===1 ? Response.json({code},{status:404}) : Response.json([])});
  assert.equal(await stock.schemaLot(),false);
  ms = 59999;
  assert.equal(await stock.schemaLot(),false);
  ms++;
  assert.equal(await stock.schemaLot(),true);
  ms *= 3;
  assert.equal(await stock.schemaLot(),true);
  assert.equal(n,2);
});
await test("Pages et ordres", async () => {
  const b = await creerBancCrm({date}), stock = creerStockCrm(b.deps);
  b.tables.crm_scores = Array.from({length:1001},()=>({compte_id:randomUUID()}));
  for (const [r,ordre] of Object.entries({scores:"compte_id.asc",promotion_cibles:"rang.asc,compte_id.asc",
    promotion_mesures:"promotion_id.asc",objectifs_realises:"objectif_id.asc"})) {
    const lignes = await stock.toutes(r);
    assert.equal(lignes.length,r==="scores"?1001:0);
    assert.equal(new URL(b.appels.at(-1).url).searchParams.get("order"),ordre);
  }
  assert.equal((await stock.requete("rapprochements",{limit:1})).lignes.length,Math.min(1,b.tables.crm_rapprochements.length));
  await assert.rejects(stock.requete("rapprochements",{},"POST"),{status:403});
});
const id = randomUUID(), ligne = {id,version:1}, jour = "2026-04-29", acteur = ACTEUR_SYSTEME;
const operations = [
  ["commencerMoteur","commencer_moteur",["nuit",jour],"mode date",ligne],
  ["publierScores","publier_scores",[id,jour,[{}]],"passage date scores",{ecrits:1,retires:0}],
  ["activerModele","activer_modele",[{}],"modele",ligne],
  ["entrerEnPlan","entrer_en_plan",[[{}]],"lignes",ligne,true],
  ["avancerInscription","avancer_inscription",[id,0,null,{}],"inscription rang_attendu activite changement",ligne,true],
  ["figerAudience","figer_audience",[id,1,[]],"promotion version cibles",ligne,true],
  ["mesurerPromotion","mesurer_promotion",[id,[],{},"provisoire"],"promotion cibles mesure etat",{cibles:0}],
  ["ouvrirEnvois","ouvrir_envois",[id,1,[]],"message version lignes",ligne,true],
  ["ouvrirActivites","ouvrir_activites",[id,1,[]],"message version activites",ligne,true],
  ["enregistrerOpposition","enregistrer_opposition",[id,"email",null,"manuel","prix","test@banc.test"],"compte canal empreinte source motif auteur",{creee:true},true],
  ["proposerObjectifs","proposer_objectifs",[[],false],"lignes remplacer",{ecrits:0},true],
  ["publierRealises","publier_realises",[[]],"lignes",{ecrits:0}],
  ["purgerPromotions","purger_promotions",[jour,jour],"envois_avant cibles_avant",{envois:1,cibles:2}],
  ["effacerCommunications","effacer_communications",[id],"compte",{envois:0,cibles:1,scores:1},true],
];
for (const [m,nom,valeurs,cles,retour,audit] of operations) await test(m, async () => {
  let appel;
  const cacheMagasin = creerBlobsMemoire();
  const stock = creerStockCrm({url:"https://base.exemple.test",cle:"fictive",cacheMagasin,fetch:async (url,opts)=>{
    appel = {url,opts};
    return Response.json([retour]);
  }});
  const args = m==="enregistrerOpposition" ? [{compte_id:id,canal:"email",empreinte:null,source:"manuel",motif:"prix",auteur_email:"test@banc.test"}] : valeurs.slice();
  if (audit) args.push(acteur,"plans.moteur");
  assert.deepEqual(await stock[m](...args),m==="entrerEnPlan"?[retour]:retour);
  assert.equal(new URL(appel.url).pathname,"/rest/v1/rpc/crm_"+nom);
  assert.equal(appel.opts.method,"POST");
  assert.deepEqual(JSON.parse(appel.opts.body),Object.fromEntries(cles.split(" ").map((c,i)=>["p_"+c,valeurs[i]])));
  if (audit) assert.equal(appel.opts.headers["x-crm-action"],"plans.moteur");
  assert.equal(generation(cacheMagasin),0);
});
await test("Passages et site", async () => {
  const b = await creerBancCrm({date}), stock = creerStockCrm(b.deps);
  const passage = await stock.commencerMoteur("nuit",jour);
  assert.equal(await stock.commencerMoteur("nuit",jour),null);
  assert.deepEqual(await stock.rpc("crm_commencer_moteur",{p_mode:"nuit",p_date:jour}),[]);
  for (const attendu of [true,false]) assert.equal(await stock.cloreMoteur(passage.id,{statut:"termine",bilan:{}}),attendu);
  assert.equal(b.tables.crm_moteur_passages[0].version,2);
  assert.deepEqual(await stock.configSite(["admin_promos"]),{admin_promos:b.tables.ec_config.find(l=>l.key==="admin_promos").value});
  const ids = Array.from({length:101},(_,i)=>i+1);
  assert.deepEqual(await stock.comptesSite(ids),b.tables.elixir_pharmacies.filter(p=>ids.includes(p.odoo_id)).map(({odoo_id,email})=>({odoo_id,email})));
  assert.equal(b.appels.filter(a=>a.url.includes("/elixir_pharmacies?")).length,2);
  assert.equal(generation(b.cacheMagasin),0);
});
for (const invalidationCache of [true,false]) await test("Invalidation "+invalidationCache,async () => {
  const b = await creerBancCrm({date}), stock = creerStockCrm({...b.deps,invalidationCache});
  const verifier = n => assert.equal(generation(b.cacheMagasin),invalidationCache?n:0);
  const c = await stock.creer("comptes",{nom:"Pharmacie fictive 01",odoo_id:9001,statut:"prospect"},acteur);
  verifier(1);
  await stock.modifier("comptes",c.id,c.version,{ville:"Ville fictive"},acteur);
  verifier(2);
  await stock.importerSuivi([],acteur);
  verifier(3);
  const fiche = {odoo_id:9001,nom:"Pharmacie fictive 02",mobile:"+33600000001"};
  const autre = {...fiche,odoo_id:9002};
  b.tables.crm_comptes[0].statut="hors_cible";
  const exclu = {...b.tables.crm_comptes[0]};
  assert.deepEqual(await stock.enregistrerFiches([fiche,autre,{...fiche,odoo_id:exclu.odoo_id}]),{crees:0,modifies:1,inchanges:0,ignores:2});
  assert.deepEqual(b.tables.crm_comptes[0],exclu);
  assert.equal((await stock.lire("comptes",c.id)).nom,c.nom);
  verifier(4);
  const n = b.appels.filter(a=>a.method!=="GET").length;
  assert.equal((await stock.enregistrerFiches([fiche])).inchanges,1);
  assert.equal(b.appels.filter(a=>a.method!=="GET").length,n);
  verifier(4);
  assert.equal((await stock.enregistrerFiches([autre],{creer:true})).crees,1);
  verifier(5);
  const {version,moteur} = await stock.reglagesMoteur();
  assert.equal(moteur.suspendu,false);
  assert.deepEqual(await stock.ecrireReglagesMoteur(version,"suspendu",true,acteur,"intelligence.suspendre"),
    {version:version+1,moteur:{...moteur,suspendu:true}});
  await assert.rejects(stock.ecrireReglagesMoteur(version,"suspendu",false,acteur,"intelligence.reprendre"),
    {status:409,message:"Conflit de version : rechargez l'enregistrement."});
  verifier(6);
});
await test("Fiches relues après conflit sans écraser un changement de statut", async () => {
  const b = await creerBancCrm({date});
  let essais = 0;
  const stock = creerStockCrm({...b.deps,fetch:async (url, opts) => {
    if (opts.method==="PATCH") {
      essais++;
      const c = b.tables.crm_comptes[0];
      c.version++;
      if (essais===4) c.statut="hors_cible";
    }
    return b.deps.fetch(url,opts);
  }});
  const bilan = await stock.enregistrerFiches([{odoo_id:1,mobile:"+33600000001"}]);
  assert.equal(bilan.ignores,1);
  assert.equal(essais,4);
  assert.equal(b.tables.crm_comptes[0].mobile,undefined);
  assert.equal(generation(b.cacheMagasin),0);
});
for (const schemaLot of [false,true]) await test("Synthèses et comptes, schéma "+schemaLot,async () => {
  const b = await creerBancCrm({date,schemaLot}), appel = api(b.deps), t = b.tables;
  const base = t.crm_activites[0];
  t.crm_activites = Array.from({length:5000},(_,i)=>({...base,id:randomUUID(),type:"tache",assigne_email:"admin@banc.test",
    statut:"a_faire",realise_at:null,created_at:i===0?"2026-04-29":"2026-04-01",...(schemaLot?{origine:i===0?"plan":"saisie",script:"Long texte fictif"}:{})}));
  const select = "id,compte_id,titre,type,echeance,realise_at,statut,resultat,auteur_email,assigne_email,notes,contact_id,opportunite_id,version,created_at,updated_at,import_empreinte"+(schemaLot?",origine,inscription_id":"");
  for (const action of ["accueil.synthese","tableau.synthese"]) {
    b.appels.length=0;
    await appel(action);
    const lectures=b.appels.filter(a=>a.url.includes("/crm_activites?"));
    assert.ok(lectures.length>=6);
    for (const a of lectures) assert.equal(new URL(a.url).searchParams.get("select"),select);
  }
  const score = {compte_id:base.compte_id,etape_vie:"reguliere",alerte:"gamme",plan_conseille:"reconquete",enjeu:90};
  if (schemaLot) t.crm_scores.push(score);
  const {lignes} = await appel("comptes.lister",{filtres:schemaLot?{etape_vie:"reguliere",alerte:"gamme",plan_conseille:"reconquete",tri:"enjeu"}:{limite:100}});
  assert.equal(lignes.find(c=>c.id===base.compte_id).derniere_activite,schemaLot?"2026-04-01":"2026-04-29");
  if (schemaLot) {
    const comptes = await appel("comptes.lister",{filtres:{tri:"enjeu",sens:"desc"}});
    assert.equal(comptes.lignes[0].enjeu,90);
    assert.equal(comptes.lignes[1].enjeu,null);
  }
  for (const tri of schemaLot ? ["ca","enjeu"] : ["ca"]) for (const sens of ["asc","desc"]) {
    b.appels.length=0;
    await appel("comptes.lister",{filtres:{tri,sens}});
    assert.ok(b.appels.some(a=>new URL(a.url).searchParams.get("order")===tri+"."+sens+".nullslast,id.asc"));
  }
  if (schemaLot) assert.equal(lignes[0].enjeu,90);
  const {id,version} = t.crm_equipe[1];
  const membre = await appel("equipe.enregistrer",{id,version,donnees:{capacite_jour:8}});
  assert.equal(membre.capacite_jour,schemaLot?8:undefined);
});
await test("Lancement vers la production",async () => {
  const sorties = [];
  const fetch = async (url,opts) => { sorties.push({url,opts}); return new Response(null,{status:202}); };
  await assert.rejects(lancerMoteur(undefined,{fetch,env:{}}),{status:503});
  assert.equal(sorties.length,0);
  for (const URL of [undefined,"https://"+apercu,"http://site.exemple.test","https://elixir-commande.expepharma.com"]) {
    assert.deepEqual(await lancerMoteur(undefined,{fetch,env:{URL,CRON_SECRET:"fictif",DEPLOY_PRIME_URL:"https://"+apercu}}),{lance:true});
    const {url,opts} = sorties.at(-1);
    assert.equal(url,(URL?.startsWith("https://elixir-")?URL:"https://commandes-elixir.netlify.app")+"/.netlify/functions/crm-moteur-background");
    assert.equal(opts.headers["x-cron-secret"],"fictif");
    assert.deepEqual(JSON.parse(opts.body),{mode:"nuit"});
  }
});
await test("Notification réservée aux administrateurs",async () => {
  const stock=stockMemoire({lignes:[{role:"admin"},{role:"pharmacie"}]}), envois=[];
  const push={stock,config:()=>({ok:false}),envoyer:async (lignes,texte)=>{envois.push({lignes,message:JSON.parse(texte)});return {envoyes:1};}};
  assert.equal(await alerterAdmins({push}),false);
  push.config=()=>({ok:true,cles:{}});
  assert.equal(await alerterAdmins({push}),true);
  stock.abonnements.admins=async()=>{throw new Error();};
  assert.equal(await alerterAdmins({push}),false);
  assert.equal(envois.length,1);
  assert.deepEqual(envois[0].lignes.map(l=>l.role),["admin"]);
  assert.equal(envois[0].message.titre,"CRM : calcul de la nuit en échec");
  assert.equal(envois[0].message.corps,"Ouvrez Réglages, État du calcul.");
});
await test("Imports transitifs",()=>{
  const interdits=["auth.js","_chat-perimetre.js","_crm-acces.js","crm-indicateurs-background.js",
    ..."series fiches moteur scores plans promotions canaux objectifs accueil contenus".split(" ").map(n=>"_crm-"+n+".js")];
  const vus=new Set();
  function visiter(f) {
    assert.ok(!interdits.includes(basename(f)),f);
    if (vus.has(f)) return;
    vus.add(f);
    const source=readFileSync(f,"utf8");
    for (const m of source.matchAll(/\b(?:(?:import|export)\s+(?:[^;'"`]*?\sfrom\s*)?|(?:import|require)\s*\(\s*)["'](\.[^"']+)["']/g))
      visiter(join(dirname(f),m[1]));
  }
  for(const n of ["stock","regles","jeton","calendrier","objectif-mois"]) visiter("netlify/functions/_crm-"+n+".js");
  assert.ok(vus.has("netlify/functions/_crm-cache.js"));
});
console.log(`CRM socle : ${ok} ok, ${ko} ko`);
process.exit(ko ? 1 : 0);
