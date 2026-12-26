import { useState } from 'react';
import { Aide, Champ, ChoixPersonne, Confirmation, Pastille, Personne, Squelette, Vide, euros, useLecture } from './ui';
import { useEcriture } from './donnees';
import { jourMois } from './client';
import { ajouterJours, bornesMois, jourParis } from './logique';
import { libelle } from './lexique';
import './objectifs.css';

const TETE = {
  ca_total: "Chiffre d'affaires", reconquete_retenues: 'Pharmacies retenues',
  lancement_premieres_commandes: 'Premières commandes', developpement_gain: 'Gain du développement',
};
const EFFECTIFS = ['pharmacies_actives','whatsapp_joignables','joignables_whatsapp'];
const SYSTEME = [...Object.keys(TETE), 'ca_courant',...EFFECTIFS,'reconquete_retours',
  'reconquete_ca_preserve','lancement_installees','actions_realisees'];
const FEUX = { ca:"Chiffre d'affaires", plans:'Plans', actions:'Actions' };
const TONS = { vert:'ok', orange:'attention', rouge:'danger', gris:'neutre' };

export function masquerAdresse(valeur) {
  return String(valeur ?? '').replace(/[^\s<>]+@[^\s<>]+/g, 'Membre de l’équipe');
}

export function texte(valeur) {
  return masquerAdresse(valeur).replace(/(?<!\p{L})(?:scores?|modèles?|auc|probabilités?|machine learning)(?!\p{L})/giu, 'calcul');
}

export function Lecture({ etat, recharger, children }) {
  if (etat?.donnees?.schema === false) return <Vide action={recharger} libelle="Actualiser">Script SQL non joué : le CRM fonctionne comme avant.</Vide>;
  if (etat?.erreur) return <div role="alert" className="crm-erreur">{texte(etat.erreur)} <button onClick={recharger}>Réessayer</button></div>;
  if (etat?.chargement) return <Squelette lignes={4} />;
  return children;
}

function nombre(n, unite) {
  if (n == null) return '—';
  if (unite === 'eur') return euros(n);
  return Number(n).toLocaleString('fr-FR',{maximumFractionDigits:2}) + (unite ? ' ' + masquerAdresse(unite) : '');
}

function Chiffres({ valeurs, unite }) {
  return <dl className="crm-obj-chiffres">{Object.entries(valeurs).map(([nom,n]) =>
    <div key={nom}><dt>{nom}</dt><dd>{nombre(n,unite)}</dd></div>)}</dl>;
}

function Hypotheses({ valeurs }) {
  if (!valeurs) return null;
  if (Array.isArray(valeurs)) return valeurs.map((h,i) => <Hypotheses key={i} valeurs={h} />);
  // Chiffre d'affaires total (10.4) : niveau de départ, fourchette et apport supposé de chaque plan.
  if (Array.isArray(valeurs.apports)) return <div className="crm-obj-note">
    {valeurs.niveau != null && <p>Niveau de départ {nombre(valeurs.niveau,'eur')}
      {Array.isArray(valeurs.fourchette) && valeurs.fourchette[0] !== valeurs.fourchette[1] &&
        ` · entre ${nombre(valeurs.fourchette[0],'eur')} et ${nombre(valeurs.fourchette[1],'eur')}`}</p>}
    {valeurs.apports.map((a,i) => <p key={i}>{a.nom || libelle('modele_plan',a.plan)} : apport supposé {nombre(a.apport,'eur')}
      {a.source && ` (${libelle('source_hypothese',a.source).toLowerCase()})`}</p>)}
  </div>;
  const { source, n, taux, taux_naturel, valeur, etapes_par_inscription, capacite, file, motif } = valeurs;
  if (!source) return null;
  const details = [
    ['Réussite',taux == null ? null : taux*100,'%'], ['Sans action',taux_naturel == null ? null : taux_naturel*100,'%'],
    ['Valeur',valeur,'eur'], ['Étapes par inscription',etapes_par_inscription], ['Capacité',capacite], ['Pas encore commencées',file],
  ].filter(([,v]) => v != null);
  return <p className="crm-obj-note">{motif && libelle('motif',motif) + ' · '}
    {libelle('source_hypothese',source).toLowerCase()}{source === 'mesure' && n != null && ` sur ${n} inscriptions`}
    {details.length > 0 && <><br />{details.map(([nom,v,u]) => nom + ' ' + nombre(v,u)).join(' · ')}</>}</p>;
}

