import Reclamations, { nombreOuvertes } from './Reclamations';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Analyse from './Analyse';
import PanneauAction from './PanneauAction';
import { CanalPrefere } from './Formulaires';
import { libelle, libellePlan } from './lexique';
import { useEcriture } from './donnees';
import { ajouterJours, TYPES, FONCTIONS, libelleMois, positionInfobulle } from './logique';
import { STATUTS, ETAPES, dateFr, jourMois, evolution, pourcent } from './client';
import { Aide, Confirmation, Onglets, Pastille, Personne, ChoixPersonne, Champ, Etat, Pagination, Vide, euros, useLecture } from './ui';
const TABS = { activites: 'Activité', analyse:'Analyse et prévisions', contacts: 'Contacts', opportunites: 'Opportunités', commandes: 'Commandes du site', factures: 'Factures', reclamations: 'Réclamations', informations: 'Informations' };
export default function FicheCompte({ id, appel, peut, utilisateur, retour, entrepotUrl, ouvrir }) {
  const [onglet, setOnglet] = useState('activites'), [activiteId, ouvrirAction] = useState(null);
  const { revision, message:retourEcriture, busy, enregistrer, recharger } = useEcriture(appel);
  const [refusExistant, signalerRefus] = useState(false);
  const message = refusExistant ? "Un refus est déjà en place pour ce moyen : rien n'a été ajouté." : retourEcriture;
  async function mutation(action, donnees, ligne) {
    signalerRefus(false);
    const resultat = await enregistrer(action, donnees, ligne);
    if (action === 'oppositions.creer' && resultat?.creee === false) signalerRefus(true);
    return resultat;
  }
  const suivi = useLecture(appel, 'intelligence.compte', { id }, revision);
  const score = suivi.donnees?.score, inscription = suivi.donnees?.inscription;
  const etat = useLecture(appel, 'comptes.lire', { id }, revision), ind = useLecture(appel, 'indicateurs.compte', { id }, revision);
  const reclamations = useLecture(appel, 'comptes.reclamations', { id }, revision);
  const c = etat.donnees, i = ind.donnees?.dernier?.donnees;
  return <section><button onClick={retour}>← Comptes</button><Etat etat={etat} /><p role="status" className="crm-message">{message}</p>{c && <>
    <header className="crm-titre"><div><small>{score?.etape_vie ? libelle('etape_vie',score.etape_vie) : STATUTS[c.statut]} · {c.ville || 'Ville non renseignée'}</small><h1>{c.nom} <Aide ecran="compte" /></h1>
      {score?.exclusion && <Pastille ton="danger">{libelle('exclusion',score.exclusion)}</Pastille>}
      {inscription && <SuiviPlan key={inscription.plan} {...{appel, inscription, score}} />}
      {suivi.erreur && <p role="alert">Suivi du plan indisponible. <button onClick={recharger}>Réessayer</button></p>}
      {reclamations.donnees?.etat === 'disponible' && <button className="crm-badge" onClick={() => setOnglet('reclamations')}>{nombreOuvertes(reclamations.donnees.reclamations)} réclamation(s) ouverte(s)</button>}{reclamations.erreur && <p>Réclamations indisponibles — consultez l’onglet pour réessayer.</p>}{entrepotUrl && <p><a href={entrepotUrl} target="_blank" rel="noopener noreferrer">Ouvrir l’outil entrepôt</a></p>}<p>Origine : {({annuaire:'Annuaire Santé',odoo:'Odoo',saisie:'Saisie'})[c.source] || 'Saisie'}{c.annuaire_maj && <> · Annuaire Santé mis à jour le {dateFr(c.annuaire_maj)}</>}</p><p>CIP {c.cip || '—'} · FINESS {c.finess || '—'}</p><p>Commercial : <Personne email={c.commercial_email} /> · Logiciel : {c.logiciel || 'Non renseigné'}</p><p>{c.etiquettes?.map(t => <span className="crm-badge" key={t}>{t}</span>)}</p></div><div><strong>{i?.profil || 'Profil non calculé'}</strong>{!suivi.donnees?.calcule && <p>{i?.action || 'Aucune action proposée'}</p>}</div></header>
    <Etat etat={ind} />{i ? <div className="crm-kpis">{[['CA 30 jours', euros(i.ca)], ['Évolution', pourcent(evolution(i.ca, i.prev))], ...(peut('marge','lire') ? [['Marge', euros(i.marge)]] : []), ['Références', i.refs], ['Jours facturés', i.jours], ['Non servi', euros(i.ns_fond + i.ns_cher + i.ns_glp)]].map(([nom,v]) => <div key={nom}><small>{nom}</small><strong>{v ?? '—'}</strong></div>)}</div> : !ind.chargement && <Vide>Aucun indicateur disponible pour ce compte.</Vide>}
    {i && <Indicateurs key={id} i={i} />}
    <Sollicitations key={'sollicitations-' + c.id} {...{c, appel, peut, utilisateur, revision, mutation, busy, recharger}} />
    <Onglets onglets={TABS} actif={onglet} changer={setOnglet} />
    {activiteId && <PanneauAction {...{activiteId, appel, peut, utilisateur, ouvrir}} fermer={() => { ouvrirAction(null); recharger(); }} />}
    <h2>{TABS[onglet]} {onglet === 'analyse' && <Aide ecran="analyse" />}</h2>
    {onglet === 'analyse' && <Analyse key={revision} compteId={id} {...{appel, peut, ouvrirAction}} />}
    {['activites','contacts','opportunites'].includes(onglet) && <Objets key={`${onglet}-${id}-${revision}`} {...{ onglet, id, appel, revision, ouvrirAction, peut, utilisateur, mutation, busy }} />}
    {onglet === 'reclamations' && <Reclamations etat={reclamations} recharger={recharger} />}
    {['commandes','factures'].includes(onglet) && <Documents key={onglet} {...{ appel, id, onglet }} />}
    {onglet === 'informations' && <Informations key={`${c.id}-${c.version}`} {...{ c, peut, mutation, busy, utilisateur }} />}
  </>}</section>;
}
function ListeIncomplete() {
  return <p role="status">Liste peut-être incomplète : les adresses du site n'ont pas pu être relues. Réessayez plus tard.</p>;
}

