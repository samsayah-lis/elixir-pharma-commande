import { useCallback, useRef, useState } from 'react';
import { Aide, Champ, ChoixPersonne, Confirmation, Etat, Onglets, Pagination, Pastille, Personne, Squelette, Vide, euros, useLecture } from './ui';
import { useDonnees, useEcriture } from './donnees';
import { dateFr, jourMois, lireToutes } from './client';
import { LEXIQUE, libelle } from './lexique';
import { useInscriptions } from './ReglagesPlans';
import PanneauAction, { echeanceParis } from './PanneauAction';
import './plans.css';

const somme = valeurs => valeurs.reduce((s,n) => s + (n || 0),0);
const jourParis = d => new Date(d).toLocaleDateString('sv-SE',{ timeZone:'Europe/Paris' });
const ouverte = l => ['en_attente','en_cours','en_pause'].includes(l.statut);
const attente = l => l.statut === 'en_attente' || l.statut === 'en_cours' && !l.temoin && !l.echeance && l.rang < l.etapes_total;
const reglage = {
  taille_max:'Inscriptions actives au maximum', repos_jours:'Repos entre deux inscriptions (jours)',
  duree_max_jours:'Durée maximale (jours)', enjeu_visite:'Enjeu minimal pour une visite (€)',
  horizon_planification:'Planification (jours ouvrés)', reussite_jours:'Délai de réussite (jours)',
};
const types = Object.keys(LEXIQUE.type_etape);
const natures = ['suivi','offre'];
const conditions = [null,'enjeu_visite','score_faible'];
const exemples = { pharmacie:'Pharmacie fictive 01', contact:'Madame, Monsieur', commercial:'Camille',
  jours:'12', expediteur:'Camille, nom de l’entreprise', produits:'Produits à proposer', ecarts:'Écarts à discuter', raisons:'Raisons de l’appel' };
const apercuTexte = texte => texte.replace(/\{(\w+)\}/g,(mot,cle) => Object.hasOwn(exemples,cle) ? exemples[cle] : mot);

function Etape({ etape:e, index, taille, modifier, deplacer, supprimer, calendaire }) {
  const champ = cle => ({ value:e[cle], onChange:event => modifier({ [cle]:event.target.value }) });
  return <fieldset className="crm-form">
    <legend>Étape {index + 1}</legend>
    <div className="crm-grille">
      <Champ label="Titre" required maxLength={120} {...champ('titre')} />
      <Champ label={calendaire ? 'Délai (jours calendaires)' : 'Délai (jours ouvrés)'} type="number" min="0" max="60" required
        value={e.delai} onChange={event => modifier({ delai:event.target.value })} />
      <Champ label="Type"><select value={types.indexOf(e.type)} onChange={event => {
        const type = types[event.target.value];
        modifier({type, objet:['email','whatsapp'].includes(type) ? e.objet : ''});
      }}>
        {types.map((t,i) => <option key={t} value={i}>{libelle('type_etape',t)}</option>)}
      </select></Champ>
      <Champ label="Nature"><select value={natures.indexOf(e.nature)} onChange={event => modifier({nature:natures[event.target.value]})}>
        {natures.map((n,i) => <option key={n} value={i}>{libelle('terme','nature_' + n)}</option>)}
      </select></Champ>
      <Champ label="Condition"><select value={conditions.indexOf(e.condition)} onChange={event => modifier({condition:conditions[event.target.value]})}>
        <option value="0">Toujours</option><option value="1">Seuil de visite atteint</option>
        <option value="2">Démarrage sous la médiane</option>
      </select></Champ>
    </div>
    <Champ label="Guide" ><textarea maxLength={4000} {...champ('script')} /></Champ>
    {e.type === 'email' && <Champ label="Objet" maxLength={120} {...champ('objet')} />}
    {e.type === 'whatsapp' && <Champ label="Objet, si le message part par e-mail faute de WhatsApp" maxLength={120} {...champ('objet')} />}
    <Champ label="Message"><textarea maxLength={1500} {...champ('message')} /></Champ>
    <details><summary>Aperçu des variables</summary>
      <p>{'{pharmacie}, {contact}, {commercial}, {jours}, {expediteur}'}</p>
      <p>Pour le guide uniquement · {'{produits}, {ecarts}, {raisons}'}</p>
      <p className="crm-notes">{apercuTexte([e.script,e.objet,e.message].filter(Boolean).join('\n'))}</p>
    </details>
    <div className="crm-actions">
      <button type="button" disabled={!index} onClick={() => deplacer(-1)}>Monter</button>
      <button type="button" disabled={index === taille - 1} onClick={() => deplacer(1)}>Descendre</button>
      <button type="button" onClick={supprimer}>Supprimer cette étape</button>
    </div>
  </fieldset>;
}

const avertissementObservation = 'Ce motif est en observation : seules les pharmacies que vous inscrivez ici seront appelées.';
const observe = (plan,motif) => plan.reglages.observation?.includes(motif);
const motifsDisponibles = plan => Object.keys(plan.etapes).filter(m => plan.etapes[m].length);

