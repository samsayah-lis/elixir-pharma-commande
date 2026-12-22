# Captures d'écran et visuels des fiches — appli « Elixir Pharma »

> Document destiné à la présidente de la société et au pharmacien responsable. Il décrit les images à fournir à l'App
> Store et à Google Play pour l'appli « Elixir Pharma » (identifiant `fr.elixirpharma.commande`), réservée aux pharmacies
> clientes : tailles exigées, nombre, contenu de chaque capture, et surtout ce qu'il ne faut pas y montrer.
> Rédigé le 22/12/2026 à partir de la conception (`elixir-commande/docs/appli-stores.md`, dont la section 10 prévaut), des
> critiques, du code du dépôt et des pages officielles d'Apple, de Google et de l'ANSM consultées ce jour-là.
> Contre-vérifié le même jour : pages officielles relues, écrans et commandes recontrôlés dans le dépôt, nombres de
> caractères recomptés.
>
> **Ce dépôt est public.** Ce document ne contient aucun secret, aucun identifiant de compte, aucun chiffre d'activité.
> Les images produites ne doivent contenir aucune donnée réelle : ni pharmacie, ni commande, ni prix, ni médicament.
>
> « [À COMPLÉTER PAR ELIXIR : …] » signale ce que ni le code ni les documents ne permettent d'établir. « À revérifier le
> jour de la soumission » signale une règle des stores qui peut changer d'ici là, ou que je n'ai pas pu relire en entier.

## 1. L'essentiel

1. Une fiche de store est **visible de tout le monde**, pas seulement des pharmaciens. Ses images relèvent donc de la
   prudence qui s'applique à la communication auprès du public (section 3).
2. Règle retenue, conforme à la section 10 e de la conception : **aucun médicament, aucun nom de laboratoire
   pharmaceutique, aucun prix réel, aucune pharmacie réelle** dans une image publique. Les captures montrent un
   **catalogue de démonstration** fait de produits fictifs de parapharmacie et d'hygiène.
3. Il faut **huit captures**, les mêmes écrans pour les deux stores, prises séparément sur un iPhone simulé et sur un
   téléphone Android simulé (section 4).
4. Trois séries d'images : iPhone grand écran (1320 × 2868), iPhone écran moyen (1206 × 2622), téléphone Android
   (1080 × 1920). Aucune capture d'iPad n'est exigée, puisque la première version est pour iPhone seul.
5. Google exige en plus une **bannière** de 1024 × 500 et une **icône** de 512 × 512 (section 2.4).
6. **Rien ne peut être produit aujourd'hui** : le catalogue de démonstration n'existe pas encore, et le banc d'essai du
   site affiche de vrais noms de médicaments (section 5.1). Deux captures attendent en outre des fonctions qui ne sont
   pas terminées : le lecteur de code-barres et les notifications de l'appli. Toutes deux sont en cours d'écriture
   dans le site au 22/12/2026 ; rien n'est en ligne et rien n'a été essayé sur un téléphone.
7. Le pharmacien responsable valide par écrit les huit captures, la bannière et les titres avant tout dépôt.

## 2. Ce que les deux stores exigent aujourd'hui

Pages officielles lues le 22/12/2026 (liens en section 9). Les stores modifient ces règles plusieurs fois par an : tout ce
tableau est **à revérifier le jour de la soumission**.

### 2.1 App Store (iPhone)

| Point | Règle lue sur la page d'Apple |
|---|---|
| Nombre | Au moins 1 capture, au plus 10, par taille d'écran. |
| Format | JPEG ou PNG. Aucune transparence dans l'image. |
| iPhone à grand écran récent (iPhone 14 Pro Max à iPhone 18 Pro Max, iPhone Air) | En hauteur : 1260 × 2736, 1290 × 2796 ou 1320 × 2868 pixels. |
| iPhone à grand écran plus ancien (iPhone 11 Pro Max à iPhone 14 Plus) | En hauteur : 1284 × 2778 ou 1242 × 2688 pixels. Apple écrit : obligatoire si l'appli fonctionne sur iPhone **et** si les captures du grand écran récent ne sont pas fournies. |
| iPhone à écran moyen récent (iPhone 14 Pro à iPhone 18 Pro, iPhone 17) | En hauteur : 1179 × 2556 ou 1206 × 2622 pixels. |
| iPhone pliant (« iPhone Duo ») | 1398 × 2034 (écran extérieur) et 2007 × 2853 (écran intérieur). Apple annonce ces captures **obligatoires à partir d'avril 2027** pour toute appli construite avec l'outil de développement iOS 27.1 ou plus récent. La page ne dit pas si les deux écrans sont exigés ou un seul. |
| iPad | Capture de 13 pouces obligatoire **seulement si l'appli fonctionne sur iPad**. |
| Autres tailles | Si elles ne sont pas fournies, Apple réduit lui-même les captures d'une taille voisine. Apple précise qu'il suffit de fournir la plus haute résolution exigée quand les écrans de l'appli sont les mêmes d'une taille à l'autre. |

**Lesquelles sont obligatoires pour une appli iPhone seul ?** La page d'Apple se contredit, et je le signale tel quel :

- son résumé (« Required device sizes ») dit : au moins une capture pour l'iPhone à **écran moyen** récent ;
- son tableau dit : le **grand écran** ancien est obligatoire si le grand écran récent n'est pas fourni.

Décision proposée : fournir **les deux séries**, grand écran récent (1320 × 2868) et écran moyen récent (1206 × 2622).
Les deux lectures sont alors satisfaites, et toutes les autres tailles d'iPhone sont déduites par Apple. La console
d'Apple dira au moment du dépôt laquelle elle bloque réellement.

