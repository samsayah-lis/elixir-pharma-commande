import React, { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Icone } from "../icons.jsx";
import "./nav-haut.css";
import { creerEtat, nouveaux, raccourcis, repartirOutils } from "../nav-catalogues-etat.js";
import { liensOutils } from "../liens-outils.js";

// L'accès au stockage lui-même peut être refusé par le navigateur.
const etatCatalogues = (() => { try { return creerEtat(localStorage); } catch { return creerEtat(null); } })();
const ID_PANNEAU = "ex-catalogues";
const ID_BOUTON = "ex-catalogues-bouton";
const clesCatalogues = (groupes, catalogue) => (groupes.find(g => g.title === "CATALOGUES")?.keys || []).filter(k => catalogue[k]);
const sansEmoji = texte => texte.replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0F\u200D\u20E3]/gu, "").trim();
// menus promo : icône = emoji choisi dans l'admin ; dans le panneau, une icône au trait (maquette de Zineb, 13/12/2026)
const auTrait = (i, taille = 18) => (typeof i === "string" ? <Icone nom="etiquette" taille={taille} /> : i);
const useCatalogues = () => useSyncExternalStore(etatCatalogues.abonner, etatCatalogues.lire);


export default function NavHaut({ groupes, catalogue, actif, aller, icone, stock, dc }) {
  const liens = liensOutils(dc);
  const { directs, outils } = repartirOutils(groupes, catalogue);
  const { replie, epingles, vus } = useCatalogues();
  const cles = clesCatalogues(groupes, catalogue);
  const inedits = nouveaux(cles, vus);
  const [ouvert, setOuvert] = useState(null);
  const [cartesOuvertes, setCartesOuvertes] = useState(false);
  const cartes = useRef(null), boutonCatalogues = useRef(null), focusCartes = useRef(false);
  const minuteries = useRef({ ouverture: null, fermeture: null });
  const annulerMinuteries = useCallback(() => {
    clearTimeout(minuteries.current.ouverture);
    clearTimeout(minuteries.current.fermeture);
  }, []);
  const fermerCartes = useCallback(() => {
    annulerMinuteries();
    setCartesOuvertes(false);
  }, [annulerMinuteries]);
  const focaliserCarte = () => (cartes.current?.querySelector('[aria-current="page"]') || cartes.current?.querySelector("button"))?.focus();
  const ouvrirCartes = (clavier = false) => {
    annulerMinuteries();
    setOuvert(null);
    focusCartes.current = clavier;
    setCartesOuvertes(true);
    if (clavier && cartesOuvertes) focaliserCarte();
  };
  const entrerCartes = e => {
    if (e.pointerType !== "mouse") return;
    annulerMinuteries();
    if (!cartesOuvertes) minuteries.current.ouverture = setTimeout(() => ouvrirCartes(), 120);
  };
  const quitterCartes = e => {
    if (e.pointerType !== "mouse") return;
    annulerMinuteries();
    minuteries.current.fermeture = setTimeout(fermerCartes, 250);
  };
  const racine = useRef(null), panneau = useRef(null), boutons = useRef({});
  const id = useId();
  useEffect(() => { setOuvert(null); fermerCartes(); }, [actif, fermerCartes]);
  useEffect(() => annulerMinuteries, [annulerMinuteries]);
  useEffect(() => {
    if (cartesOuvertes && focusCartes.current) focaliserCarte();
  }, [cartesOuvertes]);
  useEffect(() => {
    const fermerDehors = e => {
      if (!cartes.current?.contains(e.target) && !boutonCatalogues.current?.contains(e.target)) fermerCartes();
    };
    const echapper = e => {
      if (e.key !== "Escape") return;
      fermerCartes();
      if (cartesOuvertes) { e.preventDefault(); boutonCatalogues.current?.focus(); }
    };
    document.addEventListener("pointerdown", fermerDehors);
    document.addEventListener("keydown", echapper);
    return () => {
      document.removeEventListener("pointerdown", fermerDehors);
      document.removeEventListener("keydown", echapper);
    };
  }, [cartesOuvertes, fermerCartes]);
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
      fermerCartes();
    }
  };
  const avecOutils = outils.length > 0 || liens.length > 0;
  return (
    <nav ref={racine} className="ex-nav-haut" aria-label="Menus">
      <div className="ex-nav-barre">
        {catalogue.accueil && <button type="button" className="ex-nav-entree" aria-current={actif === "accueil" ? "page" : undefined} onClick={() => choisir("accueil")}>Accueil</button>}
        <button type="button" ref={boutonCatalogues} id={ID_BOUTON} className="ex-nav-entree" aria-expanded={!replie || cartesOuvertes} aria-controls={`${ID_PANNEAU}${cartesOuvertes ? ` ${id}-cartes` : ""}`}
          onPointerEnter={entrerCartes} onPointerLeave={quitterCartes}
          onKeyDown={e => { if (e.key === "ArrowDown") { e.preventDefault(); ouvrirCartes(true); } }}
          data-actif={cles.includes(actif) || undefined} onClick={() => { fermerCartes(); setOuvert(null); etatCatalogues.basculer(); }}>
          <Icone nom="menu" taille={18} />Catalogues &amp; promos{replie && <span className="ex-cat-compte ex-cat-or">{cles.length}</span>}
        </button>
        {replie && catalogue.laboratoires && <button type="button" className="ex-nav-entree" aria-current={actif === "laboratoires" ? "page" : undefined} onClick={() => choisir("laboratoires")}>Laboratoires</button>}
        {directs.map(cle => <button type="button" key={cle} className="ex-nav-entree"
          aria-current={actif === cle ? "page" : undefined} onClick={() => choisir(cle)}>{catalogue[cle].label}</button>)}
        {avecOutils && (
          <button type="button" ref={el => { boutons.current.OUTILS = el; }}
            className="ex-nav-entree" data-actif={outils.includes(actif) || undefined}
            aria-expanded={ouvert === "OUTILS"} aria-controls={`${id}-OUTILS`}
            onClick={() => { fermerCartes(); setOuvert(ouvert === "OUTILS" ? null : "OUTILS"); }}>
            Outils<span className="ex-nav-chevron" aria-hidden="true" />
          </button>
        )}
        <div className="ex-nav-contexte">
          <span className="ex-nav-vue" title={catalogue[actif]?.label}>{catalogue[actif]?.label || "Catalogue"}</span>
          {stock.maj && <span className="ex-nav-stocks num">stocks {new Date(stock.maj).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>}
          <button type="button" className="ex-nav-refresh" onClick={stock.rafraichir} disabled={stock.occupe || stock.enCours} aria-label="Actualiser les stocks"
            title={stock.occupe ? "Actualisation Odoo en cours (~40s)…" : "Forcer la mise à jour depuis Odoo"}>
            <Icone nom={stock.occupe ? "horloge" : "actualiser"} taille={13} />
          </button>
        </div>
      </div>
      {cartesOuvertes && <div ref={cartes} id={`${id}-cartes`} className="ex-nav-panneau ex-nav-cartes" role="region" aria-label="Catalogues et promos"
        onPointerEnter={entrerCartes} onPointerLeave={quitterCartes}>
        {cles.map(cle => <button type="button" key={cle} className="ex-nav-carte" aria-current={actif === cle ? "page" : undefined}
          style={{ "--cat-teinte": catalogue[cle].accent }} onClick={() => { etatCatalogues.voir(cle); if (aller(cle) !== false) fermerCartes(); }}>
          <span className="ex-nav-carte-icone" aria-hidden="true">{auTrait(icone(cle, catalogue[cle], 22), 22)}</span>
          <span className="ex-nav-carte-texte">
            <span className="ex-nav-carte-nom">{sansEmoji(catalogue[cle].label)}</span>
            {catalogue[cle].subtitle?.trim() && <span className="ex-nav-carte-sous-titre">{catalogue[cle].subtitle}</span>}
            <span className="ex-nav-carte-meta">
              <span>{catalogue[cle].products?.length > 0 && `${catalogue[cle].products.length} référence${catalogue[cle].products.length > 1 ? "s" : ""}`}</span>
              <span className="ex-nav-carte-etiquettes">
                {inedits.includes(cle) && <span className="ex-cat-nouveau">Nouveau</span>}
                {epingles.includes(cle) && <span aria-label="Épinglé"><Epingle pleine /></span>}
              </span>
            </span>
          </span>
        </button>)}
      </div>}
      {ouvert === "OUTILS" && avecOutils && <div ref={panneau} id={`${id}-${ouvert}`} className="ex-nav-panneau" role="region" aria-label="Outils">
        {outils.map(k => <button type="button" key={k} className="ex-nav-tuile" title={catalogue[k].label}
          aria-current={actif === k ? "page" : undefined} onClick={() => choisir(k)}>
          <span className="ex-nav-icone" aria-hidden="true">{icone(k, catalogue[k])}</span><span className="ex-nav-libelle">{catalogue[k].label}</span>
        </button>)}
        {/* liens externes (logiciel d'étiquettes, catalogue PDF) : nouvel onglet, la commande en cours reste ouverte */}
        {liens.map(([libelle, adresse, nom]) => <a key={adresse} className="ex-nav-tuile" href={adresse} target="_blank" rel="noopener noreferrer" onClick={() => setOuvert(null)}>
          <span className="ex-nav-icone" aria-hidden="true"><Icone nom={nom} taille={18} /></span><span className="ex-nav-libelle">{libelle}</span>
          <span className="ex-nav-externe" title="S'ouvre dans un nouvel onglet"><Icone nom="lien" taille={14} /><span className="ex-nav-lu"> (nouvel onglet)</span></span>
        </a>)}
      </div>}
    </nav>
  );
}

