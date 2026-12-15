# Stock commandable sur le site

Une commande du catalogue, saisie par une pharmacie ou par Elixir pour elle, est refusée avant écriture si la quantité cumulée d'un CIP dépasse son stock libre. Le panier reste intact et le message indique le maximum possible, ou demande de retirer le produit en rupture. Le contrôle ne réserve pas le stock : deux commandes simultanées, ou un mouvement entre l'enregistrement et le relais, peuvent encore conduire à retenir une ligne.

Le contrôle du panier, `envoiAuto` et `passageRetour` utilisent la même fonction `stockVendableLots`, extraite dans `_stock-vendable.js` et réexportée par `_stock-limite.js`. Chacun déduit ensuite `enVolRelais()`. Le repli catalogue reste propre au contrôle du panier.

## Règles et exemptions

- Fiche désignée comme sur le portail : parmi les fiches actives et vendables, priorité à la référence interne égale au CIP, puis au code-barres seulement en l'absence de référence correspondante. Plusieurs fiches désignées : leurs stocks sont additionnés.
- Stock vendable : somme de `quantity − reserved_quantity` des quants de la société Elixir (2), dans les emplacements internes avec `do_not_export = false` et `scrap_location = false`, moins `enVolRelais()`. Une fiche connue sans quant vendable est en rupture. Quantité négative ramenée à zéro, fractions arrondies vers le bas.
- Deux lectures Odoo groupées en parallèle avec `stockVendableLots` : fiches (`search_read`) et quants (`read_group`), toutes deux avec le contexte société. Budget global de 3 secondes pour ces lectures et celle du relais ; les appels Odoo ont aussi un délai de 3 secondes (l'enregistrement d'une commande doit aboutir même si Odoo ne répond pas).
- Odoo illisible ou trop lent : repli sur `odoo_catalog.available`. Dans `odoo-stock-sync.js`, une clé issue du code-barres est écartée si une fiche active et vendable porte ce code en référence interne, y compris dans un autre lot. Un CIP absent d'Odoo est aussi recherché dans ce catalogue. Stock absent des deux sources ou illisible : aucun refus pour ce CIP. Les lectures du catalogue et des exemptions ont chacune un délai de 2,5 secondes.
- Sources autres que `catalogue` et lignes portant `justif` : exemptées. CIP d'un menu promo **actif** marqué `sansStock` : exemptés, même présents dans un autre menu, sauf marquage `rupture: true` dans un menu actif. Menu inactif : aucune exemption. Si la liste des exemptions est illisible, la commande n'est pas contrôlée, pour ne pas refuser une précommande.
- Lignes `group` : contrôle par CIP après répartition. Le message indique le maximum de l'article entier : somme des quantités couvertes sur ses lignes. Un CIP répété ne dispose qu'une fois de son stock ; les quantités des autres articles utilisant ce CIP sont déduites.
- Même numéro et même contenu (`memeCommande`) : contrôle de stock sauté, la suite conserve sa réponse `{ deja: true }`. `{ verifier: true }` ne lit pas le stock.
- L'API des pharmacies, les commandes groupées et le contingentement gardent leurs règles existantes.

## Écran

Les trois rendus de menus encore présents dans `App.jsx` (cartes, liste mobile sans photo, tableau) désactivent le champ et le bouton « + » lorsque le produit est en rupture et absent du panier, avec « En rupture de stock » au survol. Les produits commandables sur justificatif restent accessibles. Une quantité déjà au panier peut être diminuée ou retirée. Le quatrième parcours, les résultats de recherche, utilise désormais `OrderEntry`, qui bloque déjà la rupture ; ce composant n'est pas modifié.

Le module `StockLimite.jsx` est chargé à l'ouverture du panier. Il lit `stock-limite` à l'ouverture et après modification des lignes, avec au plus une demande par minute (une modification pendant ce délai programme la lecture restante). Après un refus d'envoi : nouvelle lecture immédiate. Les réponses d'une ancienne demande ou d'une autre pharmacie sont ignorées. Échec de lecture : aucun blocage ; l'enregistrement fait son propre contrôle.