**iPad** : aucune capture à fournir. Le projet iPhone est bien réglé sur « iPhone seul » (vérifié dans
`elixir-appli/ios/App/App.xcodeproj/project.pbxproj` : `TARGETED_DEVICE_FAMILY = 1`).

**iPhone pliant** : rien à fournir pour un premier dépôt avant avril 2027. Mais l'outil de développement installé sur le
Mac est déjà en version 27.3 (vérifié) : **tout dépôt fait à partir d'avril 2027, mise à jour ou premier dépôt s'il a
glissé jusque-là, devra comporter ces captures**. Apple ne donne pas le jour exact d'avril. Il faudra d'abord vérifier
que le site s'affiche correctement sur l'écran intérieur, plus large (non essayé).

Règles de contenu d'Apple, lues dans ses règles de relecture (mises à jour le 16/10/2026) :

- 2.3.3 : les captures montrent **l'appli en cours d'utilisation**, pas seulement un écran de titre, la page de connexion
  ou l'écran de démarrage. Du texte ajouté par-dessus est admis.
- 2.3.7 : le nom, le sous-titre et les captures ne doivent pas porter de prix, de conditions ni de descriptions
  étrangers à leur objet ; pas de marque d'un tiers ni de nom d'une autre appli pour se faire remarquer.
- 2.3.8 : les images doivent convenir à tous les publics (classement « 4 ans et plus ») ; le nom et les icônes de
  l'appli doivent rester semblables d'un endroit à l'autre.
- 2.3.9 : il faut détenir les droits sur tout ce qui apparaît, et montrer **des comptes fictifs**, jamais les données
  d'une personne réelle.
- 2.3.10 : aucun nom, logo ou image d'une autre plateforme mobile ni d'un autre magasin d'applis (Android, Google
  Play) dans l'appli ni dans sa fiche.

### 2.2 Google Play (téléphone ; tablette facultative)

| Point | Règle lue sur la page de Google |
|---|---|
| Minimum pour publier | 2 captures, tous appareils confondus. |
| Téléphone | Entre 2 et 8 captures. JPEG ou PNG sans transparence, 8 Mo au plus, chaque côté entre 320 et 3 840 pixels. Le grand côté ne dépasse pas 2,3 fois le petit. Format conseillé : 9:16 en hauteur. |
| Pour être mis en avant par Google | Au moins 4 captures d'au moins 1 080 pixels, en 9:16 (1080 × 1920 au minimum). |
| Tablettes 7 et 10 pouces | Non exigées pour publier (le minimum de 2 captures vaut tous appareils confondus). Jusqu'à 8 par type ; Google en demande au moins 4 si l'on en fournit. Entre 1 080 et 7 680 pixels, en 9:16 ou 16:9. |
| Téléphones pliants | Non exigé pour publier. Si l'on en fournit : 3 à 8 captures, rubrique à part. |
| Bannière (« feature graphic ») | **Obligatoire.** 1024 × 500 pixels, JPEG ou PNG sans transparence. |
| Icône de la fiche | **Obligatoire.** 512 × 512 pixels, PNG 32 bits, 1 024 Ko au plus. |
| Vidéo | Facultative. Non prévue pour la première version. |
| Texte de remplacement | Conseillé pour chaque image (pour les lecteurs d'écran), 140 caractères au plus. |

Règles de contenu de Google pour les captures et la bannière :

- montrer l'appli elle-même, telle qu'on s'en sert, par des images prises dans l'appli ; ne pas montrer de main ni de
  doigt ;
- un titre ajouté ne doit pas occuper plus de **20 % de l'image** ;
- pas d'appel du type « Téléchargez », « Installez » ;
- pas de classement, de récompense, de témoignage, ni de **mention de prix ou de promotion** (« n° 1 », « meilleur »,
  « nouveau », « gratuit », « remise », « promo ») ;
- pas d'image de téléphone autour de la capture, pas de logo d'un store, pas de marque d'un tiers sans autorisation ;
- pas de contenu daté (fêtes, opération à échéance) ;
- barre du haut du téléphone nettoyée : pas de nom d'opérateur, pas de notification, batterie et réseau pleins ;
- Google demande que les **trois premières captures** montrent en priorité les écrans de l'appli.

### 2.3 Ce que nous produirons

| Série | Pour | Taille de l'image finale | Pris sur | Nombre |
|---|---|---|---|---|
| A | App Store, grand écran | 1320 × 2868 | iPhone 18 Pro Max simulé | 8 |
| B | App Store, écran moyen | 1206 × 2622 | iPhone 17 simulé | 8 |
| C | Google Play, téléphone | 1080 × 1920 | Téléphone Android simulé | 8 |
| D (plus tard) | App Store, iPhone pliant | 1398 × 2034 et 2007 × 2853 | iPhone Duo simulé | À partir d'avril 2027 |

Huit captures tiennent dans les deux plafonds (10 chez Apple, 8 chez Google). La série C ne peut pas servir à Apple, qui
refuse toute image d'une autre plateforme (règle 2.3.10). Par prudence, les séries A et B ne servent pas non plus à
Google : il demande des images prises dans l'appli telle que ses utilisateurs la verront, donc sur un téléphone Android.

Tablettes Android : **aucune capture en première version** (non exigé pour publier). Attention : rien dans le projet
Android ne réserve l'appli aux téléphones (vérifié dans `elixir-appli/android/app/src/main/AndroidManifest.xml`). Sauf
réglage contraire dans la console de Google, elle sera donc proposée aussi aux tablettes, sans capture faite pour elles.
À trancher par Elixir (section 7) ; l'effet exact sur la fiche est à revérifier le jour de la soumission.

### 2.4 Les autres visuels

| Visuel | Store | État au 22/12/2026 |
|---|---|---|
| Icône de l'appli iPhone, 1024 × 1024, sans transparence | Apple (elle voyage avec l'appli, rien à déposer à part) | Un fichier de cette taille, sans transparence, est en place dans `elixir-appli/ios/App/App/Assets.xcassets/AppIcon.appiconset/`. Dessin définitif : [À COMPLÉTER PAR ELIXIR : icône validée ou à refaire]. |
| Icône de la fiche, 512 × 512 | Google | À exporter depuis le dessin de l'icône de l'appli (`elixir-appli/visuels/icone.svg`, un carré plein), pour que la fiche et le téléphone montrent la même icône. Les fichiers de 512 × 512 du site (`elixir-commande/public/icones/`) sont ceux du site, pas ceux de l'appli : ne pas les reprendre sans comparer. Google arrondit lui-même les coins. Format demandé : PNG 32 bits ; règles de dessin de Google (page liée, non lue) à revérifier le jour de la soumission. |
| Bannière 1024 × 500 | Google | À créer. Proposition : une seule ligne, « La commande en ligne des pharmacies clientes » (44 caractères), sur un fond aux couleurs de l'appli. Deux conseils de Google à respecter : ne pas y reprendre en grand le dessin de l'icône (elle s'affiche déjà à côté), et éviter un fond noir, blanc ou gris foncé, qui se confond avec celui de Google Play ; le bleu pétrole de l'appli est très sombre, à éclaircir ou à essayer avant de valider. Rien d'important près des bords (Google les rogne selon l'affichage). Aucun produit, aucun prix, aucun téléphone. |

