import { useState } from 'react';
import { Aide, Champ, Confirmation, Pastille, Vide, useLecture } from './ui';
import { useEcriture } from './donnees';
import { jourMois } from './client';
import { libelleMois } from './logique';
import { libelle } from './lexique';
import { Lecture, texte } from './Objectifs';
import './objectifs.css';

const instant = date => date && new Date(date).toLocaleString('fr-FR',{
  timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',
});
const duree = ms => ms == null ? '—' : ms < 1000 ? ms+' ms' : (ms/1000).toLocaleString('fr-FR')+' s';

function Passage({ dernier:p, alerte }) {
  const signalements = new Set([alerte?.code,...(p?.signalements || [])].filter(Boolean));
  return <section><h3>Dernier passage</h3>
    {[...signalements].map(code => <p key={code}><Pastille ton={code === alerte?.code && alerte.niveau === 'rouge' ? 'danger' : 'attention'}>
      {libelle('signalement',code)}</Pastille></p>)}
    {p && <>
      <div className="crm-actions"><strong>{libelle('mode_passage',p.mode)}</strong>
        <Pastille ton={({termine:'ok',en_cours:'info',echec:'danger',abandonne:'attention'})[p.statut]}>
          {libelle('statut_passage',p.statut)}</Pastille>
        <span>{instant(p.debut)}{p.fin && ' – '+instant(p.fin)}</span>
      </div>
      {p.erreur_code && <p className="crm-erreur">{libelle('erreur_passage',p.erreur_code)}</p>}
      {p.etapes?.map((e,i) => <div className="crm-obj-ligne" key={i}>
        <strong>{libelle('etape_moteur',e.etape)}</strong>
        <span>{libelle('statut_etape',e.statut)}{e.code && ' · '+libelle('erreur_passage',e.code)}</span>
        <span>{duree(e.duree_ms)}</span>
      </div>)}
    </>}
  </section>;
}

function Calculs({ calculs }) {
  const essai = calculs.find(c => c.nom === 'risque')?.essai;
  return <section><h3>Ce que le calcul repère</h3>
    {essai && essai.positifs >= 10 ?
      <p>Sur les {essai.periodes} derniers mois d'essai, {essai.positifs} pharmacies ont été dans ce cas ; le calcul en avait signalé {essai.reperes_modele} à l'avance, une règle simple {essai.reperes_regle}.</p>
      : <p>Pas encore assez de recul pour comparer les résultats.</p>}
    <div className="crm-obj-grille">{calculs.map(c => {
      const mesurable = c.essai && c.essai.positifs >= 10;
      const vide = !c.fiable && ['gestes','retours','activation','gains'].includes(c.nom);
      return <article key={c.nom}>
        <h4>{libelle('calcul',c.nom)}</h4>
        {vide ? <Pastille ton="neutre">Pas encore de données</Pastille> :
          <Pastille ton={c.fiable ? 'ok' : 'attention'}>{c.fiable ? 'Calcul fiable' : 'Calcul non fiable'}</Pastille>}
        <span> · {c.fige ? 'Figé' : 'Non figé'}</span>
        {c.conserve ? <p>Calcul du {jourMois(c.entraine_le)} conservé.</p> : <>
          {!c.fiable && !vide && <p>Règle simple appliquée.</p>}
          {c.entraine_le && <p>Mis à jour le {jourMois(c.entraine_le)}</p>}
        </>}
        {mesurable && <small>Fait mieux que la règle simple en tête de liste : {c.essai.reperes_modele > c.essai.reperes_regle ? 'oui' : 'non'}.</small>}
      </article>;
    })}</div>
  </section>;
}

