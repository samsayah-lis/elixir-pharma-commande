const paris = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const semaine = jour => new Date(jour).getUTCDay();
const ajouterJours = (jour, n) => new Date(Date.parse(jour) + n * 86400000).toISOString().slice(0, 10);

export function partiesParis(date) {
  const [jour, heure] = paris.format(new Date(date)).split(" ");
  const [h, minute] = heure.split(":").map(Number);
  return { jour, heure: h, minute, js: semaine(jour) };
}
export const jourParis = date => partiesParis(date).jour;

export function feries(annee) {
  // Comput grégorien de Meeus : dimanche de Pâques.
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  const paques = `${annee}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String(n % 31 + 1).padStart(2, '0')}`;
  return [...['01-01','05-01','05-08','07-14','08-15','11-01','11-11','12-25'].map(j => `${annee}-${j}`), ...[1,39,50].map(n => ajouterJours(paques, n))].sort();
}
const annees = new Map();
function ferie(jour) {
  const annee = Number(jour.slice(0, 4));
  if (!annees.has(annee)) annees.set(annee, new Set(feries(annee)));
  return annees.get(annee).has(jour);
}
export const estOuvre = jour => ![0, 6].includes(semaine(jour)) && !ferie(jour);
export function prochainOuvre(jour) {
  while (!estOuvre(jour)) jour = ajouterJours(jour, 1);
  return jour;
}
export function ajouterJoursOuvres(jour, n) {
  if (!n) return prochainOuvre(jour);
  for (let i = 0; i < n; i++) jour = prochainOuvre(ajouterJours(jour, 1));
  return jour;
}
export function jourLibre(agenda, capacite, jour) {
  jour = prochainOuvre(jour);
  while ((agenda?.get(jour) ?? 0) >= capacite) jour = ajouterJoursOuvres(jour, 1);
  return jour;
}
export function joursOuvresEntre(debut, fin) {
  let total = 0;
  for (let j = debut; j <= fin; j = ajouterJours(j, 1)) if (estOuvre(j)) total++;
  return total;
}
export function instantParis(jour, heure) {
  const local = Date.parse(`${jour}T${heure}:00Z`);
  for (const decalage of [2, 1]) {
    const instant = new Date(local - decalage * 3600000);
    if (paris.format(instant) === `${jour} ${heure}`) return instant;
  }
  throw new RangeError("Heure inexistante à Paris.");
}
export function dansFenetreEnvoi(date) {
  const { jour, js, heure } = partiesParis(date);
  return js !== 0 && !ferie(jour) && heure >= 8 && heure < 20;
}
