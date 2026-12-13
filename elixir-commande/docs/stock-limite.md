# Stock commandable sur le site

Une commande du catalogue, saisie par une pharmacie ou par Elixir pour elle, est refusée avant écriture si la quantité cumulée d'un CIP dépasse son stock libre. Le panier reste intact et le message indique le maximum possible, ou demande de retirer le produit en rupture. Le contrôle ne réserve pas le stock : deux commandes simultanées, ou un mouvement entre l'enregistrement et le relais, peuvent encore conduire à retenir une ligne.

Le contrôle du panier, `envoiAuto` et `passageRetour` utilisent la même fonction `stockVendableLots`, extraite dans `_stock-vendable.js` et réexportée par `_stock-limite.js`. Chacun déduit ensuite `enVolRelais()`. Le repli catalogue reste propre au contrôle du panier.

## Règles et exemptions

- Fiche désignée comme sur le portail : parmi les fiches actives et vendables, priorité à la référence interne égale au CIP, puis au code-barres seulement en l'absence de référence correspondante. Plusieurs fiches désignées : leurs stocks sont additionnés.
- Stock vendable : somme de `quantity − reserved_quantity` des quants de la société Elixir (2), dans les emplacements internes avec `do_not_export = false` et `scrap_location = false`, moins `enVolRelais()`. Une fiche connue sans quant vendable est en rupture. Quantité négative ramenée à zéro, fractions arrondies vers le bas.
- Deux lectures Odoo groupées en parallèle avec `stockVendableLots` : fiches (`search_read`) et quants (`read_group`), toutes deux avec le contexte société. Budget global de 3 secondes pour ces lectures et celle du relais ; les appels Odoo ont aussi un délai de 3 secondes (l'enregistrement d'une commande doit aboutir même si Odoo ne répond pas).
- Odoo illisible ou trop lent : repli sur `odoo_catalog.available`. Dans `odoo-stock-sync.js`, une clé issue du code-barres est écartée si une fiche active et vendable porte ce code en référence interne, y compris dans un autre lot. Un CIP absent d'Odoo est aussi recherché dans ce catalogue. Stock absent des deux sources ou illisible : aucun refus pour ce CIP. Les lectures du catalogue et des exemptions ont chacune un délai de 2,5 secondes.
- Sources autres que `catalogue` et lignes portant `justif` : exemptées. CIP d'un menu promo **actif** marqué `sansStock` : exemptés, même présents dans un autre menu. Menu inactif : aucune exemption. Si la liste des exemptions est illisible, la commande n'est pas contrôlée, pour ne pas refuser une précommande.
- Lignes `group` : contrôle par CIP après répartition. Le message indique le maximum de l'article entier : somme des quantités couvertes sur ses lignes. Un CIP répété ne dispose qu'une fois de son stock ; les quantités des autres articles utilisant ce CIP sont déduites.
- Même numéro et même contenu (`memeCommande`) : contrôle de stock sauté, la suite conserve sa réponse `{ deja: true }`. `{ verifier: true }` ne lit pas le stock.
- L'API des pharmacies, les commandes groupées et le contingentement gardent leurs règles existantes.

## Écran

Les trois rendus de menus encore présents dans `App.jsx` (cartes, liste mobile sans photo, tableau) désactivent le champ et le bouton « + » lorsque le produit est en rupture et absent du panier, avec « En rupture de stock » au survol. Les produits commandables sur justificatif restent accessibles. Une quantité déjà au panier peut être diminuée ou retirée. Le quatrième parcours, les résultats de recherche, utilise désormais `OrderEntry`, qui bloque déjà la rupture ; ce composant n'est pas modifié.

Le module `StockLimite.jsx` est chargé à l'ouverture du panier. Il lit `stock-limite` à l'ouverture et après modification des lignes, avec au plus une demande par minute (une modification pendant ce délai programme la lecture restante). Après un refus d'envoi : nouvelle lecture immédiate. Les réponses d'une ancienne demande ou d'une autre pharmacie sont ignorées. Échec de lecture : aucun blocage ; l'enregistrement fait son propre contrôle.

Les lignes sur justificatif (`needsJustif`), multi-CIP (`supplierCode` / `supplier_code`) et les précommandes actives sont exclues de la lecture d'écran. Les articles multi-CIP sont contrôlés au serveur après leur répartition. Le panier cumule les autres lignes par CIP, y compris les lignes de péremption.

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