## 3. Prudence réglementaire : ce qu'une image publique ne doit pas montrer

### 3.1 Pourquoi

L'appli est réservée aux pharmaciens, mais **sa fiche ne l'est pas** : n'importe qui peut la lire sur l'App Store ou sur
Google Play, y compris les captures. Montrer un médicament sur une capture, avec son nom, sa boîte ou son prix remisé,
peut être regardé comme une publicité faite auprès du public. C'est une **lecture de prudence**, pas une qualification
juridique établie : la critique réglementaire du projet note que les règles du visa sont écrites pour le laboratoire
qui exploite le médicament, et que leur application à la société reste à confirmer par le pharmacien responsable.
[À COMPLÉTER PAR ELIXIR : statut réglementaire exact de la société et avis du pharmacien responsable sur ce point.]

Or, en France (page de l'ANSM « Modalités encadrant les demandes de visa de publicité pour les médicaments », mise à jour
le 26/10/2026, lue le 22/12/2026) :

- toute publicité pour un médicament est soumise à une **autorisation préalable de l'ANSM** ;
- auprès du **public**, elle n'est permise que pour les médicaments **non soumis à prescription obligatoire, dont aucune
  présentation n'est remboursable**, et dont l'autorisation de mise sur le marché ne comporte pas de restriction
  (article L. 5122-6 du code de la santé publique, cité par l'ANSM) ; deux exceptions sont prévues, pour les vaccins
  inscrits sur une liste fixée par arrêté et pour les produits de sevrage tabagique ; dans tous les cas elle exige un
  visa dit « GP » ;
- auprès des **professionnels de santé**, elle exige un visa dit « PM ».

Conséquences pour nos images :

- un médicament sur ordonnance ou un médicament remboursable n'y figure **jamais** (les deux exceptions ci-dessus ne
  nous concernent pas : nos images n'ont pas de visa) ;
- un médicament conseil non remboursé y figurerait sans visa : il n'y figure **pas non plus** ;
- un **prix réel** ou une remise réelle n'a rien à faire dans une image publique : c'est une information commerciale
  réservée aux officines clientes, que les concurrents liraient aussi. Les deux stores demandent en outre de ne pas
  faire des visuels un support d'annonce de prix ou de promotion (règle 2.3.7 d'Apple ; consignes de Google sur les
  captures et la bannière). Les prix inventés du catalogue de démonstration restent visibles dans les écrans (offre,
  panier) : c'est le contenu de l'appli, pas une annonce ; aucun prix n'est repris dans un titre.

Pour les **dispositifs médicaux** (page de l'ANSM sur la publicité des dispositifs médicaux, mise à jour le 29/05/2026,
lue le 22/12/2026) : la publicité auprès du public est interdite pour les dispositifs remboursables des classes IIb et
III ; auprès du public toujours, elle est soumise à autorisation préalable pour les produits de comblement des
dépressions cutanées et pour les autotests ; auprès des professionnels, pour une liste de dispositifs à risque
important. D'où une seconde précaution, plus large que la règle par simplicité : ni dispositif remboursable, ni
autotest dans les images.

