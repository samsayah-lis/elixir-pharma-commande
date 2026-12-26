import { z } from "zod";
import { isCronAuthorized } from "./auth.js";
import { initialiserCacheCrm } from "./_crm-cache.js";
import { estApercuCrm, uuid } from "./_crm-regles.js";
import { creerMoteur } from "./_crm-moteur.js";

const option = z.boolean().optional(), saut = z.int().min(0).max(20).optional();
const schema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("nuit"), apres_reprise: option, si_absent: option, entrainer: option }),
  z.strictObject({ mode: z.literal("reprise"), saut, tout_refaire: option }),
  z.strictObject({ mode: z.literal("envoi"), message: uuid, saut }),
]);
const reponse = (statusCode, donnees) => ({
  statusCode, headers: { "Cache-Control": "no-store" }, body: JSON.stringify(donnees),
});

export function creerHandlerMoteur(deps = {}) {
  const moteur = creerMoteur(deps);
  return async event => {
    initialiserCacheCrm(event);
    const secret = deps.cronSecret;
    const autorise = secret === undefined ? isCronAuthorized(event)
      : secret && (event.headers?.["x-cron-secret"] || event.headers?.["X-Cron-Secret"]) === secret;
    if (!autorise) return reponse(403, { error: "Secret de synchronisation requis." });
    if (event.httpMethod !== "POST") return reponse(405, { error: "Méthode POST requise." });
    if (estApercuCrm(event)) return reponse(409, { error: "Indisponible sur un aperçu : rien n'est envoyé ni calculé ici." });
    let corps;
    try { corps = schema.parse(JSON.parse(event.body)); }
    catch { return reponse(400, { error: "Demande de calcul invalide." }); }
    try {
      const { statut, donnees } = await moteur[corps.mode](corps, event);
      return reponse(statut, donnees);
    } catch { return reponse(503, { error: "Calcul indisponible." }); }
  };
}
export const handler = creerHandlerMoteur();
