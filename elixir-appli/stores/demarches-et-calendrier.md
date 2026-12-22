# Démarches et calendrier — appli « Elixir Pharma » sur l'App Store et Google Play

> Document destiné à la présidente de la société. Il liste, dans l'ordre, ce qu'elle seule peut faire (ou faire faire en
> son nom) pour publier l'appli « Elixir Pharma » (identifiant `fr.elixirpharma.commande`), réservée aux pharmacies clientes.
> Rédigé le 22/12/2026 à partir de la conception (`elixir-commande/docs/appli-stores.md`, dont la section 10 prévaut), des
> six critiques, du code du dépôt et des pages officielles d'Apple et de Google consultées ce jour-là.
>
> **Ce dépôt est public.** Ce document ne contient aucun mot de passe, aucun identifiant de compte, aucune clé. Il ne doit
> jamais en contenir : tout ce qui est secret va dans le coffre de la société (étape 5).
>
> Les mentions « [À COMPLÉTER PAR ELIXIR : …] » signalent ce que ni le code ni les documents ne permettent d'établir.
> Les mentions « à revérifier le jour de la soumission » signalent une règle des stores que je n'ai pas pu relire
> moi-même sur la page officielle, ou qui peut changer d'ici là. Les noms de menus des consoles d'Apple et de Google
> sont donnés à titre indicatif : ils changent souvent et sont à constater à l'écran.
>
> Ce document a été contre-vérifié le 22/12/2026, point par point, sur le code du dépôt et sur les pages officielles
> listées en section 7. Ce qui reste incertain est rassemblé en section 8.

## 1. Vue d'ensemble

| N° | Démarche | Qui | Coût | Délai habituel | Ce que cela débloque |
|---|---|---|---|---|---|
| 0 | Sept décisions préalables | Présidente | Aucun | Une réunion | Tous les formulaires |
| 1 | Numéro D-U-N-S | Présidente | Gratuit | Immédiat s'il existe ; prévoir jusqu'à 30 jours sinon | Les deux comptes |
| 2 | Qualité pharmaceutique : fiche de modification | Pharmacien responsable | Aucun | Quelques jours | La mise en production du premier lot, puis le pilote |
| 3 | Apple Developer Program, compte Organisation | Présidente (titulaire) | 99 USD par an | Aucun délai officiel ; hypothèse de 2 à 6 semaines | Tout le côté iPhone |
| 4 | Google Play Console, compte Organisation | Présidente (compte Google de la société) | 25 USD, une fois | Quelques jours à 2 semaines (ordre de grandeur) | Tout le côté Android |
| 5 | Coffre des secrets et règle de rangement | Présidente | [À COMPLÉTER PAR ELIXIR : coût du coffre retenu] | Une demi-journée | La création des clés (étapes 8 à 11) |
| 6 | Statut de commerçant chez Apple et chez Google | Présidente | Aucun | 1 à 3 jours après l'ouverture des comptes (hypothèse) | La soumission (Apple) ; le compte lui-même (Google) |
| 7 | Accès de l'équipe technique aux deux comptes | Présidente | Aucun | Une heure | Les envois de versions d'essai |
| 8 | Apple : identifiant de l'appli et clé des notifications (.p8) | Présidente ou administrateur | Aucun | Une heure | Les notifications sur iPhone |
| 9 | Apple : certificats et profils de signature | Équipe technique, sur le compte de la société | Aucun | Une heure | La première version d'essai iPhone |
| 10 | Google : projet Firebase pour les notifications Android | Présidente ou personne déléguée | Gratuit (à revérifier) | Une heure | Les notifications sur Android |
| 11 | Google : signature Android (clé d'import, Play App Signing) | Équipe technique, sur le compte de la société | Aucun | Une heure | La première version d'essai Android |
| 12 | Secrets dans les variables de l'hébergeur du site | Présidente ou personne habilitée | Aucun | Une heure | L'envoi réel des notifications |
| 13 | Pages publiques : confidentialité, mentions légales, suppression de compte | Présidente et pharmacien responsable | Aucun | 1 à 2 semaines de rédaction et relecture | Les deux soumissions |
| 14 | Compte de démonstration pour les relecteurs | Accord de la présidente, puis équipe technique | Aucun | 2 à 3 semaines (estimation) | L'essai TestFlight avec des pharmacies ; les deux soumissions |
| 15 | Pièces justificatives de la société | Présidente et pharmacien responsable | Traduction éventuelle | Quelques jours | La réponse aux questions des relecteurs |
| 16 | Qualité pharmaceutique : vérification approuvée | Pharmacien responsable | Aucun | 1 semaine | Le pilote avec de vraies commandes |
| 17 | Essais : TestFlight (Apple) et test interne (Google) | Équipe technique, pharmacies pilotes | Aucun | 1 à 3 semaines | La soumission |
| 18 | Soumission à l'App Store | Présidente (accord), équipe technique | Aucun | 1 à 2 jours par passage ; prévoir un aller-retour | La publication sur iPhone |
| 19 | Soumission à Google Play (production) | Présidente (accord), équipe technique | Aucun | Aucun délai garanti ; jusqu'à 7 jours, voire plus, selon Google | La publication sur Android |
| 20 | Entretien après publication | Présidente et équipe technique | 99 USD par an (Apple) | Permanent | Le maintien de l'appli dans les stores |

Coût total connu : 99 USD par an pour Apple et 25 USD une seule fois pour Google. Le prix en euros n'apparaît qu'au
moment de l'inscription. Tout le reste est gratuit, hors temps passé, traduction éventuelle des justificatifs et
téléphones d'essai [À COMPLÉTER PAR ELIXIR : téléphones d'essai disponibles, un iPhone et un téléphone Android].

## 2. Étape 0 — Sept décisions à prendre avant tout formulaire

Ces décisions ne demandent aucun outil. Elles conditionnent pourtant tous les formulaires, et plusieurs deviennent
définitives dès le premier envoi aux stores.

1. **Qui est titulaire du compte Apple.** Apple exige une personne ayant le pouvoir d'engager la société. Elle seule
   signe les accords, renouvelle l'adhésion et déclare le statut de commerçant. La conception prévoit que ce soit la
   présidente. Il lui faut un compte Apple à son nom légal (prénom et nom, sans pseudonyme), avec la double
   authentification, et de préférence une adresse e-mail nominative sur le nom de domaine de la société
   [À COMPLÉTER PAR ELIXIR : adresse nominative de la présidente sur le domaine de la société].
2. **Quel compte Google est propriétaire de la Play Console.** Ce doit être un compte Google de la société, jamais le
   compte personnel d'un salarié ni celui d'un prestataire : le compte créateur reste propriétaire
   [À COMPLÉTER PAR ELIXIR : compte Google de la société retenu].
3. **Les coordonnées publiques.** Les deux stores afficheront une adresse e-mail et un numéro de téléphone sur la fiche
   de l'appli. Le site affiche déjà pharmacien@elixirpharma.fr et le 01 86 04 39 95. À confirmer : ces deux coordonnées
   sont-elles celles à publier, et le numéro peut-il recevoir un code de vérification (par SMS ou par appel vocal) ?
   Elles doivent rester en service aussi longtemps que les comptes existent.
4. **L'adresse du site que l'appli affiche.** L'appli affiche le site de commande en ligne. L'adresse inscrite
   aujourd'hui dans la coquille est `elixir-commande.expepharma.com`, qui n'est pas sur le nom de domaine
   `elixirpharma.fr` de l'identifiant et des coordonnées. Cette adresse est figée dans chaque version publiée. En
   changer après la publication déconnecterait toutes les pharmacies, viderait leurs paniers et imposerait une nouvelle
   version relue. Il faut donc choisir maintenant : garder cette adresse (et l'expliquer aux relecteurs), ou servir le
   site sous un nom du domaine de la société avant le premier envoi.
5. **Le nom et l'identifiant.** Nom : « Elixir Pharma » (13 caractères ; la limite est de 30 caractères sur les deux
   stores, relue le 22/12/2026). Identifiant : `fr.elixirpharma.commande`. L'identifiant ne se change plus après le
   premier envoi (Apple l'écrit ; pour Google, d'après la conception). Le nom affiché, lui, peut encore être modifié
   chez Apple à l'occasion d'une nouvelle version : mieux vaut pourtant le fixer dès maintenant, car il figure sur les
   deux fiches et dans la coquille. Le nom doit être libre sur l'App Store (à constater à la création de la fiche) :
   prévoir un second choix [À COMPLÉTER PAR ELIXIR : nom de repli].
