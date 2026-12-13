import React, { useEffect, useState } from "react";
import { Icone } from "../../icons.jsx";
import { requeteAssistant } from "../assistant/api.js";
import "./bonjour.css";

// En-tête de l'accueil (maquette de Zineb, 13/12/2026) : « Bonjour, <pharmacie> », la date, et les commandes en cours
// (lien vers « Mes commandes »). Le nombre vient de mes-commandes?etat=en_cours : commandes dans Odoo pas encore sorties,
// plus celles du site pas encore visibles dans Odoo. Une lecture par identité et par 5 minutes ; en cas d'échec, pas de
// mention (jamais de « 0 commande » affiché à tort).
const DUREE_MS = 5 * 60e3;
const lectures = new Map();   // identité → { quand, promesse }
function commandesEnCours(identite) {
  const connue = lectures.get(identite);
  if (connue && Date.now() - connue.quand < DUREE_MS) return connue.promesse;
  const admin = /^a(\d+)$/.exec(identite);
  const auth = admin ? { admin: true, odooId: Number(admin[1]) } : { admin: false };
  const promesse = requeteAssistant("mes-commandes", { query: { etat: "en_cours" }, auth })
    .then(r => (r.ok && r.json && Number.isFinite(r.json.total) ? r.json.total + (Array.isArray(r.json.en_attente) ? r.json.en_attente.length : 0) : null))
    .catch(() => null);
  lectures.set(identite, { quand: Date.now(), promesse });
  promesse.then(n => { if (n === null) lectures.delete(identite); });   // échec : nouvelle lecture à la prochaine visite
  return promesse;
}

export default function Bonjour({ identite, nom, ouvrirMesCommandes, commander }) {
  const [enCours, setEnCours] = useState(null);
  useEffect(() => {
    let annule = false;
    setEnCours(null);
    if (identite && ouvrirMesCommandes) commandesEnCours(identite).then(n => { if (!annule) setEnCours(n); });
    return () => { annule = true; };
  }, [identite, !!ouvrirMesCommandes]);   // eslint-disable-line react-hooks/exhaustive-deps
  const date = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
  return (
    <div className="bj">
      <div className="bj-textes">
        <p className="bj-titre">Bonjour{nom ? `, ${nom}` : ""}</p>
        <p className="bj-ligne">
          <span>{date}</span>
          {enCours > 0 && <>
            <span className="bj-point" aria-hidden="true" />
            <button type="button" className="bj-commandes num" onClick={ouvrirMesCommandes}>
              {enCours} commande{enCours > 1 ? "s" : ""} en cours<Icone nom="suivant" taille={14} />
            </button>
          </>}
        </p>
      </div>
      {commander && <button type="button" className="bj-commander" onClick={commander}><Icone nom="plus" taille={16} />Commande rapide</button>}
    </div>
  );
}
