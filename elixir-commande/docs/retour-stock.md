# Envoi des lignes retenues au retour en stock

## Règles

Le passage toutes les dix minutes est désactivé par défaut. Il reprend uniquement les commandes non traitées du
catalogue (source absente comprise), avec un CIP pharmacie à sept chiffres et âgées de plus de trente minutes.
Les sources justificatif, a_verifier, api, ulabs et toute autre source sont exclues. Les commandes antérieures au
21/10/2026 à 00:00 (UTC+02:00) sont écartées avec le motif `ancienne`, même en précommande : leur identité ne permet pas
un envoi automatique.

Une ligne sans marque d'envoi ni de traitement, avec un CIP à treize chiffres et une quantité entière positive,
est retenue jusqu'à `retourJours` jours après la commande (quinze par défaut). Un produit présent dans un menu
`admin_promos` portant `sansStock: true`, même inactif, conserve une fenêtre de 120 jours.

Les commandes passent par date puis identifiant, les lignes dans leur ordre d'origine. Le stock libre est lu en un
appel à `stockVendableLots`, commun au contrôle du panier et à l’envoi automatique : parmi les fiches actives
et vendables, référence interne d’abord, puis code-barres à défaut. Deux lectures groupées parallèles lisent les
fiches et les quants internes de la société, hors `do_not_export` et rebut, moins le réservé. Les quantités en vol dans le relais sont soustraites, puis les quantités effectivement mises en
file sont décomptées en mémoire. Chaque ligne exige toute sa quantité. Une panne de lecture du stock interdit tout envoi.
Le stock en vol est calculé uniquement par `enVolRelais()`, avec exactement les mêmes bornes que l'envoi initial.

Une fiche client absente ou bloquée interdit l'envoi. Avant chaque envoi possible, une lecture groupée des lignes
Odoo de la commande vérifie : partenaire `child_of` de la fiche, société du relais, état non annulé, création strictement
postérieure à la commande du site, produit appartenant à `stock.fiches` : toutes les fiches actives portant le code en référence interne ou code-barres,
y compris les jumelles non vendables et non désignées. Ces mêmes identifiants filtrent la recherche Odoo. Une référence égale à
l'identifiant du site, ou à cet identifiant suivi de P2, P3… est exclue de cette garde. Toute autre ligne correspondante,
servie ou non, interdit l'envoi du produit : motif `recommande`. Une lecture impossible donne `odoo`, sans avis. Le filtre `create_date` est envoyé en UTC, sans millisecondes.

La garde vérifie aussi les autres commandes du site postérieures, du même CIP pharmacie, commandes traitées comprises,
source `a_verifier` exclue (source nulle comprise). Le même CIP produit suffit, que sa ligne soit envoyée, traitée ou
retenue. La ligne ancienne reçoit le motif et l'avis `recommande` ; la plus récente peut partir. Une seule lecture du
site par commande prête ; une lecture Odoo au plus, limitée aux produits non déjà recommandés sur le site.

La pause du relais, un agent sans contact depuis quinze minutes (voie agent), un avis `double` ou une tâche de la
commande en attente, prise ou incertaine empêchent le passage ou l'envoi. Une réservation existante n'est jamais
libérée par ce passage. Si sa tâche est `expiree`, elle reste candidate : `envoyerCommande` libère la réservation.
Une tâche `refusee`, `annulee` ou `non_envoyee` impose une reprise manuelle (`manuel`). Une tâche absente, illisible,
en cours, envoyée ou incertaine garde la ligne réservée (`deja`). Une commande ayant déjà cinq tâches ou plus ne repart
plus automatiquement (`manuel`), même si les cinq ont expiré. Le relais conserve ses propres réservations et références : un premier envoi utilise l'id,
un complément utilise P2, puis P3… Les refus du relais sont rapportés, puis le passage continue.

## Réglages et écran admin

Dans le bandeau du relais : bascule avec confirmation « Envoi automatique au retour en stock », âge maximal entier
de 1 à 90 jours avec enregistrement explicite, bouton « Voir ce qui partirait », dernier résumé du passage.
`autoRetour` et `retourJours` sont indépendants de `autoSite` et `depuis`. Modifier uniquement le retour en stock ne
réinitialise pas la date d'activation de l'envoi à la réception d'une commande.