function Editeur({ plan, membres, demander, busy, modifie, modifier }) {
  const [responsable, attribuer] = useState(plan.responsable_email || '');
  const [etapes, changer] = useState(plan.etapes);
  const [observation, observer] = useState(plan.reglages.observation || []);
  const [relus, relire] = useState(false);
  const [suiteModifiee, marquer] = useState(false);
  function definir(motif, suite) {
    modifier(true);
    marquer(true);
    changer({ ...etapes, [motif]:suite });
    relire(false);
  }
  function sauver(event) {
    event.preventDefault();
    const champs = new FormData(event.currentTarget);
    const reglages = { ...plan.reglages };
    if (observation.length) reglages.observation = observation;
    else delete reglages.observation;
    for (const cle of Object.keys(reglage)) {
      if (champs.get(cle)) reglages[cle] = Number(champs.get(cle));
      else if (cle === 'taille_max') delete reglages[cle]; // vide = sans limite (obligatoire pour le Développement : le serveur le refuse)
    }
    const donnees = { code:plan.code, nom:champs.get('nom'), ...(responsable && {responsable_email:responsable}), reglages, relus };
    if (suiteModifiee) donnees.etapes = Object.fromEntries(Object.entries(etapes).map(([m,suite]) =>
      [m,suite.map(e => ({ ...e, delai:Number(e.delai) }))]));
    demander('Enregistrer les réglages',relus ? 'Confirmer la relecture des textes et enregistrer ?' :
      'Appliquer les changements aux prochaines inscriptions ?', 'plans.enregistrer',donnees,plan);
  }
  return <form onSubmit={sauver} onChange={() => modifier(true)} className="crm-form">
    <div className="crm-grille">
      <Champ label="Nom du plan" name="nom" required maxLength={80} defaultValue={plan.nom} />
      <Champ label="Responsable"><ChoixPersonne membres={membres} value={responsable} onChange={attribuer} /></Champ>
    </div>
    <details><summary>Durées et limites</summary><div className="crm-grille">
      {Object.entries(reglage).map(([cle,label]) => (plan.reglages[cle] != null || cle === 'taille_max') &&
        <Champ key={cle} label={label} type="number" name={cle} min="0" required={cle !== 'taille_max' || plan.modele === 'developpement'}
          placeholder={cle === 'taille_max' && plan.modele !== 'developpement' ? 'Sans limite' : undefined} defaultValue={plan.reglages[cle] ?? ''} />)}
    </div></details>
    <h3>Étapes et textes à relire</h3>
    {plan.textes_relus_le && !suiteModifiee && <Pastille ton="ok">Relus le {jourMois(plan.textes_relus_le)} par <Personne email={plan.textes_relus_par} membres={membres} /></Pastille>}
    <p>Les inscriptions en cours gardent leurs étapes. Toute proposition de produit, de prix ou de réassort est une offre.</p>
    {Object.entries(etapes).map(([motif,suite]) => <details key={motif}>
      <summary>{libelle('motif',motif)} · {!suite.length || observation.includes(motif) ? 'en observation' : suite.length + (suite.length > 1 ? ' étapes' : ' étape')}</summary>
      {plan.modele !== 'libre' && <label><input type="checkbox" checked={!suite.length || observation.includes(motif)}
        disabled={!suite.length} onChange={e => observer(e.target.checked ? [...observation,motif] : observation.filter(m => m !== motif))} />
        En observation : repérer ces pharmacies sans les appeler</label>}
      {suite.map((etape,index) => <Etape key={etape.cle} {...{etape,index}} taille={suite.length} calendaire={motif === 'demarrage'}
        modifier={valeurs => definir(motif,suite.map(e => e === etape ? {...e,...valeurs} : e))}
        supprimer={() => definir(motif,suite.filter(e => e !== etape))}
        deplacer={sens => {
          const copie = [...suite];
          copie.splice(index,1);
          copie.splice(index + sens,0,etape);
          definir(motif,copie);
        }} />)}
      <button type="button" onClick={() => {
        let n = suite.length + 1;
        while (suite.some(e => e.cle === 'etape_' + n)) n++;
        definir(motif,[...suite,{ cle:'etape_' + n, type:'appel', nature:'suivi', delai:1, titre:'', script:'', objet:'', message:'', condition:null }]);
      }}>Ajouter une étape</button>
    </details>)}
    <p><label><input type="checkbox" checked={relus} onChange={e => relire(e.target.checked)}
      required={suiteModifiee && plan.etat !== 'preparation'} /> Marquer les textes comme relus</label></p>
    {modifie && <p>Enregistrez vos changements avant de continuer.</p>}
    <button disabled={busy || (!!plan.responsable_email && !responsable)} className="crm-btn-principal">Enregistrer les réglages</button>
  </form>;
}

