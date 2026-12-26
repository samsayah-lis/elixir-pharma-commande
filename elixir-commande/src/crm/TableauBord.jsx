import { useEffect, useState } from 'react';
import { useEcran, useEcriture } from './donnees';
import Objectifs from './Objectifs';
import { Aide, Onglets, Personne, Champ, Vide, euros } from './ui';
import { STATUTS, dateFr } from './client';
import { Cadre } from './Quotidien';
import { CourbeCA } from './CourbeCA';
import { ajouterJours, alignerPrecedent, periodePrecedente, bornesMois, caCumule, erreurPeriode, eurosSignes, attenduCeSoir, jourParis, joursCalendaires,
  joursOuvres, libelleMois, libellePeriode, objectifPeriode, projectionMois, quotidienRestant } from './logique';

let choixMemoire = { mode:'trente' };
const pourcent = n => n == null ? '—' : `${(n * 100).toLocaleString('fr-FR', {minimumFractionDigits:1, maximumFractionDigits:1})}\u00a0%`;
const nombre = n => n == null ? '—' : n.toLocaleString('fr-FR');

function usePeriode(appel, action, filtres, actif, revision) {
  const cle = JSON.stringify(filtres), [etat, setEtat] = useState({});
  const cache = actif ? appel.memoire?.lire(action, {filtres}) : null;
  // Lecture synchrone au rendu : aucun cadre vide au retour sur une période.
  const courant = etat.cle === cle && etat.action === action ? etat : {};
  const donnees = cache?.valeur.donnees || courant.donnees;
  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    setEtat(e => ({...(e.cle === cle && e.action === action ? e : {}), cle, action, erreur:null}));
    appel(action, {filtres:JSON.parse(cle)}).then(r => {
      if (vivant) setEtat({cle, action, donnees:r.donnees});
    }, e => { if (vivant) setEtat(v => ({...v, cle, action, erreur:e.message})); });
    return () => { vivant = false; };
  }, [appel, action, cle, actif, revision]);
  return actif ? {...courant, donnees} : {};
}

