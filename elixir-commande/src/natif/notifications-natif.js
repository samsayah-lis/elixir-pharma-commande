import { lireEnv } from "../notifications/plateforme.js";
import { lienValide } from "../notifications/regles.js";
import { plugin } from "./detection.js";

const CLE = "elixir_notifications", CLE_OUVERTE = "elixir_notif_ouverte";
export const canalDe = (appli) => appli?.plateforme === "ios" ? "apns" : "fcm";
const indisponible = () => Object.assign(new Error("indisponible"), { code: "indisponible" });

// Même interface que le navigateur web ; seuls les plugins natifs conservent l'abonnement.
export function navigateurNatif(appli, w = window) {
  const push = w.Capacitor?.Plugins?.PushNotifications;
  const preferences = w.Capacitor?.Plugins?.Preferences;
  const canal = canalDe(appli);
  let permission = "default", pret = false, serveurPret = false, revision = 0;
  const binaire = appli?.plateforme !== "android" ? Promise.resolve(true) : (() => {
    try { return Promise.resolve(w.Capacitor?.Plugins?.Coquille?.etat()).then(r => r?.fcm === true, () => false); }
    catch { return Promise.resolve(false); }
  })();
  const traduire = (r) => r?.receive === "granted" ? "granted" : r?.receive === "denied" ? "denied" : "default";
  const lirePermission = async (methode) => {
    const ordre = ++revision;
    const r = await push[methode]();
    const p = traduire(r);
    if (ordre === revision) permission = p;
    return p;
  };
  const rafraichir = () => lirePermission("checkPermissions");
  // Démarré immédiatement ; une réponse ancienne ne remplace pas celle d'un clic plus récent.
  rafraichir().catch(() => {});
  const demanderPermission = () => lirePermission("requestPermissions");
  const lire = async () => {
    try {
      const v = JSON.parse((await preferences.get({ key: CLE })).value);
      if (v?.canal !== canal || typeof v.jeton !== "string" || typeof v.auth !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(v.auth)) return null;
      if (!(canal === "apns" ? /^[0-9a-f]{64,200}$/i : /^[A-Za-z0-9_:-]{64,900}$/).test(v.jeton)) return null;
      return { canal, jeton: canal === "apns" ? v.jeton.toLowerCase() : v.jeton, auth: v.auth };
    } catch { return null; }
  };
  const abonnement = (natif) => ({
    endpoint: `${canal}:${natif.jeton}`, natif, options: undefined,
    toJSON: () => ({ endpoint: `${canal}:${natif.jeton}`, keys: { auth: natif.auth } }),
    unsubscribe: async () => {
      try { await preferences.remove({ key: CLE }); } catch { /* stockage indisponible */ }
      try { if (await binaire) await push.unregister(); } catch { /* déjà retiré ou plugin indisponible */ }
      return true;
    },
  });
  let compteur = 0, attente = null, promesse = null;
  const recevoir = (erreur, r) => {
    compteur++;
    if (!attente || compteur <= attente.apres) return;
    const jeton = typeof r?.value === "string" ? r.value : "";
    if (!erreur && !(canal === "apns" ? /^[0-9a-f]{64,200}$/i : /^[A-Za-z0-9_:-]{64,900}$/).test(jeton)) erreur = new Error("Jeton illisible");
    attente.terminer(erreur, canal === "apns" ? jeton.toLowerCase() : jeton);
  };
  // Installer et vider la file retenue avant de permettre un nouvel enregistrement.
  const ecouteurs = [];
  for (const [nom, fn] of [["registration", r => recevoir(null, r)],
    ["registrationError", () => recevoir(new Error("Échec d'enregistrement"))]]) {
    try { ecouteurs.push(Promise.resolve(push.addListener(nom, fn)).then(() => true, () => false)); }
    catch { ecouteurs.push(Promise.resolve(false)); }
  }
  const ecoutePrete = Promise.all(ecouteurs).then(r => r.every(Boolean));
  const attendreJeton = () => {
    if (promesse) return promesse;
    promesse = (async () => {
      if (!await ecoutePrete || !await binaire || !pret || !appli?.pont) throw indisponible();
      return new Promise((resolve, reject) => {
        const courant = { apres: compteur, terminer: (erreur, jeton) => {
          if (attente !== courant) return;
          attente = null;
          w.clearTimeout(delai);
          if (erreur) reject(erreur); else resolve(jeton);
        } };
        const delai = w.setTimeout(() => courant.terminer(new Error("Délai d'enregistrement dépassé")), 15_000);
        attente = courant;
        courant.apres = compteur;
        try { Promise.resolve(push.register()).catch(e => courant.terminer(e)); }
        catch (e) { courant.terminer(e); }
      });
    })().finally(() => { promesse = null; });
    return promesse;
  };
  const sauver = async (jeton, ancien) => {
    const auth = ancien?.jeton === jeton ? ancien.auth : w.btoa(String.fromCharCode(...w.crypto.getRandomValues(new Uint8Array(16))))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const natif = { canal, jeton, auth };
    await preferences.set({ key: CLE, value: JSON.stringify(natif) });
    return abonnement(natif);
  };
  const reg = { pushManager: {
    gardee: async () => { const v = await lire(); return v ? abonnement(v) : null; },
    getSubscription: async () => {
      try { if (await rafraichir() !== "granted") return null; } catch { return null; }
      const v = await lire();
      return v ? abonnement(v) : null;
    },
    subscribe: async () => {
      // Aucun await avant la demande système : elle appartient au geste de l'utilisateur.
      const p = await demanderPermission();
      if (p !== "granted") throw Object.assign(new Error("Autorisation refusée"), { name: "NotAllowedError" });
      if (!pret || !appli?.pont || !preferences) throw indisponible();
      const jeton = await attendreJeton();
      const ancien = await lire();
      return sauver(jeton, ancien);
    },
  } };
  return {
    env: () => ({ ...lireEnv(w), natif: true, appli: true, permission, canalPret: pret }),
    canalPret: async (v) => { serveurPret = v === true; pret = false; const oui = await binaire; pret = serveurPret && oui; }, canal,
    verifierJeton: async () => {
      try {
        if (await rafraichir() !== "granted" || !pret) return null;
        const ancien = await lire();
        if (!ancien) return null;
        const jeton = await attendreJeton();
        if (jeton === ancien.jeton) return null;
        return { ancien: abonnement(ancien), nouveau: await sauver(jeton, ancien) };
      } catch { return null; }
    },
    // Si l'inscription serveur échoue, garder la preuve connue pour réessayer au démarrage.
    retablirJeton: async ({ ancien, nouveau }) => {
      if ((await lire())?.auth === nouveau.natif.auth) await preferences.set({ key: CLE, value: JSON.stringify(ancien.natif) });
    },
    enregistrement: async () => reg, enregistrer: async () => reg, pret: async () => reg,
    permission: () => permission, demanderPermission, rafraichir,
    fetch: (...a) => w.fetch(...a), ecouterMessages: () => {},
    aller: (url) => w.location.assign(url), origine: () => w.location.origin, surAdmin: () => false,
  };
}