function Indicateur({ ligne, modifier, attente, children }) {
  const { objectif:o, realise, attendu, projection, hypotheses, observe, fourchette } = ligne;
  // Le serveur rend l'observé, l'attendu, l'écart et sa marge (10.4) : l'écran ne recalcule l'écart que s'ils manquent.
  const ecart = ligne.ecart !== undefined ? ligne.ecart : (realise == null || attendu == null ? null : realise-attendu);
  const plan = o.perimetre?.startsWith('plan:');
  const valide = o.statut === 'valide';
  return <article>
    <h4>{masquerAdresse(o.libelle || TETE[o.indicateur] || libelle('indicateur',o.indicateur))}</h4>
    {o.perimetre?.startsWith('personne:') && <Personne email={o.perimetre.slice(9)} />}
    {Object.hasOwn(TETE,o.indicateur) && o.statut && <Pastille ton={valide ? 'ok' : 'info'}>{libelle('statut_objectif',o.statut)}</Pastille>}
    {!valide && o.proposition != null && <span> Proposition {nombre(o.proposition,o.unite)}</span>}
    {o.cible != null && <p>Cible <strong>{nombre(o.cible,o.unite)}</strong></p>}
    {o.proposition == null && o.cible == null && Object.hasOwn(TETE,o.indicateur) && (attente
      ? <p>{attente}</p>
      : plan ? <p>Pas encore de proposition pour ce plan : le calcul n'a pas assez d'historique.</p>
      : <p>Pas encore de proposition : le calcul n'a pas assez d'historique.</p>)}
    {plan && o.proposition == null && SYSTEME.includes(o.indicateur) && !Object.hasOwn(TETE,o.indicateur) &&
      <p>Pas encore de proposition pour ce plan : le calcul n'a pas assez d'historique.</p>}
    <Chiffres unite={o.unite} valeurs={plan && SYSTEME.includes(o.indicateur)
      ? {Observé:observe ?? realise,'Attendu sans action':attendu,Écart:ecart}
      : {Réalisé:realise ?? o.realise_saisi, ...(projection != null && !EFFECTIFS.includes(o.indicateur) && {Projection:projection})}} />
    {plan && SYSTEME.includes(o.indicateur) && ecart != null && fourchette != null && <p className="crm-obj-note">Marge d'incertitude ± {nombre(fourchette,o.unite)}
      {Math.abs(ecart) <= fourchette && ' · écart dans la marge : effet non démontré à ce stade.'}</p>}
    <Hypotheses valeurs={hypotheses} />
    {children}
    {modifier && !SYSTEME.includes(o.indicateur) && <details><summary>Modifier cet objectif</summary>
      <Libre {...modifier} ligne={ligne} /></details>}
  </article>;
}

function nomPlan(m) {
  return masquerAdresse(m.nom) || libelle('modele_plan',m.plan);
}

