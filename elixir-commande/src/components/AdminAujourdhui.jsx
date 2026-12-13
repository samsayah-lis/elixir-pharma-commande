import { useCallback, useEffect, useRef, useState } from "react";
import { T, R, tone } from "../theme.js";
import { Icone } from "../icons.jsx";
import EnteteVue from "./ui/EnteteVue.jsx";
import EtatVide from "./ui/EtatVide.jsx";
import { compterVues } from "./admin-commandes.js";
import { pharmaciesARelancer, rupturesAPrevoir, dejaEnRupture, dernierCalcul, suivreCalcul } from "./admin-suggestions.js";
import CipCell from "./ui/CipCell.jsx";       // CIP copié d'un clic (à coller dans Odoo, un tableur, un bon de commande)
import CopieCips from "./ui/CopieCips.jsx";   // « Copier les CIP » de la liste entière

const LECTURES = [
  { cle: "segments", url: "/.netlify/functions/ml-recommend?mode=segments" },
  { cle: "predictions", url: "/.netlify/functions/ml-recommend?mode=ruptures" },
  { cle: "zero_results", url: "/.netlify/functions/search-track?zero_results=1" },
];
const grille = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 16 };
const nombre = n => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
// fiche article dans Odoo (société Elixir) : même adresse que l'onglet Péremptions ; sans identifiant connu, pas de lien
const ODOO_WEB = "https://odoo.elixir-pharma.fr";
const ficheOdoo = id => (Number.isInteger(id) && id > 0 ? `${ODOO_WEB}/web#model=product.template&id=${id}&view_type=form&cids=2` : null);

// ligne = { cle, nom, detail, cip?, lien? } : cip → numéro copié d'un clic ; lien → « Fiche Odoo » (nouvel onglet) ; action : pied de carte
function CarteSuggestions({ titre, icone, etat, lignes, vide, action }) {
  return (
    <section className="ex-carte" aria-busy={etat.loading} style={{ background: T.paper, border: `1px solid ${T.line}`, borderRadius: R.m, padding: 18, minWidth: 0 }}>
      <h3 style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 12px", fontSize: 15, color: T.petrol }}><Icone nom={icone} taille={18} />{titre}</h3>
      {etat.loading ? <p role="status" style={{ color: T.inkMute, fontSize: 13 }}>Chargement…</p>
        : etat.error ? <p role="status" style={{ color: T.inkMute, fontSize: 13 }}>Suggestions indisponibles. Vous pouvez réessayer avec « Recalculer ».</p>
        : lignes.length === 0 ? <EtatVide compact icone={icone} titre={vide} />
        : <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{lignes.map(ligne => (
          <li key={ligne.cle} style={{ padding: "10px 0", borderBottom: `1px solid ${T.lineSoft}`, overflowWrap: "anywhere" }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: T.ink }}>{ligne.nom}</div>
            <div style={{ fontSize: 12, color: T.inkMute, marginTop: 4 }}>{ligne.detail}</div>
            {(ligne.cip || ligne.lien) && <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 12px", marginTop: 6 }}>
              {ligne.cip && <CipCell cip={ligne.cip} />}
              {ligne.lien && <a href={ligne.lien} target="_blank" rel="noreferrer" aria-label={`Fiche Odoo de ${ligne.nom} (nouvel onglet)`} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600, color: T.teal }}>Fiche Odoo<Icone nom="lien" taille={12} /></a>}
            </div>}
          </li>
        ))}</ul>}
      {action && !etat.loading && !etat.error && lignes.length > 0 && <div style={{ marginTop: 12, minWidth: 0 }}>{action}</div>}
    </section>
  );
}

