// APNs / FCM HTTP v1, Node 18, sans dépendance. Aucun secret ni contenu fournisseur dans les journaux.
import crypto from "node:crypto";
import nodeHttp2 from "node:http2";
import { CLES, dechiffrer } from "./_push-cles.js";

export const canalDe = (endpoint) => typeof endpoint === "string" && endpoint.startsWith("apns:") ? "apns"
  : typeof endpoint === "string" && endpoint.startsWith("fcm:") ? "fcm" : "webpush";
export const endpointNet = (endpoint) => canalDe(endpoint) === "apns" ? `apns:${endpoint.slice(5).toLowerCase()}` : endpoint;
const jetonValide = (canal, jeton) => typeof jeton === "string" && (canal === "apns" ? /^[0-9a-f]{64,200}$/.test(jeton)
  : canal === "fcm" && /^[A-Za-z0-9_:-]{64,900}$/.test(jeton));
export function validerNatif(sub) {
  const { canal, jeton, auth } = sub || {};
  const token = canal === "apns" && typeof jeton === "string" ? jeton.toLowerCase() : jeton;
  if (!jetonValide(canal, token)) return { ok: false, erreur: "jeton natif illisible" };
  const secret = String(auth ?? "").trim().replace(/=+$/, "");
  if (!/^[A-Za-z0-9_-]+$/.test(secret) || Buffer.from(secret, "base64url").length !== 16)
    return { ok: false, erreur: "secret auth illisible" };
  return { ok: true, endpoint: `${canal}:${token}`, p256dh: "natif", auth: secret, plateforme: canal === "apns" ? "ios" : "android" };
}

export function configNatif(env = process.env, cles = CLES) {
  const lire = (n) => String(env[n] || "").trim();
  function canal(noms, type) {
    const c = { ok: false, defauts: [] };
    const nomCle = noms[0], chiffree = typeof cles[nomCle] === "string" && cles[nomCle].length > 0;
    if (!noms.some((n) => lire(n)) && !chiffree) return c;
    const verifier = (nom, re) => {
      const v = lire(nom);
      if (!v) c.defauts.push(`${nom} absente`);
      else if (!re.test(v)) c.defauts.push(`${nom} illisible`);
      return v;
    };
    let pem = lire(nomCle).replace(/\\n/g, "\n");
    if (!pem && chiffree) {
      if (!env.CLES_SECRET) c.defauts.push("CLES_SECRET absente");
      else if (typeof env.CLES_SECRET !== "string" || !/^[0-9a-fA-F]{64}$/.test(env.CLES_SECRET)) c.defauts.push("CLES_SECRET illisible");
      else {
        try { pem = dechiffrer(nomCle, cles[nomCle], env.CLES_SECRET).trim().replace(/\\n/g, "\n"); }
        catch { c.defauts.push(`${nomCle} chiffrée illisible`); }
      }
    }
    let key;
    if (!pem && c.defauts.length === 0) c.defauts.push(`${nomCle} absente`);
    else if (pem) {
      try {
        if (!pem.startsWith("-----BEGIN PRIVATE KEY-----")) throw new Error();
        key = crypto.createPrivateKey(pem);
        if (key.asymmetricKeyType !== type || (type === "ec" && key.asymmetricKeyDetails?.namedCurve !== "prime256v1")) throw new Error();
      } catch { key = null; c.defauts.push(`${nomCle} illisible (clé privée ${type === "ec" ? "P-256" : "RSA"} attendue)`); }
    }
    if (type === "ec") {
      c.kid = verifier("APNS_KEY_ID", /^[A-Za-z0-9]{10}$/);
      c.team = verifier("APNS_TEAM_ID", /^[A-Za-z0-9]{10}$/);
      c.topic = lire("APNS_TOPIC") || "fr.elixirpharma.commande";
      if (!/^[A-Za-z0-9.-]{1,255}$/.test(c.topic)) c.defauts.push("APNS_TOPIC illisible");
    } else {
      c.projet = verifier("FCM_PROJECT_ID", /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/);
      c.email = verifier("FCM_CLIENT_EMAIL", /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.iam\.gserviceaccount\.com$/);
    }
    // La clé n'est pas sérialisable par inadvertance ; seules ok/defauts sortent de l'API admin.
    Object.defineProperty(c, "key", { value: key });
    c.ok = c.defauts.length === 0;
    return c;
  }
  return { apns: canal(["APNS_KEY_P8", "APNS_KEY_ID", "APNS_TEAM_ID", "APNS_TOPIC"], "ec"),
    fcm: canal(["FCM_PRIVATE_KEY", "FCM_PROJECT_ID", "FCM_CLIENT_EMAIL"], "rsa") };
}

