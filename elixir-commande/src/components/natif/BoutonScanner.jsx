import React, { useRef, useState } from "react";
import { Icone } from "../../icons.jsx";
import { scanner } from "../../natif/scanner.js";

export default function BoutonScanner({ onCode, onMessage, style }) {
  const [lecture, setLecture] = useState(false);
  const verrou = useRef(false);
  async function lire() {
    if (verrou.current) return;
    verrou.current = true;
    setLecture(true);
    try {
      const resultat = await scanner();
      if (resultat.code) onCode(resultat.code);
      else if (resultat.refuse) onMessage?.("Autorisez l'appareil photo pour Elixir Pharma dans les Réglages du téléphone.");
      else if (resultat.inconnu) onMessage?.("Ce code n'est pas un code produit. Visez le code-barres ou le Datamatrix de la boîte.");
      else if (resultat.erreur) onMessage?.("Lecture impossible : réessayez.");
    } finally {
      verrou.current = false;
      setLecture(false);
    }
  }
  return <button type="button" aria-label="Scanner un code-barres" title="Scanner" disabled={lecture} onClick={lire}
    style={{ width: 40, height: 40, minWidth: 40, minHeight: 40, borderRadius: "50%", border: "none", padding: 0,
      display: "inline-flex", alignItems: "center", justifyContent: "center", background: "transparent", color: "inherit",
      cursor: lecture ? "wait" : "pointer", opacity: lecture ? 0.5 : 1, ...style }}><Icone nom="scanner" taille={22} /></button>;
}
