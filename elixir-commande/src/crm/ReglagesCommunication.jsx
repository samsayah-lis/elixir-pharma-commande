import { useEffect, useState } from 'react';
import { Aide, Champ, Confirmation, Ephemere, Pagination, Pastille, Squelette, Vide } from './ui';
import { useDonnees, useEcriture } from './donnees';
import { csvPage, dateFr } from './client';
import { libelle } from './lexique';
import { PIED_EMAIL, MODELES_PLANNING, TEXTES_CANAUX } from '../../netlify/functions/_crm-contenus';
import './communication.css';

const personne = { politique_non_publiee:'direction', notifications_incompletes:'developpeur' };
const pied = { raison_sociale:'Raison sociale', adresse:'Adresse postale', raison:'Raison de la réception', mention:'Lien vers la politique de confidentialité' };
const champs = {
  information:['Information des pharmacies',{politique_publiee_le:'Politique publiée le',information_envoyee_le:'Information envoyée le',delai_jours:'Délai en jours'}],
  whatsapp:['WhatsApp',{numero_emetteur:'Numéro émetteur'}],
  pression:['Fréquence des sollicitations',{semaine_max:'Contacts individuels sur 7 jours',promotions_30j:'Promotions sur 30 jours',whatsapp_jour:'WhatsApp par personne et par jour',email_jour:'E-mails par jour'}],
  conservation:['Durées de conservation',{envois_mois:'Envois en mois',cibles_mois:'Listes en mois'}],
};
const enNombre = (f,k) => Number(f.get(k));
const pourcent = n => Number((100*n).toFixed(6));
const inverse = n => n ? Number((1/n).toFixed(6)) : '';

function Canal({ canal:c, enregistrer, busy }) {
  const [couleur, colorer] = useState(c?.couleur);
  function sauver(ev) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const donnees = {code:c?.code || 'canal_'+Date.now(),libelle:f.get('nom'),actif:f.has('actif')};
    if (couleur) donnees.couleur = couleur;
    if (f.get('ordre')) donnees.ordre = enNombre(f,'ordre');
    enregistrer('canaux.enregistrer',donnees,c?.id ? c : undefined);
  }
  return <details><summary>{c ? 'Modifier le canal':'Ajouter un canal manuel'}</summary>
    <form className="crm-form" onSubmit={sauver}>
      <Champ label="Nom du canal" name="nom" defaultValue={c?.libelle} maxLength={40} required/>
      <Champ label="Couleur" type="color" value={couleur || '#197468'} onChange={e => colorer(e.target.value)}/>
      <Champ label="Ordre" name="ordre" type="number" defaultValue={c?.ordre}/>
      <label><input type="checkbox" name="actif" defaultChecked={c?.actif ?? true}/> Actif</label>
      <button disabled={busy}>Enregistrer le canal</button>
    </form>
  </details>;
}

function Bloc({ titre, sauver, busy, children }) {
  return <form className="crm-form" onSubmit={e => {e.preventDefault(); sauver(new FormData(e.currentTarget));}}>
    <h3>{titre}</h3>
    <div className="crm-grille">{children}</div>
    <button className="crm-btn-secondaire" disabled={busy}>Enregistrer</button>
  </form>;
}

function Seuils({ risque, objectifs, regler, busy }) {
  const plans = Object.keys(objectifs.taux_depart);
  return <section><h2>Seuils du calcul</h2>
    <Bloc key={JSON.stringify(risque)} titre="Appels de précaution" busy={busy} sauver={f => {
      const valeur = {max_semaine:enNombre(f,'max_semaine')};
      for (const k of ['fort','moyen']) {
        const n = enNombre(f,k);
        valeur[k] = n === inverse(risque[k]) ? risque[k] : n ? 1/n : 0;
      }
      regler('risque',valeur);
    }}>
      {['fort','moyen'].map(k => <Champ key={k} label={libelle('risque_niveau',k)}>
        <span>1 pharmacie sur <input aria-label={libelle('risque_niveau',k)} name={k} type="number" step="any" min="1" defaultValue={inverse(risque[k])} required={!!risque[k]}/></span>
      </Champ>)}
      <Champ label="Appels de précaution par semaine" name="max_semaine" type="number" min="0" required defaultValue={risque.max_semaine}/>
    </Bloc>
    <Bloc key={JSON.stringify(objectifs)} titre="Hypothèses de départ des objectifs" busy={busy} sauver={f => regler('objectifs',{
      part_ecart:enNombre(f,'part_ecart')/100,taux_depart:Object.fromEntries(plans.map(k => [k,enNombre(f,k)/100]))
    })}>
      {plans.map(k => <Champ key={k} label={libelle('modele_plan',k)+' · hypothèse de départ (%)'} name={k} type="number" required min="0" max="100" step="any" defaultValue={pourcent(objectifs.taux_depart[k])}/>)}
      <Champ label="Part de l’écart (%)" name="part_ecart" type="number" required min="0" max="100" step="any" defaultValue={pourcent(objectifs.part_ecart)}/>
    </Bloc>
  </section>;
}

