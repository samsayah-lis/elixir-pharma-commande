import React, { useEffect, useId, useState } from "react";
import { Icone } from "../../icons.jsx";
import PaysageLivraison from "./PaysageLivraison.jsx";
import { requeteAssistant } from "../assistant/api.js";
import { prochaineLivraison, textesLivraison, dateLivraisonPanier } from "../../livraison.js";
import "./livraison.css";

// Une lecture partagée par identité, y compris les réponses nulles et les erreurs.
const modes = new Map();
function lireMode(identite) {
  let entree = modes.get(identite);
  if (!entree) {
    const controle = new AbortController();
    const admin = /^a(\d+)$/.exec(identite);
    const auth = admin ? { admin: true, odooId: Number(admin[1]) } : { admin: false };
    entree = { controle, lecteurs: 0, fini: false };
    entree.promesse = requeteAssistant("livraison", { auth, signal: controle.signal })
      .then(r => r.ok && ["tournee", "nuit", "chronopost"].includes(r.json?.mode) ? r.json.mode : null)
      .catch(() => null)
      .finally(() => { entree.fini = true; });
    modes.set(identite, entree);
  }
  entree.lecteurs++;
  return entree;
}

// Mode de livraison de l'identité : { pret, mode } (une seule lecture, partagée entre le bandeau et le panier)
function useModeLivraison(identite, quandLu) {
  const [lecture, setLecture] = useState(null);
  useEffect(() => {
    if (!identite) return undefined;
    let actif = true;
    const entree = lireMode(identite);
    entree.promesse.then(mode => {
      if (actif) { setLecture({ identite, mode }); quandLu?.(); }
    });
    return () => {
      actif = false;
      entree.lecteurs--;
      // Laisse React StrictMode reprendre la même requête pendant son remontage de contrôle.
      queueMicrotask(() => {
        if (!entree.lecteurs && !entree.fini) {
          entree.controle.abort();
          if (modes.get(identite) === entree) modes.delete(identite);
        }
      });
    };
  }, [identite]);   // eslint-disable-line react-hooks/exhaustive-deps -- quandLu : simple rappel
  const pret = !identite || lecture?.identite === identite;
  return { pret, mode: identite && pret ? lecture?.mode ?? null : null };
}

// Panier : rendu(date) reçoit « demain, mardi 15 décembre, avant 18 h », ou "" quand aucune règle ne s'applique
// (mode inconnu, lecture en cours ou en échec) — la même règle que le bandeau, jamais une autre date.
export function DateLivraison({ identite, rendu }) {
  const { mode } = useModeLivraison(identite);
  const maintenant = new Date();
  const p = prochaineLivraison(mode, maintenant);
  return rendu(dateLivraisonPanier(p, maintenant), p?.froid || "");
}

export default function Livraison({ identite }) {
  const titreId = useId();
  const [maintenant, setMaintenant] = useState(() => new Date());
  const { pret, mode } = useModeLivraison(identite, () => setMaintenant(new Date()));
  useEffect(() => {
    if (!mode) return undefined;
    let minuteur;
    const programmer = () => {
      minuteur = setTimeout(() => { setMaintenant(new Date()); programmer(); }, 60000 - Date.now() % 60000);
    };
    const retour = () => { if (!document.hidden) setMaintenant(new Date()); };
    programmer();
    document.addEventListener("visibilitychange", retour);
    return () => { clearTimeout(minuteur); document.removeEventListener("visibilitychange", retour); };
  }, [mode]);
  // réponse pas encore arrivée : même cadre, vide (place réservée) ; mode sans règle ou erreur : rien
  if (!pret) return <div className="acc-liv-bandeau" aria-hidden="true" />;
  const p = prochaineLivraison(mode, maintenant);
  if (!p) return null;
  const t = textesLivraison(p, maintenant);
  return <section className="acc-liv-bandeau" aria-labelledby={titreId}>
    <h2 id={titreId} className="acc-liv-lu">Prochaine livraison {t.quand.toLowerCase()}{t.precision ? ` ${t.precision}` : ""}. Commandez avant {t.limite}.{p.froid ? ` Produits froids : livrés avant ${p.froid}.` : ""}</h2>
    <div className="acc-liv-contenu" aria-hidden="true">
      <p className="acc-liv-surtitre"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" focusable="false"><path d="M2 5h12v12H2zM14 9h4l4 5v3h-8" /><circle cx="6" cy="18" r="2" /><circle cx="18" cy="18" r="2" /></svg>Prochaine livraison</p>
      <p className="acc-liv-titre">{t.quand} {t.precision && <span>{t.precision}</span>}</p>
      <p className="acc-liv-limite">Commandez avant <strong>{t.limite}</strong></p>
      <span className="acc-liv-reste" aria-hidden="true"><Icone nom="horloge" taille={17} />{t.reste}</span>
      {p.froid && <p className="acc-liv-froid">Produits froids : livrés avant {p.froid}</p>}
    </div>
    <PaysageLivraison />
  </section>;
}
