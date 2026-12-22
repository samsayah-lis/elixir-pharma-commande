export const CONFIRMATION = "Votre accès à l'application et au site de commande sera fermé, et les données de votre compte en ligne seront effacées, au plus tard 30 jours après votre demande. Les commandes, factures et bons de livraison de l'officine sont conservés pendant les durées prévues par la réglementation. Cette demande ne supprime pas les comptes de vos collègues.";
export const ECHEC = "Votre demande n'a pas pu être enregistrée : réessayez dans un instant, ou écrivez à pharmacien@elixirpharma.fr.";
export function interpreter(statut, corps = {}) {
  if (statut === 200 && corps?.ok === true && typeof corps.numero === "string" && corps.numero) {
    const date = new Date(corps.le);
    const le = Number.isNaN(date.getTime()) ? "date inconnue" : date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
    const textes = [corps.deja ? `Votre demande n° ${corps.numero} du ${le} est déjà enregistrée.` : `Demande enregistrée (n° ${corps.numero}).`];
    if (corps.exemple) textes.push("Compte de relecture : demande d'exemple. Rien n'a été envoyé ni supprimé. Vous allez seulement être déconnecté. / Review account: sample request. Nothing was sent or deleted; you are only signed out.");
    else {
      textes.push("Un e-mail vous confirmera la suppression au plus tard 30 jours après votre demande. Cet appareil est maintenant déconnecté : il ne recevra plus de notifications.");
      if (corps.accuse === false) textes.push("L'accusé de réception n'a pas pu vous être envoyé : gardez ce numéro.");
    }
    return { etat: "termine", statut, exemple: corps.exemple === true, textes };
  }
  const erreur = statut === 401 ? "Votre session a expiré : reconnectez-vous, puis recommencez."
    : statut === 403 ? "Cette demande ne peut pas être enregistrée ici pour ce compte. Réessayez dans un instant ; si ce message revient, écrivez à pharmacien@elixirpharma.fr depuis l'adresse du compte."
    : statut === 429 ? "Trop d'essais : réessayez dans quelques minutes."
    : statut === 503 && typeof corps?.message === "string" && corps.message ? corps.message : ECHEC;
  return { etat: "confirmation", statut, erreur };
}