La critique réglementaire du projet (22/12/2026, document de travail hors dépôt) arrive à la même conclusion. Elle
ajoute que la charte de l'ANSM sur la communication des produits de santé sur Internet (version de mars 2014) n'admet
la promotion par une appli de store que si l'accès est réservé aux professionnels par un code, ce qui est le cas de
l'appli, mais pas de sa fiche ; elle précise que cette charte vise les laboratoires et qu'elle ne vaut ici que par
analogie. Je n'ai pas relu moi-même cette charte, ni les articles du code sur Légifrance : **le pharmacien responsable
doit les relire avant de valider** (articles L. 5122-1, L. 5122-6 et L. 5122-9 ; seul le L. 5122-6 est cité par la
page de l'ANSM, les deux autres viennent de la critique).

### 3.2 La règle retenue

Dans toute image publique (captures, bannière, icône) et dans leurs titres :

1. **aucun médicament**, de prescription ou non, remboursable ou non ;
2. **aucun nom ni logo de laboratoire pharmaceutique** ;
3. **aucun dispositif médical remboursable, aucun autotest** ;
4. **aucun prix réel**, aucune remise réelle, aucune condition commerciale réelle ;
5. **aucune pharmacie réelle** : ni nom, ni adresse, ni numéro, ni e-mail, ni numéro de commande ou de facture réel ;
6. **aucune photo de boîte d'une vraie marque**, même de parapharmacie, sans accord écrit de la marque.

### 3.3 Le catalogue de démonstration

Le moyen le plus sûr de tenir cette règle est de ne montrer **que des produits qui n'existent pas**. La section 10 e de
la conception prévoit déjà un catalogue de démonstration « sans aucun médicament (parapharmacie, hygiène, produits
fictifs) » pour le compte remis aux relecteurs. Les captures doivent utiliser **ce même catalogue**, pour que la fiche
montre ce que le relecteur verra.

Proposition de contenu, à écrire puis à faire valider :

| Rubrique de démonstration | Exemples de produits fictifs |
|---|---|
| Hygiène et soin | Gel lavant surgras 400 ml · Crème mains réparatrice 75 ml · Baume lèvres 4 g · Shampooing doux 200 ml |
| Bébé et maman | Lingettes bébé, paquet de 72 · Liniment 500 ml · Crème de change 100 ml |
| Solaire | Lait solaire SPF 50, 200 ml · Stick solaire SPF 50 |
| Petit matériel de l'officine | Pansements assortis, boîte de 20 · Thermomètre frontal sans contact |

Précautions sur ce jeu :

- **marque inventée**, la même pour tous les produits, vérifiée comme n'appartenant à personne :
  [À COMPLÉTER PAR ELIXIR : nom de la marque fictive, après vérification qu'elle n'est pas déposée] ;
- **pas de photo** : le site dessine lui-même une boîte neutre quand un produit n'a pas de photo
  (`elixir-commande/src/components/accueil/Boite.jsx`), ce qui suffit ;
- **prix inventés et ronds**, sans rapport avec le tarif de la société ;
- **codes inventés** : ni code CIP réel, ni code-barres d'un produit existant ; les codes-barres commençant par 2 sont
  réservés à un usage interne et ne désignent aucun produit du commerce (à confirmer au moment d'écrire le jeu) ;
- **aucune allégation de santé** dans les libellés (pas de « soulage », « traite », « prévient ») ;
- les deux produits de la rubrique « Petit matériel » sont des dispositifs : à garder seulement si le pharmacien
  responsable le confirme ; dans le doute, les retirer ;
- **officine fictive**, sans adresse, au nom neutre et visiblement inventé, par exemple « PHARMACIE EXEMPLE ». Ce nom
  s'affiche sur l'accueil (« Bonjour ») : il ne doit donc contenir ni « démonstration » ni « essai » (section 3.4), ni
  être celui d'une officine existante. [À COMPLÉTER PAR ELIXIR : nom retenu, après vérification qu'aucune pharmacie
  réelle ne le porte.] Commandes, factures et bons d'exemple avec des numéros visiblement inventés.

### 3.4 À ne jamais laisser apparaître, quel que soit l'écran

- La **liste des rubriques du vrai catalogue**. Elle contient des intitulés tels que « Mounjaro / Wegovy », « Médicaments
  chers », « Génériques & médicaments courants », « Commande labo sur justificatif » et des noms de laboratoires
  (vérifié dans `elixir-commande/src/App.jsx`, tableau des rubriques). Elle se voit dans le menu qui s'ouvre sur le côté
  et dans les « Accès rapides » de l'accueil : ne pas ouvrir ce menu, et vérifier les « Accès rapides ».
- Tout ce qui touche à une **ordonnance** ou à un patient (dépôt de justificatif).
- L'**assistant**, masqué dans l'appli en première version, et tout ce qui évoque l'administration.
- Les **commandes groupées** portant le nom d'un tiers, et la rubrique « Péremption courte » (prix barrés).
- Un **compte à rebours** ou une offre « jusqu'au… » : image vite périmée.
- Toute mention d'essai : « Aperçu », « banc d'essai », « Démonstration », « essai », message d'erreur, écran de
  chargement. Apple n'admet pas sur l'App Store une appli qui se présente comme une démonstration (règle 2.2).
- Sur les images pour Apple : le mot « Android » ; sur toutes : un logo de store.
- Dans les titres : « promo », « remise », « prix », « gratuit », « nouveau », « meilleur », « n° 1 », « Téléchargez »
  (mots écartés par Google). Par prudence, éviter aussi « offre », qui n'est pas dans la liste de Google mais dit la
  même chose.

## 4. Les huit captures, dans l'ordre

Chaque capture est prise en hauteur, appli connectée avec l'officine fictive. Le titre s'affiche au-dessus de l'écran ;
le nombre de caractères est indiqué entre parenthèses. La limite de 40 est la nôtre, pour que le titre reste lisible
sur une ou deux lignes : ni Apple ni Google n'en fixent pour un texte dessiné dans l'image. Le texte de remplacement est
celui que Google propose de saisir pour les lecteurs d'écran (limite de Google : 140). Tous les comptes ont été refaits
par une commande.

Les trois premières, celles que Google demande de consacrer aux écrans de l'appli, sont l'accueil, la recherche et le
lecteur de code-barres. Si le lecteur de code-barres n'est pas prêt, les captures suivantes remontent d'un rang.

### Capture 1 — L'accueil

- **Écran** : page d'accueil après connexion (`elixir-commande/src/components/accueil/Accueil.jsx`) : le « Bonjour », la
  prochaine livraison, les produits mis en avant, les accès rapides.
- **Titre** : « La commande de l'officine, en poche » (35)
- **Texte de remplacement** : « Écran d'accueil : prochaine livraison, produits mis en avant et accès rapides aux
  rubriques du catalogue. » (105)
- **À ne pas montrer** : la tête de gondole réelle « Les plus commandés par vos confrères » (on y trouve des
  médicaments), une mise en avant de laboratoire, les « Offres du moment » avec leur date de fin, les « Accès rapides »
  du vrai catalogue, la carte d'invitation aux notifications.

### Capture 2 — La recherche

- **Écran** : le champ de recherche de l'en-tête, « Produit, CIP ou laboratoire… », avec quelques résultats
  (`src/App.jsx` pour le champ, `src/components/OrderEntry.jsx` pour les résultats).
- **Titre** : « Recherche par nom, CIP ou laboratoire » (37)
- **Texte de remplacement** : « Recherche d'un produit par son nom, avec la liste des résultats, le stock et le
  bouton d'ajout au panier. » (105)
- **À ne pas montrer** : un nom de médicament tapé dans le champ, un vrai code CIP, un nom de laboratoire réel. Taper un
  mot neutre : « crème », « gel », « bébé ». Clavier fermé au moment de la capture.

### Capture 3 — Le lecteur de code-barres

- **Écran** : la recherche avec son bouton de lecture (un rond portant une icône, à droite du champ, sans le mot
  « Scanner »), puis le produit retrouvé : le code lu s'inscrit dans le champ et la liste des résultats s'affiche.
  Bouton et lecture sont prévus à la section 10 d de la conception.
- **Titre** : « La boîte scannée, le produit trouvé » (35)
- **Texte de remplacement** : « Bouton de lecture du code-barres dans la recherche et produit retrouvé après lecture
  du code de la boîte. » (105)
- **À ne pas montrer** : une vraie boîte de médicament dans le viseur, un vrai code Datamatrix (il contient un numéro de
  lot et une date de péremption), une main. Le code affiché dans le champ est celui, inventé, d'un produit du catalogue
  de démonstration.
- **Dépend de** : le lot 5. Au 22/12/2026 le lecteur est installé dans la coquille (`elixir-appli/package.json`) et le
  bouton est **en cours d'écriture** dans le site (`src/components/natif/BoutonScanner.jsx`, `src/natif/scanner.js`) :
  rien n'est enregistré dans l'historique du dépôt, rien n'est en ligne, rien n'a été essayé sur un téléphone. Le
  téléphone simulé d'Apple n'a, à ma connaissance, pas d'appareil photo (non vérifié) : la capture montrera donc le
  bouton et le résultat, pas le viseur.

### Capture 4 — Une offre du catalogue

- **Écran** : une rubrique d'offre ouverte (menu promotionnel du site : `src/App.jsx`, rubriques « promo_… », avec la
  jauge des paliers `src/components/JaugePaliers.jsx`) : liste de produits, quantités, paliers.
