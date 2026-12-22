export const PREFIXE_DEMO = "elxdemo.";
export const SUFFIXE_RELECTURE = "@relecture.elixirpharma.fr";
export const estAdresseRelecture = email => typeof email === "string" && email.trim().toLowerCase().endsWith(SUFFIXE_RELECTURE);
export const DEMO = (() => {
  try {
    const demo = (localStorage.getItem("pharmacy_token") || "").startsWith(PREFIXE_DEMO);
    // jamais une session réelle sous l'identité du compte de relecture (écriture tardive d'un jeton pendant l'entrée) : tout effacer
    if (!demo && (localStorage.getItem("session_cip") === "DEMO01" || estAdresseRelecture(localStorage.getItem("session_email")))) {
      localStorage.clear(); sessionStorage.clear();
    }
    return demo;
  } catch { return false; }
})();
// Rempli avant React par le morceau à la demande ; aucun import du jeu ici.
export const modeDemo = { rubriques: [], magasin: null };