export function Demarrage({ plan, membres, charge, calcul, demander, busy, choix = '', modifie }) {
  const [part, choisir] = useState(choix);
  const a = plan.apercu;
  const manques = [];
  if (!membres.some(m => m.actif && m.email === plan.responsable_email)) manques.push('Choisissez un responsable actif.');
  if (!plan.textes_relus_le) manques.push('Relisez les textes et marquez-les comme relus.');
  if (!charge.some(c => c.capacite_jour > 0 && membres.some(m => m.email === c.email && m.actif))) manques.push("Réglez d'abord la répartition.");
  if (!calcul.donnees_du) manques.push("Le calcul n'a pas encore tourné.");
  if (calcul.suspendu) manques.push('Reprenez le calcul.');
  if (part === '') manques.push('Choisissez la part du groupe de comparaison.');
  if (part > 0 && (a?.enjeu_temoins == null || a?.temoins_possibles == null)) manques.push("L'enjeu du groupe reste à calculer.");
  if (modifie) manques.push('Enregistrez les réglages modifiés.');
  const nombre = Math.round(a?.temoins_possibles * part / 100);
  const petit = part > 0 && nombre === 0;
  const phrase = petit ? 'Ce plan est trop petit pour un groupe de comparaison à ce pourcentage : aucune pharmacie ne sera mise de côté.' :
    nombre + (nombre > 1 ? ' pharmacies ne seront volontairement pas contactées' : ' pharmacie ne sera volontairement pas contactée') + ' pendant la période.';
  const enjeu = nombre > 0 && a?.enjeu_temoins != null ?
    'Enjeu mensuel des pharmacies qui ne seront pas appelées · ' + euros(a.enjeu_temoins * part / 100) : '';
  // Le démarrage ne lance aucun calcul (8.2) : la confirmation dit quand et combien, d'après l'aperçu.
  const total = a?.pharmacies ? Object.values(a.pharmacies).reduce((somme,n) => somme + n,0) : 0;
  const suite = plan.etat === 'en_pause' ? 'Les actions reprendront au prochain calcul de la nuit.'
    : (total ? `Au prochain calcul de la nuit, les pharmacies de l'aperçu (${total} aujourd'hui) entreront dans le plan ; ` : 'Les pharmacies entreront dans le plan au prochain calcul de la nuit ; ')
      + 'les premières actions apparaîtront le lendemain.';
  const confirmation = [part > 0 && phrase, enjeu && enjeu + '.', suite].filter(Boolean).join(' ');
  const action = plan.etat === 'en_pause' ? 'Relancer' : 'Démarrer';
  return <section className="crm-form">
    <Champ label="Groupe de comparaison"><select value={part} onChange={e => choisir(e.target.value)}>
      <option value="">Choisir une part</option>{[0,5,10,15,20].map(n => <option key={n} value={n}>{n} %</option>)}
    </select></Champ>
    {part !== '' && a?.temoins_possibles != null && <p>{phrase}</p>}
    <p>Sans groupe de comparaison, le gain affiché est une estimation avant / pendant, pas une preuve.</p>
    {enjeu && <p><strong>{enjeu}</strong></p>}
    {manques.length ? <><h3>Avant de démarrer</h3><ul>{manques.map(m => <li key={m}>{m}</li>)}</ul></> :
      <button disabled={busy} className="crm-btn-principal" onClick={() => demander(action,confirmation,
        'plans.demarrer',{ code:plan.code,temoin_pct:Number(part) },plan)}>{action}</button>}
  </section>;
}

function Reglages({ plan, naviguer, demander, busy, ...props }) {
  const [modifie, modifier] = useState(false);
  const actif = plan.etat === 'actif';
  const motifs = motifsDisponibles(plan).filter(m => !observe(plan,m));
  function dupliquer(event) {
    event.preventDefault();
    const champs = new FormData(event.currentTarget);
    demander('Dupliquer ce plan','Créer un plan libre en préparation ?', 'plans.dupliquer',
      { code:plan.code, motif:motifs[champs.get('motif')], nom:champs.get('nom'), nouveau_code:'libre_' + Date.now() });
  }
  return <details className="crm-plan-reglages" open={!actif}>
    <summary>{actif ? 'Réglages' : 'Préparer le démarrage'}</summary>
    <button onClick={() => naviguer('Réglages',null,'repartition')}>Répartition</button>
    {actif && <button disabled={busy} onClick={() => demander('Mettre en pause','Les actions ouvertes restent à terminer. Aucune nouvelle étape ne sera créée. Les pharmacies jamais contactées attendent la relance, sauf celles qui recommandent d\'elles-mêmes. Celles déjà contactées restent jugées à leur date.',
      'plans.mettre_en_pause',{code:plan.code},plan)}>Mettre en pause</button>}
    <Editeur {...{plan,demander,busy,modifie,modifier}} membres={props.membres} />
    {!actif && <Demarrage {...props} {...{plan,demander,busy,modifie}} />}
    <details><summary>Dupliquer ce plan</summary>
      <form className="crm-actions" onSubmit={dupliquer}>
        <Champ label="Séquence à copier"><select name="motif" required>
          {motifs.map((m,i) => <option key={m} value={i}>{libelle('motif',m)}</option>)}
        </select></Champ>
        <Champ label="Nom du nouveau plan" name="nom" required maxLength={80} />
        <button disabled={busy || !motifs.length}>Dupliquer ce plan</button>
      </form>
    </details>
  </details>;
}

function replisPlan(replis = [], etapes = {}) {
  const offres = Object.values(etapes).flat().filter(e => e.nature === 'offre');
  return replis.flatMap(raison => {
    if (typeof raison !== 'string') return [raison];
    const de = raison === 'whatsapp_non_pret' ? 'whatsapp' : 'email';
    if (!offres.some(e => e.type === de)) return [];
    return [{ de, vers:replis.includes('verrou_ferme') ? 'appel' : 'email', raison }];
  });
}

