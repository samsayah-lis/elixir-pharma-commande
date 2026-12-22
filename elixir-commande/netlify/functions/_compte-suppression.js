import { createHmac, randomBytes } from "node:crypto";

const SECRET = process.env.GP_KEY_SECRET || process.env.CRON_SECRET || process.env.SUPABASE_KEY || "rl";
export const empreinte = (adresse, secret = SECRET) => createHmac("sha256", secret).update(adresse).digest("hex").slice(0, 32);
export const dateParis = (date, heure = false) => new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric",
  ...(heure ? { hour: "2-digit", minute: "2-digit" } : {}),
}).format(date);
export function numeroDemande(date, alea = randomBytes) {
  const [jour, mois, an] = dateParis(date).split("/");
  return `SUP-${an}${mois}${jour}-${alea(2).toString("hex").toUpperCase()}`;
}
export const echapper = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const STYLE = "font-family:Arial,Helvetica,sans-serif;color:#1c2b33;max-width:720px";
export const A_FAIRE = [
  "Demande faite depuis une session ouverte avec cette adresse : aucune autre vérification d'identité n'est nécessaire.",
  "Retirer l'adresse de la fiche cliente du logiciel de gestion, ET retirer le compte du site, ET retirer le compte de connexion : retirer l'adresse de la fiche seule ne ferme pas l'accès, et sans ce retrait la synchronisation recrée le compte.",
  "Retirer les appareils de notification et les alertes de retour en stock de cette adresse.",
  "Si c'est le dernier compte de l'officine, ou à la demande du titulaire : effacer aussi les favoris, l'historique des recherches, l'historique des notifications et les justificatifs encore gardés dans la base du site.",
  "Conserver les commandes, bons de livraison, factures et avoirs (obligations légales). Les habitudes de commande sont recalculées à partir des commandes conservées.",
  "Confirmer la suppression par e-mail à la pharmacie, au plus tard 30 jours après la demande, et garder la trace du traitement.",
  "Si la pharmacie annule : lui répondre et ne rien supprimer. Si elle refait sa demande dans les 30 jours, vous recevrez un rappel portant ce même numéro (au plus un par 24 heures).",
];
export const messageRappel = numero => `Votre demande n° ${numero} est déjà enregistrée. Nous n'avons pas pu prévenir l'équipe de votre nouvelle demande : réessayez dans un instant, ou écrivez à pharmacien@elixirpharma.fr.`;
export const MESSAGE_ENVOI = "Votre demande n'a pas pu être enregistrée : réessayez dans un instant, ou écrivez à pharmacien@elixirpharma.fr.";
export function mailEquipe({ numero, le, email, nom, cip, origine }) {
  const libelle = { "appli-ios": "Appli iPhone", "appli-android": "Appli Android", site: "Site" }[origine];
  return {
    subject: `Demande de suppression de compte — ${nom || email} — ${numero}`,
    html: `<div style="${STYLE}"><p>Demande n° ${echapper(numero)} du ${echapper(dateParis(new Date(le), true))} (Paris)</p>
<p>Adresse de connexion : ${echapper(email)}<br>Nom : ${echapper(nom)}<br>CIP : ${echapper(cip)}<br>Origine : ${echapper(libelle)}</p>
<h2>À faire</h2><ul>${A_FAIRE.map(t => `<li>${echapper(t)}</li>`).join("")}</ul></div>`,
  };
}
export function mailRappel({ numero, le, email, cip, origine }) {
  const libelle = { "appli-ios": "Appli iPhone", "appli-android": "Appli Android", site: "Site" }[origine];
  return {
    subject: `Rappel — demande de suppression de compte ${numero} (nouvelle demande reçue)`,
    html: `<div style="${STYLE}"><p>Une nouvelle demande de suppression vient d'être faite pour ce compte, déjà enregistrée sous le n° ${echapper(numero)} du ${echapper(dateParis(new Date(le), true))} (Paris).</p>
<p>Adresse de connexion : ${echapper(email)}<br>CIP : ${echapper(cip)}<br>Origine : ${echapper(libelle)}</p>
<p>Si la première demande a été annulée ou n'est pas encore traitée, reprenez-la : la pharmacie voit à l'écran que sa demande est déjà enregistrée. Vous recevez au plus un rappel par 24 heures : si elle refait encore sa demande d'ici là, vous n'en serez pas prévenu.</p></div>`,
  };
}
// Classes fermées : aucune raison brute du prestataire ne doit atteindre le journal.
export function causeEnvoi(reason) {
  if (typeof reason !== "string") return "refus";
  if (/^RESEND_API_KEY absent/.test(reason)) return "cle_absente";
  if (reason.startsWith("envoi impossible")) return "reseau";
  const http = /^HTTP ([1-5][0-9]{2})$/.exec(reason);
  if (http) return `http_${http[1]}`;
  return ["delai", "exception"].includes(reason) ? reason : "refus";
}
export function mailAccuse({ email, numero, le }) {
  const paragraphes = ["Bonjour,",
    `Nous avons bien reçu votre demande de suppression du compte ${email} (demande n° ${numero} du ${dateParis(new Date(le))}).`,
    "Votre accès à l'application et au site de commande sera fermé et les données de votre compte en ligne seront effacées, au plus tard 30 jours après votre demande. Un e-mail vous le confirmera.",
    "Les commandes, bons de livraison, factures et avoirs de l'officine sont conservés pendant les durées prévues par la réglementation.",
    "Cette demande ne résilie pas la relation commerciale entre votre officine et Elixir Pharma, et ne supprime pas les comptes de vos collègues.",
    "Vous n'êtes pas à l'origine de cette demande, ou vous changez d'avis ? Répondez à ce message ou appelez le 01 86 04 39 95 : nous l'annulons.",
    "Elixir Pharma · pharmacien@elixirpharma.fr · 01 86 04 39 95"];
  return { subject: "Votre demande de suppression de compte Elixir Pharma",
    html: `<div style="${STYLE}">${paragraphes.map(p => `<p>${echapper(p)}</p>`).join("")}</div>` };
}

// Toute minuterie créée ici est retirée, y compris si l'opération lève synchroniquement.
// Comme _chat-demandes, un délai d'envoi dépassé est compté comme non envoyé.
export async function borner(operation, ms) {
  let minuterie;
  try {
    return await Promise.race([Promise.resolve().then(operation), new Promise((_, rejeter) => {
      minuterie = setTimeout(() => rejeter(Object.assign(new Error("delai"), { indisponible: true, delai: true })), ms);
    })]);
  } finally { clearTimeout(minuterie); }
}
