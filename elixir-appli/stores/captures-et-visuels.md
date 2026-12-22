# Captures d'écran et visuels des fiches — appli « Elixir Pharma »

> Document destiné à la présidente de la société et au pharmacien responsable. Il décrit les images à fournir à l'App
> Store et à Google Play pour l'appli « Elixir Pharma » (identifiant `fr.elixirpharma.commande`), réservée aux pharmacies
> clientes : tailles exigées, nombre, contenu de chaque capture, et surtout ce qu'il ne faut pas y montrer.
> Rédigé le 22/12/2026 à partir de la conception (`elixir-commande/docs/appli-stores.md`), des critiques, du code du
> dépôt et des pages officielles d'Apple, de Google et de l'ANSM consultées ce jour-là.
> **Mis à jour le 22/12/2026 au soir** : le compte de relecture et son catalogue de démonstration sont écrits. Leur
> description fait foi dans `elixir-commande/docs/compte-demonstration.md`, qui remplace la section 10 e de la
> conception. Les écrans et les libellés cités ici ont été relus dans le code ; aucun n'a été affiché.
> **Décisions de la présidente du 22/12/2026 au soir**, reportées ici : appli pour les 18 ans et plus sur les deux
> stores (section 2.1), numéro d'autorisation validé (section 3.1). Elles ne changent ni les huit captures, ni leurs
> titres, ni leurs textes de remplacement.
> **Réponse de la présidente du 22/12/2026 au soir**, reportée ici : « Fiches validées par le pharmacien
> responsable ». Lecture retenue par l'équipe technique : la validation des 40 produits d'exemple est déclarée faite
> le 22/12/2026 ; sa trace écrite et datée reste à joindre au dossier (sections 1, 3.3, 5.1 et 7). Aucun autre point
> à valider n'est levé par cette phrase.
>
> **Ce dépôt est public.** Ce document ne contient aucun secret, aucun code d'accès, aucun chiffre d'activité.
> Les images produites ne doivent contenir aucune donnée réelle : ni pharmacie, ni commande, ni prix, ni médicament.
>
> « [À COMPLÉTER PAR ELIXIR : …] » signale ce que ni le code ni les documents ne permettent d'établir.
> « [À VALIDER PAR ELIXIR : …] » signale une décision ou une vérification qui revient à Elixir. « À revérifier le
> jour de la soumission » signale une règle des stores qui peut changer d'ici là, ou que je n'ai pas pu relire en entier.

## 1. L'essentiel

1. Une fiche de store est **visible de tout le monde**, pas seulement des pharmaciens. Ses images relèvent donc de la
   prudence qui s'applique à la communication auprès du public (section 3).
2. Règle retenue : **aucun médicament, aucun nom de laboratoire pharmaceutique, aucun prix réel, aucune pharmacie
   réelle** dans une image publique. Les captures montrent le **catalogue de démonstration** du compte de relecture :
   40 produits inventés, sous une marque inventée, « Exemple & Cie » (section 3.3).
3. Il faut **huit captures**, les mêmes écrans pour les deux stores, prises séparément sur un iPhone simulé et sur un
   téléphone Android simulé (section 4).
4. Trois séries d'images : iPhone grand écran (1320 × 2868), iPhone écran moyen (1206 × 2622), téléphone Android
   (1080 × 1920). Aucune capture d'iPad n'est exigée, puisque la première version est pour iPhone seul.
5. Google exige en plus une **bannière** de 1024 × 500 et une **icône** de 512 × 512 (section 2.4).
6. **Ce qui est prêt** : le catalogue de démonstration, le lecteur de code-barres et les notifications de l'appli
   sont écrits et enregistrés dans le dépôt. Le banc d'essai local sait ouvrir le compte de relecture (section 5).
   **Ce qui ne l'est pas** : rien n'est en ligne, aucune capture n'est produite, rien n'a été essayé sur un vrai
   téléphone. Et, d'après le code, la capture des notifications (capture 7) ne peut pas être produite sur le banc avec
   le compte de relecture (section 4).
7. **Une question reste ouverte, et elle passe avant toute capture.** Le compte de relecture affiche en permanence, en
   haut de chaque écran, le bandeau « Compte de relecture — aucune commande n'est transmise ». Elixir doit choisir :
   des captures **avec** ce bandeau, ou une **variante technique, à écrire**, qui l'ôte pour les captures. Cette fiche
   ne tranche pas (section 7, point 12).
8. La liste des 40 produits : validation par le pharmacien responsable déclarée faite le 22/12/2026 (lecture, par
   l'équipe technique, de la réponse de la présidente) ; la trace écrite et datée reste à joindre au dossier
   (section 3.3). Le pharmacien responsable valide ensuite par écrit les huit captures, la bannière et les titres,
   avant tout dépôt.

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
  l'appli doivent rester semblables d'un endroit à l'autre. Décidé par la présidente le 22/12/2026 : 18 ans et plus
  sur les deux stores. Chez Apple, le questionnaire donne 13 ans et plus et la société relève elle-même la
  classification à 18 ans et plus (voir `fiche-app-store.md`). Chez Google, le public visé déclaré est « 18 ans et
  plus » seul (voir `fiche-google-play.md`). Cela ne change rien aux images : cette règle porte sur les visuels de
  la fiche, pas sur la classification de l'appli ; ils restent « tous publics » (à revérifier le jour de la
  soumission, comme toute cette section).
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
La société est un grossiste-répartiteur pharmaceutique, titulaire de l'autorisation d'établissement pharmaceutique
n° 2024_192_5 (ANSM), d'après les mentions légales de www.elixirpharma.fr. Numéro validé par la présidente le
22/12/2026 ; l'avis demandé ci-dessous, lui, reste à donner.
[À VALIDER PAR ELIXIR : avis écrit du pharmacien responsable sur l'application de ces règles de publicité à la société.]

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

Le moyen le plus sûr de tenir cette règle est de ne montrer **que des produits qui n'existent pas**. Ce catalogue est
écrit : c'est celui du **compte de relecture** remis à Apple et à Google (`elixir-commande/src/demo/jeu.js`, décrit dans
`elixir-commande/docs/compte-demonstration.md`). Les captures utilisent **ce même catalogue**, pour que la fiche
montre ce que le relecteur verra.

