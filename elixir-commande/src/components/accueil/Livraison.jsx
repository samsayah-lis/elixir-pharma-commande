import React, { useEffect, useId, useState } from "react";
import { Icone, CroixElixir } from "../../icons.jsx";
import { requeteAssistant } from "../assistant/api.js";
import { prochaineLivraison, textesLivraison } from "../../livraison.js";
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

function Paysage() {
  return <svg className="acc-liv-paysage" viewBox="0 0 480 240" aria-hidden="true" focusable="false">
    <circle cx="376" cy="49" r="29" fill="#f2e7c8" />
    <path d="M0 166Q80 66 194 147T480 120V240H0Z" fill="#c4ddd0" />
    <path d="M0 192Q115 129 249 175T480 151V240H0Z" fill="#a8c9b9" />
    <path d="M-15 225Q90 165 258 211T505 188" fill="none" stroke="#e9eee5" strokeWidth="36" />
    <path d="M-15 225Q90 165 258 211T505 188" fill="none" stroke="#93b1a6" strokeWidth="2" strokeDasharray="9 11" />
    <g stroke="#6e8f7e" strokeWidth="5"><path d="M49 172v-52M435 164v-55M308 157v-43" /></g>
    <g fill="#789e88"><ellipse cx="49" cy="116" rx="19" ry="30" /><ellipse cx="435" cy="104" rx="22" ry="34" /><ellipse cx="308" cy="109" rx="15" ry="24" /></g>
    <g transform="translate(327 100)">
      <rect width="79" height="68" rx="4" fill="#fbfcfc" />
      <path d="M-5 5 39-22 84 5Z" fill="#537f72" />
      <rect x="12" y="33" width="23" height="35" rx="2" fill="#b7d3ce" />
      <rect x="47" y="36" width="21" height="20" rx="2" fill="#d3e6df" />
      <path d="M40 11v18M31 20h18" stroke="#3c8869" strokeWidth="7" />
    </g>
    <g transform="translate(94 111)">
      <rect width="137" height="72" rx="8" fill="#0f2d3d" />
      <path d="M137 19h36l27 30v23h-63Z" fill="#fbfcfc" />
      <path d="M147 27h22l17 21h-39Z" fill="#a9cdc2" />
      <path d="M146 55h10" stroke="#537f72" strokeWidth="3" strokeLinecap="round" />
      <rect x="-4" y="66" width="207" height="9" rx="4" fill="#0f2d3d" />
      <CroixElixir x="18" y="19" taille={30} style={{ color: "#d7bb7f" }} />
      <text x="58" y="40" fill="#d7bb7f" fontFamily="sans-serif" fontSize="16" letterSpacing="2">ELIXIR</text>
      <g fill="#18333b" stroke="#e9eee5" strokeWidth="5"><circle cx="32" cy="76" r="13" /><circle cx="169" cy="76" r="13" /></g>
    </g>
    <path d="M235 55q7-8 14 0 7-8 14 0M291 37q6-7 12 0 6-7 12 0" fill="none" stroke="#537f72" strokeWidth="2" strokeLinecap="round" />
  </svg>;
}

export default function Livraison({ identite }) {
  const titreId = useId();
  const [lecture, setLecture] = useState(null);
  const [maintenant, setMaintenant] = useState(() => new Date());
  useEffect(() => {
    if (!identite) return undefined;
    let actif = true;
    const entree = lireMode(identite);
    entree.promesse.then(mode => {
      if (actif) { setLecture({ identite, mode }); setMaintenant(new Date()); }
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
  }, [identite]);
  const mode = identite && lecture?.identite === identite ? lecture.mode : null;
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
  if (identite && lecture?.identite !== identite) return <div className="acc-liv-bandeau" aria-hidden="true" />;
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
    <Paysage />
  </section>;
}
