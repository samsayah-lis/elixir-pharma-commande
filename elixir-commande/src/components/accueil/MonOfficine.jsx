import React, { useId, useRef, useState } from "react";
import { Icone } from "../../icons.jsx";
import CipCell from "../ui/CipCell.jsx";
import { applyTiers } from "../../tiers.jsx";
import { trierAlertes } from "../../alertes-retour.js";
import { listes, palier } from "./mon-officine.js";
import "./mon-officine.css";

const ONGLETS = [["renouveler", "À renouveler"], ["retours", "De retour en stock"], ["favoris", "Favoris"]];
const VIDES = {
  renouveler: "Rien à renouveler pour l’instant. Vos produits commandés régulièrement sur le site apparaîtront ici.",
  retours: "Aucun produit de retour en stock. Sur un produit en rupture, cliquez sur « M’avertir du retour » : il apparaîtra ici à son retour.",
  favoris: "Aucun favori. Cliquez sur l’étoile d’un produit pour le retrouver ici.",
};
const euros = n => `${Number(n).toFixed(2).replace(".", ",")} €`;

export default function MonOfficine({ officine = {}, catalogue, catalogueCharge, stockData, qteAuPanier = {}, onAjouter, onModifier, onOuvrirPanier, naviguer, voirDansSaisie, regleSaisie }) {
  const [ouvert, setOuvert] = useState(false), [choix, setChoix] = useState(null);
  const [masques, setMasques] = useState(() => new Set());
  const [erreur, setErreur] = useState(""), [retrait, setRetrait] = useState(null);
  const [tout, setTout] = useState(false);   // liste longue (favoris) : 12 lignes, puis le reste à la demande
  const id = useId(), tabs = useRef({});
  const { retours, attente } = trierAlertes(officine.alertes?.lignes);
  const groupes = listes({ ...officine, retours, attente, masques }, catalogue, stockData);
  const premier = ONGLETS.find(([k]) => groupes[k].length)?.[0] || "renouveler";
  const actif = choix || premier;
  if (!catalogueCharge) return null;
  const compteurAttente = k => k === "retours" && groupes.attente.length > 0 ? <small> · {groupes.attente.length} en attente</small> : null;
  const ouvrir = k => { setChoix(k || premier); setOuvert(true); };
  const touche = (e, k) => {
    const disponibles = ONGLETS.map(([key]) => key);
    let i = disponibles.indexOf(k);
    if (e.key === "ArrowRight") i++;
    else if (e.key === "ArrowLeft") i--;
    else if (e.key === "Home") i = 0;
    else if (e.key === "End") i = disponibles.length - 1;
    else return;
    e.preventDefault();
    const prochain = disponibles[(i + disponibles.length) % disponibles.length];
    setChoix(prochain); tabs.current[prochain]?.focus();
  };
  const retirer = async l => {
    if (actif === "renouveler") { setMasques(s => new Set([...s, l.cip])); return; }
    setRetrait(l.cip); setErreur("");
    try {
      if (!await officine.alertes?.retirer(l.alerteCip)) setErreur(officine.alertes?.erreurs?.[l.alerteCip] || "Alerte non enregistrée, réessayez");
    } catch { setErreur("Alerte non enregistrée, réessayez"); }
    finally { setRetrait(null); }
  };
  return <section className="mo ex-carte" aria-labelledby={`${id}-titre`}>
    <div className="mo-entete">
      <h2 id={`${id}-titre`}>Pour mon officine</h2>
      {!ouvert && <div className="mo-compteurs">{ONGLETS.map(([k, label]) => <button type="button" key={k} onClick={() => ouvrir(k)} aria-controls={`${id}-contenu`} aria-expanded={false}>{label} <span className="mo-compte num">{groupes[k].length}</span>{compteurAttente(k)}</button>)}</div>}
      {ouvert && <button type="button" className="mo-catalogue" onClick={() => naviguer(catalogue?.laboratoires ? "laboratoires" : "saisie")}>Tout le catalogue →</button>}
      <button type="button" className="mo-deplier" aria-expanded={ouvert} aria-controls={`${id}-contenu`} onClick={() => ouvert ? setOuvert(false) : ouvrir()}>{ouvert ? "Replier" : "Afficher"}<Icone nom="suivant" taille={16} style={{ transform: `rotate(${ouvert ? -90 : 90}deg)` }} /></button>
    </div>
    <div id={`${id}-contenu`} hidden={!ouvert}>
      {ouvert && <>
        <div className="mo-onglets" role="tablist" aria-label="Pour mon officine">{ONGLETS.map(([k, label]) => <button type="button" key={k} ref={el => { tabs.current[k] = el; }} role="tab" id={`${id}-${k}`} aria-selected={actif === k} aria-controls={`${id}-panneau-${k}`} tabIndex={actif === k ? 0 : -1} onClick={() => setChoix(k)} onKeyDown={e => touche(e, k)}>{label} <span className="mo-compte num">{groupes[k].length}</span>{compteurAttente(k)}</button>)}</div>
        {ONGLETS.map(([k]) => <div key={k} role="tabpanel" id={`${id}-panneau-${k}`} aria-labelledby={`${id}-${k}`} hidden={actif !== k} tabIndex={0}>
          {actif === k && !groupes[k].length && <p className="mo-vide">{VIDES[k]}</p>}
          {actif === k && groupes[k].slice(0, tout ? undefined : 12).map(l => <Produit key={l.cip} l={l} favori={officine.favoris?.has(l.cip)} basculerFavori={officine.basculerFavori} qte={qteAuPanier[l.cip] || 0} regle={regleSaisie?.(l.cip)} onAjouter={onAjouter} onModifier={onModifier} onOuvrirPanier={onOuvrirPanier} voirDansSaisie={voirDansSaisie} retirer={k === "favoris" ? null : () => retirer(l)} retrait={retrait === l.cip} />)}
          {actif === k && !tout && groupes[k].length > 12 && <button type="button" className="mo-tout" onClick={() => setTout(true)}>Afficher les {groupes[k].length - 12} autres</button>}
          {actif === k && k === "retours" && groupes.attente.length > 0 && <>
            <h3 className="mo-attente-titre">En attente de retour <span className="mo-compte num">{groupes.attente.length}</span></h3>
            {groupes.attente.map(l => <div key={l.cip} className="mo-attente">
              <div className="mo-identite"><strong>{l.nom}</strong><CipCell cip={l.cip} /></div>
              <span>En attente de retour</span>
              <button type="button" className="mo-retirer" title="Retirer l’alerte" aria-label={`Retirer l’alerte : ${l.nom}`} disabled={!!officine.alertes?.enCours?.[l.alerteCip] || retrait === l.cip} onClick={() => retirer(l)}><Icone nom="fermer" taille={17} /></button>
            </div>)}
          </>}
          {k === "renouveler" && <p className="mo-note"><Icone nom="ampoule" taille={16} />Estimation fondée sur vos achats connus, sans accès au stock de l'officine.</p>}
        </div>)}
        <p className="mo-erreur" role="status">{erreur}</p>
      </>}
    </div>
  </section>;
}

function Produit({ l, favori, basculerFavori, qte, regle, onAjouter, onModifier, onOuvrirPanier, voirDansSaisie, retirer, retrait }) {
  const [proposee, setProposee] = useState(l.quantite);
  const quantite = qte > 0 ? qte : proposee;
  const pas = regle?.multiple > 1 ? regle.multiple : regle?.step > 1 ? regle.step : 1;
  const min = Math.max(1, regle?.min || 1);
  // Aucun plafond n'est déduit du stock : seule une borne exposée par la règle est utilisée.
  const max = Number.isFinite(regle?.max) && regle.max >= 0 ? regle.max : undefined;
  const modifier = brut => {
    let n = Math.max(0, Math.round(Number(brut) / pas) * pas);
    if (!Number.isFinite(n)) return;
    if (n > 0) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(n, Math.floor(max / pas) * pas);
    if (qte > 0) onModifier(l.cip, n);
    else setProposee(n);
  };
  // Au clic seulement : le préremplissage reste intact jusque-là, même pour un colis.
  const quantiteAjout = Math.max(min, Math.round(Math.max(quantite, pas) / pas) * pas);
  const ajoutImpossible = quantite <= 0 || (max !== undefined && quantiteAjout > max);
  const prix = applyTiers(l.pn, l.tiers, quantite);
  const suivant = palier(prix.next ? [prix.next] : []);
  const stock = l.rupture ? ["danger", "Rupture"] : l.stock?.dispo > 0 ? ["ok", "En stock"] : null;   // stock inconnu ou menu en précommande : aucune mention (comme les menus)
  return <div className="mo-produit">
    <button type="button" className="mo-favori" aria-pressed={!!favori} aria-label={`${favori ? "Retirer des favoris" : "Ajouter aux favoris"} : ${l.nom}`} onClick={() => basculerFavori?.(l.cip)}><Icone nom="favori" plein={!!favori} taille={20} /></button>
    <div className="mo-identite"><strong>{l.nom}</strong><div><CipCell cip={l.cip} />{l.labo && <span> · {l.labo}</span>}</div>{l.cadence && <p className="mo-cadence">{l.cadence}</p>}</div>
    <div className="mo-stock">{stock && <span className={`mo-stock-${stock[0]}`}><i aria-hidden="true" />{stock[1]}</span>}{max !== undefined && <small className="num">Max. {max}</small>}</div>
    <div className="mo-prix num">{prix.pn != null ? <strong>{euros(prix.pn)} <small>HT</small></strong> : null}{l.pct > 0 && <span className="mo-remise">−{String(Math.round(l.pct * 10) / 10).replace(".", ",")} %</span>}{suivant && <small>{suivant}</small>}</div>
    <div className="mo-actions">{l.commandable ? <>
      <div className="mo-quantite"><button type="button" disabled={quantite <= 0} aria-label={`Diminuer la quantité de ${l.nom}`} onClick={() => modifier(quantite - pas < min ? 0 : quantite - pas)}>−</button><input type="number" className="num" aria-label={`Quantité de ${l.nom}`} min="0" max={max} step={pas} value={quantite} onChange={e => modifier(e.target.value)} /><button type="button" disabled={max !== undefined && quantite + pas > max} aria-label={`Augmenter la quantité de ${l.nom}`} onClick={() => modifier(Math.max(min, quantite + pas))}>+</button></div>
      {qte > 0 ? <button type="button" className="mo-ajouter mo-au-panier" aria-label={`${l.nom} : ${qte} au panier, voir le panier`} title="Au panier : voir le panier" onClick={onOuvrirPanier}><Icone nom="coche" taille={18} /></button> : <button type="button" className="mo-ajouter" title="Ajouter au panier" disabled={ajoutImpossible} aria-label={`Ajouter au panier : ${l.nom}`} onClick={() => onAjouter({ cip: l.cip, name: l.nom, qty: quantiteAjout, pn: l.pn, pv: l.pv, discount: l.pct > 0 ? l.pct : 0, tiers: l.tiers })}><Icone nom="panier" taille={18} /></button>}
    </> : <button type="button" className="mo-saisie" onClick={() => voirDansSaisie(l.cip)}>{l.rupture ? "Voir dans la Saisie" : "Commander dans la Saisie"}<Icone nom="suivant" taille={14} /></button>}</div>
    {retirer && <button type="button" disabled={retrait} className="mo-retirer" aria-label={`Écarter ${l.nom}`} onClick={retirer}><Icone nom="fermer" taille={17} /></button>}
  </div>;
}