function Apercu({ plan, etapes, membres, naviguer, peut }) {
  const replis = replisPlan(plan.replis,etapes);
  const a = plan.apercu;
  return <>
    {a && <details key={plan.code} open={plan.etat === 'preparation'}>
      <summary>Aperçu · calculé le {jourMois(a.calcule_le)}</summary>
      <div className="crm-table"><table>
        <thead><tr><th>Motif</th><th>Pharmacies</th><th>Enjeu mensuel</th><th>Comptes à créer</th></tr></thead>
        <tbody>{Object.entries(a.pharmacies).map(([m,n]) => <tr key={m}><td>{libelle('motif',m)}</td>
          <td>{n}</td><td>{euros(a.enjeu[m])}</td><td>{a.sans_compte[m] || 0}</td></tr>)}</tbody>
      </table></div>
      {Object.entries(a.en_observation || {}).map(([m,n]) =>
        <p key={m}>{libelle('motif',m)} · {n} en observation : {n > 1 ? 'repérées' : 'repérée'}, sans action.</p>)}
      {Object.keys(a.en_observation || {}).length > 0 && <p>Une pharmacie déjà suivie n’est jamais comptée en observation.</p>}
      {a.charge.filter(c => c.email).map(c => <p key={c.email}><Personne email={c.email} membres={membres} /> · {c.actions} {c.actions > 1 ? 'actions' : 'action'} · {c.par_jour ? c.par_jour + ' par jour' : 'capacité non réglée'}</p>)}
      {a.jours_pour_ecouler == null ? <p>Durée inconnue : choisissez un responsable et réglez la répartition ; le délai sera calculé cette nuit.</p> : <p>Toutes les étapes, autres plans actifs compris · {a.jours_pour_ecouler} {a.jours_pour_ecouler > 1 ? 'jours ouvrés' : 'jour ouvré'}, sans compter les nouvelles pharmacies.</p>}
    </details>}
    {replis.length > 0 && <div className="crm-plan-message">
      {replis.map(({de,vers,raison}) => <p key={de}>Les offres par {de === 'whatsapp' ? 'WhatsApp' : 'e-mail'} de ce plan partiront {vers === 'email' ? 'par e-mail' : 'en appel'} : {libelle('raison_repli',raison)}.</p>)}
      {peut('reglages','lire') && <button onClick={() => naviguer('Réglages',null,'canaux')}>Canaux</button>}
    </div>}
  </>;
}

function Inscrire({ appel, plan, demander, busy }) {
  const motifs = motifsDisponibles(plan);
  const [indice, changerMotif] = useState(0);
  const [recherche, chercher] = useState('');
  const [selection, choisir] = useState([]);
  const etat = useLecture(appel,'comptes.lister',{ filtres:{ tri:'nom',sens:'asc',limite:25,...(recherche.trim() ? {recherche:recherche.trim()} : {}) } });
  return <form className="crm-form" onSubmit={e => {
    e.preventDefault();
    demander('Inscrire les pharmacies', 'Inscrire ' + selection.length + (selection.length > 1 ? ' pharmacies' : ' pharmacie') + ' à ce plan ?', 'plans.inscrire',
      { code:plan.code, comptes:selection.map(c => c.id), motif:motifs[new FormData(e.currentTarget).get('motif')] },null,selection);
  }}>
    <Champ label="Motif"><select name="motif" required value={indice} onChange={e => changerMotif(Number(e.target.value))}>
      {motifs.map((m,i) => <option key={m} value={i}>{libelle('motif',m)}{observe(plan,m) && ' (en observation)'}</option>)}
    </select></Champ>
    {observe(plan,motifs[indice]) && <p>{avertissementObservation}</p>}
    <Champ label="Rechercher une pharmacie" type="search" maxLength={100} value={recherche} onChange={e => chercher(e.target.value)} />
    <Etat etat={etat} />
    <div className="crm-plan-selection">
      {[...new Map([...selection,...(etat.donnees?.lignes || [])].map(c => [c.id,c])).values()].map(c => {
        const coche = selection.some(s => s.id === c.id);
        return <label key={c.id}><input type="checkbox" checked={coche} disabled={!coche && selection.length >= 100}
          onChange={() => choisir(coche ? selection.filter(s => s.id !== c.id) : [...selection,c])} /> {c.nom} · {c.ville}</label>;
      })}
    </div>
    <button disabled={busy || !selection.length || !motifs.length}>Inscrire ({selection.length} sur 100)</button>
  </form>;
}

const arrondi = n => n == null ? '—' : Math.round(n);
const ecart = m => m.ecart == null ? '—' : arrondi(m.ecart) + ' (± ' + arrondi(m.fourchette) + ')';
const pourcent = n => Math.round(n * 100) + ' %';
const points = n => n == null ? '—' : Math.round(n * 100) + (Math.abs(Math.round(n * 100)) > 1 ? ' points' : ' point');

function Comparaison({ comparaison:c, sans_contact }) {
  return <section className="crm-plan-message">
    <h3>Groupe de comparaison · 90 derniers jours</h3>
    <p>Pharmacies suivies · {pourcent(c.traitees.taux)} sur {c.traitees.nombre} · Témoins · {pourcent(c.temoins.taux)} sur {c.temoins.nombre}</p>
    <p>Différence · {points(c.difference)} · Intervalle à 90 % de {Math.round(c.bas * 100)} à {points(c.haut)}
      {c.non_concluant && ' · non concluant'}{c.indicatif && ' · indicatif'}</p>
    {sans_contact > 0 && sans_contact >= c.traitees.nombre / 10 &&
      <p>Comparaison non concluante : {sans_contact} {sans_contact > 1 ? 'suivis fermés' : 'suivi fermé'} avant toute action.</p>}
    <p>Les témoins ont vu les canaux de groupe (menu du site, groupe WhatsApp, dépliant).</p>
  </section>;
}

function SansContact({ nombre }) {
  if (!nombre) return null;
  return <p>{nombre} {nombre === 1 ? 'suivi fermé avant toute action : non compté' : 'suivis fermés avant toute action : non comptés'} dans le bilan.</p>;
}

