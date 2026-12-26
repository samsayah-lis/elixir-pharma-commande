import { useEffect, useState } from 'react';
import { Aide, Champ, ChoixPersonne, Pagination, Pastille, Personne, Squelette, Vide, euros, useLecture } from './ui';
import { useDonnees } from './donnees';
import { libelle } from './lexique';
import { ajouterJours, jourParis } from './logique';
import { MODELES_PLANNING } from '../../netlify/functions/_crm-contenus';
import { ajouterJoursOuvres, joursOuvresEntre } from '../../netlify/functions/_crm-calendrier';

const date = d => d?.slice(0,10).split('-').reverse().join('/');
const taux = n => n == null ? '—' : n.toLocaleString('fr-FR',{style:'percent',maximumFractionDigits:1});
const nomCanal = (canaux, code) => canaux.find(c => c.code === code)?.libelle || libelle('canal',code);
const exclusions = {plan_perdue:true,plan_decrochage:true,refus_recent:true,inscrites:true};

export function Vue({ etat, lectureCandidats, peut, montrer, demander, page=1, paginer, recharger, calcul, busy }) {
  if (etat.chargement) return <Squelette/>;
  if (etat.erreur) return <Vide action={recharger} libelle="Réessayer">{etat.erreur}</Vide>;
  if (etat.schema === false) return <Vide>Script SQL non joué : le CRM fonctionne comme avant.</Vide>;
  const { lignes=[],total } = etat;
  const { candidats=[],calcule_le } = lectureCandidats?.donnees?.['promotions.candidats'] || etat;
  const creer = peut('promotions','creer');
  return <>
    <div className="crm-actions"><h2>Promotions <Aide ecran="promotions" /></h2>
      {creer && <button className="crm-btn-principal" onClick={() => montrer({})}>Nouvelle promotion</button>}
    </div>
    {!lignes.length && <Vide action={recharger} libelle="Actualiser">Aucune promotion pour le moment.</Vide>}
    <div className="crm-cartes">{lignes.map(p => <article key={p.id}>
      <Pastille>{libelle('statut_promotion',p.statut)}</Pastille>
      <h3>{p.nom}</h3><p>{libelle('type_promotion',p.type)}</p>
      <p>{date(p.debut)} – {date(p.fin)}</p>
      <p>{p.cibles} ciblées · {p.temoins} témoins</p>
      <p>{p.messages.a_valider} à valider · {p.messages.a_envoyer} à envoyer · {p.messages.faits} faits</p>
      <button onClick={() => montrer(p)}>Voir la promotion</button>
    </article>)}</div>
    {total > 20 && <Pagination {...{page,total,limite:20,changer:paginer}}/>}
    <h2>Produits candidats</h2>
    {lectureCandidats?.erreur ? <Vide action={recharger} libelle="Réessayer">{lectureCandidats.erreur}</Vide> :
      lectureCandidats?.chargement ? <Squelette/> : !calcule_le ? <Vide action={recharger} libelle="Actualiser">Le calcul n'a pas encore tourné.</Vide> : <>
      <small>données du {date(calcul?.donnees_du || calcule_le).slice(0,5)}</small>
      {!candidats.length ? <Vide>Aucun produit à proposer.</Vide> : <>
        {peut('promotions','suggerer') && <div className="crm-actions"><button disabled={busy} onClick={() => demander('Créer les promotions suggérées',
          'Trois brouillons seront créés pour relecture.','promotions.suggerer')}>Créer les promotions suggérées</button></div>}
        <ul className="crm-liste">{candidats.map(x => <li key={x.produit.id}>
          <div><strong>{x.produit.nom}</strong><p>{x.acheteuses} acheteuses · {taux(x.penetration)} des pharmacies · {x.cibles_potentielles} cibles possibles</p></div>
          {creer && <button onClick={() => montrer({produits:[x.produit]})}>Préparer une mise en avant</button>}
        </li>)}</ul>
      </>}
    </>}
  </>;
}