export default function AdminAujourdhui({ orders, adminFetch, flash, onOuvrir }) {
  const [donnees, setDonnees] = useState(() => Object.fromEntries(LECTURES.map(({ cle }) => [cle, { data: [], loading: true, error: false }])));
  const [calculEnCours, setCalculEnCours] = useState(false);
  const controleur = useRef(null);
  const charger = useCallback(async signal => {
    setDonnees(prev => Object.fromEntries(LECTURES.map(({ cle }) => [cle, { ...prev[cle], loading: true, error: false }])));
    const resultats = await Promise.all(LECTURES.map(async ({ cle, url }) => {
      try {
        const res = await adminFetch(url, { signal });
        if (!res.ok) throw new Error("Lecture impossible");
        const data = await res.json();
        if (data.error || !Array.isArray(data[cle])) throw new Error("Réponse invalide");
        if (!signal.aborted) setDonnees(prev => ({ ...prev, [cle]: { data: data[cle], loading: false, error: false } }));
        return true;
      } catch {
        if (!signal.aborted) setDonnees(prev => ({ ...prev, [cle]: { data: [], loading: false, error: true } }));
        return false;
      }
    }));
    return resultats.every(Boolean);
  }, [adminFetch]);

  useEffect(() => {
    const courant = new AbortController();
    controleur.current = courant;
    charger(courant.signal);
    return () => courant.abort();
  }, [charger]);

  const recalculer = async () => {
    const signal = controleur.current.signal;
    setCalculEnCours(true);
    try {
      const res = await adminFetch("/.netlify/functions/ml-recommend", { method: "POST", body: JSON.stringify({ action: "compute" }), signal });
      const data = await res.json();
      if (res.status === 409) { if (!signal.aborted) flash("Un calcul est déjà en cours."); return; }
      if (!res.ok || data.error) throw new Error("Calcul impossible");
      if (res.status === 202) {
        const suivi = await suivreCalcul({ depuis: data.depuis, lire: async () => {
          signal.throwIfAborted();
          const r = await adminFetch("/.netlify/functions/ml-recommend?mode=calcul", { signal });
          if (!r.ok) throw new Error("État indisponible");
          return (await r.json()).calcul;
        } });
        if (signal.aborted) return;
        if (suivi.etat !== "termine") {
          flash(suivi.etat === "erreur" ? suivi.message : "Le calcul continue en arrière-plan. Rechargez la page dans quelques minutes.");
          await charger(signal);
          return;
        }
      }
      const complet = await charger(signal);
      if (!signal.aborted) flash(complet ? "Suggestions recalculées." : "Calcul terminé, certaines suggestions n’ont pas pu être rechargées.");
    } catch {
      if (!signal.aborted) flash("Impossible de recalculer les suggestions. Veuillez réessayer.");
    } finally {
      if (!signal.aborted) setCalculEnCours(false);
    }
  };

  const compteurs = compterVues(orders);
  const dateCalcul = dernierCalcul(donnees.segments.data, donnees.predictions.data);
  const ruptures = rupturesAPrevoir(donnees.predictions.data);
  const deja = dejaEnRupture(donnees.predictions.data);
  const chargement = LECTURES.some(({ cle }) => donnees[cle].loading);
  const erreurCalcul = donnees.segments.error || donnees.predictions.error;
  return (
    <div>
      <EnteteVue titre="Aujourd'hui" icone={<Icone nom="maison" taille={22} />} sousTitre={new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />
      <div style={{ ...grille, marginBottom: 28 }}>
        {[
          { vue: "a_traiter", label: "À traiter", icone: "commandes", ton: "info", detail: "Commandes non traitées" },
          { vue: "alertes", label: "Alertes", icone: "alerte", ton: "danger", detail: "Doublons possibles et commandes à vérifier" },
          { vue: "partielles", label: "Partielles", icone: "camion", ton: "warn", detail: "Commandes traitées en partie" },
        ].map(t => {
          const couleur = tone(compteurs[t.vue] ? t.ton : "neutral");
          return <button key={t.vue} type="button" className="ex-filtre" onClick={() => onOuvrir("orders", t.vue)} style={{ textAlign: "left", padding: 20, borderRadius: R.m, border: `1px solid ${couleur.border}`, background: couleur.bg, color: couleur.fg, cursor: "pointer", fontFamily: "inherit", whiteSpace: "normal" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}><Icone nom={t.icone} taille={20} />{t.label}</span>
            <span className="num" style={{ display: "block", fontSize: 36, fontWeight: 700, margin: "10px 0" }}>{compteurs[t.vue]}</span>
            <span style={{ fontSize: 12 }}>{t.detail}</span>
          </button>;
        })}
      </div>
      <h2 style={{ fontSize: 20, color: T.petrol }}>Suggestions</h2>
      <div style={grille}>
        <CarteSuggestions titre="Pharmacies à relancer" icone="expert" etat={donnees.segments} vide="Aucune pharmacie à relancer." lignes={pharmaciesARelancer(donnees.segments.data).map(p => ({
          cle: p.pharmacy_cip, nom: p.pharmacy_name || p.pharmacy_cip,
          detail: `d'habitude tous les ${nombre(p.avg_interval_days)} j · dernière commande il y a ${nombre(p.days_since_last)} j`,
        }))} />
        <CarteSuggestions titre="Ruptures à prévoir sous 14 jours" icone="gelule" etat={donnees.predictions} vide="Aucune rupture à prévoir sous 14 jours." lignes={ruptures.map(p => ({
          cle: p.cip, nom: p.name || p.cip, cip: p.cip, lien: ficheOdoo(p.odoo_tmpl_id),
          detail: `Stock : ${nombre(p.stock)} · ≈ ${nombre(p.days_before_rupture)} j de stock`,
        }))} action={<CopieCips lignes={ruptures.map(p => ({ cip: p.cip, qty: 1 }))} libelle="Copier les CIP" compact />} />
        <CarteSuggestions titre="Déjà en rupture, les plus demandés" icone="gelule" etat={donnees.predictions} vide="Aucun produit demandé en rupture." lignes={deja.map(p => ({
          cle: p.cip, nom: p.name || p.cip, cip: p.cip, lien: ficheOdoo(p.odoo_tmpl_id),
          detail: `Stock : ${nombre(p.stock)} · ≈ ${nombre(p.velocity)} unités demandées par jour`,
        }))} action={<CopieCips lignes={deja.map(p => ({ cip: p.cip, qty: 1 }))} libelle="Copier les CIP" compact />} />
        <CarteSuggestions titre="Recherchés mais absents du catalogue" icone="recherche" etat={donnees.zero_results} vide="Aucune recherche sans résultat." lignes={donnees.zero_results.data.slice(0, 8).map(p => ({
          cle: p.query, nom: p.query, detail: `${nombre(p.count)} recherches en 30 jours`,
        }))} />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 18 }}>
        <span style={{ color: T.inkMute, fontSize: 12 }}>{dateCalcul ? `Suggestions calculées le ${new Date(dateCalcul).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}` : chargement ? "Chargement de la date de calcul…" : erreurCalcul ? "Date de calcul indisponible" : "Suggestions jamais calculées"}</span>
        <button type="button" className="ex-btn-discret" disabled={calculEnCours || chargement} onClick={recalculer} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 12px", borderRadius: R.pill }}><Icone nom="actualiser" taille={16} />{calculEnCours ? "Calcul en cours…" : "Recalculer"}</button>
      </div>
      <p style={{ color: T.inkMute, fontSize: 12 }}>Pharmacies à relancer et ruptures : toutes les commandes (site, logiciel de l’officine, saisie par Elixir), lues dans Odoo. Recherches : celles du site.</p>
    </div>
  );
}