6. **iPhone seul pour la première version.** La coquille est réglée pour l'iPhone seul. L'iPad pourra être ajouté plus
   tard ; l'inverse est impossible (d'après la critique Apple). Une appli pour iPhone seul reste installable sur un
   iPad, où elle s'affiche au format du téléphone : le relecteur d'Apple peut l'essayer ainsi. À confirmer.
7. **Le repli si Apple refuse une diffusion publique.** Apple peut juger qu'une appli réservée aux clientes d'une
   entreprise n'a pas sa place dans la recherche publique de l'App Store (règle 3.2, motif de refus le plus probable
   selon la critique). Le repli existe : la « distribution non répertoriée ». L'appli reste sur l'App Store, mais ne
   s'installe que par un lien direct que la société envoie à ses pharmacies. Apple précise que ce statut vaut ensuite
   pour toutes les versions, et qu'il ne s'obtient pas pour une appli encore en version d'essai. La demande se fait
   par un formulaire d'Apple, pour une appli déjà publiée ou déjà soumise à la relecture, avec une mention dans les
   notes de relecture. Toute personne qui détient le lien peut installer l'appli : le lien ne protège donc rien à lui
   seul. À décider d'avance : la présidente accepte-t-elle ce repli ?

Deux décisions voisines relèvent d'autres documents de ce dossier, mais pèsent sur le calendrier : le sort des
ordonnances jointes aux commandes dans les déclarations des stores (données de santé ou non), et le fait que le
catalogue et les prix du site se lisent aujourd'hui sans s'être identifié (d'après la critique « production »).

## 3. Les démarches, dans l'ordre

### Étape 1 — Vérifier le numéro D-U-N-S de la société

Le D-U-N-S est un numéro d'identification des entreprises tenu par la société Dun & Bradstreet. Apple et Google s'en
servent tous deux pour vérifier qu'une société existe, sous quel nom et à quelle adresse.

- **À avoir sous la main :** un extrait Kbis récent, la raison sociale exacte, l'adresse du siège, l'adresse postale et
  les coordonnées professionnelles de la présidente.
- **Où :** l'outil de recherche d'Apple, `developer.apple.com/enroll/duns-lookup/`. Il dit si la société a déjà un
  numéro et, sinon, transmet gratuitement la demande à Dun & Bradstreet. La présidente doit faire cette recherche
  elle-même : par confidentialité, aucune recherche au nom de la société n'a été faite pour préparer ce dossier.
- **Coût :** gratuit.
- **Délai habituel :** immédiat si le numéro existe déjà. Sinon, les sources officielles se contredisent : Apple
  annonce jusqu'à 5 jours ouvrés, puis jusqu'à 2 jours ouvrés avant de pouvoir s'inscrire ; Google annonce jusqu'à
  30 jours. Pour le calendrier, retenir 30 jours.
- **Ce que cela débloque :** les étapes 3 et 4. Aucun compte Organisation ne s'ouvre sans ce numéro.
- **Piège :** la raison sociale et l'adresse doivent être strictement les mêmes sur la fiche Dun & Bradstreet, sur le
  Kbis, chez Apple et dans le profil de paiement de Google. Un nom commercial ou une ancienne adresse suffit à bloquer
  la vérification. Si la fiche est fausse, la faire corriger avant de déposer les dossiers
  [À COMPLÉTER PAR ELIXIR : numéro D-U-N-S, à conserver dans le coffre et non dans ce dépôt].

### Étape 2 — Qualité pharmaceutique : ouvrir la fiche de modification

L'appli est un nouveau moyen de passer des commandes de médicaments. D'après la critique réglementaire, les bonnes
pratiques de distribution en gros (décision du directeur général de l'ANSM du 20/02/2014, points 1.2, 3.3.1 et 3.3.2)
demandent une maîtrise des modifications avec gestion du risque, puis une vérification documentée avant la mise en
service d'un système informatisé. Le pharmacien responsable doit relire ces points lui-même : je ne les ai pas relus.

- **À avoir sous la main :** la conception de l'appli, la procédure interne de maîtrise des modifications
  [À COMPLÉTER PAR ELIXIR : référence de la procédure et numéro de la fiche de modification].
- **Où :** dans le système qualité de la société.
- **Coût :** aucun.
- **Délai habituel :** quelques jours pour la fiche et l'analyse de risque.
- **Ce que cela débloque :** la mise en production du premier lot du site, puis, avec l'étape 16, le pilote.
- **Contenu suffisant pour une appli qui ne contient aucune règle de commande :** description (version de l'appli,
  adresse du site affiché, autorisations demandées au téléphone, circuit des notifications) ; risques (commande perdue
  ou doublée lors d'une coupure de réseau, mauvais produit ouvert par le lecteur de code-barres, compte de
  démonstration, accès à l'administration, version ancienne de l'appli face à un site plus récent) ; habilitations (qui
  détient les comptes Apple et Google et les clés, qui publie) ; marche à suivre si l'appli est indisponible (site,
  logiciel de l'officine, téléphone).

### Étape 3 — Inscrire la société à l'Apple Developer Program (compte Organisation)

- **À avoir sous la main :** le numéro D-U-N-S ; la raison sociale exacte (Apple refuse les noms commerciaux et les
  établissements secondaires) ; le compte Apple de la présidente, avec la double authentification ; une adresse e-mail
  sur le nom de domaine de la société ; un numéro de téléphone professionnel ; l'adresse du site public de la société,
  en ligne et rattaché à son nom de domaine [À COMPLÉTER PAR ELIXIR : adresse du site public] ; une carte bancaire.
- **Où :** `developer.apple.com/programs/enroll/`.
- **Coût :** 99 USD par année d'adhésion, affiché en euros au moment de l'inscription.
- **Délai habituel :** Apple ne publie aucun délai. Les étapes sont : dépôt du dossier, vérification par Apple (qui
  peut joindre la présidente par téléphone ou par courriel), acceptation de l'accord de licence, paiement. La
  conception parle de « quelques jours à plusieurs semaines », sans garantie. L'hypothèse de 2 à 6 semaines retenue
  plus bas est une hypothèse de calendrier, pas un fait.
- **Ce que cela débloque :** les étapes 6 à 9, TestFlight et la soumission à l'App Store. **C'est le chemin
  critique : à déposer le jour même où le D-U-N-S est confirmé.**
- **Pièges :** un prénom ou un nom qui n'est pas le nom légal retarde l'acceptation (Apple l'écrit). Répondre au
  téléphone et aux courriels d'Apple pendant la vérification. Une appli gratuite sans achat intégré ne demande pas le
  contrat des applis payantes. Activer le renouvellement automatique s'il est proposé (Apple précise qu'il ne l'est
  que dans certains pays) : si l'adhésion expire, l'appli n'est plus téléchargeable, et elle le redevient dans les
  24 heures qui suivent le renouvellement (page d'Apple relue le 22/12/2026).

### Étape 4 — Ouvrir le compte Google Play Console de type Organisation

- **À avoir sous la main :** le numéro D-U-N-S ; le compte Google de la société ; la raison sociale et l'adresse (Google
  les reprend du profil de paiement, qui doit être de type organisation) ; le numéro de téléphone public de la
  société ; l'adresse de son site ; le nom d'un contact, avec son e-mail et son téléphone (non publiés) ; l'e-mail et le
  téléphone « développeur » (publiés) ; une carte bancaire qui ne soit pas prépayée ; une pièce d'identité de la
  personne qui crée le compte, que Google peut demander.
- **Où :** `play.google.com/console/signup`.
- **Coût :** 25 USD, une seule fois.
- **Délai habituel :** Google ne publie pas de délai. Compter de quelques jours à 2 semaines pour les vérifications
  (identité, site, e-mail et téléphone par code). C'est un ordre de grandeur, pas un engagement.
- **Ce que cela débloque :** les étapes 6, 7, 10 et 11, le test interne et la soumission à Google Play.
- **À faire dès la création :** déclarer le statut de commerçant (étape 6). Pour un compte nouveau, Google l'exige
  immédiatement.
- **Pièges :** Google vérifie le site de l'organisation. D'après l'aide officielle de Google, lue par extrait de
  recherche seulement, cela passe par l'outil Search Console et se fait tout seul si le même compte Google y est déjà
  propriétaire du site ; sinon, le propriétaire du site dans Search Console doit donner son accord : à constater à
  l'écran. Google affiche publiquement la raison sociale, l'adresse, le D-U-N-S, l'e-mail et le téléphone
  « développeur ». Un compte créé depuis plus d'un an et qui n'a jamais envoyé d'appli en relecture est tenu pour
  inactif : Google prévient par courriel (60, 30 puis 7 jours avant), puis ferme le compte sans rembourser les frais
  d'inscription (page de Google relue le 22/12/2026). Ne pas ouvrir le compte pour laisser ensuite le projet dormir.
- **Bonne nouvelle à confirmer :** l'obligation d'un test fermé avec 12 testeurs pendant 14 jours ne vise, d'après la
  page officielle, que les comptes personnels créés après le 13/11/2023. La page ne dit rien des comptes
  Organisation : l'écran d'accueil de la Play Console le dira dès la création.

### Étape 5 — Choisir le coffre et fixer la règle de rangement des secrets

Les étapes suivantes produisent des fichiers et des codes qui donnent le pouvoir d'envoyer des notifications au nom de
la société ou de publier une version de l'appli. Le dépôt du code est public : rien de cela ne doit y entrer, ni dans
un courriel, ni dans une messagerie.

- **À avoir sous la main :** un coffre de mots de passe de la société, avec au moins deux personnes habilitées
  [À COMPLÉTER PAR ELIXIR : coffre retenu et personnes habilitées].
- **Où :** dans ce coffre, et nulle part ailleurs.
- **Coût :** [À COMPLÉTER PAR ELIXIR : selon le coffre retenu].
- **Délai habituel :** une demi-journée.
- **Ce que cela débloque :** les étapes 8 à 12.

| Secret | D'où il vient | Où il est rangé | Où il sert |
|---|---|---|---|
| Identifiants et codes de secours des comptes Apple et Google | Étapes 3 et 4 | Coffre | Connexion aux comptes |
| Numéro D-U-N-S (ce n'est pas un secret, Google l'affiche ; il est rangé là pour être retrouvé) | Étape 1 | Coffre | Formulaires |
| Clé des notifications Apple (fichier `.p8`), avec son identifiant de clé et l'identifiant d'équipe | Étape 8 | Coffre | Variables de l'hébergeur du site (étape 12) |
| Fichier `google-services.json` | Étape 10 | Coffre | Poste qui fabrique l'appli Android, au moment de la fabrication seulement |
| Clé du compte de service Firebase (fichier JSON) | Étape 10 | Coffre | Trois valeurs recopiées dans les variables de l'hébergeur (étape 12) |
| Clé d'import Android (magasin de clés et ses deux mots de passe) | Étape 11 | Coffre | Poste qui fabrique l'appli Android |
| Certificat de distribution Apple | Étape 9 | Chez Apple si la signature est gérée par Apple ; sinon coffre | Poste qui fabrique l'appli iPhone |
| Adresses et codes des comptes de démonstration | Étape 14 | Coffre | Notes de relecture des deux stores |

Vérifié dans le dépôt : le fichier `.gitignore` de la coquille écarte déjà ces fichiers (`*.p8`, `*.p12`, `*.jks`,
`*.keystore`, `keystore.properties`, `google-services.json`, `GoogleService-Info.plist`, fichiers de compte de service,
`.env*`, profils de signature), et un contrôle (`npm run verifie`) recherche les fichiers interdits. Cette protection
ne remplace pas la règle : un secret ne se copie jamais dans le dossier du code.

### Étape 6 — Déclarer le statut de commerçant (règlement européen sur les services numériques)

Le règlement européen sur les services numériques oblige les stores à identifier les professionnels qui y proposent
des services. La société agit dans le cadre de son activité : elle se déclare commerçant. Les deux stores rappellent
que cette appréciation revient à la société.

**Chez Apple**

- **À avoir sous la main :** l'adresse (Apple reprend d'office celle du D-U-N-S) ; l'e-mail et le téléphone à publier ;
  un document récent prouvant la raison sociale et l'adresse (un extrait Kbis convient a priori) ; éventuellement des
  coordonnées bancaires, qu'Apple dit demander si elles ne sont pas déjà enregistrées (à constater à l'écran pour une
  appli gratuite).
