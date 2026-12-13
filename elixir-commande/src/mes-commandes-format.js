// Formats propres à la consultation tous canaux, sans React ni stockage.
export function libelleOrigine(origine) {
  const libelles = { site: "Site", logiciel: "Logiciel de l'officine", saisie: "Saisie par Elixir" };
  return Object.hasOwn(libelles, origine) ? libelles[origine] : "Autre canal";
}

export function resumeLignes({ lignes = 0, lignes_non_servies = 0, lignes_partielles = 0 }) {
  return [`${lignes} ligne${lignes > 1 ? "s" : ""}`,
    lignes_non_servies > 0 && `${lignes_non_servies} non servie${lignes_non_servies > 1 ? "s" : ""}`,
    lignes_partielles > 0 && `${lignes_partielles} partielle${lignes_partielles > 1 ? "s" : ""}`].filter(Boolean).join(" · ");
}

function dateValide(valeur) {
  if (typeof valeur !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return null;
  const date = new Date(`${valeur}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === valeur ? date : null;
}
export function dateFr(valeur) {
  return dateValide(valeur) ? `${valeur.slice(8, 10)}/${valeur.slice(5, 7)}/${valeur.slice(0, 4)}` : "";
}
export function dateLongueFr(valeur) {
  return dateValide(valeur)?.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) || "";
}

export function contexteAssistant(commande, sorte) {
  const designation = commande.reference ? `commande ${commande.reference}` : `commande du site n° ${commande.reference_site}`;
  const sujet = `${designation} du ${dateFr(commande.date)}`;
  const message = sorte === "reclamation" ? `Je souhaite faire une réclamation sur ma ${sujet} :`
    : sorte === "retour" ? `Je souhaite retourner un produit de ma ${sujet} :` : `J'ai une question sur ma ${sujet}.`;
  return { libelle: sujet.charAt(0).toUpperCase() + sujet.slice(1), message,
    ...(commande.reference_site ? { commande_site_id: String(commande.reference_site) } : {}) };
}

export function messageErreur(code) {
  return ({
    reconnexion: "Pour consulter vos commandes, reconnectez-vous.",
    fiche: "Aucune pharmacie n'est rattachée à votre compte. Contactez Elixir Pharma.",
    compte_limite: "Ce compte ne donne pas accès aux documents de la pharmacie. Contactez Elixir Pharma.",
    quota: "Vous avez effectué trop de demandes. Réessayez un peu plus tard.",
    indisponible: "Vos commandes sont momentanément indisponibles. Réessayez plus tard.",
    reseau: "Vérifiez votre connexion, puis réessayez.",
    introuvable: "Cette commande ou ce document est introuvable. Contactez Elixir Pharma.",
  })[code] || "Votre demande n'a pas pu aboutir. Réessayez dans un instant.";
}
