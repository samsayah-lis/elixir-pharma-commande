import { useEffect, useMemo, useState } from 'react';
import { creerClient, jourMois, lireSession, peutAfficher, prechargerEcran } from './client';
import Comptes from './Comptes';
import FicheCompte from './FicheCompte';
import { Champ, Ephemere, NomsEquipe, useLecture } from './ui';
import { useEcriture } from './donnees';
import { libelle } from './lexique';
import Plans from './Plans';
import Communication from './Communication';
import { Accueil, Contacts, Activites } from './Quotidien';
import { Opportunites, TableauBord } from './Pilotage';
import { Equipe, Reglages } from './Administration';
import './crm.css';
const ADRESSES = { Accueil:'', "Plans d'action":'plans', Communication:'communication', Comptes:'comptes', Contacts:'contacts', Opportunités:'opportunites', Activités:'activites', 'Tableau de bord':'tableau', Équipe:'equipe', Réglages:'reglages' };
const GROUPES = {
  "Aujourd'hui": ['Accueil'],
  Agir: ["Plans d'action", 'Communication', 'Activités'],
  Piloter: ['Tableau de bord'],
  Portefeuille: ['Comptes', 'Contacts', 'Opportunités'],
  Administration: ['Équipe', 'Réglages'],
};
const SOUS_VUES = { Communication:['planning','promotions','refus'], 'Tableau de bord':['objectifs'], Réglages:['repartition','canaux','calcul'] };

export function destinationCrm(rubrique, compte = null, sousVue = null, precedent = {}) {
  const hash = compte ? `#crm/compte/${compte}` : '#crm' + (ADRESSES[rubrique] ? '/' + ADRESSES[rubrique] : '') + (sousVue ? '/' + sousVue : '');
  return { hash, state:{ ...precedent, crmCompte:compte, crmRubrique:rubrique, crmSousVue:sousVue } };
}

export function lireNavigation(integre, { history, location }) {
  const etat = history.state || {};
  const [,adresse,detail] = location.hash.split('/');
  const id = integre ? etat.crmCompte : /^#crm\/compte\/([\w-]+)$/.exec(location.hash)?.[1];
  const nom = integre ? etat.crmRubrique : Object.keys(ADRESSES).find(k => ADRESSES[k] === adresse);
  const rubrique = id ? 'Comptes' : Object.hasOwn(ADRESSES, nom) ? nom : 'Accueil';
  const vue = integre ? etat.crmSousVue : detail;
  const sousVue = SOUS_VUES[rubrique]?.includes(vue) ? vue : rubrique === 'Communication' ? 'planning' : null;
  return { rubrique, id:id || null, sousVue };
}

export function Navigation({ integre, rubrique, utilisateur, peut, appel, naviguer, deconnexion }) {
  return <aside className={integre ? 'crm-sidebar crm-barre' : 'crm-sidebar'}>
    <strong>📇 CRM</strong><small>{({ admin:'Administration',commercial:'Commercial',service_client:'Service client',lecture:'Lecture seule' })[utilisateur.role]}</small>
    <nav aria-label="Navigation CRM">{Object.entries(GROUPES).map(([titre, rubriques]) =>
      titre === 'Administration' && !peut('equipe','lister') ? null :
      <div key={titre} className="crm-navigation-groupe"><strong>{titre}</strong><div>{rubriques.map(r =>
        <button key={r} aria-current={rubrique === r ? 'page' : undefined} onMouseEnter={() => prechargerEcran(appel,r)}
          onFocus={() => prechargerEcran(appel,r)} onClick={() => naviguer(r)}>{r}</button>)}</div></div>)}</nav>
    {!integre && <button onClick={deconnexion}>Déconnexion</button>}
  </aside>;
}