- **Titre** : « Les paliers de quantité en un coup d'œil » (40). Variantes : « Le catalogue réservé à votre officine »
  (37) ; « Une offre détaillée, palier par palier » (38), qui contient le mot « offre », écarté par prudence en
  section 3.4.
- **Texte de remplacement** : « Rubrique d'offre du catalogue : liste des produits, quantités par palier et ajout au
  panier. » (92)
- **À ne pas montrer** : une offre réelle, un nom de laboratoire, un compte à rebours, une date de fin, un produit
  contingenté, un pourcentage de remise réel. Seule la rubrique de démonstration « Hygiène et soin », prix inventés.

### Capture 5 — Le panier

- **Écran** : le panier ouvert (`src/App.jsx`, panneau « Panier ») : trois ou quatre lignes, le total, la date de
  livraison, le bouton « Envoyer la commande ».
- **Titre** : « Le panier et la date de livraison » (33)
- **Texte de remplacement** : « Panier de l'officine : lignes de commande, total hors taxes, date de livraison et
  bouton d'envoi. » (97)
- **À ne pas montrer** : le bloc de justificatif (ordonnance), un message de contingentement ou de rupture, le bouton
  « Imprimer », un total qui ressemblerait à une vraie commande. Ne pas appuyer sur « Envoyer ».

### Capture 6 — Le suivi des commandes et les documents

- **Écran** : « Mes commandes », une commande dépliée (`src/components/MyOrdersPanel.jsx` et
  `src/components/MesCommandesToutes.jsx`) : étapes, lignes servies, boutons « Bons de livraison » et « Facture ».
- **Titre** : « Commandes, factures et bons de livraison » (40)
- **Texte de remplacement** : « Suivi d'une commande : étapes de préparation, lignes servies, facture et bons de
  livraison à ouvrir. » (100)
- **À ne pas montrer** : une référence, une facture ou un montant réels (le bouton « Facture » affiche le numéro de la
  facture : il doit être inventé) ; le lien « Accès API » ; les boutons qui ouvrent l'assistant (« Réclamation »,
  « Demander un retour », « Une question ») ; un avoir ou une ligne « Non servi » (image négative). Ne pas montrer
  l'intérieur d'une facture.

### Capture 7 — Les notifications

- **Écran** : le panneau « Notifications » (`src/notifications/Notifications.jsx`) avec ses quatre interrupteurs :
  « Retour en stock », « Mes commandes et réclamations », « Informations Elixir », « Offres et nouveautés ».
- **Titre** : « Averti dès le retour en stock » (29)
- **Texte de remplacement** : « Réglage des notifications : retour en stock, commandes, informations et offres,
  activables une à une. » (101)
