import './styles/tokens.css'   // jetons de la charte, Inter locale, focus, règles globales (en premier)
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { DEMO } from './demo/actif.js'
import { APPLI, plugin } from './natif/detection.js'
import { Icone, CroixElixir } from './icons.jsx'
import { installeAntiCopie } from './anticopie.js'

// Erreur de rendu à la racine (refonte charte, lot 8 : docs/refonte-charte.md § 3) : message en français et
// « Recharger la page » ; le détail technique (message, pile, composant) va dans la console, plus à l'écran.
// Dessin autonome (jetons de tokens.css, déjà chargés) : rien ici ne dépend de l'App qui vient d'échouer.
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(e) { return { error: e }; }
  componentDidCatch(error, info) { console.error("[Erreur de rendu]", error, info?.componentStack || ""); }
  render() {
    if (this.state.error) {
      return (
        <div style={{ minHeight: "100vh", background: "var(--cream)", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px 12px", boxSizing: "border-box" }}>
          <div role="alert" style={{ background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 28, boxShadow: "var(--shadow-2)",
            padding: "36px 28px", maxWidth: 460, width: "100%", textAlign: "center", color: "var(--ink)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, color: "var(--teal)", marginBottom: 24 }}>
              <CroixElixir taille={24} />
              <span style={{ fontWeight: 600, letterSpacing: "0.28em", fontSize: 14, color: "var(--petrol)" }}>ELIXIR</span>
            </div>
            <span aria-hidden="true" style={{ width: 56, height: 56, borderRadius: 999, background: "var(--danger-bg)", color: "var(--danger)",
              display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}><Icone nom="alerte" taille={26} /></span>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 640, letterSpacing: "-0.02em", lineHeight: 1.2, color: "var(--petrol)" }}>Une erreur est survenue</h1>
            <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.5, color: "var(--ink-soft)" }}>
              {APPLI ? "L’écran n’a pas pu s’afficher. Rechargez pour reprendre votre commande." : "La page n’a pas pu s’afficher. Rechargez-la pour reprendre votre commande."}
            </p>
            <button type="button" className="ex-btn-petrole" onClick={() => window.location.reload()} style={{ marginTop: 22, height: 48, padding: "0 26px",
              border: "none", borderRadius: 999, fontSize: 15, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Icone nom="actualiser" taille={18} />{APPLI ? "Recharger" : "Recharger la page"}
            </button>
            <p style={{ margin: "24px 0 0", paddingTop: 16, borderTop: "1px solid var(--line-soft)", fontSize: 12, lineHeight: 1.5, color: "var(--ink-mute)" }}>
              Si le problème persiste : Elixir Pharma · pharmacien@elixirpharma.fr · <span style={{ whiteSpace: "nowrap" }}>01 86 04 39 95</span>
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Anti-copie du site client (lot A : docs/refonte-charte.md § 19) : sans effet dans l'admin (#admin)
installeAntiCopie()

if (APPLI) document.documentElement.setAttribute("data-natif", APPLI.plateforme);

const apresDemarrage = () => {
  if (!APPLI) return;
  const charger = () => import("./natif/demarrage-natif.js").then(m => m.demarrer(APPLI));
  charger().catch(() => setTimeout(() => charger().catch(() => {
    window.addEventListener("online", () => charger().catch(() => {}), { once: true });
  }), 3000));
  // Indépendant du morceau à la demande : son échec ne doit pas laisser le lancement affiché.
  if (APPLI.pont) requestAnimationFrame(() => requestAnimationFrame(() => {
    try { plugin("SplashScreen")?.hide()?.catch(() => {}); } catch { /* pont indisponible */ }
  }));
};

const demarre = () => ReactDOM.createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
)

// Aperçus Netlify (netlify.toml, contextes deploy-preview / branch-deploy) : mode « essai à blanc »,
// aucun envoi réel. Condition fausse dans le build de production : le module n'y est pas inclus.
// Si le garde-fou ne s'installe pas, l'aperçu ne démarre pas (sinon une commande partirait vraiment).
if (DEMO) {
  import('./demo/mode.js').then(async m => {
    if (!await m.installe()) return;
    demarre(); apresDemarrage();
    import('./nouvelle-version.js').then(m => m.demarrer()).catch(() => {});
  }).catch(e => {
    console.error("[relecture]", e);
    const racine = document.getElementById('root');
    racine.textContent = "Compte de relecture indisponible : rechargez. / Review mode unavailable: please reload.";
    const bouton = document.createElement('button');
    bouton.textContent = "Recharger / Reload";
    bouton.onclick = () => window.location.reload();
    racine.appendChild(bouton);
    try { plugin("SplashScreen")?.hide()?.catch(() => {}); } catch { /* pont absent */ }
  });
} else if (import.meta.env.VITE_ESSAI_A_BLANC === "1") {
  import('./dev/essai-a-blanc.js')
    .then((m) => {
      m.installe(); demarre(); apresDemarrage();
      import('./nouvelle-version.js').then(m => m.demarrer()).catch(() => {});
    })
    .catch((e) => {
      console.error("[essai à blanc]", e);
      document.getElementById('root').textContent = "Aperçu indisponible : le mode essai à blanc n'a pas pu s'installer. Rechargez la page.";
    });
} else {
  demarre(); apresDemarrage();
  import('./nouvelle-version.js').then(m => m.demarrer()).catch(() => {});
}
