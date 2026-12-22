import { APPLI } from "../natif/detection.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { T, R, ui, tone } from "../theme.js";
import { Icone } from "../icons.jsx";
import EtatVide, { ActionEtat, Chargement } from "./ui/EtatVide.jsx";
import CipCell from "./ui/CipCell.jsx";
import { requeteAssistant, telecharger } from "./assistant/api.js";
import { nomFichier } from "./assistant/format.js";
import { libelleOrigine, resumeLignes, dateFr, dateLongueFr, contexteAssistant, messageErreur } from "../mes-commandes-format.js";

const FILTRES = [["toutes", "Toutes"], ["en_cours", "En cours"], ["sorties", "Sorties"], ["facturees", "Facturées"], ["partiellement_servies", "Partiellement servies"]];
const btnFilet = { ...ui.btn("ligne", "m"), background: undefined, color: T.petrol, boxShadow: `inset 0 0 0 1.5px ${T.lineField}`,
  minHeight: 44, height: "auto", padding: "10px 14px", whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.3, maxWidth: "100%" };
const rangee = { display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" };
const carte = { background: T.surface, border: `1px solid ${T.line}`, borderRadius: R.m, padding: 16, boxShadow: T.shadow1, minWidth: 0, overflowWrap: "anywhere" };
function Bouton({ children, ...props }) {
  return <button type="button" className="ex-btn-ligne ex-tactile" style={btnFilet} {...props}>{children}</button>;
}
async function appeler(auth, signal, options) {
  let r;
  try { r = await requeteAssistant("mes-commandes", { ...options, auth, signal }); }
  catch (e) { if (signal.aborted) throw e; throw Object.assign(new Error(messageErreur("reseau")), { code: "reseau" }); }
  if (!r.ok) {
    const code = r.status === 403 && r.json?.error === "compte_limite" ? "compte_limite"
      : ({ 401: "reconnexion", 403: "fiche", 404: "introuvable", 429: "quota" })[r.status] || "indisponible";
    throw Object.assign(new Error(messageErreur(code)), { code });
  }
  if (!r.json) throw Object.assign(new Error(messageErreur("indisponible")), { code: "indisponible" });
  return r.json;
}

function ActionsAssistant({ commande, onQuestion }) {
  if (!onQuestion) return <p style={{ fontSize: 13, color: T.inkSoft }}>Réclamation ou retour : contactez votre conseiller Elixir.</p>;
  return <div style={rangee}>{[["reclamation", "Réclamation"], ["retour", "Demander un retour"], ["question", "Une question"]].map(([sorte, texte]) =>
    <Bouton key={sorte} onClick={() => onQuestion({ ctx: contexteAssistant(commande, sorte) })}>{texte}</Bouton>)}</div>;
}

function Detail({ commande, onQuestion, telecharge, operation, onReconnecter }) {
  return <div style={{ borderTop: `1px solid ${T.line}`, marginTop: 12, paddingTop: 12 }}>
    <ol style={{ listStyle: "none", padding: 0, margin: "0 0 16px", display: "grid", gap: 8 }}>
      {(commande.etapes || []).map(etape => <li key={etape.cle} style={{ ...rangee, color: etape.fait ? T.teal : T.inkSoft, fontSize: 13 }}>
        <Icone nom={etape.fait ? "coche" : "horloge"} taille={16} />
        <span>{etape.libelle}{etape.date ? ` · ${dateFr(etape.date)}` : etape.fait ? "" : " · à venir"}</span>
      </li>)}
    </ol>
    {/* Blocs empilés : les cinq champs restent lisibles même à 375 px. */}
    <ul aria-label="Lignes de la commande" style={{ listStyle: "none", padding: 0, margin: "0 0 16px" }}>
      {(commande.lignes || []).map((ligne, i) => <li key={`${ligne.cip}-${i}`} style={{ padding: "10px 0", borderTop: `1px solid ${T.lineSoft}`, minWidth: 0 }}>
        <div className="ex-commande-nom" style={{ fontSize: 13, fontWeight: 600, overflowWrap: "anywhere" }}>{ligne.produit}</div>
        <div style={{ ...rangee, fontSize: 12, minHeight: 44 }}>CIP <CipCell cip={ligne.cip} /></div>
        <dl className="num" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, margin: "4px 0", fontSize: 12 }}>
          {[["Commandé", ligne.commande], ["Servi", ligne.servi], ["Non servi", ligne.non_servi]].map(([label, valeur]) =>
            <div key={label} style={label === "Non servi" && valeur > 0 ? { color: tone("warn").fg, background: tone("warn").bg, borderRadius: R.s } : undefined}>
              <dt>{label}</dt><dd style={{ margin: "4px 0 0", fontWeight: 700 }}>{valeur}</dd>
            </div>)}
        </dl>
      </li>)}
    </ul>
    <div style={{ ...rangee, marginBottom: 8 }}>
      <Bouton disabled={!!operation?.busy} aria-busy={operation?.busy === "bons"} onClick={() => telecharge(commande.reference, "bons")}>
        <Icone nom="document" taille={16} />Bons de livraison
      </Bouton>
      {[["Facture", commande.factures], ["Avoir", commande.avoirs]].flatMap(([label, numeros]) => (numeros || []).map(numero =>
        <Bouton key={numero} disabled={!!operation?.busy} aria-busy={operation?.busy === numero} onClick={() => telecharge(commande.reference, "facture", numero)}>{label} {numero}</Bouton>))}
    </div>
    <ActionsAssistant commande={commande} onQuestion={onQuestion} />
    {operation?.message && <div role={operation.erreur ? "alert" : "status"} style={{ ...ui.encart(operation.erreur ? "danger" : "info"), marginTop: 10 }}>{operation.message}</div>}
    {operation?.code === "reconnexion" && onReconnecter && <Bouton onClick={onReconnecter}>Se reconnecter</Bouton>}
  </div>;
}