- **À ne pas montrer** : le guide « ajouter à l'écran d'accueil », le code QR « sur votre téléphone », la mention d'un
  navigateur ou d'Android, la liste des appareils avec un nom d'appareil réel, un exemple de notification nommant un
  médicament.
- **Dépend de** : le lot 4. Au 22/12/2026 le parcours de l'appli est **en cours d'écriture** dans la copie de travail
  (`src/natif/notifications-natif.js` et le panneau lui-même), mais rien n'est enregistré dans l'historique du dépôt,
  rien n'est en ligne et rien n'a été essayé sur un téléphone. Dans l'appli, la liste des appareils affiche « Cet
  appareil » ou « Téléphone de la pharmacie », pas le nom du téléphone.

### Capture 8 — Favoris, retours en stock, produits à renouveler

- **Écran** : le bloc « Pour mon officine » de l'accueil (`src/components/accueil/MonOfficine.jsx`), onglets « À
  renouveler », « De retour en stock », « Favoris » ; le bouton « M'avertir du retour » vient de
  `src/components/AlerteRetour.jsx`.
- **Titre** : « Favoris et produits à renouveler » (32)
- **Texte de remplacement** : « Espace de l'officine : produits à renouveler, produits de retour en stock et
  favoris. » (85)
- **À ne pas montrer** : les habitudes de commande d'une vraie pharmacie, un médicament en rupture nationale, un onglet
  vide.

### Captures écartées

- **La page de connexion** : Apple ne veut pas d'une fiche qui ne montre qu'elle (règle 2.3.3), et elle ne dit rien de
  l'appli.
- **L'assistant** : masqué dans l'appli en première version.
- **Une facture ouverte, une ordonnance, l'administration** : jamais.

## 5. Comment les produire sans aucune donnée réelle

### 5.1 État des lieux au 22/12/2026 : ce qui manque

Le site possède un **banc d'essai local** (`npm run dev` dans `elixir-commande`), qui répond lui-même à la place du
serveur : aucune commande, aucun e-mail, aucun contact avec la production. C'est le bon outil. Mais **en l'état il ne
doit pas servir aux captures**, pour trois raisons vérifiées dans le code :

1. son catalogue vient d'un dossier de données figées, tenu hors du dépôt, que ses propres commentaires décrivent comme
   des données réelles de production (`scripts/banc/commun.mjs`) : ce sont les vrais produits et les vrais prix ;
2. son accueil d'exemple nomme de vrais médicaments de prescription (`src/dev/reponses-fictives.js`) ;
3. ses commandes d'exemple de « Mes commandes » nomment aussi de vrais médicaments
   (`scripts/banc/mes-commandes-banc.mjs`).

Avant toute capture, il faut donc, dans cet ordre :

| Préalable | Où | État |
|---|---|---|
| Écrire le catalogue de démonstration (section 3.3) : produits, rubriques, officine, commandes, un PDF d'exemple | Lot 7 de la conception | À faire, après accord de la présidente |
| Permettre au banc d'essai de servir ce jeu **à la place** de ses données figées et de ses exemples | Banc d'essai du site | À faire (petit développement) |
| Bouton de lecture du code-barres | Lot 5 | En cours d'écriture, pas en ligne, pas essayé sur un téléphone |
| Notifications de l'appli dans le panneau | Lot 4 | En cours d'écriture, pas en ligne, pas essayé sur un téléphone |
| Mode « appli » du site (assistant, impression, guides d'installation et lien « Accès API » masqués) | Lot 2 | En cours d'écriture ; à contrôler écran par écran avant de capturer |
| Coquille qui se lance dans les deux téléphones simulés | Lot 1 | Projets présents ; lancement non essayé par moi |

Le jeu de démonstration, entièrement fictif, peut vivre dans le dépôt public. Le dossier des données figées, lui, ne
doit jamais y entrer ni servir à une image.

### 5.2 Les téléphones simulés déjà installés sur le Mac

Constaté le 22/12/2026 :

- **iPhone** (outil de développement d'Apple, version 27.3) : iPhone 18 Pro Max, iPhone 18 Pro, iPhone 17, iPhone Air,
  iPhone 17e, iPhone Duo. Une capture de l'iPhone 17 simulé mesure bien **1206 × 2622** (essayé). Celle de l'iPhone 18
  Pro Max devrait mesurer 1320 × 2868 : à contrôler à la première capture.
- **Android** : un téléphone simulé nommé `elixir-test` (modèle Pixel 7, écran de **1080 × 2400**, Android 16). Cette
  taille respecte la limite de Google (2400 ÷ 1080 = 2,22, sous 2,3) mais n'est pas en 9:16 : l'image finale de
  1080 × 1920 se compose à l'étape 5.4.

### 5.3 Pas à pas (pour la personne qui produit les captures)

Les commandes ci-dessous sont lues dans les outils installés ; **je ne les ai pas lancées**, ce document étant rédigé en
lecture seule. Elles sont à essayer une première fois sans enjeu.

1. **Démarrer le banc d'essai** avec le jeu de démonstration, dans `elixir-commande` : `npm run dev`. Le site local
   répond sur l'ordinateur, à l'adresse que la commande affiche (en général `http://localhost:5173`).
2. **Lancer la coquille dans l'iPhone simulé, branchée sur le banc** et non sur le site en ligne, depuis `elixir-appli` :
   `npx cap run ios --target-name "iPhone 18 Pro Max" --url http://localhost:5173`.
   L'option `--url` remplace l'adresse du site le temps de l'essai et la rétablit quand on arrête par Ctrl+C. La coquille
   s'annonce au site comme l'appli (vérifié dans sa configuration) : une fois les lots 2, 4 et 5 terminés, les écrans
   seront donc ceux de l'appli (assistant masqué, bouton de lecture du code-barres…).
3. **Nettoyer la barre du haut** :
   `xcrun simctl status_bar booted override --time "9:41" --dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100`
4. **Se connecter** avec l'officine fictive. Sur le banc, aucune vérification réelle n'a lieu et aucun e-mail ne part.
5. **Afficher chaque écran** de la section 4, clavier fermé, sans fenêtre de permission du système, puis capturer :
   `xcrun simctl io booted screenshot --type=png 01-accueil.png`
   Le mot `booted` désigne l'iPhone simulé en marche : n'en laisser qu'un seul démarré, ou le remplacer par le nom de
   l'appareil, ici et à l'étape 3.
6. **Recommencer** avec `--target-name "iPhone 17"` pour la série B.
7. **Android** : démarrer le téléphone simulé `elixir-test`, puis depuis `elixir-appli` :
   `npx cap run android --forwardPorts 5173:5173 --url http://localhost:5173` (choisir `elixir-test` dans la liste).
   Barre du haut en mode démonstration d'Android (heure fixe, batterie pleine, aucune notification), puis capture :
   `adb exec-out screencap -p > 01-accueil.png`. Les outils Android du Mac sont dans
   `/opt/homebrew/share/android-commandlinetools/` (`emulator/` et `platform-tools/`).
8. **Arrêter par Ctrl+C**, puis vérifier que rien n'a changé dans la coquille : `npm run verifie` doit passer (ce
   contrôle compare l'adresse du site dans les copies iPhone et Android de la configuration, celles que l'option
   `--url` modifie). `git status` ne doit montrer aucune modification dans `elixir-appli` ; ce second contrôle ne vaut
   qu'une fois la coquille enregistrée dans l'historique du dépôt, ce qui n'est pas encore le cas. **Aucune appli
   destinée aux stores ne doit être construite tant que l'adresse locale n'a pas disparu de la configuration.**

Pour les notifications (capture 7), l'iPhone simulé peut recevoir une notification d'essai sans aucun serveur
(`xcrun simctl push`). Ce n'est utile que si l'on veut montrer une notification affichée ; le panneau de réglage suffit.

### 5.4 Mise en page de l'image finale

- Une image par capture et par série, à la taille exacte du tableau 2.3.
- En haut, le **titre** sur une ou deux lignes, dans la police des titres du site (Poppins), en clair sur le fond pétrole
  de l'appli (`#0f2d3d`). Le bandeau de titre ne dépasse pas **20 % de la hauteur** (384 pixels sur 1920 ; 524 sur
  2622 ; 573 sur 2868). Cette limite est celle de Google ; nous l'appliquons aussi aux séries d'Apple.
