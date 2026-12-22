import { PREFIXE_DEMO, SUFFIXE_RELECTURE, modeDemo } from "./actif.js";
import { lire, ranger } from "./etat-local.js";
import { MENUS, OFFICINE, PRODUITS, RUBRIQUES_DEMO } from "./jeu.js";
import { ROUTES, HORS_DEMO, DIRECTES } from "./routes.js";
import { plugin } from "../natif/detection.js";
import { viderDocuments } from "../natif/documents.js";

const FONCTIONS = "/.netlify/functions/";
const CLES = ["pharmacy_token", "pharmacy_refresh_token", "session_name", "session_email", "session_cip", "demo_etat", "cart_quantities"];
let installation, ferme = false;

function purge() {
  const gardes = Object.fromEntries(CLES.map(k => [k, localStorage.getItem(k)]));
  const panier = {};
  try {
    const ancien = JSON.parse(gardes.cart_quantities || "{}");
    const codes = new Set(PRODUITS.map(p => p.cip));
    for (const menu of MENUS) menu.products.forEach((p, i) => {
      const cle = `promo_${menu.id}-${i}`, q = Number(ancien?.[cle]);
      if (codes.has(p.cip) && Number.isFinite(q) && q >= 1) panier[cle] = Math.min(999, Math.floor(q));
    });
  } catch { /* panier illisible : vide */ }
  localStorage.clear(); sessionStorage.clear();
  for (const [k, v] of Object.entries(gardes)) if (v !== null) localStorage.setItem(k, v);
  localStorage.setItem("cart_quantities", JSON.stringify(panier));
  localStorage.setItem("session_name", OFFICINE.name);
  localStorage.setItem("session_cip", OFFICINE.cip);
  const email = (gardes.session_email || "").trim().toLowerCase();
  localStorage.setItem("session_email", ["apple", "google"].some(m => email === m + SUFFIXE_RELECTURE) ? email : "");
}

async function nettoyerNatif() {
  await viderDocuments();
  try { await plugin("Preferences")?.remove({ key: "elixir_notifications" }); } catch { /* pont absent */ }
}

export async function sortir() {
  ferme = true; // les réponses en vol et les écritures en attente ne peuvent plus repeupler le stockage
  try { await nettoyerNatif(); }
  finally {
    try { localStorage.clear(); } finally {
      try { sessionStorage.clear(); } finally { window.location.replace("/"); }
    }
  }
}

// Même ménage que notifications/entree.jsx, dont la fonction ne renvoie pas sa promesse.
// Ici la promesse doit être attendue avant de remplacer l'identité de l'appareil.
async function oublierAppareilNotifications() {
  const m = await import("../notifications/client.js");
  await m.preparerNavigateur();
  const reg = await m.navigateur().enregistrement();
  if (reg) await m.oublier(reg);
}

// Chargé seulement après la réponse de la porte, avant de recharger en mode relecture.
export async function entrer(jeton, email, oublier = oublierAppareilNotifications) {
  if (typeof jeton !== "string" || !jeton.startsWith(PREFIXE_DEMO)) throw new Error("Jeton de relecture absent");
  let delai;
  try {
    await Promise.race([Promise.resolve().then(oublier).catch(() => {}), new Promise(r => { delai = setTimeout(r, 3000); })]);
  } finally { clearTimeout(delai); }
  await nettoyerNatif();
  localStorage.clear(); sessionStorage.clear();
  localStorage.setItem("pharmacy_token", jeton);
  localStorage.setItem("pharmacy_refresh_token", jeton);
  localStorage.setItem("session_name", OFFICINE.name);
  localStorage.setItem("session_email", email);
  localStorage.setItem("session_cip", OFFICINE.cip);
  window.location.replace("/");
}

function bandeau() {
  const style = document.createElement("style");
  style.textContent = "@media print{.compte-relecture{display:none!important}}";
  document.head.appendChild(style);
  const b = document.createElement("div");
  b.className = "compte-relecture";
  b.setAttribute("role", "status");
  b.textContent = "Compte de relecture — aucune commande n'est transmise";
  Object.assign(b.style, {
    position: "fixed", top: "env(safe-area-inset-top, 0px)", left: "env(safe-area-inset-left, 0px)", right: "env(safe-area-inset-right, 0px)",
    zIndex: "2147483000", pointerEvents: "none", textAlign: "center", background: "#92400e", color: "white",
    padding: "2px 6px", font: "600 11px/1.3 system-ui", boxSizing: "border-box",
  });
  document.body.appendChild(b);
}

