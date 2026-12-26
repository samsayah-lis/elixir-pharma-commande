import { creerJoursCrm } from '../../netlify/functions/_crm-jours.js';
import { decalerJour } from '../../netlify/functions/_crm-indicateurs.js';
import { jourParis } from '../../netlify/functions/_crm-synthese.js';
import { creerCacheCrm } from '../../netlify/functions/_crm-cache.js';
// Développement seulement : données et montants inventés, aucun accès à un service.
import { createHmac, randomUUID } from 'node:crypto';
const json = (d, status = 200, headers = {}) => new Response(JSON.stringify(d), { status, headers });
function erreurSql(code) {
  const statut = {23505:409,23503:409,40001:500,23514:400,'22P02':400,22007:400,22008:400,22003:400,42703:400,PGRST204:400,PGRST205:404,PGRST202:404};
  return json({code},statut[code] ?? 500);
}
const identifiant = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
// Extraction entièrement inventée, servie en flux par fauxFetch, jamais téléchargée.
export function ligneAnnuaireFictive(n, changements={}) {
  const c=Array(54).fill('');Object.assign(c,{1:`9900000${String(n).padStart(4,'0')}`,7:`Nom fictif ${n}`,8:'Camille',9:'21',19:`9900000${String(n).padStart(7,'0')}`,21:`99000${String(n).padStart(4,'0')}`,24:`Officine fictive ${n}`,28:String(n),31:'RUE',32:'DES EXEMPLES FICTIFS',35:'75000',37:'Ville fictive',43:`officine-${n}@exemple.test`,49:'Officine',50:'A',...changements});return c.join('|');
}
export const enteteAnnuaireFictive=Array.from({length:54},(_,n)=>({1:'Identifiant PP',9:'Code profession',35:'Code postal',50:'Code section du tableau de l ordre'})[n] || `Colonne ${n}`).join('|');
// Modèle transactionnel des RPC SQL, réservé au banc et aux tests hors ligne.
function rpcAnnuaire(t,nom,p,h,maintenant) {
  const copie=structuredClone(t),date=maintenant().toISOString(),publicEtat=e=>{const r={...e};delete r.sites;delete r.plan;return r;};
  const conflit=()=>{throw Object.assign(new Error('Conflit simulé'),{code:'40001'});};
  const audit=(table,avant,apres)=>t.crm_journal.push({id:randomUUID(),objet:table.slice(4),objet_id:apres.id,avant,apres:structuredClone(apres),action:h['x-crm-action'],acteur_email:h['x-crm-email'],created_at:date});
  function modifier(table,r,d){const avant=structuredClone(r);Object.assign(r,d,{version:(r.version||0)+1,updated_at:date});audit(table,avant,r);return r;}
  function creer(table,d){const r={id:randomUUID(),version:1,created_at:date,updated_at:date,...d};t[table].push(r);audit(table,null,r);return r;}
  function appliquer(s,cible,mode){
    const lies=t.crm_comptes.filter(c=>c.id===cible || s.finess && c.finess===s.finess || s.siret && c.siret===s.siret);
    if(lies.some(c=>c.statut==='hors_cible'))return null;
    let c;
    if(cible){c=t.crm_comptes.find(c=>c.id===cible);if(!c?.odoo_id || mode==='sur' && c.siret!==s.siret || mode==='lie' && c.finess!==s.finess || mode==='automatique' && c.finess && c.finess!==s.finess)conflit();
      if(t.crm_comptes.some(a=>a.id!==c.id && a.odoo_id && s.finess && a.finess===s.finess))conflit();
      for(const a of lies)if(a.id!==c.id && !a.odoo_id)modifier('crm_comptes',a,{archive:true,finess:null,annuaire_site:null});
    }else{
      for(const a of lies)if(a.odoo_id && t.crm_rapprochements.some(r=>r.cle_site===s.cle && r.compte_propose===a.id && r.statut==='rejete'))modifier('crm_comptes',a,{finess:a.finess===s.finess?null:a.finess,siret:a.siret===s.siret?null:a.siret,annuaire_site:null});
      c=lies.filter(a=>!a.odoo_id).find(a=>s.finess && a.finess===s.finess)||lies.filter(a=>!a.odoo_id).find(a=>s.siret && a.siret===s.siret && !a.archive && (!s.finess || !a.finess));if(c?.odoo_id)conflit();if(!c)c=creer('crm_comptes',{nom:s.nom,source:'annuaire',statut:'prospect',archive:false,etiquettes:s.doublon_possible?['doublon possible']:[],odoo_id:null});}
    const champs=cible?{}:Object.fromEntries(['nom','adresse','code_postal','ville','departement','telephone','email'].map(k=>[k,s[k]]));
    modifier('crm_comptes',c,{...champs,finess:s.finess||c.finess,siret:s.siret||c.siret,annuaire_site:s.cle,annuaire_maj:date,etiquettes:(c.etiquettes||[]).filter(v=>v!=="absente de l'annuaire")});
    for(const x of s.contacts){const a=t.crm_contacts.find(a=>a.rpps===x.rpps);if(a && ((a.source||'saisie')==='saisie' || t.crm_comptes.find(c=>c.id===a.compte_id)?.statut==='hors_cible'))continue;
      if(a && a.compte_id!==c.id && t.crm_activites.some(v=>v.contact_id===a.id))continue;
      const d={...x,compte_id:c.id,actif:true,annuaire_maj:date};if(a)modifier('crm_contacts',a,d);else creer('crm_contacts',{...d,source:'annuaire',principal:false});}
    return c.id;
  }
  try {
    let e=t.crm_annuaire_etat[0];
    if(nom==='commencer'){
      if(e?.statut==='en_cours' && new Date(date)-new Date(e.debut)<1200000)return json(null);
      const reprend=e && e.phase!=='termine' && JSON.stringify(e.territoire)===JSON.stringify(p.p_territoire);
      if(!reprend){e={id:e?.id||randomUUID(),sites:{},plan:null,phase:'collecte',compteurs:{},octets:0,reste:'',entete:true,etag:null,curseur:'',territoire:p.p_territoire,version:0};t.crm_annuaire_etat=[e];}
      Object.assign(e,{passage:randomUUID(),debut:date,fin:null,statut:'en_cours',updated_at:date,version:e.version+1});return json(publicEtat(e));
    }
    if(nom==='decider'){
      const r=t.crm_rapprochements.find(r=>r.id===p.p_id);if(!r || r.version!==p.p_version || r.statut!==(p.p_action==='defaire'?'valide':'a_valider'))conflit();
      const decision={statut:p.p_action==='valider'?'valide':'rejete',auteur:h['x-crm-acteur'],auteur_email:h['x-crm-email'],date_decision:date};
      if(p.p_action==='defaire'){const c=t.crm_comptes.find(c=>c.id===r.compte_propose);if(!c || c.version!==p.p_version_compte || c.statut==='hors_cible' || c.finess && c.finess!==r.finess)conflit();modifier('crm_comptes',c,{finess:null,siret:null,annuaire_site:null,annuaire_maj:null});}
      else if(p.p_action==='valider'){const c=t.crm_comptes.find(c=>c.id===r.compte_propose);if(c?.version!==p.p_version_compte || !appliquer(r.site,r.compte_propose,'valide'))conflit();for(const autre of t.crm_rapprochements)if(autre.id!==r.id && autre.cle_site===r.cle_site && autre.statut==='a_valider')modifier('crm_rapprochements',autre,{...decision,statut:'rejete'});}
      else if(p.p_action!=='rejeter')conflit();return json(modifier('crm_rapprochements',r,decision));
    }
    if(!e || e.passage!==p.p_passage || e.statut!=='en_cours' || new Date(date)-new Date(e.debut)>=1200000)conflit();
    if(nom==='checkpoint'){
      const m={...p.p_meta};if(m.reset){e.plan=null;e.sites={};e.curseur='';e.compteurs={};}delete m.reset;
      for(const l of p.p_lot||[]){e.sites[l.cle]||={};e.sites[l.cle][`${l.rpps}:${l.section}`]=l;}
      Object.assign(e,{...m,compteurs:{...e.compteurs,...m.compteurs}});
    }else if(nom==='arreter'){e.statut=p.p_statut;e.fin=date;}
    else if(nom==='lot'){
      if(e.phase!=='ecriture')conflit();
      for(const item of p.p_lot){const s=item.site;let d=item.decision;if(s.cle<=e.curseur)continue;let k='sites_traites';
        if(d.type!=='ignore' && t.crm_rapprochements.some(r=>r.cle_site===s.cle && r.statut==='rejete') && !t.crm_rapprochements.some(r=>r.cle_site===s.cle && r.statut==='valide'))d={type:'nouveau',comptes:[]};
        if(d.type==='ignore')k='ignores';else if(d.type==='a_valider'){k='rapprochements';for(const cible of d.comptes){const r=t.crm_rapprochements.find(r=>r.cle_site===s.cle && r.compte_propose===cible),donnees={cle_site:s.cle,finess:s.finess,siret:s.siret,site:s,motif:d.motif,compte_propose:cible};if(!r)creer('crm_rapprochements',{...donnees,statut:'a_valider'});else if(r.statut==='a_valider')modifier('crm_rapprochements',r,donnees);}}
        else {const id=appliquer(s,d.comptes[0],d.type);if(!id)k='ignores';else {
          if(s.doublon_possible)e.compteurs.doublons_possibles=(e.compteurs.doublons_possibles||0)+1;
          if(['automatique','sur'].includes(d.type)){const r=t.crm_rapprochements.find(r=>r.cle_site===s.cle && r.compte_propose===id),donnees={cle_site:s.cle,finess:s.finess,siret:s.siret,site:s,motif:d.motif,compte_propose:id,statut:'valide',auteur:'automatique',date_decision:date};if(!r)creer('crm_rapprochements',donnees);else if(r.statut==='a_valider')modifier('crm_rapprochements',r,donnees);e.compteurs.automatiques=(e.compteurs.automatiques||0)+1;}
        }}e.compteurs[k]=(e.compteurs[k]||0)+1;e.curseur=s.cle;}
    }else if(nom==='fin'){
      if(e.phase!=='fin' || !p.p_sites.length && e.territoire.length)conflit();
      const rp=new Set(p.p_sites.flatMap(s=>s.contacts.map(c=>c.rpps)));let n=0,m=0;
      for(const c of t.crm_contacts){const a=t.crm_comptes.find(a=>a.id===c.compte_id);if(c.source==='annuaire' && c.actif && a?.statut!=='hors_cible' && e.territoire.includes(a?.departement) && !rp.has(c.rpps)){modifier('crm_contacts',c,{actif:false});n++;}}
      for(const a of t.crm_comptes)if(a.annuaire_site && !a.archive && a.statut!=='hors_cible' && e.territoire.includes(a.departement) && !(a.etiquettes||[]).includes("absente de l'annuaire") && !p.p_sites.some(s=>s.cle===a.annuaire_site || s.finess && s.finess===a.finess || s.siret && s.siret===a.siret)){modifier('crm_comptes',a,{etiquettes:[...(a.etiquettes||[]),"absente de l'annuaire"]});m++;}
      Object.assign(e,{statut:'termine',phase:'termine',fin:date,sites:{},plan:null,reste:'',compteurs:{...e.compteurs,contacts_desactives:n,officines_absentes:m}});
    }else throw new Error('RPC non simulé');
    e.version++;e.updated_at=date;return json(publicEtat(e));
  }catch(err){for(const k of Object.keys(t))t[k]=copie[k];return erreurSql(err.code||'XX000');}
}
export function creerBlobsMemoire() {
  const entrees=new Map();let version=0;
  const etat={panne:false,refus:false},verifier=()=>{if(etat.panne)throw new Error('Blobs fictif indisponible');};
  function enregistrer(k,data,metadata){
    const etag=String(++version);
    entrees.set(k,{data,etag,...(metadata ? {metadata:structuredClone(metadata)} : {})});
    return {modified:true,etag};
  }
  return {entrees,etat,
    async delete(k){verifier();entrees.delete(k);},
    async list({prefix=''}={}){
      verifier();
      const blobs=[...entrees.keys()].filter(k=>k.startsWith(prefix)).sort().map(key=>({key,etag:entrees.get(key).etag}));
      return {blobs,directories:[]};
    },
    async get(k){verifier();return structuredClone(entrees.get(k)?.data ?? null);},
    async getWithMetadata(k){verifier();return structuredClone(entrees.get(k) || null);},
    async set(k,chaine,{onlyIfNew,onlyIfMatch,metadata}={}){
      verifier();
      if(etat.refus)return {modified:true,etag:''};
      const r=entrees.get(k);
      if(onlyIfNew && r || onlyIfMatch && r?.etag!==onlyIfMatch)return {modified:false};
      return enregistrer(k,JSON.parse(chaine),metadata);
    },
    async setJSON(k,data,{metadata}={}){
      verifier();
      // La version 10.7.0 ne transmet pas les conditions de setJSON.
      return enregistrer(k,structuredClone(data),metadata);
    },
  };
}
export async function creerBancCrm({ date = new Date(), volume = process.env.BANC_CRM_VOLUME, moteur = false, schemaLot = true } = {}) {
  // Import différé : le build ne charge ni les fonctions serveur ni leurs minuteries.
  const [{ creerHandlerCrm }, { creerHandlerLogin }] = await Promise.all([import('../../netlify/functions/crm.js'), import('../../netlify/functions/crm-login.js')]);
  const { tablesLot, colonnesLot, sansIdentifiant, ecriture } = await import('./crm-banc-rpc.mjs');
  date = new Date(date);
  const maintenant = () => date;
  const utilisateurs = Object.fromEntries(['admin','commercial','service','lecture'].map((nom,j) => [nom, { id:identifiant(900+j),email:`${nom}@banc.test`,app_metadata:{ role:nom === 'service' ? 'service_client' : nom } }]));
  const tables = Object.fromEntries(['comptes','contacts','activites','opportunites','indicateurs','synchros','equipe','reglages','journal','rapprochements','annuaire_etat'].map(k => [`crm_${k}`,[]]));
  tables.elixir_orders = [];
  for (let n = 1; n <= 60; n++) {
    const id = identifiant(n), client = n % 4 !== 0, ca = 300 + n * 97;
    const base = { version:1,created_at:date.toISOString(),updated_at:date.toISOString() };
    tables.crm_comptes.push({ ...base,id,nom:`Pharmacie fictive ${String(n).padStart(2,'0')}`,odoo_id:client ? n : null,cip:`990${String(n).padStart(4,'0')}`,finess:null,siret:null,adresse:`${n} voie fictive`,code_postal:'99000',departement:n % 2 ? '75' : '69',ville:`Ville fictive ${n % 6 + 1}`,telephone:null,email:`pharmacie-fictive-${n}@exemple.test`,statut:client ? n % 7 ? 'client' : 'ancien_client' : 'prospect',source:client ? 'odoo' : 'saisie',archive:false,commercial_email:n % 3 ? 'commercial@banc.test' : null,notes:'Fiche inventée pour le banc CRM.',etiquettes:['Démonstration'],groupement:'Groupement fictif',logiciel:'Logiciel fictif' });
    tables.crm_contacts.push({ ...base,id:identifiant(1000+n),compte_id:id,nom:`Contact fictif ${n}`,prenom:'Camille',fonction:'titulaire',email:`contact-${n}@exemple.test`,principal:true,actif:true,telephone:null });
    tables.crm_activites.push({ ...base,id:identifiant(2000+n),compte_id:id,titre:'Appel de démonstration',type:'appel',statut:'a_faire',echeance:'2026-11-24T10:00:00Z',auteur_email:n % 2 ? 'commercial@banc.test' : 'service@banc.test',assigne_email:n % 2 ? 'commercial@banc.test' : 'service@banc.test',notes:'Rappeler pour compléter la fiche fictive.' });
    tables.crm_opportunites.push({ ...base,id:identifiant(3000+n),compte_id:id,titre:'Projet fictif de développement',etape:'a_qualifier',montant_mensuel_estime:111 + n,proprietaire_email:'commercial@banc.test' });
    if (client) for (let semaine = 0; semaine < 5; semaine++) {
      const d = new Date(date); d.setUTCDate(d.getUTCDate()-7*semaine);
      tables.crm_indicateurs.push({ odoo_id:n,periode_fin:d.toISOString().slice(0,10),calcule_le:d.toISOString(),donnees:{ id:n,ca:ca-semaine*10,prev:ca*.8,refs:10+n,jours:3+n%9,profil:['A – Panier large','B – Spécialités seules','C – Intermédiaire','D – Occasionnelle','E – Sans achat depuis 30 jours'][n%5],action:'6 – Entretenir et servir les demandes non servies',cher:ca*.2,mj:ca*.1,glp:ca*.05,ns_fond:25+n,ns_cher:17,ns_glp:0,marge:ca*.17,marge_taux:.17,ca_avec_cout:ca,ca_mois:Array.from({ length:13 },(_,j) => { const m = new Date(Date.UTC(2025,10+j,1)); return { mois:m.toISOString().slice(0,7),ca:ca*(j+2)/14 }; }),non_servis:[{ produit_id:1,nom:'Produit fictif 01',valeur:25+n }] } });
    }
    tables.elixir_orders.push({ id:`BC-FICTIF-${n}`,pharmacy_cip:`990${String(n).padStart(4,'0')}`,date:date.toISOString(),total_ht:120+n,nb_lignes:3,processed:n%2===0,source:'site',items:[{ nom:'Produit fictif' }] });
  }
  // Jeu quotidien relatif à l'horloge injectée : chaque écran reste peuplé demain aussi.
  const jour = (n, heure = 10) => { const d=new Date(date);d.setUTCDate(d.getUTCDate()+n);d.setUTCHours(heure,0,0,0);return d.toISOString(); };
  utilisateurs.nouveau = { id:identifiant(950),email:'nouveau@banc.test',app_metadata:{} };
  const membres = ['admin','commercial','service','lecture'];
  tables.crm_equipe = membres.map((k,n) => ({ id:identifiant(5000+n),utilisateur_id:utilisateurs[k].id,email:utilisateurs[k].email,nom_affiche:`Membre fictif ${n+1}`,role:utilisateurs[k].app_metadata.role,territoires:n%2?['75']:['69'],objectif_mensuel:1234+n*111,actif:true,version:1,created_at:jour(-60),updated_at:jour(-10) }));
  tables.crm_reglages.push({ id:identifiant(6000),version:1,created_at:jour(-60),updated_at:jour(-5),objectif_mensuel_global:15000000,jalons:{ [jour(15).slice(0,10)]:76543 },cibles_indicateurs:{ fond_de_rayon:321,specialites_cheres:234,glp1:123,seuil_demande_isolee:45,origine:'Cibles inventées du banc' },territoire_indicateurs:['75','69'] });
  tables.crm_synchros.push({ id:identifiant(7000),version:1,debut:jour(0,4),fin:jour(0,5),statut:'termine',compteurs:{crees:45,modifies:0,ignores:0,instantanes:46},erreur:null,created_at:jour(0,4),updated_at:jour(0,5) });
  const etapes=['a_qualifier','premier_contact','rdv','proposition','ouverture_compte','gagnee','perdue'];
  tables.crm_comptes.forEach(c=>{c.created_at=jour(-60);});
  tables.crm_activites.forEach((a,n)=>{
    const age=[0,-2,2,5,-9,-29,-40][n%7];
    a.type=['tache','rendez_vous','appel','visite','note'][n%5];a.echeance=jour(age,n%2?18:8);
    a.auteur_email=utilisateurs[membres[n%4]].email;a.assigne_email=a.auteur_email;
    a.created_at=jour(n%6===0?-45:-12);
    if(n%6===0)a.echeance=jour(-40);
    a.statut=n%3===0?'fait':'a_faire';a.realise_at=a.statut==='fait'?jour(Math.min(-1,age)):null;
  });
  tables.crm_opportunites.forEach((o,n)=>{o.etape=etapes[n%7];o.probabilite=[0,20,40,65,80,100,0][n%7];o.date_visee=jour(15).slice(0,10);o.proprietaire_email=n%3?'commercial@banc.test':'admin@banc.test';o.motif_perte=o.etape==='perdue'?'Projet fictif reporté':null;});
  for(const i of tables.crm_indicateurs){const n=i.odoo_id,p=i.donnees;p.depuis=jour(n%5===0?-20:-150).slice(0,7);if(n%7===0){p.ca=0;p.profil='E – Sans achat depuis 30 jours';p.action='1 – Rappeler : aucun achat depuis 30 jours';}else if(n%5===0)p.action='2 – Accueil : cliente depuis moins de deux mois';else if(n%3===0){p.prev=p.ca*3;p.action='1 – Rappeler : achats en baisse de plus de moitié';}p.marge=p.ca*.17;p.ca_avec_cout=p.ca;}
  // 17 instantanés quotidiens ; montants entièrement inventés pour éprouver les cartes.
  for (let n = 0; n < 17; n++) {
    const periode_fin = decalerJour(jourParis(date), -1 - n), ca = 12345678 - n * 111111;
    tables.crm_indicateurs.push({odoo_id:0, periode_fin, calcule_le:periode_fin+'T05:00:00Z', donnees:{
      indicateurs:{date:periode_fin, ca, ca_moyen:ca/42, ca_jour_ouvre:ca/21, pharmacies_actives:42, part_servie:.83, non_servi:2345678},
      marge:ca*.024, ca_avec_cout:ca, marge_taux:.024, controle:{ca, ns_total:2345678},
      periode:[decalerJour(periode_fin, -29), periode_fin], produits:[], laboratoires:[],
    }});
  }
  tables.crm_journal.push(...['comptes','contacts','activites','opportunites','equipe','reglages'].map((objet,n)=>({id:identifiant(8000+n),objet,objet_id:tables[`crm_${objet}`][0].id,action:`${objet}.creer`,acteur_email:'admin@banc.test',created_at:jour(-n),avant:null,apres:structuredClone(tables[`crm_${objet}`][0])})));
  if (volume === 'grand') {
    // Uniquement des copies fictives : même distribution de cas que le petit banc.
    const base = structuredClone(tables);
    for (let n=60;n<3000;n++) {
      const c=structuredClone(base.crm_comptes[n%60]),client=n%7===0;
      Object.assign(c,{id:identifiant(100000+n),nom:`Pharmacie fictive grand ${n}`,cip:`990${String(n).padStart(4,'0')}`,odoo_id:client?100000+n:null,statut:client?'client':'prospect',source:client?'odoo':'annuaire',archive:n%97===0});
      tables.crm_comptes.push(c);
      if(client) for(const i of base.crm_indicateurs.filter(i=>i.odoo_id===[1,3,5,7][n%4])) tables.crm_indicateurs.push({...structuredClone(i),odoo_id:c.odoo_id});
    }
    for (let n=60;n<8000;n++) tables.crm_contacts.push({...structuredClone(base.crm_contacts[n%60]),id:identifiant(200000+n),compte_id:tables.crm_comptes[n%3000].id,nom:`Contact fictif grand ${n}`});
    for (let n=60;n<2000;n++) tables.crm_activites.push({...structuredClone(base.crm_activites[n%60]),id:identifiant(300000+n),compte_id:tables.crm_comptes[n%3000].id});
    for (let n=60;n<600;n++) tables.crm_opportunites.push({...structuredClone(base.crm_opportunites[n%60]),id:identifiant(400000+n),compte_id:tables.crm_comptes[n%3000].id});
  }
  const { creerHandlerAnnuaire, JEU_ANNUAIRE }=await import('../../netlify/functions/crm-annuaire-background.js');
  const annuaire={texte:[enteteAnnuaireFictive,...Array.from({length:20},(_,i)=>ligneAnnuaireFictive(i+1))].join('\n')+'\n',etag:'"extraction-fictive-1"',tailleBloc:113};
  Object.assign(tables.crm_comptes[0],{siret:'99000000000001'});
  Object.assign(tables.crm_comptes[4],{adresse:'2 rue des exemples fictifs',code_postal:'75000'});
  Object.assign(tables.crm_comptes[1],{adresse:'2 rue des exemples fictifs',code_postal:'75000'});
  Object.assign(tables.crm_comptes[3],{finess:'990000002',siret:'99000000000002',source:'annuaire'});
  if (schemaLot) for (const nom of tablesLot) tables[nom]=[];
  const partenaires=tables.crm_comptes.slice(0,60).map(({nom,email},i)=>{
    const id=i+1, numero=String(id).padStart(2,'0');
    return {id,name:nom,email,cip:'29900'+numero,ref:false,active:true,company_id:[2],commercial_partner_id:[id,nom],
      zip:'75000',city:'Ville fictive',street:'Rue fictive',street2:false,phone:false,mobile:'+336000000'+numero,
      country_id:[1,'France'],create_date:jour(-180).slice(0,19).replace('T',' '),user_id:[1],x_studio_tourne:'1'};
  });
  const odoo={partenaires,utilisateurs:[{id:1,active:true,name:'Membre fictif',email:utilisateurs.commercial.email,login:utilisateurs.commercial.email}],
    produits:[{id:1,name:'Produit fictif 01',barcode:'2990001',default_code:'2990001',taxes_id:[1],list_price:10}],
    taxes:[{id:1,name:'Taxe fictive',amount:10,company_id:[2],type_tax_use:'sale'}],
    lignesFacture:partenaires.map(({id,name})=>({id,date:jour(-5).slice(0,10),partner_id:[id,name],product_id:[1,'Produit fictif 01'],
      quantity:2,price_subtotal:20,purchase_price:7,move_type:'out_invoice',move_id:[id],company_id:[2],parent_state:'posted',display_type:'product'}))};
  tables.elixir_pharmacies=partenaires.map(({id,email})=>({odoo_id:id,email}));
  tables.ec_config=[{key:'admin_promos',value:JSON.stringify([{id:1,name:'Menu fictif',active:true,products:[{cip:'2990001',nom:'Produit fictif 01',pn:10}]}])},
    {key:'display_config',value:'{}'}];

  function filtres(p,colonnes,table) {
    let uuidInvalide=false;
    const terme=(k,v)=>{
      colonnes.add(k);
      const [op,...suite]=v.split('.'), valeur=suite.join('.');
      if (!['eq','in','gte','lte','lt','ilike'].includes(op) && !['is.null','not.is.null'].includes(v))
        throw new Error('Opérateur non simulé : '+op);
      const valeurs=op==='in'?new Set(valeur.slice(1,-1).split(',')):null;
      if (table.startsWith('crm_') && ['id','compte_id','inscription_id','message_id','promotion_id','objectif_id','fusion_vers'].includes(k)
        && ['eq','in'].includes(op)) {
        for (const id of valeurs??[valeur]) if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) uuidInvalide=true;
      }
      const motif=op==='ilike' ? new RegExp('^'+valeur.split(/[*%]/).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*')+'$','i') : null;
      return r=>{
        const x=k==='compte_recherche' ? tables.crm_comptes.find(c=>c.id===r.compte_id && recherche(c)) : r[k];
        if (v==='is.null') return x==null;
        if (x==null) return false;
        if (v==='not.is.null') return true;
        if (op==='eq') return String(x)===valeur;
        if (op==='in') return valeurs.has(String(x));
        if (op==='ilike') return motif.test(x);
        const borne=typeof x==='number'?Number(valeur):valeur;
        return op==='gte'?x>=borne:op==='lte'?x<=borne:x<borne;
      };
    };
    const recherche=terme('nom',p.get('compte_recherche.nom')??'ilike.*');
    const tests=[];
    for (const [k,v] of p) {
      if (['select','order','offset','limit','compte_recherche.nom'].includes(k)) continue;
      if (k==='or' || k==='and') {
        const groupe=v.slice(1,-1).split(/,(?![^()]*\))/).map(s=>terme(s.slice(0,s.indexOf('.')),s.slice(s.indexOf('.')+1)));
        tests.push(r=>k==='or'?groupe.some(f=>f(r)):groupe.every(f=>f(r)));
      } else tests.push(terme(k,v));
    }
    return {correspond:r=>tests.every(f=>f(r)),uuidInvalide};
  }
  const jeton = nom => `crm-banc-${nom}`;
  const parJeton = t => utilisateurs[t?.replace(/^crm-banc-/,'')] || (['essai-jeton-admin','essai-jeton'].includes(t) ? utilisateurs.admin : null);
  const appels = [];
  async function fauxFetch(url, opts = {}) {
    appels.push({url,method:opts.method || "GET"});
    const u = new URL(url), method = opts.method || 'GET', body = opts.body ? JSON.parse(opts.body) : {};
    if(u.hostname==='entrepot-fictif.test'){
      const h=new Headers(opts.headers),horodatage=h.get('X-Elixir-Horodatage');
      const signature='sha256='+createHmac('sha256',deps.reclamationsSecret).update(`${horodatage}.${opts.body}`).digest('hex');
      if(method!=='POST' || u.pathname!=='/.netlify/functions/crm-reclamations' || h.has('origin') || h.get('X-Elixir-Signature')!==signature || Math.abs(Number(horodatage)-date.getTime()/1000)>300)return json({},401);
      const ids=body.partner_ids;if(!Array.isArray(ids) || !ids.length || ids.length>50)return json({},400);
      const commun={created_at:date.toISOString(),urgence:'normale',order_ref:'COMMANDE-FICTIVE-01',partner_id:ids[0]};
      return json({reclamations:[{...commun,numero:'EN-601-FICTIF-01',type:'produit_manquant',status:'ouverte',product_name:'Produit fictif 01',qty:2,souhait_pharmacie:'renvoi',source:'chatbot',closed_at:null},{...commun,numero:'EN-601-FICTIF-02',type:'produit_casse',status:'cloturee',product_name:'Produit fictif 02',qty:1,souhait_pharmacie:'avoir',source:'saisie',closed_at:date.toISOString()}],tickets:[{...commun,partner_id:ids.at(-1),reference:'TK-FICTIF-01',categorie:'livraison',objet:'Préciser un horaire de livraison fictif',statut:'ouvert',canal:'chatbot',cloture_at:null}]});
    }
    if(url===JEU_ANNUAIRE)return json({resources:[{title:'personne-activite',url:'https://annuaire-fictif.test/extraction',last_modified:date.toISOString()}]});
    if(u.hostname==='annuaire-fictif.test'){
      const bytes=Buffer.from(annuaire.texte),range=opts.headers?.Range,offset=range && opts.headers['If-Range']===annuaire.etag?Number(range.match(/\d+/)[0]):0;
      if(offset>=bytes.length)return new Response(null,{status:416,headers:{etag:annuaire.etag,'content-range':`bytes */${bytes.length}`}});
      let position=offset;
      const body=new ReadableStream({pull(controller){if(position>=bytes.length){controller.close();return;}const fin=Math.min(position+annuaire.tailleBloc,bytes.length);controller.enqueue(bytes.subarray(position,fin));position=fin;annuaire.apresBloc?.(position);}});
      return new Response(body,{status:offset?206:200,headers:{etag:annuaire.etag,'content-length':String(bytes.length-offset),...(offset?{'content-range':`bytes ${offset}-${bytes.length-1}/${bytes.length}`}:{})}});
    }
    if (![deps.siteUrl,deps.url].includes(u.origin)) throw new Error('Hôte non simulé');
    if(u.pathname==='/.netlify/functions/crm-moteur-background' && method==='POST'){
      return json({},new Headers(opts.headers).get('x-cron-secret')==='cron-fictif'?202:403);
    }
    if(u.pathname.startsWith('/rest/v1/rpc/') && method!=='POST') throw new Error('Méthode non simulée');
    if(u.pathname==='/.netlify/functions/crm-annuaire-background'){const r=await handlerAnnuaire({httpMethod:method,headers:opts.headers});return new Response(r.body,{status:r.statusCode});}
    if(u.pathname==='/rest/v1/rpc/crm_importer_suivi'){
      if(body.p_lignes.some(l=>{const cs=tables.crm_comptes.filter(c=>c.cip===l.cip);return cs.length!==1 || cs[0].id!==l.compte_id;}))return erreurSql('40001');
      const sorties=[];for(const l of body.p_lignes){if(tables.crm_activites.some(a=>a.import_empreinte===l.import_empreinte))continue;const a={...l,id:randomUUID(),version:1,created_at:date.toISOString(),updated_at:date.toISOString()};delete a.cip;tables.crm_activites.push(a);sorties.push(a);tables.crm_journal.push({id:randomUUID(),objet:'activites',objet_id:a.id,avant:null,apres:structuredClone(a),acteur_email:opts.headers['x-crm-email'],action:opts.headers['x-crm-action'],created_at:date.toISOString()});}return json([{creees:sorties.length}]);
    }
    if(/^\/rest\/v1\/rpc\/crm_annuaire_(commencer|decider|checkpoint|arreter|lot|fin)$/.test(u.pathname))return rpcAnnuaire(tables,u.pathname.split('crm_annuaire_')[1],body,opts.headers,maintenant);
    if(u.pathname === '/auth/v1/admin/users') {
      const page=Number(u.searchParams.get('page')||1),taille=Number(u.searchParams.get('per_page')||100),users=Object.values(utilisateurs);
      return json({users:users.slice((page-1)*taille,page*taille),last_page:Math.ceil(users.length/taille)});
    }
    if(u.pathname.startsWith('/auth/v1/admin/users/')){
      const user=Object.values(utilisateurs).find(x=>x.id===u.pathname.split('/').at(-1));if(!user)return json({},404);
      if(method==='PUT')user.app_metadata={...user.app_metadata,...body.app_metadata};return json(user);
    }
    if(u.pathname==='/.netlify/functions/crm-indicateurs-background'){
      if(opts.headers['x-cron-secret']!=='cron-fictif')return json({},403);
      tables.crm_synchros.push({id:randomUUID(),debut:date.toISOString(),fin:date.toISOString(),statut:'termine',compteurs:{instantanes:46},erreur:null,created_at:date.toISOString(),updated_at:date.toISOString(),version:1});await creerCacheCrm(deps).invalider();return json({},202);
    }
    if (u.pathname === '/auth/v1/user') { const user = parJeton(opts.headers.Authorization?.slice(7)); return json(user || {},user ? 200 : 401); }
    if (u.pathname === '/auth/v1/token') { const nom = Object.keys(utilisateurs).find(k => utilisateurs[k].email === body.email); return nom ? json({ user:utilisateurs[nom],access_token:jeton(nom),refresh_token:`crm-refresh-${nom}`,expires_in:3600 }) : json({},401); }
    if (!u.pathname.startsWith('/rest/v1/')) throw new Error('Service non simulé');
    const t = u.pathname.slice('/rest/v1/'.length), p = u.searchParams;
    const rpc=t.startsWith('rpc/');
    if (!['GET','POST','PATCH'].includes(method)) throw new Error('Méthode non simulée');
    if (!schemaLot && (tablesLot.includes(t) || t==='crm_comptes_suivi')) return erreurSql('PGRST205');
    const colonnes=new Set();
    for (const champ of (p.get('select')??'').split(',')) colonnes.add(champ.split(':').at(-1).split('->')[0]);
    for (const tri of (p.get('order')??'').split(',')) colonnes.add(tri.split('.')[0]);
    const {correspond,uuidInvalide}=filtres(p,colonnes,t);
    if (!schemaLot && Object.hasOwn(colonnesLot,t)) {
      const absentes=colonnesLot[t].split(' ');
      if (absentes.some(k=>Object.hasOwn(body,k))) return erreurSql('PGRST204');
      if (absentes.some(k=>colonnes.has(k))) return erreurSql('42703');
    }
    if (sansIdentifiant(t) && colonnes.has('id')) return erreurSql('42703');
    let rows = Object.hasOwn(tables,t) ? tables[t] : null;
    const suivi=t==='crm_comptes_suivi';
    const scores=suivi && new Map(tables.crm_scores.map(r=>[r.compte_id,r]));
    if (suivi || t === 'crm_comptes_indicateurs') rows = tables.crm_comptes.map(c => {
      const dernier = tables.crm_indicateurs.filter(r => r.odoo_id === c.odoo_id).sort((a,b) => b.periode_fin.localeCompare(a.periode_fin))[0],i=dernier?.donnees;
      const compte={...c};
      for (const k of colonnesLot.crm_comptes.split(' ')) delete compte[k];
      if (suivi) {
        const score=scores.get(c.id);
        for (const k of ['etape_vie','alerte','plan_conseille','motif_conseille','exclusion','enjeu','risque_niveau']) compte[k]=score?.[k]??null;
        compte.scores_du=score?.date_calcul??null;
      }
      return { ...compte,periode_fin:dernier?.periode_fin || null,indicateurs:i || null,ca:i?.ca ?? null,evolution:i?.prev ? (i.ca/i.prev-1)*100 : null,profil:i?.profil ?? null,action_proposee:i?.action ?? null,non_servi:i ? i.ns_fond+i.ns_cher+i.ns_glp : null };
    });
    if (!rows && !rpc) throw new Error('Ressource non simulée : '+t);
    if (uuidInvalide) return erreurSql('22P02');
    if (method === 'GET') {
      const result = rows.filter(correspond);
      const tris=(p.get('order') || '').split(',').map(o=>o.split('.'));
      result.sort((a,b) => {
        for(const [k,sens,nulles] of tris){
          const valeur=r=>k==="crm_comptes(nom)" ? tables.crm_comptes.find(c=>c.id===r.compte_id)?.nom : r[k];
          const av=valeur(a),bv=valeur(b),direction=sens==='desc'?-1:1;
          if(av==null || bv==null){
            if(av==null && bv==null)continue;
            return (av==null?1:-1)*(nulles==='nullslast'?1:direction);
          }
          const cmp=typeof av==='number'?av-bv:String(av).localeCompare(String(bv));
          if(cmp)return cmp*direction;
        }
        return 0;
      });
      const offset = Number(p.get('offset') || 0), select = p.get('select');
      const resultats = result.slice(offset,offset+Number(p.get('limit') || 1000)).map(r => select && !select.split(',').includes('*') ? Object.fromEntries(select.split(',').map(k => {
        const [alias,champ]=k.includes(':')?k.split(':'):[k,k],chemin=champ.split('->');
        return [alias,chemin.reduce((v,k)=>v?.[k],r)];
      })) : r);
      return json(resultats,200,{ 'content-range':`*/${result.length}` });
    }
    if (!rpc && (!t.startsWith('crm_') || suivi || t==='crm_comptes_indicateurs')) throw new Error('Lecture seule');
    try {
      return json(ecriture({tables,ressource:t,corps:body,entetes:opts.headers,date:date.toISOString(),schemaLot,
        cibles:method==='POST'?[null]:rows.filter(correspond)}));
    } catch (err) {
      if (!err.code) throw err;
      return erreurSql(err.code);
    }
  }
  async function fauxOdoo(model,method,args,kw={}) {
    const domaine=args[0]??[];
    function satisfait(r,conditions) {
      return conditions.every(([champ,op,v])=>{
        const valeur=r[champ==='move_id.move_type'?'move_type':champ], x=Array.isArray(valeur)?valeur[0]:valeur??false;
        if (op==='in') return v.includes(x);
        if (op==='=') return x===v;
        if (op==='!=') return x!==v;
        if (op==='>=') return x>=v;
        if (op==='<=') return x<=v;
        throw new Error('Domaine Odoo non simulé');
      });
    }
    if (model==='account.move' && method==='read_group' && args[2]?.[0]==='partner_id' &&
      !domaine.some(x=>x[0]==='invoice_date' && x[1]==='>=')) {
      const premieres=new Map();
      for (const ligne of odoo.lignesFacture) {
        const {partner_id,date}=ligne;
        if (!satisfait({...ligne,state:ligne.parent_state,invoice_date:date},domaine)) continue;
        if (!partner_id || premieres.get(partner_id[0])?.invoice_date<=date) continue;
        premieres.set(partner_id[0],{partner_id,invoice_date:date});
      }
      return structuredClone([...premieres.values()]);
    }
    const source={'res.partner':'partenaires','res.users':'utilisateurs','product.product':'produits','account.tax':'taxes','account.move.line':'lignesFacture'}[model];
    if (source && ['search_read','search','read'].includes(method) && (model!=='res.partner' || method==='read' ||
      domaine[0]!=='|' && domaine.some(([k,op])=>k==='cip' || op==='in' && ['id','commercial_partner_id'].includes(k)))) {
      const conditions=method==='read'?[['id','in',domaine]]:domaine;
      const lignes=odoo[source].filter(r=>satisfait(r,conditions));
      const debut=kw.offset??0, page=lignes.slice(debut,debut+(kw.limit||lignes.length));
      if (method==='search') return page.map(r=>r.id);
      const champs=kw.fields??args[1];
      if (!champs?.length) return structuredClone(page);
      return structuredClone(page.map(r=>Object.fromEntries(['id',...champs].map(k=>[k,r[k]??false]))));
    }
    if (model === 'res.partner' && method === 'search_read' && args[0][0] === '|') return [{id:1,cip:'2000001'}, {id:2,ref:'2000002'}];
    if (method === 'read_group' && ['account.move','account.move.line'].includes(model)) {
      const domaine = args[0], champ = model === 'account.move' ? 'invoice_date' : 'date';
      const debut = domaine.find(x => x[0] === champ && x[1] === '>=')[2];
      const fin = domaine.find(x => x[0] === champ && x[1] === '<=')[2];
      await new Promise(resolve => setTimeout(resolve, 600));
      // Scénario d'erreur documenté : toute plage commençant le 13 janvier 2025.
      if (debut === '2025-01-13') throw new Error('Panne Odoo fictive');
      const jours = [];
      for (let j = debut; j <= fin; j = decalerJour(j, 1)) jours.push(j);
      if (model === 'account.move.line') {
        const avoir = domaine.some(x => x[0] === 'move_type' && x[2] === 'out_refund');
        return [{purchase_price:100, quantity:jours.length * (avoir ? 1 : 100), price_subtotal:jours.length * (avoir ? 120 : 15000)}];
      }
      const caFictif = j => 300000 + (Number(j.slice(5,7)) * 7919 + Number(j.slice(8)) * 3571) % 180000;
      if (args[2][0] === 'commercial_partner_id') return [{commercial_partner_id:[1],amount_untaxed_signed:jours.reduce((s,j) => s + caFictif(j), 0)}];
      return jours.map(j => ({__range:{'invoice_date:day':{from:j}},amount_untaxed_signed:caFictif(j)}));
    }
    if(model==='res.partner' && method==='search_read'){const id=args[0].find(x=>x[0]==='commercial_partner_id')[2];return [{id:10000+id}];}
    if (model !== 'account.move' || method !== 'search_read') throw new Error('Lecture non simulée');
    if (kw.offset) return [];
    const n = args[0].find(x => x[0] === 'partner_id.commercial_partner_id')?.[2];
    return [{ id:n*10,name:`FACT-FICTIVE-${n}`,invoice_date:'2026-11-10',move_type:'out_invoice',amount_untaxed:150+n,is_move_sent:true },{ id:n*10+1,name:`AVOIR-FICTIF-${n}`,invoice_date:'2026-11-12',move_type:'out_refund',amount_untaxed:12,is_move_sent:false }];
  }
  const cacheMagasin=creerBlobsMemoire(), joursMagasin=creerBlobsMemoire();
  const seriesMagasin=creerBlobsMemoire();
  const deps = { seriesMagasin,env:{CRM_OPPOSITION_SECRET:'fictif-banc-'.padEnd(40,'0'),CONTEXT:'production'},
    push:{config:()=>({ok:false}),stock:null,lancer:null,envoyer:null},pauseEmailMs:0,pauseRepriseMs:0,
    cacheMagasin, joursMagasin, entrepotUrl:'https://entrepot-fictif.test',reclamationsSecret:'secret-de-banc-reclamations-invente-uniquement',siteUrl:'https://site-fictif.test',cronSecret:'cron-fictif',fetch:fauxFetch,url:'https://supabase-fictif.test',cle:'serveur-fictif',authCle:'auth-fictive',adminEmail:'',maintenant,odoo:fauxOdoo,rateLimit:() => null };
  await creerJoursCrm(deps).enregistrer({jours:Object.fromEntries(Array.from({length:30}, (_, n) =>
    [decalerJour(jourParis(date), -1 - n), {demandes:100, servies:83, manques:[[1,1,7 + n % 3]]}])), prix:{1:12345}});
  const handlerAnnuaire=creerHandlerAnnuaire({...deps,autoriser:e=>e.headers?.['x-cron-secret']==='cron-fictif'});
  const handlers = { crm:creerHandlerCrm(deps),'crm-login':creerHandlerLogin(deps) };
  const banc={ odoo,seriesMagasin,moteurJoue:false,tables,utilisateurs,deps,annuaire,handlerAnnuaire,appels,cacheMagasin,async repondre({ fn,methode='POST',corps,entetes={} }) {
    if (fn === 'admin-refresh') {
      let body; try { body = typeof corps === 'string' ? JSON.parse(corps) : corps; } catch { return null; }
      const nom = body?.refresh_token?.replace(/^crm-refresh-/,'');
      if (!utilisateurs[nom] || !body.refresh_token.startsWith('crm-refresh-')) return null;
      return { statut:200,texte:JSON.stringify({ success:true,token:jeton(nom),refresh_token:body.refresh_token,expires_in:3600 }),source:'CRM fictif' };
    }
    if (!handlers[fn]) return null;
    const r = await handlers[fn]({ httpMethod:methode,headers:entetes,body:typeof corps === 'string' ? corps : JSON.stringify(corps) });
    return { statut:r.statusCode,texte:r.body,entetes:r.headers,source:'CRM fictif · vraies fonctions' };
  } };
  if (moteur) {
    const fichier=new URL('./crm-banc-series.mjs',import.meta.url);
    const series=await import(fichier.href).catch(err=>{
      if (err.code!=='ERR_MODULE_NOT_FOUND' || err.url!==fichier.href) throw err;
    });
    if (series) {
      await series.jouerMoteur(banc,{date});
      banc.moteurJoue=true;
    }
  }
  return banc;
}
let monde;
export async function repondreCrm(options) {
  if (!['crm','crm-login','admin-refresh'].includes(options.fn)) return null;
  monde ||= creerBancCrm({moteur:true});
  return (await monde).repondre(options);
}