export default function Promotions({ appel, revision, ...props }) {
  const [page,paginer] = useState(1);
  const liste = useLecture(appel,'promotions.lister',{filtres:{page,limite:20}},revision);
  const candidats = useDonnees(appel,[],revision,['promotions.candidats']);
  const etat = liste.erreur || !liste.donnees ? liste : liste.donnees;
  return <Vue {...props} {...{etat,page,paginer}} lectureCandidats={candidats}/>;
}

function Resultats({ appel, recherche, produits, ajouter, menu }) {
  const lecture = useLecture(appel,'promotions.produits',{filtres:{recherche}});
  if (lecture.erreur) return <p role="alert">{lecture.erreur}</p>;
  if (!lecture.donnees) return <Squelette/>;
  const liste = lecture.donnees.produits.filter(p => !produits.some(x => x.id === p.id) &&
    (!menu || menu.produits.some(x => String(x.cip) === String(p.cip))));
  return liste.length ? <ul className="crm-liste">{liste.map(p => <li key={p.id}>
    <span>{p.nom} · {libelle('classe_contenu',p.classe)}</span>
    <button type="button" disabled={produits.length >= 30} onClick={() => ajouter([...produits,p])}>Ajouter</button>
  </li>)}</ul> : <p>Aucun autre produit trouvé.</p>;
}

function Recherche({ appel, menu, produits, ajouter }) {
  const [saisie,taper] = useState('');
  const [recherche,chercher] = useState('');
  useEffect(() => {
    const attente = setTimeout(() => chercher(saisie.trim()),250);
    return () => clearTimeout(attente);
  },[saisie]);
  return <>
    {menu ? <Champ label="Produit du menu"><select value={saisie} onChange={e => taper(e.target.value)}>
      <option value="">Choisir un produit</option>
      {menu.produits.map(p => <option key={p.cip} value={p.cip}>{p.nom}</option>)}
    </select></Champ> :
      <Champ label="Rechercher par nom ou CIP · 3 caractères au moins" value={saisie} onChange={e => taper(e.target.value)}/>}
    {recherche.length >= 3 && recherche === saisie.trim() && <Resultats key={recherche} {...{appel,menu,recherche,produits,ajouter}}/>}
  </>;
}