- Dessous, la capture entière, réduite sans déformation, coins arrondis. **Pas de dessin de téléphone autour.**
- Aucun autre texte, aucun logo de store, aucune pastille « nouveau ».
- Exporter en **JPEG**, ou en PNG **sans transparence**. Les captures de l'iPhone simulé contiennent une couche de
  transparence (constaté) : un export JPEG la supprime, par exemple `sips -s format jpeg capture.png --out capture.jpg`.
- Noms proposés, dans `elixir-appli/stores/captures/` : `apple-grand-01-accueil.jpg`, `apple-moyen-01-accueil.jpg`,
  `google-01-accueil.jpg`, et ainsi de suite.

## 6. Contrôles avant dépôt

À cocher image par image, par une personne qui n'a pas fait les captures, puis par le pharmacien responsable :

- [ ] Taille exacte, vérifiée par `sips -g pixelWidth -g pixelHeight -g hasAlpha <fichier>` ; transparence absente.
- [ ] Aucun médicament, aucun laboratoire, aucun dispositif remboursable, aucun autotest, nulle part dans l'image.
- [ ] Aucun prix réel, aucune remise réelle. Aucune pharmacie réelle, aucun numéro réel.
- [ ] Aucune rubrique du vrai catalogue visible (menu de côté fermé, « Accès rapides » de démonstration).
- [ ] Aucune mention « Aperçu », « banc d'essai », « Démonstration », « essai », y compris dans le nom de l'officine ;
      aucune erreur, aucun chargement en cours.
- [ ] Barre du haut propre ; clavier fermé ; aucune fenêtre du système.
- [ ] Séries Apple : aucune mention d'Android. Série Google : aucune mention d'Apple.
- [ ] Titre de 40 caractères au plus, sans mot écarté en section 3.4, bandeau sous 20 % de la hauteur.
- [ ] Icône de la fiche Google identique à l'icône de l'appli installée.
- [ ] Les écrans montrés existent bien dans la version déposée, et le compte remis aux relecteurs montre la même chose.
- [ ] Validation écrite du pharmacien responsable, datée, conservée avec le dossier de l'appli :
      [À COMPLÉTER PAR ELIXIR : nom du pharmacien responsable et date de validation].

## 7. Points à valider ou à compléter par Elixir

1. **La règle de la section 3.2** (aucun médicament, aucun laboratoire, aucun prix réel dans une image publique), par le
   pharmacien responsable, après relecture des articles L. 5122-1, L. 5122-6 et L. 5122-9 sur Légifrance.
2. **Le catalogue de démonstration** : liste des produits fictifs, et maintien ou retrait des deux dispositifs
   (pansements, thermomètre). [À COMPLÉTER PAR ELIXIR : nom de la marque fictive, vérifiée comme libre.]
