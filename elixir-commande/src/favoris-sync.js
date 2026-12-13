import { creerSuivi } from "./favoris-suivi.js";
import { requeteAssistant } from "./components/assistant/api.js";

const suivi = creerSuivi({
  appel: corps => requeteAssistant("favoris", { corps, auth: { admin: false } }),
  stockage: localStorage,
  maintenant: Date.now,
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") suivi.auRetour();
});
export default suivi.suivre;
