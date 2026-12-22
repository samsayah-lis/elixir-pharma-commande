import { plugin } from "./detection.js";

let demarre = false;
export function demarrer(appli) {
  try {
    if (!appli?.pont || demarre) return;
    demarre = true; // Un seul écouteur par chargement, même si le démarrage est rappelé.
    import("./documents.js").then(m => m.viderDocuments()).catch(() => {});
    // Morceau séparé : s'il ne se charge pas (réseau instable au lancement), nouvel essai après 3 s puis au retour du
    // réseau — sinon, pour toute la session, toucher une notification n'ouvrirait aucun écran.
    const notifications = () => import("./notifications-natif.js").then((m) => {
      m.ecouterOuverture(appli, window);
      m.creerCanaux(appli);
    });
    notifications().catch(() => setTimeout(() => notifications().catch(() => {
      window.addEventListener("online", () => notifications().catch(() => {}), { once: true });
    }), 3000));
    try { plugin("SplashScreen")?.hide()?.catch(() => {}); } catch { /* pont indisponible */ }
    if (appli.plateforme === "android") {
      plugin("App")?.addListener("backButton", (e) => {
        try {
          const retour = new CustomEvent("elixir:retour", { bubbles: true, cancelable: true });
          document.dispatchEvent(retour);
          if (retour.defaultPrevented) return;
          if (e && e.canGoBack) window.history.back();
          else plugin("App")?.minimizeApp?.()?.catch(() => {});
        } catch { /* le pont ne doit pas interrompre le site */ }
      });
    }
  } catch { /* plugins absents ou indisponibles */ }
}