function Progression({ valeur, label, repere }) {
  return <div className="crm-tableau-barre" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={Math.max(0, Math.min(100, valeur * 100))} aria-valuetext={pourcent(valeur)}>
    <span style={{width:`${Math.max(0, Math.min(100, valeur * 100))}%`}} />
    {repere != null && <i style={{left:`${Math.max(0, Math.min(100, repere * 100))}%`}} />}
  </div>;
}
function Carte({ titre, valeur, children }) {
  return <article className="crm-tableau-carte"><small>{titre}</small><strong className="crm-tableau-valeur">{valeur}</strong><div>{children}</div></article>;
}
function Chiffres({ appel, global, admin, actualisation }) {
  const aujourdHui = jourParis(new Date()), mois = bornesMois(aujourdHui);
  const [choix, setChoix] = useState(choixMemoire), [edition, setEdition] = useState(choix.mode === 'periode');
  const [debutSaisi, setDebutSaisi] = useState(choix.debut || mois.debut), [finSaisie, setFinSaisie] = useState(choix.fin || aujourdHui);
  const [erreurDates, setErreurDates] = useState(''), [revision, setRevision] = useState(0);
  const trente = choix.mode === 'trente', enMois = choix.mode === 'mois';
  const finNuit = global?.dernier?.periode_fin;
  const debut = trente ? (finNuit ? ajouterJours(finNuit, -29) : ajouterJours(aujourdHui, -30)) : enMois ? mois.debut : choix.debut;
  const fin = trente ? finNuit || ajouterJours(aujourdHui, -1) : enMois ? aujourdHui : choix.fin;
  const periode = usePeriode(appel, 'tableau.periode', {debut, fin}, !trente, `${actualisation}:${revision}`);
  const comparaison = !trente ? periodePrecedente(debut, fin, {mois:enMois}) : null;
  const precedente = usePeriode(appel, 'tableau.periode', comparaison || {}, !!comparaison, `${actualisation}:${revision}`);
  const marge = usePeriode(appel, 'tableau.marge', {debut, fin}, !trente && admin, `${actualisation}:${revision}`);
  const nuit = global?.dernier?.donnees, i = trente ? nuit?.indicateurs : periode.donnees;
  const objectifMensuel = trente ? global?.objectif_mensuel_global : i?.objectif_mensuel;
  const objectif = trente || enMois ? objectifMensuel : objectifPeriode(objectifMensuel, debut, fin);
  const chargement = !trente && !i && !periode.erreur;
  const service = trente ? i && {part_servie:i.part_servie, non_servi:i.non_servi, complet:true} : i?.service;
  const margeValeur = trente ? nuit?.marge : marge.donnees?.marge, margeTaux = trente ? nuit?.marge_taux : marge.donnees?.marge_taux;
  const attendu = enMois && objectif > 0 ? attenduCeSoir(objectif, aujourdHui) : null;
  const projection = enMois && i ? projectionMois(i.jours, aujourdHui) : null;
  const quotidien = enMois ? quotidienRestant(objectif, i?.ca, aujourdHui) : objectif > 0 ? objectif / joursOuvres(trente ? mois.debut : debut, trente ? mois.fin : fin) : null;
  const axe = !trente ? joursCalendaires(debut, enMois ? mois.fin : fin) : [];
  const precedent = precedente.donnees && !precedente.erreur ? alignerPrecedent(axe, precedente.donnees.jours) : undefined;
  const nomPrecedent = comparaison && enMois ? libelleMois(comparaison.debut.slice(0,7)).complet.split(' ')[0] : null;
  const libellePrecedent = nomPrecedent ? nomPrecedent[0].toUpperCase() + nomPrecedent.slice(1) : 'Mois précédent';
  const legendePrecedent = precedente.erreur ? 'Comparaison avec le mois précédent indisponible.' : precedent?.length ? enMois ? `Trait clair : ${nomPrecedent}, au même jour du mois.` : `Trait clair : même période le mois précédent (du ${dateFr(comparaison.debut).slice(0,5)} au ${dateFr(comparaison.fin).slice(0,5)}).` : '';
  const trajectoire = !trente && objectifMensuel > 0 ? joursCalendaires(debut, enMois ? mois.fin : fin).map(jour => ({jour, attendu:objectifPeriode(objectifMensuel, debut, jour)})) : [];
  const lignes = trente ? [...(global?.historique || [])].filter(r => Number.isFinite(r.donnees?.indicateurs?.ca))
    .sort((a,b) => a.periode_fin.localeCompare(b.periode_fin)).map(r => ({jour:r.periode_fin, ca:r.donnees.indicateurs.ca})) :
    caCumule(i?.jours || []).map(j => ({...j, attendu:objectifPeriode(objectifMensuel, debut, j.jour)}));
  function choisir(v) { choixMemoire = v; setChoix(v); setErreurDates(''); }
  function afficher(d = debutSaisi, f = finSaisie) {
    const erreur = erreurPeriode(d, f, aujourdHui); setErreurDates(erreur);
    if (!erreur) { setDebutSaisi(d); setFinSaisie(f); choisir({mode:'periode', debut:d, fin:f}); }
  }
  const indisponible = 'calculé chaque nuit, pas d’historique à ces dates';
  const couverture = service && !service.complet ? `du ${dateFr(service.du).slice(0,5)} au ${dateFr(service.au).slice(0,5)} seulement` : '';
  const valeur = n => chargement ? 'Calcul…' : euros(n);
  const lecture = i?.lu_le ? new Date(i.lu_le).toLocaleTimeString('fr-FR', {timeZone:'Europe/Paris', hour:'2-digit', minute:'2-digit'}).replace(':', ' h ') : null;
  return <section className="crm-tableau-chiffres" aria-label="Indicateurs de la période">
    <div className="crm-tableau-periode">
      <div className="crm-tableau-segments" role="group" aria-label="Période d’affichage">
        <button aria-pressed={trente && !edition} onClick={() => { choisir({mode:'trente'}); setEdition(false); }}>30 derniers jours</button>
        <button aria-pressed={enMois && !edition} onClick={() => { choisir({mode:'mois'}); setEdition(false); }}>Mois en cours</button>
        <button aria-pressed={edition} onClick={() => setEdition(true)}>Période…</button>
      </div>
      {edition && <form className="crm-tableau-dates" onSubmit={e => { e.preventDefault(); afficher(); }} noValidate>
        <Champ label="Du" type="date" min="2025-01-01" max={aujourdHui} value={debutSaisi} onChange={e => setDebutSaisi(e.target.value)} />
        <Champ label="Au" type="date" min="2025-01-01" max={aujourdHui} value={finSaisie} onChange={e => setFinSaisie(e.target.value)} />
        <button>Afficher</button><button type="button" onClick={() => { const m = bornesMois(ajouterJours(mois.debut, -1)); afficher(m.debut, m.fin); }}>Mois dernier</button>
        <button type="button" onClick={() => afficher(ajouterJours(aujourdHui, -7), ajouterJours(aujourdHui, -1))}>7 derniers jours</button>
        {erreurDates && <p role="alert" className="crm-tableau-erreur-dates">{erreurDates}</p>}
      </form>}
    </div>
    <p>{libellePeriode(debut, fin)} · {trente ? 'calcul de la nuit' : lecture ? `chiffres lus à ${lecture}` : chargement ? 'lecture en cours…' : 'lecture indisponible'}</p>
    {periode.erreur && !trente && <p role={i ? "status" : "alert"} className={i ? "crm-tableau-rafraichissement" : undefined}>{periode.erreur} <button onClick={() => setRevision(n => n + 1)}>Réessayer</button></p>}
    {trente && !i && <Vide>Aucun indicateur global disponible. L’administration peut lancer le calcul dans les réglages.</Vide>}
    <div aria-busy={chargement}>
      <article className={`crm-tableau-ca${enMois ? ' crm-tableau-ca-mois' : ''}`}>
        <div><small>{trente ? 'Chiffre d’affaires, 30 derniers jours' : enMois ? `Chiffre d’affaires de ${libelleMois(aujourdHui.slice(0,7)).complet}` : 'Chiffre d’affaires de la période'}</small><strong className="crm-tableau-montant">{valeur(i?.ca)}</strong></div>
        <div className="crm-tableau-objectif">
          {objectif > 0 && i && <><Progression valeur={i.ca / objectif} label="Atteinte de l’objectif" repere={attendu == null ? null : attendu / objectif} />
            <p>{pourcent(i.ca / objectif)} de l’objectif {trente || enMois ? 'mensuel' : 'de la période'} de {euros(objectif)}</p>
            <p>{i.ca <= objectif ? `Reste ${euros(objectif - i.ca)}` : `Objectif dépassé de ${euros(i.ca - objectif)}`}</p>
            {attendu != null && <p>Attendu ce soir : {euros(attendu)} (écart {eurosSignes(i.ca - attendu)})</p>}
          </>}
          {projection != null && <p>À ce rythme : {euros(projection)} fin {libelleMois(aujourdHui.slice(0,7)).complet.split(' ')[0]}</p>}
        </div>
      </article>
      <div className="crm-tableau-secondaires">
        <Carte titre="CA par jour ouvré" valeur={valeur(i?.ca_jour_ouvre)}>{chargement ? '…' : quotidien != null && Number.isFinite(quotidien) ? enMois ? `il faut ${euros(quotidien)} par jour pour finir à l’objectif` : `objectif : ${euros(quotidien)} par jour` : 'jours ouvrés de la période'}</Carte>
        <Carte titre="Pharmacies actives" valeur={chargement ? 'Calcul…' : nombre(i?.pharmacies_actives)}>{chargement ? '…' : i?.ca_moyen == null ? '' : `${euros(i.ca_moyen)} en moyenne`}</Carte>
        <Carte titre="Demandes servies" valeur={chargement ? 'Calcul…' : pourcent(service?.part_servie)}>
          {service ? <>{service.part_servie != null && <Progression valeur={service.part_servie} label="Part des demandes servies" />}{service.demandes != null ? `${nombre(service.servies)} sur ${nombre(service.demandes)} demandes` : 'part des demandes livrées'}{couverture && <p>{couverture}</p>}</> : chargement ? 'Lecture de l’historique…' : indisponible}
        </Carte>
        <Carte titre="Valeur non servie" valeur={valeur(service?.non_servi)}>{service ? <>demandée et non livrée{couverture && <p>{couverture}</p>}</> : chargement ? 'Lecture de l’historique…' : indisponible}</Carte>
        {admin && <Carte titre="Marge" valeur={!trente && !marge.donnees && !marge.erreur ? 'Calcul…' : euros(margeValeur)}>{marge.erreur && !trente ?  <>{marge.erreur} <button onClick={() => setRevision(n => n + 1)}>Réessayer</button></> : margeTaux == null ? 'sur les lignes avec coût connu' : `${pourcent(margeTaux)} du CA`}</Carte>}
      </div>
    </div>
    <CourbeCA key={`${choix.mode}:${debut}:${fin}`} axe={axe} precedent={precedent} libellePrecedent={libellePrecedent} legendePrecedent={legendePrecedent} lignes={lignes} trajectoire={trajectoire} cumul={!trente} objectif={trente ? objectif : null} />
  </section>;
}