export function Bandeau({ etat, admin, naviguer, relancer, busy }) {
  if (!etat) return null;
  const { alerte, reprise, comptes_crees } = etat;
  let texte, bouton, ton = 'neutre';
  if (alerte?.niveau === 'rouge') {
    ton = 'danger';
    const date = etat.donnees_du && jourMois(etat.donnees_du);
    texte = "Le calcul de la nuit n'a pas abouti" + (date ? " : les listes datent du " + date : '') + '.';
    if (admin) bouton = <button onClick={() => naviguer('Réglages',null,'calcul')}>État du calcul</button>;
  } else if (alerte?.niveau === 'orange') {
    ton = 'attention';
    texte = libelle('signalement',alerte.code);
    if (alerte.code === 'reprise_interrompue') {
      if (reprise?.derniere_avancee) texte += ' depuis ' + new Date(reprise.derniere_avancee).toLocaleTimeString('fr-FR',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit'});
      if (admin) bouton = <button disabled={busy} onClick={() => relancer('intelligence.reprise')}>Relancer</button>;
    }
  } else if (etat.schema === false) texte = 'Script SQL non joué : le CRM fonctionne comme avant.';
  else if (etat.suspendu) texte = 'Tout est suspendu.';
  else if (reprise?.terminee === false) {
    const faites = reprise.fenetres_faites;
    texte = "Historique en cours de chargement : " + (Array.isArray(faites) ? faites.length : faites) + " fenêtres sur 13.";
  } else if (admin && comptes_crees > 0) {
    texte = comptes_crees + " comptes créés pour le Lancement : relancez le rapprochement de l'annuaire.";
    bouton = <button disabled={busy} onClick={() => relancer('annuaire.relancer')}>Relancer l'annuaire</button>;
  } else return null;
  return <div role={ton === 'danger' ? 'alert' : 'status'} className={'crm-bandeau crm-ton-' + ton}><span>{texte}</span>{bouton}</div>;
}

const ECRANS = { Accueil, Comptes, Contacts, Activités:Activites, Opportunités:Opportunites, 'Tableau de bord':TableauBord,
  Équipe:Equipe, Réglages:Reglages, "Plans d'action":Plans, Communication };

function Espace({ moi, rubrique, id, integre, appel, naviguer, sousVue, actualiserIdentite, deconnexion, visites }) {
  const utilisateur = moi.utilisateur;
  const peut = (ressource, action, ligne) => peutAfficher(moi.droits,utilisateur,ressource,action,ligne);
  const e = useEcriture(appel);
  const calcul = useLecture(appel,'intelligence.etat',{},visites + e.revision);
  const ouvrir = compte => naviguer('Comptes',compte);
  const props = { appel, peut, ouvrir, naviguer, utilisateur, sousVue };
  const interdit = rubrique === 'Équipe' && !peut('equipe','lister') || rubrique === 'Réglages' && !peut('reglages','lire');
  const Ecran = interdit ? Accueil : ECRANS[rubrique];
  const contenu = id ? <FicheCompte key={id} {...props} id={id} retour={() => ouvrir(null)} entrepotUrl={moi.entrepot_url} /> :
    <Ecran {...props} actualiserIdentite={actualiserIdentite} calcul={calcul.donnees} />;
  const noms = peut('equipe','noms');
  const [issue, setIssue] = useState(null);
  const [attenteAnnuaire, setAttenteAnnuaire] = useState(0);
  useEffect(() => {
    if (!attenteAnnuaire) return;
    const minuterie = setTimeout(() => setAttenteAnnuaire(0), attenteAnnuaire - Date.now());
    return () => clearTimeout(minuterie);
  }, [attenteAnnuaire]);
  async function relancer(action) {
    const annuaire = action === 'annuaire.relancer', delai = 20 * 60 * 1000;
    setIssue(null);
    if (annuaire) {
      setIssue({verification:true});
      try {
        const { donnees } = await appel('annuaire.etat');
        const fin = Date.parse(donnees?.debut) + delai;
        if (donnees?.statut === 'en_cours' && fin > Date.now()) {
          setAttenteAnnuaire(fin);
          setIssue({message:"Le rapprochement de l'annuaire est déjà en cours."});
          return;
        }
      } catch (erreur) {
        setIssue({message:erreur.message, ton:'danger'});
        return;
      }
    }
    const resultat = await e.enregistrer(action, annuaire ? undefined : {});
    if (annuaire && resultat) setAttenteAnnuaire(Date.now() + delai);
    setIssue(resultat ? {message:'Relance demandée.'} : {ton:'danger'});
  }
  return <div className={integre ? 'crm crm-integre' : 'crm'}><div className="crm-coquille">
    <Navigation {...{ integre, rubrique, utilisateur, peut, appel, naviguer, deconnexion }} />
    <main className="crm-main">
      <Bandeau etat={calcul.donnees} admin={utilisateur.role === 'admin'} naviguer={naviguer} relancer={relancer}
        busy={e.busy || issue?.verification || (!!attenteAnnuaire && !calcul.donnees?.alerte)} />
      {issue && !issue.verification && <Ephemere message={issue.message || e.message} ton={issue.ton} />}
      {calcul.erreur && <p role="alert">État du calcul indisponible. <button onClick={e.recharger}>Réessayer</button></p>}
      {noms ? <NomsEquipe appel={appel}>{contenu}</NomsEquipe> : contenu}
    </main>
  </div></div>;
}
export default function CrmApp({ adminFetch }) {
  const integre = !!adminFetch;
  const [session, setSession] = useState(lireSession), [moi, setMoi] = useState(null), [erreur, setErreur] = useState(''), [essai, setEssai] = useState(0);
  const [navigation, setNavigation] = useState(() => ({...lireNavigation(integre,window), visites:0}));
  const client = useMemo(() => creerClient({ adminFetch, onSession:s => { setSession(s); setMoi(null); } }), [adminFetch]);
  const appel = useMemo(() => Object.assign((action, params) => client.appel(action, params), {memoire:client.memoire}), [client]);
  useEffect(() => {
    const lire = () => actualiserNavigation(lireNavigation(integre,window));
    window.addEventListener('hashchange', lire); window.addEventListener('popstate', lire);
    return () => { window.removeEventListener('hashchange',lire); window.removeEventListener('popstate',lire); };
  }, [integre]);
  useEffect(() => {
    if (!integre && !session) return;
    let actif = true;
    appel('moi').then(d => { if (actif) { setMoi(d); setErreur(''); prechargerEcran(appel,'Accueil'); prechargerEcran(appel,'Tableau de bord'); } }, e => { if (actif) setErreur(e.message); });
    return () => { actif = false; };
  }, [appel, integre, session, essai]);
  function actualiserNavigation(destination) {
    setNavigation(avant => ({...destination, visites:avant.visites + Number(destination.rubrique === 'Accueil' && avant.rubrique !== 'Accueil')}));
  }
  function naviguer(rubrique, compte = null, sousVue = null) {
    const { hash, state } = destinationCrm(rubrique, compte, sousVue, window.history.state);
    if (integre) window.history.pushState(state, '', window.location.href);
    else window.location.hash = hash;
    actualiserNavigation(lireNavigation(integre,window));
  }
  async function actualiserIdentite() { try { setMoi(await appel('moi')); } catch(e) { setMoi(null);setErreur(e.message); } }
  if (!integre && !session) return <div className="crm"><Connexion client={client} /></div>;
  if (!moi) return <div className="crm"><p role={erreur ? 'alert' : 'status'}>{erreur || 'Ouverture du CRM…'}</p>{erreur && <button onClick={() => setEssai(v => v + 1)}>Réessayer</button>}{!integre && <button onClick={() => { setMoi(null); client.deconnexion(); }}>Déconnexion</button>}</div>;
  return <Espace {...navigation} {...{ moi, integre, appel, naviguer, actualiserIdentite }} deconnexion={() => client.deconnexion()} />;
}
function Connexion({ client }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [busy,setBusy] = useState(false), [erreur,setErreur] = useState('');
  async function connecter(e) { e.preventDefault(); setBusy(true); setErreur(''); try { await client.connexion(email,password); } catch (e) { setErreur(e.message); } finally { setBusy(false); } }
  return <div className="crm-connexion"><form onSubmit={connecter}><small>ESPACE ÉQUIPE</small><h1>📇 CRM</h1><p>Connectez-vous avec votre compte CRM.</p><Champ label="Adresse e-mail" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /><Champ label="Mot de passe" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /><p role="alert">{erreur}</p><button disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button></form></div>;
}
