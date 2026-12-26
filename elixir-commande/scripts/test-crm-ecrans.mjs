import { LEXIQUE, libelle, infobulle } from '../src/crm/lexique.js';
// Tests hors ligne du client utilisé par les écrans, contre les vraies fonctions du banc.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { libelleMois,positionInfobulle,jourParis,semaine,mesEcheances,estEnRetard,alertesComptes,pipeline,repartition,activiteEquipe,agenda,contactsFiltres } from '../src/crm/logique.js';
import { creerBancCrm } from './banc/crm-banc.mjs';
import { creerClient, peutAfficher, csvPage, lireToutes, chargerEcran } from '../src/crm/client.js';
globalThis.fetch = () => { throw new Error('Réseau interdit'); };
let ok = 0, ko = 0;
async function test(nom, fn) { try { await fn(); ok++; } catch (e) { ko++; console.error('✗',nom,e); } }
const banc = await creerBancCrm();
const http = async (url, opts = {}) => {
  const r = await banc.repondre({ fn:url.split('/').at(-1),methode:opts.method,corps:opts.body,entetes:Object.fromEntries(Object.entries(opts.headers || {}).map(([k,v]) => [k.toLowerCase(),v])) });
  assert.ok(r,'Route simulée'); return new Response(r.texte,{ status:r.statut,headers:r.entetes });
};
for (const nom of ['admin','commercial','service','lecture']) await test(`banc ${nom} : connexion, liste, fiche, marge, saisie selon droits`, async () => {
  let session;
  const client = creerClient({ http,session:null,enregistrer:s => { session=s; } });
  await client.connexion(`${nom}@banc.test`,'mot-de-passe-inventé'); assert.ok(session.token);
  const moi = await client.appel('moi'), u = moi.utilisateur;
  assert.equal(u.role,nom === 'service' ? 'service_client' : nom);
  const comptes = (await client.appel('comptes.lister',{ filtres:{ tri:'nom',sens:'asc',limite:20 } })).donnees;
  assert.equal(comptes.total,60); assert.equal(comptes.lignes.length,20);
  const id = comptes.lignes[0].id;
  const compte = (await client.appel('comptes.lire',{ id })).donnees; assert.equal(compte.nom,'Pharmacie fictive 01');
  const i = (await client.appel('indicateurs.compte',{ id })).donnees;
  assert.equal(i.historique.length,5); assert.equal(i.dernier.donnees.ca_mois.length,13);
  assert.equal(JSON.stringify(i).includes('"marge"'),nom === 'admin');
  assert.equal(peutAfficher(moi.droits,u,'marge','lire'),nom === 'admin');
  const action = () => client.appel('activites.creer',{ donnees:{ compte_id:id,type:'note',titre:`Note fictive ${nom}` } });
  if (nom === 'lecture') { assert.equal(peutAfficher(moi.droits,u,'activites','creer'),false); await assert.rejects(action,e => e.status === 403); }
  else {
    const a = (await action()).donnees; assert.equal(a.auteur_email,u.email);
    assert.equal(peutAfficher(moi.droits,u,'activites','terminer',a),true);
    const fin = (await client.appel('activites.terminer',{ id:a.id,version:a.version })).donnees; assert.equal(fin.statut,'fait');
    await assert.rejects(() => client.appel('activites.modifier',{ id:a.id,version:a.version,donnees:{ titre:'Version périmée' } }),e => e.status === 409 && e.message.includes('rechargées'));
    assert.ok(banc.tables.crm_journal.some(j => j.objet_id === a.id));
  }
  assert.equal((await client.appel('comptes.commandes',{ id })).donnees.length,1);
  assert.equal((await client.appel('comptes.factures',{ id })).donnees[1].montant_ht,-12);
  client.deconnexion(); assert.equal(session,null);
});
await test('banc : écritures contact, opportunité, notes Odoo ; filtres et tri', async () => {
  const client = creerClient({ http,session:null,enregistrer:() => {} }); await client.connexion('commercial@banc.test','inventé');
  const c = banc.tables.crm_comptes[0];
  const contact = (await client.appel('contacts.creer',{ donnees:{ compte_id:c.id,nom:'Contact fictif ajouté',email:'contact-ajoute@exemple.test' } })).donnees;
  assert.equal((await client.appel('contacts.modifier',{ id:contact.id,version:contact.version,donnees:{ principal:true } })).donnees.principal,true);
  const o = (await client.appel('opportunites.creer',{ donnees:{ compte_id:c.id,titre:'Projet fictif ajouté' } })).donnees;
  assert.equal((await client.appel('opportunites.modifier',{ id:o.id,version:o.version,donnees:{ etape:'proposition' } })).donnees.etape,'proposition');
  assert.equal((await client.appel('comptes.modifier',{ id:c.id,version:c.version,donnees:{ notes:'Note CRM fictive modifiée',etiquettes:['Fictif','Essai'] } })).donnees.notes,'Note CRM fictive modifiée');
  await assert.rejects(() => client.appel('comptes.modifier',{ id:c.id,version:c.version,donnees:{ nom:'Interdit' } }),e => e.status === 403);
  const d = (await client.appel('comptes.lister',{ filtres:{ recherche:'fictive',departement:'75',commercial_email:'commercial@banc.test',tri:'ca',sens:'desc',limite:5 } })).donnees;
  assert.equal(d.lignes.length,5); assert.ok(d.lignes.every((r,j) => r.departement === '75' && (!j || d.lignes[j-1].ca >= r.ca)));
});
await test('renouvellement concurrent unique et nouvelle tentative', async () => {
  let n = 0, session;
  const client = creerClient({ session:{ token:'expire',refresh_token:'crm-refresh-commercial' },enregistrer:s => { session=s; },http:async (url,opts) => { if(url.endsWith('admin-refresh')) n++; return http(url,opts); } });
  const [a,b] = await Promise.all([client.appel('moi'),client.appel('moi')]);
  assert.equal(a.utilisateur.role,'commercial'); assert.equal(b.utilisateur.role,'commercial'); assert.equal(n,1); assert.equal(session.token,'crm-banc-commercial');
});
await test('403 sans renouvellement ; panne conserve la session ; session invalide effacée', async () => {
  let n=0, session='inchangée';
  const client=creerClient({ session:{ token:'fictif',refresh_token:'fictif' },enregistrer:s => { session=s; },http:async () => { n++;return new Response('{"error":"Droit refusé"}',{status:403}); } });
  await assert.rejects(() => client.appel('moi'),e => e.status===403);assert.equal(n,1);
  for (const status of [503,200]) {
    const c=creerClient({ session:{ token:'fictif',refresh_token:'fictif' },enregistrer:s => { session=s; },http:async url => url.endsWith('admin-refresh') ? new Response('{"success":false}',{status}) : new Response('{}',{status:401}) });
    await assert.rejects(() => c.appel('moi')); assert.equal(session,status===503?'inchangée':null);
  }
});
await test('déconnexion pendant renouvellement : ne ressuscite pas la session', async () => {
  let liberer, session, signal;
  const pret = new Promise(r => { signal=r; });
  const client=creerClient({ session:{ token:'expire',refresh_token:'fictif' },enregistrer:s => { session=s; },http:async url => {
    if (url.endsWith('admin-refresh')) { signal(); await new Promise(r => { liberer=r; }); return new Response('{"success":true,"token":"nouveau"}'); }
    return new Response('{}',{status:401});
  } });
  const p=client.appel('moi'); await pret; client.deconnexion();liberer(); await assert.rejects(() => p); assert.equal(session,null);
});
await test('mode intégré utilise uniquement adminFetch', async () => {
  const client=creerClient({ session:null,http:() => assert.fail('HTTP autonome'),enregistrer:() => assert.fail('stockage autonome'),adminFetch:(url,opts) => http(url,{ ...opts,headers:{ ...opts.headers,Authorization:'Bearer essai-jeton-admin' } }) });
  assert.equal((await client.appel('moi')).utilisateur.role,'admin');
});
await test('CSV français : échappement des guillemets et formules', () => {
  const csv=csvPage([{ nom:'=FICTIF',ville:'Ville "inventée"; test' }],[{key:'nom',label:'Nom'},{key:'ville',label:'Ville'}]);
  assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.includes('"\'=FICTIF"'));assert.ok(csv.includes('"Ville ""inventée""; test"'));
});
await test('semaines : lundi, dimanche, année et changement d’heure à Paris', () => {
  assert.deepEqual(semaine('2027-01-01'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
  assert.equal(semaine('2026-11-22')[0],'2026-11-16');assert.equal(semaine('2026-11-22',1)[0],'2026-11-23');
  assert.equal(jourParis('2026-03-29T22:30:00Z'),'2026-03-30');assert.equal(jourParis('2026-10-25T23:30:00Z'),'2026-10-26');
  assert.equal(jourParis(null),null);assert.equal(jourParis('invalide'),null);
});
await test('mes échéances : groupes sans doublons, statuts, assignation et heures', () => {
  const maintenant='2026-11-18T10:00:00Z',base={type:'tache',statut:'a_faire',assigne_email:'commercial@exemple.test'},lignes=[
    {...base,id:'retard',echeance:'2026-11-18T09:00:00Z'}, {...base,id:'jour',echeance:maintenant},
    {...base,id:'semaine',type:'rendez_vous',echeance:'2026-11-22T17:00:00Z'}, {...base,id:'plus-tard',echeance:'2026-11-23T09:00:00Z'},
    {...base,id:'fait',statut:'fait',echeance:'2026-11-01T09:00:00Z'}, {...base,id:'annule',statut:'annule',echeance:'2026-11-01T09:00:00Z'},
    {...base,id:'autre',assigne_email:'autre@exemple.test',echeance:'2026-11-18T09:00:00Z'}, {...base,id:'note',type:'note',echeance:'2026-11-18T09:00:00Z'}, {...base,id:'sans-date'},
  ];
  const g=mesEcheances(lignes,base.assigne_email,maintenant);assert.deepEqual(Object.fromEntries(Object.entries(g).map(([k,v])=>[k,v.map(a=>a.id)])),{retard:['retard'],jour:['jour'],semaine:['semaine']});
  assert.equal(estEnRetard(lignes[1],maintenant),false);assert.equal(estEnRetard(lignes[4],maintenant),false);
  const jours=agenda(lignes,semaine(maintenant));assert.equal(jours.length,7);assert.ok(jours[2].lignes.some(a=>a.id==='jour'));assert.ok(!jours.some(j=>j.lignes.some(a=>a.id==='sans-date')));
});
await test('alertes : seuil strict, comptes anciens, nouvelles, portefeuille et archives', () => {
  const base={id:'a',odoo_id:1,statut:'client',archive:false,commercial_email:'commercial@exemple.test',created_at:'2026-09-01T10:00:00Z'};
  const comptes=[{...base,indicateurs:{ca:49,prev:100,action:'2 – Accueil : cliente depuis moins de deux mois'},derniere_activite:'2026-10-23T10:00:00Z'},
    {...base,id:'b',commercial_email:'autre@exemple.test',indicateurs:{ca:50,prev:100}}, {...base,id:'c',statut:'ancien_client',indicateurs:{ca:0,prev:0}},
    {...base,id:'d',archive:true,indicateurs:{ca:0,prev:100}}, {...base,id:'e',statut:'hors_cible',indicateurs:{ca:0,prev:100}}, {...base,id:'f',created_at:'2026-11-22T09:00:00Z'},
    {...base,id:'g',derniere_activite:'2026-11-21T10:00:00Z',indicateurs:{ca:1,prev:0}},
  ];
  const a=alertesComptes(comptes,base.commercial_email,'2026-11-22T12:00:00Z');
  assert.deepEqual(a.baisse.map(c=>c.id),['a']);assert.deepEqual(a.sansAchat.map(c=>c.id),['c']);assert.deepEqual(a.nouvelles.map(c=>c.id),['a']);assert.deepEqual(a.sansActivite.map(c=>c.id),['a','c']);
});
await test('pipeline : montants, probabilité nulle ou absente, toutes les étapes, sans mutation', () => {
  const lignes=[{etape:'proposition',montant_mensuel_estime:100,probabilite:25},{etape:'proposition',montant_mensuel_estime:80,probabilite:0},{etape:'proposition',montant_mensuel_estime:20},{etape:'gagnee',montant_mensuel_estime:50,probabilite:100},{etape:'perdue',montant_mensuel_estime:30,probabilite:0}],avant=structuredClone(lignes),p=pipeline(lignes);
  assert.equal(p.length,7);assert.equal(p.find(c=>c.etape==='proposition').total,200);assert.equal(p.find(c=>c.etape==='proposition').pondere,25);assert.equal(p.find(c=>c.etape==='gagnee').pondere,50);assert.equal(p[0].total,0);assert.deepEqual(lignes,avant);
});
await test('activité équipe : fenêtres glissantes, dates futures exclues, attribution explicite', () => {
  const base={statut:'fait',auteur_email:'auteur@exemple.test',assigne_email:'assigne@exemple.test'},r=activiteEquipe([
    {...base,realise_at:'2026-11-15T10:00:00Z'}, {...base,realise_at:'2026-10-23T10:00:00Z'}, {...base,realise_at:'2026-10-23T09:59:00Z'},
    {...base,realise_at:'2026-11-23T10:00:00Z'}, {...base,statut:'a_faire',realise_at:'2026-11-21T10:00:00Z'}, {...base,assigne_email:null,realise_at:'2026-11-22T10:00:00Z'},
  ],'2026-11-22T10:00:00Z');
  assert.deepEqual(r,[{personne:'assigne@exemple.test',jours7:1,jours30:2},{personne:'auteur@exemple.test',jours7:1,jours30:1}]);
});
await test('contacts : recherche transversale, filtres et tri par compte', () => {
  const comptes=[{id:'1',nom:'Pharmacie fictive Z'},{id:'2',nom:'Pharmacie fictive A'}],contacts=[{id:'c1',nom:'Contact fictif',fonction:'titulaire',compte_id:'1'},{id:'c2',nom:'Autre fictif',fonction:'adjoint',compte_id:'2'}];
  assert.deepEqual(contactsFiltres(contacts,comptes,{recherche:'fictive A'}).map(c=>c.id),['c2']);assert.equal(contactsFiltres(contacts,comptes,{recherche:'TITULAIRE'}).length,1);
  assert.deepEqual(contactsFiltres(contacts,comptes,{tri:'compte'}).map(c=>c.id),['c2','c1']);assert.equal(contactsFiltres(contacts,comptes,{compte:'2',fonction:'titulaire'}).length,0);
});
await test('répartitions : valeurs manquantes et comptes archivés', () => {
  assert.deepEqual(repartition([{indicateurs:{profil:'A'}},{indicateurs:{profil:'A'}},{indicateurs:null},{archive:true,indicateurs:{profil:'B'}}],'profil'),[['A',2],['Non calculé',1]]);
});
await test('lecture complète : pagination au-delà de 100, stabilité et annulation', async () => {
  const rows=Array.from({length:205},(_,id)=>({id:String(id)})),pages=[];
  const appel=async(action,{filtres:f})=>{pages.push(f.page);assert.equal(action,'contacts.lister');return {donnees:{lignes:rows.slice((f.page-1)*100,f.page*100),total:205,limite:100}};};
  assert.equal((await lireToutes(appel,'contacts')).length,205);assert.deepEqual(pages,[1,2,3]);pages.length=0;assert.deepEqual(await lireToutes(appel,'contacts',{},()=>false),[]);assert.equal(pages.length,0);
});
await test('banc : toutes les rubriques lisibles, réglages et recherche réservés, marge masquée', async () => {
  for(const nom of ['admin','commercial','service','lecture']){
    const client=creerClient({http,session:null,enregistrer:()=>{}});await client.connexion(`${nom}@banc.test`,'inventé');
    for(const r of ['comptes','contacts','activites','opportunites'])assert.ok((await lireToutes(client.appel,r)).length>0);
    const global=(await client.appel('indicateurs.global')).donnees;assert.ok(global.objectif_mensuel_global>0);assert.equal(global.historique.length,17);assert.equal(Object.hasOwn(global.dernier.donnees,'marge'),nom==='admin');
    for(const [action,extra] of [['equipe.lister',{}],['reglages.lire',{}],['journal.lister',{}],['equipe.chercher',{donnees:{email:'nouveau@banc.test'}}]]){
      if(nom==='admin')assert.ok((await client.appel(action,extra)).donnees);else await assert.rejects(()=>client.appel(action,extra),e=>e.status===403);
    }
  }
});
await test('banc : ajout membre Auth, changement du rôle, réglages, relance, journal', async () => {
  const client=creerClient({http,session:null,enregistrer:()=>{}});await client.connexion('admin@banc.test','inventé');
  const user=(await client.appel('equipe.chercher',{donnees:{email:'NOUVEAU@banc.test'}})).donnees;
  const m=(await client.appel('equipe.enregistrer',{donnees:{...user,nom_affiche:'Nouveau membre fictif',role:'commercial',territoires:['2A','971'],objectif_mensuel:456,actif:true}})).donnees;
  assert.equal(banc.utilisateurs.nouveau.app_metadata.role,'commercial');
  const n=creerClient({http,session:null,enregistrer:()=>{}});await n.connexion('nouveau@banc.test','inventé');assert.equal((await n.appel('moi')).utilisateur.role,'commercial');
  await client.appel('equipe.enregistrer',{id:m.id,version:m.version,donnees:{role:'lecture',actif:false}});assert.equal((await n.appel('moi')).utilisateur.role,'lecture');
  const r=(await client.appel('reglages.lire')).donnees;
  await client.appel('reglages.enregistrer',{id:r.id,version:r.version,donnees:{objectif_mensuel_global:54321,jalons:{'2027-01-01':65432},territoire_indicateurs:['2A','971'],cibles_indicateurs:{fond_de_rayon:111,specialites_cheres:222,glp1:333,seuil_demande_isolee:44,origine:'Test inventé'}}});
  assert.equal((await client.appel('indicateurs.global')).donnees.objectif_mensuel_global,54321);
  assert.equal((await client.appel('indicateurs.relancer')).lance,true);assert.ok((await client.appel('indicateurs.etat')).donnees);
  const j=(await client.appel('journal.lister',{filtres:{objet:'equipe'}})).donnees;assert.ok(j.lignes.some(j=>j.objet_id===m.id));assert.ok(j.lignes.every(j=>j.objet==='equipe'));
});

await test('grand volume : cinq écrans, un appel chacun et parité avec les listes complètes', async () => {
  const date=new Date('2026-11-22T10:00:00Z'),grand=await creerBancCrm({date,volume:'grand'});
  assert.equal(grand.tables.crm_comptes.length,3000);
  assert.equal(grand.tables.crm_contacts.length,8000);
  assert.equal(grand.tables.crm_activites.length,2000);
  let nombre=0;
  const appel=async(action,extra={})=>{
    nombre++;
    const r=await grand.repondre({fn:'crm',corps:{action,...extra},entetes:{authorization:'Bearer crm-banc-admin'}});
    assert.equal(r.statut,200,r.texte);return JSON.parse(r.texte);
  };
  const compter=async(fn)=>{const avant=nombre,resultat=await fn();return {resultat,nombre:nombre-avant};};
  const comptes=await compter(async()=>[...await lireToutes(appel,'comptes'),...await lireToutes(appel,'comptes',{archive:true})]);
  const contacts=await compter(()=>lireToutes(appel,'contacts'));
  const activites=await compter(()=>lireToutes(appel,'activites'));
  const opportunites=await compter(()=>lireToutes(appel,'opportunites'));
  const global=(await appel('indicateurs.global')).donnees;
  const ancien={tableau:comptes.nombre+activites.nombre+opportunites.nombre+1,accueil:comptes.nombre+activites.nombre,
    contacts:comptes.nombre+contacts.nombre,activites:comptes.nombre+activites.nombre,opportunites:comptes.nombre+opportunites.nombre};
  const nouveaux={};
  grand.appels.length=0;
  for(const ecran of Object.keys(ancien)){
    const filtres=ecran==='opportunites'?{vue_tableau:true}:{page:1,limite:25};
    const {resultat,nombre:n}=await compter(()=>chargerEcran(appel,ecran,filtres));
    assert.equal(n,1);nouveaux[ecran]=resultat;
    console.log(`  ${ecran} : ${ancien[ecran]} → ${n} appel API (grand volume)`);
  }
  const lectures=grand.appels.map(a=>new URL(a.url)).filter(u=>u.pathname.endsWith('/crm_comptes_indicateurs'));
  assert.ok(lectures.length>2);
  assert.ok(lectures.every(u=>u.searchParams.get('limit')==='1000'));
  assert.ok(lectures.some(u=>u.searchParams.get('offset')==='2000'));
  assert.ok(lectures.every(u=>!u.searchParams.get('select').split(',').includes('*')));
  const statuts=new Map();
  for(const c of comptes.resultat.filter(c=>!c.archive))statuts.set(c.statut,(statuts.get(c.statut)||0)+1);
  assert.deepEqual(nouveaux.tableau,{
    repartitions:{profil:repartition(comptes.resultat,'profil'),action:repartition(comptes.resultat,'action'),statut:[...statuts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))},
    pipeline:pipeline(opportunites.resultat).map(({lignes,...col})=>({...col,nombre:lignes.length})),
    equipe:activiteEquipe(activites.resultat,date),global,
  });
  const email=grand.utilisateurs.admin.email,noms=new Map(comptes.resultat.map(c=>[c.id,c.nom]));
  const bornes=(groupes,comptes)=>Object.fromEntries(Object.entries(groupes).map(([k,l])=>[k,{total:l.length,lignes:l.slice(0,50).map(x=>comptes?{id:x.id,compte_id:x.id,compte_nom:x.nom}:{...x,compte_nom:noms.get(x.compte_id)})}]));
  assert.deepEqual(nouveaux.accueil,{taches:bornes(mesEcheances(activites.resultat,email,date),false),alertes:bornes(alertesComptes(comptes.resultat,email,date),true)});
  assert.ok(Object.values(nouveaux.accueil.alertes).some(g=>g.total>50));
  assert.equal(nouveaux.contacts.contacts.length,25);
  assert.equal(nouveaux.contacts.total,8000);
  assert.equal(nouveaux.activites.total,2000);
  assert.equal(nouveaux.opportunites.opportunites.length,210);
  assert.equal(nouveaux.opportunites.total,opportunites.resultat.length);
  for(const col of nouveaux.opportunites.colonnes){
    const attendu=pipeline(opportunites.resultat).find(c=>c.etape===col.etape);
    assert.equal(col.nombre,attendu.lignes.length);assert.equal(col.total,attendu.total);assert.equal(col.pondere,attendu.pondere);
    assert.ok(col.lignes.length<=30);
  }
  for(const ecran of ['contacts','activites','opportunites']) for(const l of nouveaux[ecran][ecran]) assert.equal(l.compte_nom,noms.get(l.compte_id));
});
await test('mois français : première barre, janvier et passage d’année', () => {
  assert.deepEqual(libelleMois('2025-11',true), { complet:'novembre 2025',court:'nov.',annee:'2025' });
  assert.deepEqual(libelleMois('2025-12'), { complet:'décembre 2025',court:'déc.',annee:'' });
  assert.deepEqual(libelleMois('2026-01'), { complet:'janvier 2026',court:'janv.',annee:'2026' });
  assert.equal(libelleMois('2026-02').complet,'février 2026');
  assert.deepEqual(libelleMois('2026-13'), { complet:'Mois inconnu',court:'—',annee:'' });
});
await test('infobulle contenue dans le graphique, téléphone et grand écran', () => {
  for (const largeur of [300,343,650,1000]) {
    for (const centre of [largeur / 26,largeur / 2,largeur * 25 / 26]) {
      for (const sommet of [80,210]) {
        const p = positionInfobulle({ centre,sommet,largeur });
        assert.ok(p.gauche >= 4);
        assert.ok(p.gauche + p.largeur <= largeur - 4);
        assert.ok(p.haut >= 4);
        assert.ok(p.haut + 64 < sommet);
      }
    }
  }
  assert.deepEqual(positionInfobulle({ centre:150,sommet:210,largeur:300 }), { gauche:60,haut:138,largeur:180 });
  assert.equal(positionInfobulle({ centre:20,sommet:10,largeur:100 }).largeur,92);
  assert.equal(positionInfobulle({ centre:20,sommet:10,largeur:100 }).haut,4);
});

// Compilation JSX en mémoire avec les dépendances déjà utilisées par Vite.
const require = createRequire(import.meta.url);
const compilation = await build({entryPoints:['src/crm/CourbeCA.jsx'],bundle:true,write:false,format:'esm',platform:'node',jsx:'automatic',
  plugins:[{name:'react-partage',setup(b) { b.onResolve({filter:/^react(?:\/|$)/}, a => ({path:pathToFileURL(require.resolve(a.path)).href,external:true})); }}]});
const { CourbeCA } = await import(`data:text/javascript;base64,${Buffer.from(compilation.outputFiles[0].text).toString('base64')}`);
const lignesCA = [{jour:'2026-12-01',ca:100,cumul:100,attendu:100}];
const precedentCA = [{jour:'2026-12-01',cumul:80,jourPrecedent:'2026-11-01'}, {jour:'2026-12-31',cumul:200,jourPrecedent:'2026-11-30'}];
const rendreCourbe = props => {
  // React prévient pour useLayoutEffect en SSR ; ici seule la sortie HTML/SVG est vérifiée.
  const erreur = console.error;
  console.error = (message, ...args) => { if (!String(message).startsWith('Warning: useLayoutEffect does nothing on the server')) erreur(message,...args); };
  try { return renderToStaticMarkup(createElement(CourbeCA,props)); } finally { console.error = erreur; }
};
await test('graphique mois : comparaison sous la courbe, légende, colonne et étiquettes séparées', () => {
  const html = rendreCourbe({lignes:lignesCA,cumul:true,precedent:precedentCA,libellePrecedent:'Novembre',
    trajectoire:[{jour:'2026-12-01',attendu:100},{jour:'2026-12-31',attendu:200}],
    legendePrecedent:'Trait clair : novembre, au même jour du mois.'});
  assert.ok(html.indexOf('class="crm-ca-precedent"') < html.indexOf('class="crm-ca-trace"'));
  assert.ok(html.includes('Trait clair : novembre, au même jour du mois.'));
  assert.ok(html.includes('<th>Mois précédent</th>'));
  const ordonnee = label => Number(html.match(new RegExp(`<text x="[^"]+" y="([^"]+)" text-anchor="end">${label}</text>`))[1]);
  assert.ok(Math.abs(ordonnee('Novembre') - ordonnee('Objectif')) >= 14);
  assert.equal((html.match(/<tbody>.*?<tr>/g) || []).length,1);
});
await test('graphique 30 jours : aucune comparaison ni colonne supplémentaire', () => {
  const html = rendreCourbe({lignes:lignesCA,objectif:200});
  assert.ok(!html.includes('crm-ca-precedent')); assert.ok(!html.includes('Trait clair'));
  assert.ok(!html.includes('<th>Mois précédent</th>')); assert.ok(html.includes('CA sur 30 jours glissants'));
});
await test('lecture précédente en panne : CA principal conservé et légende sans alerte', async () => {
  const appel = async filtres => {
    const r = await banc.repondre({fn:'crm',corps:{action:'tableau.periode',filtres},entetes:{authorization:'Bearer crm-banc-admin'}});
    if (r.statut !== 200) throw new Error('Lecture indisponible');
    return JSON.parse(r.texte).donnees;
  };
  const [principal, comparaison] = await Promise.allSettled([
    appel({debut:'2025-02-13',fin:'2025-02-14'}), appel({debut:'2025-01-13',fin:'2025-01-14'}),
  ]);
  assert.equal(principal.status,'fulfilled'); assert.equal(comparaison.status,'rejected');
  const html = rendreCourbe({lignes:principal.value.jours.map(j => ({...j,cumul:j.ca})),cumul:true,
    legendePrecedent:'Comparaison avec le mois précédent indisponible.'});
  assert.ok(html.includes('crm-ca-trace')); assert.ok(html.includes('Comparaison avec le mois précédent indisponible.'));
  assert.ok(!html.includes('crm-ca-precedent')); assert.ok(!html.includes('role="alert"')); assert.ok(!html.includes('<button'));
});

const codesLexique = {
  etape_vie: 'inscrite demarrage a_consolider reguliere occasionnelle perdue essai_sans_suite',
  alerte: 'silence decrochage baisse gamme',
  motif: 'perdue essai silence decrochage baisse gamme risque inscrite_recente inscrite_tiede inscrite_ancienne a_trier demarrage a_consolider potentiel manuel',
  statut_inscription: 'en_attente en_cours en_pause reussi sans_effet sorti',
  motif_sortie: 'refus manuel ineligible bloquee archive fusion opposition plan_prioritaire',
  resultat: 'joint non_joint interesse commande refus rappeler sans_suite envoye',
  frein: 'prix rupture concurrent logiciel tresorerie livraison fermeture autre',
  risque_niveau: 'fort moyen faible',
  exclusion: 'bloquee disparue hors_territoire opposition',
  statut_message: 'brouillon valide programme en_cours envoye annule echec',
  statut_promotion: 'brouillon planifiee en_cours terminee archivee',
  etat_plan: 'preparation actif en_pause',
  terme: 'enjeu figer indice temoins attendu fiable non_fiable nature_suivi nature_offre courant',
  gamme: 'fond glp chers',
  canal: 'site whatsapp_groupe push email whatsapp telephone visite colis',
  volet: 'perdues a_retenir comptes_ouverts premiers_mois a_trier',
  calcul: 'risque baisse croissance demarrage activation retours gains affinite gestes',
  signalement: 'nuit_echec nuit_absente reprise_interrompue reprise_bloquee coupe_circuit series_en_retard sorties_en_masse entrees_en_masse sans_responsable memoire journal_lourd mois_lourd',
  erreur_passage: 'odoo_indisponible odoo_douteux series_incompletes series_illisibles base_indisponible blobs_indisponible delai_depasse schema_absent modele envoi inconnu',
  statut_passage: 'en_cours termine echec abandonne',
  mode_passage: 'nuit reprise envoi',
  etape_moteur: 'series reprise fiches comptes lecture modeles scores plans promotions objectifs cloture',
  statut_etape: 'ok saute echec',
  raison_ignoree: 'deja_inscrite bloquee disparue hors_territoire opposition archive non_reliee introuvable',
  raison_repli: 'aucun_mobile opposition_whatsapp whatsapp_non_pret aucune_adresse opposition_email verrou_ferme',
  famille_ecart: 'ensemble fond',
  modele_plan: 'reconquete lancement developpement libre',
  source_inscription: 'moteur manuel',
  type_etape: 'appel whatsapp email visite tache',
  type_promotion: 'offre_prix mise_en_avant',
  classe_contenu: 'medicament hors_medicament',
  etat_menu: 'en_ligne masque echu vide introuvable',
  mode_canal: 'automatique assiste manuel',
  audience: 'cibles toutes groupe',
  ecart_audience: 'acheteuse plan_perdue plan_decrochage refus_recent inscrite pression',
  raison_canal: 'inactif numero_absent politique_non_publiee notifications_incompletes notifications_fermees aucun_abonne capacite_absente verrou_ferme',
  condition_email: 'information variable reglage secrets pied',
  qui: 'direction developpeur admin',
  alerte_message: 'date_passee menu_hors_ligne canal_ferme',
  statut_envoi: 'a_faire en_cours envoye echec oppose sans_coordonnee bloque reporte',
  detail_envoi: 'refus_resend delai quota fin_promotion',
  erreur_message: 'annonce_erreur aucun_envoi',
  a_decider: 'sql reprise_bloquee retards_a_replanifier plan_pret objectifs liste_a_arreter message_a_valider message_a_envoyer menu_a_masquer canal_a_ouvrir blocages_lancement inscrites_a_trier notification_non_partie',
  arret_envoi: 'plafond_jour hors_fenetre quota_jour quota_mois verrou_ferme suspendu',
  etat_mesure: 'en_cours provisoire definitive',
  conclusion: 'concluant non_concluant indicatif',
  canal_opposition: 'tous',
  source_opposition: 'lien manuel',
  statut_objectif: 'propose valide',
  source_objectif: 'systeme manuel',
  source_hypothese: 'hypothese_de_depart mesure',
  source_cible: 'objectif jalons defaut',
};
await test('lexique : les deux tableaux, infobulles et codes inconnus', () => {
  for (const [famille,liste] of Object.entries(codesLexique)) {
    for (const code of liste.split(' ')) {
      const entree = LEXIQUE[famille]?.[code];
      assert.ok(entree?.libelle.trim() && entree.infobulle.endsWith('.'), famille + '.' + code);
      assert.equal(libelle(famille,code), entree.libelle);
      assert.equal(infobulle(famille,code), entree.infobulle);
      if (famille === 'raison_repli') assert.match(entree.libelle,/^[a-z]/);
    }
  }
  assert.equal(libelle('canal','nouveau_canal'),'Nouveau canal');
  assert.equal(libelle('inconnue','autre_code'),'Autre code');
  assert.equal(libelle('canal_opposition','whatsapp'),'WhatsApp individuel');
  assert.equal(libelle('inconnue',null),'—');
});

const composants = await build({
  stdin:{contents:`export * from './CrmApp.jsx';
    export * from './ui.jsx';
    export { default as Comptes } from './Comptes.jsx';
    export { default as FicheCompte } from './FicheCompte.jsx';
    export { FormulaireObjet } from './Formulaires.jsx';
    export { TableauBord } from './TableauBord.jsx';
    export { Equipe, Reglages, FormulaireMembre } from './Administration.jsx';`, resolveDir:process.cwd()+'/src/crm'},
  bundle:true, write:false, format:'esm', platform:'node', jsx:'automatic', loader:{'.css':'empty'},
  plugins:[{name:'react-partage',setup(b) {
    b.onResolve({filter:/^react(?:\/|$)/}, a => ({path:pathToFileURL(require.resolve(a.path)).href,external:true}));
  }}],
});
const vues = await import(`data:text/javascript;base64,${Buffer.from(composants.outputFiles[0].text).toString('base64')}`);
const rendre = (nom,props) => renderToStaticMarkup(createElement(vues[nom],props)).replaceAll('&#x27;',"'");
const utilisateur = { id:'01', email:'admin@exemple.test', role:'admin' };
function fauxAppel(reponses) {
  const appel = async action => ({donnees:reponses[action]});
  appel.memoire = { lire:action => Object.hasOwn(reponses,action) ? {valeur:{donnees:reponses[action]},date:1} : null };
  return appel;
}
for (const integre of [false,true]) await test('navigation, intertitres et sous-vues ' + (integre ? 'intégrés' : 'autonomes'), () => {
  const html = rendre('Navigation',{integre,utilisateur,peut:()=>true,rubrique:'Communication'});
  const navigation = html.split('<nav')[1];
  let position = -1;
  for (const nom of ["Aujourd'hui",'Accueil','Agir',"Plans d'action",'Communication','Activités','Piloter','Tableau de bord','Portefeuille','Comptes','Contacts','Opportunités','Administration','Équipe','Réglages']) {
    const index = navigation.indexOf('>'+nom+'<');
    assert.ok(index > position,nom);
    position = index;
  }
  assert.equal(html.includes('Déconnexion'),!integre);
  assert.equal(html.includes('crm-barre'),integre);
  assert.doesNotMatch(html,/@/);
  assert.doesNotMatch(rendre('Navigation',{integre,utilisateur:{role:'lecture'},peut:()=>false}),/Équipe|Réglages/);
  for (const [adresse,rubrique,vuesPossibles] of [
    ['plans',"Plans d'action",[null]],['communication','Communication',[null,'planning','promotions']],
    ['reglages','Réglages',['repartition','canaux','calcul']],['tableau','Tableau de bord',['objectifs']],
  ]) for (const vue of vuesPossibles) {
    const {hash,state} = vues.destinationCrm(rubrique,null,vue,{admin:true,crmCompte:'01',crmSousVue:'ancienne'});
    assert.equal(hash,'#crm/'+adresse+(vue ? '/'+vue : ''));
    assert.deepEqual(state,{admin:true,crmRubrique:rubrique,crmCompte:null,crmSousVue:vue});
    const nav = vues.lireNavigation(integre,{
      history:{state:integre ? state : null},
      location:{hash:integre ? '#admin' : hash},
    });
    assert.deepEqual(nav,{rubrique,id:null,sousVue:vue || (adresse==='communication' ? 'planning' : null)});
  }
});
const bandeau = (etat,admin = true) => rendre('Bandeau',{etat,admin});
const gris = {comptes_crees:3,reprise:{terminee:false,fenetres_faites:4},suspendu:true};
await test('bandeau : état normal et quatre gris, dans l’ordre', () => {
  assert.equal(bandeau({schema:true,reprise:{terminee:true}}),'');
  const cas = [
    [{...gris,schema:false},'Script SQL non joué : le CRM fonctionne comme avant.'],
    [gris,'Tout est suspendu.'],
    [{...gris,suspendu:false},'Historique en cours de chargement : 4 fenêtres sur 13.'],
    [{comptes_crees:3},"3 comptes créés pour le Lancement : relancez le rapprochement de l'annuaire."],
  ];
  for (const [etat,phrase] of cas) {
    const html = bandeau(etat);
    assert.match(html,/crm-ton-neutre/);
    assert.ok(html.includes(phrase));
    assert.equal(cas.filter(([,texte]) => html.includes(texte)).length,1);
  }
  assert.match(bandeau({comptes_crees:3}),/>Relancer l'annuaire</);
  assert.equal(bandeau({comptes_crees:3},false),'');
});
await test('bandeau : alerte rouge prioritaire sur la reprise et la suspension', () => {
  const etat = {...gris,donnees_du:'2026-03-04',alerte:{niveau:'rouge',code:'nuit_echec'}};
  const html = bandeau(etat);
  assert.match(html,/crm-ton-danger/);
  assert.match(html,/Le calcul de la nuit n'a pas abouti : les listes datent du 04\/03\./);
  assert.match(html,/État du calcul/);
  assert.doesNotMatch(html,/suspendu|fenêtres|nuit_echec/);
  assert.doesNotMatch(bandeau(etat,false),/État du calcul/);
});
await test('bandeau : signalement orange et reprise interrompue avant les gris', () => {
  const html = bandeau({...gris,alerte:{niveau:'orange',code:'series_en_retard'}});
  assert.match(html,/crm-ton-attention/);
  assert.match(html,/Historique de ventes en retard/);
  assert.doesNotMatch(html,/series_en_retard|suspendu|fenêtres|Relancer/);
  const etat = {...gris,alerte:{niveau:'orange',code:'reprise_interrompue'},reprise:{...gris.reprise,derniere_avancee:'2026-06-10T09:32:00Z'}};
  assert.match(bandeau(etat),/Chargement de l'historique interrompu depuis 11:32/);
  assert.match(bandeau(etat),/>Relancer</);
  assert.doesNotMatch(bandeau(etat,false),/Relancer|reprise_interrompue|suspendu|fenêtres/);
});
await test('primitives : tons, onglets, confirmation, tiroir, personne et états de lecture', () => {
  for (const ton of ['ok','attention','danger','info','neutre']) {
    const html = rendre('Pastille',{ton,titre:'Précision',children:'En cours'});
    assert.ok(html.includes('crm-ton-'+ton));
    assert.match(html,/title="Précision">En cours/);
  }
  const onglets = rendre('Onglets',{onglets:{a:'Activité',b:'Objectifs et plans'},actif:'a'});
  assert.match(onglets,/role="tablist"/);
  assert.match(onglets,/aria-selected="true" tabindex="0">Activité/);
  assert.match(onglets,/aria-selected="false" tabindex="-1">Objectifs et plans/);
  assert.match(rendre('Confirmation',{titre:'Retirer',texte:'Continuer ?',action:'Confirmer',danger:true}),/Retirer.*Continuer.*Annuler.*crm-btn-danger.*Confirmer/);
  assert.equal(rendre('Tiroir',{ouvert:false}),'');
  assert.match(rendre('Tiroir',{ouvert:true,titre:'Détails'}),/crm-tiroir.*Détails.*Fermer/);
  assert.equal(rendre('Personne',{email:utilisateur.email,membres:[{...utilisateur,nom_affiche:'Membre 01'}]}),'Membre 01');
  const choix = rendre('ChoixPersonne',{value:utilisateur.email,membres:[{...utilisateur,nom_affiche:'Membre 01'}]});
  assert.match(choix,/selected=""[>].*Membre 01/);
  assert.doesNotMatch(choix,/@/);
  assert.doesNotMatch(rendre('Personne',{email:utilisateur.email,membres:[]}),/@/);
  assert.match(rendre('Etat',{etat:{chargement:true}}),/crm-squelette/);
  assert.match(rendre('Etat',{etat:{erreur:'Erreur de lecture'}}),/role="alert".*Erreur de lecture/);
  assert.match(rendre('Vide',{action:()=>{},libelle:'Ajouter'}),/Aucun élément.*Ajouter/);
});
const compte = {id:'01',nom:'Pharmacie fictive 01',statut:'ancien_client',commercial_email:'commercial@exemple.test'};
await test('comptes : filtres, tri et colonnes avant et après calcul', () => {
  const liste = (lignes,calcul) => rendre('Comptes',{utilisateur,calcul,appel:fauxAppel({'comptes.lister':{lignes,total:lignes.length}})});
  assert.match(liste([compte]),/Action proposée/);
  assert.match(liste([compte],{schema:true}),/Le calcul n'a pas encore tourné/);
  assert.match(liste([]),/Aucun compte.*Réinitialiser/);
  const html = liste([compte,{...compte,id:'02',scores_du:'2026-04-15',etape_vie:'a_consolider',plan_conseille:'lancement',motif_conseille:'a_consolider'}]);
  assert.match(html,/<th[^>]*><button>Enjeu/);
  const formulaire = html.match(/<form class="crm-filtres".*?<\/form>/s)[0];
  for (const champ of ['Étape de vie','Plan conseillé','Alerte']) assert.ok(formulaire.includes(`<span>${champ}</span><select`),champ);
  for (const titre of ['Étape de vie','Alerte','Plan conseillé','Enjeu','données du 15/04','Démarrage fragile','Premiers mois']) assert.ok(html.includes(titre),titre);
  assert.doesNotMatch(html,/Action proposée|a_consolider|inscrite_recente|lancement|decrochage|@/);
});
await test('fiche bloquée et activités guidées, sans formulaire de clôture', () => {
  const appel = fauxAppel({'comptes.lire':compte,'intelligence.compte':{calcule:true,score:{exclusion:'bloquee',etape_vie:'essai_sans_suite'}},
    'activites.lister':{total:2,lignes:['plan','promotion'].map((origine,id)=>({id,origine,type:'appel',statut:'a_faire',titre:'Appel'}))}});
  const html = rendre('FicheCompte',{id:compte.id,appel,utilisateur,peut:()=>true});
  assert.match(html,/Bloquée, hors plans/);
  assert.match(html,/Essai sans suite/);
  assert.match(html,/Analyse et prévisions/);
  assert.equal(html.match(/Ouvrir l’action/g)?.length,2);
  assert.doesNotMatch(html,/bloquee|essai_sans_suite|a_faire|Ancien client|Terminer|Modifier|@/);
});
await test('fiche témoin : volet, échéance de jugement et consigne', () => {
  const appel = fauxAppel({'comptes.lire':compte,'intelligence.compte':{calcule:true,inscription:{plan:'reconquete',motif:'risque',temoin:true,entree:'2026-01-01'}},
    'plans.lire':{plan:{reglages:{duree_max_jours:60}}}});
  const html = rendre('FicheCompte',{id:compte.id,appel,utilisateur,peut:()=>false});
  assert.match(html,/Plan : Clientes à retenir/);
  assert.match(html,/Témoin jusqu'au 15\/02 : ne pas solliciter pour cette action\./);
  assert.doesNotMatch(html,/Reconquête|reconquete/);
});
await test('contact et capacité de l’équipe', () => {
  assert.match(rendre('FormulaireObjet',{ressource:'contacts',utilisateur}),/Mobile.*Canal préféré.*WhatsApp/);
  const appel = fauxAppel({'equipe.lister':{total:1,lignes:[{...utilisateur,nom_affiche:'Membre 01',capacite_jour:17}]}});
  const html = rendre('Equipe',{appel,utilisateur});
  assert.match(html,/Capacité par jour.*Membre 01.*>17</);
  assert.doesNotMatch(html,/@/);
});

await test('onglets du tableau et réglages par défaut', () => {
  const appel = fauxAppel({'reglages.lire':{},'indicateurs.etat':null});
  const tableau = rendre('TableauBord',{appel,peut:()=>false});
  assert.match(tableau,/Activité.*Objectifs et plans/);
  const reglages = rendre('Reglages',{appel});
  assert.match(reglages,/Général.*Répartition.*Canaux.*État du calcul/);
  assert.match(reglages,/Objectif mensuel par défaut/);
});

await test('bandeau : boutons de relance et accès au calcul', () => {
  const recu = [];
  for (const etat of [{alerte:{niveau:'orange',code:'reprise_interrompue'}},{comptes_crees:3},{alerte:{niveau:'rouge'}}]) {
    const vue = vues.Bandeau({etat,admin:true,relancer:a=>recu.push(a),naviguer:(...a)=>recu.push(a)});
    vue.props.children.find(c=>c.type === 'button').props.onClick();
  }
  assert.deepEqual(recu,['intelligence.reprise','annuaire.relancer',['Réglages',null,'calcul']]);
  assert.match(bandeau({reprise:{terminee:false,fenetres_faites:[{},{}]}}),/2 fenêtres sur 13/);
  assert.match(rendre('Ephemere',{message:'Refus',ton:'danger'}),/role="alert".*crm-ton-danger.*Refus/);
  assert.match(rendre('Ephemere',{message:'Relance demandée.'}),/role="status".*Relance demandée/);
});
await test('activité saisie : modification et clôture ordinaires', () => {
  const appel = fauxAppel({'comptes.lire':compte,'activites.lister':{total:1,lignes:[
    {id:'02',origine:'saisie',type:'appel',statut:'a_faire',titre:'Appel'}]}});
  const html = rendre('FicheCompte',{id:compte.id,appel,utilisateur,peut:()=>true});
  for (const texte of ['Modifier','Terminer']) assert.equal(html.split(texte).length,2);
  assert.doesNotMatch(html,/Ouvrir l’action/);
});
async function soumettre(Formulaire, props) {
  let formulaire, recu;
  function Capture() {
    formulaire = Formulaire({...props, enregistrer:(...args) => { recu = args; }});
    return formulaire;
  }
  renderToStaticMarkup(createElement(Capture));
  await formulaire.props.onSubmit({preventDefault() {}});
  return recu;
}
await test('contact : envoi du mobile et du canal préféré', async () => {
  const initial = {compte_id:compte.id,nom:'Contact 01',mobile:'+33600000001',canal_prefere:'whatsapp'};
  const [action, donnees] = await soumettre(vues.FormulaireObjet,{ressource:'contacts',utilisateur,initial});
  assert.equal(action,'contacts.creer');
  assert.equal(donnees.mobile,initial.mobile);
  assert.equal(donnees.canal_prefere,initial.canal_prefere);
});
await test("équipe : invitation avant la recherche jusqu'à l'ajout de son compte et explication des droits", () => {
  const afficher = lignes => rendre('Equipe',{utilisateur,appel:fauxAppel({'equipe.lister':{lignes,total:lignes.length}})});
  const invitation = "Vous n'êtes pas encore dans l'équipe : le CRM ne peut vous confier aucune action. ";
  const vide = afficher([]);
  assert.ok(vide.includes(invitation) && vide.indexOf(invitation) < vide.indexOf('<form'));
  assert.ok(vide.includes("M'ajouter à l'équipe") && !vide.includes(utilisateur.email));
  assert.ok(vide.includes("E-mail exact d'un compte existant"));
  assert.ok(vide.includes("Le rôle détermine l'accès au CRM. Le rôle Admin ouvre aussi l'administration du site. Une personne inactive garde son accès, mais ne reçoit plus d'actions et ne peut plus être responsable d'un plan."));
  assert.match(vide,/Aucun membre enregistré\.</);
  assert.doesNotMatch(vide,/Supabase|Auth/);
  const ligne = {id:'02',nom_affiche:'Membre 01',role:'admin',actif:true};
  assert.ok(afficher([{...ligne,utilisateur_id:'03'}]).includes(invitation));
  assert.ok(!afficher([{...ligne,utilisateur_id:utilisateur.id}]).includes(invitation));
});
await test('autre membre : rôle obligatoire sans présélection à l’ajout et conservé en modification', async () => {
  const membre = {utilisateur_id:'02',email:'autre@exemple.test'};
  const ajout = rendre('FormulaireMembre',{membre,utilisateur});
  assert.match(ajout,/<select required=""><option value="" disabled="" selected="">Choisissez un rôle/);
  assert.match(ajout,/<button disabled="">Enregistrer/);
  assert.equal(await soumettre(vues.FormulaireMembre,{membre,utilisateur}),undefined);
  const edition = rendre('FormulaireMembre',{membre:{...membre,id:'03',role:'commercial'},utilisateur});
  assert.match(edition,/<option value="commercial" selected="">Commercial/);
  assert.match(edition,/<button>Enregistrer/);
  assert.doesNotMatch(edition,/<(?:select|input)[^>]*disabled/);
});
await test('son compte : rôle connecté et statut verrouillés à l’ajout et en modification', async () => {
  for (const ligne of [{},{id:'02',role:'lecture',actif:true}]) {
    const membre = {...ligne,utilisateur_id:utilisateur.id,email:utilisateur.email};
    const html = rendre('FormulaireMembre',{membre,utilisateur});
    assert.match(html,/<select[^>]*disabled=""[^>]*>.*<option value="admin" selected="">Admin/);
    assert.match(html,/<input type="checkbox"[^>]*disabled=""[^>]*checked=""/);
    assert.ok(html.includes("C'est votre compte : votre rôle et le statut « Actif » ne se retirent pas d'ici."));
    const [donnees] = await soumettre(vues.FormulaireMembre,{membre,utilisateur});
    assert.equal(donnees.role,'admin');
    assert.equal(donnees.actif,true);
  }
});
await test('membre : capacité numérique et envoi de la valeur', async () => {
  const membre = {...utilisateur,nom_affiche:'Membre 01',capacite_jour:17};
  const html = rendre('FormulaireMembre',{membre,utilisateur});
  for (const [valeur, attendu] of [['17',17],['0',0],['',null]]) {
    const [donnees] = await soumettre(vues.FormulaireMembre,{utilisateur,membre:{...membre,capacite_jour:valeur}});
    assert.equal(donnees.capacite_jour,attendu);
  }
  assert.match(html,/<span>Capacité par jour<\/span><input[^>]*type="number"[^>]*max="99"[^>]*value="17"/);
});
await test('équipe : moi, noms historiques et choix actifs', () => {
  const moi = {email:utilisateur.email,nom_affiche:'Membre 01'};
  const ancien = {email:'ancien@exemple.test',nom_affiche:'Membre 02',actif:false};
  const actif = {email:'actif@exemple.test',nom_affiche:'Membre 03',actif:true};
  const afficher = (value,membres=[ancien,actif]) => rendre('NomsEquipe',{
    appel:fauxAppel({'equipe.noms':{membres,moi}}),
    children:createElement('div',null,createElement(vues.Personne,{email:value}),createElement(vues.ChoixPersonne,{value})),
  });
  assert.match(afficher(moi.email),/Membre 01<select.*selected="">Membre 01/);
  assert.doesNotMatch(afficher(moi.email),/Membre 02|disabled|@/);
  assert.match(afficher(ancien.email),/Membre 02<select.*disabled=""[^>]*>Membre 02.*Membre 03/);
  assert.equal(afficher(actif.email,[actif,moi]).match(/Membre 01/g).length,1);
});
await test('réglages : compteurs, objets et actions du journal en clair', () => {
  const appel = fauxAppel({'reglages.lire':{},'indicateurs.etat':{debut:'2026-03-01',statut:'termine',
    compteurs:{crees:1,modifies:2,ignores:3,inchanges:4,instantanes:5}},
    'journal.lister':{total:2,lignes:[{id:'01',objet:'activites',action:'activites.terminer'},{id:'02',objet:'equipe',action:'equipe.enregistrer'}]}});
  const html = rendre('Reglages',{appel});
  assert.match(html,/Créés.*Modifiés.*Ignorés.*Inchangés.*Instantanés/);
  assert.match(html,/Activités · clôture.*Équipe · enregistrement/);
  assert.doesNotMatch(html,/Crees|Activites|Equipe|Inchanges|Instantanes/);
});

console.log(`CRM écrans / banc : ${ok} ok, ${ko} ko`);
process.exit(ko?1:0);