const ouvertures = new WeakSet();
export function ecouterOuverture(appli, w = window) {
  try {
    if (!appli?.pont || ouvertures.has(w)) return;
    const push = w.Capacitor?.Plugins?.PushNotifications;
    if (!push) return;
    ouvertures.add(w);
    // Android seulement : l'activité recréée rejoue le toucher (même identifiant). Sur iPhone, l'identifiant est celui
    // du regroupement (apns-collapse-id) : deux notifications d'une même commande le partagent, les ignorer serait une
    // erreur. Le dernier identifiant traité est gardé par le plugin Preferences (pas de stockage web).
    const preferences = appli.plateforme === "android" ? w.Capacitor?.Plugins?.Preferences : null;
    let dernier = Promise.resolve(preferences?.get({ key: CLE_OUVERTE })).then(r => r?.value ?? null, () => null);
    push.addListener("pushNotificationActionPerformed", async (e) => {
      try {
        const id = e?.notification?.id;
        if (preferences && typeof id === "string" && id.length) {
          const precedent = await dernier;
          if (id === precedent) return;
          dernier = Promise.resolve(id);
          try { Promise.resolve(preferences.set({ key: CLE_OUVERTE, value: id })).catch(() => {}); } catch { /* stockage indisponible */ }
        }
        const url = lienValide(e?.notification?.data?.url);
        if (url && new URL(url, w.location.origin).href !== w.location.href) w.location.assign(url);
      } catch { /* données ou fenêtre indisponibles */ }
    });
  } catch { /* le pont ne doit jamais bloquer le démarrage */ }
}

export async function creerCanaux(appli) {
  if (!appli?.pont || appli.plateforme !== "android") return;
  for (const [id, name, importance] of [["commandes", "Commandes", 4], ["stock", "Retours en stock", 4],
    ["offres", "Offres et nouveautés", 3], ["infos", "Informations", 3]]) {
    try { await plugin("PushNotifications")?.createChannel({ id, name, description: name, importance }); } catch { /* canal indisponible */ }
  }
}
