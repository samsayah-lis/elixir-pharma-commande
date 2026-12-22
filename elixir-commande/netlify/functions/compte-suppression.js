// ── Demande de suppression de compte (appli des stores et site) : docs/appli-stores.md ──
// Une pharmacie connectée demande la suppression de son compte. La fonction prévient l'équipe par e-mail, accuse réception
// à la pharmacie et lit la marque anti-doublon pendant 30 jours, sans la purger (empreinte de l'adresse, jamais l'adresse).
// Marque provisoire avant l'envoi, reprise du même numéro (après 10 s si l'issue de l'essai est inconnue, tout de suite après un
// échec connu) ; marque définitive : rappel à l'équipe après 10 min, au plus un par 24 h. Deux appels à la même milliseconde
// peuvent encore donner deux numéros (lecture puis écriture, sans verrou en base) : accepté, l'équipe voit deux e-mails.
// Elle ne supprime rien : la suppression reste une procédure de l'équipe (liste « À faire » de l'e-mail). Rien n'est lu ni écrit avant un
// jeton valide. Lectures de la base bornées à 1,5 s (jamais bloquantes), e-mail d'équipe à 4 s, le tout à 9 s.
import { getCors } from "./cors.js";
import { rateLimit } from "./rate-limit.js";
import { verifierJeton } from "./auth.js";
import { json, jetonDe, estApercu } from "./_push.js";
import { sendMail, ADMIN_MAIL } from "./_gp-mail.js";
import { kvGet, kvSet } from "./_kv.js";
import { empreinte, numeroDemande, mailEquipe, mailAccuse, mailRappel, causeEnvoi, borner, MESSAGE_ENVOI, messageRappel } from "./_compte-suppression.js";