3. **Ce que voit le relecteur.** La section 10 e de la conception donne au compte de démonstration ce seul catalogue. La
   critique « Apple » et la critique « Google » recommandaient au contraire de lui montrer les mêmes rubriques qu'aux
   pharmacies, pour ne rien cacher à la relecture. La section 10 prévaut ; les captures suivent donc le catalogue de démonstration. À confirmer,
   car les notes de relecture devront l'expliquer.
4. **Les huit titres** de la section 4, et le choix du titre de la capture 4 (avec ou sans le mot « offre »).
5. **La bannière Google** : la phrase « La commande en ligne des pharmacies clientes » et le dessin.
6. **L'icône** : dessin actuel conservé ou refait. [À COMPLÉTER PAR ELIXIR.]
7. **La langue** : fiche en français seulement, ou aussi en anglais (il faudrait alors traduire les titres et refaire les
   images). [À COMPLÉTER PAR ELIXIR.]
8. **iPhone pliant** : rien pour un dépôt avant avril 2027 ; série D à prévoir pour tout dépôt à partir d'avril 2027.
   **Tablettes Android** : le projet ne les écarte pas. Soit les écarter dans la console de Google, soit accepter que
   l'appli leur soit proposée sans capture faite pour elles, soit prévoir une série pour tablette.
   [À COMPLÉTER PAR ELIXIR.]
9. **L'ordre des captures** si le lecteur de code-barres ou les notifications ne sont pas prêts au moment du dépôt :
   déposer six captures plutôt que d'attendre, ou attendre les huit.
10. **Qui produit les images, et qui les contrôle** (deux personnes différentes). [À COMPLÉTER PAR ELIXIR.]
11. **Le nom de l'officine fictive** (section 3.3), sans le mot « démonstration ».
12. **Le bandeau du compte des relecteurs.** La section 10 e de la conception lui donne un bandeau permanent
    « Démonstration : aucune commande n'est transmise ». Les captures, prises sur le banc d'essai, ne le montrent pas :
    elles représentent l'appli telle qu'une pharmacie cliente la voit. À dire dans les notes de relecture.
13. **Le statut réglementaire de la société** au regard des règles de publicité (section 3.1), qui fonde toute la règle
    de prudence. [À COMPLÉTER PAR ELIXIR.]

## 8. Ce que je n'ai pas pu vérifier

- **Les commandes de la section 5.3** : leurs options existent bien dans les outils installés (relu à la
  contre-vérification), mais elles n'ont pas été lancées, sauf la capture d'un iPhone 17 simulé. En particulier, personne
  n'a vérifié que l'iPhone simulé accepte d'afficher le site local, ni que la coquille se construit sur ce Mac.
- **La taille d'une capture de l'iPhone 18 Pro Max simulé** (1320 × 2868 attendu) : seul l'iPhone 17 a été mesuré.
- **L'absence d'appareil photo dans l'iPhone simulé**, et la possibilité de montrer le viseur du lecteur de
  code-barres sur le téléphone Android simulé.
- **L'affichage du site sur l'écran intérieur de l'iPhone pliant.**
- **Laquelle des deux tailles d'iPhone la console d'Apple bloque réellement** : la page d'Apple se contredit (section
  2.1). Je n'ai pas accès à la console.
- **Si l'iPhone pliant exige des captures de ses deux écrans ou d'un seul**, et le jour exact d'avril 2027.
- **Ce que Google affiche sur une tablette** quand la fiche n'a que des captures de téléphone.
- **Les spécifications de dessin de l'icône Google** (page liée, non lue) et la limite de poids des images côté Apple.
- **Les textes de loi sur Légifrance** (articles du code de la santé publique) et la **charte de l'ANSM sur Internet** :
  je m'appuie sur les deux pages de l'ANSM citées ci-dessous et sur la critique réglementaire du projet.
- **L'application de ces règles de publicité à la société elle-même** : lecture de prudence, non tranchée.
- **La règle exacte des codes-barres « à usage interne » commençant par 2**, citée de mémoire.
- **Le rendu réel des écrans sur téléphone** : je les ai repérés dans le code sans lancer le site, le banc d'essai
  actuel reposant sur un dossier de données réelles que je n'ai pas ouvert.
- Toutes les règles d'Apple et de Google de la section 2 sont **à revérifier le jour de la soumission**.

## 9. Sources (consultées le 22/12/2026)

- Apple, « Screenshot specifications » (page sans date de mise à jour) :
  https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications
- Apple, « App Review Guidelines », règles 2.2, 2.3.3, 2.3.7, 2.3.8, 2.3.9 et 2.3.10 (mises à jour le 16/10/2026) :
  https://developer.apple.com/app-store/review/guidelines/
- Google, « Add preview assets to showcase your app » (page sans date de mise à jour) :
  https://support.google.com/googleplay/android-developer/answer/9866151?hl=en
- ANSM, « Modalités encadrant les demandes de visa de publicité pour les médicaments (GP/PM) » (mise à jour le
  26/10/2026) :
  https://ansm.sante.fr/vos-demarches/industriel/modalites-encadrant-les-demandes-de-visa-de-publicite-pour-les-medicaments-gp-pm
- ANSM, « Modalités encadrant les demandes d'autorisation de publicité pour les dispositifs médicaux (DM/DMDIV) » (mise
  à jour le 29/05/2026) :
  https://ansm.sante.fr/vos-demarches/industriel/modalites-encadrant-les-demandes-dautorisation-de-publicite-pour-les-dispositifs-medicaux-dm-dmdiv
- Dans le dépôt : `elixir-commande/docs/appli-stores.md` (sections 5 et 10), `elixir-commande/src/` (écrans cités en
  section 4), `elixir-commande/scripts/banc/` et `elixir-commande/src/dev/` (banc d'essai), `elixir-appli/` (coquille).
