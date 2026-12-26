import Annuaire from './Annuaire';
import { lazy, Suspense, useState } from 'react';
import ReglagesPlans from './ReglagesPlans';
import ReglagesCommunication from './ReglagesCommunication';
import ReglagesCalcul from './ReglagesCalcul';
import { libelle } from './lexique';
import { Aide, Onglets, Personne, Champ,Etat,Pagination,Vide,euros,useLecture } from './ui';
import { dateFr } from './client';
import { useDonnees,useEcriture } from './donnees';
import { Cadre } from './Quotidien';
const ImportSuivi=lazy(()=>import('./ImportSuivi'));
const ROLES={ admin:'Admin',commercial:'Commercial',service_client:'Service client',lecture:'Lecture seule' };
const liste=s=>s.split(',').map(v=>v.trim().toUpperCase()).filter(Boolean);
export function Equipe({ appel,utilisateur,actualiserIdentite }) {
  const e=useEcriture(appel),etat=useDonnees(appel,['equipe'],e.revision),[email,setEmail]=useState(''),[resultat,setResultat]=useState(null),[erreur,setErreur]=useState(''),[cherche,setCherche]=useState(false),[edition,setEdition]=useState(null);
  async function chercher(event,adresse=email) {
    event?.preventDefault();setCherche(true);setErreur('');setResultat(null);setEdition(null);
    try { const d=(await appel('equipe.chercher',{ donnees:{email:adresse} })).donnees;const existant=etat.donnees.equipe.find(m=>m.utilisateur_id===d.utilisateur_id);if(existant)setEdition(existant.id);else setResultat(d); }
    catch(err){setErreur(err.message);}finally{setCherche(false);}
  }
  const d=etat.donnees,membre=d?.equipe.find(m=>m.id===edition) || resultat;
  return <Cadre titre={<>Équipe <Aide ecran="equipe" /></>} etat={etat} ecriture={e}>{d && <>
    {!d.equipe.some(m=>m.utilisateur_id===utilisateur.id) && <p role="status">Vous n'êtes pas encore dans l'équipe : le CRM ne peut vous confier aucune action. <button type="button" disabled={cherche || e.busy} onClick={()=>chercher(null,utilisateur.email)}>M'ajouter à l'équipe</button></p>}
    <form className="crm-filtres" onSubmit={chercher}><Champ label="E-mail exact d'un compte existant" type="email" required value={email} onChange={ev=>setEmail(ev.target.value)} /><button disabled={cherche || e.busy}>{cherche?'Recherche…':'Chercher un membre'}</button></form><p role="alert">{erreur}</p>
    {membre && <FormulaireMembre key={`${membre.utilisateur_id}-${e.conflit}`} membre={membre} utilisateur={utilisateur} busy={e.busy} fermer={()=>{setEdition(null);setResultat(null);}} enregistrer={async donnees=>{const r=await e.enregistrer('equipe.enregistrer',donnees,membre.id?membre:undefined);if(r){setEdition(null);setResultat(null);if(membre.utilisateur_id===utilisateur.id)await actualiserIdentite();}}} />}
    <p>Le rôle détermine l'accès au CRM. Le rôle Admin ouvre aussi l'administration du site. Une personne inactive garde son accès, mais ne reçoit plus d'actions et ne peut plus être responsable d'un plan.</p>{!d.equipe.length ? <Vide>Aucun membre enregistré.</Vide> : <div className="crm-table"><table><thead><tr><th>Membre</th><th>Rôle</th><th>Territoires</th><th>Objectif mensuel</th><th>Capacité par jour</th><th>Actif</th><th>Action</th></tr></thead><tbody>{d.equipe.map(m=><tr key={m.id}><td>{m.nom_affiche}</td><td>{ROLES[m.role]}</td><td>{m.territoires?.join(', ') || '—'}</td><td>{euros(m.objectif_mensuel)}</td><td>{m.capacite_jour ?? '—'}</td><td>{m.actif?'Oui':'Non'}</td><td><button onClick={()=>{setEdition(m.id);setResultat(null);}}>Modifier</button></td></tr>)}</tbody></table></div>}
  </>}</Cadre>;
}
export function FormulaireMembre({ membre,utilisateur,busy,enregistrer,fermer }) {
  const soi=membre.utilisateur_id===utilisateur.id;
  const [f,setF]=useState({ nom_affiche:'',objectif_mensuel:'',actif:true,...membre,
    role:soi ? utilisateur.role : membre.id ? membre.role : '',
    territoires:membre.territoires?.join(', ') || '' });
  const changer=(k,v)=>setF({...f,[k]:v});
  return <form className="crm-form" onSubmit={e=>{e.preventDefault();if(!f.role)return;enregistrer({ utilisateur_id:membre.utilisateur_id,email:membre.email,nom_affiche:f.nom_affiche,role:f.role,territoires:liste(f.territoires),objectif_mensuel:f.objectif_mensuel==='' || f.objectif_mensuel==null?null:Number(f.objectif_mensuel),capacite_jour:f.capacite_jour == null || f.capacite_jour === '' ? null : Number(f.capacite_jour),actif:f.actif });}}>
    <h2>{membre.id?'Modifier le membre':'Ajouter le membre'}</h2>
    <div className="crm-grille">
      <Champ label="Nom affiché" autoFocus required value={f.nom_affiche} onChange={e=>changer('nom_affiche',e.target.value)} />
      <Champ label="Rôle"><select required disabled={soi} value={f.role} onChange={e=>changer('role',e.target.value)}>
        <option value="" disabled>Choisissez un rôle</option>
        {Object.entries(ROLES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Champ>
      <Champ label="Départements (séparés par des virgules)" value={f.territoires} onChange={e=>changer('territoires',e.target.value)} />
      <Champ label="Objectif mensuel (€)" type="number" min="0" step="0.01" value={f.objectif_mensuel ?? ''} onChange={e=>changer('objectif_mensuel',e.target.value)} />
      <Champ label="Capacité par jour" type="number" min="0" max="99" step="1" value={f.capacite_jour ?? ''} onChange={e=>changer('capacite_jour',e.target.value)} />
      <label><input type="checkbox" disabled={soi} checked={f.actif} onChange={e=>changer('actif',e.target.checked)} />Actif</label>
    </div>
    {soi && <p>C'est votre compte : votre rôle et le statut « Actif » ne se retirent pas d'ici.</p>}
    <div className="crm-actions"><button disabled={busy || !f.role}>Enregistrer le membre et son rôle</button><button type="button" disabled={busy} onClick={fermer}>Annuler</button></div>
  </form>;
}
const COMPTEURS = { crees:'Créés', modifies:'Modifiés', ignores:'Ignorés', inchanges:'Inchangés', instantanes:'Instantanés' };
const OBJETS = { comptes:'Comptes', contacts:'Contacts', activites:'Activités', opportunites:'Opportunités', equipe:'Équipe', reglages:'Réglages', rapprochements:'Rapprochements' };
const VERBES = { creer:'création', modifier:'modification', terminer:'clôture', enregistrer:'enregistrement', valider:'validation',
  rejeter:'rejet', defaire:'annulation du rapprochement', attribuer:'attribution', archiver:'archivage', desarchiver:'désarchivage' };
function titreJournal({ objet, action }) {
  const verbe = action.split('.').at(-1);
  return (OBJETS[objet] || libelle('objet',objet)) + ' · ' + (VERBES[verbe] || libelle('action',verbe));
}
const RUBRIQUES = { general:'Général', repartition:'Répartition', canaux:'Canaux', calcul:'État du calcul' };
export function Reglages({ appel, peut, naviguer, sousVue }) {
  const actif = sousVue || 'general';
  return <><Onglets onglets={RUBRIQUES} actif={actif} changer={cle => naviguer('Réglages',null,cle === 'general' ? null : cle)} />
    {actif === 'repartition' ? <ReglagesPlans {...{appel, peut, naviguer}} /> :
      actif === 'canaux' ? <ReglagesCommunication {...{appel, peut}} /> :
      actif === 'calcul' ? <ReglagesCalcul {...{appel, peut}} /> : <General appel={appel} />}</>;
}
function General({ appel }) {
  const [importOuvert,setImportOuvert]=useState(false);
  const e=useEcriture(appel),etat=useDonnees(appel,[],e.revision,['reglages.lire','indicateurs.etat']),[objet,setObjet]=useState(''),[page,setPage]=useState(1),[relance,setRelance]=useState('');
  const journal=useLecture(appel,'journal.lister',{ filtres:{ ...(objet?{objet}:{}),page,limite:25,tri:'created_at',sens:'desc' } },e.revision),d=etat.donnees,r=d?.['reglages.lire'],passage=d?.['indicateurs.etat'];
  async function relancer(){setRelance('');if(await e.enregistrer('indicateurs.relancer'))setRelance('Calcul demandé. Actualisez pour suivre le passage.');}
  return <Cadre titre={<>Réglages <Aide ecran="reglages" /></>} etat={etat} ecriture={e}>{d && <><FormulaireReglages key={`${r?.id || 'nouveau'}-${r?.version || 0}-${e.conflit}`} reglage={r} busy={e.busy} enregistrer={donnees=>e.enregistrer('reglages.enregistrer',donnees,r)} />
    <h2>Calcul des indicateurs</h2>{passage ? <dl><div><dt>Début</dt><dd>{new Date(passage.debut).toLocaleString('fr-FR')}</dd></div><div><dt>Fin</dt><dd>{passage.fin?new Date(passage.fin).toLocaleString('fr-FR'):'—'}</dd></div><div><dt>Statut</dt><dd>{({en_cours:'En cours',succes:'Terminé',termine:'Terminé',erreur:'Erreur'})[passage.statut] || libelle('statut_passage',passage.statut)}</dd></div>{Object.entries(passage.compteurs || {}).map(([k,v])=><div key={k}><dt>{COMPTEURS[k] || libelle('compteur',k)}</dt><dd>{v}</dd></div>)}</dl> : <Vide>Aucun passage enregistré.</Vide>}{passage?.erreur && <p role="alert">{passage.erreur}</p>}<div className="crm-actions"><button disabled={e.busy} onClick={relancer}>Relancer le calcul</button><button onClick={e.recharger}>Actualiser l’état</button></div><p role="status">{relance}</p>
    <h2>Reprendre le suivi d’un classeur Excel</h2><button onClick={()=>setImportOuvert(v=>!v)} aria-expanded={importOuvert}>{importOuvert?'Fermer l’import':'Ouvrir l’import Excel'}</button>{importOuvert && <Suspense fallback={<p>Ouverture de l’import…</p>}><ImportSuivi appel={appel} /></Suspense>}<Annuaire appel={appel} /><h2>Journal des modifications</h2><Champ label="Objet"><select value={objet} onChange={ev=>{setObjet(ev.target.value);setPage(1);}}><option value="">Tous</option>{Object.entries(OBJETS).map(([k,nom])=><option key={k} value={k}>{nom}</option>)}</select></Champ><Etat etat={journal} />{journal.donnees && <>{!journal.donnees.lignes.length ? <Vide>Aucune modification pour cet objet.</Vide> : <ul className="crm-liste">{journal.donnees.lignes.map(j=><li key={j.id}><div><strong>{titreJournal(j)}</strong><p>{dateFr(j.created_at)} · {j.acteur_email ? <Personne email={j.acteur_email} /> : 'Synchronisation'}</p><details><summary>Avant / après</summary><pre className="crm-json">{JSON.stringify({avant:j.avant,apres:j.apres},null,2)}</pre></details></div></li>)}</ul>}<Pagination page={page} limite={25} total={journal.donnees.total} changer={setPage} /></>}
  </>}</Cadre>;
}
const CIBLES={ fond_de_rayon:'Fond de rayon',specialites_cheres:'Spécialités chères',glp1:'GLP-1',seuil_demande_isolee:'Seuil de demande isolée' };
function FormulaireReglages({ reglage,busy,enregistrer }) {
  const [objectif,setObjectif]=useState(reglage?.objectif_mensuel_global ?? ''),[territoire,setTerritoire]=useState((reglage?.territoire_indicateurs || []).join(', ')),[cibles,setCibles]=useState(reglage?.cibles_indicateurs || {}),[jalons,setJalons]=useState(Object.entries(reglage?.jalons || {}).map(([date,montant])=>({date,montant}))),[erreur,setErreur]=useState('');
  const ciblesActives=!!reglage?.cibles_indicateurs || Object.keys(CIBLES).some(k=>cibles[k]!=='' && cibles[k]!=null);
  async function sauver(e){e.preventDefault();setErreur('');if(new Set(jalons.map(j=>j.date)).size!==jalons.length){setErreur('Une seule valeur est possible par date de jalon.');return;}const d={objectif_mensuel_global:objectif===''?null:Number(objectif),territoire_indicateurs:liste(territoire),jalons:Object.fromEntries(jalons.map(j=>[j.date,Number(j.montant)]))};if(ciblesActives)d.cibles_indicateurs={...Object.fromEntries(Object.keys(CIBLES).map(k=>[k,Number(cibles[k])])),origine:cibles.origine?.trim() || 'Réglage CRM'};await enregistrer(d);}
  return <form className="crm-form" onSubmit={sauver}><h2>Objectifs et périmètre</h2><div className="crm-grille"><Champ label="Objectif mensuel par défaut (€)" type="number" min="0" step="0.01" value={objectif} onChange={e=>setObjectif(e.target.value)} /><Champ label="Territoire : départements séparés par des virgules (vide : aucun)" value={territoire} onChange={e=>setTerritoire(e.target.value)} /></div><h3>Cibles des indicateurs par pharmacie (€)</h3><div className="crm-grille">{Object.entries(CIBLES).map(([k,v])=><Champ key={k} label={v} type="number" min="0" step="0.01" required={ciblesActives} value={cibles[k] ?? ''} onChange={e=>setCibles({...cibles,[k]:e.target.value})} />)}<Champ label="Origine des cibles" value={cibles.origine || ''} onChange={e=>setCibles({...cibles,origine:e.target.value})} /></div><h3>Jalons</h3>{jalons.map((j,n)=><div className="crm-actions" key={n}><Champ label={`Date du jalon ${n+1}`} type="date" required value={j.date} onChange={e=>setJalons(v=>v.map((x,i)=>i===n?{...x,date:e.target.value}:x))} /><Champ label={`Montant du jalon ${n+1} (€)`} type="number" min="0" step="0.01" required value={j.montant} onChange={e=>setJalons(v=>v.map((x,i)=>i===n?{...x,montant:e.target.value}:x))} /><button type="button" onClick={()=>setJalons(v=>v.filter((_,i)=>i!==n))}>Supprimer le jalon {n+1}</button></div>)}<button type="button" onClick={()=>setJalons(v=>[...v,{date:'',montant:''}])}>Ajouter un jalon</button><p role="alert">{erreur}</p><div className="crm-actions"><button disabled={busy}>Enregistrer les réglages</button></div></form>;
}