async function installer() {
  purge(); // avant tout appel et avant le premier rendu
  const adresse = new URL(window.location.href);
  if (/^\/(admin|crm)\/?$/.test(adresse.pathname) || adresse.hash === "#admin" || /^#crm(?:\/|$)/.test(adresse.hash)) {
    await sortir(); return false;
  }
  // les cinq rayons du jeu, plus deux vues sans produit réel : la page d'accueil et la saisie (recherche, lecteur de codes)
  modeDemo.rubriques = [...RUBRIQUES_DEMO, "accueil", "saisie"];
  const fetchReel = window.fetch.bind(window);
  // en file : seulement les routes qui modifient l'état gardé sur l'appareil (les autres POST partent comme des lectures)
  const MODIFIE = ["favoris", "restock-alert", "order-save", "push-abonnement"];
  let file = Promise.resolve(), revision = 0, ecritureActive = 0, numero = 0, rangee = 0;
  window.fetch = async (entree, options) => {
    if (ferme) throw new TypeError("Failed to fetch");
    const req = typeof Request !== "undefined" && entree instanceof Request ? entree : null;
    const url = new URL(req ? req.url : String(entree), window.location.href);
    if (url.origin !== adresse.origin) throw new TypeError("Failed to fetch");
    if (!url.pathname.startsWith(FONCTIONS)) return fetchReel(entree, options);
    const nom = url.pathname.slice(FONCTIONS.length).split("/")[0];
    if (DIRECTES.includes(nom) && nom !== "demo") return fetchReel(entree, options);
    if (nom !== "demo") {
      if (!ROUTES.includes(nom) && !HORS_DEMO.includes(nom)) console.warn("[relecture] Fonction non classée :", nom);
      url.pathname = FONCTIONS + "demo";
      url.searchParams.set("f", nom);
    }
    const requete = new Request(req || new URL(String(entree), window.location.href), options);
    const corps = !["GET", "HEAD"].includes(requete.method);
    const ecriture = corps && MODIFIE.includes(url.searchParams.get("f"));
    const envoyer = async () => {
      if (ferme) throw new TypeError("Failed to fetch");
      const lecturePendantEcriture = ecritureActive > 0;
      const rang = ecriture ? ++numero : 0;
      if (ecriture) { ecritureActive++; revision++; }
      const depart = revision;
      try {
        const headers = new Headers(requete.headers);
        headers.set("Authorization", "Bearer " + localStorage.getItem("pharmacy_token"));
        headers.set("X-Demo-Etat", lire());
        // Un corps Request est un flux ; keepalive (sendBeacon) exige un corps de taille connue.
        const cible = new Request(url, {
          method: requete.method, headers, body: corps ? await requete.arrayBuffer() : undefined,   // pas requete.body : absent des moteurs d'avant 2022
          credentials: requete.credentials, cache: requete.cache, mode: requete.mode, redirect: "error",
          referrer: requete.referrer, referrerPolicy: requete.referrerPolicy, integrity: requete.integrity,
          keepalive: requete.keepalive, signal: requete.signal,
        });
        const reponse = await fetchReel(cible);
        if (ferme) throw new TypeError("Failed to fetch");
        if (reponse.status === 401 || (reponse.status === 404 && (await reponse.clone().json().catch(() => null))?.error === "indisponible")) {
          await sortir(); throw new TypeError("Failed to fetch");
        }
        const etat = reponse.headers.get("X-Demo-Etat");
        // écriture : jamais l'état d'une réponse plus ancienne que la dernière rangée ; lecture : jamais pendant une écriture
        if (etat !== null && (ecriture ? rang > rangee : (!lecturePendantEcriture && !ecritureActive && depart === revision))) {
          if (ecriture) rangee = rang;
          ranger(etat); revision++;
        }
        return reponse;
      } finally { if (ecriture) { ecritureActive--; revision++; } }
    };
    if (!ecriture) return envoyer();
    const signal = requete.signal;
    const abandon = () => signal.reason ?? new DOMException("Aborted", "AbortError");
    const depart = file.then(() => { if (signal.aborted) throw abandon(); return envoyer(); });
    // la file avance quand l'écriture aboutit, échoue, ou après 20 s : une requête figée ne bloque pas les suivantes
    file = Promise.race([depart.catch(() => {}), new Promise(r => setTimeout(r, 20000))]);
    // l'appelant qui abandonne pendant l'attente est servi tout de suite, sans attendre son tour
    return Promise.race([depart, new Promise((_, refus) => {
      if (signal.aborted) refus(abandon()); else signal.addEventListener("abort", () => refus(abandon()), { once: true });
    })]);
  };
  // Aucun XMLHttpRequest utilisé dans src/ : tous les transports actuels passent par ces deux entrées.
  const beaconReel = navigator.sendBeacon?.bind(navigator);
  navigator.sendBeacon = (cible, donnees) => {
    try {
      const url = new URL(String(cible), window.location.href);
      if (ferme || url.origin !== adresse.origin) return false;
      if (!url.pathname.startsWith(FONCTIONS)) return beaconReel?.(cible, donnees) ?? false;
      void window.fetch(cible, { method: "POST", body: donnees, keepalive: true }).catch(() => {});
      return true;
    } catch { return false; }
  };
  bandeau();
  try {
    const r = await window.fetch(FONCTIONS + "demo?f=etat");
    if (!r.ok) throw new Error("État de relecture indisponible");
    const etat = await r.json();
    if (etat.ok !== true) throw new Error("État de relecture invalide");
    modeDemo.magasin = etat.magasin;
  } catch (e) {
    if (ferme) return false;
    if (!(e instanceof TypeError)) throw e; // seule une panne réseau autorise le démarrage hors ligne
  }
  return true;
}

export async function installe() {
  installation ||= installer();
  return installation;
}
