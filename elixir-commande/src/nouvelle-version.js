import { APPLI } from "./natif/detection.js";

// Le nom du point d'entrée de Vite sert de version ; aucun effet sur le serveur de développement.
export function nomBundle(html) {
  return String(html || "").match(/assets\/index-[\w-]+\.js\b/)?.[0] || null;
}

const rappels = new WeakMap();
export function afficher({ doc = document, fenetre = window } = {}) {
  const existant = doc.querySelector(".ex-nouvelle-version");
  if (existant) return existant;
  if (rappels.has(doc)) return null;
  if (!doc.querySelector("#ex-nouvelle-version-style")) {
    const style = doc.createElement("style");
    style.id = "ex-nouvelle-version-style";
    style.textContent = `
      .ex-nouvelle-version { position:fixed; z-index:10001; top:12px; left:12px; right:12px;
        box-sizing:border-box; padding:16px; background:var(--paper); color:var(--ink); border:1px solid var(--line);
        border-radius:16px; box-shadow:var(--shadow-2); font:inherit; font-size:14px; line-height:1.5; }
      .ex-nouvelle-version p { margin:0 0 12px; }
      .ex-nouvelle-version button { font:inherit; font-weight:600; padding:8px 16px; border-radius:24px; cursor:pointer; }
      .ex-nouvelle-version .ex-btn-petrole { border:1px solid var(--petrol); margin-right:8px; }
      .ex-nouvelle-version .ex-btn-ligne { color:var(--ink); border:1px solid var(--line); }
      @media (min-width:640px) { .ex-nouvelle-version { top:auto; right:auto; bottom:16px; left:16px;
        max-width:380px; } }
    `;
    doc.head.appendChild(style);
  }
  const bandeau = doc.createElement("div");
  bandeau.className = "ex-nouvelle-version";
  bandeau.setAttribute("role", "status");
  const texte = doc.createElement("p");
  texte.textContent = APPLI ? "Une nouvelle version est disponible." : "Une nouvelle version du site est disponible.";
  const recharger = doc.createElement("button");
  recharger.type = "button";
  recharger.className = "ex-btn-petrole";
  recharger.textContent = "Recharger";
  recharger.addEventListener("click", () => {
    if (recharger.disabled) return;
    recharger.disabled = true;
    fenetre.setTimeout(() => { recharger.disabled = false; }, 3000);
    fenetre.location.reload();
  });
  const plusTard = doc.createElement("button");
  plusTard.type = "button";
  plusTard.className = "ex-btn-ligne";
  plusTard.textContent = "Plus tard";
  plusTard.addEventListener("click", () => {
    if (rappels.has(doc)) return;
    bandeau.remove();
    rappels.set(doc, fenetre.setTimeout(() => {
      rappels.delete(doc);
      afficher({ doc, fenetre });
    }, 30 * 60000));
  });
  bandeau.appendChild(texte);
  bandeau.appendChild(recharger);
  bandeau.appendChild(plusTard);
  doc.body.appendChild(bandeau);
  return bandeau;
}

export function demarrer({ doc = document, fenetre = window, lire = async () => {
  const res = await fenetre.fetch("/", { cache: "no-store", credentials: "omit" });
  if (!res.ok) throw new Error("Lecture indisponible");
  return res.text();
}, maintenant = Date.now, intervalleMs = 15 * 60000, minMs = 5 * 60000 } = {}) {
  const reference = nomBundle(doc.querySelector('script[src*="assets/index-"]')?.src);
  if (!reference) return null;
  let dernier = -Infinity, enCours = false, arrete = false;
  const arreter = () => {
    arrete = true;
    fenetre.clearInterval(intervalle);
    doc.removeEventListener("visibilitychange", verifier);
  };
  const verifier = async () => {
    if (arrete || enCours || doc.visibilityState !== "visible" || maintenant() - dernier < minMs) return;
    dernier = maintenant();
    enCours = true;
    try {
      const nom = nomBundle(await lire());
      if (!arrete && nom && nom !== reference) {
        arreter();
        afficher({ doc, fenetre });
      }
    } catch { /* Hors ligne, serveur indisponible : aucune interruption du travail. */ }
    finally { enCours = false; }
  };
  const intervalle = fenetre.setInterval(verifier, intervalleMs);
  doc.addEventListener("visibilitychange", verifier);
  return { verifier, arreter };
}
