// Calculs d'affichage purs. L'horloge est toujours passée par l'appelant.
import { ETAPES } from './client.js';
export const TYPES = { appel:'Appel', visite:'Visite', email:'E-mail', rendez_vous:'Rendez-vous', note:'Note', tache:'Tâche' };
export const FONCTIONS = { titulaire:'Titulaire', cotitulaire:'Cotitulaire', adjoint:'Adjoint', preparateur:'Préparateur', acheteur:'Acheteur', comptable:'Comptable', autre:'Autre' };
export const nombre = v => Number.isFinite(Number(v)) ? Number(v) : 0;
export const jourParis = valeur => {
  if (!valeur) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return valeur;
  const date = new Date(valeur); if (!Number.isFinite(date.getTime())) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit' }).formatToParts(date).map(x => [x.type,x.value]));
  return `${p.year}-${p.month}-${p.day}`;
};
export function ajouterJours(jour, n) { const d = new Date(`${jour}T12:00:00Z`); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); }
export function semaine(date, decalage = 0) {
  const jour = jourParis(date), lundi = ajouterJours(jour, -((new Date(`${jour}T12:00:00Z`).getUTCDay()+6)%7)+decalage*7);
  return Array.from({ length:7 },(_,j) => ajouterJours(lundi,j));
}
export function estEnRetard(a, maintenant) { return a.statut === 'a_faire' && !!a.echeance && new Date(a.echeance).getTime() < new Date(maintenant).getTime(); }
export function mesEcheances(activites, email, maintenant) {
  const jour = jourParis(maintenant), jours = semaine(maintenant), groupes = { retard:[],jour:[],semaine:[] };
  for (const a of activites) {
    if (a.origine && a.origine !== 'saisie') continue;
    if (a.assigne_email !== email || a.statut !== 'a_faire' || !['tache','rendez_vous'].includes(a.type) || !a.echeance) continue;
    const j = jourParis(a.echeance);
    if (estEnRetard(a,maintenant)) groupes.retard.push(a);
    else if (j === jour) groupes.jour.push(a);
    else if (jours.includes(j)) groupes.semaine.push(a);
  }
  for (const lignes of Object.values(groupes)) lignes.sort((a,b) => a.echeance.localeCompare(b.echeance));
  return groupes;
}
export function alertesComptes(comptes, email, maintenant) {
  const limite = ajouterJours(jourParis(maintenant),-30), resultat = { baisse:[],sansAchat:[],nouvelles:[],sansActivite:[] };
  for (const c of comptes) {
    if (c.archive || c.statut === 'hors_cible') continue;
    const i=c.indicateurs;
    if (i) {
      if (i.prev > 0 && i.ca < i.prev*.5) resultat.baisse.push(c);
      if (c.odoo_id && i.ca <= 0) resultat.sansAchat.push(c);
      if (i.action?.startsWith('2 – Accueil')) resultat.nouvelles.push(c);
    }
    const dernier = jourParis(c.derniere_activite || c.created_at);
    if (c.commercial_email === email && dernier && dernier <= limite) resultat.sansActivite.push(c);
  }
  return resultat;
}
export function pipeline(opportunites) {
  return Object.entries(ETAPES).map(([etape,label]) => {
    const lignes = opportunites.filter(o => o.etape === etape);
    return { etape,label,lignes,total:lignes.reduce((s,o) => s+nombre(o.montant_mensuel_estime),0),
      pondere:lignes.reduce((s,o) => s+nombre(o.montant_mensuel_estime)*nombre(o.probabilite)/100,0) };
  });
}
export function repartition(comptes, champ) {
  const groupes = new Map();
  for (const c of comptes.filter(c => !c.archive)) { const nom = c.indicateurs?.[champ] || 'Non calculé'; groupes.set(nom,(groupes.get(nom)||0)+1); }
  return [...groupes].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0]));
}
export function activiteEquipe(activites, maintenant) {
  const fin = new Date(maintenant).getTime(), debut = fin-30*86400000, sept = fin-7*86400000, personnes = new Map();
  for (const a of activites) {
    const date = new Date(a.realise_at).getTime();
    if (a.statut !== 'fait' || !a.realise_at || !(date >= debut && date <= fin)) continue;
    const personne=a.assigne_email || a.auteur_email || 'Non renseigné';
    if (!personnes.has(personne)) personnes.set(personne,{ personne,jours7:0,jours30:0 });
    const p=personnes.get(personne);p.jours30++;if(date>=sept)p.jours7++;
  }
  return [...personnes.values()].sort((a,b) => b.jours30-a.jours30 || a.personne.localeCompare(b.personne));
}
export function agenda(activites, jours) { return jours.map(jour => ({ jour,lignes:activites.filter(a => jourParis(a.echeance) === jour).sort((a,b) => a.echeance.localeCompare(b.echeance)) })); }
export function contactsFiltres(contacts, comptes, { recherche='', compte='', fonction='', tri='nom', sens='asc' } = {}) {
  const noms=new Map(comptes.map(c => [c.id,c.nom])), q=recherche.trim().toLocaleLowerCase('fr-FR');
  const valeur=(c,k) => k === 'compte' ? noms.get(c.compte_id) || '' : k === 'nom' ? `${c.nom || ''} ${c.prenom || ''}` : c[k] || '';
  return contacts.filter(c => (!compte || c.compte_id === compte) && (!fonction || c.fonction === fonction) && (!q || [valeur(c,'nom'),valeur(c,'compte'),FONCTIONS[c.fonction]].join(' ').toLocaleLowerCase('fr-FR').includes(q)))
    .sort((a,b) => valeur(a,tri).localeCompare(valeur(b,tri),'fr',{ numeric:true })*(sens==='desc'?-1:1) || a.id.localeCompare(b.id));
}