function RefusLeves({ appel, id, revision, dejaSignale }) {
  const lire = useCallback(async (action, params) => {
    const lignes = [];
    let incomplet = false;
    for (let page = 1; ; page++) {
      const { donnees } = await appel(action, { filtres:{...params.filtres, page} });
      if (donnees.rapprochement_incomplet) incomplet = true;
      if (!donnees.lignes?.length) break;
      lignes.push(...donnees.lignes.filter(l => l.leve_le));
      if (page * 100 >= donnees.total) break;
    }
    return { donnees:{lignes,incomplet} };
  },[appel]);
  const etat = useLecture(lire,'oppositions.lister',{filtres:{compte_id:id}},revision);
  return <><Etat etat={etat} />
    {etat.donnees?.incomplet && !dejaSignale && <ListeIncomplete />}
    {etat.donnees?.lignes.length === 0 && <p>Aucun refus levé.</p>}
    {etat.donnees?.lignes.map(l => <p key={l.id}><OrigineRefus ligne={l} /> · Levé le {dateFr(l.leve_le)} · {l.leve_motif}</p>)}
  </>;
}

function OrigineRefus({ ligne:l }) {
  return <><strong>{libelle('canal_opposition',l.canal)}</strong> · {dateFr(l.created_at)} · {libelle('source_opposition',l.origine ?? l.source)}
    {l.motif && <> · {l.origine === 'action' ? libelle('frein',l.motif) : l.motif}</>}</>;
}

