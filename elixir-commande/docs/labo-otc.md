# Centrale OTC : trier et filtrer par laboratoire

Demande de Zineb (16/10/2026) : « Pour le menu OTC Centrale d'achat, ajoute la fonctionnalité trier par Labo et Filtrer par Labo. Tu dois chercher ces infos dans Medipim (Fabricant). »

## Mise en service

1. **Supabase**, éditeur SQL, une fois : `sql/labo-otc.sql`, soit `ALTER TABLE public.elixir_products ADD COLUMN IF NOT EXISTS labo TEXT;`.
   - Le code marche avant et après. Sans la colonne, le site ne change pas, et l'admin affiche la commande SQL au lieu de l'outil.
   - Si l'admin annonce encore « colonne absente » après la migration, exécuter `notify pgrst, 'reload schema';`.
2. **Admin**, onglet « Modifier » (section « Toutes sections » ou « Centrale OTC / Para »), bloc « Laboratoires — Centrale OTC / Para » : cliquer « Renseigner les laboratoires manquants (Medipim) ».
   - Compter environ 10 s de recherche pour 670 produits, puis un enregistrement par produit trouvé.
   - Un bilan s'affiche à la fin : enregistrés, déjà à jour, sans laboratoire dans Medipim (avec leur liste : absent de Medipim, ou fiche sans fabricant), en erreur.
   - Ensuite, saisir à la main les produits sans laboratoire (voir « Couverture »).
3. **Site** : « Trier par » et « Laboratoire » apparaissent dans la Centrale OTC dès qu'un produit a un laboratoire.

## Données

- **Origine.** labo = « Fabricant » de Medipim (`organizations[]` de la fiche), avec la même règle que l'onglet SRA d'elixir-reappro :
  - les dépositaires logistiques (Alloga, CSP, Eurodep, Depolabo, Movianto, Arvato) sont écartés s'il existe une autre organisation ;
  - sinon, on prend l'id Medipim le plus petit.
- **Répartiteurs** (Alliance Healthcare, OCP, CERP, Phoenix Pharma, Astera, Sogiphar) : jamais retenus, même seuls.
  - Medipim rattache plusieurs produits d'Alliance Pharma au répartiteur « SAS Alliance Healthcare Group France ».
  - Oxyplastine a une autre organisation : son laboratoire est « ALLIANCE PHARMA IRELAND LTD ».
  - Jonctum Cica (3401396534945) et Kelo-Cote (5036631007939, 5036631008011, 5036631008226) n'ont que le répartiteur : pas de laboratoire, à saisir à la main (« Alliance Pharma »).
  - « Alliance Pharma » est un laboratoire : il n'est pas écarté.
- **Couverture** (banc, 16/10/2026) : 653 produits OTC sur 670 ont un laboratoire, répartis en 90 laboratoires. Les 17 autres sont à saisir à la main :
  - 13 absents de Medipim (Mepilex, Mepitel, Freestyle, Contour…) ;
  - les 4 produits d'Alliance Pharma rattachés au seul répartiteur (ci-dessus).
- **Noms.** Ils sont repris tels que Medipim les écrit (« URIACH FRANCE », « Procter & Gamble »).
  - On peut les corriger dans l'admin : champ « Laboratoire » du formulaire de modification, avec la liste des laboratoires déjà connus et un bouton « 🔍 Medipim ».
  - La recherche de l'onglet trouve aussi un produit par son laboratoire.
  - Le site regroupe les noms sans tenir compte de la casse, des accents ni des espaces doubles, et affiche l'orthographe la plus fréquente.
- **Jamais d'écrasement.** Le bouton ne traite que les produits sans laboratoire.
  - Pour remplacer aussi les laboratoires déjà renseignés, y compris ceux saisis à la main, il faut cocher « Remplacer aussi les laboratoires déjà renseignés », puis confirmer.
  - Chaque enregistrement est inscrit dans l'historique du produit (auteur « medipim », `changes.labo` avec l'avant et l'après).
- **Nouveaux produits.** Ils n'ont pas de laboratoire : relancer le bouton, qui ne traite que les manquants.

## Site (Centrale OTC seulement en V1)

- **« Trier par » A–Z / Laboratoire.** C'est un sélecteur segmenté avec `aria-pressed`.
  - En mode Laboratoire, la grille est groupée, avec un en-tête par laboratoire (`h2`, nombre de références). « Laboratoire non renseigné » vient en dernier.
  - Dans ce mode, la barre A–Z suit l'initiale du laboratoire.
- **« Laboratoire ».** C'est une liste native (clavier, lecteurs d'écran, sélecteur du téléphone) : « Tous les laboratoires », puis un laboratoire par ligne avec son nombre de références dans le menu.
  - Le filtre se combine avec la recherche, Favoris, En stock, Ruptures et Avec remise.
  - Une liste vide indique « laboratoire « X » », et « Effacer les filtres » le retire aussi.
- **Adresse.** Exemple : `?menu=otc&tri=labo&labo=Bayer`, mis à jour par `replaceState`.
  - Retour / Avancer changent de menu comme avant ; revenir sur la Centrale OTC rend son tri et son laboratoire.
  - Les paramètres sont ignorés avec un autre menu.
  - Un laboratoire inconnu est oublié.
- **Panier inchangé.** Les produits triés restent les mêmes objets : les clés `otc-<index>` ne bougent pas. Vérifié sur le banc : un produit ajouté en mode Laboratoire garde sa quantité en A–Z.
- **Autres menus.** Pour étendre le tri et le filtre à un autre menu, ajouter sa clé à `LABO_SECTIONS` (src/App.jsx), puis renseigner ses laboratoires.