function Textes({ canaux, textes, regler, busy }) {
  const [canal,choisir] = useState(canaux[0].code);
  const [type,changer] = useState('offre_prix');
  const texte = textes[canal]?.[type] || TEXTES_CANAUX[canal]?.[type];
  return <details><summary>Textes par canal</summary>
    <div className="crm-grille">
      <Champ label="Canal"><select value={canal} onChange={e => choisir(e.target.value)}>
        {canaux.map(c => <option key={c.code} value={c.code}>{c.libelle}</option>)}
      </select></Champ>
      <Champ label="Type de promotion"><select value={type} onChange={e => changer(e.target.value)}>
        {['offre_prix','mise_en_avant'].map(k => <option key={k} value={k}>{libelle('type_promotion',k)}</option>)}
      </select></Champ>
    </div>
    <p>{'Champs disponibles · {produit}, {fin}, {lien}, {conditions}, {accroche}, {expediteur}'}{type === 'offre_prix' && ', {prix}, {liste}'}</p>
    <Bloc key={canal+type+JSON.stringify(texte)} titre="Texte proposé" busy={busy} sauver={f => regler('textes',{
      ...textes,[canal]:{...textes[canal],[type]:{titre:f.get('titre'),corps:f.get('corps')}}
    })}>
      <Champ label="Titre" name="titre" defaultValue={texte?.titre}/>
      <Champ label="Texte"><textarea name="corps" defaultValue={texte?.corps} required/></Champ>
    </Bloc>
    <p>{libelle('classe_contenu','medicament')} · Texte imposé.</p>
  </details>;
}

function Reglages({ reglages:r, regler, busy, canaux }) {
  return <>
    {Object.entries(champs).map(([cle,[titre,noms]]) => <Bloc key={cle+JSON.stringify(r[cle])} titre={titre} busy={busy}
      sauver={f => regler(cle,Object.fromEntries(Object.keys(noms).map(k => [k,typeof r[cle][k] === 'number' ? enNombre(f,k) : f.get(k) || null])))}>
      {Object.entries(noms).map(([k,label]) => <Champ key={k} {...{label,name:k}} defaultValue={r[cle][k] ?? ''}
        type={k.endsWith('_le') ? 'date' : cle === 'whatsapp' ? 'tel' : 'number'} required={typeof r[cle][k] === 'number'} min={typeof r[cle][k] === 'number' ? 0 : undefined}/>)}
    </Bloc>)}
    <Bloc key={'email'+JSON.stringify(r.email)} titre="Expéditeur et pied de message" busy={busy} sauver={f => {
      const mentions = Object.fromEntries(Object.keys(pied).map(k => [k,f.get(k)]));
      regler('email',{expediteur:f.get('expediteur') || r.email.expediteur,sources:f.getAll('source'),
        pied:Object.values(mentions).some(Boolean) ? mentions : null});
    }}>
      <Champ label={r.email.expediteur ? 'Remplacer l’expéditeur enregistré':'Adresse d’expédition'} name="expediteur" type="email" autoComplete="off"/>
      {['crm','site'].map(k => <label key={k}><input type="checkbox" name="source" value={k} defaultChecked={r.email.sources.includes(k)}/> {k === 'crm' ? 'Contacts du CRM':'Comptes du site'}</label>)}
      {Object.entries(pied).map(([k,label]) => <Champ key={k} name={k} label={label} defaultValue={(r.email.pied ?? PIED_EMAIL)[k]}/>)}
      <small>Le lien d’opposition personnel est ajouté à chaque e-mail.</small>
    </Bloc>
    <details><summary>Plannings types</summary>
      <p>Pour enregistrer un planning, ouvrez la promotion qui contient les messages à reprendre.</p>
      {[...MODELES_PLANNING,...r.planning.modeles].map(x => <article key={x.code}>
        <h3>{x.nom}</h3>
        {x.lignes.map((l,i) => <p key={i}>{canaux.find(c => c.code === l.canal)?.libelle || libelle('canal',l.canal)} · Jour {l.decalage} · {l.heure} {libelle('audience',l.audience)} {l.taille}</p>)}
        {r.planning.modeles.includes(x) && <button disabled={busy} onClick={() => regler('planning',{modeles:r.planning.modeles.filter(m => m !== x)})}>Retirer ce planning</button>}
      </article>)}
    </details>
    <Textes {...{canaux,textes:r.textes,regler,busy}}/>
    <Seuils {...{risque:r.risque,objectifs:r.objectifs,regler,busy}}/>
  </>;
}