function Formulaire({ appel, promotion:p, canaux, montrer, busy, ecrire, annuler }) {
  const lecture = useDonnees(appel,[],0,['promotions.menus']);
  const menus = lecture.donnees?.['promotions.menus']?.menus || [];
  const [type,changer] = useState(p.type || 'mise_en_avant');
  const [cle,selectionner] = useState(p.menu_cle || '');
  const [produits,ajouter] = useState(p.produits || []);
  const [responsable,assigner] = useState(p.responsable_email || '');
  const menu = menus.find(m => m.cle === cle);
  const offre = type === 'offre_prix';
  const medicament = produits.some(x => x.classe !== 'hors_medicament');
  const audience = p.audience || {taille:100,exclusions,departements:[]};
  function sauver(e) {
    e.preventDefault();
    if (medicament && !offre) return;
    const f = new FormData(e.currentTarget);
    const donnees = {nom:f.get('nom'),type,debut:f.get('debut'),fin:f.get('fin'),canaux:f.getAll('canal'),
      produits:produits.map(({id,cip,nom}) => ({id,cip,nom})),conditions:f.get('conditions'),notes:f.get('notes'),
      objectif:f.get('objectif'), audience:{ taille:Number(f.get('taille')),inclure_acheteuses:f.has('inclure'),
        exclusions:Object.fromEntries(Object.keys(exclusions).map(k => [k,f.has(k)])),
        departements:f.get('departements').split(/[,\s]+/).filter(Boolean) }};
    donnees.responsable_email = responsable || null;
    if (!medicament) donnees.accroche = f.get('accroche');
    if (offre) donnees.menu_cle = cle;
    ecrire(p.id ? 'promotions.modifier':'promotions.creer',donnees,p.id ? p : undefined,montrer);
  }
  return <form className="crm-form" onSubmit={sauver}><fieldset disabled={busy}>
    <Champ label="Nom" name="nom" required maxLength={120} defaultValue={p.nom}/>
    <Champ label="Type"><select value={type} onChange={e => {changer(e.target.value); ajouter([]);}}>
      {['mise_en_avant','offre_prix'].map(t => <option key={t} value={t}>{libelle('type_promotion',t)}</option>)}
    </select></Champ>
    {offre && (lecture.erreur ? <p role="alert">{lecture.erreur}</p> : lecture.chargement ? <Squelette/> :
      <Champ label="Menu du site"><select value={cle} required onChange={e => {selectionner(e.target.value); ajouter([]);}}>
        <option value="">{menus.length ? 'Choisir le menu':'Aucun menu disponible'}</option>
        {menus.map(m => <option key={m.cle} value={m.cle}>{m.nom} · {libelle('etat_menu',m.etat)}</option>)}
      </select></Champ>)}
    <h3>Produits · {produits.length} / 30</h3>
    {produits.map(x => <div key={x.id}>{x.nom} · {libelle('classe_contenu',x.classe)} <button type="button" onClick={() => ajouter(produits.filter(y => y.id !== x.id))}>Retirer</button></div>)}
    {(!offre || menu) && <Recherche key={type+cle} {...{appel,produits,ajouter}} menu={offre ? menu : null}/>}
    <div className="crm-grille"><Champ label="Début" name="debut" type="date" defaultValue={p.debut || jourParis(new Date())} required/>
      <Champ label="Fin" name="fin" type="date" defaultValue={p.fin} required/></div>
    <Champ label="Accroche" name="accroche" maxLength={200} disabled={medicament} defaultValue={p.accroche}/>
    <small role="status">Restez sous 80 caractères si vous prévoyez une notification (160 caractères en tout).</small>
    <Champ label="Conditions" name="conditions" maxLength={500} defaultValue={p.conditions}/>
    <Champ label="Objectif" name="objectif" maxLength={500} defaultValue={p.objectif}/>
    <Champ label="Responsable"><ChoixPersonne value={responsable} onChange={assigner}/></Champ>
    <Champ label="Notes" name="notes" maxLength={2000} defaultValue={p.notes}/>
    <h3>Canaux</h3>
    {canaux.filter(c => c.actif || p.canaux?.includes(c.code)).map(c => <label key={c.code}>
      <input type="checkbox" name="canal" value={c.code} defaultChecked={p.canaux?.includes(c.code)}/> {c.libelle}</label>)}
    <h3>Destinataires</h3>
    <Champ label="Taille de la liste" type="number" min={20} max={500} required name="taille" defaultValue={audience.taille}/>
    <Champ label="Départements (numéros séparés par des virgules, par exemple 75, 92)" name="departements"
      pattern="[,\s]*(\d{2,3}([,\s]+\d{2,3})*)?[,\s]*" title="Saisissez des numéros de département, par exemple 75, 92" defaultValue={audience.departements.join(', ')}/>
    <label><input type="checkbox" name="inclure" defaultChecked={audience.inclure_acheteuses}/> Inclure les acheteuses</label>
    <strong>Écarter les pharmacies dans les cas suivants</strong>
    {Object.entries(audience.exclusions).map(([k,v]) => <label key={k}><input type="checkbox" name={k} defaultChecked={v}/> {libelle('ecart_audience',k === 'inscrites' ? 'inscrite':k)}</label>)}
    {medicament && !offre && <p role="alert">Un médicament se communique par son tarif : rattachez un menu du site.</p>}
    <div className="crm-actions"><button disabled={(medicament && !offre) || !produits.length || (offre && !menu)} className="crm-btn-principal">Enregistrer</button>
      {annuler && <button type="button" onClick={annuler}>Annuler</button>}</div>
  </fieldset></form>;
}