Les lignes sur justificatif (`needsJustif`), multi-CIP (`supplierCode` / `supplier_code`) et les précommandes actives sans marquage de rupture sont exclues de la lecture d'écran. Les articles multi-CIP sont contrôlés au serveur après leur répartition. Le panier cumule les autres lignes par CIP, y compris les lignes de péremption.

Chaque ligne dépassée propose « Ramener à » ou « Retirer », par `setItemQty` inchangé. Le maximum propre à la ligne tient compte des autres lignes du même CIP et descend au multiple commun du pas et du multiple de commande ; sous le minimum, il devient zéro. L'alerte et le bouton d'envoi utilisent ces dépassements. Après correction, le blocage est recalculé immédiatement. L'ancien avertissement de rupture non bloquant est supprimé.

## Données et code

- `netlify/functions/_stock-vendable.js` : lecture commune sans dépendance au relais ; seul import : `COMPANY_ID`. La Map `produits` contient les identifiants désignés ; `fiches` contient toutes les fiches actives lues portant le code, vendables ou non, pour la garde « recommandé depuis ».

- `netlify/functions/_stock-limite.js` : `controleStock({ items, source })` → `{ controle, over, message }`. Chaque dépassement porte `{ cip, nom, demande, max }` ; message français, une ligne par article.
- `netlify/functions/order-save.js` : import et contrôle ajoutés après les limites promo et avant toute écriture ; refus `400 { success: false, error, stock }`. Aucun code existant retiré. Écart exact déclaré dans `scripts/ecart-order-save.mjs`, empreinte et nouvelles fonctions dans `scripts/verifie-zones.mjs`.
- `netlify/functions/stock-limite.js` : POST, jeton pharmacie avec compte rattaché ou admin, limitation de débit ; corps `{ lignes: [{ cip, qty }] }`, 300 lignes au plus. Réponse `{ stock: { CIP: { max } } }` **uniquement pour les CIP dépassés**. Pas de niveau de stock publié pour les demandes acceptables. Aucune écriture.
- `src/stock-limite.js` : arrondis et cumul du panier ; `src/components/stock/StockLimite.jsx` : lecture, encarts et alertes à la demande. L'alerte existante de contingentement a été déplacée à l'identique dans ce module pour tenir le budget initial.
- `src/dev/reponses-fictives.js` : réponse `{ stock: {} }` pour les essais à blanc, comme les limites promo. La fonction renvoie aussi cette réponse en contexte Netlify `deploy-preview`, après authentification et validation du corps.