export function nombreOuvertes(lignes=[]) {
  // closed_at fait foi ; les états terminaux couvrent aussi les anciennes fiches sans date.
  return lignes.filter(r=>!r.closed_at && !['clos','close','closed','cloture','cloturee','termine','terminee','resolu','resolue','annule','annulee','cancelled','resolved'].includes(String(r.status || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase())).length;
}

// Le mois ISO est interprété sans fuseau horaire ni horloge.
export function libelleMois(mois, premier = false) {
  const correspondance = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(mois);
  if (!correspondance) return { complet: 'Mois inconnu', court: '—', annee: '' };
  const [, annee, numero] = correspondance;
  const date = new Date(`${annee}-${numero}-01T12:00:00Z`);
  return {
    complet: new Intl.DateTimeFormat('fr-FR', { month:'long', year:'numeric', timeZone:'UTC' }).format(date),
    court: new Intl.DateTimeFormat('fr-FR', { month:'short', timeZone:'UTC' }).format(date),
    annee: premier || numero === '01' ? annee : '',
  };
}
export function positionInfobulle({ centre, sommet, largeur, largeurBulle = 180, hauteurBulle = 64 }) {
  const marge = 4, disponible = Math.max(0, largeur - 2 * marge);
  const taille = Math.min(largeurBulle, disponible);
  return { gauche: Math.max(marge, Math.min(centre - taille / 2, largeur - marge - taille)), haut: Math.max(marge, sommet - hauteurBulle - 8), largeur: taille };
}

// Calendrier national français (hors particularités locales), dates ISO inclusives.
export function joursCalendaires(debut, fin) {
  const jours = [];
  for (let j = debut; j <= fin; j = ajouterJours(j, 1)) jours.push(j);
  return jours;
}
export function bornesMois(jour) {
  const debut = `${jour.slice(0, 7)}-01`, suivant = new Date(`${debut}T12:00:00Z`);
  suivant.setUTCMonth(suivant.getUTCMonth() + 1);
  return { debut, fin:ajouterJours(suivant.toISOString().slice(0, 10), -1) };
}
function feries(annee) {
  // Comput grégorien de Meeus : dimanche de Pâques.
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  const paques = `${annee}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String(n % 31 + 1).padStart(2, '0')}`;
  return new Set([...['01-01','05-01','05-08','07-14','08-15','11-01','11-11','12-25'].map(j => `${annee}-${j}`), ...[1,39,50].map(n => ajouterJours(paques, n))]);
}
export function joursOuvres(debut, fin) {
  const annees = new Map();
  return joursCalendaires(debut, fin).filter(j => {
    const annee = Number(j.slice(0, 4));
    if (!annees.has(annee)) annees.set(annee, feries(annee));
    return ![0,6].includes(new Date(`${j}T12:00:00Z`).getUTCDay()) && !annees.get(annee).has(j);
  }).length;
}
export function objectifPeriode(objectifMensuel, debut, fin) {
  if (!(objectifMensuel > 0)) return null;
  let objectif = 0;
  for (let j = debut; j <= fin;) {
    const mois = bornesMois(j), dernier = fin < mois.fin ? fin : mois.fin;
    objectif += objectifMensuel * joursOuvres(j, dernier) / joursOuvres(mois.debut, mois.fin);
    j = ajouterJours(mois.fin, 1);
  }
  return objectif;
}
export function attenduCeSoir(objectif, aujourdHui) {
  return objectifPeriode(objectif, bornesMois(aujourdHui).debut, aujourdHui);
}
export function projectionMois(jours, aujourdHui) {
  const mois = bornesMois(aujourdHui), hier = ajouterJours(aujourdHui, -1), ecoules = joursOuvres(mois.debut, hier);
  if (!ecoules) return null;
  const ca = jours.filter(j => j.jour >= mois.debut && j.jour <= hier && joursOuvres(j.jour, j.jour)).reduce((s, j) => s + j.ca, 0);
  return ca / ecoules * joursOuvres(mois.debut, mois.fin);
}
export function quotidienRestant(objectif, ca, aujourdHui) {
  if (!(objectif > 0) || ca == null) return null;
  const restants = joursOuvres(ajouterJours(aujourdHui, 1), bornesMois(aujourdHui).fin);
  return restants ? Math.max(0, objectif - ca) / restants : null;
}
export function caCumule(jours) {
  let cumul = 0;
  return jours.map(j => { cumul += j.ca; return { ...j, cumul:Math.round(cumul * 100) / 100 }; });
}
// Décalage calendaire : les fins de mois restent des fins de mois.
export function periodePrecedente(debut, fin, { mois } = {}) {
  if (erreurPeriode(debut, fin, fin)) return null;
  const reculer = jour => {
    const courant = bornesMois(jour), precedent = bornesMois(ajouterJours(courant.debut, -1));
    return jour === courant.fin ? precedent.fin :
      `${precedent.debut.slice(0, 7)}-${String(Math.min(Number(jour.slice(8)), Number(precedent.fin.slice(8)))).padStart(2, '0')}`;
  };
  const periode = mois ? bornesMois(ajouterJours(debut, -1)) : {debut:reculer(debut), fin:reculer(fin)};
  return erreurPeriode(periode.debut, periode.fin, fin) ? null : periode;
}
export function alignerPrecedent(axe, joursPrecedents) {
  if (!joursPrecedents.length) return [];
  const sources = [...joursPrecedents].sort((a, b) => a.jour.localeCompare(b.jour));
  const montants = new Map(sources.map(j => [j.jour, j.ca ?? 0]));
  const cumuls = caCumule(joursCalendaires(sources[0].jour, sources.at(-1).jour)
    .map(jour => ({jour, ca:montants.get(jour) ?? 0})));
  return axe.map((jour, k) => {
    const source = cumuls[k === axe.length - 1 ? cumuls.length - 1 : Math.min(k, cumuls.length - 1)];
    return {jour, cumul:source.cumul, jourPrecedent:source.jour};
  });
}
export function graduationsAxe(minimum, maximum) {
  const min = Math.min(0, minimum), max = Math.max(1, maximum), brut = (max - min) / 4;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10, 20].map(n => n * puissance).find(n => n >= brut && Math.ceil(max / n) - Math.floor(min / n) <= 4);
  const bas = Math.floor(min / pas) * pas, haut = Math.ceil(max / pas) * pas;
  return Array.from({length:Math.round((haut - bas) / pas) + 1}, (_, n) => Number((bas + n * pas).toPrecision(12)));
}
export function montantCourt(n) {
  const diviseur = Math.abs(n) >= 1e6 ? 1e6 : Math.abs(n) >= 1e3 ? 1e3 : 1;
  return `${(n / diviseur).toLocaleString('fr-FR', {maximumFractionDigits:1})}\u00a0${diviseur === 1e6 ? 'M€' : diviseur === 1e3 ? 'k€' : '€'}`;
}
export function erreurPeriode(debut, fin, aujourdHui) {
  const valide = j => /^\d{4}-\d{2}-\d{2}$/.test(j) && Number.isFinite(new Date(j).getTime()) && new Date(j).toISOString().slice(0,10) === j;
  if (!valide(debut) || !valide(fin) || debut < '2025-01-01' || fin > aujourdHui || debut > fin || (new Date(fin) - new Date(debut)) / 86400000 >= 366)
    return 'Choisissez des dates valides du 1er janvier 2025 à aujourd’hui, dans l’ordre, sur 366 jours au maximum.';
  return '';
}
export function libellePeriode(debut, fin) {
  const format = (j, options) => new Date(`${j}T12:00:00Z`).toLocaleDateString('fr-FR', {timeZone:'UTC', ...options}).replace(/^1\b/, '1er');
  const memeMois = debut.slice(0,7) === fin.slice(0,7);
  return `Du ${format(debut, memeMois ? {day:'numeric'} : {day:'numeric', month:'long', year:'numeric'})} au ${format(fin, {day:'numeric', month:'long', year:'numeric'})}`;
}