const cacheApns = new Map(), cacheFcm = new Map();
const identite = (c, champs) => crypto.createHash("sha256").update(c.key.export({ type: "pkcs8", format: "der" })).update(JSON.stringify(champs)).digest("hex");
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function signer(c, entete, contenu, ec = false) {
  const texte = `${b64(entete)}.${b64(contenu)}`;
  return `${texte}.${crypto.sign("sha256", Buffer.from(texte), ec ? { key: c.key, dsaEncoding: "ieee-p1363" } : c.key).toString("base64url")}`;
}
function jwtApns(c, t) {
  const cle = identite(c, [c.kid, c.team]);
  let r = cacheApns.get(cle);
  // Pas de renouvellement sur un 403 : 50 minutes, donc jamais deux signatures en moins de 20 minutes.
  if (!r || t - r.iat >= 3000) {
    r = { iat: t, jeton: signer(c, { alg: "ES256", kid: c.kid }, { iss: c.team, iat: t }, true) };
    cacheApns.set(cle, r);
  }
  return r.jeton;
}
const OAUTH = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const secondes = (maintenant) => Math.floor(Number(maintenant()) / 1000);
const erreurDelai = () => Object.assign(new Error("délai dépassé"), { name: "TimeoutError" });
// Le délai couvre également la lecture du corps et les transports injectés ; pas seulement les en-têtes.
async function borner(fn, delaiMs) {
  const controller = new AbortController();
  let timer;
  try {
    return await Promise.race([Promise.resolve().then(() => fn(controller.signal)), new Promise((_, rejeter) => {
      timer = setTimeout(() => { controller.abort(); rejeter(erreurDelai()); }, delaiMs);
    })]);
  } finally { clearTimeout(timer); }
}
const lireJson = (texte) => { try { return JSON.parse(texte); } catch { return {}; } };
async function requete(transport, url, init, delaiMs) {
  return borner(async (signal) => {
    const r = await transport(url, { ...init, redirect: "manual", signal });
    return { statut: r.status, corps: lireJson(await r.text()) };
  }, delaiMs);
}
async function accesFcm(c, transport, maintenant, delaiMs) {
  let cle;
  try { cle = identite(c, [c.email, c.projet]); }
  catch { throw Object.assign(new Error("authentification FCM"), { passager: false }); }
  const t = secondes(maintenant);
  let r = cacheFcm.get(cle);
  if (r?.jeton && t < r.fin - 60) return r.jeton;
  if (r?.enCours) return r.enCours;
  r = {};
  cacheFcm.set(cle, r);
  r.enCours = (async () => {
    let assertion;
    try { assertion = signer(c, { alg: "RS256", typ: "JWT" }, { iss: c.email, scope: SCOPE, aud: OAUTH, iat: t, exp: t + 3600 }); }
    catch { throw Object.assign(new Error("authentification FCM"), { passager: false }); }   // clé illisible : configuration certaine non passagère
    const res = await requete(transport, OAUTH, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString() }, delaiMs);
    const { access_token, expires_in } = res.corps || {};
    if (res.statut !== 200 || typeof access_token !== "string" || !access_token || !Number.isFinite(Number(expires_in)) || Number(expires_in) <= 60)
      throw Object.assign(new Error("authentification FCM"), { passager: res.statut >= 500 || [408, 429].includes(res.statut) });
    r.jeton = access_token; r.fin = t + Math.min(Number(expires_in), 3600);
    return r.jeton;
  })();
  try { return await r.enCours; } finally { delete r.enCours; }
}

