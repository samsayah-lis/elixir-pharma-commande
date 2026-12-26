import { useCallback, useState } from 'react';
import { Aide, Champ, Confirmation, Etat, Pastille, Personne, Tiroir, Vide, euros, useLecture } from './ui';
import { useEcriture } from './donnees';
import { jourMois, lireToutes } from './client';
import { LEXIQUE, libelle, libellePlan } from './lexique';
import './plans.css';

export const echeanceParis = d => d ? new Date(d).toLocaleString('fr-FR',{
  timeZone:'Europe/Paris', dateStyle:'short', timeStyle:'short',
}) : '—';

export default function PanneauAction({ activiteId, appel, peut, utilisateur, fermer, ouvrir }) {
  const ecriture = useEcriture(appel);
  // L'autorisation de contacter doit être relue même si le panneau a déjà été ouvert.
  const verifier = useCallback((action, params) => appel(action, params), [appel]);
  const etat = useLecture(verifier, 'plans.action', { id:activiteId }, ecriture.revision);
  const a = etat.donnees?.activite;
  const verifierAuteur = a?.statut === 'a_faire' && utilisateur.role !== 'lecture' &&
    !a.auteur_email && !peut('activites','terminer',a);
  return <Tiroir titre="Action à mener" ouvert={!!activiteId} fermer={fermer}>
    <div onCancel={e => e.stopPropagation()}>
      {verifierAuteur ? <AvecAuteur {...{appel,etat,peut,utilisateur,fermer,ouvrir,ecriture}} /> :
        <Vue key={activiteId} {...{ etat, peut, utilisateur, fermer, ouvrir, ecriture }} />}
    </div>
  </Tiroir>;
}

// plans.action donne la personne assignée. L'auteur peut aussi terminer l'action.
function AvecAuteur({ appel, etat, ...props }) {
  const d = etat.donnees;
  const lire = useCallback(async (action, params) => {
    const lignes = await lireToutes(appel,'activites',params.filtres);
    return { donnees:lignes.find(l => l.id === d.activite.id) };
  },[appel,d.activite.id]);
  const auteur = useLecture(lire,'activites.lister',{filtres:{compte_id:d.compte.id,statut:'a_faire'}},props.ecriture.revision);
  const activite = {...d.activite,auteur_email:auteur.donnees?.auteur_email};
  return <Vue {...props} etat={{...etat,donnees:{...d,activite}}} />;
}

const canaux = ['telephone','whatsapp','email','visite'];
const freins = Object.keys(LEXIQUE.frein);

function Contact({ contact, compte, ecriture }) {
  function sauver(e) {
    e.preventDefault();
    const champs = new FormData(e.currentTarget);
    const valeurs = { mobile:champs.get('mobile').trim() || null, canal_prefere:canaux[champs.get('canal')] || null };
    if (contact) ecriture.enregistrer('contacts.modifier', valeurs, contact);
    else ecriture.enregistrer('contacts.creer', { ...valeurs, compte_id:compte.id, nom:champs.get('nom'), principal:true });
  }
  return <details>
    <summary>{contact ? 'Modifier le contact principal' : 'Ajouter un contact principal'}</summary>
    <form className="crm-form" onSubmit={sauver}>
      {!contact && <Champ label="Nom" name="nom" required />}
      <Champ label="Mobile" name="mobile" type="tel" defaultValue={contact?.mobile || ''} />
      <Champ label="Canal préféré"><select name="canal" defaultValue={contact?.canal_prefere ? canaux.indexOf(contact.canal_prefere) : ''}>
        <option value="">Non renseigné</option>
        {canaux.map((c,i) => <option key={c} value={i}>{libelle('canal',c)}</option>)}
      </select></Champ>
      <button disabled={ecriture.busy}>Enregistrer le contact</button>
    </form>
  </details>;
}

function Controles({ inscription, compte, blocages, peut, ecriture }) {
  const tournee = compte.tournee && String(compte.tournee).trim() !== '0' && String(compte.tournee).trim();
  return <section className="crm-form">
    <h3>Prête à commander ?</h3>
    <p>Tournée · contrôle automatique {tournee ? <Pastille ton="ok">{tournee}</Pastille> :
      <Pastille ton="attention">À débloquer : attribuer une tournée</Pastille>}</p>
    {['compte_site','logiciel'].map(cle => {
      const fait = inscription.controle?.[cle]?.fait;
      if (cle === 'compte_site' && !fait && !blocages.some(b => b.code === cle))
        return <p key={cle}>Compte du site · contrôle automatique <Pastille ton="ok">OK</Pastille></p>;
      return <p key={cle}><label><input type="checkbox" checked={!!fait} disabled={ecriture.busy || !peut('plans','controler',inscription)}
        onChange={e => ecriture.enregistrer('plans.controler',{ cle, fait:e.target.checked },inscription)} />
        {cle === 'compte_site' ? 'Compte du site' : 'Logiciel'}</label></p>;
    })}
    {blocages.filter(b => b.code !== 'tournee').map(b => <Pastille key={b.code} ton="attention">{b.libelle}</Pastille>)}
  </section>;
}