- **Où :** App Store Connect, rubrique des accords et de la conformité. Rôle exigé : titulaire du compte ou
  administrateur.
- **Coût :** aucun.
- **Délai habituel :** e-mail et téléphone vérifiés par code sur le moment. Pour la vérification du document, Apple
  ne donne aucun délai : 1 à 3 jours est une hypothèse. Si le numéro ne peut pas recevoir de code, Apple propose une
  vérification manuelle.
- **Ce que cela débloque :** la diffusion dans l'Union européenne. Sans statut vérifié, Apple ne diffuse pas l'appli
  dans l'Union.
- **Ce qui devient public :** adresse, téléphone et e-mail, sur la fiche de l'appli dans les 27 pays de l'Union.

**Chez Google**

- **À avoir sous la main :** les mêmes coordonnées, et l'adresse d'une page de conditions d'utilisation de l'appli :
  Google demande aux commerçants un lien vers des conditions d'utilisation pour chaque appli
  [À COMPLÉTER PAR ELIXIR : adresse de la page des conditions d'utilisation ou des conditions générales de vente].
- **Où :** Play Console, dès la création du compte.
- **Coût :** aucun.
- **Délai habituel :** immédiat.
- **Ce que cela débloque :** le compte lui-même. Sanctions écrites en cas de défaut : blocage des mises à jour et
  retrait de l'appli.
- **Ce qui devient public :** à partir du 01/03/2027, coordonnées, numéro D-U-N-S et lien vers les conditions
  d'utilisation, pour les utilisateurs du monde entier ; nom du commerçant dans l'Espace économique européen et au
  Royaume-Uni.

### Étape 7 — Donner accès à l'équipe technique

- **À avoir sous la main :** l'adresse e-mail professionnelle de chaque personne qui fabriquera et enverra l'appli
  [À COMPLÉTER PAR ELIXIR : personnes et rôles].
- **Où :** App Store Connect, « Utilisateurs et accès » ; Play Console, « Utilisateurs et autorisations ».
- **Coût :** aucun.
- **Délai habituel :** une heure. L'invitation d'Apple expire 3 jours après son envoi et peut être renvoyée (page
  d'Apple relue le 22/12/2026). Celle de Google expire au bout de 30 jours (aide de Google, lue par extrait de
  recherche).
- **Ce que cela débloque :** les étapes 9, 11 et 17.
- **Choix des rôles chez Apple :** d'après les recherches préparatoires, le rôle « Développeur » envoie les versions
  d'essai mais ne soumet pas l'appli, et le rôle « Gestionnaire d'apps » (App Manager) soumet aussi : à constater à
  l'écran, le tableau officiel des droits n'a pas pu être relu case par case. Ce qui est relu : seuls le titulaire du
  compte et un administrateur peuvent créer la clé des notifications (étape 8). La présidente reste titulaire du
  compte : elle seule signe les accords et renouvelle l'adhésion. Chez Google, donner des droits limités à cette
  seule appli.
- **À inscrire dans la fiche qualité :** qui détient quel accès, et qui a le droit de publier.

### Étape 8 — Apple : enregistrer l'identifiant de l'appli et créer la clé des notifications

Pour envoyer une notification à un iPhone, le site de commande doit prouver à Apple qu'il agit pour la société. Cette
preuve est un petit fichier, la clé d'authentification du service de notifications d'Apple (APNs), dont le nom se
termine par `.p8`.

- **À avoir sous la main :** le compte Apple accepté (étape 3) ; le coffre (étape 5).
- **Où :** `developer.apple.com/account`, rubrique « Certificats, identifiants et profils ». D'abord « Identifiants » :
  enregistrer l'appli `fr.elixirpharma.commande` et cocher la capacité « Notifications push » (et « Domaines associés »
  si les liens qui ouvrent directement l'appli sont retenus). Ensuite « Clés » : créer une clé pour le service de
  notifications.
- **Coût :** aucun.
- **Délai habituel :** une heure.
- **Ce que cela débloque :** les notifications sur iPhone, et l'étape 12.
- **Trois éléments à ranger aussitôt dans le coffre :** le fichier `.p8` ; l'identifiant de la clé (10 caractères) ;
  l'identifiant d'équipe de la société (10 caractères).
- **Pièges :** le fichier `.p8` ne se télécharge qu'une seule fois (Apple l'écrit : il n'est pas conservé dans le
  compte) : le ranger dans le coffre avant de fermer la page. Rôle exigé : titulaire du compte ou administrateur. La clé
  n'expire pas, mais se révoque : en cas de doute sur une fuite, en créer une nouvelle, la mettre en service, puis
  révoquer l'ancienne. Les pages d'Apple se contredisent sur le choix d'un environnement (essai ou production) à la
  création : si l'écran le demande, choisir une clé valable pour les deux, ou créer deux clés.

