import React from "react";
import { Icone } from "../icons.jsx";
import { T } from "../theme.js";
import { liensOutils } from "../liens-outils.js";

// Liens externes du groupe « Outils » dans le tiroir (tablette, téléphone) : logiciel d'étiquettes, catalogue PDF.
// Chargé à la demande (hors du bundle principal) ; mêmes mesures que les entrées du tiroir (44 px au doigt).
export default function LiensOutils({ dc }) {
  return liensOutils(dc).map(([libelle, adresse, nom]) => (
    <a key={adresse} className="ex-menu" href={adresse} target="_blank" rel="noopener noreferrer"
      style={{ display: "flex", alignItems: "center", gap: 10, margin: "1px 10px", borderRadius: 22, color: T.inkSoft, padding: "10px 12px",
        minHeight: 44, boxSizing: "border-box", fontSize: 14, fontWeight: 500, lineHeight: 1.3, textDecoration: "none" }}>
      <span aria-hidden="true" style={{ width: 20, display: "inline-flex", justifyContent: "center", flexShrink: 0 }}><Icone nom={nom} taille={18} /></span>
      <span style={{ minWidth: 0, flex: 1 }}>{libelle}</span>
      <span aria-hidden="true" style={{ display: "inline-flex", color: T.inkMute }}><Icone nom="lien" taille={14} /></span>
    </a>
  ));
}
