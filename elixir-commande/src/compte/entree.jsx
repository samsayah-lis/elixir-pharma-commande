import React from "react";
import { T, R, ui } from "../theme.js";
import { Icone } from "../icons.jsx";
import { APPLI } from "../natif/detection.js";
const SecoursPanneau = ({ onClose }) => <aside role="alert" style={{ ...ui.encart("danger"), position: "fixed", top: 16, right: 16, zIndex: 401, maxWidth: "calc(100% - 32px)" }}>
  {APPLI ? "Le compte n'a pas pu se charger : réessayez." : "Le compte n'a pas pu se charger : rechargez la page."}
  {APPLI && <button type="button" onClick={() => window.location.reload()} style={ui.btn("ligne")}>Recharger</button>}
  <button type="button" onClick={onClose} style={ui.btn("ligne")}>Fermer</button>
</aside>;
const Panneau = React.lazy(() => import("./PanneauCompte.jsx").catch(() => ({ default: SecoursPanneau })));
export const PanneauCompte = props => <React.Suspense fallback={null}><Panneau {...props} /></React.Suspense>;
export function GroupeCompte({ isDesktop, onOuvrir, children }) {
  return <div style={{ marginBottom: 6 }}>
    <div style={{ padding: "12px 22px 6px", fontSize: 11, letterSpacing: "0.14em", color: T.inkMute, fontWeight: 700 }}>MON COMPTE</div>
    {children}
    {onOuvrir && <button type="button" className="ex-menu" onClick={onOuvrir} style={{ display: "flex", alignItems: "center", gap: 10, width: "calc(100% - 20px)", margin: "1px 10px", border: "none", borderRadius: isDesktop ? R.pill : 22, color: T.inkSoft, padding: isDesktop ? "8px 12px" : "10px 12px", minHeight: isDesktop ? 0 : 44, cursor: "pointer", fontSize: isDesktop ? 13 : 14, fontWeight: 500, lineHeight: 1.3, fontFamily: "inherit" }}>
      <Icone nom="compte" taille={18} />Compte et confidentialité
    </button>}
  </div>;
}