function Libre({ periode, ligne, enregistrer, busy, moyens }) {
  const o = ligne?.objectif;
  const [portee, changer] = useState('global'), [email, choisir] = useState('');
  async function sauver(e) {
    e.preventDefault();
    const formulaire = e.currentTarget, champs = new FormData(formulaire);
    const perimetre = o?.perimetre || (portee === 'personne' ? 'personne:' + email :
      portee === 'global' ? 'global' : 'plan:' + moyens[Number(portee)].plan);
    const donnees = { periode, perimetre, indicateur:o?.indicateur || 'libre_' + crypto.randomUUID().replaceAll('-','').slice(0,20),
      libelle:champs.get('nom').trim(), cible:Number(champs.get('cible')) };
    const unite = champs.get('unite').trim();
    if (o || unite) donnees.unite = unite === '€' ? 'eur' : unite || null;
    const realise = champs.get('realise');
    if (o || realise) donnees.realise_saisi = realise === '' ? null : Number(realise);
    if (await enregistrer('objectifs.enregistrer',donnees,o) && !o) {
      formulaire.reset(); changer('global'); choisir('');
    }
  }
  return <form onSubmit={sauver} className="crm-grille">
    <Champ label="Libellé" name="nom" required defaultValue={o?.libelle} />
    <Champ label="Unité (ex. € ou visites)" name="unite" maxLength={20} defaultValue={o?.unite === 'eur' ? '€' : o?.unite} />
    {!o && <Champ label="Périmètre"><select value={portee} onChange={e => changer(e.target.value)}>
      <option value="global">Ensemble</option><option value="personne">Une personne</option>
      {moyens.map((m,i) => <option key={m.plan} value={i}>{nomPlan(m)}</option>)}
    </select></Champ>}
    {portee === 'personne' && <Champ label="Personne"><ChoixPersonne value={email} onChange={choisir} /></Champ>}
    <Champ label="Cible" name="cible" type="number" step="any" required defaultValue={o?.cible} />
    <Champ label="Réalisé" name="realise" type="number" step="any" defaultValue={ligne?.realise ?? o?.realise_saisi} />
    <button className="crm-btn-principal" disabled={busy || (portee === 'personne' && !email)}>Enregistrer</button>
  </form>;
}

function Correction({ objectif:o, busy, enregistrer }) {
  const [ouvert, ouvrir] = useState(false), [cible, demander] = useState(null);
  if (!ouvert) return <button disabled={busy} onClick={() => ouvrir(true)}>Corriger la cible</button>;
  return <form onSubmit={e => {
    e.preventDefault();
    demander(Number(new FormData(e.currentTarget).get('cible')));
  }}>
    <Champ label={'Nouvelle cible · ' + TETE[o.indicateur]} name="cible" type="number" step="any" required defaultValue={o.cible} />
    <button disabled={busy}>Vérifier la correction</button>
    <button type="button" onClick={() => ouvrir(false)}>Annuler</button>
    {cible != null && <Confirmation titre="Corriger la cible ?" action="Corriger" annuler={() => demander(null)}
      texte={'Ancienne cible ' + nombre(o.cible,o.unite) + ' · nouvelle cible ' + nombre(cible,o.unite)}
      confirmer={() => {
        demander(null);
        enregistrer('objectifs.valider',{objectifs:[{id:o.id,version:o.version,cible}]});
      }} />}
  </form>;
}

function propositionDeNuit(periode, maintenant) {
  const jour = jourParis(maintenant);
  const suivant = ajouterJours(bornesMois(jour).fin,1);
  return periode === jour.slice(0,7) || periode === suivant.slice(0,7);
}

function Cibles({ periode, maintenant, lignes, moyens = [], peut, busy, enregistrer }) {
  // Sans capacité réglée, la nuit ne propose rien (10.4) : l'écran le dit au lieu d'invoquer l'historique.
  const sansCapacite = o => o.perimetre?.startsWith('plan:')
    ? moyens.some(m => m.plan === o.perimetre.slice(5) && !m.capacite_jour) : moyens.some(m => !m.capacite_jour);
  const premierCalcul = moyens.length > 0 && moyens.every(m => m.capacite_jour) && !lignes.some(l => l.objectif.id);
  const prevu = premierCalcul && propositionDeNuit(periode,maintenant);
  function attente(o) {
    if (sansCapacite(o)) return peut('reglages','lire')
      ? "Pas encore de proposition : réglez d'abord la capacité de l'équipe (Réglages › Répartition)."
      : "Pas encore de proposition : la capacité de l'équipe n'est pas encore réglée par l'administrateur.";
    if (premierCalcul) return prevu
      ? "Pas encore de proposition : elle arrive au prochain calcul de la nuit, si l'historique suffit."
      : "Aucune proposition pour ce mois.";
  }
  const [validation, demander] = useState(null);
  const aValider = lignes.filter(l => l.objectif.id && l.objectif.statut !== 'valide');
  const autorise = peut('objectifs','valider') && aValider.length > 0;
  function soumettre(e) {
    e.preventDefault();
    const champs = new FormData(e.currentTarget);
    const objectifs = aValider.map(({objectif:{id,version}}) => ({id,version,cible:Number(champs.get(id))}));
    const resume = aValider.map(({objectif:o},i) => TETE[o.indicateur] + ' : ' + nombre(objectifs[i].cible,o.unite)).join(' · ');
    demander({objectifs,resume});
  }
  return <>
    <div className="crm-obj-grille">{lignes.map(l => {
      const o = l.objectif;
      return <Indicateur key={o.indicateur + '-' + o.version} ligne={l} attente={attente(o)}>
        {autorise && aValider.includes(l) && <Champ label={'Cible à valider · ' + TETE[o.indicateur]} name={o.id} form="crm-validation"
          type="number" required step="any" defaultValue={o.proposition ?? ''} />}
        {o.id && o.statut === 'valide' && peut('objectifs','valider') &&
          <Correction objectif={o} {...{busy,enregistrer}} />}
      </Indicateur>;
    })}</div>
    {autorise && <form id="crm-validation" onSubmit={soumettre}>
      <button className="crm-btn-principal" disabled={busy}>Valider les objectifs</button>
    </form>}
    {validation && <Confirmation titre="Valider les objectifs du mois ?" action="Valider" annuler={() => demander(null)}
      texte={validation.resume}
      confirmer={() => { demander(null); enregistrer('objectifs.valider',{objectifs:validation.objectifs}); }} />}
  </>;
}