L'aperçu admin fonctionne même désactivé, mais respecte pause, agent et verrou. Il affiche la commande, la pharmacie,
les lignes prêtes et les motifs des lignes écartées. Il n'écrit ni tâche, ni réservation, ni avis, ni résumé, ni journal.
Il examine jusqu'à cinquante commandes ayant du stock, dans le budget de temps ; le passage réel reste limité à dix
mises en file. Les restantes sont signalées. Le résumé et l'aperçu sont sous les réglages, avec les couleurs du bandeau,
les boutons et le champ harmonisés. L'aperçu se ferme avec « Fermer ». Il liste les commandes prêtes ou nécessitant un
traitement (`recommande`, `client`, `double`, `manuel`, `deja`, `ancienne`) ; stock insuffisant et âge dépassé sont
présentés par leurs totaux de lignes, sans encombrer la liste.

Un avis « recommandé depuis » apparaît au même emplacement que l'avis doublon, au ton « à vérifier ». « Sync toutes »
ignore ces commandes. Les indices d'avis sont cumulés, sans jamais écraser un avis `double` concurrent.
À la clôture admin l'avis est retiré ; pour une clôture par le moteur du relais, il est retiré à la prochaine lecture
admin de la liste des commandes et n'est plus affiché. Ce nettoyage différé permet de garder le moteur inchangé.

## Données et bornes

- `pmlr:config` : `autoRetour: false`, `retourJours: 15` par défaut.
- `pmlr:retour:verrou` : propriétaire aléatoire et échéance de deux minutes ; création seule, suppression conditionnelle
  d'un verrou périmé, libération conditionnelle. La simulation lit le verrou sans le prendre.
- `pmlr:retour:dernier` : `{ actif, examinees, envoyees, ecartees, totaux, restantes, at, motif? }`, sans nom de pharmacie.
  `ecartees` est un objet de comptes par motif, jamais la liste détaillée ; le journal console est identique.
  `envoyees` signifie mises en file, pas livrées ; le suivi normal du relais indique l'issue de transmission.
  `restantes` compte les commandes candidates restant à examiner à l'étape client/stock/garde, notamment au plafond.
- `pmlr:avis:<commande>` : code `recommande`, message, indices des lignes et date ; écrit conditionnellement.
- `retour_apercu` dans `pml-relais` : réservé à l'admin, résultat détaillé (`ecartees` est une liste, sauf stock et âge cumulés dans `totaux: { stock, age }`) plus `commandes` (nom de pharmacie uniquement
  dans cette réponse admin), références nulles pour les mises en file simulées.

Budget de 22 secondes, marge de 1,5 seconde avant d'engager une nouvelle opération ou un envoi, dix commandes mises en
file au plus. Les lectures Odoo groupées ont un délai borné. La sélection des commandes est filtrée côté base :
`processed=false`, date depuis 120 jours, source catalogue ou nulle, tri date puis id, au plus 1 000 commandes,
sans pagination de tout l'historique (`limiteLecture` signalé si ce plafond est atteint).

Ordre des lectures : filtres mémoire, stock groupé pour tous les CIP restants, puis seulement pour les commandes
ayant du stock : avis, tâches par préfixe de commande, réservations, fiche client, garde site/Odoo, relecture fraîche.
Les avis sont chargés en une requête (500 récents, comme la liste admin) ; l'avis double est relu avant une mise en file
et l'écriture d'un avis reste conditionnelle. Aucune commande sans stock n'entraîne ces lectures individuelles.
Les tâches sont lues par préfixe `pmlr:tache:<id>` (références propres id/Pn seulement), jamais par balayage global ajouté.
L'unique lecture globale est celle d'`enVolRelais()` existant, bornée à 400 tâches ; ce point est vérifié dans le banc.
La garde du site lit au plus 1 000 commandes postérieures et refuse l'envoi si cette limite est atteinte, faute de pouvoir
prouver l'absence de doublon.
La pause, la configuration, le contact agent, l'avis double, les tâches et le contenu de la commande sont relus avant
mise en file. Une commande modifiée pendant le passage est laissée au suivant (`modifiee`).