### Étape 9 — Apple : certificats et profils de signature

Chaque version envoyée à Apple est signée au nom de la société. Le projet iPhone du dépôt est réglé sur la signature
automatique : Apple crée et garde lui-même le certificat de distribution, et personne n'a de fichier à faire circuler.

- **À avoir sous la main :** un Mac avec Xcode 27 ; l'accès de l'équipe technique (étape 7), avec l'autorisation
  d'utiliser les certificats gérés par Apple, à accorder dans « Utilisateurs et accès ».
- **Où :** dans Xcode, au moment de fabriquer l'archive ; la fiche de l'appli se crée dans App Store Connect (nom,
  langue principale française, identifiant).
- **Coût :** aucun.
- **Délai habituel :** une heure.
- **Ce que cela débloque :** le premier envoi à TestFlight (étape 17).
- **Points techniques à contrôler avant le premier envoi (vérifiés dans le dépôt) :** le droit aux notifications du
  projet est aujourd'hui réglé sur « développement » et doit être « production » dans l'archive envoyée ; l'identifiant
  d'équipe n'est pas inscrit dans le projet et se fournit au moment de l'archive, hors dépôt.
- **Si la signature automatique n'est pas possible** (envoi par un automate, par exemple) : un certificat de
  distribution exporté (fichier `.p12` et son mot de passe) et un profil de distribution, rangés dans le coffre.

### Étape 10 — Google : créer le projet Firebase pour les notifications Android

Sur Android, les notifications passent par un service de Google appelé Firebase. Il ne sert ici qu'à les acheminer.

- **À avoir sous la main :** le compte Google de la société ; le coffre.
- **Où :** `console.firebase.google.com`. Créer un projet ; **refuser Google Analytics** quand l'écran le propose ;
  ajouter une application Android avec l'identifiant `fr.elixirpharma.commande` ; télécharger le fichier
  `google-services.json` ; puis, dans les paramètres du projet, rubrique des comptes de service, générer une clé privée
  (fichier JSON).
- **Coût :** l'acheminement des notifications est gratuit (à revérifier le jour de la création).
- **Délai habituel :** une heure.
- **Ce que cela débloque :** les notifications sur Android, et l'étape 12.
- **Deux fichiers à ranger dans le coffre :** `google-services.json`, qui identifie le projet et sera posé dans
  l'appli Android au moment de sa fabrication seulement ; la clé du compte de service, qui autorise le site à envoyer
  des notifications et ne doit jamais quitter le coffre, sauf pour l'étape 12.
- **Pièges :** si le projet est créé sous une organisation Google récente, la création d'une clé de compte de service
  peut être bloquée par défaut et demander une dérogation de l'administrateur (d'après les recherches préparatoires, à
  constater). Ne pas ajouter d'application iPhone dans Firebase : l'iPhone passe par Apple directement. Accepter les
  conditions de traitement des données de Firebase au nom de la société, et inscrire Google parmi les sous-traitants
  dans le registre des traitements.
- **Ce que l'appli fait réellement (vérifié dans le dépôt) :** la collecte d'analyse de Firebase est désactivée dans
  l'appli Android, et Firebase reste muet tant que la pharmacie n'a pas activé les notifications. Tant que le fichier
  `google-services.json` est absent, l'appli se fabrique sans Firebase et les notifications Android ne fonctionnent pas.

### Étape 11 — Google : signature Android (clé d'import et Play App Signing)

