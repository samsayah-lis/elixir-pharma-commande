import React, { useMemo, useState } from "react";
import { cleLabo, labosDuMenu, commandesLabo } from "../labo-menu.js";
import { cataloguesCorrespondants } from "../recherche-catalogues.js";
import { T, R, ui } from "../theme.js";
import { cartesVisibles } from "../labo-cartes.js";
import { Icone } from "../icons.jsx";
import EnteteVue from "./ui/EnteteVue.jsx";
import EtatVide from "./ui/EtatVide.jsx";

export function listeLabos(catalogue, sectionsLabo) {
  const labos = new Map();
  for (const [cleMenu, menu] of Object.entries(catalogue)) {
    if (!sectionsLabo.includes(cleMenu) && !menu.isPromo) continue;
    const liste = labosDuMenu(menu.products)[1];
    if (menu.isPromo && !commandesLabo(true, liste.length)) continue;
    for (const { cle, nom, n } of liste) {
      const labo = labos.get(cle) || { cle, nom, n: 0, menus: [] };
      labo.n += n;
      labo.menus.push({ cle: cleMenu, label: menu.label, n });
      labos.set(cle, labo);
    }
  }
  for (const labo of labos.values()) labo.menus.sort((a, b) => b.n - a.n);
  return [...labos.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
}

const bouton = { border: 0, background: "transparent", color: T.ink, font: "inherit", textAlign: "left", cursor: "pointer", width: "100%", minWidth: 0 };
function Tuile({ labo, onOuvrir }) {
  const multiple = labo.menus.length > 1;
  const contenu = <>
    <span aria-hidden="true" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: R.pill, background: T.mint, color: T.teal, fontWeight: 600, marginBottom: 10 }}>{labo.nom.slice(0, 2).toLocaleUpperCase("fr")}</span>
    <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere", fontSize: 13, fontWeight: 600, lineHeight: 1.4 }}>{labo.nom}</span>
    <span className="num" style={{ display: "block", fontSize: 12, color: T.inkMute, marginTop: 4 }}>{labo.n} référence{labo.n > 1 ? "s" : ""}</span>
  </>;
  const style = { ...bouton, background: T.paper, borderRadius: R.m, padding: 14, height: "100%", border: undefined };
  if (!multiple) return <button type="button" className="ex-carte" style={style} onClick={() => onOuvrir(labo)}>{contenu}</button>;
  return <div className="ex-carte" style={{ ...style, cursor: undefined }}>
    <button type="button" style={{ ...bouton, padding: 0 }} onClick={() => onOuvrir(labo)}>{contenu}</button>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
      {labo.menus.map(menu => <button key={menu.cle} type="button" className="ex-btn-discret num" style={{ border: 0, borderRadius: R.s, padding: "6px 8px", fontSize: 11, cursor: "pointer", overflowWrap: "anywhere", maxWidth: "100%" }} onClick={() => onOuvrir(labo, menu.cle)}>{menu.label} · {menu.n}</button>)}
    </div>
  </div>;
}