export function Mesure({ bilan, canaux=[], demarree=true }) {
  const { etat, mesure:m, effet_moyen:moyenne, phrases=[] } = bilan;
  const ensemble = m?.ensemble;
  return <section>
    <h3>{demarree ? libelle('etat_mesure',etat) : 'Pas encore démarrée'}</h3>
    {moyenne && <p>Moyenne des promotions terminées · écart {taux(moyenne.valeur)} ({taux(moyenne.bas)} à {taux(moyenne.haut)}, intervalle à 90 %). {libelle('conclusion',moyenne.conclusion)}</p>}
    {Object.values(phrases).map((texte,i) => <p key={i}>{texte}</p>)}
    {m?.temoins > 0 && m.ecart && <>
      <h4>Effet du ciblage individuel</h4>
      <p>Acheteuses parmi les ciblées · {taux(m.taux.ciblees)} contre {taux(m.taux.temoins)} parmi les {m.temoins} témoins.</p>
      <p>Écart · {taux(m.ecart.valeur)} ({taux(m.ecart.bas)} à {taux(m.ecart.haut)}, intervalle à 90 %). {libelle('conclusion',m.ecart.conclusion)}</p>
      <p>Différence de chiffre d’affaires · {euros(m.ca.difference)} (indicatif)</p>
    </>}
    {ensemble && <>
      <h4>Évolution d’ensemble</h4>
      <p>Avant · {ensemble.acheteuses_avant} acheteuses · {euros(ensemble.ca_avant)}</p>
      <p>Pendant · {ensemble.acheteuses_pendant} acheteuses · {euros(ensemble.ca_pendant)}</p>
      {etat === 'definitive' && <p>Après · {euros(ensemble.ca_apres)}</p>}
      <p>{libelle('terme','indice')} · {ensemble.indice == null ? '—' :
        (ensemble.indice-1).toLocaleString('fr-FR',{style:'percent',signDisplay:'exceptZero',maximumFractionDigits:0})} · {libelle('terme','attendu')} · {taux(ensemble.attendu_naturel)}</p>
      {m.non_ciblees && <p>Achats des pharmacies non ciblées, pour mémoire · {m.non_ciblees.acheteuses_pendant} acheteuses · {euros(m.non_ciblees.ca_pendant)}</p>}
      {Object.entries(m.canaux || {}).map(([k,v]) => <p key={k}>{nomCanal(canaux,k)} · {v.visees} visées · {v.joignables} joignables · {v.faits} faits</p>)}
    </>}
  </section>;
}

function Audience({ audience:a, canaux=[], promotion, calcul, autorise, demander, busy }) {
  const classement = {affinite:'Classement par affinité avec les produits.',panier:'Classement par taille du panier.',figee:'Liste arrêtée : ordre conservé.'}[a.classement];
  const [part,repartir] = useState(promotion.temoin_pct || 0);
  const nombre = part ? Math.ceil((a.ciblees+a.temoins)/Math.round(100/part)) : 0;
  const avertissement = nombre+(nombre > 1 ? ' pharmacies ne seront volontairement pas contactées' : ' pharmacie ne sera volontairement pas contactée')+' pendant la période.';
  const sans = 'Sans groupe de comparaison, le gain affiché est une estimation avant / pendant, pas une preuve.';
  return <section><h3>Destinataires</h3>
    {calcul?.donnees_du && <small>données du {date(calcul.donnees_du).slice(0,5)}</small>}
    <p>{a.total} pharmacies examinées · {a.ciblees} ciblées · {a.temoins} témoins</p>
    <p>{a.deja_visees_30j} des {a.ciblees} cibles ont déjà été visées par une promotion depuis 30 jours.</p>
    <p>{a.ecartees.pression || 0} pharmacies écartées car déjà sollicitées.</p>
    <h4>Écarts</h4>
    <dl>{Object.entries(a.ecartees).map(([k,v]) => <div key={k}><dt>{libelle('ecart_audience',k)}</dt><dd>{v}</dd></div>)}</dl>
    <h4>Pharmacies joignables</h4>
    <dl>{Object.entries(a.joignables).map(([k,v]) => <div key={k}><dt>{nomCanal(canaux,k)}</dt><dd>{v}</dd></div>)}</dl>
    <details><summary>Aperçu de la liste</summary>
      {classement && <p>{classement}</p>}
      {a.apercu.map(x => <p key={x.compte_id}>{x.rang}. {x.nom}</p>)}
    </details>
    {promotion.audience_figee_le && <p>Liste arrêtée le {date(promotion.audience_figee_le)}.</p>}
    {autorise && <div className="crm-form">
      <Champ label="Groupe de comparaison"><select value={part} onChange={e => repartir(+e.target.value)}>
        {[0,5,10,15,20,25,30].map(n => <option key={n} value={n}>{n} %</option>)}
      </select></Champ>
      <p>{avertissement}</p><p>{sans}</p>
      <button className="crm-btn-principal" disabled={busy || !a.ciblees} onClick={() => demander(libelle('terme','figer'),
        part ? avertissement:sans,'promotions.cibler',{temoin_pct:part},promotion)}>{libelle('terme','figer')}</button>
    </div>}
  </section>;
}