export function Vue({ etat, peut, naviguer, utilisateur, ecriture = {}, changer, periodeChoisie, retour, maintenant = new Date() }) {
  const { busy, recharger, enregistrer } = ecriture;
  const d = etat.donnees;
  if (!d || d.schema === false || etat.erreur || etat.chargement) return <Lecture {...{etat,recharger}}>
    <Vide action={recharger} libelle="Actualiser">Le calcul n'a pas encore tourné.</Vide></Lecture>;
  const { periode, jours_ouvres:j, feux, a_decider=[], mois, moyens=[], pourquoi=[] } = d;
  const lignes = [...(d.tete || []),...(d.suivis || [])].filter(({objectif:o}) =>
    !o.perimetre?.startsWith('personne:') || utilisateur?.role === 'admin' || utilisateur?.email === o.perimetre.slice(9));
  const tete = Object.keys(TETE).map(indicateur => lignes.find(l => l.objectif.indicateur === indicateur) ||
    { objectif:{ indicateur, perimetre:indicateur === 'ca_total' ? 'global' : 'plan:'+indicateur.split('_')[0] } });
  const suivis = lignes.filter(l => !Object.hasOwn(TETE,l.objectif.indicateur));
  const admin = peut('objectifs','valider');
  const decisions = a_decider.filter(a =>
    (admin || (a.reserve !== 'admin' && a.code !== 'objectifs')) &&
    (a.rubrique !== 'Réglages' || peut('reglages','lire')));
  function voir(a) {
    if (a.code !== 'objectifs') return naviguer(a.rubrique,null,a.sous_vue);
    if (a.periode ? a.periode !== periode : periodeChoisie) return changer(a.periode || '');
    document.getElementById('crm-cibles')?.focus();
  }
  const modifier = peut('objectifs','enregistrer') && { periode, enregistrer, busy, moyens };
  return <div className="crm-obj">
    <div className="crm-actions">
      {j && <span>{j.passes} {j.passes > 1 ? 'jours ouvrés' : 'jour ouvré'} sur {j.total}</span>}
      {d.donnees_du && <small>données du {jourMois(d.donnees_du)}</small>}
      {d.donnees_du && <button onClick={recharger}>Actualiser</button>}</div>
    {!d.donnees_du && <Vide action={recharger} libelle="Actualiser">Le calcul n'a pas encore tourné.</Vide>}
    <div className="crm-obj-feux">{Object.entries(FEUX).map(([cle,nom]) => {
      const f = feux?.[cle];
      return <div key={cle}><Pastille ton={TONS[f?.niveau] || 'neutre'}>{nom}</Pastille>
        <p>{texte(f?.texte) || 'Pas encore de repère'}</p></div>;
    })}</div>
    {(decisions.length > 0 || admin) && <section><h3>À décider cette semaine</h3>
      {!decisions.length && <p>Rien à décider cette semaine.</p>}
      {decisions.slice(0,3).map(a => <div className="crm-obj-ligne" key={a.code}>
        <span>{masquerAdresse(a.texte) || libelle('a_decider',a.code)}</span>
        <button className="crm-btn-secondaire" onClick={() => voir(a)}>Voir</button></div>)}
    </section>}
    {mois && <section><h3>Trajectoire du mois</h3>
      <Chiffres unite="eur" valeurs={{Réalisé:mois.realise,Projection:mois.projection,Cible:mois.cible}} />
      {mois.source_cible && <small>{libelle('source_cible',mois.source_cible)}</small>}
      <p>{texte(mois.phrase)}</p></section>}
    <section><h3 id="crm-cibles" tabIndex={-1}>Les quatre objectifs du mois</h3>
      <p>Sans correction de saison : pas encore deux années comparables.</p>
      {peut('objectifs','proposer') && <button className="crm-btn-secondaire" disabled={busy || !periode}
        onClick={() => enregistrer('objectifs.proposer',{periode})}>Recalculer les propositions</button>}
      <Cibles key={periode} lignes={tete} moyens={moyens} {...{periode,maintenant,peut,busy,enregistrer}} />
      {retour && <p role="status">{texte(retour)}</p>}
    </section>
    <section><h3>Indicateurs suivis</h3>
      {!suivis.length && <p>Aucun autre indicateur ce mois-ci.</p>}
      <div className="crm-obj-grille">{suivis.map(l => <Indicateur key={l.objectif.id + '-' + l.objectif.version} ligne={l} modifier={modifier} />)}</div>
      {modifier && <details><summary>Ajouter un objectif libre</summary><Libre {...modifier} /></details>}
    </section>
    <section><h3>Moyens par plan</h3>
      {!moyens.length && <Vide action={() => naviguer("Plans d'action")} libelle="Voir les plans">Aucun moyen renseigné.</Vide>}
      {moyens.map(m => <article key={m.plan}><h4>{nomPlan(m)} · {libelle('etat_plan',m.etat)}</h4>
        <Chiffres valeurs={{'Pas encore commencées':m.file,'Capacité par jour, tous plans':m.capacite_jour,'Jours nécessaires, toutes étapes et autres plans actifs compris':m.jours_pour_ecouler,
          'Actions faites':m.actions?.faites,'Actions prévues':m.actions?.prevues}} />
        {m.etat === 'preparation' && m.jours_pour_ecouler == null && <p>Durée inconnue : choisissez un responsable et réglez la répartition ; le délai sera calculé cette nuit.</p>}
        <Hypotheses valeurs={m} /><strong>{texte(m.phrase)}</strong></article>)}
    </section>
    <section><h3>Pourquoi</h3>{!pourquoi.length && <p>Aucun frein signalé ce mois-ci.</p>}
      {pourquoi.map(p => <p key={p.plan}><strong>{nomPlan(p)}</strong> · {Object.entries(p.freins).map(([k,v]) => libelle('frein',k)+' : '+v).join(' · ')}</p>)}
    </section>
  </div>;
}

function Mois({ periode, ...props }) {
  const e = useEcriture(props.appel), [bilan, afficher] = useState('');
  const etat = useLecture(props.appel,'objectifs.synthese',{filtres:periode ? {periode} : {}},e.revision);
  async function enregistrer(...args) {
    afficher('');
    const r = await e.enregistrer(...args);
    if (r?.conflits?.length) afficher("Certains objectifs ont été modifiés entre-temps. Vérifiez les cibles restantes.");
    return r;
  }
  return <Vue {...props} periodeChoisie={periode} etat={etat} ecriture={{...e,enregistrer}} retour={bilan || e.message} />;
}

export default function Objectifs({ appel, peut, naviguer, utilisateur }) {
  const [periode, choisir] = useState(''), [saisie, saisir] = useState('');
  function changer(v) {
    saisir(v);
    if (!v || /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(v)) choisir(v);
  }
  return <>
    <h2>Objectifs et plans <Aide ecran="objectifs" /></h2>
    <div className="crm-actions"><Champ label="Mois" type="month"
      value={saisie || periode || jourParis(new Date()).slice(0,7)} onChange={e => changer(e.target.value)} /></div>
    <Mois key={periode} {...{periode,appel,peut,naviguer,utilisateur,changer}} />
  </>;
}
