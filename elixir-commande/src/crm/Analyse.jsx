import { useCallback, useState } from 'react';
import { Champ, Confirmation, Pastille, Tiroir, Vide, euros, useLecture } from './ui';
import { useDonnees, useEcriture } from './donnees';
import { jourMois, dateFr, lireToutes } from './client';
import { ajouterJours } from './logique';
import { libelle } from './lexique';
import { Lecture, masquerAdresse, texte } from './Objectifs';
import Annuaire from './Annuaire';
import './objectifs.css';

function Previsions({ fiche, nomPlan }) {
  const { risque_niveau:niveau, risque_frequence:f, risque_taux_de_base:base, anciennete, etape_vie, alerte, plan_conseille:plan } = fiche;
  const frequence = Math.round(1/f) === 1
    ? `environ ${Math.round(10*f)} pharmacies sur 10 dans ce cas cessent`
    : `environ 1 pharmacie sur ${Math.round(1/f)} dans ce cas cesse`;
  const moyenne = base > 0 ? `, contre 1 sur ${Math.round(1/base)} en moyenne` : '';
  const ecarts = (fiche.ecart_detail || []).filter(e => ['ensemble','fond'].includes(e.famille) && e.ecart > 0)
    .filter((e,i,liste) => liste.findIndex(x => x.famille === e.famille) === i);
  return <>
    <div className="crm-actions">
      {etape_vie && <Pastille ton="info">{libelle('etape_vie',etape_vie)}</Pastille>}
      {alerte && <Pastille ton="attention">Indication · {libelle('alerte',alerte)}</Pastille>}
      {fiche.exclusion && <Pastille ton="danger">{libelle('exclusion',fiche.exclusion)}</Pastille>}
      {fiche.date_calcul && <small>données du {jourMois(fiche.date_calcul)}</small>}
    </div>
    {niveau && <section><h3>Prévision · Arrêt des commandes</h3>
      <p>{libelle('risque_niveau',niveau)}{f > 0
        ? ` : ${frequence} de commander dans les 45 jours${moyenne}.`
        : ' pour les 45 prochains jours.'}</p>
      {niveau === 'fort' && !fiche.exclusion && <p>Si vous appelez, privilégiez un appel de courtoisie.</p>}
    </section>}
    {(etape_vie === 'demarrage' || (anciennete != null && anciennete < 21)) &&
      <section><h3>Prévision · Démarrage</h3>
        <p>{fiche.demarrage == null && (anciennete == null || anciennete < 21) ? 'Trop tôt pour conclure.'
          : fiche.demarrage == null ? 'Prévision indisponible.' : 'Le démarrage est suivi pendant les trois premiers mois.'}</p></section>}
    {plan && <p><strong>Plan conseillé · {nomPlan(plan)}</strong> {libelle('motif',fiche.motif_conseille)}</p>}
    {plan === 'developpement' && fiche.croissance == null &&
      <p>Classement par l'écart aux pharmacies semblables seulement : pas encore de calcul.</p>}
    {!!fiche.raisons?.length && <section><h3>Pourquoi</h3><ul>{fiche.raisons.map((r,i) => <li key={i}>{texte(r)}</li>)}</ul></section>}
    {!!ecarts.length && <section><h3>Indication · Écarts aux pharmacies semblables</h3>
      <div className="crm-obj-grille">{ecarts.map(e => <article key={e.famille}>
        <h4>{libelle('famille_ecart',e.famille)}</h4>
        <p>Écart {euros(e.ecart)} · Repère {euros(e.repere)}</p>
        <small>Piste de discussion, pas un montant à gagner.</small>
      </article>)}</div></section>}
    {!!fiche.produits?.length && <section><h3>Produits recommandés</h3>
      <ul>{fiche.produits.slice(0,5).map(p => <li key={p.id}>{masquerAdresse(p.nom)}</li>)}</ul></section>}
  </>;
}

function finTemoin(i, fiche, reglages) {
  if (!i.entree || !reglages?.duree_max_jours) return null;
  const jours = {risque:45,decrochage:60,baisse:60,gamme:60,a_consolider:60,potentiel:90,manuel:reglages.reussite_jours};
  const fin = ajouterJours(i.entree,Math.min(jours[i.motif] ?? Infinity,reglages.duree_max_jours));
  if (i.motif !== 'demarrage') return fin;
  if (!fiche?.date_calcul || fiche.anciennete == null) return null;
  const jugement = ajouterJours(fiche.date_calcul,90-fiche.anciennete);
  return jugement < fin ? jugement : fin;
}

function Suivi({ inscription:i, fiche, nomPlan, reglage, activite, ouvrirAction, chargementSuivi }) {
  const fin = i.temoin && finTemoin(i,fiche,reglage);
  const etape = i.sequence?.[i.rang];
  return <section><h3>Plan en cours · {nomPlan(i.plan)}</h3>
    <Pastille ton="info">{libelle('statut_inscription',i.statut)}</Pastille> {libelle('motif',i.motif)}
    {i.temoin ? <p>Témoin{fin && " jusqu'au " + jourMois(fin)} : ne pas solliciter pour cette action.</p> : <>
      {etape && <p>Étape {i.rang+1} sur {i.sequence.length} · {masquerAdresse(etape.titre) || libelle('type_etape',etape.type)}</p>}
      {chargementSuivi ? <p role="status">Recherche de la prochaine action…</p> : activite ? <button className="crm-btn-principal" onClick={() => ouvrirAction(activite.id)}>
        Prochaine action · {masquerAdresse(activite.titre)} {jourMois(activite.echeance)}</button> : <p>Aucune action ouverte.</p>}
    </>}
  </section>;
}

function Recherche({ appel, recherche, compteId, choisir }) {
  const etat = useLecture(appel,'comptes.lister',{filtres:{recherche,limite:20,page:1,tri:'nom',sens:'asc'}});
  const lignes = etat.donnees?.lignes.filter(c => c.id !== compteId && c.odoo_id) || [];
  return <Lecture etat={etat}>
    {!lignes.length && <Vide>Aucune autre fiche trouvée.</Vide>}
    {lignes.map(c => <button key={c.id} onClick={() => choisir(c)}>{masquerAdresse(c.nom)} · {masquerAdresse(c.ville)} · CIP {c.cip || 'absent'}</button>)}
  </Lecture>;
}

function Fusion({ appel, compte, fusion, ecriture, peut }) {
  const [recherche, chercher] = useState(''), [cible, choisir] = useState(null);
  const annuler = () => choisir(null);
  const liee = !!fusion?.vers;
  if (!peut('comptes',liee ? 'defusionner' : 'fusionner')) return null;
  if (!liee && compte && !compte.odoo_id) return <p>Cette fiche n'est pas reliée à Odoo : utilisez les rapprochements de l'annuaire.</p>;
  return <details><summary>{liee ? 'Fiche fusionnée' : 'Fusion de fiches'}</summary>
    {!!fusion?.depuis?.length && <p>Fiches rattachées à celle-ci · {fusion.depuis.length}</p>}
    {liee ? <button disabled={!compte || ecriture.busy} onClick={() => choisir({})}>Défusionner</button> : <>
      <p>Les ventes de cette fiche seront regroupées avec celles de la fiche principale.</p>
      <form className="crm-actions" onSubmit={e => { e.preventDefault(); chercher(e.currentTarget.elements.nom.value.trim()); }}>
        <Champ label="Fiche principale (nom, ville ou CIP)" name="nom" required maxLength={100} />
        <button disabled={!compte || ecriture.busy}>Rechercher</button>
      </form>
      {recherche && <Recherche key={recherche} compteId={compte.id} {...{appel,recherche,choisir}} />}
    </>}
    {cible && <Confirmation danger titre={liee ? 'Détacher cette fiche ?' : 'Fusionner ces fiches ?'}
      texte={liee ? 'Cette fiche retrouvera son historique propre.' :
        `Rattacher ${masquerAdresse(compte.nom)} à ${masquerAdresse(cible.nom)} (CIP ${cible.cip || 'absent'}) ?`}
      action={liee ? 'Défusionner' : 'Fusionner'} annuler={annuler} confirmer={() => {
        ecriture.enregistrer(liee ? 'comptes.defusionner' : 'comptes.fusionner',liee ? undefined : {vers:cible.id},compte);
        annuler(); chercher('');
      }} />}
  </details>;
}

function SansPrevision({ fusion, donneesDu, compte, recharger }) {
  if (fusion?.vers) return <Vide>Cette fiche est rattachée à une autre pharmacie.</Vide>;
  if (!donneesDu) return <Vide action={recharger} libelle="Actualiser">Le calcul n'a pas encore tourné.</Vide>;
  if (compte && (!compte.odoo_id || compte.statut === 'prospect'))
    return <Vide>Pas d'historique d'achats : aucune analyse possible pour cette fiche.</Vide>;
  return <Vide>Pas encore de prévision pour cette pharmacie.</Vide>;
}

export function Vue({ etat, donneesDu, naviguer, appel, compteId, peut, ouvrirAction, plans=[], compte, reglage, activite, ecriture={}, erreurComplement, chargementSuivi }) {
  const [annuaire, montrer] = useState(false), [plan, choisir] = useState(null), [refus, signaler] = useState('');
  const { recharger, busy, message } = ecriture;
  const { score:fiche, inscription, historique=[], fusion, derniers_contacts=[], doublon_possible, calcule } = etat.donnees || {};
  const nomPlan = code => masquerAdresse(plans.find(p => p.code === code)?.nom) || libelle('modele_plan',code);
  const actifs = plans.filter(p => p.etat === 'actif');
  async function inscrire() {
    choisir(null); signaler('');
    const r = await ecriture.enregistrer('plans.inscrire',{code:plan,comptes:[compteId]});
    if (r?.ignorees?.length) signaler(libelle('raison_ignoree',r.ignorees[0].raison));
  }
  return <Lecture {...{etat,recharger}}><div className="crm-obj">
    {doublon_possible && <p><Pastille ton="attention">Doublon possible à trancher.</Pastille>{' '}
      <a href="#crm/reglages" onClick={e => { e.preventDefault(); montrer(true); }}>Voir les rapprochements</a></p>}
    <Tiroir titre="Rapprochements" ouvert={annuaire} fermer={() => { montrer(false); recharger(); }}>
      {peut('rapprochements','lister') ? <Annuaire appel={appel} /> : <p>Demandez à un administrateur de vérifier le rapprochement dans les réglages.</p>}
    </Tiroir>
    {erreurComplement && <p role="alert">{texte(erreurComplement)} <button onClick={recharger}>Réessayer</button></p>}
    {calcule && fiche ? <Previsions {...{fiche,nomPlan}} /> :
      <SansPrevision {...{fusion,donneesDu,compte,recharger}} />}
    {inscription ? <Suivi {...{inscription,fiche,nomPlan,reglage,activite,ouvrirAction,chargementSuivi}} /> :
      !fiche?.exclusion && !fusion?.vers && peut('plans','inscrire') && <section>
        <h3>Inscrire dans un plan</h3>
        {!actifs.length ? <p>Aucun plan actif pour le moment.</p> : <div className="crm-actions">
          {actifs.map(p => <button className="crm-btn-secondaire" key={p.code} disabled={busy} onClick={() => choisir(p.code)}>{nomPlan(p.code)}</button>)}
        </div>}
      </section>}
    {plan && <Confirmation titre="Inscrire dans un plan ?" texte={'Plan choisi : '+nomPlan(plan)} action="Inscrire" confirmer={inscrire} annuler={() => choisir(null)} />}
    {(message || refus) && <p role="status">{texte(refus || message)}</p>}
    <section><h3>Historique des inscriptions</h3>
      {!historique.length && <p>Aucune inscription terminée.</p>}
      {historique.map(i => <div className="crm-obj-ligne" key={i.id}>
        <strong>{nomPlan(i.plan)}{i.temoin && ' · Témoin'}</strong>
        <span>{dateFr(i.entree)} – {dateFr(i.sortie)}</span>
        <span>{libelle('statut_inscription',i.statut)}{i.motif_sortie && ' · '+libelle('motif_sortie',i.motif_sortie)}</span>
      </div>)}
    </section>
    <section><h3>Derniers contacts</h3>
      {!derniers_contacts.length && <p>Aucun contact enregistré.</p>}
      {derniers_contacts.slice(0,5).map((c,i) => <div key={i} className="crm-obj-ligne">
        <span>{jourMois(c.le)} · {libelle('canal',c.canal)}</span><strong>{masquerAdresse(c.titre)}</strong>
        <span>{c.resultat_code && libelle('resultat',c.resultat_code)} · {masquerAdresse(c.par)}</span>
      </div>)}
    </section>
    {naviguer && <div className="crm-actions">
      {(inscription || historique.length > 0 || fiche?.plan_conseille) &&
        <button onClick={() => naviguer("Plans d'action")}>Voir les plans</button>}
      {!!derniers_contacts.length && <button onClick={() => naviguer('Activités')}>Voir les activités</button>}
      {derniers_contacts.some(c => c.origine === 'promotion') &&
        <button onClick={() => naviguer('Communication',null,'promotions')}>Voir les promotions</button>}
    </div>}
    <Fusion {...{appel,compte,fusion,ecriture,peut}} />
  </div></Lecture>;
}

function AvecSuivi(props) {
  const { appel, compteId, etat, ecriture } = props;
  const i = etat.donnees.inscription;
  const activites = useCallback(async (action,{filtres}) => ({
    donnees:{lignes:await lireToutes(appel,'activites',filtres)},
  }),[appel]);
  const suivi = useLecture(i.temoin ? appel : activites,i.temoin ? 'plans.lire' : 'activites.lister',i.temoin ?
    {donnees:{code:i.plan}} : {filtres:{compte_id:compteId,statut:'a_faire',sens:'desc'}},ecriture.revision);
  return <Vue {...props} chargementSuivi={suivi.chargement} reglage={suivi.donnees?.plan?.reglages}
    activite={suivi.donnees?.lignes?.find(a => a.inscription_id === i.id)} erreurComplement={suivi.erreur || props.erreurComplement} />;
}

function Fiche(props) {
  const { appel, compteId:id, ecriture:{revision} } = props;
  const etat = useLecture(appel,'intelligence.compte',{id},revision);
  const compte = useLecture(appel,'comptes.lire',{id},revision);
  const plans = useDonnees(appel,[],revision,['plans.synthese']);
  const { inscription, activite } = etat.donnees || {};
  const Contenu = inscription && (inscription.temoin || activite === undefined) ? AvecSuivi : Vue;
  return <Contenu {...props} etat={etat} activite={activite} plans={plans.donnees?.['plans.synthese']?.plans}
    compte={compte.donnees} erreurComplement={plans.erreur || compte.erreur} />;
}

export default function Analyse({ compteId, appel, peut, ouvrirAction, naviguer }) {
  const ecriture = useEcriture(appel);
  const etat = useLecture(appel,'intelligence.etat',{},ecriture.revision);
  return <Lecture etat={etat} recharger={ecriture.recharger}>
    <Fiche key={compteId} donneesDu={etat.donnees?.donnees_du} {...{compteId,appel,peut,ouvrirAction,naviguer,ecriture}} />
  </Lecture>;
}