async function lirePharmacie(email) {
  const cle = process.env.SUPABASE_KEY;
  const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/elixir_pharmacies?email=eq.${encodeURIComponent(email)}&select=name&limit=1`, {
    headers: { apikey: cle, Authorization: `Bearer ${cle}` },
  });
  if (!res.ok) return null;
  return (await res.json())?.[0] || null;
}

export async function traiter(event, deps = {}) {
  const cors = { ...getCors(event), "Cache-Control": "no-store" };
  const journal = deps.journal || (o => console.log(JSON.stringify(o)));
  const noter = (code, numero, detail = {}) => journal({ evt: "compte_suppression", code, ...(numero ? { numero } : {}), ...detail });
  const repondre = (statut, corps, code = "erreur", detail) => { noter(code, corps.numero, { ...(statut >= 400 ? { statut, motif: corps.error } : {}), ...detail }); return json(cors, statut, corps); };
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: cors, body: "" };
  if (event.httpMethod !== "POST") return repondre(405, { error: "methode" });
  if (estApercu(event)) return repondre(404, { error: "introuvable" });
  const limite = rateLimit(event, 6, 600);
  if (limite) { noter("erreur", null, { statut: 429, motif: "quota" }); return { ...limite, headers: { ...cors, ...limite.headers, "Cache-Control": "no-store" } }; }
  const echeance = Date.now() + 8900; // 100 ms de marge pour rendre la réponse avant 9 s.
  const attendre = (operation, ms) => {
    const reste = echeance - Date.now();
    if (reste <= 0) return Promise.reject(Object.assign(new Error("delai"), { indisponible: true, delai: true }));
    return borner(operation, Math.min(ms, reste));
  };
  const kv = deps.kv || { lire: kvGet, ecrire: kvSet };
  const envoyer = (mail, ms) => attendre(() => (deps.envoyerMail || sendMail)(mail), ms).catch(e => ({ sent: false, reason: e?.delai ? "delai" : "exception" }));
  const echecEnvoi = (reason, numero) => { noter("envoi", numero, { cause: causeEnvoi(reason) }); return json(cors, 503, { error: "envoi", message: MESSAGE_ENVOI }); };
  try {
    let user;
    try { user = await attendre(() => (deps.verifier || verifierJeton)(jetonDe(event)), 6000); }
    catch (e) {
      if (e?.indisponible) return repondre(503, { error: "indisponible", message: "Connexion momentanément indisponible : réessayez dans un instant." });
      throw e;
    }
    if (!user) return repondre(401, { error: "reconnexion" });
    if (user.isAdmin) return repondre(403, { error: "admin" });
    const cip = String(user.cip || "").trim();
    if (!cip) return repondre(403, { error: "fiche" });
    const email = String(user.email || "").trim().toLowerCase();
    const brut = String(event.body || "");
    if (brut.length > 2000) return repondre(413, { error: "requete" });
    let corps;
    try { corps = JSON.parse(brut); } catch { return repondre(400, { error: "requete" }); }
    if (corps?.action !== "demander" || corps?.confirmation !== true) return repondre(400, { error: "requete" });
    const origine = ["appli-ios", "appli-android", "site"].includes(corps.origine) ? corps.origine : "site";
    const cle = `compte_suppr:${empreinte(email)}`;
    const date = (deps.maintenant || (() => new Date()))();
    // Une lecture en échec n'est pas « aucune marque » : on continue (jamais bloquant), mais sans rien écrire avant l'envoi,
    // pour ne pas écraser une marque définitive par une provisoire.
    let lue = true;
    const marque = await attendre(() => kv.lire(cle), 1500).catch(() => { lue = false; return null; });
    const age = date.getTime() - Date.parse(marque?.le);
    const recente = typeof marque?.numero === "string" && /^SUP-\d{8}-[A-F0-9]{4}$/.test(marque.numero)
      && Number.isFinite(age) && age >= 0 && age < 30 * 86400e3;
    if (recente && marque.attente !== true) {
      const deja = { ok: true, deja: true, numero: marque.numero, le: marque.le };
      const ageRappel = date.getTime() - Date.parse(marque.rappel);
      // Rappel à l'équipe : pas dans les 10 premières minutes (réponse perdue, la pharmacie recommence), puis au plus un par 24 h.
      if (age >= 600000 && !(ageRappel >= 0 && ageRappel < 86400e3)) {
        const rappel = await envoyer({ ...mailRappel({ ...deja, email, cip, origine }), to: ADMIN_MAIL, replyTo: email }, 4000);
        if (!rappel?.sent) return repondre(503, { error: "envoi", numero: marque.numero, message: messageRappel(marque.numero) }, "envoi", { cause: causeEnvoi(rappel?.reason) });
        await attendre(() => kv.ecrire(cle, { numero: marque.numero, le: marque.le, rappel: date.toISOString() }), 1500).catch(() => {});
      }
      return repondre(200, deja, "deja");
    }
    // Marque provisoire de moins de 10 s sans échec noté : un autre appel est en cours, on n'envoie pas deux fois.
    if (recente && marque.echec !== true && age < 10000) return repondre(503, { error: "envoi", message: MESSAGE_ENVOI }, "envoi", { cause: "en_cours" });
    const numero = recente ? marque.numero : numeroDemande(date, deps.alea), le = date.toISOString();
    const [pharmacie] = await Promise.all([
      attendre(() => (deps.lirePharmacie || lirePharmacie)(email), 1500).catch(() => null),
      lue ? attendre(() => kv.ecrire(cle, { numero, le, attente: true }), 1500).catch(() => {}) : null,
    ]);
    const demande = { numero, le, email, cip, origine, nom: String(pharmacie?.name || "") };
    const equipe = await envoyer({ ...mailEquipe(demande), to: ADMIN_MAIL, replyTo: email }, 4000);
    if (!equipe?.sent) {
      // Échec connu : le verrou est levé (le prochain essai reprend ce numéro tout de suite). Délai dépassé : issue inconnue, le verrou reste.
      if (lue && equipe?.reason !== "delai") await attendre(() => kv.ecrire(cle, { numero, le, attente: true, echec: true }), 1500).catch(() => {});
      return echecEnvoi(equipe?.reason, numero);
    }
    const ecrite = await attendre(() => kv.ecrire(cle, { numero, le }), 1500).then(() => true, () => false);
    const accuse = await envoyer({ ...mailAccuse(demande), to: email, replyTo: ADMIN_MAIL }, 3000);
    return repondre(200, { ok: true, numero, le, accuse: accuse?.sent === true }, "demande", ecrite ? undefined : { marque: "non_ecrite" });
  } catch (e) {
    // Un nom d'erreur seulement, jamais son message ; noms personnalisés non sûrs réduits à Error.
    const name = typeof e?.name === "string" && /^(?:Error|[A-Za-z]+Error)$/.test(e.name) ? e.name : "Error";
    return repondre(503, { error: "indisponible" }, "erreur", { name });
  }
}
export const handler = event => traiter(event);