Limites : le stock n'est pas une réservation Odoo transactionnelle contre les autres canaux ; la garde porte sur les
commandes déjà visibles dans Odoo. Un import encore absent ne peut pas être détecté. Les appels du moteur existant et
les écritures Supabase conservent leurs délais propres ; le budget arrête les nouvelles opérations, sans annuler une
mise en file déjà engagée. Les réservations expirées sont reprises par le relais ; les autres restent à résoudre par l'admin. Une fenêtre de
1 000 commandes saturée peut retarder l'examen des commandes suivantes ; elle est signalée dans l'aperçu.

## Code

- Nouveaux `_retour-stock.js` et `pml-retour-cron.js` ; planification dans `netlify.toml`.
- `_relais.js` : défauts et validation des réglages, préservation d'autoSite si absent du formulaire ; export de
  `stockLibre`, qui appelle la lecture commune puis déduit le stock en vol. Aucun changement de corpsSite, envoyerCommande,
  envoiAuto, surveiller, prendre ou rendre.
- `_stock-vendable.js` : lecture partagée, `produits` pour les fiches désignées et `fiches` pour toutes les jumelles.
- `_api-commande.js` : `stockLibreLots` conserve uniquement la lecture API historique ; son appel dans `api-envoi-background.js` reste inchangé.
- `pml-relais.js` : aperçu admin et dernier résumé dans le statut ; `order-update.js` et `order-list.js` : nettoyage
  de l'avis à la clôture ou à sa relecture, sans modifier le moteur du relais.
- `src/components/AdminRelais.jsx` et `src/AdminPanel.jsx` : écran, avis et exclusion du traitement groupé. Aucun
  changement d'App.jsx ni ajout au bundle des pharmacies.
- `scripts/verifie-zones.mjs` : nouveaux noms admis dans AJOUTS_AUTORISES, modifications figées dans FICHIERS_AUTORISES.

## Vérifications

`node scripts/test-retour-stock.mjs` : vrai relais, HTTP Supabase/Odoo simulé, horloge maîtrisée, données fictives,
destinations inconnues refusées. Désactivation, simulation, P2, stock insuffisant/partagé/en vol, ancienneté, précommandes,
sources, clients, doublons, tâches, garde Odoo, panne, pause, agent, verrou/concurrence, budget, plafond, réservation,
validation des réglages, authentification et nettoyage des avis : scénarios incluant les fiches jumelles, les emplacements exclus et le vrai envoi automatique, ainsi que charge des lectures, réessais, garde du site, frontière d’identité, journal compact et aperçu à 50.

Régressions : `test-relais-portail.mjs`, `test-api-commandes.mjs`, `test-limites-promo.mjs`, lint, build et vérification
des zones contre `origin/master`.

Deux contrôles de structure étaient déjà périmés sur origin/master (confirmé dans une copie temporaire hors ligne) :
le banc API comparait encore les fichiers du relais d'avant le portail à fb2a76b ; le banc promo cherchait les quatre
pastilles dans App.jsx alors que la recherche est dans OrderEntry.jsx. Le premier admet désormais les versions exactes
par empreinte pour les fichiers concernés ; le second compte les deux composants et vérifie la transmission de la
pastille. Les assertions métier restent en place. Ces deux scripts de tests sont les seules adaptations hors code du lot.

Résultats locaux : relais portail 40 cas, API 289 contrôles, limites promo 93 contrôles, tous réussis ; lint sans erreur,
build réussi (avertissement Vite habituel de taille de chunk), zones sans écart. Bundle pharmacie : 514 927 octets pour
un budget de 515 000. Aucun essai sur les services réels ni contrôle visuel dans un navigateur ; aucun appel réseau,
aucune installation, aucun commit, push ou déploiement.

Avec le contrôle avant enregistrement du catalogue ([stock commandable](stock-limite.md)), les lignes retenues deviennent l'exception : précommandes, stock illisible ou mouvement de stock entre le contrôle et le relais.

Depuis le 13/12/2026, un refus d’officine par le portail (absente, inactive ou sans rattachement Odoo) laisse un mémo `pmlr:officine-refus:<cip>`. En voie portail, le retour en stock écarte ces commandes avec le motif `client` tant qu’une revérification ne confirme pas une officine valide ; une panne de lecture conserve le mémo. Les contrôles sont partagés par CIP, limités à trois par passage et bornés par le budget. Une officine redevenue valide repart automatiquement et son mémo est supprimé. La voie agent ignore ces mémos ; l’aperçu ne les modifie jamais.