export const eurosSignes = n => n == null ? '—' : `${n < 0 ? '−' : '+'}${Math.abs(n).toLocaleString('fr-FR', {style:'currency', currency:'EUR', maximumFractionDigits:0})}`;
export const dateLongueCA = jour => new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', {
  weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:'UTC',
}).replace(/\b1\b/, '1er');
export function positionBulleCA({ centre, sommet, largeur, hauteur = 260, largeurBulle = 220, hauteurBulle }) {
  const marge = 4, ecart = 14, taille = Math.min(largeurBulle, largeur - 2 * marge);
  const droite = centre + ecart, gauche = centre - ecart - taille;
  if (droite + taille <= largeur - marge || gauche >= marge) return {
    gauche:droite + taille <= largeur - marge ? droite : gauche,
    haut:Math.max(marge, Math.min(sommet - hauteurBulle / 2, hauteur - marge - hauteurBulle)), largeur:taille, hauteurCadre:hauteur,
  };
  // Le composant réserve cette hauteur sur les petits écrans : même au milieu,
  // le texte complet tient dans la moitié opposée, à distance du point.
  const hauteurCadre = Math.max(hauteur, 2 * (hauteurBulle + ecart + marge));
  return { gauche:Math.max(marge, Math.min(centre - taille / 2, largeur - taille - marge)),
    haut:sommet < hauteur / 2 ? Math.max(hauteurCadre / 2, sommet + ecart) : Math.min(marge, sommet - ecart - hauteurBulle),
    largeur:taille, hauteurCadre };
}
export function pointsEspaces(abscisses, minimum = 14) {
  return abscisses.every((x, n) => !n || x - abscisses[n - 1] >= minimum);
}
