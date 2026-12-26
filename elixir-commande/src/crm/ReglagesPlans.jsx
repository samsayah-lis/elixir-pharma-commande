import { useCallback, useState } from 'react';
import { Aide, Champ, ChoixPersonne, Confirmation, Etat, Pastille, Personne, Vide, useLecture } from './ui';
import { useDonnees, useEcriture } from './donnees';
import { jourMois } from './client';
import './plans.css';

// plans.lister ne reçoit pas les paramètres de tri de lireToutes.
export function useInscriptions(appel, revision, filtres = {}) {
  const lire = useCallback(async (action, params) => {
    const lignes = [];
    for (let page = 1; ; page++) {
      const { donnees:d } = await appel(action, { filtres:{ ...params.filtres, page, limite:100 } });
      lignes.push(...d.lignes);
      if (!d.lignes.length || lignes.length >= d.total) return { donnees:lignes };
    }
  }, [appel]);
  return useLecture(lire,'plans.lister',{ filtres },revision);
}

export async function transferer(enregistrer, donnees, afficher) {
  let resultat;
  do {
    resultat = await enregistrer('plans.transferer',donnees);
    if (!resultat) return;
    afficher(resultat.restantes);
  } while (resultat.restantes > 0);
}

export async function replanifier(enregistrer, email) {
  let total = 0, fin = '', resultat;
  try {
    do {
      resultat = await enregistrer('plans.replanifier',{ email },null,{ relire:false });
      total += resultat.replanifiees;
      if (resultat.jusqu_au > fin) fin = resultat.jusqu_au;
    } while (resultat.restantes > 0);
  } catch (e) {
    return total + (total > 1 ? ' actions replanifiées' : ' action replanifiée') +
      ', puis arrêt : ' + e.message.replace(/\.$/,'') + '. Cliquez de nouveau pour continuer.';
  }
  if (!total) return 'Aucune action à replanifier.';
  return total + (total === 1 ? ' action replanifiée' : ' actions replanifiées') + ", jusqu'au " + fin.split('-').reverse().join('/') + '.';
}

export default function ReglagesPlans({ appel, peut, naviguer }) {
  const [bilan, annoncer] = useState('');
  const ecriture = useEcriture(appel);
  const calcul = useLecture(appel,'intelligence.etat',{},ecriture.revision);
  return <>
    {bilan && <p role="status">{bilan}</p>}
    {calcul.donnees?.schema ? <Repartition {...{appel, peut, naviguer, ecriture, annoncer}} calcul={calcul.donnees} /> :
      <Vue etat={calcul} {...{peut,naviguer,ecriture}} />}
  </>;
}

function Repartition({ appel, ecriture, calcul, ...props }) {
  const etat = useDonnees(appel,['equipe'],ecriture.revision,['plans.synthese']);
  const inscriptions = useInscriptions(appel,ecriture.revision);
  if (!inscriptions.donnees || inscriptions.erreur) return <Vue {...props} {...{ecriture,calcul}}
    etat={{erreur:inscriptions.erreur,chargement:!inscriptions.erreur}} />;
  return <Vue {...props} {...{etat,ecriture,calcul}} inscriptions={inscriptions.donnees} />;
}