const moyens = ['email','whatsapp','telephone','push','visite','tous'];
const moyen = l => libelle('canal_opposition',l.canal);
const origine = l => libelle('source_opposition',l.origine ?? l.source);
const colonnesRefus = [
  {label:'Pharmacie',export:l=>l.compte.nom},{label:'Ville',export:l=>l.compte.ville},
  {label:'CIP',export:l=>l.compte.cip},{label:'Moyen',export:moyen},
  {label:'Date',export:l=>dateFr(l.created_at)},{label:'Origine',export:origine},
];

function exporterRefus(lignes) {
  const fichier = new Blob([csvPage(lignes,colonnesRefus)],{type:'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  const url = URL.createObjectURL(fichier);
  a.href = url;
  a.download = 'refus-crm.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function ouvrirFiche(e,id) {
  // Dans l’administration intégrée, le CRM lit la navigation dans l’historique.
  if (!e.currentTarget.closest('.crm-integre') || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const state = {...window.history.state,crmCompte:id,crmRubrique:'Comptes',crmSousVue:null};
  window.history.pushState(state,'',window.location.href);
  window.dispatchEvent(new PopStateEvent('popstate',{state}));
}

export function relancerLectureRefus(message) {
  return message === 'Données actualisées entre-temps. Réessayez.';
}

export function RefusEnCours({ appel, revision }) {
  const [etat,afficher] = useState({});
  const [relance,recharger] = useState(0);
  const [canal,choisir] = useState('');
  const [page,paginer] = useState(1);
  useEffect(()=>{
    let actif = true;
    afficher({});
    paginer(1);
    async function lire() {
      for (let essai=0; essai<3; essai++) {
        const refus = new Map();
        let total, incomplet = false;
        for (let numero=1; ; numero++) {
          const {donnees:d} = await appel('oppositions.lister',{filtres:{actives:true,page:numero}});
          if (!actif) return;
          if (d.schema === false) return afficher({schema:false});
          if (numero === 1) total = d.total;
          if (d.total !== total) break;
          if (d.rapprochement_incomplet) incomplet = true;
          for (const l of d.lignes) refus.set(l.id+':'+l.compte.id,l);
          if (numero*100 >= total) return afficher({lignes:[...refus.values()],incomplet});
        }
      }
      throw new Error('La liste a changé pendant la lecture. Réessayez.');
    }
    lire().catch(e=>{
      if (actif && relancerLectureRefus(e.message)) return lire();
      throw e;
    }).catch(e=>{ if (actif) afficher({erreur:e.message}); });
    return ()=>{ actif=false; };
  },[appel,revision,relance]);
  if (etat.schema === false) return null;
  const liste = canal ? etat.lignes?.filter(l=>l.canal===canal || l.canal==='tous') : etat.lignes;
  return <section>
    <div className="crm-actions"><h2>Refus en cours</h2>
      <button disabled={!liste?.length} onClick={()=>exporterRefus(liste)}>Exporter la liste</button>
    </div>
    <p>Avant un envoi hors du CRM, vérifiez les refus pour le moyen choisi. Les refus de tous les moyens sont toujours inclus.</p>
    {etat.incomplet && <p role="status">Liste peut-être incomplète : les adresses du site n'ont pas pu être relues. Réessayez plus tard.</p>}
    {etat.erreur ? <Vide action={()=>recharger(relance+1)} libelle="Réessayer"><span role="alert">{etat.erreur}</span></Vide> :
      !liste ? <Squelette/> : <>
        <Champ label="Moyen"><select value={canal} onChange={e=>{choisir(e.target.value); paginer(1);}}>
          <option value="">Tous les refus</option>
          {moyens.map(c=><option key={c} value={c}>{libelle('canal_opposition',c)}</option>)}
        </select></Champ>
        {!liste.length ? <Vide>Aucun refus en cours pour cette sélection.</Vide> : <>
          <div className="crm-table"><table><thead><tr>{['Pharmacie','Moyen','Date','Origine'].map(t=><th key={t}>{t}</th>)}</tr></thead>
            <tbody>{liste.slice((page-1)*100,page*100).map(l=><tr key={l.id+'-'+l.compte.id}>
              <td>{l.compte.id ? <a href={'#crm/compte/'+l.compte.id} onClick={e=>ouvrirFiche(e,l.compte.id)}>{l.compte.nom}</a> : 'Pharmacie non identifiée'}
                <br/><small>{[l.compte.ville,l.compte.cip].filter(Boolean).join(' · ')}</small></td>
              <td>{moyen(l)}</td><td>{dateFr(l.created_at)}</td><td>{origine(l)}</td>
            </tr>)}</tbody>
          </table></div>
          <Pagination page={page} limite={100} total={liste.length} changer={paginer}/>
        </>}
      </>}
  </section>;
}

export function Vue({ appel, revision, etat, peut, enregistrer, recharger, busy, message }) {
  const [confirmation,confirmer] = useState(false);
  if (etat.chargement) return <Squelette/>;
  if (etat.erreur) return <Vide action={recharger} libelle="Réessayer">{etat.erreur}</Vide>;
  if (etat.schema === false) return <Vide>Script SQL non joué : le CRM fonctionne comme avant.</Vide>;
  const { canaux, email, opposition, reglages, version } = etat;
  if (!canaux?.length) return <Vide action={recharger} libelle="Actualiser">Aucun canal disponible.</Vide>;
  const manque = !email.ouvert && (!reglages?.email?.expediteur?.trim() || email.conditions.some(x => !x.ok && x.code !== 'reglage'));
  const erreur = message?.replace(/^Conditions manquantes : (.+)$/, (_,liste) =>
    'Conditions manquantes : '+liste.split(/,\s*/).map(code => libelle('condition_email',code)).join(' · '));
  const verrou = email.ouvert ? 'fermer':'ouvrir';
  const action = email.ouvert ? 'Fermer le canal':'Ouvrir le canal';
  const regler = (cle,valeur) => enregistrer('canaux.regler',{cle,valeur},{version});
  return <section className="crm-communication">
    <div className="crm-actions"><h2>Canaux</h2><Aide ecran="canaux"/></div><p>WhatsApp : vous envoyez, le CRM prépare.</p>
    {message && (message === 'Enregistré.' ? <Ephemere message={message} ton="ok"/> : <p className="crm-erreur" role="alert">{erreur}</p>)}
    <div className="crm-cartes">{canaux.map(c => <article key={c.code}>
      <Pastille ton={c.pret ? 'ok':'attention'}>{c.pret ? 'Prêt':'Non prêt'}</Pastille>
      <h3>{c.libelle}</h3><p>{c.portee} pharmacies joignables</p>
      <small>{c.code === 'email' ? 'Envoi sur confirmation de la direction' : c.code === 'site' ? 'Mise en ligne vérifiée par le CRM' : libelle('mode_canal',c.mode)}</small>
      {c.raisons.map(k => <p key={k}>{libelle('raison_canal',k)} · {libelle('qui',personne[k] || 'admin')}</p>)}
      {peut('canaux','enregistrer') && <Canal canal={c} {...{enregistrer,busy}}/>}
    </article>)}</div>
    {peut('canaux','enregistrer') && <Canal key={canaux.length} {...{enregistrer,busy}}/>}
    <h2>Envoi par e-mail · {email.ouvert ? 'ouvert':'fermé'}</h2>
    {email.conditions.map(x => <p key={x.code}><Pastille ton={x.ok ? 'ok':'attention'}>{x.ok ? 'Prêt':'À faire'}</Pastille> {libelle('condition_email',x.code)} · {libelle('qui',x.qui)}</p>)}
    {manque && peut('canaux',verrou) && <p>Réunissez d'abord les conditions ci-dessus.</p>}
    {peut('canaux',verrou) && <button disabled={busy || manque} className="crm-btn-secondaire" onClick={() => confirmer(true)}>{action}</button>}
    {confirmation && !manque && <Confirmation titre={action} action={action} texte={email.ouvert ? 'Les envois en cours seront interrompus au prochain contrôle.' : 'Chaque e-mail devra être validé et son envoi confirmé.'}
      annuler={() => confirmer(false)} confirmer={() => {confirmer(false); enregistrer('canaux.'+verrou,undefined,{version});}}/>}
    <h3>Oppositions par lien</h3>
    <p>Une opposition prend effet immédiatement pour l’e-mail, WhatsApp et le téléphone. Pour une notification déjà programmée aujourd’hui, elle prend effet au plus tard demain.</p>
    <p>{opposition.par_lien_30j} oppositions reçues sur 30 jours.</p>
    {Object.entries({secret:'Secret présent',ancien:'Ancien secret présent'}).map(([k,texte]) =>
      <p key={k}>{texte} · {opposition[k] ? 'Oui':'Non'}</p>)}
    <p>Essai du lien : {opposition.essai ? 'réussi':'échoué'}</p>
    {appel && peut('oppositions','lister') && <RefusEnCours appel={appel} revision={revision}/>}
    {reglages && peut('canaux','regler') && <Reglages {...{reglages,regler,busy,canaux}}/>}
  </section>;
}

export default function ReglagesCommunication({ appel, peut }) {
  const ecriture = useEcriture(appel);
  const lecture = useDonnees(appel,[],ecriture.revision,['canaux.etat']);
  return <Vue appel={appel} {...ecriture} peut={peut} etat={lecture.donnees?.['canaux.etat'] || lecture}/>;
}