// Une instance par envoi groupé. http2 : module compatible node:http2, ou fonction (url, init) pour les tests.
export function creerSessions(http2 = nodeHttp2) {
  // La file appartient à l'hôte, pas à une connexion : seuls les flux déjà émis ont une issue inconnue.
  const hotes = new Map(), sessions = new Set();
  let ferme = false;
  const refusee = () => Object.assign(new Error("connexion refusée"), { passager: true });
  const pomper = (h) => {
    if (ferme || h.pompage) return;
    h.pompage = true;
    try {
      while (h.file.length) {
        const travail = h.file[0];
        if (Date.now() >= travail.echeance) { travail.finir(erreurDelai()); continue; }
        if (h.refus) { travail.finir(null, h.refus); continue; }
        let e = h.courante;
        if (e && (e.arrete || e.session.closed || e.session.destroyed)) { h.courante = null; e = null; }
        if (!e) {
          if (h.connexions >= 3) { travail.finir(refusee()); continue; }
          h.connexions++;
          let session;
          try { session = http2.connect(h.origine); } catch { continue; }
          e = { session, actifs: new Set(), prete: false, reponse: false, arrete: false };
          h.courante = e;
          sessions.add(e);
          const etat = e;
          etat.arreter = (fatal = false) => {
            etat.arrete = true;
            if (h.courante === etat) h.courante = null;
            if (fatal) {
              for (const t of [...etat.actifs]) t.finir(new Error("connexion fermée"));
              session.destroy();
            }
            pomper(h);
          };
          session.on("error", () => etat.arreter(true));
          session.on("close", () => { etat.arreter(true); sessions.delete(etat); });
          // GOAWAY : laisser finir les flux acceptés ; la file utilise une autre connexion.
          session.on("goaway", () => { etat.arreter(); session.close(); });
          session.on("remoteSettings", () => pomper(h));
        }
        const limite = Math.max(0, Math.min(e.prete ? 20 : 1, e.session.remoteSettings.maxConcurrentStreams ?? 20));
        if (e.actifs.size >= limite) break;
        h.file.shift();
        travail.lancer(e);
      }
    } finally { h.pompage = false; }
  };
  return {
    async envoyer(url, init, delaiMs) {
      if (ferme) throw new Error("connexion fermée");
      if (typeof http2 === "function") return requete(http2, url, init, delaiMs);
      const u = new URL(url);
      if (!hotes.has(u.origin)) hotes.set(u.origin, { origine: u.origin, file: [], courante: null, connexions: 0 });
      const h = hotes.get(u.origin);
      return new Promise((resolve, reject) => {
        let req, etat, timer, fini = false, rejoue = false;
        const travail = {
          echeance: Date.now() + delaiMs,
          finir(erreur, resultat) {
            if (fini) return;
            fini = true; clearTimeout(timer);
            h.file = h.file.filter((t) => t !== travail);
            etat?.actifs.delete(travail);
            if (erreur) { req?.close(nodeHttp2.constants.NGHTTP2_CANCEL); reject(erreur); }
            else resolve(resultat);
            pomper(h);
          },
          lancer(e) {
            etat = e; e.actifs.add(travail);
            let statut = 0, texte = "", termine = false, flux;
            const terminer = (erreur) => {
              if (termine || fini) return;
              termine = true;
              if (flux?.rstCode === nodeHttp2.constants.NGHTTP2_REFUSED_STREAM && !rejoue && !ferme) {
                rejoue = true;
                e.actifs.delete(travail); etat = null; req = null;
                h.file.unshift(travail);
                pomper(h);
              } else {
                const resultat = { statut, corps: lireJson(texte) };
                if (!erreur && statut === 403 && !e.prete) h.refus = resultat;
                travail.finir(erreur, resultat);
              }
            };
            try {
              flux = req = e.session.request({ ":method": "POST", ":path": u.pathname, ...init.headers });
              flux.setEncoding("utf8");
              flux.on("response", (entetes) => {
                statut = Number(entetes[":status"]); e.reponse = true;
                if (statut > 0 && statut !== 403) e.prete = true;
              });
              flux.on("data", (m) => { texte += m; if (texte.length > 16384) terminer(new Error("réponse trop longue")); });
              flux.on("error", terminer);
              flux.on("end", () => terminer(statut ? null : new Error("connexion fermée")));
              flux.on("close", () => terminer(new Error("connexion fermée")));
              flux.end(init.body);
            } catch (erreur) { terminer(erreur); }
          },
        };
        timer = setTimeout(() => {
          const morte = etat && !etat.reponse && !etat.arrete;
          const e = etat;
          // Écarter la session avant de libérer le flux : aucun suivant ne doit partir sur elle.
          if (morte) { e.arrete = true; if (h.courante === e) h.courante = null; }
          travail.finir(erreurDelai());
          if (morte) e.arreter(true);
        }, delaiMs);
        h.file.push(travail);
        pomper(h);
      });
    },
    fermerSessions() {
      ferme = true;
      for (const h of hotes.values()) for (const t of [...h.file]) t.finir(new Error("connexion fermée"));
      for (const e of sessions) e.arreter(true);
      sessions.clear(); hotes.clear();
    },
  };
}

