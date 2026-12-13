import React from "react";
import { Icone } from "../icons.jsx";
import { ui, T, tone } from "../theme.js";

const style = { ...ui.btn("ligne", "s"), gap: 6, padding: "0 10px", borderRadius: 99, boxShadow: `inset 0 0 0 1.5px ${T.lineField}` };
const actif = { background: tone("info").bg, color: tone("info").fg, boxShadow: `inset 0 0 0 1px ${tone("info").border}` };
export default function AlerteRetour({ produit, alertes, variante }) {
  if (!alertes || alertes.pret === false) return null;
  const active = !!alertes.actives[produit.cip], occupe = !!alertes.enCours[produit.cip];
  return <button type="button" className={variante === "carte" ? undefined : "ex-alerte-ligne"} aria-pressed={active} disabled={occupe} onClick={() => alertes.basculer(produit)}
    title={active ? "Un e-mail vous sera envoyé à son retour en stock. Cliquez pour retirer l’alerte." : "Recevoir un e-mail, une seule fois, dès son retour en stock"}
    style={{ ...style, ...(active ? actif : {}), ...(variante === "carte" ? { width: "100%", height: 36 } : { height: undefined, marginLeft: 6, verticalAlign: "middle", fontSize: 12 }), opacity: occupe ? 0.5 : 1 }}>
    <Icone nom={active ? "coche" : "cloche"} taille={15} />{alertes.erreurs[produit.cip] || (active ? "Alerte activée" : "M’avertir du retour")}
  </button>;
}
