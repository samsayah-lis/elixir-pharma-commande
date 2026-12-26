import { useState } from 'react';
import { useEcran,useEcriture } from './donnees';
import { Aide, Personne,ChoixPersonne,Champ,Vide,euros } from './ui';
import { ETAPES } from './client';
import { FormulaireObjet,LienCompte } from './Formulaires';
import { Cadre } from './Quotidien';
export function Opportunites({ appel,utilisateur,peut,ouvrir }) {
  const e=useEcriture(appel),[proprietaire,setProprietaire]=useState(''),[edition,setEdition]=useState(null),[perte,setPerte]=useState(null),[motif,setMotif]=useState('');
  const etat=useEcran(appel,'opportunites',e.revision,{vue_tableau:true,...(proprietaire.trim()?{proprietaire_email:proprietaire.trim().toLowerCase()}:{})});
  const [suite,setSuite]=useState({}),[plus,setPlus]=useState(null),[erreurPlus,setErreurPlus]=useState('');
  const cle=`${e.revision}:${proprietaire}:${etat.maj}`,d=etat.donnees,cols=(d?.colonnes || []).map(c=>suite.cle===cle && suite[c.etape] || c),etapes=Object.keys(ETAPES);
  const cartes=cols.flatMap(c=>c.lignes);
  async function voirPlus(col){
    setPlus(col.etape);setErreurPlus('');
    try{
      const r=await appel('opportunites.lister',{filtres:{vue_tableau:true,etape:col.etape,page:col.page+1,...(proprietaire.trim()?{proprietaire_email:proprietaire.trim().toLowerCase()}:{})}});
      const nouvelle=r.donnees.colonnes[0];
      setSuite(s=>({...(s.cle===cle?s:{}),cle,[col.etape]:{...nouvelle,lignes:[...new Map([...col.lignes,...nouvelle.lignes].map(o=>[o.id,o])).values()]}}));
    }catch(err){setErreurPlus(err.message);}finally{setPlus(null);}
  }
  async function deplacer(o,etape) {
    if(!o || e.busy || o.etape===etape || !peut('opportunites','modifier',o))return;
    if(etape==='perdue'){setPerte(o);setMotif(o.motif_perte || '');return;}
    await e.enregistrer('opportunites.modifier',{ etape },o);
  }
  async function perdre(event) { event.preventDefault();if(!motif.trim())return;const r=await e.enregistrer('opportunites.modifier',{ etape:'perdue',motif_perte:motif.trim() },cartes.find(o=>o.id===perte.id) || perte);if(r)setPerte(null); }
  return <Cadre titre={<>Opportunités <Aide ecran="opportunites" /></>} etat={etat} ecriture={e}>{d && <><div className="crm-actions">{peut('opportunites','creer') && <button onClick={()=>{setEdition({});setPerte(null);}}>Nouvelle opportunité</button>}<Champ label="Propriétaire"><ChoixPersonne value={proprietaire} onChange={setProprietaire} /></Champ><label><input type="checkbox" checked={proprietaire===utilisateur.email} onChange={ev=>setProprietaire(ev.target.checked ? utilisateur.email : '')} />Les miennes</label></div>
    {edition && <FormulaireObjet appel={appel} key={`${edition.id || 'nouveau'}-${e.conflit}`} ressource="opportunites" initial={edition.id ? cartes.find(o=>o.id===edition.id) || edition : {}} comptes={edition.compte_id?[{id:edition.compte_id,nom:edition.compte_nom}]:[]} utilisateur={utilisateur} enregistrer={e.enregistrer} busy={e.busy} fermer={()=>setEdition(null)} />}
    {perte && <form className="crm-form" onSubmit={perdre}><h2>Perdre : {perte.titre}</h2><Champ label="Motif obligatoire"><textarea autoFocus required value={motif} onChange={ev=>setMotif(ev.target.value)} /></Champ><div className="crm-actions"><button disabled={e.busy || !motif.trim()}>Confirmer la perte</button><button type="button" onClick={()=>setPerte(null)}>Annuler</button></div></form>}
    <p>Déplacez les cartes ou utilisez les boutons Étape précédente / suivante. Chance de réussite non renseignée : contribution pondérée nulle.</p>
    {erreurPlus && <p role="alert">{erreurPlus}</p>}<div className="crm-pipeline">{cols.map((col,j)=><section key={col.etape} aria-label={col.label} onDragOver={ev=>{if(!e.busy)ev.preventDefault();}} onDrop={ev=>{ev.preventDefault();const id=ev.dataTransfer.getData('text/plain');deplacer(cartes.find(o=>o.id===id),col.etape);}}><header><h2>{col.label} · {col.nombre}</h2><strong>{euros(col.total)} / mois</strong><p>Pondéré : {euros(col.pondere)}</p></header>{!col.lignes.length && <Vide>Aucune opportunité.</Vide>}{col.lignes.map(o=><article key={o.id} className="crm-carte-opportunite" draggable={!e.busy && peut('opportunites','modifier',o)} onDragStart={ev=>{if(!peut('opportunites','modifier',o)){ev.preventDefault();return;}ev.dataTransfer.setData('text/plain',o.id);ev.dataTransfer.effectAllowed='move';}}><strong>{o.titre}</strong><p><LienCompte nom={o.compte_nom} id={o.compte_id} ouvrir={ouvrir} /></p><p>{euros(o.montant_mensuel_estime)} · {o.probabilite ?? '—'} %</p><small><Personne email={o.proprietaire_email} /></small>{o.etape==='perdue' && <p>Motif : {o.motif_perte}</p>}{peut('opportunites','modifier',o) && <div className="crm-actions"><button disabled={e.busy || j===0} onClick={()=>deplacer(o,etapes[j-1])} aria-label={`Étape précédente : ${o.titre}`}>← Étape précédente</button><button disabled={e.busy || j===etapes.length-1} onClick={()=>deplacer(o,etapes[j+1])} aria-label={`Étape suivante : ${o.titre}`}>Étape suivante →</button><button disabled={e.busy} onClick={()=>{setEdition(o);setPerte(null);}}>Modifier</button></div>}</article>)}{col.lignes.length<col.nombre && <button disabled={!!plus || e.busy} onClick={()=>voirPlus(col)}>Voir plus · {col.lignes.length} / {col.nombre}</button>}</section>)}</div>
  </>}</Cadre>;
}
export { TableauBord } from './TableauBord';
