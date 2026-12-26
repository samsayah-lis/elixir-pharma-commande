import { useCallback, useState } from 'react';
import { Aide, Champ, Confirmation, Ephemere, NomsEquipe, Onglets, Pagination, Pastille, Squelette, Tiroir, Vide, useLecture } from './ui';
import { useDonnees, useEcriture } from './donnees';
import { jourParis } from './logique';
import { libelle } from './lexique';
import Planning, { Vue as VuePlanning, celluleCsv, fichierCsv, periode } from './Planning';
import Promotions, { Vue as VuePromotions, FichePromotion, VueFiche, planningSauve } from './Promotions';
import { RefusEnCours } from './ReglagesCommunication';
import './communication.css';

export { VuePlanning, VuePromotions, VueFiche, celluleCsv, fichierCsv, periode, planningSauve };

const onglets = { planning:'Planning', promotions:'Promotions' };
const audienceParDefaut = canal => canal === 'whatsapp_groupe' ? 'groupe' :
  ['push','whatsapp','telephone','visite'].includes(canal) ? 'cibles' : 'toutes';
const limite = (texte, max) => Array.from(texte || '').length + (max ? ' / '+max : '') + ' caractères';
const doublon = "Cette notification existe déjà avec un autre contenu : dupliquez le message.";
const contenu = 'Le contenu du message est à revoir.';
const refus = {
  hors_fenetre:"Hors des heures d'envoi : de 8 h à 20 h, ni dimanche ni jour férié.",
  en_cours:"Une autre notification est en cours d'envoi : réessayez dans quelques minutes.",
  fermee:"Les notifications sont fermées dans l'admin du site.",
  configuration:'Les notifications ne sont pas configurées.',
  programmation:'Cette date ou cette heure ne peut pas être programmée.',
  trop_de_programmes:'Trop de notifications sont déjà programmées.',
  lancement:"L'envoi n'a pas pu démarrer : réessayez.",
  inactif:'Le canal est désactivé.', trop_de_cips:'500 pharmacies au plus par notification.',
  message:contenu, contenu, idem:doublon, idem_reutilise:doublon,
  apercu:"Indisponible sur un aperçu : rien n'est envoyé ni calculé ici.",
  arrete:'Envoi arrêté.', sans_capacite:"Aucune activité créée : aucune capacité disponible pour ces pharmacies.",
};
const compteurs = {
  nb_visees:'Pharmacies visées', nb_plafonnees:'Déjà trop sollicitées', nb_pharmacies:'Pharmacies atteintes',
  nb_appareils:'Appareils', nb_reussis:'Envois réussis', nb_echecs:'Échecs', nb_retires:'Appareils retirés',
  sans_capacite:'Pharmacies sans personne disponible : vérifiez le responsable et la répartition',
  envoyes:'Envoyés', echecs:'Échecs', opposes:'Oppositions', bloques:'Bloqués', a_verifier:'À vérifier',
  pression:'Déjà sollicitées', sans_coordonnee:'Sans coordonnée', faites:'Activités faites', annulees:'Activités annulées',
};