export function TableauBord({ appel, peut, naviguer, utilisateur, sousVue }) {
  const actif = sousVue === 'objectifs' ? 'objectifs' : 'activite';
  return <><Onglets onglets={{activite:'Activité', objectifs:'Objectifs et plans'}} actif={actif}
    changer={cle => naviguer('Tableau de bord',null,cle === 'activite' ? null : cle)} />
    {actif === 'objectifs' ? <Objectifs {...{appel, peut, naviguer, utilisateur}} /> : <Activite {...{appel, peut}} />}</>;
}
function Activite({ appel, peut }) {
  const e = useEcriture(appel), etat = useEcran(appel, 'tableau', e.revision), d = etat.donnees, equipe = d?.equipe || [];
  return <Cadre titre={<>Tableau de bord <Aide ecran="tableau" /></>} etat={etat} ecriture={e}>{d && <>
    <Chiffres appel={appel} global={d.global} admin={peut('marge', 'lire')} actualisation={e.revision} />
<h2>Répartition des comptes</h2><p>Dernier instantané de chaque compte non archivé ; prospects sans indicateur inclus dans « Non calculé ».</p><div className="crm-cartes">{[['profil','Par profil'],['action','Par action proposée'],['statut','Par statut']].map(([champ,label])=><article key={champ}><h3>{label}</h3><dl>{d.repartitions[champ].map(([k,v])=><div key={k}><dt>{champ==='statut' ? STATUTS[k] || k : k}</dt><dd>{v}</dd></div>)}</dl></article>)}</div>
    <h2>Pipeline</h2><div className="crm-table"><table><thead><tr><th>Étape</th><th>Opportunités</th><th>Montant mensuel</th><th>Pondéré</th></tr></thead><tbody>{d.pipeline.map(c=><tr key={c.etape}><td>{c.label}</td><td>{c.nombre}</td><td>{euros(c.total)}</td><td>{euros(c.pondere)}</td></tr>)}</tbody></table></div><p>Chance de réussite absente : contribution pondérée nulle. Les étapes gagnée et perdue restent distinguées.</p>
    <h2>Activité de l’équipe</h2><p>Activités terminées sur 7 et 30 jours glissants, par personne assignée (à défaut, auteur).</p>{!equipe.length ? <Vide>Aucune activité terminée sur cette période.</Vide> : <div className="crm-table"><table><thead><tr><th>Personne</th><th>7 jours</th><th>30 jours</th></tr></thead><tbody>{equipe.map(p=><tr key={p.personne}><td><Personne email={p.personne} /></td><td>{p.jours7}</td><td>{p.jours30}</td></tr>)}</tbody></table></div>}
  </>}</Cadre>;
}