// double chevron du repli : bien visible (demande de Zineb, 13/12/2026), vers la gauche pour replier, la droite pour rouvrir
function Chevrons({ droite }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    style={droite ? { transform: "scaleX(-1)" } : undefined}><path d="m11 6-6 6 6 6" /><path d="m18 6-6 6 6 6" /></svg>;
}

function Epingle({ pleine }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill={pleine ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m14 3 7 7-3 1-3 5-2 1-6-6 1-2 5-3z" /><path d="m10 14-7 7" /></svg>;
}

export function PanneauCatalogues({ groupes, catalogue, actif, aller, icone, haut }) {
  const { replie, epingles, vus } = useCatalogues();
  const panneau = useRef(null), precedent = useRef(replie);
  const signature = JSON.stringify(clesCatalogues(groupes, catalogue));
  const cles = JSON.parse(signature);
  useEffect(() => { etatCatalogues.initialiser(JSON.parse(signature)); }, [signature]);
  useEffect(() => {
    if (precedent.current === replie) return;
    precedent.current = replie;
    if (replie) document.getElementById(ID_BOUTON)?.focus();
    else (panneau.current?.querySelector('[aria-current="page"]') || panneau.current?.querySelector('.ex-cat-entree'))?.focus();
  }, [replie]);
  const inedits = nouveaux(cles, vus);
  const position = { top: haut + 16, maxHeight: `calc(100vh - ${haut + 32}px)` };
  const mes = raccourcis(cles, epingles);
  const entree = (cle, raccourci) => <button type="button" className="ex-cat-entree" aria-current={actif === cle ? "page" : undefined}
    onClick={() => { etatCatalogues.voir(cle); aller(cle); }}>
    <span className="ex-nav-icone" aria-hidden="true">{auTrait(icone(cle, catalogue[cle]))}</span>
    <span className="ex-cat-libelle">{sansEmoji(catalogue[cle].label)}{!raccourci && inedits.includes(cle) && <span className="ex-cat-nouveau">Nouveau</span>}</span>
  </button>;
  if (replie) return <button type="button" id={ID_PANNEAU} className="ex-cat-rail" style={position}
    aria-label={`Afficher les catalogues et promos (${cles.length})`} aria-expanded="false" onClick={etatCatalogues.basculer}>
    <span className="ex-cat-replier"><Chevrons droite /></span><span className="ex-cat-compte ex-cat-or">{cles.length}</span>
    <span className="ex-cat-vertical">Catalogues &amp; promos</span>
    {inedits.length > 0 && <span className="ex-cat-vertical ex-cat-nouveautes">{inedits.length} {inedits.length === 1 ? "nouveauté" : "nouveautés"}</span>}
  </button>;
  return <aside ref={panneau} id={ID_PANNEAU} className="ex-cat-panneau" aria-label="Catalogues et promos" style={position}>
    {catalogue.laboratoires && <div className="ex-cat-laboratoires">{entree("laboratoires")}</div>}
    {/* catalogues épinglés : repris en tête, la liste complète garde son ordre (maquette de Zineb, 13/12/2026) */}
    {mes.length > 0 && <div className="ex-cat-raccourcis"><div className="ex-cat-titre"><h2>MES RACCOURCIS</h2></div>
      <ul className="ex-cat-liste">{mes.map(cle => <li key={cle}>{entree(cle, true)}</li>)}</ul></div>}
    <div className="ex-cat-titre"><h2>CATALOGUES &amp; PROMOS</h2><span className="ex-cat-compte">{cles.length}</span>
      <button type="button" className="ex-cat-replier" aria-label="Replier le panneau" title="Replier le panneau" onClick={etatCatalogues.basculer}><Chevrons /></button>
    </div>
    <ul className="ex-cat-liste">{cles.map(cle => <li key={cle}>
      {entree(cle)}
      <button type="button" className="ex-cat-epingle" aria-pressed={epingles.includes(cle)}
        aria-label={`${epingles.includes(cle) ? "Retirer de mes raccourcis" : "Ajouter à mes raccourcis"} : ${sansEmoji(catalogue[cle].label)}`}
        title={epingles.includes(cle) ? "Retirer de mes raccourcis" : "Ajouter à mes raccourcis"} onClick={() => etatCatalogues.epingler(cle)}><Epingle pleine={epingles.includes(cle)} /></button>
    </li>)}</ul>
  </aside>;
}