Il contient 40 produits inventés, 8 par rayon, tous sous la marque inventée « Exemple & Cie » :

| Rayon | Exemples de produits (noms inventés) |
|---|---|
| Atelier toilette (le seul rayon à paliers de quantité) | Savon Nuage de papier · Gel de douche Ruban bleu · Shampooing Confetti · Crème pour les mains Origami |
| Carnet du visage | Crème pour le visage Carnet carré · Lait démaquillant Papier lune · Gel pour le visage Ruban violet |
| Coin des petits | Cape de bain Petit pli · Brosse à cheveux Petit pompon · Bavoir Petit dessin |
| Rituel du sourire | Brosse à dents Chevron bleu · Gobelet Virgule verte · Étui à brosse à dents Petit tube |
| Objets du quotidien | Trousse de toilette Grand pli · Miroir de poche Petit cercle · Porte-savon Carré creux |

À l'écran, chaque produit s'écrit avec la marque devant : « Exemple & Cie — Savon Nuage de papier ».

Ce que le code établit :

- **aucun médicament, aucun dispositif médical, aucun vrai produit, aucun vrai prix**. Par prudence, le jeu ne contient
  ni dentifrice, ni produit appliqué sur la peau d'un enfant ;
- **une seule marque inventée** pour tous les produits ;
- **pas de photo** : le site dessine lui-même une boîte neutre quand un produit n'a pas de photo
  (`elixir-commande/src/components/accueil/Boite.jsx`) ;
- **prix inventés et ronds** (6, 8, 10 ou 12 €), sans rapport avec le tarif de la société ;
- **codes inventés** : des codes-barres à 13 chiffres commençant par 2, aucun code CIP réel. Les codes commençant par 2
  sont réservés à un usage interne et ne désignent aucun produit du commerce (règle citée de mémoire, section 8) ;
- **aucune allégation de santé** dans les libellés : un contrôle automatique refuse une liste de mots (« soulage »,
  « traitement », « comprimé »…) et tout nom de rubrique du vrai catalogue
  (`elixir-commande/scripts/test-demo-catalogue.mjs`) ;