const aReprendre = m => !['annule','echec'].includes(m.statut);

export function planningSauve(p, messages, nom) {
  const premier = ajouterJoursOuvres(p.debut,0);
  function decalage(jour) {
    if (jour < p.debut) return -joursOuvresEntre(jour,ajouterJours(p.debut,-1));
    if (jour <= premier) return 0;
    // Le serveur compte le lendemain ouvré comme jour 1, même si le départ est fermé.
    return 1 + joursOuvresEntre(ajouterJours(p.debut,1),ajouterJours(jour,-1));
  }
  return {nom,lignes:messages.filter(aReprendre).map(m => ({
    canal:m.canal,heure:m.heure_prevue?.slice(0,5) || null,audience:m.audience,taille:m.taille ?? null,
    decalage:decalage(m.date_prevue),
  }))};
}

export function VueFiche({ etat, canaux=[], etatCanaux, calcul, peut, ouvrir, montrer, modifier, demander, ecrire, busy }) {
  const { promotion:p, menu, messages, audience, bilan } = etat;
  const actif = !['terminee','archivee'].includes(p.statut);
  const disponibles = etatCanaux?.reglages?.planning?.modeles || [];
  const choix = etat.plannings_types ?? [...MODELES_PLANNING,...disponibles];
  const autorise = actif && peut('promotions','cibler',p) && !messages.some(m =>
    ['email','whatsapp','push','telephone'].includes(m.canal) && ['valide','programme','en_cours','envoye'].includes(m.statut));
  return <>
    <h2>{p.nom}</h2><Pastille>{libelle('statut_promotion',p.statut)}</Pastille>
    <p>{libelle('type_promotion',p.type)} · {date(p.debut)} – {date(p.fin)}</p>
    <p>{p.canaux.map(k => nomCanal(canaux,k)).join(' · ')}</p>
    <p>Responsable · <Personne email={p.responsable_email}/></p>
    {p.type === 'offre_prix' && <p>Menu du site · {menu?.nom} <Pastille ton={menu?.etat === 'en_ligne' ? 'ok':'attention'}>{libelle('etat_menu',menu?.etat || 'introuvable')}</Pastille></p>}
    {p.produits.map(x => {
      const prix = menu?.produits.find(y => String(y.cip) === String(x.cip))?.prix;
      return <p key={x.id}><strong>{x.nom}</strong> · {libelle('classe_contenu',x.classe)}
        {prix != null && ' · '+Number(prix).toLocaleString('fr-FR',{style:'currency',currency:'EUR'})}</p>;
    })}
    {[p.accroche,p.conditions,p.objectif,p.notes].map((t,i) => t && <p key={i}>{t}</p>)}
    <div className="crm-actions">
      {actif && peut('promotions','modifier',p) && <button onClick={modifier}>Modifier</button>}
      {p.statut !== 'archivee' && peut('promotions','archiver',p) && <button disabled={busy} onClick={() => demander('Archiver','Les messages non partis seront annulés.','promotions.archiver',undefined,p)}>Archiver</button>}
    </div>
    {actif && peut('promotions','decaler',p) && <form className="crm-actions" onSubmit={e => {e.preventDefault(); ecrire('promotions.decaler',{jours:+e.currentTarget.jours.value},p);}}>
      <Champ label="Décalage en jours" name="jours" type="number" defaultValue="1" required/><button disabled={busy}>Décaler</button>
    </form>}
    {peut('promotions','dupliquer',p) && <form className="crm-actions" onSubmit={e => {e.preventDefault(); ecrire('promotions.dupliquer',{debut:e.currentTarget.debut.value},{id:p.id},r => montrer(r.promotion || r));}}>
      <Champ label="Début de la copie" name="debut" type="date" required/><button disabled={busy}>Dupliquer</button>
    </form>}
    {audience && <Audience {...{audience,canaux,promotion:p,calcul,autorise,demander,busy}}/>}
    <h3>Messages</h3>
    {actif && peut('promotions','proposer',p) && choix.length > 0 &&
      <form className="crm-actions" onSubmit={e => {e.preventDefault(); ecrire('promotions.proposer',{modele:e.currentTarget.planning.value},p);}}>
        <Champ label="Planning type"><select name="planning">{choix.map(x => <option key={x.code} value={x.code}>{x.nom}</option>)}</select></Champ>
        <button disabled={busy}>Proposer un planning</button>
        <small>Seuls les canaux prêts et cochés dans la promotion seront ajoutés en brouillon (tous les canaux prêts du planning si aucun n'est coché).</small>
      </form>}
    {!messages.length && <Vide>Aucun message prévu.</Vide>}
    {messages.map(m => <p key={m.id}><button onClick={() => ouvrir(m)}>{date(m.date_prevue)} · {nomCanal(canaux,m.canal)} · {m.titre} · {libelle('statut_message',m.statut)}</button></p>)}
    {actif && peut('messages','creer') && <button onClick={() => ouvrir({promotion:p,date_prevue:p.debut})}>Nouveau message</button>}
    {messages.some(aReprendre) && etatCanaux?.reglages && peut('canaux','regler') && <form className="crm-actions" onSubmit={e => {
      e.preventDefault();
      const modele = planningSauve(p,messages,e.currentTarget.nom.value);
      ecrire('canaux.regler',{cle:'planning',valeur:{modeles:[...disponibles,modele]}},{version:etatCanaux.version});
    }}><Champ label="Nom du planning type" name="nom" required/><button disabled={busy}>Enregistrer comme planning type</button></form>}
    {bilan && <Mesure bilan={bilan} canaux={canaux} demarree={!!bilan.mesure || !['brouillon','planifiee'].includes(p.statut)}/>}
  </>;
}

function Detail({ appel, selection, ...props }) {
  const [edition,modifier] = useState(false);
  const params = {id:selection.id};
  const fiche = useLecture(appel,'promotions.lire',params);
  const audience = useLecture(appel,'promotions.audience',params);
  const bilan = useLecture(appel,'promotions.mesure',params);
  if (fiche.erreur) return <Vide action={props.recharger} libelle="Réessayer">{fiche.erreur}</Vide>;
  if (!fiche.donnees) return <Squelette/>;
  if (edition) return <Formulaire {...props} appel={appel} promotion={fiche.donnees.promotion} annuler={() => modifier(false)}/>;
  return <>
    <VueFiche {...props} modifier={() => modifier(true)} etat={{...fiche.donnees,audience:audience.donnees,bilan:bilan.donnees}}/>
    {[audience,bilan].map((x,i) => x.erreur ? <Vide key={i} action={props.recharger} libelle="Réessayer">{x.erreur}</Vide> : x.chargement && <Squelette key={i}/>)}
  </>;
}

export function FichePromotion(props) {
  return props.selection.id ? <Detail {...props}/> : <Formulaire {...props} promotion={props.selection}/>;
}