## Serveur

- **`medipim-lookup`** (admin seulement, comme avant) :
  - la fiche (GET) renvoie aussi `labo` et `labo_autres` ;
  - le mode lot, `POST { action: "labos", codes }` (150 codes au plus), renvoie `{ labos: { code: { labo, autres } }, introuvables, sans_labo }`.
    - Il fait une seule recherche Medipim par lot (environ 1 s pour 150 codes).
    - Les CIP7 / ACL7 sont rapprochés par le champ `cipOrAcl7` des fiches (Medipim n'a pas de champ `cip7` ni `acl7`).
    - Medipim saturé ou en panne : 429 / 503 avec `Retry-After` ; plus de 8 s : 504.
    - Page illisible (délai dépassé pendant la lecture, réponse non JSON ou sans résultats) : 504 ou 502, jamais une réponse 200 qui déclarerait les codes introuvables. L'admin relance alors le lot.
    - L'admin enchaîne les lots un par un, avec 1,5 s d'écart (clé partagée, 100 appels par minute).
- **`products-upsert`** :
  - `labo` n'est écrit que s'il est envoyé (espaces nettoyés, 120 caractères au plus, vide = null) ;
  - une modification ordinaire ne l'envoie jamais ;
  - colonne absente : réponse 409 `labo_colonne_absente`, avec la commande SQL, et rien n'est modifié.
- **`products-get`** est inchangé : `select=*` renvoie `labo` dès que la colonne existe.
- **Tests** : `node scripts/test-labo.mjs` (hors ligne, fetch simulé).

## Points ouverts

- **Budget du bundle** (`npm run zones`) : respecté en regagnant de la place, sans relever le budget.
  - La fonctionnalité ajoutait 7 957 octets au bundle des pharmacies (JS 7 295, CSS 662), pour une marge de 2 130 : budget dépassé de 5 827 octets.
  - L'admin (`AdminPanel` et ses outils, dont celui des laboratoires) est désormais chargé à la demande, à l'ouverture de `#admin` (`AdminPanel-*.js`, environ 280 Ko).
  - Le bundle des pharmacies passe ainsi de 1 152 361 octets (master) à environ 878 000.
  - Si l'admin ne se charge pas (connexion, ou nouvelle version mise en ligne pendant que la page était ouverte), il affiche « Admin indisponible » avec « Recharger la page », sans déconnecter.
  - La bibliothèque xlsx restait dans le bundle des pharmacies, car l'import LGO des commandes groupées (`gp-files.js`) s'en sert. Depuis le 24/10/2026, `GroupOrders.jsx` charge `gp-files.js` (et xlsx) à la demande, dès l'appui sur « Importer mon bon de commande » (`gp-files-*.js`, environ 430 Ko) : le bundle des pharmacies passe de 943 847 à 510 974 octets. Si le chargement échoue, l'import affiche « L'import n'a pas pu se charger (connexion, ou nouvelle version du site mise en ligne) : rechargez la page, puis réessayez. »
  - Le chargement à la demande de l'admin tient dans un commit à part : on peut le retirer si la cliente préfère relever le budget.
  - Budget abaissé ensuite à la nouvelle référence, pour qu'il garde son rôle de garde-fou : 940 000, puis 513 000 une fois xlsx chargé à la demande (24/10/2026).
- **Clé Medipim.** Son repli est écrit en dur dans `netlify/functions/_medipim.js` (TODO dans medipim-lookup) : ne garder que les variables d'environnement, puis changer la clé.

## Menus promo : filtre par marque

Les produits d'un menu de `ec_config.admin_promos` peuvent porter deux champs facultatifs :
- `labo` : marque, regroupée avec la même clé que les laboratoires OTC (casse, accents et espaces doubles ignorés ; orthographe la plus fréquente affichée).
- `detail` : texte court sous le nom, en 12 px et couleur discrète, avec retour à la ligne si nécessaire. Un texte absent, vide ou composé d'espaces n'ajoute aucun élément. Le badge orange `note` reste distinct.

Dès que le menu contient au moins **deux marques distinctes renseignées**, il propose « Marque », « Toutes les marques » et le nombre de références de chaque marque. Les menus sans marque ou avec une seule marque gardent leur présentation et leur ordre.

Le tri par défaut est **Marque** : marques par ordre alphabétique, produits dans l'ordre enregistré à l'intérieur de chaque marque ; les produits sans marque viennent en dernier sous « Marque non renseignée ». Les en-têtes indiquent le nombre de références après les filtres. « Trier par : Ordre du menu | Marque » permet de retrouver l'ordre enregistré, sans en-têtes. En grille photos, la barre A–Z suit les marques (« Marques commençant par … »). Les tableaux ordinateur et mobile sont également regroupés.

Recherche, favoris, stock et « Avec remise » s'appliquent avant le regroupement. Les objets produits restent ceux du menu : leur index et les clés du panier ne changent pas. Les choix sont propres à chaque menu promo ; le défaut A–Z et les libellés de la Centrale OTC restent inchangés.

Adresse partageable : `?menu=promo_<id>&labo=Beauty`. `tri=menu` sélectionne l'ordre du menu ; l'absence de `tri` sélectionne Marque. Le choix de marque est normalisé comme en OTC, une marque inconnue est oubliée après chargement de la configuration. L'adresse suit les choix par `replaceState`, les paramètres sont retirés en quittant le menu et Retour / Avancer relisent ceux de l'entrée d'historique.

Le menu et ses produits restent des données à renseigner par le chef ; ce lot n'en crée aucun. Tests hors ligne : `node scripts/test-labo.mjs` et `node scripts/test-promo-marques.mjs`.