function Moyens({ activite:a, compte, contact, lien_mailto, lien_whatsapp }) {
  const [avis, dire] = useState('');
  const numero = compte.telephone || contact?.telephone || contact?.mobile || compte.mobile;
  async function copier() {
    try { await navigator.clipboard.writeText(a.message); dire('Message copié.'); }
    catch { dire('Sélectionnez le texte pour le copier.'); }
  }
  return <div className="crm-actions">
    {a.canal === 'telephone' && (numero ? <a href={'tel:' + numero}>Appeler</a> : <span>Aucun numéro connu.</span>)}
    {a.canal === 'whatsapp' && lien_whatsapp && <a href={lien_whatsapp} target="_blank" rel="noreferrer">Ouvrir WhatsApp</a>}
    {a.canal === 'email' && lien_mailto && <button onClick={() => window.location.assign(lien_mailto)}>Ouvrir le brouillon d'e-mail</button>}
    {['whatsapp','email'].includes(a.canal) && a.message && <button onClick={copier}>Copier le message</button>}
    {avis && <span role="status">{avis}</span>}
  </div>;
}

function Resultat({ activite, choix, initial, ecriture, fermer }) {
  const [code, choisir] = useState(initial || '');
  const [demande, confirmer] = useState(null);
  function preparer(e) {
    e.preventDefault();
    const champs = new FormData(e.currentTarget);
    const donnees = { resultat_code:code, resultat:champs.get('note') };
    if (champs.get('frein')) donnees.frein = freins[champs.get('frein')];
    if (code === 'rappeler') donnees.rappel_le = new Date(champs.get('date')).toISOString();
    if (champs.has('opposition')) donnees.ne_plus_contacter = true;
    confirmer(donnees);
  }
  return <form className="crm-form" onSubmit={preparer}>
    <Champ label="Résultat obligatoire"><select required value={code ? choix.indexOf(code) : ''} onChange={e => choisir(choix[e.target.value] || '')}>
      <option value="">Choisir un résultat</option>
      {choix.map((c,i) => <option key={c} value={i}>{libelle('resultat',c)}</option>)}
    </select></Champ>
    {code === 'rappeler' && <Champ label="Date et heure de rappel dans les 60 prochains jours" name="date" type="datetime-local" required />}
    <Champ label={code === 'refus' ? 'Frein obligatoire' : 'Frein'}><select name="frein" required={code === 'refus'}>
      <option value="">—</option>
      {freins.map((c,i) => <option key={c} value={i}>{libelle('frein',c)}</option>)}
    </select></Champ>
    {code === 'refus' && activite.canal && <p><label><input name="opposition" type="checkbox" /> Ne plus contacter par ce canal</label></p>}
    <Champ label="Note"><textarea name="note" maxLength={20000} /></Champ>
    <button className="crm-btn-principal" disabled={ecriture.busy || !choix.includes(code)}>Terminer et planifier la suite</button>
    {demande && <Confirmation titre="Confirmer le résultat" action="Confirmer" annuler={() => confirmer(null)}
      texte={libelle('resultat',code) + (demande.ne_plus_contacter ? ' · Le refus de ce canal sera enregistré.' :
        code === 'envoye' ? ' · Confirmez que vous avez envoyé le message.' : code === 'refus' ? ' · La pharmacie quittera le plan en cours, le cas échéant.' : '')}
      confirmer={async () => {
        confirmer(null);
        if (await ecriture.enregistrer('activites.terminer',demande,activite)) fermer();
      }} />}
  </form>;
}

export function Vue({ etat, peut, utilisateur, fermer, ouvrir, ecriture = {}, resultat }) {
  if (etat.chargement || etat.erreur) return <><Etat etat={etat} />{etat.erreur && <button onClick={ecriture.recharger}>Réessayer</button>}</>;
  const d = etat.donnees;
  if (!d?.compte) return <Vide action={fermer} libelle="Fermer">Cette action est indisponible.</Vide>;
  const { activite:a, inscription:i, compte, contact, verification, repli, derniers_contacts = [] } = d;
  const temoin = i?.temoin;
  const autorise = !temoin && !d.interdit && verification?.ok;
  const refusAppel = a?.canal === 'telephone' && (verification?.code === 'opposition' || verification?.texte?.includes('message non envoyé'));
  const raison = d.interdit?.libelle || (refusAppel ? 'Cette pharmacie a demandé à ne plus être appelée.' : verification?.texte);
  const saisie = {...ecriture,busy:ecriture.busy || etat.rafraichissement};
  const agir = a?.statut === 'a_faire' && !temoin && utilisateur.role !== 'lecture' && peut('activites','terminer',a);
  const fin = jourMois(i?.sortie || i?.fin);
  return <div className="crm-plan-action">
    <h2>{compte.nom} <Aide ecran="action" /></h2>
    <p>{compte.ville} {contact?.nom} <button onClick={() => { fermer(); ouvrir(compte.id); }}>Voir la fiche</button></p>
    {i && <p>{libellePlan(i.plan,i.motif,i.plan_nom)} · {libelle('motif',i.motif)}</p>}
    {d.promotion && <p>{d.promotion.nom}</p>}
    {temoin && <Pastille ton="attention">Témoin{fin !== '—' ? " jusqu'au " + fin : ''} : ne pas solliciter pour cette action.</Pastille>}
    {a && <h3>{a.titre} · {echeanceParis(a.echeance)}</h3>}
    {a?.etapes_total > 0 && <p>Étape {a.rang_plan + 1} sur {a.etapes_total}</p>}
    {a?.canal && <p>{libelle('canal',a.canal)} {a.canal === 'whatsapp' && '· WhatsApp : vous envoyez, le CRM prépare.'}</p>}
    {(d.interdit || verification?.ok === false) && <p role="alert" className="crm-erreur">Ne pas contacter : {raison}</p>}
    {repli?.raison && <p>Prévu par {libelle('type_etape',repli.de)} ; {libelle('type_etape',a.canal === 'telephone' ? 'appel' : a.canal).toLowerCase()} à la place : {libelle('raison_repli',repli.raison)}.</p>}
    {autorise && a && <>
      {d.raisons?.map(r => <p key={r}>{r}</p>)}
      {a.script && <><h3>Guide</h3><p className="crm-notes">{a.script}</p></>}
      {d.produits?.length > 0 && <p>Produits à proposer · {d.produits.map(p => p.nom).join(', ')}</p>}
      {d.ecarts?.length > 0 && <><p>Piste de discussion, pas un montant à gagner.</p>
        {d.ecarts.map(e => <p key={e.famille}>{libelle('famille_ecart',e.famille)} · écart de {euros(e.ecart)}</p>)}</>}
      {d.objections?.map(o => <details key={o.objection}><summary>{o.objection}</summary>{o.reponse}</details>)}
      {a.objet && <h3>{a.objet}</h3>}
      {a.message && <p className="crm-notes crm-plan-message">{a.message}</p>}
      {agir && !etat.rafraichissement && <Moyens {...d} />}
      {i?.motif?.startsWith('inscrite_') && <Controles inscription={i} blocages={d.blocages || []} {...{compte,peut}} ecriture={saisie} />}
      {a.statut === 'a_faire' && utilisateur.role !== 'lecture' && peut('contacts', contact ? 'modifier' : 'creer',contact) &&
        <Contact key={contact?.version} {...{contact,compte}} ecriture={saisie} />}
    </>}
    {a?.notes && <><h3>Historique de cette action</h3><p className="crm-notes">{a.notes.replace(/^(\d{4})-(\d{2})-(\d{2})\b/gm,'$3/$2/$1')}</p></>}
    {agir && <Resultat key={String(autorise)} activite={a} choix={autorise ? d.resultats : ['sans_suite']}
      initial={autorise ? resultat : ''} fermer={fermer} ecriture={saisie} />}
    {ecriture.message && <p role="alert">{ecriture.message}</p>}
    <h3>Derniers contacts</h3>
    {!derniers_contacts.length && <p>Aucun contact enregistré.</p>}
    <ol className="crm-liste">{derniers_contacts.slice(0,5).map((c,n) => <li key={n}>
      <div>{jourMois(c.le)} · {c.canal && libelle('canal',c.canal)} · {c.titre}
        <p><Personne email={c.par} /> {c.resultat_code && libelle('resultat',c.resultat_code)}</p>
      </div></li>)}</ol>
  </div>;
}
