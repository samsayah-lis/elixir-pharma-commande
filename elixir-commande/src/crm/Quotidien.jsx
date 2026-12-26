import { useState } from 'react';
import { useEcran,useEcriture } from './donnees';
import { Champ,Etat,Vide,Pagination,Aide,Pastille,Personne,ChoixPersonne,Squelette,euros,useLecture } from './ui';
import { dateFr,jourMois } from './client';
import { semaine,agenda,TYPES,FONCTIONS } from './logique';
import { FormulaireObjet,LienCompte,ChoixCompte } from './Formulaires';
import PanneauAction from './PanneauAction';
import Demarrage from './Demarrage';
import { libelle } from './lexique';
import './accueil.css';

export function Cadre({ titre,etat,ecriture,children }) { return <section><header className="crm-titre"><h1>{titre}</h1><button disabled={etat.chargement || ecriture.busy} onClick={ecriture.recharger}>Actualiser</button></header><p role="status">{ecriture.message}</p><Etat etat={etat} />{etat.donnees && children}</section>; }
export function Contacts({ appel,utilisateur,peut,ouvrir }) {
  const e=useEcriture(appel),[f,setF]=useState({}),[page,setPage]=useState(1),[form,setForm]=useState(false),[choix,setChoix]=useState(false);
  const filtres={page,limite:25,tri:f.tri || 'nom',sens:f.sens || 'asc',...(f.recherche?.trim()?{recherche:f.recherche.trim()}:{}),...(f.compte?{compte_id:f.compte}:{}),...(f.fonction?{fonction:f.fonction}:{})};
  const etat=useEcran(appel,'contacts',e.revision,filtres);
  const d=etat.donnees,lignes=d?.contacts || [],changer=(k,v)=>{setF({...f,[k]:v});setPage(1);};
  return <Cadre titre={<>Contacts <Aide ecran="contacts" /></>} etat={etat} ecriture={e}>{d && <>{peut('contacts','creer') && <button onClick={()=>setForm(true)}>Ajouter un contact</button>}{form && <FormulaireObjet appel={appel} ressource="contacts" comptes={d.comptes} utilisateur={utilisateur} enregistrer={e.enregistrer} busy={e.busy} fermer={()=>setForm(false)} />}
    <div className="crm-filtres"><Champ label="Nom, compte ou fonction" type="search" value={f.recherche || ''} onChange={e=>changer('recherche',e.target.value)} /><details onToggle={ev=>setChoix(ev.currentTarget.open)}><summary>Filtrer par compte</summary>{choix && <ChoixCompte appel={appel} value={f.compte} onChange={v=>changer('compte',v)} />}<button onClick={()=>changer('compte','')}>Tous les comptes</button></details><Champ label="Fonction"><select value={f.fonction || ''} onChange={e=>changer('fonction',e.target.value)}><option value="">Toutes</option>{Object.entries(FONCTIONS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Champ></div>
    <div className="crm-table"><table><caption className="crm-sr">Contacts</caption><thead><tr>{[['nom','Nom'],['compte','Compte'],['fonction','Fonction'],['email','E-mail']].map(([k,v])=><th key={k} aria-sort={f.tri===k ? f.sens==='desc'?'descending':'ascending' : undefined}><button onClick={()=>{setF({...f,tri:k,sens:f.tri===k && f.sens!=='desc'?'desc':'asc'});setPage(1);}}>{v}{f.tri===k ? f.sens==='desc'?' ↓':' ↑':''}</button></th>)}<th>Téléphone</th></tr></thead><tbody>{lignes.map(c=><tr key={c.id}><td>{c.prenom} {c.nom}{c.principal && <span className="crm-badge">Principal</span>}</td><td><LienCompte nom={c.compte_nom} id={c.compte_id} comptes={d.comptes} ouvrir={ouvrir} /></td><td>{FONCTIONS[c.fonction]}</td><td>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</td><td>{c.telephone ? <a href={`tel:${c.telephone}`}>{c.telephone}</a> : '—'}</td></tr>)}</tbody></table></div>{!lignes.length && <Vide>Aucun contact ne correspond à ces filtres.</Vide>}<Pagination page={page} limite={25} total={d.total} changer={setPage} /></>}</Cadre>;
}
export function Activites({ appel,utilisateur,peut,ouvrir }) {
  const e=useEcriture(appel),[f,setF]=useState({statut:'a_faire'}),[vue,setVue]=useState('liste'),[decalage,setDecalage]=useState(0),[form,setForm]=useState(false),[page,setPage]=useState(1);
  const jours=semaine(new Date(),decalage),filtres={page,limite:25,tri:'echeance',sens:'asc',
    ...(f.recherche?.trim()?{recherche:f.recherche.trim()}:{}),...(f.type?{type:f.type}:{}),...(f.statut?{statut:f.statut}:{}),
    ...(f.assigne?.trim()?{assigne_email:f.assigne.trim().toLowerCase()}:{}),...(f.retard?{retard:true}:{}),
    ...(vue==='agenda'?{echeance_debut:jours[0],echeance_fin:jours[6]}:{...(f.debut?{echeance_debut:f.debut}:{}),...(f.fin?{echeance_fin:f.fin}:{})})};
  const etat=useEcran(appel,'activites',e.revision,filtres),d=etat.donnees,lignes=d?.activites || [];
  const changer=(k,v)=>{setF({...f,[k]:v});setPage(1);};
  return <Cadre titre={<>Activités <Aide ecran="activites" /></>} etat={etat} ecriture={e}>{d && <><div className="crm-actions">{peut('activites','creer') && <button onClick={()=>setForm(true)}>Nouvelle activité</button>}<button aria-pressed={vue==='liste'} onClick={()=>{setVue('liste');setPage(1);}}>Liste</button><button aria-pressed={vue==='agenda'} onClick={()=>{setVue('agenda');setPage(1);}}>Agenda de la semaine</button></div>{form && <FormulaireObjet appel={appel} ressource="activites" comptes={d.comptes} utilisateur={utilisateur} enregistrer={e.enregistrer} busy={e.busy} fermer={()=>setForm(false)} />}
    <div className="crm-filtres"><Champ label="Rechercher une activité" type="search" value={f.recherche || ''} onChange={e=>changer('recherche',e.target.value)} /><Champ label="Type"><select value={f.type || ''} onChange={e=>changer('type',e.target.value)}><option value="">Tous</option>{Object.entries(TYPES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Champ><Champ label="Statut"><select value={f.statut || ''} onChange={e=>changer('statut',e.target.value)}><option value="">Tous</option><option value="a_faire">À faire</option><option value="fait">Terminées</option><option value="annule">Annulées</option></select></Champ><Champ label="Assignée à"><ChoixPersonne value={f.assigne || ''} onChange={v=>changer('assigne',v)} /></Champ>{vue==='liste' && <><Champ label="Échéance à partir du" type="date" value={f.debut || ''} onChange={ev=>changer('debut',ev.target.value)} /><Champ label="Échéance jusqu’au" type="date" value={f.fin || ''} onChange={ev=>changer('fin',ev.target.value)} /></>}<label><input type="checkbox" checked={!!f.retard} onChange={e=>changer('retard',e.target.checked)} />En retard</label><button onClick={()=>changer('assigne',utilisateur.email)}>Les miennes</button></div>
    {vue==='liste' ? <><ListeActivites appel={appel} utilisateur={utilisateur} lignes={lignes} comptes={d.comptes} ouvrir={ouvrir} peut={peut} ecriture={e} /><Pagination page={page} limite={25} total={d.total} changer={setPage} /></> : <><div className="crm-actions"><button onClick={()=>{setDecalage(v=>v-1);setPage(1);}}>Semaine précédente</button><strong>{dateFr(jours[0])} – {dateFr(jours[6])}</strong><button onClick={()=>{setDecalage(0);setPage(1);}}>Cette semaine</button><button onClick={()=>{setDecalage(v=>v+1);setPage(1);}}>Semaine suivante</button></div><p>Échéances en heure de Paris. Les activités sans échéance figurent dans la liste.</p><div className="crm-agenda">{agenda(lignes,jours).map(({jour,lignes})=><article key={jour}><h3>{new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'short',timeZone:'Europe/Paris'})}</h3><ListeActivites appel={appel} utilisateur={utilisateur} lignes={lignes} comptes={d.comptes} ouvrir={ouvrir} peut={peut} ecriture={e} /></article>)}</div><Pagination page={page} limite={25} total={d.total} changer={setPage} /></>}
  </>}</Cadre>;
}

const periodes = { retard:'En retard', jour:'Aujourd’hui', semaine:'Reste de la semaine' };
const echeance = date => date ? new Date(date).toLocaleString('fr-FR', {
  timeZone:'Europe/Paris', dateStyle:'short', timeStyle:'short',
}) : 'Sans échéance';
const texte = valeur => valeur?.replace(/[^\s@]+@[^\s@]+/g, '…');

function PastillePlan({ ligne }) {
  if (ligne.origine === 'promotion') return <Pastille ton="info">Promotion</Pastille>;
  const nom = ligne.volet ? libelle('volet', ligne.volet) : texte(ligne.plan_nom);
  return <Pastille ton="info">Plan{nom && ` : ${nom}`}{ligne.rang_plan != null && ` · étape ${ligne.rang_plan + 1}`}{ligne.etapes_total > 0 && ` sur ${ligne.etapes_total}`}</Pastille>;
}

export function ListeActivites({ lignes, comptes, ouvrir, peut, ecriture, appel, utilisateur }) {
  const [action, choisir] = useState(null);
  if (!lignes.length) return <Vide>Aucune activité.</Vide>;
  return <><ul className="crm-liste">{lignes.map(a => {
    const guidee = ['plan','promotion'].includes(a.origine);
    const terminer = a.statut === 'a_faire' && peut('activites','terminer',a);
    return <li key={a.id}><div>
      {guidee && <PastillePlan ligne={a} />}
      <p><strong>{texte(a.titre)}</strong></p>
      <LienCompte nom={texte(a.compte_nom)} id={a.compte_id} {...{ comptes, ouvrir }} />
      <p>{TYPES[a.type] || libelle('type_etape', a.type)} · {echeance(a.echeance)}
        {' · ' + (({ a_faire:'À faire', fait:'Terminée', annule:'Annulée' })[a.statut] || libelle('statut_activite',a.statut))}</p>
      {a.assigne_email && a.assigne_email === utilisateur?.email ? <small>Assignée à vous</small> : <small><Personne email={a.assigne_email} /></small>}
    </div>
    {guidee ? <button disabled={ecriture.busy} onClick={() => choisir(a.id)}>{terminer ? 'Terminer' : a.statut === 'a_faire' ? 'Voir l’action' : 'Voir le résultat'}</button>
      : terminer && <button disabled={ecriture.busy} onClick={() => ecriture.enregistrer('activites.terminer',{},a)}>Terminer</button>}
    </li>;
  })}</ul>
    {action && <PanneauAction activiteId={action} {...{ appel, peut, utilisateur, ouvrir }} fermer={() => { choisir(null); ecriture.recharger(); }} />}
  </>;
}

function MesActions({ actions, naviguer, choisir }) {
  return <section className="crm-jour-bloc">
    <h2>Mes actions <Pastille ton={actions.retard.length ? 'attention' : 'info'}>{actions.total}</Pastille></h2>
    {!actions.total ? <Vide action={() => naviguer("Plans d'action")} libelle="Voir les plans">Aucune action prévue d’ici dimanche.</Vide> :
      Object.entries(periodes).map(([cle, titre]) => actions[cle].length > 0 && <div key={cle}>
        <h3>{titre} · {actions[cle].length}</h3>
        <ul className="crm-jour-lignes">{actions[cle].map(a => <li key={a.id}>
          <button onClick={() => choisir(a.id)}>
            <span><strong>{texte(a.compte_nom)}</strong> · {texte(a.titre)}
              <small>{a.canal ? libelle('canal', a.canal) : TYPES[a.type]} · {echeance(a.echeance)}
                {a.motif && ' · ' + libelle('motif', a.motif)}</small>
            </span>
            <PastillePlan ligne={a} />
          </button>
        </li>)}</ul>
      </div>)}
    {actions.total > 200 && <p>Les 200 premières actions sont affichées. <button onClick={() => naviguer('Activités')}>Toutes les activités</button></p>}
  </section>;
}

function Messages({ messages, naviguer, admin }) {
  const planning = () => naviguer('Communication', null, 'planning');
  const groupes = Object.entries({ a_valider:'À valider', a_envoyer:'À envoyer', a_marquer:'À marquer' })
    .filter(([cle]) => (admin || cle === 'a_marquer') && messages[cle].length);
  return <section className="crm-jour-bloc">
    <h2>Messages du jour</h2>
    {!groupes.length && <Vide action={planning} libelle="Voir le planning">Aucun message à traiter aujourd’hui.</Vide>}
    {groupes.map(([cle, titre]) => <div key={cle}>
      <h3>{titre} · {messages[cle].length}</h3>
      <ul className="crm-jour-lignes">{messages[cle].map(m => <li key={m.id}>
        <button onClick={planning}>
          <span><strong>{texte(m.titre) || libelle('canal',m.canal)}</strong>
            <small>{texte(m.promotion_nom)} {jourMois(m.date_prevue)}</small></span>
          <Pastille ton="info">{libelle('canal',m.canal)}</Pastille>
        </button>
      </li>)}</ul>
    </div>)}
    {groupes.some(([cle]) => messages[cle].some(m => m.canal === 'whatsapp')) && <p>WhatsApp : vous envoyez, le CRM prépare.</p>}
  </section>;
}

function Mois({ mois, naviguer }) {
  const objectifs = () => naviguer('Tableau de bord', null, 'objectifs');
  return <section className="crm-jour-bloc">
    <h2>Mois en cours</h2>
    {mois ? <>
      <dl className="crm-jour-chiffres">{Object.entries({ realise:'Réalisé', projection:'Prévision de fin de mois', cible:mois.source_cible ? libelle('source_cible',mois.source_cible) : 'Objectif' })
        .map(([cle, label]) => <div key={cle}><dt>{label}</dt><dd>{euros(mois[cle])}</dd></div>)}</dl>
      {mois.phrase && <p>{texte(mois.phrase)}</p>}
      <button className="crm-btn-secondaire" onClick={objectifs}>Objectifs et plans</button>
    </> : <Vide action={objectifs} libelle="Voir les objectifs">Les chiffres du mois ne sont pas encore disponibles.</Vide>}
  </section>;
}

function Suivi({ synthese, alertes, donneesDu, ouvrir, peut, ecriture, utilisateur }) {
  const groupes = alertes ? { ...alertes, sansActivite:synthese.alertes.sansActivite } : synthese.alertes;
  const titres = alertes ? { decrochage:libelle('alerte','decrochage'), silence:libelle('alerte','silence'), demarrage:libelle('etape_vie','demarrage') }
    : { baisse:'Achats en baisse de plus de moitié', sansAchat:'Sans achat depuis 30 jours', nouvelles:'Nouvelles clientes' };
  return <>
    <h2>Mes tâches et rendez-vous</h2><p>Assignés à votre compte, en heure de Paris.</p>
    <div className="crm-cartes">{Object.entries(periodes).map(([k,v]) => <article key={k}>
      <h3>{v} · {synthese.taches[k].total}</h3>
      <ListeActivites lignes={synthese.taches[k].lignes} comptes={synthese.comptes} {...{ ouvrir, peut, ecriture, utilisateur }} />
    </article>)}</div>
    <h2>Alertes</h2>
    {alertes && <p>Données du {jourMois(donneesDu)}</p>}
    <div className="crm-cartes">{Object.entries({ ...titres, sansActivite:'Mon portefeuille : sans activité depuis 30 jours' }).map(([k,v]) =>
      <article key={k}><h3>{v} · {groupes[k].total}</h3>
        {!groupes[k].total ? <Vide>Aucune alerte.</Vide> : <ul>{groupes[k].lignes.map(c =>
          <li key={c.id}><LienCompte nom={texte(c.compte_nom)} id={c.id} ouvrir={ouvrir} /></li>)}</ul>}
      </article>)}</div>
    <p>50 lignes maximum par liste. Les totaux comprennent tous les résultats.</p>
  </>;
}

export function VueJour({ etat, bandeau, synthese, chargement, erreur, utilisateur, naviguer, choisir, ouvrir, peut, ecriture = {} }) {
  const admin = utilisateur?.role === 'admin';
  const jour = etat?.schema ? etat : null;
  return <div className="crm-jour">
    {chargement ? <Squelette lignes={4} /> : erreur ? <p role="alert" className="crm-erreur">{jour ? "Impossible d'actualiser le suivi du jour." : "Impossible de charger le suivi du jour."} <button onClick={ecriture.recharger}>Réessayer</button></p>
      : etat?.schema === false && (admin ? <Demarrage etat={etat} bandeau={bandeau} naviguer={naviguer} /> : !bandeau && <p>Script SQL non joué : le CRM fonctionne comme avant.</p>)}
    {jour && <>
      {jour.calcule ? <small>Suivi commercial · données du {jourMois(jour.donnees_du)}</small> : <p>Le calcul n'a pas encore tourné.</p>}
      <MesActions actions={jour.actions} {...{ naviguer, choisir }} />
      {(admin || peut('messages','marquer')) && <Messages messages={jour.messages} {...{ naviguer, admin }} />}
      <Mois mois={jour.mois} naviguer={naviguer} />
      {admin && <section className="crm-jour-bloc">
        <h2>À décider</h2>
        {jour.a_decider === null ? <p role="alert">Décisions indisponibles pour le moment. <button onClick={ecriture.recharger}>Réessayer</button></p>
          : jour.a_decider.length ? <ul className="crm-jour-lignes">{jour.a_decider.map(d => <li key={d.code}>
          <button onClick={() => naviguer(d.rubrique,null,d.sous_vue)}>{texte(d.texte) || libelle('a_decider', d.code)}</button>
        </li>)}</ul> : <Vide action={() => naviguer('Tableau de bord',null,'objectifs')} libelle="Voir les objectifs">Aucune décision à afficher.</Vide>}
      </section>}
      {admin && <Demarrage etat={jour.demarrage} naviguer={naviguer} />}
    </>}
    {synthese && <Suivi alertes={jour?.alertes} donneesDu={jour?.donnees_du} {...{ synthese, ouvrir, peut, ecriture, utilisateur }} />}
  </div>;
}

export function Accueil({ appel, utilisateur, peut, ouvrir, naviguer, calcul }) {
  const e = useEcriture(appel), etat = useEcran(appel,'accueil',e.revision);
  const jour = useLecture(appel,'accueil.jour',{},e.revision);
  const [form,setForm] = useState(null), [action,choisir] = useState(null);
  return <Cadre titre="Accueil" etat={{ ...etat, donnees:etat.donnees || jour.donnees || jour.erreur }} ecriture={e}>
    <div className="crm-actions">
      <strong>{new Intl.DateTimeFormat('fr-FR',{dateStyle:'full',timeZone:'Europe/Paris'}).format(new Date())}</strong>
      {peut('comptes','creer') && <button onClick={() => setForm('comptes')}>Nouveau prospect</button>}
      {peut('activites','creer') && <button onClick={() => setForm('activites')}>Nouvelle activité</button>}
      <Aide ecran="accueil" />
    </div>
    {form && <FormulaireObjet appel={appel} key={`${form}-${e.conflit}`} ressource={form} comptes={etat.donnees?.comptes} utilisateur={utilisateur}
      enregistrer={e.enregistrer} busy={e.busy} fermer={r => { setForm(null); if (r && form === 'comptes') ouvrir(r.id); }} />}
    <VueJour etat={jour.donnees} bandeau={calcul?.schema === false} chargement={jour.chargement} erreur={jour.erreur} synthese={etat.donnees} ecriture={e}
      {...{ utilisateur, naviguer, choisir, ouvrir, peut }} />
    {action && <PanneauAction activiteId={action} {...{ appel, peut, utilisateur, ouvrir }} fermer={() => { choisir(null); e.recharger(); }} />}
  </Cadre>;
}