function Membre({ membre, equipe, charge, attente, peut, ecriture, reste, annoncer }) {
  const [vers, choisir] = useState('');
  const [restantes, afficher] = useState(reste);
  const [demande, confirmer] = useState(null);
  const destinations = equipe.filter(m => m.email !== membre.email && m.actif && m.role !== 'lecture' && m.capacite_jour > 0);
  const [transfert, occuper] = useState(false);
  const busy = ecriture.busy || transfert;
  function enregistrer(e) {
    e.preventDefault();
    const champs = new FormData(e.currentTarget);
    const capacite = champs.get('capacite');
    const donnees = { capacite_jour:capacite === '' ? null : Number(capacite),
      territoires:champs.get('territoires').split(',').map(t => t.trim().toUpperCase()).filter(Boolean) };
    confirmer({ titre:'Enregistrer la répartition', texte:'Appliquer ces changements aux prochaines actions ?',
      executer:() => ecriture.enregistrer('equipe.enregistrer',donnees,membre) });
  }
  async function replacer() {
    occuper(true);
    annoncer('');
    try { annoncer(await replanifier(ecriture.enregistrer,membre.email)); }
    finally { occuper(false); ecriture.recharger(); }
  }
  async function lancer() {
    occuper(true);
    afficher(null);
    try { await transferer(ecriture.enregistrer,{ de:membre.email, vers },afficher); }
    finally { occuper(false); }
  }
  return <article className="crm-form">
    <h3><Personne email={membre.email} membres={equipe} /> {!membre.actif && <Pastille>Inactif</Pastille>}</h3>
    <Pastille ton={membre.capacite_jour ? 'info' : 'attention'}>{attente} {attente > 1 ? 'actions attendent' : 'action attend'}{!membre.capacite_jour && ' : capacité non réglée'}</Pastille>
    {peut('equipe','enregistrer') && <form className="crm-actions" onSubmit={enregistrer} key={membre.version}>
      <Champ label="Capacité par jour" name="capacite" type="number" min="0" max="99" defaultValue={membre.capacite_jour ?? ''} />
      <Champ label="Départements séparés par des virgules" name="territoires" defaultValue={membre.territoires?.join(', ')} />
      <button disabled={busy}>Enregistrer</button>
    </form>}
    {charge?.jours.length > 0 && <div className="crm-table"><table>
      <thead><tr><th>Actions</th>{charge.jours.map(j => <th key={j.jour}>{jourMois(j.jour)}</th>)}</tr></thead>
      <tbody>{['prevues','faites'].map(c => <tr key={c}><th>{c === 'prevues' ? 'Prévues' : 'Faites'}</th>
        {charge.jours.map(j => <td key={j.jour}>{j[c]}</td>)}</tr>)}</tbody>
    </table></div>}
    {peut('plans','replanifier') && membre.role !== 'lecture' && charge?.a_replanifier > 0 && <button disabled={busy} onClick={() => confirmer({
      titre:'Replanifier les actions', executer:replacer,
      texte:"Les actions en retard seront replacées à partir d'aujourd'hui, les plus anciennes d'abord. D'autres actions peuvent glisser. Les rappels convenus à venir gardent leur date.",
    })}>Replanifier {charge.a_replanifier} {charge.a_replanifier === 1 ? 'action' : 'actions'}</button>}
    {peut('plans','transferer') && destinations.length > 0 && <div className="crm-actions">
      <Champ label="Transférer toutes les inscriptions actives à">
        <ChoixPersonne membres={destinations} value={vers} onChange={choisir} />
      </Champ>
      <button disabled={!destinations.some(m => m.email === vers) || busy} onClick={() => confirmer({ titre:'Transférer les inscriptions', executer:lancer,
        texte:<>Confier aussi les activités ouvertes à <Personne email={vers} membres={equipe} /> ?</> })}>Transférer</button>
    </div>}
    {restantes != null && <span role="status">{restantes} {restantes > 1 ? 'inscriptions restantes' : 'inscription restante'}</span>}
    {demande && <Confirmation titre={demande.titre} texte={demande.texte} action="Confirmer"
      confirmer={() => { confirmer(null); demande.executer(); }} annuler={() => confirmer(null)} />}
  </article>;
}

export function Vue({ etat, calcul = etat.donnees, peut, naviguer, inscriptions = [], ecriture = {}, reste, annoncer }) {
  if (etat.chargement || etat.erreur) return <><Etat etat={etat} />{etat.erreur && <button onClick={ecriture.recharger}>Réessayer</button>}</>;
  if (calcul.schema === false) return <Vide>Script SQL non joué : le CRM fonctionne comme avant.</Vide>;
  const { equipe, 'plans.synthese':synthese } = etat.donnees;
  return <section className="crm-plans">
    <h2>Répartition <Aide ecran="repartition" /></h2>
    <p>Indiquez ce que vous pouvez vraiment tenir : 4 ou 5 actions par jour si ce n'est qu'une partie de votre travail, 8 si c'est l'essentiel. La capacité couvre tous les plans et les appels de promotion.</p>
    {calcul.donnees_du ? <small>Charge sur 10 jours ouvrés · données du {jourMois(calcul.donnees_du)}</small> :
      <p>Le calcul n'a pas encore tourné.</p>}
    {ecriture.message && <p role="status">{ecriture.message}</p>}
    {!equipe.length && <Vide action={() => naviguer('Équipe')} libelle="Voir l’équipe">Ajoutez une personne pour répartir les actions.</Vide>}
    {equipe.map(membre => {
      const charge = synthese.charge.find(c => c.email === membre.email);
      const attente = inscriptions.filter(l => l.assigne_email === membre.email && !l.temoin &&
        (l.statut === 'en_attente' || l.statut === 'en_cours' && !l.echeance && l.rang < l.etapes_total)).length;
      return <Membre key={membre.id} {...{membre,equipe,charge,attente,peut,ecriture,reste,annoncer}} />;
    })}
    <button onClick={() => naviguer("Plans d'action")}>Voir les plans</button>
  </section>;
}