function Historique({ reprise:r, series, memoire }) {
  const liste = [...(series?.mois || [])].sort((a,b) => b.mois.localeCompare(a.mois));
  return <section><h3>Historique des ventes</h3>
    {r && (r.terminee ? <p>Historique chargé.</p> : <>
      <p>{r.bloquee ? "Chargement de l'historique bloqué" : 'Historique en cours de chargement'} : {r.fenetres_faites} fenêtres sur {r.total}.</p>
      <progress aria-label="Historique chargé" max={r.total} value={r.fenetres_faites} />
      {r.derniere_avancee && <p>Dernière avancée le {instant(r.derniere_avancee)}</p>}
    </>)}
    {series?.dernier_jour_complet && <p>Ventes complètes jusqu'au {jourMois(series.dernier_jour_complet)}</p>}
    {memoire != null && <p>Mémoire utilisée · {memoire.toLocaleString('fr-FR')} Mo</p>}
    {!!liste.length &&
      <details><summary>{liste.length} mois · Voir les tailles</summary>
        {liste.map(m => <div key={m.mois} className="crm-obj-ligne">
          <strong>{libelleMois(m.mois).complet}</strong>
          {m.lignes != null && <span>{m.lignes.toLocaleString('fr-FR')} lignes</span>}
          {m.octets != null && <span>{m.octets.toLocaleString('fr-FR')} octets</span>}
        </div>)}</details>}
  </section>;
}

function Commandes({ peut, d, version, ecriture, erreurVersion }) {
  const [dialogue, demander] = useState(null), [saisie, saisir] = useState(''), [bilan, afficher] = useState('');
  const { busy, enregistrer, message, recharger } = ecriture;
  const bascule = d.suspendu ? 'reprendre' : 'suspendre';
  const relance = d.alerte?.code === 'reprise_interrompue' || d.reprise?.bloquee;
  const fermer = () => { demander(null); saisir(''); };
  async function lancer(verbe, donnees) {
    fermer(); afficher('');
    const r = await enregistrer('intelligence.'+verbe,donnees,donnees ? undefined : {version});
    if (r?.demande) afficher('Demande reçue. Actualisez pour suivre le passage.');
    if (r?.suspendu) afficher(`Tout est suspendu. Annonces annulées : ${r.annonces_annulees}.`);
  }
  return <>
    <div className="crm-actions">
      <button onClick={recharger} disabled={busy}>Actualiser</button>
      {peut('intelligence','lancer') && <button className="crm-btn-principal" disabled={busy} onClick={() => lancer('lancer',{})}>Recalculer</button>}
      {peut('intelligence','reprise') && <>
        <button className="crm-btn-secondaire" disabled={busy} onClick={() => lancer('reprise',{})}>Reprise de l'historique</button>
        {relance && <button disabled={busy} onClick={() => lancer('reprise',{})}>Relancer</button>}
      </>}
      {peut('intelligence',bascule) && <button className={d.suspendu ? 'crm-btn-principal' : 'crm-btn-danger'}
        disabled={busy || version == null} onClick={() => demander(bascule)}>{d.suspendu ? 'Reprendre' : 'Tout suspendre'}</button>}
    </div>
    {erreurVersion && <p role="alert">{texte(erreurVersion)}</p>}
    {(bilan || message) && <p role="status">{texte(bilan || message)}</p>}
    {peut('intelligence','reprise') && <details><summary>Tout refaire</summary>
      <p>Le chargement de l'historique repartira de zéro.</p>
      <Champ label="Saisissez TOUT REFAIRE" value={saisie} onChange={e => saisir(e.target.value)} />
      <button className="crm-btn-danger" disabled={busy || saisie !== 'TOUT REFAIRE'} onClick={() => demander('tout')}>Tout refaire</button>
    </details>}
    {dialogue && <Confirmation danger={dialogue !== 'reprendre'} annuler={fermer}
      titre={dialogue === 'tout' ? "Recharger tout l'historique ?" : dialogue === 'suspendre' ? 'Tout suspendre ?' : 'Reprendre ?'}
      texte={dialogue === 'tout' ? 'La progression actuelle sera effacée.' : dialogue === 'suspendre'
        ? 'Les plans seront à l’arrêt. Les notifications programmées par le CRM seront annulées.'
        : 'La suspension sera levée. Les annonces annulées resteront annulées.'}
      action={dialogue === 'tout' ? 'Tout refaire' : dialogue === 'suspendre' ? 'Tout suspendre' : 'Reprendre'}
      confirmer={() => dialogue === 'tout' ? lancer('reprise',{tout_refaire:true,confirmation:saisie}) : lancer(dialogue)} />}
  </>;
}

export function Vue({ etat, peut, ecriture={}, version, erreurVersion }) {
  const d = etat.donnees;
  return <Lecture etat={etat} recharger={ecriture.recharger}>
    <div className="crm-obj"><h2>État du calcul <Aide ecran="calcul" /></h2>
      {d?.donnees_du && <small>données du {jourMois(d.donnees_du)}</small>}
      {d?.suspendu && <Pastille ton="attention">Tout est suspendu.</Pastille>}
      {d?.en_cours && <p>{libelle('mode_passage',d.en_cours.mode)} en cours depuis le {instant(d.en_cours.debut)}</p>}
      {!d?.dernier && !d?.donnees_du && <Vide>Le calcul n'a pas encore tourné.</Vide>}
      {d && <>
        <Commandes {...{peut,d,ecriture,version,erreurVersion}} />
        {(d.dernier || d.alerte) && <Passage dernier={d.dernier} alerte={d.alerte} />}
        <Historique reprise={d.reprise} series={d.series} memoire={d.memoire_mo} />
        <Calculs calculs={d.modeles || []} />
      </>}
    </div>
  </Lecture>;
}

function AvecVersion(props) {
  const r = useLecture(props.appel,'reglages.lire',{},props.ecriture.revision);
  return <Vue {...props} version={r.erreur ? null : r.donnees?.version} erreurVersion={r.erreur || (!r.chargement && !r.donnees && 'Enregistrez les réglages généraux pour pouvoir suspendre ou reprendre.')} />;
}

export default function ReglagesCalcul({ appel, peut }) {
  const ecriture = useEcriture(appel);
  const etat = useLecture(appel,'intelligence.etat',{},ecriture.revision);
  const Contenu = peut('reglages','lire') && etat.donnees?.schema ? AvecVersion : Vue;
  return <Contenu {...{appel,peut,etat,ecriture}} />;
}
