import { joursFeries, estOuvre, prochaineLivraison, textesLivraison, dateLivraisonPanier } from '../src/livraison.js';
let ok = 0, ko = 0;
function eq(label, obtenu, attendu) {
  if (JSON.stringify(obtenu) === JSON.stringify(attendu)) ok++;
  else { ko++; process.stderr.write(`${label} : ${JSON.stringify(obtenu)} ; attendu ${JSON.stringify(attendu)}\n`); }
}
const feries = {
  2026: ['01-01', '04-06', '05-01', '05-08', '05-14', '05-25', '07-14', '08-15', '11-01', '11-11', '12-25'],
  2027: ['01-01', '03-29', '05-01', '05-06', '05-08', '05-17', '07-14', '08-15', '11-01', '11-11', '12-25'],
};
// Instants explicites ; les trois passages doivent donner les mêmes résultats.
const cas = [
  ['tournee', '2026-12-14T10:00:00+01:00', '2026-12-15', '2026-12-15T00:00:00+01:00'],
  ...[18, 19, 20].map(j => ['tournee', `2026-12-${j}T10:00:00+01:00`, '2026-12-21', '2026-12-21T00:00:00+01:00']),
  ['tournee', '2026-12-24T10:00:00+01:00', '2026-12-28', '2026-12-28T00:00:00+01:00'],
  ...['10:00:00', '14:59:59.999'].map(h => ['chronopost', `2026-12-14T${h}+01:00`, '2026-12-15', '2026-12-14T15:00:00+01:00']),
  ...['15:00:00', '16:00:00'].map(h => ['chronopost', `2026-12-14T${h}+01:00`, '2026-12-16', '2026-12-15T15:00:00+01:00']),
  ['chronopost', '2026-12-17T16:00:00+01:00', '2026-12-21', '2026-12-18T15:00:00+01:00'],
  ['chronopost', '2026-12-18T10:00:00+01:00', '2026-12-21', '2026-12-18T15:00:00+01:00'],
  ...[18, 19, 20].map(j => ['chronopost', `2026-12-${j}T16:00:00+01:00`, '2026-12-22', '2026-12-21T15:00:00+01:00']),
  ['chronopost', '2026-11-10T10:00:00+01:00', '2026-11-12', '2026-11-10T15:00:00+01:00'],
  ['tournee', '2026-12-31T10:00:00+01:00', '2027-01-04', '2027-01-04T00:00:00+01:00'],
  ['chronopost', '2026-12-31T10:00:00+01:00', '2027-01-04', '2026-12-31T15:00:00+01:00'],
  ['chronopost', '2026-12-31T15:00:00+01:00', '2027-01-05', '2027-01-04T15:00:00+01:00'],
  ...['2027-03-28T00:30:00Z', '2027-03-28T01:30:00Z'].flatMap(t => [
    ['tournee', t, '2027-03-30', '2027-03-30T00:00:00+02:00'],
    ['chronopost', t, '2027-03-31', '2027-03-30T15:00:00+02:00'],
  ]),
  ...['2026-10-25T00:30:00Z', '2026-10-25T01:30:00Z'].flatMap(t => [
    ['tournee', t, '2026-10-26', '2026-10-26T00:00:00+01:00'],
    ['chronopost', t, '2026-10-27', '2026-10-26T15:00:00+01:00'],
  ]),
  ['tournee', '2026-12-14T23:00:00Z', '2026-12-16', '2026-12-16T00:00:00+01:00'],
];
for (const tz of ['Europe/Paris', 'America/New_York', 'Asia/Tokyo']) {
  process.env.TZ = tz;
  for (const [annee, jours] of Object.entries(feries)) {
    eq(`${tz} fériés ${annee}`, joursFeries(+annee), jours.map(j => `${annee}-${j}`));
    for (const jour of joursFeries(+annee)) eq(`férié fermé ${jour}`, estOuvre(jour), false);
  }
  eq('lundi ouvré', estOuvre('2026-12-14'), true);
  eq('samedi fermé', estOuvre('2026-12-19'), false);
  eq('dimanche fermé', estOuvre('2026-12-20'), false);
  for (const mode of [null, undefined, '', 'inconnu']) eq('mode absent', prochaineLivraison(mode), null);
  for (const [mode, date, livraison, limite] of cas) {
    eq(`${tz} ${mode} ${date}`, prochaineLivraison(mode, new Date(date)), {
      mode, livraison, limite: new Date(limite), avant: mode === 'chronopost' ? '13 h' : mode === 'nuit' ? '11 h' : '18 h', froid: mode === 'chronopost' ? '18 h' : null,
    });
  }
  function textes(mode, date) {
    const maintenant = new Date(date);
    return textesLivraison(prochaineLivraison(mode, maintenant), maintenant);
  }
  eq('demain et minuit', textes('tournee', '2026-12-14T13:55:00+01:00'), {
    quand: 'Demain', precision: 'avant 18 h', limite: 'minuit', reste: 'Encore 10 h 05 min',
  });
  eq('minutes', textes('chronopost', '2026-12-14T14:18:00+01:00'), {
    quand: 'Demain', precision: 'avant 13 h', limite: '15 h', reste: 'Encore 42 min',
  });
  eq('jours et dimanche minuit', textes('tournee', '2026-12-18T21:00:00+01:00'), {
    quand: 'Lundi 21 décembre', precision: 'avant 18 h', limite: 'dimanche minuit', reste: 'Encore 2 j 3 h',
  });
  eq('demain 15 h', textes('chronopost', '2026-12-14T15:00:00+01:00').limite, 'demain 15 h');
  eq('lundi 15 h', textes('chronopost', '2026-12-18T16:00:00+01:00').limite, 'lundi 15 h');
  eq('dimanche limite ce soir', textes('tournee', '2026-12-20T10:00:00+01:00').limite, 'minuit');
  eq('24 h exactement', textes('tournee', '2026-12-14T00:00:00+01:00').reste, 'Encore 24 h 00 min');
  eq('durée réelle hiver', textes('tournee', '2026-10-25T00:00:00+02:00').reste, 'Encore 1 j 1 h');
  eq('durée réelle été et Pâques', textes('tournee', '2027-03-28T00:00:00+01:00').reste, 'Encore 1 j 23 h');
  const ancienne = prochaineLivraison('chronopost', new Date('2026-12-14T10:00:00Z'));
  eq('jamais négatif', textesLivraison(ancienne, new Date('2026-12-16T10:00:00Z')).reste, 'Encore 0 min');
  eq('limite atteinte', textesLivraison(ancienne, ancienne.limite).reste, 'Encore 0 min');
  eq('sans calcul', textesLivraison(null), { quand: '', precision: '', limite: '', reste: '' });
  // tournée de nuit : mêmes jours et même limite que les tournées de jour, livrée avant 11 h (Zineb, 13/12/2026)
  const lundi = new Date('2026-12-14T09:00:00Z'), vendredi = new Date('2026-12-18T09:00:00Z');
  for (const quand of [lundi, vendredi]) {
    const jour = prochaineLivraison('tournee', quand), nuit = prochaineLivraison('nuit', quand);
    eq('nuit : même jour et même limite que la tournée de jour', [nuit.livraison, +nuit.limite, nuit.froid], [jour.livraison, +jour.limite, null]);
    eq('nuit : avant 11 h ; jour : avant 18 h', [nuit.avant, jour.avant], ['11 h', '18 h']);
  }
  eq('nuit : textes', textesLivraison(prochaineLivraison('nuit', lundi), lundi), { quand: 'Demain', precision: 'avant 11 h', limite: 'minuit', reste: 'Encore 14 h 00 min' });
  eq('mode inconnu : aucun calcul', ['derogation', '', null, undefined, 'NUIT'].map(m => prochaineLivraison(m, lundi)), [null, null, null, null, null]);
}
{
  // Panier : même date que le bandeau, quelle que soit l'heure de la commande (défaut du 14/12/2026 : « mercredi » après 14 h)
  const panier = (mode, quand) => dateLivraisonPanier(prochaineLivraison(mode, new Date(quand)), new Date(quand));
  eq('panier, tournée de jour, lundi 10 h', panier('tournee', '2026-12-14T09:00:00Z'), 'demain, mardi 15 décembre, avant 18 h');
  eq('panier, tournée de jour, lundi 17 h : toujours demain', panier('tournee', '2026-12-14T16:00:00Z'), 'demain, mardi 15 décembre, avant 18 h');
  eq('panier, tournée de jour, lundi 23 h 30 : toujours demain', panier('tournee', '2026-12-14T22:30:00Z'), 'demain, mardi 15 décembre, avant 18 h');
  eq('panier, tournée de nuit', panier('nuit', '2026-12-14T16:00:00Z'), 'demain, mardi 15 décembre, avant 11 h');
  eq('panier, tournée, vendredi : lundi', panier('tournee', '2026-12-18T16:00:00Z'), 'lundi 21 décembre avant 18 h');
  eq('panier, Chronopost avant 15 h', panier('chronopost', '2026-12-14T09:00:00Z'), 'demain, mardi 15 décembre, avant 13 h');
  eq('panier, Chronopost après 15 h : surlendemain', panier('chronopost', '2026-12-14T15:00:00Z'), 'mercredi 16 décembre avant 13 h');
  eq('panier, veille de Noël : pas de livraison le 25', panier('tournee', '2026-12-24T09:00:00Z'), 'lundi 28 décembre avant 18 h');
  eq('panier, sans règle : aucune date', [panier('derogation', '2026-12-14T09:00:00Z'), dateLivraisonPanier(null)], ['', '']);
}
process.stdout.write(`${ok} OK, ${ko} KO\n`);
process.exit(ko ? 1 : 0);
