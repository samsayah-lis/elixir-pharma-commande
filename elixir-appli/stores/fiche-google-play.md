# Fiche Google Play — « Elixir Pharma » (`fr.elixirpharma.commande`)

> État au 22/12/2026 : **projet de fiche, rien n'est soumis**. Ce document se recopie rubrique par rubrique dans la
> Play Console, une fois le compte « Organisation » ouvert.
> Dépôt public : ce fichier ne contient ni identifiant, ni mot de passe, ni chiffre d'activité. Les identifiants du
> compte de démonstration se saisissent **directement dans la Play Console**, jamais ici.
> Contre-vérifiée le 22/12/2026 : code relu à 8 h 20 (il change encore dans la journée), textes recomptés, pages
> officielles de Google relues. Les corrections sont intégrées au texte.

Documents voisins, dans ce même dossier : `fiche-app-store.md` (les réponses communes aux deux boutiques doivent rester
identiques), `confidentialite-et-suppression-de-compte.md`, `captures-et-visuels.md`, `demarches-et-calendrier.md`.

**Comment lire ce document**

- « [À COMPLÉTER PAR ELIXIR : …] » : une information que seule la société détient. Rien n'a été inventé à sa place.
- « À revérifier le jour de la soumission » : une règle de Google lue le 22/12/2026 (ou non lue), qui peut avoir changé.
- « À constater à l'écran » : le libellé exact de la Play Console n'a pas pu être lu sans compte ; la réponse à donner
  est indiquée, le libellé peut différer.
- Les réponses sur les données viennent de la lecture du code du site et de la coquille (colonne « Ce que montre le
  code »). L'appli affiche le site en ligne : **cette fiche est à relire à chaque évolution du site qui touche aux
  données, aux notifications ou aux bibliothèques embarquées.**

---

## 0. Ce qui doit exister avant de remplir la Play Console

Ces sept points conditionnent plusieurs réponses de la fiche. Tant qu'ils manquent, les réponses correspondantes
seraient fausses le jour de la relecture.

| # | Préalable | État constaté dans le code le 22/12/2026 |
|---|---|---|
| 1 | Page publique « Politique de confidentialité » (page web ordinaire, pas un PDF, lisible sans connexion, depuis tout pays), citant l'appli | Absente : aucun lien de ce type dans le site |
| 2 | Page publique « Supprimer mon compte et mes données », utilisable sans l'appli, qui nomme « Elixir Pharma » | Absente |
| 3 | Dans l'appli, rubrique « Mon compte » : lien vers la politique de confidentialité et formulaire « Supprimer mon compte » | Absents |
| 4 | Page publique des conditions générales (exigée par le statut de commerçant, voir § 3.6) | Absente |
| 5 | Compte de démonstration pour les relecteurs (lot 7, soumis à l'accord d'Elixir) | Non écrit |
| 6 | Lecteur de code-barres, ouverture native des documents, notifications natives côté site (lots 4 et 5) | Lecteur de code-barres et ouverture native des documents : non écrits côté site. Notifications natives : serveur et parcours du site en cours d'écriture dans les fichiers de travail (relevé à 8 h 20), ni validés ni mis en ligne |
| 7 | Décision écrite sur les ordonnances « anonymisées » jointes en justificatif (données de santé ou non), signée du pharmacien responsable et du référent à la protection des données | À prendre (voir § 2.6 et § 2.7) |