// avecVisuel : une autre carte de la rangée a une image → celle-ci reçoit un visuel de remplacement (rangée homogène)
function CarteUne({ carte, onMenu, avecVisuel }) {
  const [imageEnErreur, setImageEnErreur] = useState(null);
  const lignes = n => ({ display: "-webkit-box", WebkitLineClamp: n, WebkitBoxOrient: "vertical", overflow: "hidden" });
  return <button type="button" className="ex-carte" onClick={() => onMenu(carte.menu)}
    style={{ ...bouton, display: "flex", flexDirection: "column", height: "100%", minHeight: 44, padding: 0, background: T.paper, borderRadius: R.m, border: undefined, overflowWrap: "anywhere" }}>
    {carte.image && imageEnErreur !== carte.image && <span style={{ display: "block", width: "100%", aspectRatio: "16 / 9", background: T.surface, borderRadius: `${R.m}px ${R.m}px 0 0`, overflow: "hidden" }}>
      <img src={carte.image} alt="" loading="lazy" decoding="async" onError={() => setImageEnErreur(carte.image)} style={{ width: "100%", height: "100%", display: "block", objectFit: carte.remplir ? "cover" : "contain" }} />
    </span>}
    {avecVisuel && !(carte.image && imageEnErreur !== carte.image) && <span aria-hidden="true" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", aspectRatio: "16 / 9", background: T.mint, color: T.teal, borderRadius: `${R.m}px ${R.m}px 0 0` }}>
      <Icone nom={carte.promo ? "etiquette" : "flacon"} taille={44} epaisseur={1.4} />
    </span>}
    <span style={{ padding: 14, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, flex: 1 }}>
      {carte.badge && <span style={{ ...ui.badge("promo"), whiteSpace: "normal" }}>{carte.badge}</span>}
      <span className="ex-titre" style={{ ...lignes(2), fontSize: 16, fontWeight: 600 }}>{carte.titreAffiche}</span>
      {carte.texte && <span style={{ ...lignes(3), fontSize: 13, color: T.inkSoft }}>{carte.texte}</span>}
      <span style={{ marginTop: "auto", paddingTop: 4, color: T.teal, display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>{carte.promo ? "Voir l’offre" : "Voir le menu"}<Icone nom="suivant" taille={16} /></span>
    </span>
  </button>;
}

export default function Laboratoires({ catalogue, sections, onOuvrir, isMobile, cartes, menus, onMenu }) {
  const labos = useMemo(() => listeLabos(catalogue, sections), [catalogue, sections]);
  const [recherche, setRecherche] = useState("");
  const misesEnAvant = onMenu && menus ? cartesVisibles(cartes, catalogue, menus, import.meta.env?.DEV) : [];
  const terme = cleLabo(recherche);
  const visibles = labos.filter(l => l.cle.includes(terme));
  const groupes = new Map();
  for (const labo of visibles) {
    const initiale = labo.cle[0].toLocaleUpperCase("fr");
    if (!groupes.has(initiale)) groupes.set(initiale, []);
    groupes.get(initiale).push(labo);
  }
  const grille = liste => <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(auto-fill, minmax(180px, 1fr))", gap: 12 }}>{liste.map(labo => <Tuile key={labo.cle} labo={labo} onOuvrir={onOuvrir} />)}</div>;
  const titre = { fontSize: 16, fontWeight: 600, color: T.petrol, margin: "24px 0 12px" };
  return <>
    <EnteteVue titre="Laboratoires" sousTitre={`${labos.length} laboratoires · choisissez-en un pour voir ses produits`} />
    {!recherche.trim() && misesEnAvant.length > 0 && <section aria-label="À la une" style={{ marginBottom: 20 }}>
      <h2 style={titre}>À la une</h2>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
        {misesEnAvant.map((carte, i) => <CarteUne key={`${i}-${carte.menu}`} carte={carte} onMenu={onMenu} avecVisuel={misesEnAvant.some(c => c.image)} />)}
      </div>
    </section>}
    <input type="search" aria-label="Rechercher un laboratoire" placeholder="Rechercher un laboratoire…" value={recherche} onChange={e => setRecherche(e.target.value)} style={{ ...ui.input, maxWidth: 440 }} />
    {!terme && labos.length > 0 && <section><h2 style={titre}>Les plus fournis</h2>{grille([...labos].sort((a, b) => b.n - a.n).slice(0, 12))}</section>}
    {visibles.length ? [...groupes].map(([initiale, liste]) => <section key={initiale}><h2 style={titre}>{initiale}</h2>{grille(liste)}</section>) : <EtatVide titre="Aucun laboratoire ne correspond" />}
  </>;
}

export function RaccourcisLabos({ catalogue, sections, requete, onOuvrir, groupes, icone, onMenu }) {
  const labos = useMemo(() => listeLabos(catalogue, sections), [catalogue, sections]);
  const correspondants = labos.filter(l => l.cle.includes(cleLabo(requete))).slice(0, 6);
  const menus = groupes && icone && onMenu
    ? cataloguesCorrespondants(catalogue, groupes.filter(g => g.title).flatMap(g => g.keys), requete) : [];
  if (!correspondants.length && !menus.length) return null;
  return <>
    {menus.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 16 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: T.inkMute }}>Catalogues</span>
      {menus.map(cle => {
        const menu = catalogue[cle];
        const label = (typeof menu.label === "string" ? menu.label : "")
          .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3]/gu, "").replace(/\s+/g, " ").trim();
        return <button key={cle} type="button" className="ex-filtre num" style={{ ...ui.pill(false), background: undefined, color: undefined }} title={label} aria-label={`Ouvrir le catalogue ${label}`} onClick={() => onMenu(cle)}><span aria-hidden="true">{icone(cle, menu)}</span> {label}</button>;
      })}
    </div>}
    {correspondants.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 16 }}>
    <span style={{ fontSize: 12, fontWeight: 600, color: T.inkMute }}>Laboratoires</span>
    {correspondants.map(labo => <button key={labo.cle} type="button" className="ex-filtre num" style={{ ...ui.pill(false), background: undefined, color: undefined }} onClick={() => onOuvrir(labo)}>{labo.nom} · {labo.n} réf.</button>)}
    </div>}
  </>;
}