function Sollicitations({ c, appel, peut, utilisateur, revision, mutation, busy, recharger }) {
  const autorise = peut('oppositions','lister');
  const [page, paginer] = useState(1);
  const etat = useLecture(appel,autorise ? 'oppositions.lister':'intelligence.etat',
    autorise ? {filtres:{compte_id:c.id, actives:true, page}} : {},revision);
  const [historique, deplier] = useState(false);
  const [edition, modifier] = useState(null);
  const [canal, choisir] = useState('email');
  const [confirmation, confirmer] = useState(null);
  const [bilan, afficher] = useState(null);
  if (etat.donnees?.schema === false) return null;
  const lignes = etat.erreur ? null : etat.donnees?.lignes;
  const levee = edition?.id && lignes?.some(l => l.id === edition.id);
  function ouvrir(cible) {
    confirmer(null);
    modifier(cible);
  }
  const moyens = ['email','whatsapp','telephone','push','visite','tous'].filter(canal =>
    (canal !== 'tous' || utilisateur.role === 'admin') && peut('oppositions','creer',{canal}));
  async function sauver(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (edition === 'effacer') {
      if (!c.archive || f.get('confirmation') !== 'EFFACER') return;
      const resultat = await mutation('comptes.effacer_communications',{confirmation:'EFFACER'},{id:c.id});
      if (resultat) { afficher(resultat); ouvrir(null); }
      return;
    }
    const motif = f.get('motif').trim();
    if (edition === 'creer') {
      if (!moyens.includes(canal) || (canal === 'tous' && !motif)) return;
      const resultat = await mutation('oppositions.creer',{compte_id:c.id, canal, ...(motif && {motif})});
      if (resultat && resultat.creee !== false) { paginer(1); ouvrir(null); }
    } else if (motif) confirmer({motif});
  }
  async function lever() {
    confirmer(null);
    if (await mutation('oppositions.lever',confirmation,edition)) { paginer(1); ouvrir(null); }
  }
  return <section className="crm-form crm-sollicitations">
    <h2>Sollicitations</h2>
    <p>Un refus prend effet tout de suite pour l'e-mail, WhatsApp et le téléphone ; pour une notification déjà programmée, au plus tard le lendemain.</p>
    <Etat etat={etat} />
    {etat.erreur && <button className="crm-btn-secondaire" onClick={recharger}>Réessayer</button>}
    {etat.donnees?.rapprochement_incomplet && <ListeIncomplete />}
    {!autorise && <p>En lecture seule, demandez à l’équipe de vérifier les refus avant tout contact.</p>}
    {autorise && lignes && <>
      {!lignes.length && <p>Aucun refus en cours.</p>}
      {lignes.map(l => <div className="crm-actions" key={l.id}><p><OrigineRefus ligne={l} /></p>
        {peut('oppositions','lever',l) && <button disabled={busy} onClick={() => ouvrir(l)}>Lever ce refus</button>}
      </div>)}
      {etat.donnees.total > 100 && <Pagination page={page} limite={100} total={etat.donnees.total} changer={paginer} />}
      <details onToggle={e => deplier(e.currentTarget.open)}><summary>Refus levés</summary>
        {historique && <RefusLeves {...{appel,revision}} id={c.id} dejaSignale={etat.donnees.rapprochement_incomplet} />}
      </details>
    </>}
    {autorise && <>
      <div className="crm-actions">
        {moyens.length > 0 && <button disabled={busy} onClick={() => ouvrir('creer')}>Enregistrer un refus</button>}
        {peut('comptes','effacer_communications',c) && (c.archive ?
          <button className="crm-btn-danger" disabled={busy} onClick={() => ouvrir('effacer')}>Effacer les communications</button> :
          <p>Archivez d'abord le compte pour effacer les communications.</p>)}
      </div>
      {(edition === 'creer' || levee || (edition === 'effacer' && c.archive)) && <form key={edition.id || edition} onSubmit={sauver}>
        {edition === 'effacer' ? <>
          <p>Les envois, les cibles et les indications calculées seront effacés. Les refus et le journal seront conservés.</p>
          <Champ name="confirmation" label="Saisissez EFFACER" required pattern="EFFACER" />
        </> : <>
          {edition === 'creer' ? <Champ label="Moyen"><select name="canal" value={canal} onChange={e => choisir(e.target.value)}>
            {moyens.map(m => <option key={m} value={m}>{libelle('canal_opposition',m)}</option>)}
          </select></Champ> : <p>Lever le refus · <OrigineRefus ligne={edition} />
            {edition.source === 'lien' && ' · Uniquement sur demande datée de la pharmacie.'}</p>}
          <Champ label={edition === 'creer' && canal !== 'tous' ? 'Motif facultatif':'Motif obligatoire'} name="motif"
            required={edition !== 'creer' || canal === 'tous'} pattern=".*\S.*" maxLength={1000} />
        </>}
        <div className="crm-actions">
          <button disabled={busy}>{edition === 'effacer' ? 'Confirmer l’effacement' : edition === 'creer' ? 'Enregistrer':'Confirmer la levée'}</button>
          <button type="button" onClick={() => ouvrir(null)}>Annuler</button>
        </div>
      </form>}
      {levee && confirmation && <Confirmation titre="Lever ce refus ?" texte={libelle('canal_opposition',edition.canal)+' · '+confirmation.motif}
        action="Lever" confirmer={lever} annuler={() => confirmer(null)} />}
    </>}
    {bilan && <p role="status">Effacement terminé · {bilan.envois} envoi{bilan.envois > 1 && 's'} · {bilan.cibles} cible{bilan.cibles > 1 && 's'} · {bilan.scores} fiche{bilan.scores > 1 && 's'} de calcul.
      {bilan.series === 'a_la_prochaine_nuit' && " L'historique de ventes sera retiré au prochain calcul de la nuit."}</p>}
  </section>;
}

function SuiviPlan({ appel, inscription, score }) {
  const { plan, motif, temoin, entree, rang, sequence } = inscription;
  const lecture = useLecture(appel,'plans.lire',{donnees:{code:plan}});
  const fiche = lecture.donnees?.plan, reglages = fiche?.reglages;
  let fin;
  if (temoin && entree && reglages?.duree_max_jours) {
    const dernier = {risque:45, decrochage:60, baisse:60, gamme:60, a_consolider:60, potentiel:90, manuel:reglages.reussite_jours}[motif];
    fin = ajouterJours(entree,Math.min(dernier ?? Infinity,reglages.duree_max_jours));
    if (motif === 'demarrage') {
      const jugement = score?.date_calcul && score.anciennete != null && ajouterJours(score.date_calcul,90-score.anciennete);
      if (!jugement || jugement < fin) fin = jugement;
    }
  }
  return <div><Pastille ton="info">Plan : {libellePlan(plan,motif,fiche?.nom)}
    {!temoin && rang < sequence?.length && ` · étape ${rang+1} sur ${sequence.length}`}</Pastille>
    {temoin && <p>Témoin{fin && " jusqu'au " + jourMois(fin)} : ne pas solliciter pour cette action.</p>}</div>;
}
function Objets({ onglet, id, appel, revision, ouvrirAction, peut, utilisateur, mutation, busy }) {
  const [page, setPage] = useState(1), [edition, setEdition] = useState(null), [form, setForm] = useState({});
  const etat = useLecture(appel, `${onglet}.lister`, { filtres: { compte_id: id, page, limite: 20, tri: onglet === 'activites' ? 'created_at' : 'updated_at', sens: 'desc' } }, revision);
  const changer = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const ouvrir = row => { setEdition(row || {}); setForm(row ? { ...row, ...(onglet === 'activites' ? { echeance: row.echeance ? new Date(new Date(row.echeance).getTime() - new Date(row.echeance).getTimezoneOffset() * 60000).toISOString().slice(0,16) : '' } : {}) } : onglet === 'activites' ? { type: 'appel', titre: '', assigne_email: utilisateur.email, statut: 'a_faire' } : onglet === 'contacts' ? { nom: '', prenom: '', fonction: 'autre', principal: false } : { titre: '', etape: 'a_qualifier' }); };
  async function sauver(e) {
    e.preventDefault();
    const champs = onglet === 'contacts' ? ['nom','prenom','fonction','telephone','mobile','email','canal_prefere','principal'] : onglet === 'activites' ? ['titre','type','echeance','assigne_email','notes'] : ['titre','etape','montant_mensuel_estime','probabilite','date_visee','motif_perte'];
    const donnees = Object.fromEntries(champs.filter(k => form[k] !== undefined).map(k => [k, form[k] === '' ? null : k === 'echeance' && form[k] ? new Date(form[k]).toISOString() : ['montant_mensuel_estime','probabilite'].includes(k) && form[k] != null ? Number(form[k]) : form[k]]));
    if (!edition.id) donnees.compte_id = id;
    if (await mutation(`${onglet}.${edition.id ? 'modifier' : 'creer'}`, donnees, edition.id ? edition : null)) { setEdition(null); setPage(1); }
  }
  const input = (k, label, type = 'text', required = false) => <Champ key={k} label={label} type={type} required={required} value={form[k] ?? ''} onChange={e => changer(k,e.target.value)} />;
  return <><div className="crm-actions">{peut(onglet, 'creer') && <button onClick={() => ouvrir(null)}>Ajouter {onglet === 'activites' ? 'une activité' : onglet === 'contacts' ? 'un contact' : 'une opportunité'}</button>}</div>
    {edition && <form className="crm-form" onSubmit={sauver}><h3>{edition.id ? 'Modifier' : 'Ajouter'}</h3><div className="crm-grille">
      {onglet === 'contacts' ? <>{input('nom','Nom','text',true)}{input('prenom','Prénom')}<Champ label="Fonction"><select value={form.fonction} onChange={e => changer('fonction',e.target.value)}>{Object.entries(FONCTIONS).map(([v,nom]) => <option key={v} value={v}>{nom}</option>)}</select></Champ>{input('telephone','Téléphone','tel')}{input('mobile','Mobile','tel')}<CanalPrefere value={form.canal_prefere} changer={changer} />{input('email','E-mail','email')}<label><input type="checkbox" checked={form.principal} onChange={e => changer('principal',e.target.checked)} />Contact principal</label></> : <>{input('titre','Objet','text',true)}{onglet === 'activites' ? <><Champ label="Type"><select value={form.type} onChange={e => changer('type',e.target.value)}>{Object.entries(TYPES).map(([v,nom]) => <option key={v} value={v}>{nom}</option>)}</select></Champ>{input('echeance','Échéance','datetime-local')}<Champ label="Personne assignée"><ChoixPersonne value={form.assigne_email} onChange={v => changer('assigne_email',v)} /></Champ><Champ label="Notes"><textarea value={form.notes || ''} onChange={e => changer('notes',e.target.value)} /></Champ></> : <><Champ label="Étape"><select value={form.etape} onChange={e => changer('etape',e.target.value)}>{Object.entries(ETAPES).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></Champ>{input('montant_mensuel_estime','Montant mensuel estimé (€)','number')}{input('probabilite','Chance de réussite (%)','number')}{input('date_visee','Date visée','date')}{form.etape === 'perdue' && <Champ label="Motif de perte"><textarea required value={form.motif_perte || ''} onChange={e => changer('motif_perte',e.target.value)} /></Champ>}</>}</>}
    </div><div className="crm-actions"><button disabled={busy}>Enregistrer</button><button type="button" onClick={() => setEdition(null)}>Annuler</button></div></form>}
    <Etat etat={etat} />{etat.donnees && <>{!etat.donnees.lignes.length && <Vide />}
      <ol className="crm-liste">{etat.donnees.lignes.map(r => <li key={r.id}><div><strong>{onglet === 'contacts' ? `${r.prenom || ''} ${r.nom}` : r.titre}</strong>
        {onglet === 'activites' && <><p>{TYPES[r.type] || libelle('type_etape',r.type)} · {dateFr(r.realise_at || r.created_at)} · {r.statut === 'fait' ? 'Terminé' : r.statut === 'annule' ? 'Annulé' : 'À faire'}</p><p>Échéance : {dateFr(r.echeance)} · Assigné à <Personne email={r.assigne_email} /></p><p className="crm-notes">{r.notes || (r.resultat_code ? libelle('resultat',r.resultat_code) : r.resultat)}</p></>}
        {onglet === 'contacts' && <><p>{FONCTIONS[r.fonction] || libelle('fonction',r.fonction)}{r.principal ? ' · Contact principal' : ''}</p><div className="crm-actions">{[r.telephone,r.mobile].filter(Boolean).map((tel,j) => <a key={j} href={`tel:${tel}`}>{tel}</a>)}{r.email && <a href={`mailto:${r.email}`}>{r.email}</a>}</div></>}
        {onglet === 'opportunites' && <p>{ETAPES[r.etape]} · {euros(r.montant_mensuel_estime)} / mois · {dateFr(r.date_visee)}</p>}</div>
        <div className="crm-actions">{onglet === 'activites' && ['plan','promotion'].includes(r.origine)
          ? <button onClick={() => ouvrirAction(r.id)}>Ouvrir l’action</button>
          : <>{peut(onglet,'modifier',r) && <button onClick={() => ouvrir(r)}>Modifier{onglet === 'opportunites' ? ' l’étape' : ''}</button>}{onglet === 'activites' && r.statut !== 'fait' && peut(onglet,'terminer',r) && <button disabled={busy} onClick={() => mutation('activites.terminer',{},r)}>Terminer</button>}</>}</div></li>)}</ol><Pagination page={page} limite={20} total={etat.donnees.total} changer={setPage} /></>}
  </>;
}
function Indicateurs({ i }) {
  const [deplie, setDeplie] = useState(false);
  const produits = [...(i.non_servis || [])].sort((a,b) => b.valeur - a.valeur);
  const listeId = useId();
  return <section className="crm-indicateurs" aria-label="Indicateurs du compte">
    <div className="crm-indicateurs-grille"><div><h3>CA des 13 derniers mois</h3><GraphiqueMois mois={i.ca_mois || []} /></div>
      <div><h3>Familles</h3><dl>{[['Fond de rayon', i.ca - i.cher - i.mj - i.glp], ['Spécialités chères',i.cher], ['Mounjaro',i.mj], ['Autres GLP-1',i.glp]].map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{euros(v)}</dd></div>)}</dl></div></div>
    <h3>Produits non servis</h3>{!produits.length ? <Vide>Aucun produit non servi.</Vide> : <><ul id={listeId}>{(deplie ? produits : produits.slice(0,5)).map(p => <li key={p.produit_id}>{p.nom || p.produit || p.produit_id} · {euros(p.valeur)}</li>)}</ul>{produits.length > 5 && <button aria-expanded={deplie} aria-controls={listeId} onClick={() => setDeplie(v => !v)}>{deplie ? 'Voir moins' : `Voir les ${produits.length - 5} autres`}</button>}</>}
  </section>;
}
function GraphiqueMois({ mois }) {
  const conteneur = useRef(null), bulleId = useId();
  const [largeur, setLargeur] = useState(650), [actif, setActif] = useState(null);
  useEffect(() => {
    const element = conteneur.current;
    const mesurer = () => setLargeur(element.getBoundingClientRect().width || 650);
    mesurer();
    const observer = new ResizeObserver(mesurer); observer.observe(element);
    const fermer = e => { if (!element.contains(e.target)) setActif(null); };
    document.addEventListener('pointerdown', fermer);
    return () => { observer.disconnect(); document.removeEventListener('pointerdown', fermer); };
  }, []);
  const max = Math.max(1, ...mois.map(m => m.ca)), pas = largeur / Math.max(1,mois.length);
  const sommet = m => 210 - Math.max(0,m.ca) / max * 130;
  const selection = mois[actif];
  const texte = m => `${libelleMois(m.mois).complet} : ${m.ca === 0 ? 'aucun achat' : `${euros(m.ca)} HT`}`;
  const position = selection && positionInfobulle({ centre: (actif + .5) * pas, sommet: sommet(selection), largeur });
  return <><div className="crm-mois" ref={conteneur} onPointerLeave={e => { if (e.pointerType === 'mouse' && !conteneur.current.contains(document.activeElement)) setActif(null); }} onPointerDown={e => { if (!e.target.closest('[data-mois]')) setActif(null); }}>
    <svg className="crm-chart crm-mois-svg" viewBox={`0 0 ${largeur} 245`} role="group" aria-label="Chiffre d’affaires mensuel HT">
      {mois.map((m,j) => { const label = libelleMois(m.mois,j === 0); return <g key={m.mois} data-mois={j} tabIndex={0} role="button" aria-label={texte(m)} aria-describedby={actif === j ? bulleId : undefined} className={actif === j ? 'crm-mois-actif' : ''}
        onPointerEnter={e => { if (e.pointerType !== 'touch') setActif(j); }} onPointerDown={() => setActif(j)} onFocus={() => setActif(j)} onBlur={() => setActif(null)}
        onKeyDown={e => { if (e.key === 'Escape') setActif(null); if (['Enter',' '].includes(e.key)) { e.preventDefault(); setActif(j); } }}>
        <title>{texte(m)}</title><rect className="crm-mois-cible" x={j * pas + 1} y="76" width={Math.max(1,pas - 2)} height="168" rx="3" />
        {m.ca > 0 && <rect className="crm-mois-barre" x={(j + .2) * pas} y={sommet(m)} width={pas * .6} height={210 - sommet(m)} rx="3" />}
        <text x={(j + .5) * pas} y="225" textAnchor="middle">{label.court}</text>{label.annee && <text x={(j + .5) * pas} y="240" textAnchor="middle">{label.annee}</text>}
      </g>; })}
    </svg>
    {selection && <div id={bulleId} role="tooltip" className="crm-mois-bulle" style={{ left:position.gauche, top:position.haut, width:position.largeur }}><strong>{libelleMois(selection.mois).complet}</strong><span>{selection.ca === 0 ? 'aucun achat' : `${euros(selection.ca)} HT`}</span></div>}
  </div>{!mois.length && <Vide>Aucune valeur mensuelle disponible.</Vide>}<details><summary>Valeurs mensuelles</summary><dl>{mois.map(m => <div key={m.mois}><dt>{libelleMois(m.mois).complet}</dt><dd>{euros(m.ca)}</dd></div>)}</dl></details></>;
}
function Documents({ appel, id, onglet }) {
  const etat = useLecture(appel, `comptes.${onglet}`, { id });
  return <><p>{onglet === 'commandes' ? 'Les 50 dernières commandes du site.' : 'Factures et avoirs validés des 12 derniers mois.'}</p><Etat etat={etat} />{etat.donnees && (!etat.donnees.length ? <Vide>Aucun document disponible.</Vide> : <div className="crm-table"><table><thead><tr><th>Numéro</th><th>Date</th><th>Type / résumé</th><th>Montant HT</th><th>État</th></tr></thead><tbody>{etat.donnees.map(r => <tr key={r.id}><td>{r.numero || r.id}</td><td>{dateFr(r.date)}</td><td>{onglet === 'commandes' ? `${r.lignes ?? '—'} lignes` : r.type === 'out_refund' ? 'Avoir' : 'Facture'}</td><td>{euros(r.montant_ht)}</td><td>{onglet === 'commandes' ? r.traite ? 'Traitée' : 'En attente' : r.envoye ? 'Envoyée' : 'Non envoyée'}</td></tr>)}</tbody></table></div>)}</>;
}
function Informations({ c, peut, mutation, busy, utilisateur }) {
  const [form, setForm] = useState({ ...c, etiquettes:(c.etiquettes || []).join(', ') }), [commercial, setCommercial] = useState(c.commercial_email || '');
  const propre = ['notes','etiquettes','groupement','logiciel','email'], odoo = ['nom','cip','siret','adresse','code_postal','ville','telephone','statut','source'];
  const labels = { notes:'Notes', etiquettes:'Étiquettes (séparées par des virgules)', groupement:'Groupement', logiciel:'Logiciel', email:'E-mail', nom:'Nom', cip:'CIP', siret:'SIRET', adresse:'Adresse', code_postal:'Code postal', ville:'Ville', telephone:'Téléphone', statut:'Statut', source:'Source', finess:'FINESS' };
  const editable = peut('comptes','modifier',c), champs = c.odoo_id ? propre : [...odoo,'finess',...propre];
  async function sauver(e) { e.preventDefault(); const d = {}; for (const k of champs) { if (k === 'statut' && utilisateur.role !== 'admin') continue; const valeur = k === 'etiquettes' ? form[k].split(',').map(v => v.trim()).filter(Boolean) : form[k] === '' ? null : form[k]; if (JSON.stringify(valeur) !== JSON.stringify(c[k] ?? null)) d[k] = valeur; } if (Object.keys(d).length) await mutation('comptes.modifier',d,c); }
  return <><p>Département : {c.departement || '—'}{c.odoo_id ? ' · Odoo' : ' (déduit du code postal)'}</p><form className="crm-form" onSubmit={sauver}><div className="crm-grille">{[...odoo,'finess',...propre].map(k => {
    const lecture = !editable || !champs.includes(k) || k === 'statut' && utilisateur.role !== 'admin';
    const value = form[k] || '';
    return <Champ key={k} label={`${labels[k]}${c.odoo_id && odoo.includes(k) ? ' · Odoo' : ''}`}>{k === 'statut' || k === 'source' ? <select disabled={lecture} value={value} onChange={e => setForm({ ...form,[k]:e.target.value })}>{Object.entries(k === 'statut' ? STATUTS : c.odoo_id ? { odoo:'Odoo' } : { saisie:'Saisie',annuaire:'Annuaire' }).map(([a,b]) => <option key={a} value={a}>{b}</option>)}</select> : k === 'notes' ? <textarea readOnly={lecture} value={value} onChange={e => setForm({ ...form,[k]:e.target.value })} /> : <input readOnly={lecture} type={k === 'email' ? 'email' : 'text'} value={value} onChange={e => setForm({ ...form,[k]:e.target.value })} />}</Champ>;
  })}</div>{editable && <button disabled={busy}>Enregistrer les informations</button>}</form>
    {peut('comptes','attribuer',c) && <form className="crm-actions" onSubmit={e => { e.preventDefault(); mutation('comptes.attribuer',{ commercial_email:commercial || null },c); }}><Champ label="Commercial"><ChoixPersonne value={commercial} onChange={setCommercial} /></Champ><button disabled={busy}>Attribuer</button></form>}
    {peut('comptes','archiver',c) && <button disabled={busy} onClick={() => mutation('comptes.archiver',{ archive:!c.archive },c)}>{c.archive ? 'Désarchiver' : 'Archiver'} le compte</button>}
  </>;
}
