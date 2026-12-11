// Accès au portail : uniquement la fiche imposée par le serveur, jamais ses contacts.
import { COMPANY_ID } from "./_odoo-rpc.js";
import { depsParDefaut } from "./_chat-perimetre.js";
import { journalJson } from "./_chat-config.js";

const AUTORISES = new Set([
  "portal.wizard/create", "portal.wizard.user/search_read", "portal.wizard.user/action_grant_access",
  "portal.wizard.user/action_invite_again", "mail.mail/search_count", "res.users/read",
]);
// Tous les appels passent ici ; aucune méthode libre venue du modèle.
function appeler(d, modele, methode, args, kwargs = {}) {
  if (!AUTORISES.has(`${modele}/${methode}`)) throw new Error("Appel portail interdit");
  const ms = ["create", "action_grant_access", "action_invite_again"].includes(methode) ? 25000 : 6000;
  return new Promise((ok, ko) => {
    const minuterie = setTimeout(() => ko(new Error("Délai portail dépassé")), ms);
    Promise.resolve().then(() => d.odoo(modele, methode, args,
      { ...kwargs, context: { allowed_company_ids: [COMPANY_ID], lang: "fr_FR" } }, { timeoutMs: ms }))
      .then(ok, ko).finally(() => clearTimeout(minuterie));
  });
}
function masquer(valeur) {
  if (typeof valeur !== "string" || !valeur.trim()) return null;
  const texte = valeur.trim();
  const adresse = /^([^@\s]+)@([^@\s]+)$/.exec(texte);
  const locale = adresse ? adresse[1] : texte;
  return `${locale.slice(0, locale.length < 3 ? 1 : 2)}…${adresse ? `@${adresse[2]}` : ""}`;
}

export async function activerAccesPortail(ctx, deps = {}) {
  const debut = Date.now(), d = depsParDefaut(deps);
  const resultat = { etat: "indisponible", adresse_masquee: null, identifiant_masque: null, deja_connecte: false };
  let actionCommencee = false;
  try {
    const fiche = Number(ctx?.odooId);
    if (ctx?.mode !== "complet" || !Number.isInteger(fiche) || fiche <= 0) return resultat;
    const assistant = await appeler(d, "portal.wizard", "create", [{ partner_ids: [[6, 0, [fiche]]] }]);
    if (!Number.isInteger(assistant) || assistant <= 0) return resultat;
    const lireLigne = () => appeler(d, "portal.wizard.user", "search_read",
      [[["wizard_id", "=", assistant], ["partner_id", "=", fiche]]],
      { fields: ["partner_id", "email", "user_id", "login_date", "is_portal", "is_internal", "email_state"] });
    const ligne = (await lireLigne()).find(l => l.partner_id?.[0] === fiche);
    if (!ligne || !Number.isInteger(ligne.id) || ligne.id <= 0) return resultat;
    resultat.adresse_masquee = masquer(ligne.email);
    resultat.deja_connecte = !!ligne.login_date;
    if (ligne.is_internal) resultat.etat = "interne";
    else if (ligne.email_state === "ko") resultat.etat = "email_invalide";
    else if (ligne.email_state === "exist" && !ligne.is_portal) resultat.etat = "email_deja_utilise";
    else if (ligne.is_portal || ligne.email_state === "ok") {
      actionCommencee = true;
      await appeler(d, "portal.wizard.user", ligne.is_portal ? "action_invite_again" : "action_grant_access", [[ligne.id]]);
      const echecs = await appeler(d, "mail.mail", "search_count",
        [[["model", "=", "portal.wizard.user"], ["res_id", "=", ligne.id], ["state", "=", "exception"]]]);
      if (!Number.isInteger(echecs) || echecs < 0) throw new Error("Envoi non confirmé");
      if (echecs > 0) { resultat.etat = "mail_echec"; return resultat; }
      // l'envoi est confirmé : l'identifiant n'est qu'une précision, son échec de lecture ne change pas l'état
      try {
        const relue = (await lireLigne()).find(l => l.id === ligne.id && l.partner_id?.[0] === fiche);
        const utilisateur = relue?.user_id?.[0];
        const comptes = Number.isInteger(utilisateur) && utilisateur > 0 ? await appeler(d, "res.users", "read", [[utilisateur]], { fields: ["login"] }) : [];
        const login = comptes.find(u => u.id === utilisateur)?.login;
        if (typeof login === "string" && login && login.trim().toLowerCase() !== String(ligne.email || "").trim().toLowerCase()) resultat.identifiant_masque = masquer(login);
      } catch { /* identifiant non précisé */ }
      resultat.etat = ligne.is_portal ? "renvoye" : "cree";
    }
  } catch {
    // Une action commencée n'est jamais rejouée, même si sa réponse est perdue.
    resultat.etat = actionCommencee ? "incertain" : "indisponible";
  } finally {
    journalJson({ evt: "portail", etat: resultat.etat, duree_ms: Date.now() - debut });
  }
  return resultat;
}
