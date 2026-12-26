import { randomUUID } from 'node:crypto';

const finales = ['reussi','sans_effet','sorti'];
const active = r => ['en_attente','en_cours','en_pause'].includes(r.statut);
const ouverte = r => r.statut === 'a_faire';
const sansId = {
  scores:'compte_id', promotion_cibles:'promotion_id compte_id',
  promotion_mesures:'promotion_id', objectifs_realises:'objectif_id',
};
const journalisees = new Set(['plans','plan_inscriptions','promotions','canaux','messages','oppositions','objectifs']);
const nuls = liste => Object.fromEntries(liste.split(' ').map(k=>[k,null]));
const defauts = {
  moteur_passages:{ statut:'en_cours', fin:null, bilan:{}, erreur_code:null },
  scores:{ ...nuls('exclusion etape_vie alerte recence anciennete ca_30 courant_30 base_mensuelle indice risque risque_niveau risque_frequence baisse croissance demarrage activation ecart_semblables enjeu plan_conseille motif_conseille'),
    gammes:[], risque_nuits_fort:0, ecart_detail:[], raisons:[], produits:[], modeles:{}, joignable:{} },
  modeles:{ empreinte:null, observations:0, mesures:{}, fiable:false, actif:false, fige:false },
  plans:{ etat:'preparation', etapes:{}, reglages:{} },
  plan_inscriptions:{ ...nuls('reference enjeu score attendu motif_sortie'),
    statut:'en_attente', temoin:false, rang:0, resultat:{}, controle:{}, source:'moteur', sortie:null },
  promotions:{ ...nuls('menu_cle accroche conditions objectif audience_figee_le responsable_email notes'),
    statut:'brouillon', produits:[], classe_contenu:'medicament', canaux:[], audience:{}, temoin_pct:0 },
  promotion_cibles:{ ...nuls('score ca_avant ca_pendant ca_apres acheteuse'),
    temoin:false, statut:'ciblee', exclusion:null },
  promotion_mesures:{ mesure:{} },
  canaux:{ mode:'manuel', actif:true, ordre:100 },
  messages:{ ...nuls('promotion_id titre lien taille valide_par valide_le valide_empreinte attestation_nom attestation_le envoye_par envoye_le pris_le reference_externe erreur_code notes'),
    heure_prevue:'10:00', corps:'', audience:'cibles', statut:'brouillon', bilan:{} },
  message_envois:{ ...nuls('fait_le fait_par detail'),
    empreinte:'', statut:'a_faire' },
  oppositions:{ ...nuls('motif auteur_email leve_par leve_motif'),
    leve_le:null, empreinte:null, compte_id:null },
  objectifs:{ ...nuls('libelle unite proposition realise_saisi valide_par valide_le'),
    statut:'propose', source:'systeme', detail:{}, cible:null },
  objectifs_realises:{ points:[], detail:{} },
};
export const tablesLot = Object.keys(defauts).map(n => 'crm_'+n);
export const sansIdentifiant = t => Object.hasOwn(sansId,t.slice(4));
export const colonnesLot = {
  crm_comptes:'mobile inscrit_le tournee commercial_odoo_email fusion_vers sans_cip_depuis',
  crm_activites:'origine canal inscription_id rang_plan tentative script message objet resultat_code frein message_id',
  crm_equipe:'capacite_jour', crm_reglages:'moteur',
};
function exiger(condition,code='23514') {
  if (!condition) throw Object.assign(new Error('Contrainte SQL simulée'),{code});
}
const colonnesScore = 'compte_id '+Object.keys(defauts.scores).join(' ');
const obligatoires = {
  moteur_passages:'mode date_calcul', scores:'compte_id passage_id date_calcul', modeles:'nom numero entraine_le',
  plans:'code modele nom', plan_inscriptions:'plan compte_id motif sequence assigne_email entree',
  promotions:'nom type debut fin', promotion_cibles:'promotion_id compte_id rang', promotion_mesures:'promotion_id etat',
  canaux:'code libelle', messages:'canal date_prevue', message_envois:'message_id compte_id',
  oppositions:'canal source', objectifs:'periode indicateur perimetre', objectifs_realises:'objectif_id',
};
const statuts = {
  moteur_passages:['en_cours','termine','echec','abandonne'],
  plan_inscriptions:['en_attente','en_cours','en_pause',...finales],
  promotions:['brouillon','planifiee','en_cours','terminee','archivee'],
  promotion_cibles:['ciblee','exclue'],
  messages:['brouillon','valide','programme','en_cours','envoye','annule','echec'],
  message_envois:['a_faire','en_cours','envoye','echec','oppose','sans_coordonnee','bloque'],
  objectifs:['propose','valide'],
};
const entiers = new Set('p_version p_rang_attendu rang rang_plan recence anciennete risque_nuits_fort observations'.split(' '));
const nombres = new Set('ca_30 courant_30 base_mensuelle indice risque risque_frequence baisse croissance demarrage activation ecart_semblables enjeu reference score attendu ca_avant ca_pendant ca_apres proposition realise projection'.split(' '));
const identifiants = new Set('p_passage p_inscription p_promotion p_message p_compte compte_id objectif_id'.split(' '));
const dates = new Set('p_date p_envois_avant p_cibles_avant entraine_le entree sortie echeance'.split(' '));
function convertir(k,v) {
  if (v==null) return null;
  if (identifiants.has(k)) return uuid(v);
  if (entiers.has(k)) {
    exiger(/^[+-]?\d+$/.test(String(v).trim()),'22P02');
    exiger(Number(v)>=-2147483648 && Number(v)<=2147483647,'22003');
    return Number(v);
  }
  if (nombres.has(k)) {
    exiger(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(String(v).trim()),'22P02');
    return Number(v);
  }
  if (['p_remplacer','temoin','fiable','fige','acheteuse'].includes(k)) {
    const texte=String(v).trim().toLowerCase();
    if (['true','t','yes','on','1'].includes(texte)) return true;
    exiger(['false','f','no','off','0'].includes(texte),'22P02');
    return false;
  }
  if (dates.has(k)) {
    const jour=String(v).match(/^(\d{4}-\d\d-\d\d)(?:[T ]|$)/)?.[1];
    exiger(jour,'22007');
    const temps=Date.parse(jour);
    exiger(Number.isFinite(temps) && new Date(temps).toISOString().slice(0,10)===jour,'22008');
    const heure=String(v).match(/[T ](\d\d):(\d\d)(?::(\d\d))?/);
    if (heure) exiger(+heure[1]<=24 && +heure[2]<60 && +(heure[3]??0)<=60,'22008');
    exiger(Number.isFinite(Date.parse(v)),'22007');
    return k==='echeance' ? v : jour;
  }
  return v;
}
const champs = (r,liste) => Object.fromEntries(liste.split(' ').filter(k => r[k]!=null).map(k => [k,convertir(k,r[k])]));
const signatures = {
  commencer_moteur:'p_mode p_date',
  publier_scores:'p_passage p_date p_scores',
  activer_modele:'p_modele',
  entrer_en_plan:'p_lignes',
  avancer_inscription:'p_inscription p_rang_attendu',
  figer_audience:'p_promotion p_version p_cibles',
  mesurer_promotion:'p_promotion p_cibles p_mesure p_etat',
  ouvrir_envois:'p_message p_version p_lignes',
  ouvrir_activites:'p_message p_version p_activites',
  enregistrer_opposition:'',
  proposer_objectifs:'p_lignes',
  publier_realises:'p_lignes',
  purger_promotions:'p_envois_avant p_cibles_avant',
  effacer_communications:'p_compte',
};
const facultatifs = {
  avancer_inscription:{p_activite:null,p_changement:{}},
  enregistrer_opposition:nuls('p_compte p_canal p_empreinte p_source p_motif p_auteur'),
  proposer_objectifs:{p_remplacer:false},
};
function parametres(nom,corps) {
  const requis=signatures[nom].split(' ').filter(Boolean), options=facultatifs[nom]??{};
  exiger(objet(corps) && requis.every(k=>Object.hasOwn(corps,k)) &&
    Object.keys(corps).every(k=>requis.includes(k) || Object.hasOwn(options,k)),'PGRST202');
  return Object.fromEntries(Object.entries({...options,...corps}).map(([k,v])=>[k,convertir(k,v)]));
}
const requis = (r,liste) => exiger(liste.split(' ').every(k => r?.[k]!=null));
const meme = (a,b,liste) => liste.split(' ').every(k => a[k]===b[k]);
const objet = r => r != null && typeof r==='object' && !Array.isArray(r);
function exigerChamps(r,liste) {
  exiger(objet(r) && liste.split(' ').every(k => r[k]!=null && r[k]!==''));
}
function tableau(lignes,cles,nonVide=false) {
  exiger(Array.isArray(lignes) && (!nonVide || lignes.length) && lignes.every(objet));
  if (cles) for (const r of lignes) exigerChamps(r,cles);
  return lignes;
}
function uuid(v) {
  if (v==null) return null;
  if (typeof v==='string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(v)) return v;
  const texte=String(v).replace(/^\{(.+)\}$/,'$1');
  exiger(/^(?:[\da-f]{4}-?){7}[\da-f]{4}$/i.test(texte),'22P02');
  return texte.toLowerCase().replaceAll('-','').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5');
}
function sansDoublon(cles) {
  const ids=new Set(cles);
  exiger(ids.size===cles.length,'23505');
  return ids;
}
function memeOpposition(a,b) {
  const nul = '00000000-0000-0000-0000-000000000000';
  return a.leve_le==null && b.leve_le==null && (a.compte_id??nul)===(b.compte_id??nul)
    && a.canal===b.canal && (a.empreinte??'')===(b.empreinte??'');
}
const cleObjectif = 'periode indicateur perimetre';
const cleEnvoi = 'message_id compte_id empreinte';
function verifier(n,r,avant,lire,conflitIgnore) {
  let ignorer=false;
  const autres = test => lire(n).some(a => a!==avant && test(a));
  const unique = (cle,condition=()=>true) => {
    if (condition(r) && autres(a => condition(a) && meme(a,r,cle))) {
      exiger(cle===conflitIgnore,'23505');
      ignorer=true;
    }
  };
  const lien = (table,id,compte) => {
    if (id!=null) {
      uuid(id);
      exiger(lire(table).some(a => a.id===id && (compte==null || a.compte_id===compte)),'23503');
    }
  };
  if (r.id!=null) { uuid(r.id); unique('id'); }
  if (sansId[n]) unique(sansId[n]);
  lien('comptes',r.compte_id);
  lien('promotions',r.promotion_id);
  lien('messages',r.message_id);
  lien('objectifs',r.objectif_id);
  if (defauts[n]) {
    requis(r,obligatoires[n]);
    if (statuts[n]) exiger(statuts[n].includes(r.statut));
    if (!sansId[n]) exiger(r.id && r.version>0);
    for (const [k,v] of Object.entries(defauts[n])) {
      if (Array.isArray(v)) exiger(Array.isArray(r[k]));
      else if (objet(v)) exiger(objet(r[k]));
    }
    const codes={scores:['plan_conseille','motif_conseille'],modeles:['nom'],plans:['code'],
      plan_inscriptions:['motif','motif_sortie'],promotion_cibles:['exclusion'],canaux:['code'],
      messages:['canal'],message_envois:['detail'],objectifs:['indicateur']};
    for (const k of codes[n]??[]) if (r[k]!=null) exiger(/^[a-z][a-z0-9_]{1,29}$/.test(r[k]));
  }
  if (r.empreinte!=null && !(n==='message_envois' && r.empreinte==='')) exiger(/^[a-f0-9]{64}$/.test(r.empreinte));
  for (const k of ['risque','risque_frequence','baisse','croissance','demarrage','activation','attendu','score']) {
    if (['scores','plan_inscriptions'].includes(n) && r[k]!=null) exiger(r[k]>=0 && r[k]<=1);
  }
  switch (n) {
    case 'comptes':
      lien('comptes',r.fusion_vers);
      exiger(r.fusion_vers!==r.id);
      break;
    case 'equipe':
      unique('utilisateur_id'); unique('email');
      exiger(r.capacite_jour==null || r.capacite_jour>=0 && r.capacite_jour<=99);
      break;
    case 'reglages': if ('moteur' in r) exiger(objet(r.moteur)); break;
    case 'activites':
      lien('plan_inscriptions',r.inscription_id,r.compte_id);
      lien('contacts',r.contact_id,r.compte_id);
      lien('opportunites',r.opportunite_id,r.compte_id);
      unique('inscription_id rang_plan',a => a.inscription_id!=null && a.rang_plan!=null && a.statut!=='annule');
      unique('inscription_id',a => a.inscription_id!=null && ouverte(a));
      unique('message_id compte_id',a => a.message_id!=null);
      exiger(r.origine==null || ['saisie','plan','promotion'].includes(r.origine));
      exiger(r.canal==null || ['telephone','email','whatsapp','visite'].includes(r.canal));
      exiger((r.origine==='plan')===(r.inscription_id!=null) && (r.origine==='promotion')===(r.message_id!=null));
      exiger(r.rang_plan==null || r.rang_plan>=0);
      exiger(r.tentative==null || r.tentative>=0 && r.tentative<=9);
      break;
    case 'moteur_passages':
      unique('mode',a => a.statut==='en_cours');
      exiger(['nuit','reprise','envoi'].includes(r.mode) && (r.statut==='en_cours')===(r.fin==null));
      break;
    case 'scores':
      uuid(r.passage_id);
      exiger(r.etape_vie==null || ['inscrite','demarrage','a_consolider','reguliere','occasionnelle','perdue','essai_sans_suite'].includes(r.etape_vie));
      exiger(r.alerte==null || ['silence','decrochage','baisse','gamme'].includes(r.alerte));
      exiger(r.risque_niveau==null || ['fort','moyen','faible'].includes(r.risque_niveau));
      exiger(r.gammes.every(g=>['chers','glp','fond'].includes(g)));
      exiger(r.exclusion==null || ['bloquee','disparue','hors_territoire','opposition'].includes(r.exclusion));
      exiger(r.risque_nuits_fort>=0 && (r.recence??0)>=0 && (r.anciennete??0)>=0);
      break;
    case 'modeles': exiger(r.numero>0 && r.observations>=0); unique('nom numero'); unique('nom',a => a.actif); break;
    case 'plans':
      unique('code');
      exiger(['preparation','actif','en_pause'].includes(r.etat));
      exiger(r.etat==='preparation' || r.responsable_email!=null && r.textes_relus_le!=null);
      if (avant && avant.code!==r.code) exiger(!lire('plan_inscriptions').some(a=>a.plan===avant.code),'23503');
      break;
    case 'canaux': unique('code'); break;
    case 'promotions':
      exiger(r.fin>=r.debut && r.temoin_pct>=0 && r.temoin_pct<=30);
      exiger(r.type==='offre_prix' || r.type==='mise_en_avant' && r.menu_cle==null);
      break;
    case 'messages':
      exiger(['brouillon','annule'].includes(r.statut) || r.valide_par!=null && r.valide_le!=null);
      exiger(r.audience==='cibles' ? r.promotion_id!=null : r.canal!=='push');
      exiger((r.attestation_nom==null)===(r.attestation_le==null));
      break;
    case 'plan_inscriptions':
      exiger(lire('plans').some(a => a.code===r.plan),'23503');
      unique('id compte_id'); unique('compte_id',active);
      exiger(['moteur','manuel'].includes(r.source));
      exiger(Array.isArray(r.sequence) && r.rang>=0 && !(r.temoin && r.motif==='perdue'));
      exiger(finales.includes(r.statut)===(r.sortie!=null) && (!r.sortie || r.sortie>=r.entree));
      break;
    case 'promotion_cibles':
      exiger(r.rang>0 && (r.statut==='exclue')===(r.exclusion!=null) && !(r.temoin && r.exclusion));
      break;
    case 'promotion_mesures': exiger(['en_cours','provisoire','definitive'].includes(r.etat)); break;
    case 'message_envois': unique(cleEnvoi); break;
    case 'oppositions':
      exiger(['tous','email','whatsapp','telephone','push','visite'].includes(r.canal) && ['lien','manuel'].includes(r.source));
      exiger((r.compte_id!=null || r.empreinte!=null) && (r.canal!=='tous' || r.empreinte==null));
      exiger((r.leve_le==null)===(r.leve_par==null) && (r.leve_le==null || r.leve_motif?.trim()));
      exiger(!autres(a => memeOpposition(a,r)),'23505');
      break;
    case 'objectifs':
      unique(cleObjectif);
      exiger(/^\d{4}-(0[1-9]|1[0-2])$/.test(r.periode));
      exiger(/^(global|plan:[a-z][a-z0-9_]{1,29}|personne:[^\s]{3,200})$/.test(r.perimetre));
      exiger(r.statut!=='valide' || r.cible!=null);
      break;
  }
  return !ignorer;
}

// Les lignes sont remplacées, jamais mutées avant validation de toute la transaction.
function transaction(tables,entetes,date) {
  const copies = new Map(), h = new Headers(entetes);
  const lire = n => copies.get(n) ?? tables['crm_'+n];
  function copie(n) {
    if (!copies.has(n)) copies.set(n,lire(n).slice());
    return copies.get(n);
  }
  function retirer(n,test) {
    const avant=lire(n), apres=avant.filter(r => !test(r));
    copies.set(n,apres);
    return avant.length-apres.length;
  }
  function ecrire(n,d,avant=null,conflitIgnore=null) {
    const service = defauts[n] && !sansId[n];
    const base = avant ?? {
      ...(!sansId[n] && n!=='indicateurs' ? {id:randomUUID()} : {}),
      ...(service ? {version:1,created_at:date,updated_at:date} : {}),
      ...(n==='moteur_passages' ? {debut:date} : {}),
      ...(n==='promotion_cibles' ? {created_at:date} : {}),
      ...(n==='scores' ? {updated_at:date} : {}),
      ...(['promotion_mesures','objectifs_realises'].includes(n) ? {calcule_le:date} : {}),
    };
    const r={...structuredClone(defauts[n]),...base,...d};
    if (!verifier(n,r,avant,lire,conflitIgnore)) return null;
    const lignes=copie(n);
    if (avant) lignes[lignes.indexOf(avant)]=r;
    else lignes.push(r);
    if (!defauts[n] || journalisees.has(n)) copie('journal').push({
      id:randomUUID(),objet:n,objet_id:r.id,avant:structuredClone(avant),apres:structuredClone(r),
      action:h.get('x-crm-action')??(avant?'update':'insert'),acteur_email:h.get('x-crm-email'),acteur_id:h.get('x-crm-acteur')||null,created_at:date,
    });
    return r;
  }
  const modifier = (n,r,d) => ecrire(n,{...d,version:r.version+1,updated_at:date},r);
  const trouver = (n,id) => {
    const cle=uuid(id);
    const r=lire(n).find(a => cle!=null && a.id===cle);
    exiger(r,'23503');
    return r;
  };
  function valider() {
    for (const [n,lignes] of copies) {
      const table=tables['crm_'+n];
      if (n==='journal') {
        for (let i=table.length;i<lignes.length;i++) table.push(lignes[i]);
        continue;
      }
      const originaux=new Map(table.filter(r=>r.id).map(r=>[r.id,r]));
      table.length=0;
      for (const r of lignes) {
        const original=originaux.get(r.id);
        table.push(original ? Object.assign(original,r) : r);
      }
    }
  }
  return { lire,retirer,ecrire,modifier,trouver,valider,date };
}

const activiteVide=nuls('canal echeance realise_at resultat assigne_email notes contact_id opportunite_id inscription_id rang_plan script message objet resultat_code frein message_id import_empreinte');
function creerActivite(ecrire,date,a,liens) {
  exiger(['appel','visite','email','rendez_vous','note','tache'].includes(a.type) && String(a.titre).trim());
  ecrire('activites',{...activiteVide,...champs(a,'type canal titre echeance assigne_email auteur_email script message'),
    ...liens,statut:'a_faire',tentative:0,version:1,created_at:date,updated_at:date},null,liens.message_id?'message_id compte_id':null);
}

const fonctions = {
  commencer_moteur({lire,modifier,retirer,ecrire,date},{p_mode:mode,p_date:date_calcul}) {
    exiger(['nuit','reprise','envoi'].includes(mode) && date_calcul);
    const n='moteur_passages';
    for (const r of lire(n)) if (r.statut==='en_cours' && Date.parse(date)-Date.parse(r.debut)>=1200000)
      modifier(n,r,{statut:'abandonne',erreur_code:'delai_depasse',fin:date});
    if (lire(n).some(r => r.statut==='en_cours' && (r.mode===mode || (mode!=='envoi' && r.mode!=='envoi')))) return [];
    const anciens=new Set(lire(n).filter(r => r.mode===mode)
      .sort((a,b)=>Date.parse(b.debut)-Date.parse(a.debut) || b.id.localeCompare(a.id)).slice(199));
    retirer(n,r => anciens.has(r));
    return [ecrire(n,{mode,date_calcul})];
  },
  publier_scores({lire,retirer,ecrire,date},{p_passage:passage_id,p_date:date_calcul,p_scores}) {
    exiger(date_calcul);
    const scores=tableau(p_scores,'compte_id',true);
    exiger(lire('moteur_passages').some(r => r.id===passage_id && r.mode==='nuit' && r.statut==='en_cours' && Date.parse(date)-Date.parse(r.debut)<1200000),'40001');
    const ids=sansDoublon(scores.map(r=>uuid(r.compte_id)));
    const retires=lire('scores').filter(r => !ids.has(r.compte_id)).length;
    retirer('scores',()=>true);
    for (const r of scores) {
      ecrire('scores',{...champs(r,colonnesScore),passage_id,date_calcul,updated_at:date});
    }
    return [{ecrits:scores.length,retires}];
  },
  activer_modele({lire,retirer,modifier,ecrire},{p_modele:m}) {
    exigerChamps(m,'nom entraine_le');
    const anciens=lire('modeles').filter(a=>a.nom===m.nom).sort((a,b)=>b.numero-a.numero);
    const actif=anciens.find(a=>a.actif);
    exiger(!actif?.fige,'40001');
    if (actif) modifier('modeles',actif,{actif:false});
    const numeros=new Set(anciens.slice(25).map(a=>a.numero));
    retirer('modeles',a=>a.nom===m.nom && numeros.has(a.numero));
    return [ecrire('modeles',{...champs(m,'nom entraine_le observations mesures fiable fige empreinte'),numero:(anciens[0]?.numero??0)+1,actif:true})];
  },
  entrer_en_plan({lire,trouver,ecrire},{p_lignes}) {
    const sorties=[];
    tableau(p_lignes,'plan compte_id motif assigne_email entree');
    exiger(p_lignes.every(r=>r.sequence!=null));
    const plans=new Map(lire('plans').map(r=>[r.code,r]));
    exiger(p_lignes.every(r=>plans.has(r.plan)),'23503');
    for (const r of p_lignes) trouver('comptes',r.compte_id);
    for (const r of p_lignes) {
      const ligne=champs(r,'plan compte_id motif temoin sequence assigne_email reference enjeu score attendu entree source');
      if (plans.get(r.plan).etat!=='actif') continue;
      const creee=ecrire('plan_inscriptions',{...ligne,statut:ligne.temoin?'en_cours':'en_attente'},null,'compte_id');
      if (creee) sorties.push(creee);
    }
    return sorties;
  },
  avancer_inscription({lire,trouver,ecrire,modifier,date},{p_inscription:id,p_rang_attendu,p_activite:a,p_changement}) {
    const d=p_changement??{};
    exiger((a==null || objet(a)) && objet(d) && (d.resultat==null || objet(d.resultat)));
    const s=d.statut, arret=finales.includes(s) || s==='en_pause';
    exiger((s==null || arret || s==='en_cours') && (!finales.includes(s) || d.sortie) && !(a && arret));
    if (a!=null) exigerChamps(a,'type titre assigne_email auteur_email rang_plan');
    const n='plan_inscriptions', r=trouver(n,id);
    exiger(r.rang===p_rang_attendu && active(r) && (s!=='en_cours' || r.statut==='en_pause'),'40001');
    const enCours=lire('activites').find(v=>v.inscription_id===id && ouverte(v));
    if (enCours && arret) modifier('activites',enCours,{statut:'annule'});
    else if (enCours && d.assigne_email) modifier('activites',enCours,{assigne_email:d.assigne_email});
    if (a!=null) {
      exiger(!enCours && (r.statut!=='en_pause' || s==='en_cours'),'40001');
      creerActivite(ecrire,date,a,{compte_id:r.compte_id,inscription_id:id,origine:'plan',
        objet:(a.canal??a.type)==='email' ? a.objet??null : null,rang_plan:convertir('rang_plan',a.rang_plan)});
    }
    return [modifier(n,r,{...champs(d,'sortie motif_sortie'),assigne_email:d.assigne_email||r.assigne_email,
      rang:convertir('rang',d.rang??a?.rang_plan??r.rang),
      statut:s??(a && r.statut==='en_attente'?'en_cours':r.statut),resultat:{...r.resultat,...d.resultat}})];
  },
  figer_audience({trouver,lire,retirer,ecrire,modifier,date},{p_promotion:promotion_id,p_version,p_cibles}) {
    tableau(p_cibles,'compte_id rang',true);
    const r=trouver('promotions',promotion_id);
    exiger(r.version===p_version && !['terminee','archivee'].includes(r.statut) &&
      !lire('messages').some(m=>m.promotion_id===promotion_id && ['valide','programme','en_cours','envoye'].includes(m.statut) &&
        ['email','whatsapp','push','telephone'].includes(m.canal)),'40001');
    retirer('promotion_cibles',a=>a.promotion_id===promotion_id);
    for (const a of p_cibles) ecrire('promotion_cibles',{promotion_id,...champs(a,'compte_id score rang temoin statut exclusion')});
    return [modifier('promotions',r,{audience_figee_le:date})];
  },
  mesurer_promotion({lire,ecrire,trouver,date},{p_promotion:promotion_id,p_cibles,p_mesure:mesure,p_etat:etat}) {
    exiger(['en_cours','provisoire','definitive'].includes(etat) && objet(mesure));
    tableau(p_cibles,'compte_id');
    trouver('promotions',promotion_id);
    const avant=lire('promotion_mesures').find(a=>a.promotion_id===promotion_id);
    exiger(avant?.etat!=='definitive','40001');
    ecrire('promotion_mesures',{promotion_id,mesure,etat,calcule_le:date},avant);
    const mesures=new Map();
    for (const d of p_cibles) {
      const id=uuid(d.compte_id);
      const valeurs=champs(d,'ca_avant ca_pendant ca_apres acheteuse');
      if (!mesures.has(id)) mesures.set(id,valeurs);
    }
    let cibles=0;
    for (const r of lire('promotion_cibles')) {
      const d=mesures.get(r.compte_id);
      if (r.promotion_id!==promotion_id || !d) continue;
      ecrire('promotion_cibles',{ca_avant:d.ca_avant??null,ca_pendant:d.ca_pendant??null,
        ca_apres:etat==='definitive'?d.ca_apres??null:null,acheteuse:d.acheteuse??null},r);
      cibles++;
    }
    return [{cibles}];
  },
  ouvrir_envois:(tx,p) => ouvrir(tx,p,false),
  ouvrir_activites:(tx,p) => ouvrir(tx,p,true),
  enregistrer_opposition({lire,ecrire,trouver},{p_compte,p_canal,p_empreinte,p_source,p_motif,p_auteur}) {
    const r={compte_id:p_compte??null,canal:p_canal,empreinte:p_empreinte??null,source:p_source,motif:p_motif,auteur_email:p_auteur};
    exiger(['manuel','lien'].includes(p_source) && ['tous','email','whatsapp','telephone','push','visite'].includes(p_canal));
    exiger((p_compte!=null || p_empreinte!=null) && (p_canal!=='tous' || p_empreinte==null));
    if (p_compte!=null) trouver('comptes',p_compte);
    exiger(p_empreinte==null || /^[a-f0-9]{64}$/.test(p_empreinte));
    const creee=!lire('oppositions').some(a=>memeOpposition(a,r));
    if (creee) ecrire('oppositions',r);
    return [{creee}];
  },
  proposer_objectifs({lire,ecrire,modifier},{p_lignes,p_remplacer}) {
    let ecrits=0;
    tableau(p_lignes,cleObjectif);
    if (p_remplacer) sansDoublon(p_lignes.map(d=>JSON.stringify([d.periode,d.indicateur,d.perimetre])));
    for (const d of p_lignes) {
      exiger(d.detail==null || objet(d.detail));
      const r=lire('objectifs').find(a=>meme(a,d,cleObjectif));
      const valeurs={proposition:convertir('proposition',d.proposition),detail:d.detail??{}};
      if (!r) ecrire('objectifs',{...champs(d,cleObjectif+' libelle unite'),...valeurs});
      else if (p_remplacer) modifier('objectifs',r,valeurs);
      else continue;
      ecrits++;
    }
    return [{ecrits}];
  },
  publier_realises({lire,ecrire,date},{p_lignes}) {
    let ecrits=0;
    sansDoublon(tableau(p_lignes).map(d=>uuid(d.objectif_id)).filter(id=>id!=null));
    for (const d of p_lignes) {
      const {objectif_id,realise=null,attendu=null,projection=null,points,detail}=champs(d,'objectif_id realise attendu projection points detail');
      if (!lire('objectifs').some(a=>a.id===objectif_id)) continue;
      const r=lire('objectifs_realises').find(a=>a.objectif_id===objectif_id);
      ecrire('objectifs_realises',{objectif_id,realise,attendu,projection,points:points??[],detail:detail??{},calcule_le:date},r);
      ecrits++;
    }
    return [{ecrits}];
  },
  purger_promotions({lire,retirer,date},{p_envois_avant,p_cibles_avant}) {
    const limite=new Date(Date.parse(date)-90*86400000).toISOString().slice(0,10);
    exiger(p_envois_avant && p_cibles_avant && p_envois_avant<=limite && p_cibles_avant<=limite);
    const ids=new Set(lire('promotions').filter(r=>r.fin<p_cibles_avant).map(r=>r.id));
    return [{envois:retirer('message_envois',r=>Date.parse(r.created_at)<Date.parse(p_envois_avant)),
      cibles:retirer('promotion_cibles',r=>ids.has(r.promotion_id))}];
  },
  effacer_communications({trouver,retirer},{p_compte}) {
    trouver('comptes',p_compte);
    const concerne=r=>r.compte_id===p_compte;
    return [{envois:retirer('message_envois',concerne),cibles:retirer('promotion_cibles',concerne),scores:retirer('scores',concerne)}];
  },
};

function ouvrir({lire,trouver,ecrire,modifier,date},p,activites) {
  const lignes=activites ? tableau(p.p_activites,'compte_id type titre auteur_email') : tableau(p.p_lignes,'compte_id');
  const m=trouver('messages',p.p_message);
  exiger(m.version===p.p_version && ['valide','programme'].includes(m.statut),'40001');
  if (activites) exiger(['telephone','visite'].includes(m.canal));
  const comptes=lignes.map(d=>trouver('comptes',d.compte_id));
  for (const [i,d] of lignes.entries()) {
    const c=comptes[i], compte_id=c.id;
    if (c.archive || c.statut==='hors_cible' || lire('scores').some(r=>r.compte_id===compte_id && r.exclusion!=null)) continue;
    if (m.audience==='cibles' && !lire('promotion_cibles').some(r=>r.promotion_id===m.promotion_id &&
      r.compte_id===compte_id && r.statut==='ciblee' && !r.temoin)) continue;
    const oppose=lire('oppositions').some(r=>r.leve_le==null && (r.empreinte==null
      ? r.compte_id===compte_id && [m.canal,'tous'].includes(r.canal)
      : !activites && d.empreinte && r.canal===m.canal && r.empreinte===d.empreinte));
    const cible={message_id:m.id,compte_id};
    if (activites) {
      if (oppose) continue;
      creerActivite(ecrire,date,d,{...cible,origine:'promotion'});
    } else {
      const envoi={...cible,empreinte:d.empreinte??''};
      ecrire('message_envois',{...envoi,statut:oppose?'oppose':'a_faire'},null,cleEnvoi);
    }
  }
  return [modifier('messages',m,{statut:'en_cours',pris_le:date})];
}

export function ecriture({tables,ressource,corps,entetes,date,cibles,schemaLot}) {
  const tx=transaction(tables,entetes,date);
  let resultat;
  if (ressource.startsWith('rpc/crm_')) {
    const nom=ressource.slice(8);
    if (!Object.hasOwn(fonctions,nom)) throw new Error('Fonction non simulée');
    exiger(schemaLot,'PGRST202');
    resultat=fonctions[nom](tx,parametres(nom,corps));
  } else {
    resultat=cibles.map(avant=>tx.ecrire(ressource.slice(4),corps,avant));
  }
  tx.valider();
  return resultat;
}
