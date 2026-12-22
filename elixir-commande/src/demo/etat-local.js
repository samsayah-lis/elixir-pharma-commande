const CLE = "demo_etat";
export function lire() {
  try { return localStorage.getItem(CLE) || ""; } catch { return ""; }
}
export function ranger(etat) { localStorage.setItem(CLE, etat); }
export function effacer() { localStorage.removeItem(CLE); }
