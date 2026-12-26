import { lancerIndicateurs } from "./crm-indicateurs-background.js";
import { partiesParis } from "./_crm-calendrier.js";
export function creerHandlerCron(deps = {}) {
  // Comme api-cron : invocation par le planificateur Netlify (pas une route HTTP).
  // Le secret est obligatoire sur l'appel sortant vers le background.
  return async () => {
    const now = (deps.maintenant || (() => new Date()))();
    // Heure seule : un déclenchement en retard de quelques minutes (04:31…) doit encore lancer le calcul.
    const { heure } = partiesParis(now);
    if (heure !== 4 && heure !== 6) return { statusCode: 200, body: "" };
    try { await lancerIndicateurs(deps, heure === 6 ? { si_absent: true } : {}); return { statusCode: 200, body: "" }; }
    catch { return { statusCode: 503, body: "" }; }
  };
}
export const handler = creerHandlerCron();