export default function MesCommandesToutes({ auth: authRecue, onQuestion, onReconnecter }) {
  // App fabrique un nouvel objet auth à chaque rendu : identité stable ici, sinon la liste serait relue à chaque rendu d'App
  const admin = !!authRecue?.admin, odooId = authRecue?.odooId;
  const auth = useMemo(() => (admin ? { admin: true, odooId } : { admin: false }), [admin, odooId]);
  const [saisie, setSaisie] = useState("");
  const [filtres, setFiltres] = useState({ recherche: "", etat: "toutes", page: 1 });
  const [essai, setEssai] = useState(0);
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [ouverts, setOuverts] = useState({});
  const [details, setDetails] = useState({});
  const [operations, setOperations] = useState({});
  const controles = useRef(new Set());
  const cache = useRef(new Map());
  const verrou = useRef(new Set());
  const minuterie = useRef(null);
  const requeteListe = useRef(null);

  useEffect(() => {
    const actifs = controles.current;
    return () => { clearTimeout(minuterie.current); actifs.forEach(c => c.abort()); actifs.clear(); };
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    controles.current.add(controle);
    requeteListe.current = controle;
    setChargement(true);
    setErreur(null);
    appeler(auth, controle.signal, { query: filtres }).then(data => {
      if (!controle.signal.aborted) setListe(data);
    }).catch(e => {
      if (!controle.signal.aborted) setErreur(e.code || "reseau");
    }).finally(() => {
      controles.current.delete(controle);
      if (!controle.signal.aborted) setChargement(false);
    });
    return () => controle.abort();
  }, [auth, filtres, essai]);

  function changer(patch) {
    // Invalidation immédiate, avant même le prochain effet React.
    requeteListe.current?.abort();
    setChargement(true);
    setFiltres(f => ({ ...f, ...patch }));
  }
  function rechercher(valeur) {
    clearTimeout(minuterie.current);
    changer({ recherche: valeur.trim(), page: 1 });
  }
  function effacer() {
    clearTimeout(minuterie.current);
    setSaisie("");
    changer({ recherche: "", etat: "toutes", page: 1 });
  }
  async function chargerDetail(reference) {
    if (cache.current.has(reference)) return;
    cache.current.set(reference, { loading: true });
    setDetails(d => ({ ...d, [reference]: { loading: true } }));
    const controle = new AbortController();
    controles.current.add(controle);
    try {
      const data = await appeler(auth, controle.signal, { query: { reference } });
      if (controle.signal.aborted) return;
      const commande = data.commandes?.find(c => c.reference === reference);
      if (!commande) throw Object.assign(new Error(), { code: "introuvable" });
      const valeur = { commande };
      cache.current.set(reference, valeur);
      setDetails(d => ({ ...d, [reference]: valeur }));
    } catch (e) {
      if (!controle.signal.aborted) {
        cache.current.delete(reference); // Un échec peut être relancé explicitement.
        setDetails(d => ({ ...d, [reference]: { erreur: e.code || "reseau" } }));
      }
    } finally { controles.current.delete(controle); }
  }
  async function telecharge(reference, action, numero) {
    if (verrou.current.has(reference)) return;
    verrou.current.add(reference);
    const controle = new AbortController();
    controles.current.add(controle);
    const afficher = valeur => { if (!controle.signal.aborted) setOperations(o => ({ ...o, [reference]: valeur })); };
    afficher({ busy: numero || action });
    try {
      const data = await appeler(auth, controle.signal, { corps: action === "bons" ? { action, reference } : { action, numero } });
      if (controle.signal.aborted) return;
      if (!data.fichier_id) { afficher({ message: data.message || "Aucun document à télécharger pour le moment." }); return; }
      // L'API commune de téléchargement ne propose pas de paramètre signal.
      await telecharger(auth, data.fichier_id, action === "bons" ? `Bons-${reference}.pdf` : `${numero.replaceAll("/", "-")}.pdf`, nomFichier);
      afficher({ message: APPLI ? "Document ouvert." : "Votre téléchargement est prêt." });
    } catch (e) { afficher({ erreur: true, code: e.code, message: e.message || messageErreur(e.code) }); }
    finally { verrou.current.delete(reference); controles.current.delete(controle); }
  }
  const actif = filtres.etat !== "toutes" || !!filtres.recherche;
  return <div style={{ minWidth: 0 }}>
    <form onSubmit={e => { e.preventDefault(); rechercher(saisie); }} style={{ ...rangee, flexWrap: "nowrap", marginBottom: 12 }}>
      <input aria-label="Rechercher par référence, produit ou CIP" placeholder="Référence, produit ou CIP" value={saisie} style={{ ...ui.input, minWidth: 0, minHeight: 44 }}
        onChange={e => { const valeur = e.target.value; setSaisie(valeur); clearTimeout(minuterie.current); minuterie.current = setTimeout(() => rechercher(valeur), 400); }} />
      {saisie && <button type="button" className="ex-btn-discret ex-cible ex-tactile" aria-label="Effacer la recherche" style={ui.rond(44)} onClick={() => { setSaisie(""); rechercher(""); }}><Icone nom="fermer" taille={18} /></button>}
    </form>
    <div aria-label="État des commandes" style={{ ...rangee, marginBottom: 16 }}>{FILTRES.map(([valeur, label]) =>
      <button key={valeur} type="button" className="ex-tactile" aria-pressed={filtres.etat === valeur} style={{ ...ui.pill(filtres.etat === valeur), minHeight: 44 }}
        onClick={() => { clearTimeout(minuterie.current); changer({ etat: valeur, recherche: saisie.trim(), page: 1 }); }}>{label}</button>)}</div>
    {chargement ? <Chargement texte="Chargement de vos commandes…" /> : erreur ? <EtatVide erreur icone="commandes" titre="Lecture impossible" texte={messageErreur(erreur)}
      actions={erreur === "reconnexion" ? (onReconnecter && <ActionEtat style={{ minHeight: 44 }} onClick={onReconnecter}>Se reconnecter</ActionEtat>)
        : <ActionEtat style={{ minHeight: 44 }} onClick={() => setEssai(n => n + 1)}>Réessayer</ActionEtat>} /> : liste && <>
      {!!liste.en_attente?.length && <section style={{ ...ui.encart("info"), marginBottom: 16 }}>
        <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>En cours de transmission</h3>
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>{liste.en_attente.map(c => <li key={c.reference_site} style={{ padding: "8px 0", overflowWrap: "anywhere" }}>
          <div className="num">{dateFr(c.date)} · {c.heure} · {resumeLignes(c)}</div><div>{c.etat}</div>
        </li>)}</ul>
      </section>}
      {!liste.commandes.length && !liste.en_attente?.length && <EtatVide icone="commandes" titre={actif ? "Aucune commande ne correspond" : "Aucune commande sur les six derniers mois"}
        actions={actif && <ActionEtat style={{ minHeight: 44 }} onClick={effacer}>Effacer les filtres</ActionEtat>} />}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10 }}>
        {liste.commandes.map(c => <li key={c.reference} style={carte}>
          <div className="num" style={{ fontWeight: 700, fontSize: 14 }}>{dateLongueFr(c.date)} <span style={{ color: T.inkMute, fontWeight: 500 }}>{c.heure}</span></div>
          <div style={{ ...rangee, marginTop: 6 }}><strong className="num">{c.reference}</strong><span style={ui.badge("info")}>{APPLI && c.origine === "site" ? "En ligne" : libelleOrigine(c.origine)}</span></div>
          <p style={{ fontSize: 13, margin: "10px 0 6px" }}>{c.etat}</p>
          <p className="num" style={{ color: T.inkSoft, fontSize: 12, margin: "0 0 10px" }}>{resumeLignes(c)}</p>
          <Bouton disabled={!!details[c.reference]?.loading} aria-expanded={!!ouverts[c.reference]} aria-controls={`detail-${c.reference}`} aria-busy={!!details[c.reference]?.loading}
            onClick={() => { setOuverts(o => ({ ...o, [c.reference]: !o[c.reference] })); if (!ouverts[c.reference]) chargerDetail(c.reference); }}>
            {ouverts[c.reference] ? "Masquer le détail" : "Voir le détail"}
          </Bouton>
          {ouverts[c.reference] && <div id={`detail-${c.reference}`}>
            {details[c.reference]?.loading && <Chargement compact texte="Chargement du détail…" />}
            {details[c.reference]?.erreur && <EtatVide compact erreur titre="Détail indisponible" texte={messageErreur(details[c.reference].erreur)} actions={
              details[c.reference].erreur === "reconnexion" ? (onReconnecter && <Bouton onClick={onReconnecter}>Se reconnecter</Bouton>)
                : <Bouton onClick={() => chargerDetail(c.reference)}>Réessayer</Bouton>} />}
            {details[c.reference]?.commande && <Detail commande={details[c.reference].commande} onQuestion={onQuestion} telecharge={telecharge} operation={operations[c.reference]} onReconnecter={onReconnecter} />}
          </div>}
        </li>)}
      </ul>
      {liste.pages > 1 && <nav aria-label="Pages des commandes" style={{ ...rangee, justifyContent: "center", marginTop: 16 }}>
        <Bouton disabled={liste.page <= 1} onClick={() => changer({ page: liste.page - 1 })}>Précédent</Bouton>
        <span className="num" style={{ fontSize: 12 }}>Page {liste.page} sur {liste.pages} · {liste.total} commandes</span>
        <Bouton disabled={liste.page >= liste.pages} onClick={() => changer({ page: liste.page + 1 })}>Suivant</Bouton>
      </nav>}
    </>}
  </div>;
}