function Gestes({ plan }) {
  const motifs = Object.entries(plan.par_motif || {}).filter(([,m]) => m.nombre || m.sans_contact);
  const contacts = Object.entries(plan.gestes?.premier_contact || {}).filter(([,m]) => m.nombre);
  const canaux = Object.entries(plan.gestes?.canaux || {}).filter(([,m]) => m.nombre);
  if (!motifs.length && !contacts.length && !canaux.length) return <Vide>Aucun geste terminé sur les 90 derniers jours.</Vide>;
  return <>
    <h3>Tout le plan · 90 derniers jours</h3>
    {!!motifs.length && <div className="crm-table"><table>
      <thead><tr><th>Motif</th><th>Nombre</th><th>Réussites observées</th><th>Attendues sans action</th><th>Écart</th></tr></thead>
      <tbody>{motifs.map(([motif,m]) => <tr key={motif}>
        <td>{libelle('motif',motif)}{m.hypothese && ' · hypothèse de départ'}<SansContact nombre={m.sans_contact} /></td><td>{m.nombre}</td>
        <td>{m.observees}</td><td>{arrondi(m.attendu)}</td><td>{ecart(m)}</td>
      </tr>)}</tbody>
    </table></div>}
    {(contacts.length > 0 || canaux.length > 0) && <div className="crm-table"><table>
      <thead><tr><th>Geste</th><th>Nombre</th><th>Taux observé</th><th>Écart net</th></tr></thead>
      <tbody>
        {contacts.map(([code,m]) => <tr key={code}><td>Premier contact · {code === 'joint' ? 'joint' : 'non joint'}</td>
          <td>{m.nombre}</td><td>{pourcent(m.observees / m.nombre)}{m.hypothese && ' · hypothèse de départ'}</td><td>{points(m.taux_net)}</td></tr>)}
        {canaux.map(([canal,m]) => <tr key={canal}><td>Contact abouti · {libelle('canal',canal)}</td>
          <td>{m.nombre}</td><td>{pourcent(m.taux)}{m.hypothese && ' · hypothèse de départ'}</td><td>—</td></tr>)}
      </tbody>
    </table></div>}
  </>;
}

function Raison({ appel, id }) {
  const etat = useLecture(appel,'intelligence.compte',{id});
  if (!etat.donnees || etat.erreur) return <Etat etat={etat} />;
  return <p>{etat.donnees.score?.raisons?.[0] || 'Aucune précision supplémentaire.'}</p>;
}