// Liste fermée : même un faux fournisseur qui renvoie un jeton dans reason/message ne peut le faire sortir.
const RAISONS = new Set(["BadDeviceToken", "DeviceTokenNotForTopic", "TopicDisallowed", "Unregistered", "InvalidProviderToken",
  "ExpiredProviderToken", "BadCertificateEnvironment", "TooManyRequests", "TooManyProviderTokenUpdates", "InternalServerError",
  "ServiceUnavailable", "Shutdown", "BadTopic", "MissingTopic", "PayloadEmpty", "PayloadTooLarge", "BadExpirationDate",
  "BadEnvironmentKeyIdInToken", "BadEnvironmentKeyInToken", "ExpiredToken", "Forbidden", "UnrelatedKeyIdInToken",
  "BadCollapseId", "MissingProviderToken", "IdleTimeout", "UNREGISTERED", "INVALID_ARGUMENT", "SENDER_ID_MISMATCH", "PERMISSION_DENIED", "UNAUTHENTICATED", "QUOTA_EXCEEDED", "UNAVAILABLE", "INTERNAL"]);
const raisonSure = (v, statut) => RAISONS.has(v) ? v : `HTTP ${statut}`;
const etiquette = (v) => String(v ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);

export async function envoyerNatif(ligne, chargeTexte, opts = {}, deps = {}) {
  let sessions, propres = false, canal = "webpush";
  const noter = (r) => {
    // un événement par ÉCHEC seulement (comme le Web Push, aucun journal par appareil servi)
    if (!r.ok) { try { deps.journal?.({ evt: "push_natif", canal, statut: r.statut, raison: r.erreur || "erreur" }); } catch { /* journal facultatif */ } }
    return r;
  };
  try {
    canal = canalDe(ligne?.endpoint);
    const c = (deps.natif || configNatif())[canal];
    if (!c?.ok) return { ok: false, statut: 0, ignoree: true, erreur: "canal natif non configuré" };
    const endpoint = endpointNet(ligne.endpoint), token = endpoint.slice(canal === "apns" ? 5 : 4);
    // Même les lignes anciennes/manuelles sont contrôlées AVANT toute requête signée.
    if (!jetonValide(canal, token)) return noter({ ok: false, statut: 0, erreur: "jeton natif illisible" });
    const p = JSON.parse(chargeTexte);
    const { ttl = 3600, sujet, delaiMs = 5000 } = opts;
    const maintenant = deps.maintenant || Date.now;
    const transport = deps.transport || fetch;
    const tag = etiquette(p.tag), collapse = etiquette(sujet || p.tag);
    let r, raison;
    if (canal === "apns") {
      sessions = deps.sessions || creerSessions(deps.http2); propres = !deps.sessions;
      let jwt;
      try { jwt = jwtApns(c, secondes(maintenant)); }
      catch { return noter({ ok: false, statut: 0, configuration: true, erreur: "authentification APNs" }); }
      const init = { headers: { authorization: `bearer ${jwt}`, "apns-topic": c.topic, "apns-push-type": "alert", "apns-priority": "10",
        "apns-expiration": String(ttl === 0 ? 0 : secondes(maintenant) + ttl), ...(collapse ? { "apns-collapse-id": collapse } : {}), "content-type": "application/json" },
      body: JSON.stringify({ aps: { alert: { title: p.titre, body: p.corps }, sound: "default", ...(p.categorie ? { "thread-id": p.categorie } : {}) },
        url: p.url, categorie: p.categorie, id: p.id }) };
      r = await sessions.envoyer(`https://api.push.apple.com/3/device/${token}`, init, delaiMs);
      const sandbox = r.statut === 400 && r.corps?.reason === "BadDeviceToken";
      if (sandbox) {
        try { r = await sessions.envoyer(`https://api.sandbox.push.apple.com/3/device/${token}`, init, delaiMs); }
        catch { return noter({ ok: false, statut: 0, erreur: "injoignable" }); }
      }
      if (r.statut === 200) return noter({ ok: true, statut: 200 });
      raison = raisonSure(r.corps?.reason, r.statut);
      if (r.statut === 410 || (r.statut === 400 && raison === "BadDeviceToken"))
        return noter({ ok: false, statut: r.statut, retiree: true, erreur: raison });
      if (sandbox) return noter({ ok: false, statut: r.statut, erreur: raison });
      if (r.statut >= 500 || (r.statut === 429 && raison === "TooManyProviderTokenUpdates"))
        return noter({ ok: false, statut: r.statut, configuration: true, ambigu: true, passager: true, erreur: raison });
      if (r.statut === 400 && raison === "DeviceTokenNotForTopic")
        return noter({ ok: false, statut: r.statut, configuration: true, ambigu: true, erreur: raison });
      // 429 TooManyProviderTokenUpdates : c'est NOTRE jeton de fournisseur qui est en cause, pas l'appareil
      if (r.statut === 400 || r.statut === 403 || raison === "TooManyProviderTokenUpdates")
        return noter({ ok: false, statut: r.statut, configuration: true, erreur: raison });
    } else {
      let acces;
      try { acces = await accesFcm(c, transport, maintenant, delaiMs); }
      catch (e) { return noter({ ok: false, statut: 0, configuration: true, passager: e.passager ?? true, erreur: "authentification FCM" }); }
      const data = Object.fromEntries(["url", "categorie", "id"].filter((k) => p[k] != null).map((k) => [k, String(p[k])]));
      const message = { token, notification: { title: p.titre, body: p.corps }, data,
        android: { ttl: `${ttl}s`, ...(collapse ? { collapse_key: collapse } : {}), notification: {
          channel_id: ["stock", "commandes", "offres", "infos"].includes(p.categorie) ? p.categorie : "commandes", ...(tag ? { tag } : {}) } } };
      r = await requete(transport, `https://fcm.googleapis.com/v1/projects/${c.projet}/messages:send`, {
        method: "POST", headers: { Authorization: `Bearer ${acces}`, "Content-Type": "application/json" }, body: JSON.stringify({ message }) }, delaiMs);
      if (r.statut === 200) return noter({ ok: true, statut: 200 });
      const details = r.corps?.error?.details;
      const code = Array.isArray(details) ? details.find((d) => d?.["@type"] === "type.googleapis.com/google.firebase.fcm.v1.FcmError")?.errorCode : null;
      raison = raisonSure(code || r.corps?.error?.status, r.statut);
      if (r.statut === 404 && raison === "UNREGISTERED") return noter({ ok: false, statut: r.statut, retiree: true, erreur: raison });
      if (r.statut >= 500 || r.statut === 429)
        return noter({ ok: false, statut: r.statut, configuration: true, ambigu: true, passager: true, erreur: raison });
      if ((r.statut === 403 && raison === "SENDER_ID_MISMATCH") || (r.statut === 400 && raison === "INVALID_ARGUMENT"))
        return noter({ ok: false, statut: r.statut, configuration: true, ambigu: true, erreur: raison });
      if (r.statut === 401 || r.statut === 403)
        return noter({ ok: false, statut: r.statut, configuration: true, erreur: raison });
    }
    return noter({ ok: false, statut: r.statut, erreur: raison });
  } catch (e) {
    // trois connexions refusées par le fournisseur dans le lot : panne du canal, pas de l'appareil
    if (e?.passager === true) return noter({ ok: false, statut: 0, configuration: true, passager: true, erreur: "connexion refusée" });
    return noter({ ok: false, statut: 0, passager: true, erreur: ["TimeoutError", "AbortError"].includes(e?.name) ? "délai dépassé" : "injoignable" });
  } finally { if (propres) sessions?.fermerSessions(); }
}