Bundle pharmacie : **514 927 octets avant** (mesure fournie pour l'arbre initial), **514 939 après**, soit +12 octets ; budget inchangé de 515 000, marge 61 octets. Aucune zone protégée d'App modifiée.

## Vérifications

Depuis `elixir-commande/`, hors ligne :

```sh
node scripts/test-stock-limite.mjs
node scripts/test-vedettes.mjs
node scripts/test-accueil.mjs
node scripts/test-accueil-client.mjs
node scripts/test-admin-sections.mjs
node scripts/test-api-lecture.mjs
node scripts/test-retour-stock.mjs
node scripts/test-limites-promo.mjs
node scripts/test-api-commandes.mjs
node scripts/test-peremption-mention.mjs
node scripts/test-peremption-panier.mjs
node scripts/test-quota.mjs
node scripts/test-relais-portail.mjs
node scripts/test-securite-2.mjs
npm run lint
npm run build
node scripts/verifie-zones.mjs --ref origin/master
```

Le banc affiche le nombre de vérifications exécutées ; il exécute aussi le contrôleur du panier avec des hooks et une horloge simulés (temporisation, refus, panne, exemptions et réponse périmée). Il utilise uniquement des références et données fictives, remplace tout accès réseau et vérifie règles, arrondis, lectures groupées, budget de temps, repli, refus avant écriture, saisie Elixir, idempotence et endpoint authentifié. Les bancs de sécurité figent désormais la date des scénarios historiques de quarantaine ; le banc de mention péremption admet les versions exactes du portail et du lot retour en stock par empreintes SHA-256, comme celui de l'API. Les assertions fonctionnelles sont conservées.

Pas de vérification sur Odoo/Supabase réels, de test visuel en navigateur ou de déploiement. La concurrence reste une limite : ce contrôle n'est pas une réservation transactionnelle du stock.

## Ligne de menu non commandable

Dans `ec_config`, clé `admin_promos`, chaque produit peut porter le booléen facultatif `rupture: true`. Absent, faux ou null : comportement existant conservé. Dans l'admin, cocher « Non commandable (rupture) » demande un CIP valide, comme les limites de quantité. Le choix est conservé à la modification, enregistré à vrai ou null, et signalé par « ⛔ non commandable » dans la liste.

Un CIP marqué dans **un menu actif** a un maximum commandable de zéro, même s'il est aussi présent dans un autre menu actif, même en précommande. Le stock positif, l'absence de fiche ou une panne Odoo/catalogue ne lèvent pas ce refus. Si seuls des CIP marqués sont contrôlés, aucune lecture Odoo, catalogue de stock ou relais n'est lancée. Dans les groupes, le stock de ce CIP vaut zéro et la répartition existante est conservée. Sources autres que `catalogue`, lignes `justif`, menus inactifs, configuration illisible et renvoi identique d'une commande : règles inchangées.

Dans les trois rendus du menu, la ligne marquée reste affichée avec « Rupture », champ et ajout désactivés, sans cloche « M'avertir du retour ». Le bouton « − » permet de diminuer une quantité déjà présente. Seul l'admin peut lever ce marquage. L'accueil masque ces produits ; les offres et mises en avant serveur portent la raison `"rupture"`, y compris en précommande et lorsque le marquage vient d'un autre menu actif.

Le panier n'exclut plus ces CIP de sa lecture des précommandes : une réponse de maximum zéro affiche « Retirer » et bloque l'envoi. La saisie/recherche (`OrderEntry`), l'accueil, « À renouveler », la péremption, les suggestions et les recommandations du panier passent aussi par un refus local. La reprise d'une ancienne commande n'est pas filtrée : un CIP marqué arrive au panier, qui le signale (« Retirer ») et bloque l'envoi, comme une rupture ordinaire. Les favoris utilisent les mêmes rendus de menus.

Limites connues : les lignes non marquées du même CIP dans d'autres menus peuvent encore être ajoutées depuis ces menus ; le panier et le serveur appliquent la restriction par CIP. Les articles multi-CIP restent exclus de la lecture du panier : leur répartition est contrôlée au serveur. Les accès directs spécialisés utilisant `addItemToCart` et la remise au prix habituel d'une ligne de péremption ne sont pas modifiés (fonctions centrales protégées). L'assistant peut encore proposer un produit ou un lien de menu ; il n'ajoute pas directement au panier. Une page déjà ouverte peut conserver une configuration ancienne ; le contrôle avant écriture relit les menus. Si la lecture du panier échoue, l'envoi reste soumis au contrôle serveur ; si les menus eux-mêmes sont illisibles au serveur, la commande reste non contrôlée, comme auparavant.

l'API des pharmacies et les commandes passées par les logiciels d'officine ne lisent pas ce marquage (elles gardent leurs règles de stock).

Le banc de stock couvre aussi les ruptures forcées, les conflits entre menus, les exemptions conservées, les groupes, le refus 400 sans écriture et la lecture effective du panier pour une précommande marquée. Les bancs d'accueil couvrent le masquage et la raison de rupture.

Lot ligne non commandable : bundle pharmacie **511 512 → 512 366 octets** (+854), marge **2 634 octets** sur le budget inchangé de 515 000. Zones protégées inchangées.