function Liste({ plan, lignes, activites, utilisateur, membres, ouvrir, ouvrirAction, peut, demander, busy,
  tri = [], onglet = 'actions', aujourdHui, recharger, appel, historique, chargerHistorique }) {
  const [vue, changer] = useState(onglet);
  const [volet, filtrer] = useState('');
  const [moi, limiter] = useState(false);
  const [page, paginer] = useState(1);
  const [ajout, montrer] = useState(false);
  const [raison, expliquer] = useState(null);
  const lancement = plan.modele === 'lancement';
  const actif = plan.etat === 'actif';
  const relance = vue === 'tri' && actif && peut('plans','inscrire') && !!plan.etapes?.inscrite_ancienne?.length;
  const relanceObservee = relance && observe(plan,'inscrite_ancienne');
  const onglets = { actions:'À faire', attente:"File d’attente", suivi:'Inscriptions', faites:'Terminées',
    ...(lancement && {blocages:'À débloquer'}), ...(lancement && peut('plans','enregistrer') && {tri:'À trier'}), gestes:'Gestes' };
  const motifs = plan.volets[volet]?.motifs;
  const selection = lignes.filter(l => (!moi || l.assigne_email === utilisateur.email) && (!motifs || motifs.includes(l.motif)));
  const index = new Map(selection.map(l => [l.id,l]));
  const passe = vue === 'faites';
  const actions = (passe && historique ? historique.donnees || [] : activites).filter(a => index.has(a.inscription_id));
  const entonnoir = new Map();
  for (const l of selection.filter(l => ouverte(l) && !l.temoin)) {
    const titre = libelle('motif',l.motif) + ' · ' + (l.etape_titre || libelle('statut_inscription',l.statut));
    entonnoir.set(titre,(entonnoir.get(titre) || 0) + 1);
  }
  const action = ['actions','faites'].includes(vue);
  let liste = selection;
  if (action) liste = actions.filter(a => vue === 'actions' ? a.statut === 'a_faire' && jourParis(a.echeance) <= aujourdHui : a.statut === 'fait')
    .sort((a,b) => (vue === 'actions' ? 1 : -1) * (Date.parse(a.echeance) - Date.parse(b.echeance)));
  if (vue === 'attente') liste = selection.filter(attente);
  if (vue === 'tri') liste = tri;
  const blocages = new Map();
  if (vue === 'blocages') {
    for (const b of plan.blocages || []) {
      if (!blocages.has(b.inscription_id)) blocages.set(b.inscription_id,[]);
      blocages.get(b.inscription_id).push(b);
    }
    liste = selection.filter(l => blocages.has(l.id));
  }
  const limite = 20;
  const courant = Math.min(page,Math.max(1,Math.ceil(liste.length / limite)));
  return <>
    <div className="crm-actions">
      {vue !== 'tri' && vue !== 'gestes' && <>
        <button aria-pressed={!moi} onClick={() => { limiter(false); paginer(1); }}>Tous</button>
        <button aria-pressed={moi} onClick={() => { limiter(true); paginer(1); }}>Moi</button>
        {!!plan.volets.length && <Champ label="Volet"><select value={volet} onChange={e => { filtrer(e.target.value); paginer(1); }}>
          <option value="">Tous les volets</option>
          {plan.volets.map((v,i) => <option key={v.code} value={i}>{libelle('volet',v.code)}</option>)}
        </select></Champ>}
      </>}
      {actif && peut('plans','inscrire') && <button aria-expanded={ajout} onClick={() => montrer(!ajout)}>Inscrire des pharmacies</button>}
    </div>
    {ajout && plan.etapes && <Inscrire {...{appel,plan,demander,busy}} />}
    {vue !== 'tri' && vue !== 'gestes' && <details><summary>Par motif et par étape</summary>
      <dl>{[...entonnoir].map(([nom,n]) => <div key={nom}><dt>{nom}</dt><dd>{n}</dd></div>)}</dl>
    </details>}
    <Onglets onglets={onglets} actif={vue} changer={v => {
      changer(v);
      paginer(1);
      chargerHistorique?.(v === 'faites');
    }} />
    {passe && historique && (historique.chargement || historique.erreur) ? <Etat etat={historique} /> :
      vue === 'gestes' ? <Gestes plan={plan} /> : <>
      {vue === 'attente' && plan.jours_pour_ecouler != null && <p>Toutes les étapes, tous plans actifs confondus · {plan.jours_pour_ecouler} {plan.jours_pour_ecouler > 1 ? 'jours ouvrés' : 'jour ouvré'}, sans compter les nouvelles pharmacies.</p>}
      {passe && <p>Actions dont l’échéance tombe dans les 30 derniers jours.</p>}
      {!liste.length && <Vide action={recharger} libelle="Actualiser">{vue === 'attente' ? "La file d’attente est vide." :
        vue === 'actions' ? (plan.etat === 'actif' && !lignes.length
          ? "Plan démarré : les pharmacies entreront au prochain calcul de la nuit, les premières actions apparaîtront le lendemain."
          : "Aucune action en retard ou à faire aujourd’hui.") : 'Aucune ligne à afficher.'}</Vide>}
      <ul className="crm-liste">{liste.slice((courant - 1)*limite,courant*limite).map(item => {
        const l = action ? index.get(item.inscription_id) : item;
        const pause = l.statut === 'en_pause';
        const date = action ? item.echeance : l.date_estimee || l.echeance;
        return <li key={item.id || l.compte_id}>
          <div>
            <a href={'#crm/compte/' + l.compte_id} onClick={e => { e.preventDefault(); ouvrir(l.compte_id); }}>{l.compte_nom}</a>
            {blocages.get(l.id)?.map(b => <Pastille key={b.code} ton="attention">{b.libelle}</Pastille>)}
            {l.a_archiver && <Pastille ton="attention">À archiver</Pastille>}
            {l.temoin && <Pastille>Témoin · ne pas solliciter pour cette action.</Pastille>}
            <p>{libelle('motif',vue === 'tri' ? 'a_trier' : l.motif)} · {vue === 'tri' ? 'ouvert le ' + dateFr(l.entree) : <Personne email={l.assigne_email} membres={membres} />}</p>
            {action && <button onClick={() => ouvrirAction(item.id)}>{item.titre}</button>}
            {vue === 'actions' && <Pastille ton={jourParis(date) < aujourdHui ? 'danger' : 'info'}>{jourParis(date) < aujourdHui ? 'En retard' : 'Aujourd’hui'}</Pastille>}
            {vue === 'actions' && <>
              <button aria-expanded={raison === item.id} onClick={() => expliquer(raison === item.id ? null : item.id)}>Pourquoi ?</button>
              {raison === item.id && <Raison appel={appel} id={l.compte_id} />}
            </>}
            {vue === 'faites' && <p>{libelle('resultat',item.resultat_code)} · {jourMois(item.realise_at)}</p>}
            {!action && l.statut && <p>{libelle('statut_inscription',l.statut)} {l.etape_titre} {l.motif_sortie && libelle('motif_sortie',l.motif_sortie)}</p>}
            {vue !== 'faites' && date && <small>{vue === 'attente' ? 'Date estimée' : 'Échéance'} · {!action && l.date_estimee ? jourMois(date) : echeanceParis(date)}</small>}
          </div>
          <div className="crm-actions">
            {vue === 'tri' && <>
              {relance && <button disabled={busy} onClick={() => demander('Relancer',l.compte_nom,'plans.inscrire',
                { code:plan.code,comptes:[l.compte_id],motif:'inscrite_ancienne' },null,[{id:l.compte_id,nom:l.compte_nom}])}>Relancer{relanceObservee && ' (en observation)'}</button>}
              {peut('comptes','archiver') && <button disabled={busy} onClick={() => demander('Classer','Archiver ' + l.compte_nom + ' ?',
                'comptes.archiver',{archive:true},l)}>Classer</button>}
            </>}
            {!action && ouverte(l) && <>
              {(!pause || actif) && peut('plans',pause ? 'reprendre' : 'suspendre',l) &&
                <button disabled={busy} onClick={() => demander(pause ? 'Reprendre' : 'Suspendre',l.compte_nom,
                  pause ? 'plans.reprendre' : 'plans.suspendre',{},l)}>{pause ? 'Reprendre' : 'Suspendre'}</button>}
              {peut('plans','sortir',l) && <button disabled={busy} onClick={() => demander('Sortir du plan',l.compte_nom,'plans.sortir',{motif_sortie:'manuel'},l)}>Sortir du plan</button>}
            </>}
          </div>
        </li>;
      })}</ul>
      {relanceObservee && liste.length > 0 && <p>{avertissementObservation}</p>}
      {liste.length > limite && <Pagination page={courant} limite={limite} total={liste.length} changer={paginer} />}
    </>}
  </>;
}