function Envoi({ ligne, message, peut, demander, busy }) {
  const [avis, informer] = useState('');
  const statut = ligne.statut_effectif;
  const disponible = ligne.mobile && ligne.texte && ligne.lien_whatsapp && message.canal === 'whatsapp' && message.statut === 'en_cours' && statut === 'a_faire' && peut('messages','marquer',message);
  function marquer(statut) {
    const envoye = statut === 'envoye';
    demander(envoye ? "Confirmer que vous l'avez envoyé" : 'Signaler un échec',
      envoye ? ligne.compte_nom+" · Le CRM n'envoie rien : confirmez seulement après avoir envoyé ce message depuis WhatsApp."
        : "Le message n'a pas pu être envoyé à "+ligne.compte_nom+" ?", 'messages.marquer',
      { envoi_id:ligne.id, version_envoi:ligne.version, statut },message,envoye ? "Je l'ai envoyé" : undefined);
  }
  async function copier() {
    try { await navigator.clipboard.writeText(ligne.texte); informer('Texte copié.'); }
    catch { informer('Copie impossible. Sélectionnez le texte.'); }
  }
  return <li><div>
    <strong>{ligne.compte_nom}</strong> <Pastille>{libelle('statut_envoi',statut)}</Pastille>
    {statut === 'echec' && ligne.detail && <p>{refus[ligne.detail] || libelle('detail_envoi',ligne.detail)}</p>}
    {disponible && !busy && <>
      <p>{ligne.mobile}</p><p className="crm-notes">{ligne.texte}</p>
      <div className="crm-actions">
        {/^https:\/\/wa\.me\//.test(ligne.lien_whatsapp) && <a href={ligne.lien_whatsapp} target="_blank" rel="noreferrer">Ouvrir WhatsApp</a>}
        <button onClick={copier}>Copier</button>
        <button onClick={() => marquer('envoye')}>Marquer comme envoyé</button><button onClick={() => marquer('echec')}>Échec</button>
      </div><span role="status">{avis}</span>
    </>}
    {message.canal === 'whatsapp' && statut !== 'oppose' && !ligne.oppose && peut('oppositions','creer') && <button disabled={busy} onClick={() => demander('Ne plus contacter','Ne plus contacter '+ligne.compte_nom+' par WhatsApp ?',
          'oppositions.creer',{compte_id:ligne.compte_id,canal:'whatsapp'})}>Ne plus contacter</button>}
  </div></li>;
}

export function VueMessage({ etat, etatCanaux, peut, apercu, envois, page=1, paginer, ecrire, demander, retour, busy, recharger }) {
  const { message:m, promotion, portee, controles=[] } = etat;
  const nouveau = !m.id;
  const canaux = etatCanaux.canaux.filter(x => x.code === m.canal || (x.actif && (promotion ?
    promotion.canaux.includes(x.code) : audienceParDefaut(x.code) !== 'cibles' && x.code !== 'site')));
  const [canal, choisir] = useState(m.canal || canaux[0]?.code || '');
  const [titre, titrer] = useState(m.titre || '');
  const [corps, rediger] = useState(m.corps || '');
  const [attestation, attester] = useState('');
  const [modifie, modifier] = useState(false);
  const c = etatCanaux.canaux.find(x => x.code === canal);
  const medicament = promotion?.classe_contenu === 'medicament';
  const email = canal === 'email', ferme = email && !etatCanaux.email.ouvert;
  const manuel = c?.mode === 'manuel';
  const modifiable = (nouveau || ['brouillon','valide'].includes(m.statut)) && peut('messages',nouveau ? 'creer':'modifier',m);
  const possible = !busy && !modifie && !!c;
  const max = canal === 'push' ? 160 : canal.startsWith('whatsapp') ? 700 : null;
  const atteint = m.date_prevue <= jourParis(new Date());
  const reprise = email && m.statut === 'en_cours' && Date.now()-Date.parse(m.pris_le) > 120000;
  const aVenir = ['brouillon','valide','programme'].includes(m.statut);
  const annonce = portee ? portee.joignables+(portee.joignables > 1 ? ' pharmacies' : ' pharmacie') : 'Portée indisponible pour le moment';
  function sauver(ev) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const donnees = { canal, date_prevue:f.get('date'), audience:f.get('audience'), notes:f.get('notes') };
    if (promotion) donnees.promotion_id = promotion.id;
    if (f.get('heure')) donnees.heure_prevue = f.get('heure');
    if (f.get('taille')) donnees.taille = Number(f.get('taille'));
    if (!medicament) {
      Object.assign(donnees,{titre,corps});
      if (f.get('lien')) donnees.lien = f.get('lien');
    }
    ecrire(nouveau ? 'messages.creer':'messages.modifier',donnees,nouveau ? undefined : m, retour);
  }
  const action = canal === 'whatsapp' ? 'Préparer les envois' : ['visite','telephone'].includes(canal) ? 'Créer les activités'
    : m.statut === 'en_cours' ? 'Reprendre l’envoi' : 'Envoyer';
  if (nouveau && !canaux.length) return <Vide>Aucun canal actif pour ce message. Vérifiez les canaux de la promotion ou les réglages.</Vide>;
  return <>
    {promotion && <h3>{promotion.nom}</h3>}
    {!nouveau && <Pastille>{libelle('statut_message',m.statut)}</Pastille>}
    {m.erreur_code && <p role="alert">{libelle('erreur_message',m.erreur_code)}</p>}
    {m.statut === 'valide' && m.bilan?.refus && <p role="alert">Cette notification n'est pas partie : {refus[m.bilan.refus] || 'motif à vérifier avec le développeur'}</p>}
    {m.bilan?.arret && <p>{libelle('arret_envoi',m.bilan.arret)}</p>}
    {medicament && <p>{libelle('classe_contenu','medicament')}</p>}
    <form className="crm-form" onSubmit={sauver} onChange={() => modifier(true)}>
      <fieldset disabled={!modifiable || busy}>
        <div className="crm-grille">
          <Champ label="Canal"><select value={canal} required onChange={e => choisir(e.target.value)}>
            {canaux.map(x => <option key={x.code} value={x.code}>{x.libelle}</option>)}
          </select></Champ>
          <Champ label="Destinataires"><select name="audience" key={canal} defaultValue={canal === m.canal ? m.audience : audienceParDefaut(canal)}>
            {(email && promotion ? ['cibles','toutes'] : [audienceParDefaut(canal)]).map(a => <option key={a} value={a}>{libelle('audience',a)}</option>)}
          </select></Champ>
          <Champ label="Date" type="date" name="date" defaultValue={m.date_prevue} required/>
          <Champ label="Heure" type="time" name="heure" defaultValue={m.heure_prevue?.slice(0,5)} required={canal === 'push'}/>
          {['telephone','visite'].includes(canal) && <Champ label="Nombre de pharmacies" name="taille" type="number" min="1" defaultValue={m.taille ?? 15}/>}
        </div>
        <Champ label={(email ? 'Objet sur une ligne' : 'Titre')+' · '+limite(titre,canal === 'push' && 60)}
          value={titre} readOnly={medicament} maxLength={canal === 'push' ? 60 : undefined} onChange={e => titrer(e.target.value)}/>
        <Champ label={'Texte · '+limite(corps,max)}><textarea readOnly={medicament} value={corps} maxLength={max || undefined} onChange={e => rediger(e.target.value)}/></Champ>
        {canal === 'whatsapp' && <small>{'Gardez {expediteur} pour dire qui écrit.'}</small>}
        <Champ label="Lien sur le site" name="lien" readOnly={medicament} defaultValue={m.lien || ''}/>
        <Champ label="Notes internes" name="notes" defaultValue={m.notes || ''}/>
        {modifiable && <button className="crm-btn-principal">{nouveau ? 'Créer le brouillon' : 'Enregistrer le brouillon'}</button>}
      </fieldset>
    </form>
    {nouveau ? <p>Enregistrez le brouillon pour voir l’aperçu et les contrôles.</p> : <>
      {modifie && <p>Enregistrez vos changements pour actualiser les contrôles et l’aperçu. Le message repassera en brouillon.</p>}
      {aVenir && (portee ? <p>Ce message atteindra {portee.joignables} {portee.joignables > 1 ? 'pharmacies' : 'pharmacie'} sur {portee.visees} {portee.visees > 1 ? 'ciblées' : 'ciblée'}.</p> : <p>Portée indisponible pour le moment.</p>)}
      {['brouillon','valide'].includes(m.statut) && controles.map(x => <p key={x.code}><Pastille ton={x.ok ? 'ok':'attention'}>{x.ok ? 'Vérifié':'À revoir'}</Pastille> {x.texte}</p>)}
      {apercu?.chargement ? <Squelette/> : apercu?.erreur ? <p role="alert">{apercu.erreur}</p> :
        apercu?.document && <iframe title="Aperçu du message enregistré" sandbox="" srcDoc={apercu.document}/>}
      {ferme && ['brouillon','valide'].includes(m.statut) && <p>Prêt, en attente de l'ouverture du canal.</p>}
      {canal === 'site' && <p>Le CRM vérifie la mise en ligne du menu du site.</p>}
      {m.statut === 'brouillon' && canal !== 'site' && peut('messages','valider',m) && <>
        {medicament && <Champ label="Attestation du pharmacien responsable · nom" value={attestation} onChange={e => attester(e.target.value)}/>}
        <button className="crm-btn-principal" disabled={!possible || ferme || (medicament && !attestation.trim()) || controles.some(x => !x.ok)}
          onClick={() => demander('Valider',medicament ? 'Je confirme l’attestation de '+attestation.trim()+' pour le tarif et la disponibilité.' :
            canal === 'push' ? 'La validation autorise la programmation de la notification pour le jour prévu. Confirmez-vous ?' :
            promotion ? 'Confirmez-vous le contenu et les destinataires ?' :
            'Ce texte ne doit promouvoir aucun médicament : pour un médicament, créez une promotion.',
          'messages.valider',medicament ? {attestation_nom:attestation.trim()} : {},m)}>Valider</button>
      </>}
      <div className="crm-actions">
        {manuel && m.statut === 'valide' && peut('messages','marquer',m) &&
          <button disabled={!possible || !atteint} onClick={() => demander('Marquer comme fait','Confirmez-vous avoir diffusé ce message ?','messages.marquer',{fait:true},m)}>Marquer comme fait</button>}
        {!manuel && canal !== 'site' && (m.statut === 'valide' || reprise) && peut('messages','envoyer',m) &&
          <button className="crm-btn-principal" disabled={!possible || ferme || !atteint}
            onClick={() => demander(action,(c?.libelle || libelle('canal',canal))+' · '+(m.titre || promotion?.nom || 'Message')+' · '+annonce+'. Confirmez-vous ?','messages.envoyer',undefined,m)}>{action}</button>}
        {m.statut === 'en_cours' && ['email','whatsapp','push','telephone'].includes(m.canal) && peut('messages','annuler',m) &&
          <button disabled={busy} onClick={() => demander("Arrêter l'envoi","Ce qui est déjà parti le restera. Arrêter la suite de l'envoi ?",'messages.annuler',undefined,m)}>Arrêter l'envoi</button>}
        {aVenir && peut('messages','annuler',m) &&
          <button disabled={!possible} onClick={() => demander('Annuler le message','Confirmez-vous cette annulation ?','messages.annuler',undefined,m)}>Annuler le message</button>}
      </div>
      {modifiable && <form className="crm-actions" onSubmit={e => {e.preventDefault(); ecrire('messages.decaler',{jours:+e.currentTarget.jours.value},m);}}>
        <Champ label="Décalage en jours" name="jours" type="number" defaultValue="1" required/><button disabled={!possible}>Décaler</button>
      </form>}
      {peut('messages','dupliquer',m) && <form className="crm-actions" onSubmit={e => {e.preventDefault(); ecrire('messages.dupliquer',{date_prevue:e.currentTarget.date.value},{id:m.id},retour);}}>
        <Champ label="Date de la copie" name="date" type="date" defaultValue={m.date_prevue} required/><button disabled={!possible}>Dupliquer</button>
        <button type="button" disabled={!possible} onClick={() => ecrire('messages.dupliquer',{mois_suivant:true},{id:m.id},retour)}>Dupliquer au mois suivant</button>
      </form>}
      {m.bilan && <dl>{Object.entries(m.bilan).filter(([k,n]) => Object.hasOwn(compteurs,k) && Number.isFinite(n)).map(([k,n]) =>
        <div key={k}><dt>{compteurs[k]}</dt><dd>{n}</dd></div>)}</dl>}
      {envois && <section><h3>Suivi des envois</h3>
        <button onClick={recharger}>Actualiser</button>
        {envois.chargement ? <Squelette/> : envois.erreur ? <p role="alert">{envois.erreur}</p> : <>
          {envois.avis && <p role="alert">{envois.avis}</p>}
          <ul className="crm-liste">{envois.lignes.map(ligne => <Envoi key={ligne.id} {...{ligne,message:m,peut,demander,busy}}/>)}</ul>
          {envois.total > 100 && <Pagination total={envois.total} page={page} limite={100} changer={paginer}/>}
        </>}
      </section>}
    </>}
  </>;
}

function Suivi({ appel, etat, page, paginer, ...props }) {
  const { id } = etat.message;
  // Ne jamais réafficher un lien WhatsApp mémorisé avant la relecture des oppositions.
  const relire = useCallback((action,params) => appel(action,params),[appel]);
  const lecture = useLecture(relire,'messages.envois',{id,filtres:{page,limite:100}});
  return <VueMessage {...props} etat={etat} page={page} paginer={paginer}
    envois={lecture.rafraichissement ? {chargement:true} : lecture.erreur ? lecture : lecture.donnees || lecture}/>;
}

function Message({ selection, appel, ...props }) {
  const { id } = selection;
  const lecture = useLecture(appel,'messages.lire',{id});
  const apercu = useLecture(appel,'messages.apercu',{id});
  if (lecture.erreur) return <Vide action={props.recharger} libelle="Réessayer">{lecture.erreur}</Vide>;
  if (!lecture.donnees) return <Squelette/>;
  const { message } = lecture.donnees;
  const suivi = ['email','whatsapp'].includes(message.canal) && ['en_cours','envoye','echec'].includes(message.statut);
  const Contenu = suivi ? Suivi : VueMessage;
  return <Contenu {...props} key={message.version+':'+props.page} appel={appel} etat={lecture.donnees} apercu={apercu.donnees || apercu}/>;
}

export function Retour({ message }) {
  return message === 'Enregistré.' ? <Ephemere message={message} ton="ok"/> :
    message === 'Envoi demandé.' ? <Ephemere message={message}/> :
    message ? <p role="alert" className="crm-erreur">{refus[message] || message}</p> : null;
}

export function Vue({ etat, sousVue='planning', naviguer, recharger, children, ...props }) {
  // L'onglet des refus suit le droit de les lire : la lecture seule ne le voit pas.
  const rubriques = props.peut?.('oppositions','lister') ? {...onglets,refus:'Refus en cours'} : onglets;
  if (etat.chargement) return <Squelette/>;
  if (etat.erreur) return <Vide action={recharger} libelle="Réessayer">{etat.erreur}</Vide>;
  if (etat.schema === false) return <Vide>Script SQL non joué : le CRM fonctionne comme avant.</Vide>;
  return <div className="crm-communication">
    <div className="crm-actions"><h1>Communication</h1><Aide ecran="communication"/></div>
    <Onglets onglets={rubriques} actif={Object.hasOwn(rubriques, sousVue) ? sousVue : 'planning'} changer={v => naviguer('Communication',null,v)}/>
    {children || (sousVue === 'promotions' ? <VuePromotions {...props} etat={etat} recharger={recharger}/> :
      <VuePlanning {...props} jour={props.jour || jourParis(new Date())} etat={etat} recharger={recharger}/>)}
  </div>;
}

export default function Communication({ appel, peut, naviguer, sousVue, calcul:etatCalcul }) {
  const { revision, message, busy, enregistrer, recharger } = useEcriture(appel);
  const [confirmation, confirmer] = useState(null);
  const [promotion, fiche] = useState(null);
  const [selection, choisir] = useState(null);
  const [afficher, signaler] = useState(false);
  const [demande, noterDemande] = useState(false);
  const [page,paginer] = useState(1);
  const lecture = useDonnees(appel,[],revision,['canaux.etat']);
  const etatCanaux = lecture.donnees?.['canaux.etat'];
  const calcul = etatCalcul;
  function ouvrir(m) { choisir(m); signaler(false); paginer(1); }
  function montrer(p) { fiche(p); signaler(false); }
  async function ecrire(action, donnees, ligne, suite) {
    if (busy) return;
    noterDemande(false);
    const resultat = await enregistrer(action,donnees,ligne);
    if (resultat?.demande) noterDemande(true);
    if (resultat && suite) suite(resultat);
    signaler(true);
  }
  function demander(titre,texte,operation,donnees,ligne,action=titre) {
    confirmer({titre,action,texte,confirmer:() => { confirmer(null); ecrire(operation,donnees,ligne); },annuler:() => confirmer(null)});
  }
  const retour = m => choisir(m.id ? m : null);
  const commun = { appel, peut, etatCanaux, calcul, canaux:etatCanaux?.canaux, ouvrir, montrer, retour,
    revision, busy, ecrire, demander, recharger };
  const avis = afficher && <Retour message={demande ? 'Envoi demandé.' : message}/>;
  if (sousVue === 'refus' && peut('oppositions','lister'))
    return <Vue {...{sousVue,naviguer,recharger,peut}} etat={calcul?.schema === false ? calcul : {}}><RefusEnCours appel={appel}/></Vue>;
  return <Vue {...{sousVue,naviguer,recharger,peut}} etat={calcul?.schema === false ? calcul : lecture.erreur ? lecture : etatCanaux || lecture}>
    {!selection && !promotion && avis}
    {sousVue === 'promotions' ? <Promotions {...commun}/> : <Planning {...commun}/>}
    <Tiroir titre={promotion?.id ? 'Promotion':'Nouvelle promotion'} ouvert={!!promotion} fermer={() => montrer(null)}>
      {!selection && avis}
      {promotion && <PromotionEquipe {...commun} key={(promotion.id || '')+':'+revision} selection={promotion}/>}
    </Tiroir>
    <Tiroir titre={selection?.id ? 'Message':'Nouveau message'} ouvert={!!selection} fermer={() => ouvrir(null)}>
      {avis}
      {selection && (selection.id ? <Message {...commun} page={page} paginer={paginer} key={selection.id+':'+revision} selection={selection}/> :
        <VueMessage {...commun} etat={{message:selection,promotion:selection.promotion}}/>)}
    </Tiroir>
    {confirmation && <Confirmation {...confirmation}/>}
  </Vue>;
}

export function PromotionEquipe(props) {
  return <NomsEquipe appel={props.appel}><FichePromotion {...props}/></NomsEquipe>;
}
