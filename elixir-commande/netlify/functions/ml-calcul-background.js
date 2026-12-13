import { cronAutorise } from "./_api-http.js";
import { avecVerrou } from "./_lab-justif.js";
import { kvSet } from "./_kv.js";
import { recalculer } from "./ml-recommend.js";

export function creerHandler(deps = {}) {
  const maintenant = deps.maintenant || (() => new Date());
  const journal = deps.journal || (o => console.log(JSON.stringify({ fn: "ml-calcul-background", ...o })));
  const ecrire = deps.kvSet || kvSet;
  return async event => {
    if (!(deps.autoriser || cronAutorise)(event)) return { statusCode: 403, body: "" };
    try {
      const r = await (deps.avecVerrou || avecVerrou)(async () => {
        const debut = maintenant().toISOString();
        try {
          await ecrire("ml:calcul", { etat: "en_cours", debut });
          const resultat = await (deps.recalculer || recalculer)({ ...deps, delaiOdooMs: 60000 });
          const fin = maintenant().toISOString(), duree_ms = Date.parse(fin) - Date.parse(debut);
          await ecrire("ml:calcul", { etat: "termine", debut, fin, duree_ms, resultat });
          journal({ code: "termine", duree_ms });
        } catch (e) {
          const message = e.code === "lecture" ? "Lecture des commandes impossible : rien n'a été recalculé." : "Calcul interrompu : réessayez.";
          await ecrire("ml:calcul", { etat: "erreur", debut, fin: maintenant().toISOString(), message }).catch(() => {});
          journal({ code: e.code === "lecture" ? "lecture" : "erreur" });
        }
      }, 14 * 60000, "ml:lock");
      if (r.occupe) journal({ code: "occupe" });
    } catch { journal({ code: "verrou" }); }
    return { statusCode: 200, body: "" };
  };
}
export const handler = creerHandler();
