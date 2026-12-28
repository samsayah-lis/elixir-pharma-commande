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

Les commandes candidates sont triées par date puis par identifiant. Les lignes gardent leur ordre d'origine.
Après une interruption, le passage reprend à la première candidate strictement après la dernière examinée,
même si celle-ci a quitté la liste. Il va jusqu'à la fin puis revient au début, sans examiner deux fois la même
commande. Un curseur absent, illisible ou au-delà de la liste fait repartir du début. La priorité d'ancienneté
vaut à l'intérieur de chaque portion triée du passage. Après une interruption, une commande récente peut donc
recevoir le stock avant une commande plus ancienne déjà examinée au passage précédent.

Le stock libre est lu en un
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
Il examine jusqu'à cinquante commandes ayant du stock dans le budget de temps, même si la file est pleine. Les restantes sont signalées. Le résumé et l'aperçu sont sous les réglages, avec les couleurs du bandeau,
les boutons et le champ harmonisés. L'aperçu se ferme avec « Fermer ». Il liste les commandes prêtes ou nécessitant un
traitement (`recommande`, `client`, `double`, `manuel`, `deja`, `ancienne`) ; stock insuffisant et âge dépassé sont
présentés par leurs totaux de lignes, sans encombrer la liste.

Un avis « recommandé depuis » apparaît au même emplacement que l'avis doublon, au ton « à vérifier ». « Sync toutes »
ignore ces commandes. Les indices d'avis sont cumulés, sans jamais écraser un avis `double` concurrent.
À la clôture admin l'avis est retiré ; pour une clôture par le moteur du relais, il est retiré à la prochaine lecture
admin de la liste des commandes et n'est plus affiché. Ce nettoyage différé permet de garder le moteur inchangé.

## Capacité du relais

Le relais traite en pratique une tâche toutes les cinq minutes. Six tâches représentent donc environ trente
minutes d'attente pour vider la file à ce rythme. Cette limite réduit le retard des commandes fraîches et le
risque d'expiration des tâches automatiques après deux heures. Chaque expiration consomme un des cinq essais.

En présence de candidates, le passage réel lit avant le stock jusqu'à 50 clés `pmlr:file:<ref>`, toutes origines
confondues. `enFile` indique le nombre lu au départ. Une clé d'index de plus de 3 h n'est pas comptée : aucune tâche
n'attend au-delà de 2 h, une clé aussi ancienne est un reste et ne doit pas bloquer le passage. Le passage ajoute au plus `max(0, 6 - enFile)` tâches.
Si la file est déjà pleine, le motif est `file`. Toutes les candidates restent dans `restantes`, sans lecture
du stock ni contrôle individuel. Une lecture impossible arrête le passage avec `lecture` ou `budget` selon la
cause. Dans ces deux situations, le curseur reste intact.

Si les places sont consommées en cours de passage et qu'il reste des candidates, le motif est `file` et le
curseur avance jusqu'à la dernière commande examinée. Le calcul repose sur une seule lecture de l'index.
Les autres origines peuvent encore ajouter des tâches en parallèle.

L'aperçu renvoie `enFile` et `place` (nombre de places disponibles au départ) à titre indicatif. Si la lecture
échoue, il omet ces deux champs et poursuit les contrôles dans le temps disponible.

## Données et bornes

- `pmlr:config` : `autoRetour: false`, `retourJours: 15` par défaut.
- `pmlr:retour:verrou` : propriétaire aléatoire et échéance de deux minutes ; création seule, suppression conditionnelle
  d'un verrou périmé, libération conditionnelle. La simulation lit le verrou sans le prendre.
- `pmlr:retour:curseur` contient `{ date, id, at }`. La date et l'identifiant désignent la dernière candidate
  dont l'examen est terminé. `at` horodate la sauvegarde. Un arrêt pour budget laisse la commande interrompue
  dans `restantes`. Une erreur qui arrête la boucle avec `lecture` compte la commande en erreur comme examinée.
  Sans examen terminé, une interruption conserve la position précédente. Un tour complet efface la clé,
  même si le dernier envoi utilise la dernière place. Cette mise à jour précède la libération du verrou
  et son échec ne fait pas échouer le passage. L'aperçu lit la même position sans la modifier.
- `pmlr:retour:dernier` contient `{ actif, examinees, envoyees, ecartees, totaux, restantes, at, motif?, reprise?, enFile? }`, sans nom de pharmacie.
  Dans le résumé comme dans l'aperçu, `reprise` donne l'identifiant texte de la première commande examinée
  uniquement si le passage commence ailleurs qu'en tête de liste.
  `ecartees` est un objet de comptes par motif, jamais la liste détaillée ; le journal console est identique.
  `envoyees` signifie mises en file, pas livrées ; le suivi normal du relais indique l'issue de transmission.
  `restantes` compte les commandes candidates restant à examiner à l'étape client/stock/garde, notamment au plafond.
- `pmlr:avis:<commande>` : code `recommande`, message, indices des lignes et date ; écrit conditionnellement.
- `retour_apercu` dans `pml-relais` : réservé à l'admin, résultat détaillé (`ecartees` est une liste, sauf stock et âge cumulés dans `totaux: { stock, age }`) plus `commandes` (nom de pharmacie uniquement
  dans cette réponse admin), références nulles pour les mises en file simulées.

Budget de 22 secondes, marge de 1,5 seconde avant d'engager une nouvelle opération ou un envoi.
Les lectures Odoo groupées ont un délai borné. La sélection des commandes est filtrée côté base :
`processed=false`, date depuis 120 jours, source catalogue ou nulle, tri date puis id, au plus 1 000 commandes,
sans pagination de tout l'historique (`limiteLecture` signalé si ce plafond est atteint).

Après les filtres en mémoire et la lecture groupée du stock, les avis sont chargés en une requête (500 récents,
comme la liste admin). Parmi les lignes en stock, chaque indice déjà présent dans `lignes` d'un avis `recommande`
reçoit immédiatement ce motif, sans réécriture de l'avis. Si toutes sont signalées, la commande ne déclenche
aucune lecture individuelle. Les autres lignes suivent les contrôles habituels. L'avis double est relu avant une
mise en file et l'écriture d'un nouvel avis reste conditionnelle.

Les tâches du préfixe `pmlr:tache:<id>` (références propres id/Pn seulement) et les réservations du préfixe
`pmlr:ligne:<id>:` sont lues en parallèle, à raison de 200 entrées au plus par préfixe. Chaque réservation est
retrouvée par sa clé exacte. La fiche client est partagée par CIP pendant le passage, même en cas d'absence.
La recherche des commandes postérieures reste propre à chaque commande. Elle démarre en parallèle de la fiche
sauf si un refus du portail doit être revérifié. Une fiche absente ou bloquée conserve le motif `client`.
L'unique lecture globale des tâches est celle d'`enVolRelais()` existant, bornée à 400 tâches ; ce point est vérifié dans le banc.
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

Le banc vérifie aussi la progression sans doublon sous budget court, la panne persistante en tête, l'interruption
pendant la garde du site, la reprise après six envois, l'échec de sauvegarde sous verrou et le retour en début de
liste. Il couvre les curseurs invalides ou dépassés, l'aperçu sans écriture, les avis complets ou partiels, le
partage de la fiche même absente et l'isolation des réservations de commandes 12 et 123.

Les essais de capacité couvrent une file vide, partiellement occupée, pleine ou illisible, le budget de lecture,
la dernière place en fin de tour, l'aperçu sans écriture et la progression sans doublon lorsque le relais vide la file.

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