function Carte({ plan, lignes, activites, aujourdHui, actif, choisir }) {
  const suivi = lignes.filter(l => l.plan === plan.code);
  const ids = new Set(suivi.map(l => l.id));
  const dates = activites.filter(a => a.statut === 'a_faire' && ids.has(a.inscription_id)).map(a => jourParis(a.echeance));
  const enCours = suivi.filter(l => l.statut === 'en_cours' && !l.temoin);
  const temoins = suivi.filter(l => ouverte(l) && l.temoin);
  const preparation = plan.etat === 'preparation';
  return <article>
    <Pastille ton={plan.etat === 'actif' ? 'ok' : preparation ? 'info' : 'attention'}>{libelle('etat_plan',plan.etat)}</Pastille>
    <h3><button aria-pressed={actif} onClick={choisir}>{plan.nom}</button></h3>
    {plan.phrase && <p>{plan.phrase}</p>}
    <SansContact nombre={plan.sans_contact} />
    {preparation ? plan.apercu && <p>{somme(Object.values(plan.apercu.pharmacies))} {somme(Object.values(plan.apercu.pharmacies)) > 1 ? 'pharmacies' : 'pharmacie'} · enjeu mensuel {euros(somme(Object.values(plan.apercu.enjeu)))}</p> :
      <dl>
        <div><dt>En cours</dt><dd>{enCours.length}</dd></div>
        {temoins.length > 0 && <div><dt>Groupe de comparaison</dt><dd>{temoins.length}</dd></div>}
        <div><dt>Pas encore commencées</dt><dd>{typeof plan.file === 'number' ? plan.file : suivi.filter(l => l.statut === 'en_attente').length}</dd></div>
        <div><dt>Enjeu mensuel</dt><dd>{euros(somme(enCours.map(l => l.enjeu)))}</dd></div>
        <div><dt>À faire aujourd’hui</dt><dd>{dates.filter(d => d === aujourdHui).length}</dd></div>
        <div><dt>En retard</dt><dd>{dates.filter(d => d < aujourdHui).length}</dd></div>
        <div><dt>Réussites du mois</dt><dd>{plan.observees ?? '—'}</dd></div>
        {plan.modele === 'libre' ? <div><dt>Résultat brut, sans comparaison</dt></div> : <>
          <div><dt>Attendues sans action</dt><dd>{arrondi(plan.attendu)}</dd></div>
          <div><dt>Écart</dt><dd>{ecart(plan)}</dd></div>
        </>}
      </dl>}
  </article>;
}

export default function Plans(props) {
  const ecriture = useEcriture(props.appel);
  const calcul = useLecture(props.appel,'intelligence.etat',{},ecriture.revision);
  return calcul.donnees?.schema ? <Synthese {...props} ecriture={ecriture} calcul={calcul.donnees} /> :
    <Vue {...props} etat={calcul} ecriture={ecriture} />;
}

function Synthese({ appel, ecriture, ...props }) {
  const [choisi, choisir] = useState('');
  const [activiteId, ouvrirAction] = useState(null);
  const modifie = useRef(false);
  const appelPanneau = useCallback(async (action, params) => {
    const resultat = await appel(action,params);
    if (['activites.terminer','plans.controler','contacts.creer','contacts.modifier'].includes(action)) {
      modifie.current = true;
    }
    return resultat;
  },[appel]);
  function fermer() {
    ouvrirAction(null);
    if (modifie.current) ecriture.recharger();
    modifie.current = false;
  }
  const etat = useDonnees(appel,[],ecriture.revision,['plans.synthese','equipe.noms']);
  const plans = etat.donnees?.['plans.synthese'].plans || [];
  const plan = plans.find(p => p.code === choisi) || plans[0];
  const commun = { ...props, appel, ecriture, etat, choisir, ouvrirAction };
  if (!plan) return <Vue {...commun} />;
  return <>
    <Detail {...commun} plan={plan} suivi={plans.some(p => p.etat !== 'preparation')} />
    {activiteId && <PanneauAction {...{activiteId,fermer}} appel={appelPanneau} peut={props.peut} utilisateur={props.utilisateur} ouvrir={props.ouvrir} />}
  </>;
}

function Detail({ plan, suivi, ...props }) {
  const { appel, ecriture, peut } = props;
  const detail = useLecture(appel,'plans.lire',{ donnees:{code:plan.code} },ecriture.revision);
  const tri = plan.modele === 'lancement' && peut('plans','enregistrer') && plan.etat !== 'preparation';
  const donnees = { ...props, code:plan.code, detail:detail.donnees?.plan?.code === plan.code ? detail.donnees.plan : null,
    lecture:detail };
  if (!suivi) return <Vue {...donnees} />;
  return <Suivi {...donnees} triActif={tri} />;
}

function useActivites(appel, revision, statut) {
  const lire = useCallback(async () => {
    if (!statut) return {donnees:null};
    const filtres = {statut};
    if (statut === 'fait') {
      const fin = jourParis(Date.now());
      const debut = new Date(fin);
      debut.setUTCDate(debut.getUTCDate() - 29);
      filtres.echeance_debut = debut.toISOString().slice(0,10);
      filtres.echeance_fin = fin;
    }
    const lignes = await lireToutes(appel,'activites',filtres);
    return { donnees:lignes.filter(a => a.origine === 'plan') };
  },[appel,statut]);
  return useLecture(lire,'activites.lister',{},revision);
}