Google signe lui-même l'appli remise aux pharmacies, avec des clés qu'il garde (« Play App Signing » : une appli
nouvelle y est inscrite d'office). La société, elle, signe chaque version qu'elle envoie avec une autre clé, la clé
d'import.

- **À avoir sous la main :** le compte Play Console (étape 4) ; le poste qui fabrique l'appli Android ; le coffre.
- **Où :** la clé d'import se crée sur le poste de fabrication (Android Studio) ; Play App Signing s'accepte dans la
  Play Console au moment de créer l'appli.
- **Coût :** aucun.
- **Délai habituel :** une heure.
- **Ce que cela débloque :** le premier envoi en test interne (étape 17).
- **À ranger dans le coffre :** le magasin de clés et ses deux mots de passe. Si la clé d'import est perdue ou
  compromise, la société n'est pas bloquée : la Play Console permet d'en demander le remplacement.
- **À noter pour plus tard :** les empreintes des clés de signature tenues par Google (page « Signature
  d'application » de la Play Console) serviront aux liens qui ouvrent directement l'appli. Ce ne sont pas des secrets,
  mais ce sont bien ces empreintes-là qu'il faut publier, pas celle de la clé d'import. Pour une appli nouvelle,
  Google inscrit désormais d'office une signature à plusieurs clés et demande de relever les empreintes de trois
  clés : les relever toutes (page de Google relue le 22/12/2026).

### Étape 12 — Ranger les secrets dans les variables d'environnement de l'hébergeur du site

C'est le site de commande, et non l'appli, qui envoie les notifications. Il a donc besoin des clés des étapes 8 et 10.
Elles se saisissent dans les réglages de l'hébergeur du site (Netlify, d'après la configuration du dépôt), jamais dans
le code.

- **À avoir sous la main :** le coffre ; l'accès aux réglages de l'hébergeur
  [À COMPLÉTER PAR ELIXIR : personnes habilitées à modifier les variables de l'hébergeur].
- **Où :** réglages du site chez l'hébergeur, rubrique des variables d'environnement.
- **Coût :** aucun.
- **Délai habituel :** une heure, essai compris.
- **Ce que cela débloque :** l'envoi réel des notifications aux téléphones, donc le pilote.

| Variable | Contenu | Vient de |
|---|---|---|
| `APNS_KEY_P8` | Le contenu du fichier `.p8` | Étape 8 |
| `APNS_KEY_ID` | L'identifiant de la clé | Étape 8 |
| `APNS_TEAM_ID` | L'identifiant d'équipe | Étape 8 |
| `APNS_TOPIC` | Facultative ; par défaut `fr.elixirpharma.commande` | — |
| `FCM_PROJECT_ID` | L'identifiant du projet Firebase | Étape 10 |
| `FCM_CLIENT_EMAIL` | L'adresse du compte de service | Étape 10 |
| `FCM_PRIVATE_KEY` | La clé privée du compte de service | Étape 10 |

Ces noms sont ceux que le code du site attend (vérifié dans `netlify/functions/_push-natif.js` et
`docs/notifications.md`). Quatre règles :

1. **Le code d'abord, les variables ensuite.** Le site doit déjà contenir la version qui sait envoyer aux applis.
2. **Seulement trois valeurs du compte de service**, pas le fichier JSON entier : l'ensemble des variables des
   fonctions du site est plafonné à 4 Ko par l'hébergeur. L'équipe technique mesure le total avant l'activation.
3. **Portée limitée à la production.** Le fichier de configuration du site indique que les versions d'aperçu utilisent
   aujourd'hui les variables de production : la restriction est donc à régler explicitement pour ces sept variables
   [À COMPLÉTER PAR ELIXIR : vérifier que l'offre souscrite chez l'hébergeur permet de limiter la portée d'une variable].
4. **Aucune copie ailleurs** : ni dans un fichier du projet, ni dans une consigne donnée à un outil d'écriture de code.

### Étape 13 — Mettre en ligne la politique de confidentialité, les mentions légales et la page de suppression de compte

Vérifié dans le code le 22/12/2026 : le site n'a aujourd'hui ni page de mentions légales, ni politique de
confidentialité, ni formulaire de suppression de compte. La seule mention est un encart « Vos données » dans le panneau
des notifications, qui renvoie vers l'adresse de contact. Les deux stores exigent une politique de confidentialité
publique. La suppression de compte, elle, n'est exigée par les textes d'Apple et de Google que pour les applis qui
permettent de créer un compte. Ici, les comptes sont ouverts par la société : l'obligation est donc incertaine. Mais
Google compte aussi comme création de compte le fait de renvoyer l'utilisateur vers un parcours d'ouverture de compte
hors de l'appli, ce que fait aujourd'hui le lien « Devenez client », et il demande à tous les éditeurs de répondre aux
questions sur la suppression des données. La conception retient donc, par prudence, le formulaire dans l'appli et la
page publique.

- **À avoir sous la main :** les informations légales de la société ; la liste des sous-traitants ; les durées de
  conservation ; le registre des traitements.
- **Où :** une page publique du site, lisible sans avoir de compte ni s'identifier, dans le monde entier, et qui ne
  soit pas un fichier PDF [À COMPLÉTER PAR ELIXIR : adresse de la page]. Elle doit être liée à trois endroits : la
  fiche de chaque store, l'écran de connexion de l'appli (avant la saisie de l'e-mail) et la rubrique « Mon compte ».
  La page affichée quand l'appli n'a pas de réseau, elle, porte déjà le nom, l'adresse e-mail et le téléphone de la
  société ; le contrôle du dépôt y interdit aujourd'hui tout lien vers un site.
- **Coût :** aucun, hors relecture juridique éventuelle.
- **Délai habituel :** 1 à 2 semaines de rédaction et de relecture. À lancer dès la première semaine : cette étape ne
  dépend d'aucun compte.
- **Ce que cela débloque :** les déclarations de confidentialité des deux stores et les deux soumissions.
- **Brouillons :** les textes proposés pour ces deux pages sont dans le document
  `confidentialite-et-suppression-de-compte.md` de ce dossier. Ce qui suit n'en retient que la démarche.

**Ce que la politique de confidentialité doit décrire, d'après ce que le site fait réellement (vérifié dans le code) :**

- les données du compte : adresse e-mail de connexion, nom et code CIP de l'officine ;
- les commandes, les favoris et les alertes de retour en stock ;
- les recherches faites dans le catalogue (le site les enregistre avec le code CIP de l'officine) ;
- les justificatifs joints à une commande (fichier ou photo), transmis au laboratoire concerné ;
- l'identifiant de l'appareil utilisé pour les notifications, transmis à Apple (iPhone) ou à Google (Android) ;
- l'appareil photo, utilisé seulement pour lire un code-barres et photographier un justificatif, à la demande ;
- l'absence de publicité, de traceur publicitaire et d'outil de mesure d'audience ;
- l'assistant conversationnel du site, masqué dans l'appli pour la première version : à mentionner pour le site, avec
  son sous-traitant, pas comme une fonction de l'appli.

**Ce que je ne peux pas établir et qu'il faut compléter :**

- [À COMPLÉTER PAR ELIXIR : dénomination, forme, capital, siège, numéro RCS, numéro de TVA, directeur de la publication]
- [À COMPLÉTER PAR ELIXIR : statut réglementaire exact de l'établissement, autorité qui a délivré l'autorisation, numéro et date]
- [À COMPLÉTER PAR ELIXIR : nom du pharmacien responsable et numéro d'inscription à l'Ordre, si la société choisit de les publier]
- [À COMPLÉTER PAR ELIXIR : liste des hébergeurs et sous-traitants, pays d'hébergement, transferts hors de l'Union européenne et leur fondement]
- [À COMPLÉTER PAR ELIXIR : durée de conservation de chaque catégorie de données]
- [À COMPLÉTER PAR ELIXIR : nom et coordonnées du délégué à la protection des données, ou de la personne chargée de ces demandes]
- [À COMPLÉTER PAR ELIXIR : qualification des ordonnances jointes — données de santé ou non — signée par le pharmacien responsable et le référent en protection des données]

**La suppression de compte, à deux endroits :**

- dans l'appli, rubrique « Mon compte » : un formulaire (et non un simple lien vers une adresse e-mail), avec un
  accusé de réception et le délai annoncé [À COMPLÉTER PAR ELIXIR : délai de traitement ; le règlement européen sur la
  protection des données prévoit en principe un mois] ;
- sur une page publique, celle que Google demande, qui nomme l'appli ou la société telle qu'elle apparaît sur la
  fiche, met la demande bien en vue et s'utilise sans avoir l'appli [À COMPLÉTER PAR ELIXIR : adresse de la page].

Les deux doivent dire la vérité sur ce qui est effacé et ce qui est gardé. D'après la critique réglementaire, un
distributeur en gros conserve les enregistrements de ses transactions et ses factures pendant des durées légales
[À COMPLÉTER PAR ELIXIR : durées, à faire confirmer par le pharmacien responsable et l'expert-comptable]. La demande
ferme donc l'accès et efface les données du compte en ligne (adresse de connexion, appareils, favoris, alertes), sans
effacer les commandes ni les factures. La procédure interne doit aussi retirer l'adresse de la fiche cliente : sinon,
d'après le code, le compte se recrée à la connexion suivante.

### Étape 14 — Valider puis faire construire le compte de démonstration

Apple et Google essaient l'appli avant de la publier. Les comptes étant ouverts par la société, les relecteurs ne
peuvent pas en créer un, et ils ne reçoivent pas le code envoyé par e-mail. Les deux stores demandent donc un compte
qui fonctionne en permanence, avec un code fixe. Vérifié dans le code : ce compte n'existe pas encore.

- **À avoir sous la main :** la conception (section 10 e) ; l'avis du pharmacien responsable.
- **Où :** la décision se prend en réunion ; la réalisation touche le circuit des commandes du site et demande l'accord
  écrit de la présidente avant toute ligne de code.
- **Coût :** aucun.
- **Délai habituel :** 2 à 3 semaines entre l'accord et la mise en service (estimation, non mesurée).
- **Ce que cela débloque :** l'essai TestFlight avec des pharmacies (Apple relit la première version d'essai ouverte à
  des personnes extérieures à l'équipe), puis les deux soumissions.

**Ce que la présidente valide :**

1. Aucune commande de ce compte ne part : ni enregistrement réel, ni e-mail à l'équipe, ni transmission aux
   logiciels de la société, ni envoi à un laboratoire. Un bandeau permanent l'annonce à l'écran.
2. Le catalogue de démonstration ne contient **aucun médicament** ni aucun nom de laboratoire pharmaceutique
   (parapharmacie, hygiène, produits fictifs). La même règle vaut pour la fiche, les captures d'écran et les mots-clés.
   Validation écrite du pharmacien responsable.
3. Le code fixe est tenu pour connu de tiers. Il ne change qu'en mettant à jour le même jour les notes de relecture
   des deux stores. Chaque connexion est journalisée.
4. Deux comptes distincts, un par store, pour que le relecteur d'Apple ne voie jamais un appareil Android dans la
   liste des appareils.
5. Le compte reste ouvert tant que l'appli est publiée : les stores relisent chaque mise à jour.

**Ce que le relecteur doit pouvoir essayer :** une notification d'essai, un document PDF d'exemple, trois codes-barres
d'exemple joints aux notes de relecture, des commandes d'exemple dans « Mes commandes ».

### Étape 15 — Réunir les pièces justificatives

Les relecteurs ne connaissent pas la distribution pharmaceutique française. Apple écrit que, dans les secteurs
réglementés, l'appli doit être présentée par la société qui rend le service, et que les justificatifs se joignent à la
soumission. Google interdit les applis qui facilitent la vente de médicaments de prescription sans ordonnance et ne
prévoit pas d'exception écrite pour la vente entre professionnels : il faut pouvoir répondre vite, pièces à l'appui.

- **À avoir sous la main, en version numérisée :**
  - l'autorisation d'ouverture de l'établissement pharmaceutique
    [À COMPLÉTER PAR ELIXIR : intitulé exact, autorité de délivrance, numéro et date] ;
  - le certificat de bonnes pratiques de distribution en gros, si la société en détient un
    [À COMPLÉTER PAR ELIXIR : existence, numéro et date] ;
  - un extrait Kbis récent ;
  - le justificatif d'inscription du pharmacien responsable à l'Ordre [À COMPLÉTER PAR ELIXIR : section et numéro] ;
  - une note d'une page, en anglais, expliquant le circuit : la société vend à des pharmacies d'officine autorisées,
    les comptes sont ouverts par elle après vérification de l'officine, aucune vente au public, aucun paiement dans
    l'appli, les biens sont physiques et facturés hors de l'appli ;
  - une traduction anglaise, d'une page, de l'autorisation.
- **Où :** dans App Store Connect, les fichiers se joignent à la soumission et s'annoncent dans les notes de
  relecture. Dans la Play Console, aucun champ ne les reçoit d'office : ils servent à répondre à une demande ou à un
  refus.
- **Coût :** celui d'une traduction, si la société la confie à un traducteur [À COMPLÉTER PAR ELIXIR].
- **Délai habituel :** quelques jours.
- **Ce que cela débloque :** une réponse immédiate aux questions des relecteurs, donc un aller-retour plus court.
- **À vérifier :** le titulaire de l'autorisation est bien la même personne morale que celle des deux comptes
  développeur et du D-U-N-S. Faire dire au pharmacien responsable si le catalogue contient des stupéfiants ou des
  psychotropes : la règle d'Apple sur les substances contrôlées (1.4.3) n'excepte, pour ce qui concerne la société,
  que les « pharmacies autorisées », sans citer les distributeurs en gros.

### Étape 16 — Qualité pharmaceutique : faire approuver la vérification avant le pilote

Le pilote avec des pharmacies est déjà une mise en service : de vraies commandes de médicaments passeront par l'appli.

- **À avoir sous la main :** la fiche de modification (étape 2) ; les versions d'essai de l'appli ; le protocole
  d'essais.
- **Où :** dans le système qualité ; les essais se font sur de vrais téléphones.
- **Coût :** aucun.
- **Délai habituel :** 1 semaine entre les essais et la signature.
- **Ce que cela débloque :** l'ouverture de l'appli à des pharmacies pilotes, puis la publication.
- **Essais à tracer, proposés par la critique réglementaire :** une même commande passée dans l'appli et dans le
  navigateur donne le même enregistrement jusqu'au bout de la chaîne ; une coupure de réseau pendant l'envoi ne perd
  ni ne double la commande ; un code-barres lu ouvre le bon produit et n'ajoute rien au panier sans confirmation ; le
  compte de démonstration n'écrit rien, et un compte réel n'est jamais traité comme un compte de démonstration ;
  l'administration reste inaccessible dans l'appli.
- **Signature :** rapport approuvé par le pharmacien responsable
  [À COMPLÉTER PAR ELIXIR : nom du pharmacien responsable et référence du rapport]. La vérification se refait à chaque
  changement important : nouvelle fonction de l'appli, nouvelle version du socle technique.

### Étape 17 — Essais : TestFlight (Apple) et test interne (Google)

**TestFlight, en deux temps**

- **Essai interne :** jusqu'à 100 personnes, toutes membres de l'équipe du compte développeur. Pas de relecture
  d'Apple. Une pharmacie ne peut pas être testeur interne.
- **Essai externe :** jusqu'à 10 000 testeurs, invités par e-mail ou par lien. La première version doit être approuvée
  par Apple pour TestFlight : il faut donc une description, des informations de relecture et le compte de
  démonstration. C'est pourquoi l'étape 14 passe avant.
- **À avoir sous la main :** la liste des pharmacies pilotes et l'adresse e-mail de chaque testeur
  [À COMPLÉTER PAR ELIXIR : pharmacies pilotes].
- **Où :** App Store Connect, onglet TestFlight ; les testeurs installent l'application TestFlight sur leur iPhone.
- **Coût :** aucun.
- **Délai habituel :** l'essai interne démarre le jour de l'envoi ; la relecture de la première version d'essai
  externe n'a pas de délai publié (un à quelques jours, ordre de grandeur à revérifier). Une version d'essai cesse
  d'être disponible au bout de 90 jours (page d'Apple relue le 22/12/2026) : prévoir un nouvel envoi si le pilote dure.

**Test interne de Google**

- Jusqu'à 100 testeurs par appli, désignés par leur adresse e-mail Google. Une version envoyée est disponible en
  quelques minutes, et Google écrit que ces tests peuvent ne pas passer par la relecture habituelle.
- Les pharmacies pilotes peuvent y participer, avec une adresse Google.
- **Où :** Play Console, « Tests », « Tests internes ».
- **Coût :** aucun.
- **Délai habituel :** le jour même.
- Un test fermé ou ouvert demanderait, lui, que les déclarations de la Play Console soient remplies (d'après les
  recherches préparatoires ; la page relue ne le dit pas, à constater à l'écran).

**Ce que les essais débloquent :** la preuve, sur de vrais téléphones, que les notifications arrivent, que le lecteur
de code-barres ouvre le bon produit, que les documents s'ouvrent et que l'appli se comporte bien sans réseau. Sans
l'étape 16, ces essais restent limités à l'équipe et au compte de démonstration : aucune vraie commande.

### Étape 18 — Soumettre à l'App Store

- **À avoir sous la main :** une version essayée ; la fiche (textes et captures, sans aucun médicament) ; l'adresse de
  la politique de confidentialité ; les réponses sur les données collectées, la classification d'âge et le
  chiffrement ; les notes de relecture en anglais, avec le compte de démonstration ; les pièces de l'étape 15 ; un
  numéro où la présidente ou l'équipe répond pendant la relecture. Ces textes figurent dans les autres documents de ce
  dossier.
- **Où :** App Store Connect.
- **Coût :** aucun.
- **Délai habituel :** Apple indique relire au moins la moitié des soumissions en moins de 24 heures et 90 % en moins
  de 48 heures. Prévoir au moins un aller-retour : une appli réservée aux clientes d'une entreprise (règle 3.2) et une
  appli qui affiche un site (règle 4.2) sont deux motifs de refus connus.
- **Ce que cela débloque :** la publication sur iPhone. Choisir la mise en ligne manuelle après acceptation, pour
  publier les deux stores le même jour.
- **En cas de refus pour diffusion publique :** appliquer la décision n° 7 de l'étape 0 (distribution non répertoriée).
  Ne jamais répondre à un refus en cachant une partie de l'appli aux relecteurs.

### Étape 19 — Soumettre à Google Play (production)

- **À avoir sous la main :** la rubrique « Contenu de l'application » entièrement remplie (politique de
  confidentialité, accès à l'appli avec le compte de démonstration, publicités, classification du contenu, public
  visé, sécurité des données, déclaration sur les applis de santé, fonctions financières) ; la fiche ; l'adresse de la
  page de suppression de compte ; le lien vers les conditions d'utilisation ; les pays de diffusion
  [À COMPLÉTER PAR ELIXIR : pays de diffusion].
- **Où :** Play Console, « Production ».
- **Coût :** aucun.
- **Délai habituel :** Google ne s'engage sur aucun délai. Il écrit que, pour certains comptes et certaines applis,
  la relecture peut prendre jusqu'à 7 jours, voire plus dans des cas exceptionnels (page relue le 22/12/2026), sans
  dire lesquels : compter 7 jours pour un compte nouveau. Prévoir un aller-retour sur la question des médicaments de
  prescription.
- **Ce que cela débloque :** la publication sur Android.

### Étape 20 — Après la publication : ce qui revient

| Rythme | Tâche | Qui |
|---|---|---|
| Chaque jour, par un automate | Connexion d'essai des comptes de démonstration, avec alerte en cas d'échec | Équipe technique |
| Chaque semaine | Lecture des messages d'App Store Connect et de la Play Console (les avis de non-conformité arrivent sur les comptes de la société) | [À COMPLÉTER PAR ELIXIR] |
| À chaque évolution du site touchant les données ou les notifications | Mise à jour des déclarations de confidentialité des deux stores et de la politique de confidentialité | Présidente et équipe technique |
| À chaque nouvelle fonction de l'appli | Nouvelle version soumise aux stores, et nouvelle vérification qualité | Équipe technique et pharmacien responsable |
| Chaque trimestre | Lecture des annonces de règles d'Apple et de Google | Équipe technique |
| Chaque année | Renouvellement de l'adhésion Apple (99 USD), montée de version du socle technique, essais sur téléphones, nouvelle soumission | Présidente et équipe technique |

## 4. Calendrier réaliste

Les semaines sont comptées à partir du démarrage. À titre d'exemple, si la semaine 1 est celle du lundi 4 janvier 2027,
la semaine 8 est celle du 22 février et la semaine 10 celle du 8 mars. Ce calendrier suppose que le D-U-N-S existe déjà
et que sa fiche est exacte. **Les durées de vérification d'Apple et de Google sont des hypothèses : aucun des deux ne
s'engage sur un délai.**

| Semaine | Démarches de la présidente | En parallèle (équipe technique, pharmacien responsable) |
|---|---|---|
| S1 | Décisions de l'étape 0. Recherche du D-U-N-S (étape 1). Dépôt du dossier Apple (étape 3) et création du compte Google avec déclaration de commerçant (étapes 4 et 6). Choix du coffre (étape 5). | Fiche de modification et analyse de risque (étape 2). Début de la rédaction des pages légales (étape 13). |
| S2 | Réponses aux vérifications de Google et d'Apple. Accord écrit sur le compte de démonstration (étape 14). | Conception détaillée du compte de démonstration. Suite du développement. |
| S3 | Compte Google prêt (hypothèse) : accès de l'équipe (étape 7), projet Firebase (étape 10). Réunion des pièces justificatives (étape 15). | Clé d'import et premier envoi en test interne Android (étapes 11 et 17). |
| S4 | Relecture des pages légales avec le pharmacien responsable. | Essais Android en équipe. Réalisation du compte de démonstration. |
| S5 | Compte Apple accepté (hypothèse) : paiement, accords, statut de commerçant (étape 6), accès de l'équipe (étape 7), identifiant et clé des notifications (étape 8). | Signature Apple et premier envoi à TestFlight, en équipe (étapes 9 et 17). Variables de l'hébergeur (étape 12). |
| S6 | Mise en ligne des pages légales et de la page de suppression de compte (étape 13). | Compte de démonstration en service. Essais tracés sur téléphones. |
| S7 | Approbation du rapport de vérification par le pharmacien responsable (étape 16). | Envoi de la version d'essai externe à Apple (relecture bêta). Ouverture aux pharmacies pilotes. |
| S8 | Bilan du pilote. Accord pour soumettre. | Soumission aux deux stores (étapes 18 et 19). |
| S9 à S10 | Réponses aux relecteurs, pièces à l'appui. Décision de repli si Apple l'impose. | Corrections et second passage. Publication. |

**Fourchette :** environ 10 semaines dans l'hypothèse ci-dessus ; 6 à 7 semaines si Apple accepte le dossier en
quelques jours et si le compte de démonstration est prêt plus tôt ; 14 semaines ou plus si le D-U-N-S est à créer ou à
corriger (jusqu'à 30 jours de plus) ou si la vérification d'Apple dure.

### Le chemin critique

1. **D-U-N-S exact → inscription Apple acceptée → identifiant et clé des notifications → première version sur
   TestFlight → relecture de la version d'essai → pilote → relecture de l'App Store, avec un aller-retour.** Chaque
   jour perdu avant le dépôt du dossier Apple est un jour perdu à la fin. Rien, dans cette chaîne, n'attend le code :
   le dossier Apple se dépose dès la semaine 1.
2. **Si Apple répond vite, le chemin critique change de place.** Il passe alors par ce qui ne dépend d'aucun compte :
   l'accord sur le compte de démonstration et sa réalisation, les pages légales en ligne, et le rapport de
   vérification approuvé par le pharmacien responsable. Ces trois chantiers démarrent donc eux aussi en semaine 1.
3. **Le côté Google n'est pas sur le chemin critique**, sauf refus lié aux médicaments de prescription. Il a en
   revanche deux dates butoirs propres, ci-dessous : le 01/02/2027 et avril 2027.

Dans l'exemple ci-dessus, la publication tombe dans la première quinzaine de mars 2027 (semaines 9 et 10), soit après
les échéances de janvier à mars de la section 5, que la première version doit donc déjà respecter, et juste avant
celles d'avril 2027. Si elle glisse au-delà de la fin mars, la version publiée doit aussi respecter ces dernières.

## 5. Échéances des stores à surveiller en 2027

| Date | Store | Échéance | Conséquence pour l'appli | Source |
|---|---|---|---|---|
| 12/01/2027 | Apple | Déclarations de classification d'âge complétées pour toutes les applis (deux nouvelles rubriques : position partagée, rencontres et relations) | L'appli n'a aucune de ces fonctions. Répondre au questionnaire à jour en créant la fiche. | Annonce d'Apple du 02/11/2026, relue le 22/12/2026 |
| 01/02/2027 | Google | Une mise à jour qui n'accepte pas les pages mémoire de 16 Ko ne peut plus être publiée (applis visant Android 15 ou plus ; l'exigence vaut déjà pour une appli nouvelle) | Le lecteur de code-barres s'appuie sur des composants compilés : contrôle à faire dès la première version, puis sur chaque version avant envoi. | Page officielle lue le 22/12/2026 |
| 01/02/2027 | Google | Date limite de déclaration du statut de commerçant pour les comptes existants | Sans objet si le compte est neuf : la déclaration se fait à la création (étape 6). | Page officielle lue le 22/12/2026 |
| 15/02/2027 | Google | Seuils d'utilisation de la mémoire et d'optimisation du code | À suivre dans la Play Console dès le test interne. | Page officielle lue le 22/12/2026 |
| 01/03/2027 | Google | Affichage public des coordonnées du commerçant, du D-U-N-S et du lien vers les conditions d'utilisation | Coordonnées et page de conditions d'utilisation prêtes avant cette date. | Page officielle lue le 22/12/2026 |
| Avril 2027 (jour non publié) | Apple | Les applis envoyées doivent être fabriquées avec les outils de la génération iOS 27 | Le projet est déjà prévu pour Xcode 27. À recontrôler à chaque envoi. | Annonce d'Apple du 09/09/2026, relue le 22/12/2026 |
| Avril 2027 (jour non publié) | Google | Restauration automatique de la connexion sur un nouveau téléphone (« Zero-Tap Sign-In ») pour toute appli avec connexion | N'est pas dans la première version. La conception prévoit un lot dédié, à livrer mi-mars 2027. Google dit appliquer d'office certaines exemptions (santé notamment) et prévenir les applis non conformes : ne pas compter dessus. | Page officielle lue le 22/12/2026 |
| Fin août 2027 (probable, non annoncé) | Google | Relèvement annuel du niveau Android exigé pour les nouvelles versions | L'appli vise déjà le niveau 37, au-dessus du niveau 36 exigé depuis le 31/08/2026. À vérifier seulement. | Page officielle lue le 22/12/2026 ; la date de 2027 est une déduction |
| Courant 2027 | Google | Extension mondiale de la vérification d'identité des développeurs Android | Déjà couverte par un compte Organisation vérifié, d'après les recherches préparatoires. À revérifier. | Recherches préparatoires |
| Date anniversaire de l'adhésion | Apple | Renouvellement annuel, 99 USD | Sans renouvellement, l'appli n'est plus téléchargeable. Activer le renouvellement automatique s'il est proposé. | Page officielle lue le 22/12/2026 |
| En permanence | Apple et Google | Comptes de démonstration valides, coordonnées publiques en service | Un code périmé ou un numéro coupé peut valoir un refus ou un retrait. | Pages officielles citées dans les critiques |

## 6. Ce qui a été vérifié dans le code le 22/12/2026

Ces constats fondent les affirmations de ce document sur ce que l'appli fait et collecte. Ils décrivent la branche de
travail telle qu'elle était ce jour-là : le code avance encore, et rien de ce qui concerne l'appli n'est en ligne.

- L'appli Android ne déclare elle-même qu'une autorisation, l'accès à Internet. L'appareil photo et les notifications
  sont ajoutés par les composants du lecteur de code-barres et des notifications, et demandés à la pharmacie au
  moment de l'usage. Ces composants ajoutent aussi l'état du réseau et le vibreur (vérifié dans la liste complète des
  autorisations de l'appli fabriquée).
- La sauvegarde automatique d'Android est désactivée, pour que la session d'une pharmacie ne parte pas sur un autre
  téléphone.
- Firebase : démarrage automatique désactivé et collecte d'analyse désactivée. Aucun composant Firebase dans l'appli
  iPhone.
- Aucun outil de publicité ni de mesure d'audience, ni dans la coquille ni dans le site (recherche des outils courants :
  aucun résultat).
- iPhone seul ; texte d'autorisation de l'appareil photo en français, citant les deux usages (code-barres,
  justificatif) ; déclaration de confidentialité du projet sans aucun suivi ; chiffrement limité à celui du système.
- Dans l'appli, l'assistant conversationnel, l'import de fichier par intelligence artificielle, l'administration et le
  CRM sont masqués ou inaccessibles.
- N'existent pas encore dans le code : le lecteur de code-barres côté site, les pages légales, le formulaire de
  suppression de compte, le compte de démonstration. Le lien « Devenez client » ouvre encore un formulaire extérieur.
- Notifications des applis : l'envoi par le site est écrit, mais pas encore en ligne, et il attend les clés des
  étapes 8 et 10 ; le parcours d'activation dans l'appli était en cours d'écriture au moment de la relecture. Rien de
  cela n'a été essayé sur un vrai téléphone.

## 7. Sources officielles consultées le 22/12/2026

Aucune recherche n'a porté sur le nom de la société, de son site ou d'une personne.

- Apple, inscription au programme : `https://developer.apple.com/programs/enroll/`
- Apple, numéro D-U-N-S : `https://developer.apple.com/help/account/membership/D-U-N-S/`
- Apple, statut de commerçant : `https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/`
- Apple, exigences à venir : `https://developer.apple.com/news/upcoming-requirements/`
- Apple, annonce du 02/11/2026 sur la classification d'âge : `https://developer.apple.com/news/?id=yxkh08us`
- Apple, annonce du 09/09/2026 sur les outils exigés en avril 2027 : `https://developer.apple.com/news/?id=k1mtkt1k`
- Apple, clé des notifications : `https://developer.apple.com/help/account/capabilities/communicate-with-apns-using-authentication-tokens`
- Apple, création d'une clé : `https://developer.apple.com/help/account/keys/create-a-private-key`
- Apple, TestFlight : `https://developer.apple.com/testflight/` et `https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/`
- Apple, relecture des applis : `https://developer.apple.com/distribute/app-review/`
- Apple, règles de relecture (1.4.3, 2.3.10, 4.2, 4.5.4, 5.1.1, 5.1.2) : `https://developer.apple.com/app-store/review/guidelines/`
- Apple, distribution non répertoriée : `https://developer.apple.com/support/unlisted-app-distribution/`
- Apple, renouvellement de l'adhésion : `https://developer.apple.com/support/renewal/`
- Apple, invitation des membres de l'équipe : `https://developer.apple.com/help/app-store-connect/manage-your-team/add-and-edit-users/`
- Apple, nom et identifiant de l'appli : `https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/`
- Google, informations exigées pour un compte : `https://support.google.com/googleplay/android-developer/answer/13628312`
- Google, création du compte et frais : `https://support.google.com/googleplay/android-developer/answer/6112435`
- Google, statut de commerçant : `https://support.google.com/googleplay/android-developer/answer/17594752`
- Google, exigences de qualité technique : `https://support.google.com/googleplay/android-developer/answer/17492799`
- Google, niveau Android exigé : `https://support.google.com/googleplay/android-developer/answer/11926878`
- Google, test fermé des comptes personnels : `https://support.google.com/googleplay/android-developer/answer/14151465`
- Google, pistes de test : `https://support.google.com/googleplay/android-developer/answer/9845334`
- Google, Play App Signing : `https://support.google.com/googleplay/android-developer/answer/9842756`
- Google, suppression de compte : `https://support.google.com/googleplay/android-developer/answer/13327111`
- Google, fermeture des comptes inactifs : `https://support.google.com/googleplay/android-developer/answer/11605267`
- Google, publication et délais de relecture : `https://support.google.com/googleplay/android-developer/answer/9859751`
- Google, contenus et services de santé (médicaments de prescription) : `https://support.google.com/googleplay/android-developer/answer/16679511`
- Google, fiche de l'appli et limites de caractères : `https://support.google.com/googleplay/android-developer/answer/9859152`
- Android, pages mémoire de 16 Ko : `https://developer.android.com/guide/practices/page-sizes`

Lues seulement par extrait de recherche, donc à relire avant de s'y fier : l'aide de Google sur la vérification du
site de l'organisation (`https://support.google.com/googleplay/android-developer/answer/10841920`) et sur l'invitation
des utilisateurs de la Play Console (`https://support.google.com/googleplay/android-developer/answer/9844686`).

## 8. Ce que je n'ai pas pu vérifier

- **L'existence et l'exactitude du D-U-N-S de la société** : aucune recherche nominative n'a été faite.
- **Le prix en euros** de l'adhésion Apple et **les délais réels** de vérification des deux comptes : aucun chiffre
  officiel.
- **La vérification du site par Google** (outil Search Console), la durée de validité de l'invitation Google et les
  pièces exactes demandées à une organisation : connues par extrait de recherche seulement, à constater à l'écran.
- **Le jour exact de l'échéance d'Apple d'avril 2027** : non publié. Les deux échéances d'Apple (12 janvier et avril)
  figurent dans les annonces relues le 22/12/2026, mais pas encore sur la page « exigences à venir ».
- **Le partage exact des droits entre les rôles d'Apple** (qui peut envoyer une version, qui peut la soumettre) et
  l'obligation de remplir les déclarations avant un test fermé chez Google : tableaux et pages non relus en détail.
- **Plusieurs faits repris des recherches préparatoires sans relecture** : gratuité de l'acheminement Firebase,
  blocage possible de la création d'une clé de compte de service, plafond de 4 Ko des variables de l'hébergeur, délai
  de relecture d'une version d'essai par Apple, extension mondiale de la vérification d'identité des développeurs
  Android.
- **L'obligation de suppression de compte** pour une appli dont les comptes sont ouverts par l'éditeur : les textes
  d'Apple et de Google ne tranchent pas ce cas ; la conception l'applique par prudence.
- **Le texte des bonnes pratiques de distribution en gros** et les durées légales de conservation : repris de la
  critique réglementaire, à relire par le pharmacien responsable.
- **Le statut réglementaire exact de la société**, l'autorité et le numéro de son autorisation, ses hébergeurs, ses
  durées de conservation, son délégué à la protection des données : hors du code et des documents.
- **Aucun essai sur téléphone** n'a été fait pour ce document : tout ce qui touche au comportement réel de l'appli
  (notifications reçues, signature acceptée par les stores) reste à constater aux étapes 9, 11 et 17.