- **officine fictive** : « Pharmacie de démonstration », sans adresse (« Ville d'exemple »), identifiant « DEMO01 ».
  Ce nom s'affiche sur l'accueil, après « Bonjour » ;
- **huit commandes d'exemple**, numérotées DEMO-001 à DEMO-008, à des dates toujours récentes ;
- **un seul document** : les bons de livraison, en PDF marqué « SPÉCIMEN ». Il n'y a **pas de facture** dans le jeu ;
- **quatre produits en rupture**, un par rayon sauf « Atelier toilette » : Crème pour le visage Carnet carré,
  Serviette Mini nuage, Gobelet Virgule verte, Miroir de poche Petit cercle. Ils permettent de montrer « M'avertir du
  retour » ; ils sont à éviter sur les autres captures.

Ce qui reste à faire sur ce jeu :

- Validation de la liste des 40 produits par le pharmacien responsable (aucun médicament, aucune allégation).
  Réponse de la présidente le 22/12/2026 au soir : « Fiches validées par le pharmacien responsable ». Lecture
  retenue par l'équipe technique : cette validation est déclarée faite le 22/12/2026. Cette fiche la demandait par
  écrit, et aucun écrit n'est encore au dossier.
  [À COMPLÉTER PAR ELIXIR : trace écrite et datée de la validation des 40 produits par le pharmacien responsable, à
  joindre au dossier de l'appli.]
- [À VALIDER PAR ELIXIR : vérifier que la marque « Exemple & Cie » n'appartient à personne, et qu'aucune pharmacie
  réelle ne porte le nom « Pharmacie de démonstration ». Vérification non faite.]

### 3.4 À ne jamais laisser apparaître, quel que soit l'écran

- La **liste des rubriques du vrai catalogue**. Elle contient des intitulés tels que « Mounjaro / Wegovy », « Médicaments
  chers », « Génériques & médicaments courants », « Commande labo sur justificatif » et des noms de laboratoires
  (vérifié dans `elixir-commande/src/App.jsx`, tableau des rubriques). Dans le compte de relecture, une liste fermée ne
  garde que les cinq rayons de démonstration, l'accueil et la saisie. D'après le code (non vu à l'écran) : le menu de
  côté ne liste, comme rubriques, que l'accueil, ces cinq rayons et « Saisie de commande » ; les « Accès rapides » de l'accueil ne
  listent que « Saisie de commande » et « Mes commandes » ; les cinq rayons se trouvent plus haut sur l'accueil, en
  mises en avant ou sous le titre « Offres du moment ». À contrôler à l'œil à chaque capture.
- Tout ce qui touche à une **ordonnance** ou à un patient (dépôt de justificatif). Masqué dans le compte de relecture.
- L'**assistant**, masqué dans l'appli en première version, et tout ce qui évoque l'administration.
- Les **commandes groupées** portant le nom d'un tiers, et la rubrique « Péremption courte » (prix barrés). Masquées
  dans le compte de relecture.
- Un **compte à rebours** d'offre ou une offre « jusqu'au… » : image vite périmée. Le jeu n'en contient pas. À ne pas
  confondre avec le bandeau « Prochaine livraison » de l'accueil : il affiche toujours un jour, une heure limite et
  un délai (« Encore 3 h 12 min », par exemple). C'est le contenu normal de l'écran ; la capture 1 le montre.
- Les mots « banc d'essai », un message d'erreur, un écran de chargement.
- Sur les images pour Apple : le mot « Android » ; sur toutes : un logo de store.
- Dans les titres : « promo », « remise », « prix », « gratuit », « nouveau », « meilleur », « n° 1 », « Téléchargez »
  (mots écartés par Google). Par prudence, éviter aussi « offre », qui n'est pas dans la liste de Google mais dit la
  même chose.

**Les mentions d'essai : la règle d'origine ne tient plus telle quelle.** La première version de cette fiche demandait
qu'aucune image ne porte les mots « Aperçu », « Démonstration » ou « essai », y compris dans le nom de l'officine. Elle
rappelait qu'Apple n'admet pas sur l'App Store une appli qui se présente comme une démonstration (règle 2.2). Or le
compte de relecture, tel qu'il est écrit, affiche lui-même de telles mentions. Relevé dans le code :

| Où | Ce qui s'affiche |
|---|---|
| Tous les écrans, en haut | Le bandeau « Compte de relecture — aucune commande n'est transmise » |
| Accueil | « Bonjour, Pharmacie de démonstration » ; sous le classement, « aperçu : classement d'exemple » ; la phrase « Articles inventés pour le compte de relecture » peut aussi accompagner un rayon mis en avant (d'après le code, non vu) |
| Rayons | Le sous-titre « Articles inventés pour le compte de relecture » |
| Panier | Le rappel de l'officine : « Pharmacie de démonstration », l'adresse du compte, la pastille « Compte de relecture » ; le bloc « Produits complémentaires » porte « Suggestions d'exemple » |
| Panier, après l'envoi | Le bouton « Exemple enregistré » et la phrase « Commande d'exemple : rien n'a été transmis. » |
| Mes commandes | La pastille « Exemple », les états « … — exemple fictif », les étapes « Enregistrée pour exemple » et « Préparée pour exemple », les numéros DEMO-… |
| Notifications | Sous le titre du panneau, « Pharmacie de démonstration » suivi du nom de l'appareil |

Faire défiler l'écran peut écarter certaines de ces mentions, pas toutes. Le rappel de l'officine, dans le panier, se
trouve entre la date de livraison et le bouton « Envoyer la commande » : une capture qui montre les deux le montre
aussi. Ce que l'on en fait dépend de la décision d'Elixir sur le bandeau : voir la section 7, point 12.

## 4. Les huit captures, dans l'ordre

Chaque capture est prise en hauteur, appli ouverte avec le **compte de relecture** (officine « Pharmacie de
démonstration »). Le titre s'affiche au-dessus de l'écran ; le nombre de caractères est indiqué entre parenthèses. La
limite de 40 est la nôtre, pour que le titre reste lisible sur une ou deux lignes : ni Apple ni Google n'en fixent pour
un texte dessiné dans l'image. Le texte de remplacement est celui que Google propose de saisir pour les lecteurs d'écran
(limite de Google : 140). Tous les comptes ont été refaits par une commande.

Les trois premières, celles que Google demande de consacrer aux écrans de l'appli, sont l'accueil, la recherche et le
lecteur de code-barres. Si la capture du lecteur ne peut pas être produite, les captures suivantes remontent d'un rang.

Le bandeau du compte de relecture est présent sur les huit écrans, tant que la question du point 12 de la section 7
n'est pas tranchée.

### Capture 1 — L'accueil

- **Écran** : page d'accueil après connexion (`elixir-commande/src/components/accueil/Accueil.jsx`) : le « Bonjour », la
  prochaine livraison, le classement « Les plus commandés par vos confrères », les accès rapides.
- **Dans le compte de relecture** : le classement ne montre que des produits inventés, et porte la mention « aperçu :
  classement d'exemple ». Le « Bonjour » affiche « Pharmacie de démonstration ».
- **Titre** : « La commande de l'officine, en poche » (35)
- **Texte de remplacement** : « Écran d'accueil : prochaine livraison, produits mis en avant et accès rapides aux
  rubriques du catalogue. » (105)
- **À ne pas montrer** : une fenêtre ouverte d'elle-même (« Offres du moment », s'il s'en ouvre une : non vérifié), la
  carte d'invitation aux notifications. Contrôler que l'accueil ne cite aucune rubrique du vrai catalogue. D'après le
  code (non vu à l'écran), les « Accès rapides » n'y listent que « Saisie de commande » et « Mes commandes » ; les
  cinq rayons de démonstration sont plus haut, en mises en avant ou sous le titre « Offres du moment ». Le bandeau
  « Prochaine livraison » affiche un jour, une heure limite et un délai (« Encore … ») : c'est attendu.

### Capture 2 — La recherche

- **Écran** : le champ de recherche de l'en-tête, « Produit, CIP ou laboratoire… », avec quelques résultats
  (`src/App.jsx` pour le champ, `src/components/OrderEntry.jsx` pour les résultats).
- **Titre** : « Recherche par nom, CIP ou laboratoire » (37)
- **Texte de remplacement** : « Recherche d'un produit par son nom, avec la liste des résultats, le stock et le
  bouton d'ajout au panier. » (105)
- **À ne pas montrer** : un nom de médicament tapé dans le champ, un vrai code CIP, un nom de laboratoire réel. Taper un
  mot qui existe dans le jeu : « savon », « gel », « brosse » (le moteur de recherche, lancé à part sur le jeu, rend
  3, 2 et 8 produits, aucun en rupture). Un mot absent du jeu donne « Aucun produit trouvé pour « … » » : ce n'est
  pas l'image voulue. Clavier fermé au moment de la capture.

### Capture 3 — Le lecteur de code-barres

- **Écran** : la recherche avec son bouton de lecture, puis le produit retrouvé. Le bouton est un rond portant une
  icône, à droite dans le champ, sans aucun mot. Il existe dans la recherche de l'en-tête et dans « Saisie de
  commande ». Le code lu s'inscrit dans le champ et la liste des résultats s'affiche.
- **Titre** : « La boîte scannée, le produit trouvé » (35)
- **Texte de remplacement** : « Bouton de lecture du code-barres dans la recherche et produit retrouvé après lecture
  du code de la boîte. » (105)
- **À ne pas montrer** : une vraie boîte de médicament dans le viseur, un vrai code Datamatrix (il contient un numéro de
  lot et une date de péremption), une main. Le code affiché dans le champ est l'un des trois codes d'exemple du jeu,
  par exemple `2000000000015`, qui retrouve « Savon Nuage de papier ».
- **État** : le lecteur est écrit et enregistré dans le dépôt (`src/components/natif/BoutonScanner.jsx`,
  `src/natif/scanner.js`). Le bouton n'apparaît que dans l'appli, pas dans un navigateur : la capture se fait donc dans
  la coquille. D'après la conception (section 11 d), la demande d'accès à l'appareil photo s'est affichée sur l'iPhone
  simulé et le lecteur s'est ouvert sur le téléphone Android simulé. Aucun code n'y a été lu, et rien n'a été essayé
  sur un vrai téléphone. L'iPhone simulé n'a, à ma connaissance, pas de vraie caméra (non vérifié) : si la lecture y
  est impossible, le code d'exemple se tape dans le champ, et la capture montre le bouton et le résultat, pas le
  viseur.

### Capture 4 — Une offre du catalogue

- **Écran** : le rayon « Atelier toilette » ouvert, le seul du jeu à avoir des paliers de quantité (rubrique
  « promo_… » de `src/App.jsx`, jauge des paliers `src/components/JaugePaliers.jsx`) : liste de produits, quantités,
  paliers.
- **Dans le compte de relecture** : le rayon porte le sous-titre « Articles inventés pour le compte de relecture ».
  Les paliers (à partir de 6 et de 12 unités) affichent un prix et un pourcentage, tous deux inventés.
- **Titre** : « Les paliers de quantité en un coup d'œil » (40). Variantes : « Le catalogue réservé à votre officine »
  (37) ; « Une offre détaillée, palier par palier » (38), qui contient le mot « offre », écarté par prudence en
  section 3.4.
- **Texte de remplacement** : « Rubrique d'offre du catalogue : liste des produits, quantités par palier et ajout au
  panier. » (92)
- **À ne pas montrer** : une offre réelle, un nom de laboratoire, un compte à rebours, une date de fin, un produit
  contingenté, un pourcentage de remise réel. Rien de tout cela n'existe dans le jeu ; le contrôler à l'œil.

### Capture 5 — Le panier

- **Écran** : le panier ouvert (`src/App.jsx`, panneau « Panier ») : trois ou quatre lignes, le total, la date de
  livraison, le bouton « Envoyer la commande ».
- **Dans le compte de relecture** : entre la date de livraison et le bouton « Envoyer la commande », le rappel de
  l'officine affiche « Pharmacie de démonstration », l'adresse du compte et la pastille « Compte de relecture ». Le
  bloc de justificatif (ordonnance) est masqué. Le bouton « Imprimer » est masqué dans l'appli.
- **Titre** : « Le panier et la date de livraison » (33)
- **Texte de remplacement** : « Panier de l'officine : lignes de commande, total hors taxes, date de livraison et
  bouton d'envoi. » (97)
- **À ne pas montrer** : un message de contingentement ou de rupture, un total qui ressemblerait à une vraie commande.
  Prendre la capture **avant** l'envoi : après, le bouton devient « Exemple enregistré ». Dans ce compte, l'envoi ne
  transmet rien ; il ajoute seulement une commande d'exemple, gardée sur l'appareil.

### Capture 6 — Le suivi des commandes et les documents

- **Écran** : « Mes commandes », une commande dépliée (`src/components/MyOrdersPanel.jsx` et
  `src/components/MesCommandesToutes.jsx`) : étapes, lignes servies, bouton « Bons de livraison ».
- **Dans le compte de relecture** : **il n'y a pas de bouton « Facture »**, le jeu ne contient aucune facture. Sous
  l'onglet « Toutes mes commandes », chaque commande porte un numéro DEMO-…, un état du type « Préparée — exemple
  fictif » et, une fois dépliée, les étapes « Enregistrée pour exemple » et « Préparée pour exemple ». Sous l'onglet
  « Commandes en ligne », elle porte la pastille « Exemple ». Le lien « Accès API » et les boutons de l'assistant sont
  masqués ; à leur place, le code affiche « Réclamation ou retour : contactez votre conseiller Elixir. »
- **Titre** : « Commandes et bons de livraison » (30). L'ancien titre, « Commandes, factures et bons de
  livraison », annonçait des factures que l'image ne montre pas.
- **Texte de remplacement** : « Suivi d'une commande : étapes de préparation, lignes servies et bons de livraison à
  ouvrir. » (91)
- **À ne pas montrer** : une commande « Partiellement préparée » (DEMO-004 et DEMO-008 ont une ligne « Non servi » :
  image négative), une commande encore « En préparation » (DEMO-001 et DEMO-005 : rien n'y est servi). Déplier plutôt
  DEMO-002, DEMO-003, DEMO-006 ou DEMO-007, par le bouton « Voir le détail ». DEMO-001 est en tête de liste : pour
  l'écarter, toucher le filtre « Sorties », qui ne garde que DEMO-002 et DEMO-006. Ne pas montrer l'intérieur du PDF
  « SPÉCIMEN ».
- **À savoir** : la rangée de filtres, en haut de l'onglet, porte les mots « Facturées » et « Partiellement servies ».
  Ce sont des états de commande, pas des documents ; ils seront dans l'image. DEMO-003 et DEMO-007 s'affichent
  « Terminée — exemple fictif ».

### Capture 7 — Les notifications

- **Écran** : le panneau « Notifications » (`src/notifications/Notifications.jsx`), ouvert par le menu ☰, groupe
  « MON COMPTE », entrée « Notifications ». Une fois les notifications activées, il montre quatre interrupteurs :
  « Retour en stock », « Mes commandes et réclamations », « Informations Elixir », « Offres et nouveautés ». Dans
  l'appli, « Offres et nouveautés » est désactivé au départ.
- **Titre** : « Averti dès le retour en stock » (29)
- **Texte de remplacement** : « Réglage des notifications : retour en stock, commandes, informations et offres,
  activables une à une. » (101)
- **À ne pas montrer** : la fenêtre d'autorisation du téléphone, un exemple de notification nommant un médicament.
  Deux lignes nomment l'appareil : le sous-titre du panneau (« Pharmacie de démonstration · cet appareil : … ») et la
  ligne « Notifications activées sur cet appareil (…) ». Elles disent « iPhone · application » sur la série Apple ;
  sur la série Google, elles devraient dire « Android · application », ce qui ne convient qu'à Google.
- **À savoir** : sous les interrupteurs viennent le bouton « Envoyer une notification de test », puis la carte « Vos
  appareils ». Cette carte nomme l'appareil et porte la date d'activation (« depuis le … »). Elle suit de près les
  interrupteurs : elle sera sans doute dans l'image, avec sa date (non vu à l'écran). La première version de cette
  fiche demandait de ne pas la montrer ; rien dans le code ne permet de la masquer.
- **État** : écrit et enregistré dans le dépôt (`src/natif/notifications-natif.js` et le panneau), pas en ligne, jamais
  essayé sur un vrai téléphone. Les quatre interrupteurs n'apparaissent **qu'après l'activation**. Avant elle, le
  panneau montre une carte « Recevez nos alertes sur ce téléphone », qui liste trois alertes, sans les offres.
- **Blocage** : **avec le compte de relecture ouvert sur le banc, cette capture ne peut pas être produite
  aujourd'hui** (lu dans le code, non essayé). L'appli ne propose l'activation que si le serveur annonce que l'envoi
  vers le téléphone est réglé. Or, pour ce compte, le banc répond avec ses seules variables d'essai, sans aucune clé
  de notification (`scripts/banc/plugin.mjs`, `netlify/functions/_demo-notif.js`). Le panneau affiche alors
  « Notifications indisponibles », sans interrupteur ni bouton d'essai, sur l'iPhone comme sur Android. L'activation
  réussie que rapporte la conception (section 11 d) sur l'iPhone simulé n'a donc pas pu être faite avec ce compte tel
  qu'il est écrit ; elle l'a sans doute été avec le compte ordinaire du banc, qui ne doit pas servir à une image
  (section 5.1).
  Deux voies, aucune n'est prête :
  - attendre que le site soit en ligne avec les variables du compte de relecture et celles des notifications, puis
    lancer la coquille sur le site en ligne (sans l'option `--url`) et ouvrir le compte avec le code remis à part.
    À essayer : rien ne dit que l'activation aboutit sur un téléphone simulé. Sur Android, il faut en plus le fichier
    de réglage de Firebase, posé sur le Mac et jamais enregistré dans le dépôt (voir `demarches-et-calendrier.md`) ;
  - faire écrire un réglage du banc qui annonce l'envoi comme réglé pour ce compte. Rien de tel n'existe.

  En attendant, la fiche se dépose avec sept captures, ou attend (section 7, point 9).

### Capture 8 — Favoris, retours en stock, produits à renouveler

- **Écran** : le bloc « Pour mon officine » de l'accueil (`src/components/accueil/MonOfficine.jsx`), onglets « À
  renouveler », « De retour en stock », « Favoris » ; le bouton « M'avertir du retour » vient de
  `src/components/AlerteRetour.jsx`.
- **Dans le compte de relecture** : le bloc est replié au départ ; le bouton « Afficher » l'ouvre. « À renouveler »
  contient six suggestions d'exemple, toutes du rayon « Atelier toilette ». « Favoris » est vide au départ : marquer
  d'abord deux ou trois produits d'une étoile. « De retour en stock » reste vide : dans ce compte, une alerte demandée
  reste « en attente ».
- **Titre** : « Favoris et produits à renouveler » (32)
- **Texte de remplacement** : « Espace de l'officine : produits à renouveler, produits de retour en stock et
  favoris. » (85)
- **À ne pas montrer** : un onglet vide. Capturer donc l'onglet « À renouveler » ou l'onglet « Favoris », pas « De
  retour en stock ».

### Captures écartées

- **La page de connexion** : Apple ne veut pas d'une fiche qui ne montre qu'elle (règle 2.3.3), et elle ne dit rien de
  l'appli.
- **L'assistant** : masqué dans l'appli en première version.
- **Une facture ouverte, une ordonnance, l'administration** : jamais.
- **Le panneau « Mon compte »** (suppression du compte, mentions légales) : écrit le 22/12/2026, pas encore enregistré
  dans le dépôt ; il sert aux relecteurs, pas à la fiche.

## 5. Comment les produire sans aucune donnée réelle

### 5.1 État des lieux au 22/12/2026

Le site possède un **banc d'essai local** (`npm run dev` dans `elixir-commande`), qui répond lui-même à la place du
serveur : aucune commande, aucun e-mail, aucun contact avec la production. C'est le bon outil. Il a deux visages, à ne
pas confondre :

- **Ouvert avec une adresse du compte de relecture, il sert le catalogue de démonstration.** Pour ces adresses, le banc
  fait tourner le vrai code du compte de relecture (la porte d'entrée et la fonction qui répond à sa place), avec des
  codes d'essai qui lui sont propres : aucune variable de production, aucun envoi réel de notification
  (`scripts/banc/plugin.mjs`). C'est **ce chemin, et lui seul**, qui sert aux captures. Il ne lit pas le dossier de
  données figées. Il affiche le bandeau, comme le vrai compte.
- **Ouvert avec une autre adresse, il ne doit jamais servir à une image**, pour trois raisons vérifiées dans le code :
  son catalogue vient d'un dossier de données figées, tenu hors du dépôt, que ses propres commentaires décrivent comme
  des données réelles de production (`scripts/banc/commun.mjs`) ; son accueil d'exemple nomme de vrais médicaments de
  prescription (`src/dev/reponses-fictives.js`) ; ses commandes d'exemple nomment aussi de vrais médicaments
  (`scripts/banc/mes-commandes-banc.mjs`).

Où en est chaque préalable :

| Préalable | Où | État |
|---|---|---|
| Catalogue de démonstration : 40 produits, 5 rayons, officine, 8 commandes, PDF « SPÉCIMEN » | `src/demo/jeu.js`, fonction `demo` | Écrit et enregistré dans le dépôt. Validation de la liste par le pharmacien responsable déclarée faite le 22/12/2026 ; trace écrite et datée à joindre au dossier (section 3.3) |
| Banc d'essai capable de servir ce jeu | `scripts/banc/plugin.mjs` | Écrit : le banc ouvre le compte de relecture, avec ses propres codes d'essai. Le bandeau s'affiche |
| Décision sur le bandeau et les mentions d'essai | Elixir | **Ouverte** (section 7, point 12) |
| Bouton de lecture du code-barres | Site et coquille | Écrit et enregistré. Pas en ligne, jamais essayé sur un vrai téléphone |
| Notifications de l'appli dans le panneau | Site et coquille | Écrit et enregistré. Pas en ligne, jamais essayé sur un vrai téléphone. **Avec le compte de relecture sur le banc, l'activation n'est pas proposée : la capture 7 est bloquée** (section 4). Série Google : attend en plus Firebase |
| Mode « appli » du site (assistant, impression, guides d'installation et lien « Accès API » masqués) | Site | Écrit et enregistré ; à contrôler écran par écran avant de capturer |
| Coquille qui se lance dans les deux téléphones simulés | `elixir-appli` | Enregistrée dans le dépôt. D'après la conception (section 11 d), lancée le 22/12/2026 dans les deux téléphones simulés, sur le banc d'essai ; non refait pour cette fiche |
| Captures | — | Aucune n'est produite. Le dossier `elixir-appli/stores/captures/` n'existe pas encore |

Le jeu de démonstration, entièrement inventé, vit dans le dépôt public. Le dossier des données figées, lui, ne doit
jamais y entrer ni servir à une image.

Un écart à lever sur le téléphone Android simulé : la conception (section 11 d) y rapporte un lancement de la coquille
le 22/12/2026, alors que les faits de référence de cette mise à jour disent qu'aucun essai n'y a été fait. Par
prudence, tenir la série C pour jamais essayée. Et ne pas supposer que le compte de relecture a déjà été ouvert dans
un téléphone simulé : aucun document du dépôt ne le rapporte.

Le panneau « Mon compte », les deux pages publiques (confidentialité et mentions légales ; « Supprimer mon compte ») et
la demande de suppression de compte ont été écrits le 22/12/2026, corrigés le même jour après une revue, et ne sont
pas encore enregistrés dans le dépôt. Ils ne changent pas les huit captures ; le menu ☰ gagne seulement une entrée,
« Compte et confidentialité », dans le groupe « MON COMPTE ». Deux effets sur le pas à pas de la section 5.3, lus dans
le code et non vus à l'écran : l'écran de connexion porte en plus le bouton « Pas encore client ? Devenir client » et,
dans l'appli, sauf à l'étape du code, le lien « Mentions légales et confidentialité » ; dans le compte de relecture,
« Supprimer mon compte » n'enregistre qu'une demande d'exemple, puis referme le compte comme une déconnexion, panier
et favoris préparés effacés : ne pas l'essayer en cours de série.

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
lecture seule. Elles sont à essayer une première fois sans enjeu. Ne rien commencer avant la décision du point 12 de la
section 7 : telles quelles, ces étapes donnent des captures **avec** le bandeau.

1. **Démarrer le banc d'essai**, dans `elixir-commande` : `npm run dev`. Le site local répond sur l'ordinateur, à
   l'adresse que la commande affiche (en général `http://localhost:5173`).
2. **Lancer la coquille dans l'iPhone simulé, branchée sur le banc** et non sur le site en ligne, depuis `elixir-appli` :
   `npx cap run ios --target-name "iPhone 18 Pro Max" --url http://localhost:5173`.
   L'option `--url` remplace l'adresse du site le temps de l'essai et la rétablit quand on arrête par Ctrl+C. La coquille
   s'annonce au site comme l'appli (vérifié dans sa configuration) : les écrans sont donc ceux de l'appli (assistant
   masqué, bouton de lecture du code-barres…).
3. **Nettoyer la barre du haut** :
   `xcrun simctl status_bar booted override --time "9:41" --dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100`
4. **Ouvrir le compte de relecture.** Sur l'écran de connexion, taper l'adresse du compte :
   `apple@relecture.elixirpharma.fr` pour les séries A et B, `google@relecture.elixirpharma.fr` pour la série C, puis
   « Continuer → ». L'écran suivant demande le « Code d'accès / Access code » : taper le **code d'essai du banc** pour
   ce store, puis « Se connecter → ».
   Ce code d'essai se lit dans `elixir-commande/scripts/banc/plugin.mjs`, au bloc « Variables propres au banc ». Il ne
   vaut que sur le banc local. Ce n'est pas le code remis à Apple et à Google, qui n'est écrit nulle part dans le dépôt
   et ne doit pas l'être ici non plus. Aucun e-mail ne part. L'appli se recharge et affiche « Bonjour, Pharmacie de
   démonstration », avec le bandeau en haut. L'adresse du compte s'affiche dans le panier : ne pas ouvrir le compte
   « apple@… » pour la série Google, ni l'inverse.
   Ne pas relancer le banc (`npm run dev`) en cours de série : il tire une nouvelle clé de session à chaque démarrage,
   le compte se referme et l'appli efface le panier et les favoris préparés. Il faut alors rouvrir le compte et
   reprendre l'étape 5.
5. **Préparer les écrans** : marquer deux ou trois produits d'une étoile (capture 8), mettre trois ou quatre produits
   au panier (capture 5). Fermer toute fenêtre ouverte d'elle-même. Ne pas chercher à activer les notifications : sur
   le banc, ce compte ne le propose pas (capture 7, section 4).
6. **Afficher chaque écran** de la section 4, clavier fermé, sans fenêtre de permission du système, puis capturer :
   `xcrun simctl io booted screenshot --type=png 01-accueil.png`
   Le mot `booted` désigne l'iPhone simulé en marche : n'en laisser qu'un seul démarré, ou le remplacer par le nom de
   l'appareil, ici et à l'étape 3.
7. **Recommencer** avec `--target-name "iPhone 17"` pour la série B.
8. **Android** : démarrer le téléphone simulé `elixir-test`, puis depuis `elixir-appli` :
   `npx cap run android --forwardPorts 5173:5173 --url http://localhost:5173` (choisir `elixir-test` dans la liste).
   Ouvrir le compte avec l'adresse `google@relecture.elixirpharma.fr`. Barre du haut en mode démonstration d'Android
   (heure fixe, batterie pleine, aucune notification), puis capture : `adb exec-out screencap -p > 01-accueil.png`. Les
   outils Android du Mac sont dans `/opt/homebrew/share/android-commandlinetools/` (`emulator/` et `platform-tools/`).
9. **Se déconnecter du compte de relecture, arrêter par Ctrl+C**, puis vérifier que rien n'a changé dans la coquille :
   `npm run verifie` doit passer (ce contrôle compare l'adresse du site dans les copies iPhone et Android de la
   configuration, celles que l'option `--url` modifie), et `git status` ne doit montrer aucune modification dans
   `elixir-appli`. **Aucune appli destinée aux stores ne doit être construite tant que l'adresse locale n'a pas disparu
   de la configuration.**

Pour les notifications (capture 7), ce pas à pas ne suffit pas : avec le compte de relecture, le banc n'ouvre pas le
réglage des notifications (section 4, capture 7). L'iPhone simulé peut recevoir une notification d'essai sans aucun
serveur (`xcrun simctl push`), mais cela ne fait pas apparaître les quatre interrupteurs, et la fiche ne prévoit pas
de montrer une notification affichée.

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
- [ ] Aucune rubrique du vrai catalogue visible : seuls les cinq rayons de démonstration, « Saisie de commande » et
      « Mes commandes », dans le menu de côté comme sur l'accueil.
- [ ] Bandeau et mentions d'essai (tableau de la section 3.4) : conformes à la décision prise au point 12 de la
      section 7, et traités de la même façon sur les huit captures et dans les trois séries.
- [ ] Aucune mention « banc d'essai » ; aucune erreur, aucun chargement en cours.
- [ ] Barre du haut propre ; clavier fermé ; aucune fenêtre du système.
- [ ] Séries Apple : aucune mention d'Android. Série Google : aucune mention d'Apple.
- [ ] Titre de 40 caractères au plus, sans mot écarté en section 3.4, bandeau de titre sous 20 % de la hauteur.
- [ ] Icône de la fiche Google identique à l'icône de l'appli installée.
- [ ] Les écrans montrés existent bien dans la version déposée, et le compte remis aux relecteurs montre la même chose.
- [ ] Validation écrite des images par le pharmacien responsable (Samer Sayah), datée, conservée avec le dossier de
      l'appli : [À COMPLÉTER PAR ELIXIR : date de la validation écrite]. Cette case porte sur les images, qui
      n'existent pas encore : la validation des 40 produits déclarée le 22/12/2026 (section 3.3) ne la coche pas.

## 7. Points à valider ou à compléter par Elixir

1. **La règle de la section 3.2** (aucun médicament, aucun laboratoire, aucun prix réel dans une image publique), par le
   pharmacien responsable, après relecture des articles L. 5122-1, L. 5122-6 et L. 5122-9 sur Légifrance.
2. **Le catalogue de démonstration.** Il est écrit (section 3.3). La validation de la liste des 40 produits par le
   pharmacien responsable est déclarée faite le 22/12/2026. Restent sa trace écrite et datée, à joindre au dossier,
   et la vérification que la marque « Exemple & Cie » est libre : les deux marqueurs sont en section 3.3.
3. **Ce que voit le relecteur.** Tranché par la conception du compte de relecture, validée par Elixir le 22/12/2026 :
   le relecteur ne voit que le catalogue de démonstration, et plusieurs fonctions lui sont masquées (justificatifs,
   commandes groupées, assistant, accès API, « Étiquettes promo », « Catalogue PDF », péremption). Les captures
   montrent la même chose. Rien à décider ici ; les notes de relecture des deux fiches doivent le dire dans les mêmes
   termes.
4. **Les huit titres** de la section 4, dont le nouveau titre de la capture 6 (sans le mot « factures ») et le choix du
   titre de la capture 4 (avec ou sans le mot « offre »). [À VALIDER PAR ELIXIR.]
5. **La bannière Google** : la phrase « La commande en ligne des pharmacies clientes » et le dessin. La fiche Google
   Play doit porter la même phrase. [À VALIDER PAR ELIXIR.]
6. **L'icône** : dessin actuel conservé ou refait. [À COMPLÉTER PAR ELIXIR.]
7. **La langue** : fiche en français seulement, ou aussi en anglais (il faudrait alors traduire les titres et refaire les
   images). [À COMPLÉTER PAR ELIXIR.]
8. **iPhone pliant** : rien pour un dépôt avant avril 2027 ; série D à prévoir pour tout dépôt à partir d'avril 2027.
   **Tablettes Android** : le projet ne les écarte pas. Soit les écarter dans la console de Google, soit accepter que
   l'appli leur soit proposée sans capture faite pour elles, soit prévoir une série pour tablette.
   [À COMPLÉTER PAR ELIXIR.]
9. **Le nombre de captures si l'une manque.** La capture 7 (notifications) ne peut pas être produite aujourd'hui avec
   le compte de relecture sur le banc, pour aucune des trois séries ; la série Google attend en plus Firebase. La
   capture 3 (lecteur) peut ne pas être réalisable sur un téléphone simulé (section 4). Trois choix : déposer six ou
   sept captures ; attendre le site en ligne pour faire la capture 7 ; ou faire écrire un réglage du banc pour elle.
   [À VALIDER PAR ELIXIR.]
10. **Qui produit les images, et qui les contrôle** (deux personnes différentes). [À COMPLÉTER PAR ELIXIR.]
11. **Le nom de l'officine fictive.** Le code dit « Pharmacie de démonstration ». Il s'affiche sur l'accueil et dans le
    panier. La première version de cette fiche voulait un nom sans le mot « démonstration » : ce point suit la décision
    du point 12.
12. **Le bandeau du compte de relecture : question ouverte.** Le compte de relecture affiche toujours, en haut de
    chaque écran, « Compte de relecture — aucune commande n'est transmise ». Le banc d'essai l'affiche aussi, puisqu'il
    fait tourner le même code. Aucun moyen de l'ôter n'existe aujourd'hui. Deux voies, entre lesquelles cette fiche ne
    choisit pas :
    - **des captures avec le bandeau.** Rien à écrire. La fiche montre exactement ce que le relecteur verra. En
      contrepartie, chaque image publique porte les mots « Compte de relecture », et les autres mentions d'essai du
      tableau de la section 3.4. À rapprocher de la lecture de la règle 2.2 d'Apple rappelée en section 3.4 ;
    - **une variante technique qui ôte le bandeau pour les captures.** Elle est à écrire : rien de tel n'existe dans le
      site ni dans le banc. Il faudrait aussi dire ce qu'elle fait des autres mentions du tableau de la section 3.4,
      que le retrait du seul bandeau ne supprime pas. Les captures ne seraient alors plus tout à fait ce que le
      relecteur voit : les notes de relecture devraient le dire.

    [À VALIDER PAR ELIXIR : captures avec le bandeau, ou variante technique à écrire pour l'ôter.]
13. **L'application des règles de publicité à la société** (section 3.1), qui fonde toute la règle de prudence. Le
    statut est connu : grossiste-répartiteur pharmaceutique. L'avis écrit du pharmacien responsable reste à donner : le
    marqueur est en section 3.1.

## 8. Ce que je n'ai pas pu vérifier

- **Les commandes de la section 5.3** : leurs options existent bien dans les outils installés, mais je ne les ai pas
  lancées, sauf la capture d'un iPhone 17 simulé. La conception (section 11 d) rapporte un essai de la coquille dans les
  deux téléphones simulés, sur le banc d'essai, le 22/12/2026 ; je ne l'ai pas refait.
- **L'ouverture du compte de relecture dans la coquille branchée sur le banc** : lue dans le code, jamais affichée par
  moi. Tous les libellés du tableau de la section 3.4 et de la section 4 viennent du code.
- **Le rendu réel des écrans du compte de relecture sur téléphone** : la place exacte du bandeau sous la barre du
  haut, la façon dont l'accueil présente les cinq rayons (mises en avant ou « Offres du moment »), l'ouverture ou non
  d'une fenêtre « Offres du moment » au lancement, l'affichage des résultats d'une recherche, la place de la carte
  « Vos appareils » dans le panneau des notifications.
- **La capture 7.** Le blocage décrit en section 4 est lu dans le code, pas constaté à l'écran. Je ne sais pas si
  l'activation des notifications aboutit avec le compte de relecture sur un téléphone simulé branché sur le site en
  ligne, ni avec quel compte l'essai rapporté par la conception a été fait.
- **Les essais sur le téléphone Android simulé** : la conception (section 11 d) et les faits de référence de cette
  mise à jour ne disent pas la même chose (section 5.1).
- **La lecture d'un code sur un téléphone simulé**, et la possibilité d'y montrer le viseur du lecteur.
- **La taille d'une capture de l'iPhone 18 Pro Max simulé** (1320 × 2868 attendu) : seul l'iPhone 17 a été mesuré.
- **L'affichage du site sur l'écran intérieur de l'iPhone pliant.**
- **Laquelle des deux tailles d'iPhone la console d'Apple bloque réellement** : la page d'Apple se contredit (section
  2.1). Je n'ai pas accès à la console.
- **Si l'iPhone pliant exige des captures de ses deux écrans ou d'un seul**, et le jour exact d'avril 2027.
- **Ce que Google affiche sur une tablette** quand la fiche n'a que des captures de téléphone.
- **Les spécifications de dessin de l'icône Google** (page liée, non lue) et la limite de poids des images côté Apple.
- **Les textes de loi sur Légifrance** (articles du code de la santé publique) et la **charte de l'ANSM sur Internet** :
  je m'appuie sur les deux pages de l'ANSM citées ci-dessous et sur la critique réglementaire du projet.
- **L'application de ces règles de publicité à la société elle-même** : lecture de prudence, non tranchée.
- **La lecture de la règle 2.2 d'Apple appliquée à des captures** qui portent un bandeau « Compte de relecture » : la
  règle vise l'appli elle-même. Je n'ai pas relu les règles d'Apple pour cette mise à jour (aucun accès au réseau).
- **La règle exacte des codes-barres « à usage interne » commençant par 2**, citée de mémoire.
- **Que la marque « Exemple & Cie » et le nom « Pharmacie de démonstration » sont libres** : aucune recherche faite.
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
- Dans le dépôt : `elixir-commande/docs/appli-stores.md` (sections 10 et 11 d) et
  `elixir-commande/docs/compte-demonstration.md` (compte de relecture), `elixir-commande/src/demo/jeu.js` (catalogue de
  démonstration), `elixir-commande/src/` (écrans cités en section 4), `elixir-commande/scripts/banc/` et
  `elixir-commande/src/dev/` (banc d'essai), `elixir-appli/` (coquille).