function Suivi({ triActif, ...props }) {
  const { appel, ecriture } = props;
  const inscriptions = useInscriptions(appel,ecriture.revision);
  const [consulter, chargerHistorique] = useState(false);
  const historique = useActivites(appel,ecriture.revision,consulter ? 'fait' : null);
  const activites = useActivites(appel,ecriture.revision,'a_faire');
  const erreur = inscriptions.erreur || activites.erreur;
  if (erreur || !inscriptions.donnees || !activites.donnees)
    return <Vue {...props} etat={{erreur,chargement:!erreur}} />;
  function choisir(code) {
    if (code !== props.code) chargerHistorique(false);
    props.choisir(code);
  }
  const donnees = { ...props, choisir, lignes:inscriptions.donnees, activites:activites.donnees, historique, chargerHistorique };
  return triActif ? <Tri {...donnees} /> : <Vue {...donnees} />;
}

function Tri(props) {
  const etat = useInscriptions(props.appel,props.ecriture.revision,{plan:'lancement',volet:'a_trier'});
  return etat.erreur || !etat.donnees ? <Vue {...props} etat={{erreur:etat.erreur,chargement:!etat.erreur}} /> : <Vue {...props} tri={etat.donnees} />;
}

export function Vue({ etat, calcul = etat.donnees, ecriture = {}, code, choisir, detail, lecture, lignes = [], activites = [],
  aujourdHui = jourParis(Date.now()), bilan, ...props }) {
  const [demande, confirmer] = useState(null);
  const [inscription, rendre] = useState(bilan);
  const [erreur, signaler] = useState('');
  const [archivage, attendre] = useState(false);
  const { peut, naviguer, appel } = props;
  const { recharger } = ecriture;
  if (etat.chargement || etat.erreur) return <><Etat etat={etat} />{etat.erreur && <button onClick={recharger}>Réessayer</button>}</>;
  if (calcul.schema === false) return <Vide>Script SQL non joué : le CRM fonctionne comme avant.</Vide>;
  const synthese = etat.donnees['plans.synthese'];
  const membres = etat.donnees['equipe.noms'].membres;
  const plan = synthese.plans.find(p => p.code === code) || synthese.plans[0];
  const busy = ecriture.busy || archivage || lecture?.rafraichissement;
  function demander(titre,texte,action,donnees,ligne,comptes) {
    confirmer({titre,texte,action,donnees,ligne,comptes});
  }
  async function executer() {
    const {action,donnees,ligne,comptes} = demande;
    confirmer(null);
    signaler('');
    let cible = ligne;
    if (action === 'comptes.archiver') {
      attendre(true);
      try { cible = (await appel('comptes.lire',{id:ligne.compte_id})).donnees; }
      catch (e) { signaler(e.message); return; }
      finally { attendre(false); }
    } else if (['plans.enregistrer','plans.demarrer','plans.mettre_en_pause'].includes(action)) {
      cible = ligne.version == null ? undefined : {version:ligne.version};
    }
    const r = await ecriture.enregistrer(action,donnees,cible);
    if (r && action === 'plans.inscrire') rendre({ ...r, comptes });
    if (r && action === 'plans.dupliquer') choisir(donnees.nouveau_code);
  }
  return <section className="crm-plans">
    <h1>Plans d'action <Aide ecran="plans" /></h1>
    {calcul.donnees_du ? <small>données du {jourMois(calcul.donnees_du)}</small> :
      <Vide action={recharger} libelle="Actualiser">Le calcul n'a pas encore tourné.</Vide>}
    <p>Ordre conseillé pour démarrer · Reconquête, puis Lancement, puis Développement.</p>
    {!plan && <Vide action={recharger} libelle="Actualiser">Aucun plan disponible.</Vide>}
    <div className="crm-cartes crm-plans-cartes">{synthese.plans.map(p =>
      <Carte key={p.code} plan={p} actif={plan.code === p.code} choisir={() => { choisir(p.code); rendre(null); }}
        {...{lignes,activites,aujourdHui}} />)}</div>
    {plan && <>
      <h2>{plan.nom}</h2>
      <Apercu etapes={detail?.etapes} {...{plan,membres,naviguer,peut}} />
      {plan.mesure?.sans_contact > 0 && <section><h3>Bilan des 90 derniers jours</h3>
        <SansContact nombre={plan.mesure.sans_contact} /></section>}
      {plan.mesure?.comparaison && <Comparaison comparaison={plan.mesure.comparaison} sans_contact={plan.mesure.sans_contact} />}
      {plan.etat !== 'preparation' && <Liste key={plan.code} {...props} {...{plan:{...plan,...detail},membres,activites,aujourdHui,demander,busy,recharger}}
        lignes={lignes.filter(l => l.plan === plan.code)} />}
      {inscription && <div role="status"><p>{inscription.inscrites.length} {inscription.inscrites.length > 1 ? 'inscriptions enregistrées' : 'inscription enregistrée'}.</p>
        <ul>{inscription.ignorees.map(i => <li key={i.compte_id}>{inscription.comptes.find(c => c.id === i.compte_id)?.nom || 'Pharmacie'} · {libelle('raison_ignoree',i.raison)}</li>)}</ul>
      </div>}
      {lecture?.erreur ? <Etat etat={lecture} /> : !detail ? <Squelette lignes={2} /> :
        peut('plans','enregistrer') && <Reglages key={plan.code + '-' + detail.version} {...props}
          {...{membres,calcul,demander,busy}} plan={{...plan,...detail}} charge={synthese.charge} />}
    </>}
    {(erreur || ecriture.message) && <p role="alert" className="crm-plan-message">{erreur || ecriture.message}</p>}
    {demande && <Confirmation titre={demande.titre} texte={demande.texte} action="Confirmer"
      danger={['plans.sortir','comptes.archiver'].includes(demande.action)} confirmer={executer} annuler={() => confirmer(null)} />}
  </section>;
}
