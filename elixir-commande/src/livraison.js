// Les jours civils sont des chaînes ISO ; UTC sert uniquement à les décaler.
const JOUR = 86400000;
const dateJour = jour => new Date(`${jour}T00:00:00Z`);
const iso = date => date.toISOString().slice(0, 10);
const decaler = (jour, n) => iso(new Date(+dateJour(jour) + n * JOUR));
const paris = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
function civil(date) {
  const p = Object.fromEntries(paris.formatToParts(date).map(x => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: +p.hour, minute: +p.minute, seconde: +p.second };
}
// Conversion d'une heure civile Paris en instant, sans dépendre du fuseau du poste.
// Les heures métier (00 h et 15 h) existent et sont uniques même les jours de transition.
function instant(jour, heure) {
  const cible = +dateJour(jour) + heure * 3600000;
  let t = cible;
  for (let i = 0; i < 3; i++) {
    const p = civil(new Date(t));
    t += cible - (+dateJour(p.jour) + p.heure * 3600000 + p.minute * 60000 + p.seconde * 1000);
  }
  return new Date(t);
}

export function joursFeries(annee) {
  // Pâques grégorien : Meeus / Jones / Butcher.
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = (h + l - 7 * m + 114) % 31 + 1;
  const paques = iso(new Date(Date.UTC(annee, mois - 1, jour)));
  return [...['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map(j => `${annee}-${j}`),
    ...[1, 39, 50].map(n => decaler(paques, n))].sort();
}

export function estOuvre(jour) {
  const semaine = dateJour(jour).getUTCDay();
  return semaine !== 0 && semaine !== 6 && !joursFeries(+jour.slice(0, 4)).includes(jour);
}
function suivant(jour) {
  do { jour = decaler(jour, 1); } while (!estOuvre(jour));
  return jour;
}

export function prochaineLivraison(mode, maintenant = new Date()) {
  if (mode !== 'tournee' && mode !== 'nuit' && mode !== 'chronopost') return null;
  const p = civil(maintenant);
  // tournées (commande jusqu'à minuit) : de nuit, livrée avant 11 h ; de jour, avant 18 h (Zineb, 13/12/2026)
  if (mode !== 'chronopost') {
    const livraison = suivant(p.jour);
    return { mode, livraison, limite: instant(livraison, 0), avant: mode === 'nuit' ? '11 h' : '18 h', froid: null };
  }
  const expedition = estOuvre(p.jour) && p.heure < 15 ? p.jour : suivant(p.jour);
  return { mode, livraison: suivant(expedition), limite: instant(expedition, 15), avant: '13 h', froid: '18 h' };
}

const semaine = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long' });
const longue = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
export function textesLivraison(p, maintenant = new Date()) {
  if (!p) return { quand: '', precision: '', limite: '', reste: '' };
  const aujourdHui = civil(maintenant).jour, demain = decaler(aujourdHui, 1);
  const date = longue.format(dateJour(p.livraison));
  const quand = p.livraison === demain ? 'Demain' : date[0].toUpperCase() + date.slice(1);
  const tournee = p.mode !== 'chronopost';
  const jourLimite = decaler(civil(p.limite).jour, tournee ? -1 : 0);
  const heure = tournee ? 'minuit' : '15 h';
  const limite = jourLimite === aujourdHui ? heure
    : `${!tournee && jourLimite === demain ? 'demain' : semaine.format(dateJour(jourLimite))} ${heure}`;
  // Minutes entières restantes, arrondies vers le bas ; jamais de durée négative.
  const minutes = Math.max(0, Math.floor((p.limite - maintenant) / 60000));
  const heures = Math.floor(minutes / 60);
  const reste = p.limite - maintenant > JOUR
    ? `${Math.floor(heures / 24)} j ${heures % 24} h`
    : heures ? `${heures} h ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`;
  return { quand, precision: p.avant ? `avant ${p.avant}` : '', limite, reste: `Encore ${reste}` };
}

// Panier : la même livraison que le bandeau, en une ligne (« demain, mardi 15 décembre, avant 18 h »).
export function dateLivraisonPanier(p, maintenant = new Date()) {
  if (!p) return '';
  const date = longue.format(dateJour(p.livraison));
  const demain = p.livraison === decaler(civil(maintenant).jour, 1);
  return `${demain ? `demain, ${date},` : date} avant ${p.avant}`;
}
