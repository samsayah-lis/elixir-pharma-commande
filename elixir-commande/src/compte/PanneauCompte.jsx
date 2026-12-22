import React, { useEffect, useRef, useState } from "react";
import { T, R, ui } from "../theme.js";
import { Icone } from "../icons.jsx";
import FocusFenetre from "../components/ui/FocusFenetre.jsx";
import { APPLI } from "../natif/detection.js";
import { CONFIRMATION, interpreter } from "./etats.js";
const lien = { color: T.teal, minHeight: 44, display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "underline" };
function Lien({ href, children }) {
  return <a href={href} target={APPLI ? undefined : "_blank"} rel={APPLI ? undefined : "noopener"} style={lien}>{children}{!APPLI && <Icone nom="lien" taille={16} />}</a>;
}
export default function PanneauCompte({ appel, nom, email, cip, mobile, onClose, onNotifications, onReconnecter, onEnregistre, fermeture }) {
  const [vue, setVue] = useState({ etat: "repos" });
  const [coche, setCoche] = useState(false), [envoi, setEnvoi] = useState(false);
  const vivant = useRef(true);
  const terminer = useRef(null);
  useEffect(() => { if (vue.etat === "termine") terminer.current?.focus(); }, [vue.etat]);
  useEffect(() => { vivant.current = true; return () => { vivant.current = false; }; }, []);
  useEffect(() => {
    // Le reçu (numéro à garder) ne se referme ni par Échap ni par un clic à côté : « Terminer » ou la croix.
    const clavier = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!fermeture.current.termine) onClose(); } };
    window.addEventListener("keydown", clavier, true);
    return () => window.removeEventListener("keydown", clavier, true);
  }, [onClose, fermeture]);
  const envoyer = async () => {
    if (!coche || fermeture.current.envoi || fermeture.current.termine) return;
    fermeture.current.envoi = true; setEnvoi(true); setVue({ etat: "confirmation" });
    let resultat, minuteur;
    try {
      const origine = APPLI ? `appli-${APPLI.plateforme}` : "site";
      const reponse = (async () => {
        const res = await appel("/.netlify/functions/compte-suppression", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "demander", confirmation: true, origine }) });
        return interpreter(res.status, await res.json());
      })();
      reponse.catch(() => {});
      // Borne propre au panneau (22 s) : elle couvre aussi le renouvellement de session et la lecture de la réponse, que le signal du fetch ne borne pas.
      resultat = await Promise.race([reponse, new Promise(r => { minuteur = setTimeout(() => r(interpreter(0)), 22000); })]);
    } catch { resultat = interpreter(0); } finally { clearTimeout(minuteur); }
    if (resultat.etat === "termine" && !resultat.exemple) onEnregistre();
    fermeture.current.envoi = false;
    fermeture.current.termine = resultat.etat === "termine";
    if (vivant.current) { setEnvoi(false); setVue(resultat); }
  };
  return <div role="dialog" aria-modal="true" aria-labelledby="compte-titre" style={{ ...ui.overlay, zIndex: 400, padding: mobile ? 0 : 16 }} onClick={() => { if (!fermeture.current.termine) onClose(); }}>
    <div onClick={e => e.stopPropagation()} style={{ background: T.paper, color: T.ink, borderRadius: mobile ? 0 : R.l, width: "100%", maxWidth: mobile ? "none" : 600, height: mobile ? "100%" : undefined, maxHeight: mobile ? "none" : "88vh", overflow: "hidden", display: "flex", flexDirection: "column", boxShadow: T.shadow3 }}>
      <FocusFenetre />
      <div style={{ padding: "18px 18px 14px 22px", borderBottom: `1px solid ${T.line}`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <h2 id="compte-titre" style={ui.titreModal}><Icone nom="compte" taille={22} />Mon compte</h2>
        <button type="button" data-focus-initial onClick={onClose} disabled={envoi} aria-label="Fermer" title="Fermer" className="ex-btn-discret ex-cible" style={ui.rond(44)}><Icone nom="fermer" taille={18} /></button>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px 22px", background: T.cream, fontSize: 16, lineHeight: 1.5, overflowWrap: "anywhere" }}>
        <section style={{ ...ui.card, padding: 18, marginBottom: 12 }} aria-label="Identité du compte">
          <strong>{nom}</strong><div>{email}</div><div>Code CIP : {cip}</div>
        </section>
        {vue.etat === "repos" && <section style={{ ...ui.card, padding: 18, marginBottom: 12 }}>
          {onNotifications && <button type="button" onClick={onNotifications} style={{ ...ui.btn("ligne"), minHeight: 44 }}><Icone nom="cloche" taille={18} />Notifications</button>}
          <div><Lien href="/confidentialite/">Mentions légales et confidentialité</Lien></div>
        </section>}
        <section style={{ ...ui.card, padding: 18 }} aria-busy={envoi}>
          <h3 style={{ marginTop: 0 }}>Supprimer mon compte</h3>
          {vue.etat === "repos" && <>
            <p>Vous pouvez demander la suppression de votre compte et des données qui lui sont liées.</p>
            <button type="button" style={{ ...ui.btn("ligne"), minHeight: 44 }} onClick={() => setVue({ etat: "confirmation" })}>Supprimer mon compte</button>
          </>}
          {vue.etat === "confirmation" && <>
            <p>{CONFIRMATION}</p>
            {!envoi && <Lien href="/supprimer-mon-compte/">En savoir plus</Lien>}
            <label style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44, margin: "16px 0", cursor: "pointer" }}>
              <input type="checkbox" checked={coche} disabled={envoi} onChange={e => setCoche(e.target.checked)} />
              <span>Je demande la suppression du compte {email} et des données qui lui sont liées.</span>
            </label>
            {vue.erreur && <p role="alert" style={ui.encart("danger")}>{vue.erreur}</p>}
            {vue.statut === 401 && <button type="button" style={{ ...ui.btn("ligne"), minHeight: 44 }} onClick={onReconnecter}>Se reconnecter</button>}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <button type="button" style={{ ...ui.btn("danger"), minHeight: 44, height: "auto", whiteSpace: "normal", opacity: !coche || envoi ? 0.6 : 1, cursor: !coche || envoi ? "not-allowed" : "pointer" }} disabled={!coche || envoi} onClick={envoyer}>{envoi ? "Envoi…" : "Envoyer ma demande de suppression"}</button>
              <button type="button" style={{ ...ui.btn("ligne"), minHeight: 44, opacity: envoi ? 0.6 : 1, cursor: envoi ? "not-allowed" : "pointer" }} disabled={envoi} onClick={() => { setCoche(false); setVue({ etat: "repos" }); }}>Annuler</button>
            </div>
          </>}
          {vue.etat === "termine" && <div role="status">{vue.textes.map(t => <p key={t}>{t}</p>)}<button type="button" ref={terminer} style={{ ...ui.btn("ligne"), minHeight: 44 }} onClick={onClose}>Terminer</button></div>}
        </section>
      </div>
    </div>
  </div>;
}
