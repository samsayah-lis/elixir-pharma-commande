import React, { useEffect, useId, useRef, useState } from "react";
import { Icone } from "../icons.jsx";
import "./nav-haut.css";

export default function NavHaut({ groupes, catalogue, actif, aller, icone, stock }) {
  const [ouvert, setOuvert] = useState(null);
  const racine = useRef(null), panneau = useRef(null), boutons = useRef({});
  const id = useId();
  useEffect(() => { setOuvert(null); }, [actif]);
  useEffect(() => {
    if (ouvert === null) return;
    (panneau.current?.querySelector('[aria-current="page"]') || panneau.current?.querySelector("button"))?.focus();
    const fermerDehors = e => { if (!racine.current?.contains(e.target)) setOuvert(null); };
    const echapper = e => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOuvert(null);
        boutons.current[ouvert]?.focus();
      }
    };
    document.addEventListener("pointerdown", fermerDehors);
    document.addEventListener("keydown", echapper);
    return () => {
      document.removeEventListener("pointerdown", fermerDehors);
      document.removeEventListener("keydown", echapper);
    };
  }, [ouvert]);
  const choisir = key => {
    if (aller(key) !== false) {
      boutons.current[ouvert]?.focus();
      setOuvert(null);
    }
  };
  const groupe = groupes.find(g => g.title === ouvert);
  return (
    <nav ref={racine} className="ex-nav-haut" aria-label="Menus">
      <div className="ex-nav-barre">
        {groupes.map(g => g.title ? (
          <button type="button" key={g.title} ref={el => { boutons.current[g.title] = el; }}
            className="ex-nav-entree" data-actif={g.keys.includes(actif) || undefined}
            aria-expanded={ouvert === g.title} aria-controls={`${id}-${g.title}`}
            onClick={() => setOuvert(ouvert === g.title ? null : g.title)}>
            {g.title === "CATALOGUES" ? "Catalogues" : "Outils"}<span className="ex-nav-chevron" aria-hidden="true" />
          </button>
        ) : g.keys.filter(k => catalogue[k]).map(k => (
          <button type="button" key={k} className="ex-nav-entree" aria-current={actif === k ? "page" : undefined} onClick={() => choisir(k)}>{catalogue[k].label}</button>
        )))}
        <div className="ex-nav-contexte">
          <span className="ex-nav-vue" title={catalogue[actif]?.label}>{catalogue[actif]?.label || "Catalogue"}</span>
          {stock.maj && <span className="ex-nav-stocks num">stocks {new Date(stock.maj).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>}
          <button type="button" className="ex-nav-refresh" onClick={stock.rafraichir} disabled={stock.occupe || stock.enCours} aria-label="Actualiser les stocks"
            title={stock.occupe ? "Actualisation Odoo en cours (~40s)…" : "Forcer la mise à jour depuis Odoo"}>
            <Icone nom={stock.occupe ? "horloge" : "actualiser"} taille={13} />
          </button>
        </div>
      </div>
      {groupe && <div ref={panneau} id={`${id}-${ouvert}`} className="ex-nav-panneau" role="region" aria-label={ouvert === "CATALOGUES" ? "Catalogues" : "Outils"}>
        {groupe.keys.filter(k => catalogue[k]).map(k => <button type="button" key={k} className="ex-nav-tuile" title={catalogue[k].label}
          aria-current={actif === k ? "page" : undefined} onClick={() => choisir(k)}>
          <span className="ex-nav-icone" aria-hidden="true">{icone(k, catalogue[k])}</span><span className="ex-nav-libelle">{catalogue[k].label}</span>
        </button>)}
      </div>}
    </nav>
  );
}