Déjà écrit dans les fichiers de travail (rien n'est validé ni mis en ligne) : assistant conversationnel masqué dans
l'appli, import d'un bon de commande par fichier masqué dans l'appli, administration et CRM inaccessibles dans
l'appli, sauvegarde Android désactivée, Firebase réglé pour rester muet tant que la pharmacie n'active pas les
notifications, bouton « Prendre une photo » pour le justificatif sur Android.

---

## 1. Fiche du Store

### 1.1 Réglages de départ

| Rubrique de la Play Console | Réponse |
|---|---|
| Langue par défaut | Français (France) — fr-FR |
| Application ou jeu | Application |
| Gratuite ou payante | Gratuite |
| Catégorie | **Professionnel** (« Business ») |
| Tags | Cinq au plus, à choisir dans la liste proposée à l'écran ; ne retenir que des tags professionnels, aucun tag de santé grand public. À constater à l'écran. |

Pourquoi « Professionnel » et non « Médical » ou « Shopping » : Google donne pour exemples de « Médical » les
références cliniques et de médicaments, les calculateurs et les manuels pour soignants, et pour exemples de
« Shopping » l'achat en ligne, les enchères, les bons de réduction et les comparateurs de prix. Aucune catégorie ne
décrit un outil de commande entre professionnels ; « Professionnel » est le choix le plus proche (lecture du
rédacteur, pas une règle de Google). Cette catégorie doit rester cohérente avec celle choisie sur l'App Store.

### 1.2 Nom de l'application (30 caractères au plus)

```
Elixir Pharma
```

(13 caractères)

### 1.3 Brève description (80 caractères au plus)

```
Commande en ligne réservée aux pharmacies d'officine clientes d'Elixir Pharma.
```

(78 caractères)

### 1.4 Description complète (4 000 caractères au plus)

Règles suivies pour ce texte : aucun nom de médicament, aucun nom de laboratoire, aucun prix, aucune remise chiffrée,
aucun superlatif. La première phrase dit à qui l'appli est réservée. Le texte et les captures sont à faire valider par
écrit par le pharmacien responsable avant la soumission.

```
Elixir Pharma est l'application de commande réservée aux pharmacies d'officine clientes d'Elixir Pharma. Elle s'adresse aux pharmaciens et à leurs équipes. Elle ne vend rien au public : aucun particulier ne peut y ouvrir un compte ni y commander.

[À COMPLÉTER PAR ELIXIR : une phrase sur le statut réglementaire exact de la société et la référence de son autorisation, validée par le pharmacien responsable.]

POUR QUI ?
L'accès est ouvert par Elixir Pharma après vérification de l'officine. Vous vous connectez avec l'adresse e-mail de votre pharmacie, puis avec un code à 6 chiffres reçu par e-mail : aucun mot de passe à retenir. Votre officine n'est pas encore cliente ? Contactez-nous aux coordonnées indiquées plus bas.

CE QUE VOUS POUVEZ FAIRE
• Consulter le catalogue et les offres en cours.
• Rechercher un produit par son nom, son code CIP ou son laboratoire.
• Scanner le code-barres ou le Datamatrix d'une boîte avec l'appareil photo, au comptoir ou en réserve, pour retrouver le produit sans le saisir.
• Préparer votre panier et envoyer votre commande.
• Suivre vos commandes et ouvrir vos documents : factures et bons de livraison.
• Garder vos produits habituels en favoris.
• Demander à être averti du retour en stock d'un produit.
• Joindre la photo d'un justificatif lorsqu'une commande l'exige.

DES NOTIFICATIONS, SI VOUS LE SOUHAITEZ
Vous choisissez ce que vous recevez : suivi de vos commandes, retours en stock, offres, informations d'Elixir Pharma. Chaque catégorie se règle séparément et se coupe à tout moment. Les notifications ne sont jamais nécessaires pour commander.

CE QUE L'APPLICATION NE FAIT PAS
• Aucun achat intégré et aucun paiement dans l'application : les produits commandés sont livrés à l'officine et facturés par Elixir Pharma, comme pour vos autres commandes.
• Aucune publicité et aucun traceur publicitaire.
• Aucun conseil médical : l'application est un outil de commande entre professionnels. Elle ne s'adresse pas aux patients et ne remplace ni l'avis d'un professionnel de santé ni les documents officiels des produits.

VOS DONNÉES
L'application utilise l'adresse e-mail de votre compte, vos commandes, vos recherches et vos réglages pour faire fonctionner le service. L'appareil photo ne sert que lorsque vous scannez une boîte ou photographiez un justificatif. Vous pouvez demander la suppression de votre compte et de vos données depuis la rubrique « Mon compte » ou depuis notre site. Le détail figure dans notre politique de confidentialité.

BON À SAVOIR
Une connexion à Internet est nécessaire : le catalogue, les disponibilités et vos commandes sont ainsi toujours à jour. Sans réseau, l'application vous le signale et reprend dès que la connexion revient.

NOUS CONTACTER
Elixir Pharma
E-mail : pharmacien@elixirpharma.fr
Téléphone : 01 86 04 39 95
```

(2 812 caractères avec la phrase à compléter, 2 649 sans elle : il reste plus de 1 100 caractères de marge. Recompter
après avoir écrit la phrase sur le statut.)

Deux phrases de ce texte ne seront vraies qu'une fois les préalables du § 0 réalisés : la suppression depuis « Mon
compte » ou depuis le site, et le lecteur de code-barres. Ne pas publier la fiche avant.

### 1.5 Coordonnées affichées sur la fiche

| Champ | Valeur | Remarque |
|---|---|---|
| Adresse e-mail (obligatoire) | pharmacien@elixirpharma.fr | Publique. Elle doit rester relevée tant que l'appli est publiée : Google y écrit et les pharmacies aussi. |
| Téléphone (facultatif) | +33 1 86 04 39 95 | Public. |
| Site web (recommandé) | [À COMPLÉTER PAR ELIXIR : adresse du site public de la société] | |
| Politique de confidentialité | [À COMPLÉTER PAR ELIXIR : adresse de la page publique] | Voir § 2.1. |

Le compte « Organisation » affiche en plus, sur la page du développeur : la dénomination légale, le numéro D-U-N-S,
l'adresse légale, l'e-mail et le téléphone « développeur » (vérifiés par un code envoyé par Google). Valeurs :
[À COMPLÉTER PAR ELIXIR : dénomination exacte du Kbis, adresse du siège, numéro D-U-N-S]. Elles doivent être identiques
au Kbis.

---

## 2. Rubrique « Contenu de l'application »

### 2.1 Politique de confidentialité

| Champ | Réponse |
|---|---|
| Adresse de la politique | [À COMPLÉTER PAR ELIXIR : adresse publique] |

Google exige une page web ordinaire, publique, lisible sans connexion et depuis tout pays, pas un PDF ni un fichier à
télécharger. La même page doit être accessible depuis l'appli (écran de connexion et « Mon compte »).

La politique doit dire au moins ce que déclare le § 2.6 : données traitées, finalités, appareil photo (lecture d'un
code-barres, photo d'un justificatif), notifications facultatives, prestataires et pays
([À COMPLÉTER PAR ELIXIR : hébergeurs, prestataires d'envoi d'e-mails, pays, garanties]), durées de conservation
([À COMPLÉTER PAR ELIXIR]), droits et contact ([À COMPLÉTER PAR ELIXIR : nom ou fonction du délégué ou du référent à la
protection des données]), et comment demander la suppression.

Durées que le code applique déjà et que la politique peut reprendre telles quelles : justificatif joint effacé 90 jours
après la demande, et au bout de 2 jours s'il n'a été rattaché à aucune commande ; historique des envois de
notifications effacé après 90 jours ; appareil sans visite depuis 12 mois retiré de la liste des notifications. Toutes
les autres durées sont à compléter par Elixir.

### 2.2 Accès à l'appli

| Question | Réponse |
|---|---|
| L'accès à tout ou partie de l'appli est-il restreint ? | **Oui** : toute l'appli demande une connexion. |
| Nom des instructions | `Demonstration pharmacy account` |
| Nom d'utilisateur | [À COMPLÉTER PAR ELIXIR, dans la Play Console seulement : adresse e-mail du compte de démonstration] |
| Mot de passe | [À COMPLÉTER PAR ELIXIR, dans la Play Console seulement : code fixe à 6 chiffres du compte de démonstration] |
| Autres instructions | Texte anglais ci-dessous |

Ce que Google exige (lu le 22/12/2026) : des identifiants réutilisables qui contournent le code à usage unique,
valables à tout moment et depuis tout pays, fournis en anglais. Un identifiant qui ne marche plus peut suffire à faire
refuser l'appli, et Google relit à chaque mise à jour. Cinq jeux d'instructions au plus.

Texte à coller dans « Autres instructions » (anglais obligatoire) :

```
Elixir Pharma is a business-to-business ordering app for community pharmacies that are existing customers of the publisher, a French pharmaceutical wholesale company. [À COMPLÉTER PAR ELIXIR : exact regulatory status and authorisation reference, in English.] It is not available to the general public and nothing is sold to consumers. Accounts are opened by the publisher after it has verified the pharmacy: there is no sign-up in the app.

Real users sign in with their e-mail address, then a 6-digit one-time code sent by e-mail. The demonstration account bypasses the e-mail step:
1. On the sign-in screen, enter the e-mail address given above as username and confirm.
2. Enter the 6-digit code given above as password. This code is fixed and reusable, no e-mail is sent, and it works from any country.
3. You are signed in as a demonstration pharmacy. A banner reads "Démonstration : aucune commande n'est transmise" (Demonstration: no order is transmitted).

If a message says that too many codes were tried, tap the link to request a new code, then enter the same code again.

The demonstration account shows a demonstration catalogue made of non-medicinal products. Real customer pharmacies see the full range that a wholesaler supplies to pharmacies, including medicines. Medicines are left out of the demonstration account because French rules on the advertising of medicines restrict what may be shown to people who are not healthcare professionals. Every function is the same: search, barcode scanner, cart, order, order tracking, documents, favourites, back-in-stock alerts, notifications. Orders placed with this account are not transmitted, shipped or invoiced.

Native features to try: notifications (Mon compte > Notifications, test button); barcode scanner ("Scanner" button next to the search field; sample barcodes: [À COMPLÉTER PAR ELIXIR : public link to the sample barcodes]); documents (Mes commandes, open a sample PDF).

There is no payment and no in-app purchase: goods are physical, delivered to the pharmacy and invoiced outside the app. The interface is in French only. Contact: pharmacien@elixirpharma.fr, +33 1 86 04 39 95.
```

(2 154 caractères avec les deux passages à compléter ; la limite de ce champ est à constater à l'écran.)

La phrase qui explique l'absence de médicaments dans le compte de démonstration résume les règles françaises sur la
publicité des médicaments, telles que les critiques les ont lues sur le site de l'ANSM : sa formulation est à faire
valider par le pharmacien responsable avant l'envoi.

Ce texte décrit le compte de démonstration tel que la conception le prévoit (§ 5 et § 10 e). Il est à relire mot à mot
quand ce compte existera : libellés des boutons, message de blocage, lien des codes-barres d'exemple. Règle à tenir
ensuite : on ne change jamais le code du compte sans mettre à jour la Play Console (et App Store Connect) dans la même
opération.

### 2.3 Annonces

| Question | Réponse |
|---|---|
| Votre appli contient-elle des annonces ? | **Non** |

Ce que montre le code : aucune régie ni bibliothèque publicitaire, ni dans la coquille ni dans le site ; l'appli ne
demande pas l'identifiant publicitaire du téléphone. Les offres du catalogue sont celles d'Elixir Pharma à ses clientes :
ce ne sont pas des annonces au sens de Google. À revoir si un jour une mise en avant est payée par un laboratoire.

### 2.4 Classification du contenu (questionnaire IARC)

Le questionnaire n'a pas pu être lu sans compte : les libellés sont à constater à l'écran. Les réponses à donner sont
les suivantes.

| Étape ou thème | Réponse | Pourquoi |
|---|---|---|
| Adresse e-mail de contact pour l'IARC | pharmacien@elixirpharma.fr | Google écrit qu'elle sert à la correspondance avec l'organisme de classification (IARC). |
| Catégorie de l'appli | Celle des applis utilitaires, de productivité ou « autres » ; pas « jeu », pas « réseau social », pas « boutique grand public » | Outil de travail entre professionnels. |
| Violence, sang, peur | Non | |
| Contenu sexuel, nudité | Non | |
| Langage grossier, humour cru | Non | |
| Drogues illégales, alcool, tabac (présence, usage, incitation) | Non | L'appli ne montre que des produits vendus légalement aux pharmacies, sans mise en scène de consommation. [À VALIDER PAR ELIXIR : confirmer que le catalogue ne contient ni alcool de bouche ni produit du tabac.] |
| Jeux d'argent | Non | |
| Les utilisateurs peuvent-ils échanger entre eux ou publier du contenu visible par d'autres ? | Non | Aucune messagerie entre utilisateurs ; l'assistant conversationnel est masqué dans l'appli. |
| L'appli partage-t-elle la position de l'utilisateur ? | Non | L'appli ne demande pas la localisation. |
| L'appli permet-elle d'acheter des biens numériques ? | Non | Biens physiques, facturés hors de l'appli. |
| L'appli est-elle un navigateur ou donne-t-elle un accès libre à Internet ? | Non | Elle n'affiche que le site de commande ; tout autre lien s'ouvre dans le navigateur du téléphone. |

S'il existe une question sur la vente ou la promotion de médicaments ou de produits réglementés, répondre selon la
vérité : l'appli sert à des pharmacies à commander, auprès de leur grossiste, des produits de santé dont des
médicaments ; elle ne vend rien au public. Faire valider la réponse par le pharmacien responsable.

Classification attendue avec ces réponses : la plus basse (PEGI 3 en Europe). C'est une prévision, pas un fait : le
résultat s'affiche à la fin du questionnaire. Le questionnaire est à refaire si le contenu change (par exemple si
l'assistant est rouvert dans l'appli).

### 2.5 Public cible et contenu

| Question | Réponse |
|---|---|
| Tranches d'âge visées | **18 ans et plus**, et aucune autre |
| La fiche pourrait-elle attirer des enfants sans le vouloir ? (si la question est posée) | Non |
| Restreindre l'accès des mineurs (option proposée quand « 18 ans et plus » est la seule tranche) | [À DÉCIDER PAR ELIXIR] Recommandé : oui. Les utilisateurs que Google estime mineurs ne peuvent alors ni trouver ni installer l'appli. |

Public réel : pharmaciens d'officine et membres de leurs équipes, tous professionnels. L'appli ne contient aucun
contenu destiné aux enfants ; les règles « Familles » de Google ne s'appliquent donc pas.

### 2.6 Sécurité des données

Définitions de Google (lues le 22/12/2026). « Collecter » : faire sortir une donnée du téléphone, y compris par le site
affiché dans l'appli et par les bibliothèques embarquées. « Partager » : la transmettre à un tiers. Ne compte pas
comme un partage : le recours à un prestataire qui traite la donnée pour le compte de l'éditeur, ni une transmission
que l'utilisateur déclenche lui-même en sachant à qui elle va.

#### Questions générales

| Question | Réponse | Ce que montre le code |
|---|---|---|
| L'appli collecte-t-elle ou partage-t-elle des données utilisateur ? | **Oui** | Connexion par e-mail, commandes, recherches, notifications. |
| Toutes les données collectées sont-elles chiffrées pendant leur transfert ? | **Oui** | L'appli n'ouvre que l'adresse sécurisée (https) du site ; les bibliothèques de Google transmettent en https d'après leurs pages officielles. À revérifier sur le fichier de publication : voir « Points d'attention » plus bas. |
| Proposez-vous un moyen de demander la suppression des données ? | **Oui** | Adresse : [À COMPLÉTER PAR ELIXIR : page publique de suppression]. Voir § 2.10. |
| Création de compte | Voir § 2.10 | |

#### Données collectées, type par type

Aucune de ces données n'est vendue. Aucune n'est « partagée » au sens de Google (colonne « Partagée » : non partout),
sous réserve des deux lectures signalées plus bas. À la question « traitement éphémère » (donnée gardée en mémoire le
seul temps de répondre), répondre non pour chaque type.

| Catégorie Google | Type Google | Collectée | Partagée | Obligatoire ou au choix de l'utilisateur | Finalités à cocher | Ce que montre le code |
|---|---|---|---|---|---|---|
| Informations personnelles | Adresse e-mail | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Gestion du compte ; Communications du développeur | Adresse saisie à la connexion ; rattachée aux commandes, aux demandes de retour en stock et à l'appareil qui reçoit les notifications. |
| Informations personnelles | Identifiants utilisateur | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Gestion du compte ; Analyse | Code CIP de l'officine, lu sur la fiche cliente : il identifie le compte, les commandes et les recherches enregistrées. |
| Informations financières | Historique des achats | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Personnalisation | Commandes : produits, quantités, total, date. La liste « À renouveler » se calcule à partir des commandes passées. Aucune donnée de paiement. |
| Photos et vidéos | Photos | Oui | Non | Au choix | Fonctionnement de l'appli | Photo d'un justificatif, seulement pour les produits commandés au laboratoire sur justificatif. |
| Fichiers et documents | Fichiers et documents | Oui | Non | Au choix | Fonctionnement de l'appli | Même justificatif, joint en PDF. |
| Activité dans l'appli | Historique des recherches dans l'appli | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Analyse | Le texte cherché dans la Saisie de commande part au serveur, qui renvoie les produits ; chaque recherche y est ensuite enregistrée avec le CIP de l'officine et le nombre de résultats, et l'équipe d'Elixir en tire des statistiques (recherches fréquentes, recherches sans résultat). |
| Activité dans l'appli | Interactions avec l'appli | Oui | Non | Obligatoire | Analyse | Produit mis au panier à partir d'une recherche, enregistré avec la recherche. |
| Activité dans l'appli | Autres actions | Oui | Non | Au choix | Fonctionnement de l'appli | Favoris, demandes « M'avertir du retour », réglages des notifications. |
| Infos et performances de l'appli | Diagnostics | Oui | Non | Au choix | Analyse | Collecté par la bibliothèque de lecture de code-barres de Google (ML Kit), quand le lecteur est utilisé : durées de traitement, codes d'erreur, modèle et version du téléphone, version de l'appli. |
| Appareil ou autres identifiants | Appareil ou autres identifiants | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Communications du développeur ; Publicité ou marketing ; Prévention de la fraude, sécurité et conformité ; Analyse | Jeton de notification et identifiant d'installation Firebase, créés seulement si la pharmacie active les notifications ; identifiants d'installation de ML Kit ; empreinte de l'adresse réseau, utilisée pour limiter les tentatives de connexion. |

Deux précisions sur la dernière ligne. « Publicité ou marketing » : la catégorie de notifications « Offres » est une
communication commerciale, même facultative ; elle se règle à part et la pharmacie peut la couper. « Obligatoire » : le
jeton de notification et les identifiants du lecteur dépendent d'un choix de la pharmacie, mais l'empreinte de
l'adresse réseau est relevée à chaque demande de code de connexion ; la réponse la plus prudente est donc
« obligatoire ». Ranger cette empreinte parmi les identifiants d'appareil est une lecture, Google ne classant pas
l'adresse réseau dans un type précis.

Où lire ces faits dans le code (dossier `elixir-commande/`, sauf mention contraire) :

- connexion et limitation des tentatives : `netlify/functions/pharmacy-otp-send.js`, `pharmacy-otp-verify.js`,
  `rate-limit.js` ;
- commandes : `netlify/functions/order-save.js` ; liste « À renouveler » : `ml-recommend.js`, `_renouveler.js` ;
- recherches : `netlify/functions/search-track.js`, `src/components/OrderEntry.jsx` ;
- favoris et retours en stock : `netlify/functions/favoris.js`, `restock-alert.js` ;
- justificatif : `src/components/JustifCartBlock.jsx`, `netlify/functions/lab-justif.js`, `_lab-justif.js` ;
- notifications : `netlify/functions/push-abonnement.js`, `_push-natif.js`, `sql/push-schema.sql`,
  `src/notifications/regles.js` ;
- coquille (`elixir-appli/`) : `capacitor.config.json`, `package.json`, `android/app/src/main/AndroidManifest.xml`,
  `android/app/src/main/res/xml/data_extraction_rules.xml`, `android/variables.gradle`.

#### Données non collectées (réponse « non »)

| Catégorie Google | Pourquoi |
|---|---|
| Position | L'appli ne demande pas la localisation et n'en déduit aucune de l'adresse réseau. |
| Nom, adresse postale, numéro de téléphone | Ils ne sont pas saisis dans l'appli : le nom et la ville de l'officine viennent de la fiche cliente tenue par Elixir. |
| Origine, opinions, orientation, autres informations personnelles | Jamais demandées. |
| Informations de paiement, autres informations financières | Aucun paiement dans l'appli. |
| Forme physique | Sans objet. |
| Messages (e-mails, SMS, autres messages) | L'appli ne lit aucun message ; l'assistant conversationnel est masqué dans cette version. |
| Vidéos, fichiers audio, agenda, contacts | Jamais demandés. |
| Applis installées, autre contenu créé par l'utilisateur | Non. |
| Historique de navigation web | Non. |
| Journaux de plantage | Aucun outil de rapport de plantage n'est embarqué. |
| Identifiant publicitaire | Non demandé. |

Les mesures saisies dans l'aide au choix d'un fauteuil roulant (largeur d'assise, poids) servent à un calcul fait sur
le téléphone et ne sont pas envoyées : elles ne sont pas à déclarer.

#### Deux lectures à faire valider avant de remplir

1. **Justificatif : « Informations de santé » ou non.** Le justificatif est une ordonnance que la pharmacie déclare
   avoir anonymisée (nom, prénom, date de naissance et numéro de sécurité sociale masqués ; médicament, posologie, date
   et prescripteur visibles). Google définit « Informations de santé » comme des informations sur la santé de
   l'utilisateur ; ici l'utilisateur est le pharmacien et le document concerne un tiers masqué.
   - Lecture A (retenue dans le tableau) : ne pas cocher « Informations de santé » ; déclarer « Photos » et « Fichiers
     et documents », au choix de l'utilisateur.
   - Lecture B (la plus prudente) : cocher en plus « Santé et forme physique > Informations de santé », collectée, non
     partagée, au choix, finalité « Fonctionnement de l'appli ». Elle pèse sur la déclaration « Applications de santé »
     (§ 2.7).
   - La décision appartient au pharmacien responsable et au référent à la protection des données, par écrit, et doit
     être la même que sur l'App Store. La qualification au regard du RGPD est une question distincte, que ces
     formulaires ne règlent pas.
2. **Justificatif transmis au laboratoire : « partagé » ou non.** Le document est joint à la demande envoyée au
   laboratoire. Le tableau retient « non partagé », parce que la pharmacie le joint elle-même pour cette raison, que
   l'écran annonce (« Elixir commande ce produit au laboratoire avec votre commande et l'ordonnance anonymisée comme
   justificatif »). Si cette lecture n'est pas retenue : passer « Photos » et « Fichiers et documents » à « partagée »,
   finalité « Fonctionnement de l'appli ».

#### Points d'attention

- **Prestataires.** L'hébergement du site, la base de données et l'envoi des e-mails et des notifications passent par
  des prestataires ([À COMPLÉTER PAR ELIXIR : liste, pays, contrats]). Ils ne comptent pas comme un partage s'ils
  traitent les données pour le compte d'Elixir : à confirmer par les contrats. Pour les deux bibliothèques de Google
  (acheminement des notifications, lecture de code-barres), les pages officielles indiquent que les données ne sont pas
  transférées à des tiers ; le tableau retient donc « non partagée ».
- **Chiffrement.** Ni les sources ni le dernier fichier d'essai (compilé le 22/12/2026 à 8 h 20) n'autorisent
  d'échange non chiffré. Le rédacteur de cette fiche avait relevé ce réglage dans un essai antérieur du même jour :
  vérifier sur le fichier de publication qu'il n'est pas revenu avant de répondre « oui ».
- **Firebase.** Il n'est présent que pour acheminer les notifications sur Android. La collecte d'analyse est désactivée
  et l'enregistrement auprès de Google n'a lieu que lorsque la pharmacie active les notifications. À confirmer par un
  essai réseau au premier lancement.
- **Notifications d'offres.** La conception prévoit que la catégorie « Offres » soit désactivée par défaut dans
  l'appli ; le code actuel active toutes les catégories à l'activation. À aligner avant la soumission.
- **E-mails commerciaux.** Si Elixir envoie aussi des offres par e-mail à l'adresse du compte, ajouter « Publicité ou
  marketing » aux finalités de l'adresse e-mail. [À VALIDER PAR ELIXIR]
- **Assistant.** S'il est rouvert dans l'appli, ajouter « Messages > Autres messages dans l'appli » et le prestataire
  d'intelligence artificielle, et refaire le questionnaire de classification.

### 2.7 Applications de santé

Règle (lue le 22/12/2026) : tout développeur doit remplir cette déclaration, y compris pour un test fermé ou ouvert, et
y compris quand l'appli n'a aucune fonction de santé. La page ne cite pas le test interne : on en déduit qu'il n'y est
pas soumis, sans que Google l'écrive.

| Question | Réponse recommandée |
|---|---|
| Fonctions de santé proposées par l'appli | **« Mon appli ne propose aucune fonction de santé »** (« My app doesn't provide any health features ») |

Pourquoi : aucune des fonctions listées par Google (activité physique, nutrition, sommeil, suivi d'une maladie, aide à
la décision clinique, gestion d'un traitement, référence médicale, dispositif médical, recherche clinique…) ne
correspond à un outil de commande entre un grossiste et des officines. L'appli ne suit la santé de personne, ne donne
aucun conseil et ne s'adresse pas aux patients.

Phrase d'explication en anglais, à garder prête si Google pose la question :

```
Elixir Pharma is a B2B ordering tool between a pharmaceutical wholesale company and community pharmacies that are its existing customers. It offers no health feature: no health or fitness tracking, no medical advice, no diagnosis, no treatment or medication management for patients, no connection to a medical device. It is not intended for patients or for the general public. Its users are pharmacy professionals placing trade orders for goods that are delivered to the pharmacy and invoiced outside the app.
```

(509 caractères)

Solution de repli si Google conteste : choisir, dans la famille « Médical », la catégorie que Google désignera. La
plus proche est « Gestion des médicaments et des traitements » (« Medication and Treatment Management »), que Google
décrit comme les applis de suivi des prises, de services de pharmacie et d'observance : elle vise le patient, pas la
commande d'un grossiste. Conséquences écrites par
Google pour une appli de santé qui n'est pas un dispositif médical : ajouter à la description une mention disant que
l'appli n'est pas un dispositif médical et ne diagnostique, ne traite ni ne prévient aucune maladie, et rappeler de
consulter un professionnel de santé. Ces mentions seraient hors de propos pour un outil de commande : ne les ajouter
que si Google l'exige.

Cette réponse est à valider par le pharmacien responsable. Si la lecture B du § 2.6 est retenue (justificatif déclaré
comme information de santé), la cohérence entre les deux déclarations est à réexaminer avant de répondre « aucune
fonction de santé ».

**Règle de Google sur les médicaments de prescription.** Google écrit qu'il n'admet pas les applis qui facilitent la
vente ou l'achat de médicaments de prescription sans ordonnance, sans prévoir d'exception pour la vente entre
professionnels. L'appli ne vend qu'à des pharmacies, jamais au public, mais un relecteur peut s'y tromper et Google ne
donne pas d'accord préalable. La parade est de dire la même chose à trois endroits : première phrase de la description
(§ 1.4), instructions d'accès (§ 2.2), écran de connexion (« réservé aux pharmacies »). Prévoir une réponse en anglais
avec le justificatif d'autorisation de l'établissement ([À COMPLÉTER PAR ELIXIR]) et un aller-retour de relecture dans
le calendrier.

### 2.8 Autres déclarations

Les rubriques proposées varient selon les comptes : à constater à l'écran.

| Rubrique | Réponse | Ce que montre le code |
|---|---|---|
| Fonctionnalités financières | Aucune | Ni paiement, ni crédit, ni compte financier dans l'appli. |
| Application gouvernementale | Non | |
| Application d'actualités | Non | |
| Identifiant publicitaire | **Non**, l'appli ne l'utilise pas | L'autorisation correspondante est absente du fichier d'essai compilé. À revérifier sur le fichier de publication. |

### 2.9 Autorisations

Aucune des autorisations de l'appli ne demande le formulaire de déclaration que Google réserve aux autorisations
sensibles (SMS, journal d'appels, position en arrière-plan, accès à tous les fichiers…). Il n'y a donc rien à remplir
dans cette rubrique. Liste relevée dans le fichier d'essai compilé le 22/12/2026, à revérifier sur le fichier de
publication :

| Autorisation | Demandée à l'utilisateur ? | À quoi elle sert | Texte à reprendre dans la politique de confidentialité |
|---|---|---|---|
| Appareil photo | Oui, à la première utilisation | Lire le code-barres ou le Datamatrix d'une boîte ; photographier un justificatif | « L'appareil photo sert à lire le code-barres d'une boîte et à photographier un justificatif. Aucune image n'est prise sans votre geste. » |
| Notifications | Oui, quand la pharmacie active les notifications | Suivi des commandes, retours en stock, offres, informations | « Les notifications sont facultatives et se règlent par catégorie. » |
| Accès à Internet, état du réseau | Non (accordées d'office) | Afficher le site de commande ; signaler l'absence de connexion | |
| Vibreur | Non (accordée d'office) | Retour tactile | |
| Réception des messages de Google, maintien en éveil | Non (accordées d'office) | Recevoir les notifications | |

L'appli ne demande ni la position, ni les contacts, ni le micro, ni l'accès aux photos du téléphone (le choix d'un
fichier passe par la fenêtre du système, sans autorisation).

L'image vue par le lecteur de code-barres est analysée sur le téléphone ; seul le code lu sert à la recherche. Google
l'écrit dans les conditions de sa bibliothèque de lecture (page lue le 22/12/2026, modifiée le 14/05/2025) : le
traitement des images se fait entièrement sur l'appareil et elles ne sont pas envoyées à ses serveurs ; la
bibliothèque lui envoie en revanche des mesures d'utilisation et de performance (déclarées au § 2.6). À confirmer
quand le lecteur sera écrit : la conception retient cette bibliothèque, le plugin en propose une autre.

### 2.10 Suppression de compte

Règle (lue le 22/12/2026) : une appli qui permet de créer un compte, y compris en renvoyant vers un parcours de
création hors de l'appli, doit offrir **un chemin dans l'appli** et **une page web** pour demander la suppression du
compte et des données. La page doit fonctionner sans l'appli, nommer l'appli ou l'éditeur tels qu'ils figurent sur la
fiche, et dire ce qui est conservé pour une obligation légale. Seuls sont exclus les comptes créés et gérés
entièrement hors ligne, les applis privées et les applis de gestion de parc d'entreprise. Tous les développeurs
doivent répondre aux questions de suppression du formulaire « Sécurité des données ».

| Question (libellés à constater à l'écran) | Réponse |
|---|---|
| L'appli permet-elle de créer un compte ? | **Non** : les comptes sont ouverts par Elixir Pharma après vérification de l'officine. S'il existe un choix du type « connexion avec un compte créé hors de l'appli », le cocher. |
| Adresse de suppression du compte | [À COMPLÉTER PAR ELIXIR : page publique « Supprimer mon compte et mes données »]. À fournir **dans tous les cas**. |
| Peut-on demander la suppression de données sans supprimer le compte ? | [À DÉCIDER PAR ELIXIR] Si oui, même page. |

Pourquoi fournir la page même en répondant « non » : l'écran de connexion propose aujourd'hui « Devenez client Elixir
Pharma », avec un bouton vers un formulaire extérieur de demande d'accès. Google peut y voir un parcours de création
de compte hors de l'appli. Deux précautions :

1. Dans l'appli, remplacer ce bouton par un simple texte de contact (les coordonnées figurent déjà au bas de l'écran).
   Ce n'est pas fait dans le code au 22/12/2026.
2. Si un relecteur retient quand même la création de compte, basculer la réponse sur « oui, identifiant et autre
   moyen d'authentification » (adresse e-mail et code à usage unique) : la page et le formulaire de l'appli sont alors
   déjà en place.

Contenu de la page publique et du formulaire de l'appli :

- le nom « Elixir Pharma » tel qu'il figure sur la fiche ;
- comment faire la demande (formulaire ou adresse dédiée), sans avoir l'appli ;
- ce qui est supprimé : accès au compte, favoris, demandes de retour en stock, appareils inscrits aux notifications,
  recherches enregistrées ;
- ce qui est conservé et pourquoi : [À COMPLÉTER PAR ELIXIR : factures, traçabilité pharmaceutique, autres obligations,
  avec les durées] ;
- le délai de traitement : [À COMPLÉTER PAR ELIXIR] ;
- un accusé de réception.

À prévoir côté Elixir : aucune suppression réelle n'existe aujourd'hui. Tant que l'adresse e-mail reste sur la fiche
cliente, la connexion suivante recrée l'accès. La procédure interne doit donc retirer ou bloquer l'adresse, puis
effacer les données listées ci-dessus.

---

## 3. Exigences du moment (lues le 22/12/2026, à revérifier le jour de la soumission)

### 3.1 Version d'Android visée

| Règle | État de l'appli |
|---|---|
| Depuis le 31/08/2026, toute nouvelle appli et toute mise à jour doivent viser Android 16 (niveau d'API 36) ou plus récent. | Conforme : l'appli vise le niveau 37 et fonctionne à partir d'Android 8. |
| Aucune date n'est publiée pour le niveau 37. | Déjà atteint. |

### 3.2 Test fermé avant la production

La page de Google n'impose le test fermé (12 testeurs inscrits pendant 14 jours d'affilée) qu'aux **comptes personnels**
créés après le 13/11/2023. Elle ne cite pas les comptes « Organisation » : un compte ouvert au nom de la société n'y
est donc pas soumis, d'après ce texte. À constater à l'écran à l'ouverture du compte : si la Play Console réclame une
« demande d'accès à la production », c'est que le test est exigé.

Recommandé de toute façon : test interne avec l'équipe, puis test fermé avec quelques pharmacies pilotes. Le test
fermé oblige à avoir rempli toute la rubrique « Contenu de l'application », déclaration de santé comprise.

### 3.3 Vérification du développeur

| Sujet | Ce qu'il faut faire |
|---|---|
| Compte « Organisation » | Numéro D-U-N-S valide (l'obtenir peut prendre jusqu'à 30 jours), dénomination et adresse identiques au Kbis, site web de la société, téléphone et e-mail vérifiés par code. [À COMPLÉTER PAR ELIXIR] |
| Vérification des développeurs Android | En vigueur depuis le 30/09/2026 dans quatre pays (Brésil, Indonésie, Singapour, Thaïlande), étendue au reste du monde en 2027. Pour un compte Play Console déjà vérifié, Google enregistre l'appli automatiquement dans la quasi-totalité des cas. Rien à faire de plus, sinon contrôler sur la page d'accueil de la Play Console que l'appli est bien enregistrée. |
| Signature | L'appli est envoyée au format demandé par Google et signée par Google Play ; la clé d'envoi reste chez Elixir, hors du dépôt. À constater à l'écran. |

### 3.4 Exigences techniques datées

| Date | Exigence | État |
|---|---|---|
| Dès le premier envoi ; blocage au 01/02/2027 | Toute appli qui vise Android 15 ou plus récent doit fonctionner sur les téléphones à pages mémoire de 16 Ko. À partir du 01/02/2027, une mise à jour qui ne le fait pas ne peut plus être publiée. | L'appli vise le niveau 37 : la règle la concerne dès maintenant. Elle embarque du code compilé (lecteur de code-barres, appareil photo). Sur le fichier d'essai du 22/12/2026 (8 h 20), les cinq bibliothèques compilées pour téléphones 64 bits sont alignées sur 16 Ko. À refaire sur le fichier de publication avant le premier envoi, et à essayer sur un appareil ou un simulateur à pages de 16 Ko. |
| 15/02/2027 | Seuils de consommation de mémoire ; seuils d'optimisation du code pour les applis que Google y soumet. | À suivre dans la Play Console dès le pilote. |
| Avril 2027 (jour non publié) | Toute appli avec connexion doit rétablir la session sans nouvelle saisie sur un nouveau téléphone (« Zero-Tap Sign-In »). Google prévoit des dispenses pour certains secteurs réglementés, qu'il applique lui-même : ne pas compter dessus. | Non couvert par la première version : lot 9 de la conception, à livrer mi-mars 2027. |

### 3.5 Règle sur les applis qui affichent un site

Google interdit seulement d'afficher un site « sans l'autorisation de son propriétaire ». Le site de commande
appartient à Elixir, mais son adresse n'est pas sur le nom de domaine de la société : garder de quoi prouver, sur
demande, qu'Elixir en est bien l'exploitant ([À COMPLÉTER PAR ELIXIR : pièce justificative]). L'adresse affichée par
l'appli est figée à la publication : à confirmer avant le premier envoi.

### 3.6 Statut de commerçant (droit européen)

| Règle | À faire |
|---|---|
| Un compte neuf déclare son statut dès sa création. | Déclarer « commerçant ». |
| Un commerçant se voit demander, pour chaque appli, un lien vers ses conditions d'utilisation (« terms of service ») ; il certifie aussi ne proposer que des produits et services conformes au droit applicable. | [À COMPLÉTER PAR ELIXIR : adresse publique des conditions générales] |
| À partir du 01/03/2027, les coordonnées, le numéro D-U-N-S et ce lien (s'il est fourni) sont affichés publiquement. | Vérifier que l'e-mail et le téléphone déclarés sont ceux que la société veut voir publiés. |

---

## 4. Éléments graphiques

Règle de contenu commune à tous les visuels : **aucun médicament, aucun nom de laboratoire, aucun dispositif médical
remboursable, aucun prix ni remise**. Les captures se font avec le catalogue de démonstration (parapharmacie, hygiène,
produits fictifs). Pas de mention de classement, de prix ou de promotion (« n° 1 », « meilleur », « gratuit »,
« nouveau », « remise »). Validation écrite du pharmacien responsable avant l'envoi.

| Élément | Exigé ? | Dimensions et format | État |
|---|---|---|---|
| Icône | Oui | 512 × 512 px, PNG 32 bits avec couche alpha, 1 024 Ko au plus | Un fichier de 512 × 512 px existe dans le site (`elixir-commande/public/icones/elixir-512.png`) : il peut servir de base, à contrôler à l'aperçu de la Play Console. |
| Bannière de présentation | Oui | 1 024 × 500 px, JPEG ou PNG 24 bits sans couche alpha | À créer. Logo et phrase institutionnelle (« Commande en ligne réservée aux pharmacies »), sans produit. |
| Captures d'écran pour téléphone | Oui, 2 au moins, 8 au plus | JPEG ou PNG 24 bits sans couche alpha ; chaque côté entre 320 et 3 840 px ; format 9:16 (portrait) ; 8 Mo au plus par image. Recommandé : 1 080 × 1 920 px, et au moins 4 captures de cette taille, que Google demande pour ses mises en avant. | À produire depuis l'appli, avec le compte de démonstration. |
| Captures pour tablette 7 pouces et 10 pouces | Non | Si elles sont fournies : 9:16 ou 16:9, chaque côté entre 1 080 et 7 680 px, d'après la page lue (qui en recommande au moins 4). À constater à l'écran. | Facultatif. La première version vise les téléphones. Rien dans la coquille n'écarte les tablettes : si Elixir veut s'en tenir aux téléphones, l'exclusion se règle dans la Play Console (à constater à l'écran). |
| Vidéo de présentation | Non | Lien YouTube | Aucune prévue. |

Captures proposées, dans l'ordre (six images en portrait, une phrase courte en français au-dessus de chacune) :

1. Écran de connexion — « Réservé aux pharmacies clientes ».
2. Accueil et catalogue — « Votre catalogue, toujours à jour ».
3. Recherche avec le bouton « Scanner » — « Scannez une boîte pour la retrouver ».
4. Panier — « Préparez et envoyez votre commande ».
5. Mes commandes et un document ouvert — « Suivi, factures et bons de livraison ».
6. Réglage des notifications — « Vous choisissez ce que vous recevez ».

---

## 5. Ce que la présidente doit valider ou compléter

**À compléter (informations que seule la société détient)**

1. Statut réglementaire exact de la société et référence de son autorisation, en français (§ 1.4) et en anglais (§ 2.2).
2. Dénomination légale, adresse du siège, numéro D-U-N-S, site web de la société (§ 1.5, § 3.3).
3. Adresses publiques de trois pages à créer : politique de confidentialité, suppression du compte, conditions
   générales (§ 2.1, § 2.10, § 3.6).
4. Contenu de la politique de confidentialité : prestataires et pays, durées de conservation, nom ou fonction du
   délégué ou du référent à la protection des données (§ 2.1).
5. Identifiants du compte de démonstration, saisis dans la Play Console seulement, et lien public des codes-barres
   d'exemple (§ 2.2).
6. Ce qui est conservé après une suppression de compte, avec les durées, et le délai de traitement (§ 2.10).
7. Justificatif d'autorisation de l'établissement, à tenir prêt en cas de refus (§ 2.7), et pièce prouvant qu'Elixir
   exploite le site affiché par l'appli (§ 3.5).

**À valider ou à décider**

8. Nom « Elixir Pharma », brève description et description complète ; validation écrite du pharmacien responsable sur
   les textes et les captures (§ 1, § 4).
9. Catégorie « Professionnel », identique à celle de l'App Store (§ 1.1).
10. Accord sur le compte de démonstration (lot 7), sur son catalogue sans médicament et sur la phrase anglaise qui
    l'explique aux relecteurs, à faire valider par le pharmacien responsable (§ 2.2).
11. Ordonnances jointes en justificatif : déclarées ou non comme informations de santé, et « partagées » ou non avec
    le laboratoire — décision écrite du pharmacien responsable et du référent à la protection des données (§ 2.6).
12. Déclaration « aucune fonction de santé », et solution de repli (§ 2.7).
13. Réponse « non » aux questions sur l'alcool et le tabac du questionnaire de classification (§ 2.4).
14. Public « 18 ans et plus » et option de restriction d'accès des mineurs (§ 2.5).
15. Réponse sur la création de compte, et remplacement du bouton « Devenez client » par un texte de contact dans
    l'appli (§ 2.10).
16. Envoi ou non d'offres par e-mail à l'adresse du compte, qui change une finalité déclarée (§ 2.6).
17. Tablettes : proposer ou non l'appli aux tablettes Android, ce qui décide des captures pour tablette et d'une
    éventuelle exclusion à régler dans la Play Console (§ 4).
18. E-mail et téléphone publiés : confirmer que ce sont ceux que la société veut voir affichés durablement (§ 1.5,
    § 3.6).

---

## 6. Ce qui n'a pas pu être vérifié

- Les libellés exacts de la Play Console (questionnaire de classification, questions sur la création et la suppression
  de compte, liste des rubriques de « Contenu de l'application », liste des tags) : ils ne se lisent qu'avec un compte.
- Le fichier de publication : la liste des autorisations, l'absence d'identifiant publicitaire et l'interdiction des
  échanges non chiffrés ont été lues dans un fichier d'essai compilé le 22/12/2026 (relu à 8 h 20), pas dans le fichier
  signé qui sera envoyé à Google. Le respect des pages mémoire de 16 Ko a été contrôlé sur ce seul fichier d'essai,
  sans essai sur appareil.
- Le fonctionnement réel de ce qui n'est pas encore écrit ou pas encore essayé sur un téléphone : lecteur de
  code-barres, documents, notifications natives, suppression de compte, compte de démonstration. La fiche les décrit
  tels que la conception les prévoit.
- Le fait que Firebase ne transmet rien à Google avant l'activation des notifications : réglage lu dans le code, pas
  confirmé par un essai réseau.
- La bibliothèque de lecture de code-barres réellement retenue : le lecteur n'est pas écrit, et le plugin en propose
  deux. Les lignes « Diagnostics » et « identifiants » du § 2.6 supposent celle de Google, prévue par la conception.
- Le calendrier mondial de la vérification des développeurs Android en 2027 (dates précises par boutique) : seule
  l'échéance du 30/09/2026 et l'extension « en 2027 » ont été lues sur la page officielle.
- La dispense de test fermé pour un compte « Organisation » : déduite du silence de la page, qui ne vise que les
  comptes personnels.
- La catégorie de repli de la déclaration de santé : aucune de celles que Google décrit ne correspond à une commande
  entre professionnels ; le choix se fera avec Google, s'il conteste.
- La dispense de déclaration de santé pour le test interne : déduite du silence de la page.
- La façon d'écarter les tablettes dans la Play Console, si Elixir le souhaite.
- La cohérence avec `fiche-app-store.md` : les réponses communes aux deux boutiques n'ont pas été comparées ici.
- La règle de proportion des captures d'écran : la page lue indique que le grand côté ne dépasse pas 2,3 fois le
  petit ; le format recommandé ici (1 080 × 1 920 px) respecte cette règle et l'ancienne (2 fois).
- Les contrats des prestataires, dont dépend la qualification « prestataire » plutôt que « partage ».

---

## 7. Pages officielles consultées le 22/12/2026

Aucune de ces pages n'affiche de date de mise à jour, sauf mention contraire.

| Sujet | Page |
|---|---|
| Niveau d'API visé | https://support.google.com/googleplay/android-developer/answer/11926878 |
| Test fermé des comptes personnels | https://support.google.com/googleplay/android-developer/answer/14151465 |
| Éléments graphiques de la fiche | https://support.google.com/googleplay/android-developer/answer/9866151 |
| Longueur du nom et des descriptions, coordonnées | https://support.google.com/googleplay/android-developer/answer/9859152 |
| Catégories et tags | https://support.google.com/googleplay/android-developer/answer/9859673 |
| Rubrique « Contenu de l'application », politique de confidentialité | https://support.google.com/googleplay/android-developer/answer/9859455 |
| Identifiants pour la relecture | https://support.google.com/googleplay/android-developer/answer/15748846 |
| Classification du contenu | https://support.google.com/googleplay/android-developer/answer/9859655 et /answer/9898843 |
| Public cible | https://support.google.com/googleplay/android-developer/answer/9867159 |
| Sécurité des données | https://support.google.com/googleplay/android-developer/answer/10787469 |
| Suppression de compte | https://support.google.com/googleplay/android-developer/answer/13327111 |
| Déclaration « Applications de santé » | https://support.google.com/googleplay/android-developer/answer/14738291 |
| Règles sur les contenus et services de santé | https://support.google.com/googleplay/android-developer/answer/16679511 |
| Applis affichant un site | https://support.google.com/googleplay/android-developer/answer/9899034 |
| Compte « Organisation » | https://support.google.com/googleplay/android-developer/answer/13628312 |
| Statut de commerçant | https://support.google.com/googleplay/android-developer/answer/17594752 |
| Exigences techniques (mémoire, « Zero-Tap Sign-In ») | https://support.google.com/googleplay/android-developer/answer/17492799 |
| Pages mémoire de 16 Ko | https://developer.android.com/guide/practices/page-sizes |
| Vérification des développeurs Android | https://developer.android.com/developer-verification |
| Données collectées par Firebase | https://firebase.google.com/docs/android/play-data-disclosure |
| Données collectées par ML Kit (page modifiée le 14/05/2025) | https://developers.google.com/ml-kit/android-data-disclosure |
| Conditions de ML Kit : images traitées sur l'appareil (page modifiée le 14/05/2025) | https://developers.google.com/ml-kit/terms |

Sources internes : `elixir-commande/docs/appli-stores.md` (la section 10 prévaut), les six critiques du 22/12/2026, le
code du site (`elixir-commande/`) et de la coquille (`elixir-appli/`).
