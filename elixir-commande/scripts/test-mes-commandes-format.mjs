// Hors ligne : node scripts/test-mes-commandes-format.mjs
import { libelleOrigine, resumeLignes, dateFr, dateLongueFr, contexteAssistant, messageErreur } from '../src/mes-commandes-format.js';
let ok = 0, ko = 0;
function eq(label, obtenu, attendu) {
  if (JSON.stringify(obtenu) === JSON.stringify(attendu)) ok++;
  else { ko++; process.stderr.write(`${label} : ${JSON.stringify(obtenu)} ; attendu ${JSON.stringify(attendu)}\n`); }
}
for (const [origine, texte] of [['site', 'Site'], ['logiciel', "Logiciel de l'officine"], ['saisie', 'Saisie par Elixir'], ['inconnu', 'Autre canal'], ['toString', 'Autre canal'], [undefined, 'Autre canal']]) eq('canal', libelleOrigine(origine), texte);
eq('résumé complet', resumeLignes({ lignes: 5, lignes_non_servies: 1, lignes_partielles: 2 }), '5 lignes · 1 non servie · 2 partielles');
eq('singuliers', resumeLignes({ lignes: 1, lignes_non_servies: 0, lignes_partielles: 1 }), '1 ligne · 1 partielle');
eq('pluriel non servies', resumeLignes({ lignes: 2, lignes_non_servies: 2 }), '2 lignes · 2 non servies');
eq('zéros omis', resumeLignes({ lignes: 5, lignes_non_servies: 0, lignes_partielles: 0 }), '5 lignes');
eq('vide', resumeLignes({}), '0 ligne');
eq('date courte', dateFr('2026-09-14'), '14/09/2026');
eq('date longue', dateLongueFr('2026-09-14'), '14 septembre 2026');
eq('bissextile', dateFr('2024-02-29'), '29/02/2024');
for (const date of ['', null, undefined, 123, '2026-02-29', '2026-04-31', '2026-13-01', '2026-00-12', '2026-01-00', '2026-9-14', '2026-09-14T00:00:00Z', 'texte']) {
  eq('date courte invalide', dateFr(date), '');
  eq('date longue invalide', dateLongueFr(date), '');
}
const commande = { reference: 'S300003', date: '2026-09-14', reference_site: 12345 };
for (const [sorte, message] of [
  ['question', "J'ai une question sur ma commande S300003 du 14/09/2026."],
  ['reclamation', 'Je souhaite faire une réclamation sur ma commande S300003 du 14/09/2026 :'],
  ['retour', 'Je souhaite retourner un produit de ma commande S300003 du 14/09/2026 :'],
]) eq(sorte, contexteAssistant(commande, sorte), { libelle: 'Commande S300003 du 14/09/2026', message, commande_site_id: '12345' });
eq('sans lien site', contexteAssistant({ ...commande, reference_site: null }, 'question'), {
  libelle: 'Commande S300003 du 14/09/2026', message: "J'ai une question sur ma commande S300003 du 14/09/2026.",
});
for (const [sorte, debut, fin] of [['question', "J'ai une question sur ma", '.'], ['reclamation', 'Je souhaite faire une réclamation sur ma', ' :'], ['retour', 'Je souhaite retourner un produit de ma', ' :']]) {
  eq('en attente ' + sorte, contexteAssistant({ date: commande.date, reference_site: 12345 }, sorte), {
    libelle: 'Commande du site n° 12345 du 14/09/2026', message: `${debut} commande du site n° 12345 du 14/09/2026${fin}`, commande_site_id: '12345',
  });
}
eq('compte limité', messageErreur('compte_limite'), 'Ce compte ne donne pas accès aux documents de la pharmacie. Contactez Elixir Pharma.');
for (const code of ['reconnexion', 'fiche', 'quota', 'indisponible', 'reseau', 'introuvable', 'inconnu']) eq('erreur ' + code, typeof messageErreur(code) === 'string' && messageErreur(code).length > 15, true);
process.stdout.write(`${ok} OK, ${ko} KO\n`);
process.exit(ko ? 1 : 0);
