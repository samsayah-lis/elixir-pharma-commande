# Fiche App Store — « Elixir Pharma » (iPhone)

> Fiche prête à recopier dans App Store Connect, pour l'identifiant `fr.elixirpharma.commande`.
> Rédigée le 22/12/2026. Rien n'est soumis : ce document prépare la soumission.
> Conception de référence : `elixir-commande/docs/appli-stores.md` (la section 10 prévaut).
> Dépôt public : ce fichier ne contient ni identifiant de compte, ni mot de passe, ni chiffre d'activité.
> Contre-vérifiée le 22/12/2026 sur le code et sur les pages d'Apple : les corrections sont reportées dans le texte, les réserves sont aux § 10 et 11.

**Comment lire cette fiche**

- **[À COMPLÉTER PAR ELIXIR : …]** : une information que seule la société détient. Rien n'a été inventé à sa place.
- **[À VALIDER]** : une proposition à confirmer par la présidente ou par le pharmacien responsable.
- **« à revérifier le jour de la soumission »** : un point lu sur une page d'Apple le 22/12/2026, ou non lu, qui peut changer d'ici la soumission.
- Les textes à recopier sont dans des cadres gris. Le nombre de caractères est indiqué entre parenthèses, avec la limite d'Apple.

---

## 0. Avant de recopier : ce qui est décrit ici et n'existe pas encore dans l'appli

Cette fiche décrit la première version telle que la conception la prévoit. Au 22/12/2026, le code ne contient pas encore tout ce qu'elle annonce. Apple peut rejeter une appli, ou la retirer, quand sa fiche annonce une fonction qu'elle n'offre pas (règle 2.3.1). **Chaque ligne ci-dessous doit être constatée sur l'appli finale avant la soumission.**

« Fait » veut dire : présent dans la copie de travail de la branche `appli-stores`. Rien n'est encore mis en ligne, ni essayé sur un téléphone.

| Ce que la fiche annonce | État dans le code au 22/12/2026 |
|---|---|
| Lecteur de code-barres et de Datamatrix, bouton « Scanner » | Pas encore écrit (prévu au lot 5). |
| Factures et bons de livraison ouverts dans la visionneuse du téléphone | Pas encore écrit dans l'appli (prévu au lot 5). Les documents existent déjà dans le site. |
| Notifications reçues par l'appli | L'envoi côté serveur et l'activation dans l'appli sont écrits dans la copie de travail (lots 3 et 4). Ils ne sont ni mis en ligne, ni essayés sur un iPhone, et ne marcheront qu'une fois la clé de notifications d'Apple créée sur le compte de la société. |
| Offres désactivées par défaut dans l'appli | Pas encore fait : aujourd'hui les quatre types sont activés ensemble à l'activation. |
| « Supprimer mon compte » dans « Mon compte » | Pas encore écrit (lot 2). Le menu a déjà une rubrique « MON COMPTE », qui ne contient aujourd'hui que « Notifications ». |
| Lien vers la politique de confidentialité sur l'écran de connexion et dans « Mon compte » | Pas encore écrit. Aucune page publique de confidentialité n'existe aujourd'hui sur le site. |
| Demande d'accès sans quitter l'appli | Aujourd'hui, l'écran « Devenez client » renvoie vers un formulaire extérieur, ouvert dans le navigateur. Apple juge inapproprié de renvoyer vers le navigateur pour créer un compte, et exige alors la suppression de compte dans l'appli (page d'Apple sur la suppression de compte, lue le 22/12/2026). |
| Appli « réservée aux pharmacies clientes » | L'écran de connexion barre l'entrée. Mais le catalogue et les prix se lisent encore sans connexion (conception, section 10 f : point « hors chantier, à décider »). À trancher avant la soumission, puisque la fiche et les notes disent que l'accès est réservé. |
| Compte de démonstration (code fixe, catalogue d'exemple sans médicament, bandeau) | Pas encore écrit (lot 7, soumis à l'accord d'Elixir). |
| Assistant conversationnel masqué dans l'appli | Fait. |
| Administration et CRM inaccessibles dans l'appli | Fait. |
| Écran hors connexion avec « Réessayer » | Fait dans la coquille. |
| iPhone seul, texte d'usage de l'appareil photo en français, chiffrement déclaré « non » | Fait dans le projet iPhone. |

---

## 1. Informations de l'app

### Nom (30 caractères au plus)

```
Elixir Pharma
```
(13 caractères sur 30.)

### Sous-titre (30 caractères au plus)

```
Commandes pour les officines
```
(28 caractères sur 30.)

Variante possible : `Commandes des pharmacies` (24 caractères sur 30).

### Langue principale

Français (France). L'appli n'existe qu'en français.

### Catégories

- **Catégorie principale : Économie et entreprise** (en anglais : *Business*). Apple la définit comme les applis qui aident à faire fonctionner une entreprise. C'est le cas d'un outil de commande pour l'officine.
- **Catégorie secondaire : aucune.** Elle est facultative. L'appli n'a pas besoin d'être trouvée par le public.
- **À ne pas choisir : Médecine, ni Forme et santé.** Ces deux catégories obligent à déclarer si l'appli est un dispositif médical, et attirent l'attention du relecteur sur un contenu médical que l'appli n'a pas. La catégorie Shopping vise les biens de consommation : elle ne convient pas non plus.

### Droits relatifs au contenu

Question d'Apple : l'appli contient-elle, affiche-t-elle ou consulte-t-elle du contenu de tiers ?

- Réponse proposée : **Oui**, et la société détient les droits nécessaires. L'appli affiche des photos et des noms de produits qui appartiennent aux laboratoires, et parfois une vidéo de présentation d'un produit.
- **[À VALIDER]** : Elixir confirme qu'elle a le droit d'afficher ces visuels (banque d'images des produits, accords avec les laboratoires).

### Classification d'âge : réponses au questionnaire

Réponses proposées, d'après la liste des questions lue sur la page d'Apple le 22/12/2026. Les libellés français exacts sont à lire à l'écran.

| Question d'Apple | Réponse | Pourquoi |
|---|---|---|
| Contrôle parental (*Parental Controls*) | Non | L'appli n'en a pas. |
| Vérification de l'âge (*Age Assurance*) | Non | L'accès est réservé par le compte professionnel, pas par un contrôle de l'âge. |
| Accès web sans restriction (*Unrestricted Web Access*) | **Non** | L'appli n'affiche que le site de commande. Tout lien extérieur s'ouvre dans le navigateur du téléphone. Voir la réserve sur les vidéos au § 11. |
| Contenu créé par les utilisateurs (*User-Generated Content*) | Non | Rien n'est publié entre utilisateurs. |
| Réseau social (*Social Media*) | Non | |
| Réseau social désactivé pour les moins de 13 ans (*Social Media Disabled for Users Under 13*) | Sans objet | L'appli n'a pas de réseau social. |
| Messagerie et discussion (*Messaging and Chat*) | Non | Les utilisateurs ne se parlent pas entre eux. L'assistant conversationnel est masqué. |
| Partage de la position (*Shared Location*) | Non | L'appli n'utilise pas la position. |
| Publicité (*Advertising*) | **Non [À VALIDER]** | Apple vise la promotion payante dans l'appli. Les offres affichées sont celles du catalogue d'Elixir. Si un laboratoire paie pour être mis en avant, répondre Oui. |
| Grossièretés ou humour vulgaire | Aucun | |
| Thèmes d'horreur ou de peur | Aucun | |
| Alcool, tabac, drogues : consommation ou références | Aucun | Apple vise ce qui montre ou évoque la consommation d'alcool, de tabac ou d'autres substances (ivresse, cigarette, prise de drogue). Un catalogue professionnel de produits n'en montre pas. |
| Rencontres et relations | Non | |
| **Informations médicales ou de traitement** (*Medical or Treatment Information*) | **Peu fréquent [À VALIDER]** | Apple vise un contenu qui pose un diagnostic ou qui guide un traitement. L'appli n'en donne pas : ni notice, ni posologie, ni conseil. Mais le catalogue nomme des médicaments, et certains intitulés de rubrique disent ce qu'ils traitent. « Peu fréquent » est la réponse prudente. « Fréquent » ne décrirait pas l'appli ; cette réponse la ferait passer à 16 ans et plus et obligerait à la déclaration de dispositif médical. Apple exige des réponses sincères (règle 2.3.6) : à revoir si l'appli affichait un jour des notices ou des conseils de traitement. |
| Santé et bien-être (*Health or Wellness Topics*) | Non | Aucun conseil d'hygiène de vie. |
| Thèmes suggestifs ou pour adultes | Aucun | |
| Contenu sexuel ou nudité | Aucun | |
| Contenu sexuel explicite | Aucun | |
| Violence de dessin animé ou imaginaire | Aucun | |
| Violence réaliste | Aucun | |
| Violence réaliste prolongée ou sadique | Aucun | |
| Armes | Aucun | |
| Jeux d'argent | Non | |
| Jeux d'argent simulés | Aucun | |
| Concours | Aucun | |
| Coffres à butin (*Loot Boxes*) | Non | |
| Catégories d'âge et relèvement (*Age Categories and Override*) | Sans objet (*Not Applicable*) | L'appli n'est pas faite pour les enfants. |

**Résultat attendu : 13 ans et plus**, d'après le tableau d'Apple (« informations médicales peu fréquentes »). Avec « Aucun » à cette question, le résultat serait 4 ans et plus. Pour une appli réservée à des professionnels, cet écart n'a pas de conséquence.

Option laissée à Elixir : Apple permet de relever soi-même la classification (*Override to Higher Age Rating*). Ce n'est pas nécessaire. **[À VALIDER]** si la société souhaite afficher 18 ans et plus.

Déclaration « dispositif médical réglementé » : pour une appli distribuée dans l'Union européenne, au Royaume-Uni ou aux États-Unis, Apple ne la demande que si la catégorie est Médecine ou Forme et santé, ou si la réponse ci-dessus est « Fréquent ». Avec les choix de cette fiche, elle n'est pas demandée. Si la question apparaît quand même, la réponse est **Non** : l'appli n'est pas un dispositif médical.

---

## 2. Fiche de la version 1.0

### Texte promotionnel (170 caractères au plus)

```
Réservée aux pharmacies d’officine clientes d’Elixir Pharma : passez vos commandes, suivez-les et retrouvez vos factures et bons de livraison sur votre iPhone.
```
(159 caractères sur 170 ; 165 octets. Recompté par commande le 22/12/2026.)

### Description (4 000 caractères au plus)

```
Elixir Pharma est l’application de commande réservée aux pharmacies d’officine clientes d’Elixir Pharma.

Elle s’adresse aux pharmaciens d’officine et à leurs équipes. Elle n’est pas destinée au public : aucune vente aux particuliers, aucun conseil médical. Sans compte client, il n’est pas possible de commander.

COMMANDER EN QUELQUES GESTES
• Parcourez le catalogue et les offres proposés à votre officine.
• Recherchez un produit par son nom, son code CIP ou son laboratoire.
• Scannez le code-barres ou le Datamatrix d’une boîte avec l’appareil photo : le produit s’affiche, prêt à être ajouté au panier.
• Composez votre panier, puis validez votre commande.

SUIVRE VOS COMMANDES
• Retrouvez vos commandes et leur avancement.
• Ouvrez vos factures et vos bons de livraison, enregistrez-les ou partagez-les depuis votre iPhone.

NE RIEN MANQUER
• Gardez vos produits habituels en favoris.
• Demandez à être averti du retour en stock d’un produit.
• Recevez, si vous le souhaitez, des notifications : suivi de vos commandes, retours en stock, informations de service, offres. Chaque type de notification s’active et se coupe séparément. Aucune n’est nécessaire pour commander.

UN ACCÈS RÉSERVÉ AUX PROFESSIONNELS
• Les comptes sont ouverts par Elixir Pharma après vérification de l’officine. L’application ne permet pas de créer un compte.
• Vous vous connectez avec votre adresse e-mail, puis avec un code à 6 chiffres reçu par e-mail. Il n’y a pas de mot de passe à retenir.
• Aucun paiement dans l’application : vos commandes sont facturées à l’officine, comme aujourd’hui.

VOS DONNÉES
• Aucune publicité, aucun traceur publicitaire.
• L’appareil photo sert uniquement à lire un code-barres et à photographier un justificatif à joindre à une commande.
• Vous pouvez demander la suppression de votre compte depuis l’application, dans « Mon compte ».

NOUS CONTACTER
Votre officine n’est pas encore cliente, ou vous avez une question ? Écrivez à pharmacien@elixirpharma.fr ou appelez le 01 86 04 39 95.
```
(2 009 caractères sur 4 000 ; 2 122 octets. Recompté par commande le 22/12/2026.)

Règles suivies pour ce texte, à garder si on le modifie :

- aucun nom de médicament, aucun nom de laboratoire, aucun prix, aucune remise (publicité auprès du public, section 10 e de la conception) ;
- aucune mention d'une autre marque de téléphone ou d'un autre magasin d'applications (règle 2.3.10 d'Apple) ;
- **[À VALIDER]** par le pharmacien responsable, avec les captures d'écran, avant la soumission.

### Mots-clés (100 au plus, séparés par des virgules, sans espace)

```
pharmacie,officine,pharmacien,commande,grossiste,parapharmacie,cip,stock,facture,livraison,scan
```
(95 caractères sur 100. Apple compte en octets : ce texte est sans accent, il pèse donc aussi 95 octets.)

Le nom de l'appli n'est pas répété, comme Apple le demande. Aucun nom de laboratoire, de médicament, d'autre appli ni d'autre société : Apple l'interdit dans les mots-clés. Chaque mot a plus de deux lettres, comme Apple l'exige.

### Adresses web

| Champ | Valeur |
|---|---|
| URL d'assistance (obligatoire) | **[À COMPLÉTER PAR ELIXIR : adresse d'une page publique qui donne l'adresse postale, l'e-mail et le téléphone de la société]**. Apple exige de vraies coordonnées. Coordonnées déjà affichées par le site : pharmacien@elixirpharma.fr, 01 86 04 39 95. |
| URL marketing (facultative) | **[À COMPLÉTER PAR ELIXIR : adresse du site de présentation de la société]**, ou laisser vide. |
| URL de la politique de confidentialité (obligatoire) | **[À COMPLÉTER PAR ELIXIR : adresse de la page publique « Mentions légales et confidentialité »]**. Cette page n'existe pas encore. Elle doit dire ce que l'appli recueille (voir § 8), pourquoi, combien de temps, à qui c'est transmis, et comment demander la suppression. |
| URL « choix de confidentialité » (facultative) | Laisser vide, ou la même page à la rubrique « Supprimer mon compte ». Apple dit seulement que cette adresse est facultative. |

Conseil : placer ces pages sous le même nom de domaine que le site affiché par l'appli, ou sous celui de la société.

### Mention de droits d'auteur

```
2026 Elixir Pharma
```

Apple ajoute lui-même le signe ©. **[À COMPLÉTER PAR ELIXIR : dénomination sociale exacte, telle qu'au Kbis]**. L'année est celle où les droits sont nés : mettre 2027 si l'on préfère l'année de publication.

### Captures d'écran (rappel)

Captures iPhone seulement, puisque la première version ne vise pas l'iPad. Même règle que la description : aucun médicament, aucun nom de laboratoire, aucun prix réel. Elles se font avec le compte de démonstration.

---

## 3. Tarif, pays, statut de commerçant

| Champ | Valeur |
|---|---|
| Prix | Gratuit. Aucun achat intégré. |
| Pays de distribution | **France seule [À VALIDER]**. Les clientes sont des officines françaises. Limiter à la France évite les règles propres aux autres pays. |
| Mode de distribution | Publique. Repli décidé d'avance : « non répertoriée » (voir § 7). |
| Statut de commerçant (règlement européen sur les services numériques) | À déclarer : la société est un professionnel. Pour une société, Apple affiche de lui-même l'adresse rattachée à son numéro D-U-N-S, et demande un téléphone et un e-mail à publier sur la fiche : **[À COMPLÉTER PAR ELIXIR : téléphone et e-mail à publier ; vérifier que l'adresse du numéro D-U-N-S est la bonne]**. |
| Mise en ligne après validation | **Manuelle [À VALIDER]**, pour choisir le jour de l'annonce aux pharmacies. |

---

## 4. Informations pour la relecture (non visibles du public)

| Champ | Valeur |
|---|---|
| Connexion requise | Oui. |
| Nom d'utilisateur | **[À COMPLÉTER : adresse e-mail du compte de démonstration]** |
| Mot de passe | **[À COMPLÉTER : code à 6 chiffres du compte de démonstration]**. L'appli n'a pas de mot de passe : on met le code dans ce champ, et on le répète dans les notes. |
| Personne à contacter | **[À COMPLÉTER PAR ELIXIR : prénom, nom, e-mail]** |
| Téléphone | **[À COMPLÉTER PAR ELIXIR]**, au format international exigé par Apple (un numéro français s'écrit +33 suivi du numéro sans le premier zéro). Mieux vaut une personne qui puisse répondre en anglais : c'est un conseil, pas une règle écrite d'Apple. |
| Notes | Le texte anglais du § 6. Limite d'Apple : 4 000 octets. |

**Les identifiants de démonstration ne s'écrivent jamais dans ce dépôt, qui est public.** Ils se saisissent directement dans App Store Connect. Apple peut rejeter la soumission si les identifiants ne fonctionnent plus au moment de la relecture : le compte reste ouvert tant que l'appli est publiée, et tout changement de code est reporté le jour même dans App Store Connect.

**Un compte de démonstration réservé à Apple.** Il ne doit pas servir aussi à la relecture de l'autre magasin d'applications. Le panneau « Notifications » liste les appareils du compte avec leur type : un téléphone d'une autre marque y apparaîtrait, alors qu'Apple ne veut voir aucune autre plateforme dans l'appli (règle 2.3.10).

**Pièces à joindre**

1. L'autorisation de l'établissement, avec un résumé d'une page en anglais. **[À COMPLÉTER PAR ELIXIR : nature exacte de l'autorisation, autorité qui l'a délivrée, numéro]**. Apple demande aux secteurs réglementés de prouver qu'ils sont autorisés à exercer. Vérifier que le titulaire de l'autorisation et le titulaire du compte développeur sont la même société.
2. Un PDF avec trois codes d'exemple (code-barres et Datamatrix) de produits du catalogue de démonstration. Sans eux, le relecteur ne peut pas essayer le lecteur.
3. La version française des notes (§ 5), pour mémoire.
4. Si possible, une courte vidéo filmée sur un iPhone : un scan, puis une notification reçue.

---

## 5. Notes pour la relecture — version française

Version de référence pour Elixir. C'est la version anglaise du § 6 qui se colle dans App Store Connect.

```
ELIXIR PHARMA - NOTES POUR LA RELECTURE

1. QUI NOUS SOMMES, À QUI S'ADRESSE L'APPLI
Elixir Pharma est un grossiste pharmaceutique français ([À COMPLÉTER PAR ELIXIR : statut réglementaire exact, numéro d'autorisation]). Nous approvisionnons les pharmacies d'officine. L'appli est l'outil de commande des pharmaciens et de leurs équipes. Elle n'est pas destinée au public : rien n'est vendu aux particuliers, aucun conseil médical n'est donné. Notre autorisation est jointe, avec un résumé en anglais.

2. POURQUOI UN COMPTE EST EXIGÉ (3.2)
Nous vérifions chaque officine avant d'ouvrir son compte. Toute pharmacie d'officine de France peut demander à devenir cliente. L'appli est ouverte à toute une profession, et non au personnel d'une seule organisation : c'est pourquoi nous avons choisi la distribution publique. Si vous estimez que la distribution non répertoriée convient mieux, dites-le-nous : nous la demanderons.

3. COMPTE DE DÉMONSTRATION
Il n'y a pas de mot de passe. Étape 1 : saisir l'adresse e-mail. Étape 2 : saisir le code à 6 chiffres. Pour ce compte, le code est fixe et aucun e-mail n'est envoyé.
E-mail : [À COMPLÉTER]
Code : [À COMPLÉTER]
Le compte reste ouvert en permanence. Il montre un catalogue d'exemple sans médicament et des commandes d'exemple. Un bandeau indique « Démonstration : aucune commande n'est transmise » : ses commandes sont simulées, jamais expédiées. Les comptes des clientes ont les mêmes écrans et les mêmes fonctions, avec le catalogue complet, qui comprend des médicaments.

4. FONCTIONS NATIVES (4.2)
Les écrans sont un contenu web que nous hébergeons, dans une coquille native. Fonctions natives :
- Lecteur de code-barres : toucher « Scanner » près du champ de recherche, à l'accueil. Il lit les codes EAN-13 et DataMatrix et ouvre le produit. Trois codes d'exemple sont joints (PDF) : les afficher sur un autre écran.
- Notifications : menu > « Notifications » > « Activer les notifications », puis « Envoyer une notification de test ».
- Documents : « Mes commandes » > une commande > « Facture » ou « Bons de livraison ». Le PDF s'ouvre dans la visionneuse du téléphone ; il peut être enregistré ou partagé.
- Écran hors connexion avec « Réessayer ».
L'administration du site est inaccessible depuis l'appli.

5. AUCUN ACHAT INTÉGRÉ (3.1.3(e))
L'appli ne sert qu'à commander des biens physiques, livrés à l'officine et facturés hors de l'appli. Ni paiement, ni abonnement, ni contenu numérique.

6. APPAREIL PHOTO
Deux usages seulement : lire le code-barres d'un produit, et photographier un justificatif joint à une commande pour quelques produits (une ordonnance dont le pharmacien a masqué au préalable l'identité du patient). L'autorisation est demandée au premier usage, jamais au lancement. L'appli fonctionne sans elle.

7. NOTIFICATIONS (4.5.4)
Facultatives, jamais nécessaires pour commander. Quatre interrupteurs : commandes, retour en stock, informations de service, offres. Les offres sont désactivées par défaut.

8. SUPPRESSION DE COMPTE (5.1.1(v))
L'appli ne crée pas de compte : nous les ouvrons. L'utilisateur peut tout de même demander la suppression dans l'appli : menu > « Mon compte » > « Supprimer mon compte ». L'écran confirme la demande, annonce le délai et indique ce que la loi nous impose de conserver (commandes, factures). La politique de confidentialité est liée sur l'écran de connexion et dans « Mon compte ».

9. CONFIDENTIALITÉ
Ni publicité, ni suivi, ni outil d'analyse tiers. L'assistant conversationnel du site n'est pas disponible dans l'appli.

10. DIVERS
Langue : français. Disponibilité : [À COMPLÉTER : France]. Essayée sur : [À COMPLÉTER : appareils, versions d'iOS]. Services externes : [À COMPLÉTER]. Contact pendant la relecture : [À COMPLÉTER : nom, e-mail, téléphone].
```
(3 773 caractères, 3 883 octets sur 4 000. Les mentions « À COMPLÉTER » changeront ce compte.)

---

## 6. Notes pour la relecture — version anglaise (à coller dans App Store Connect)

```
ELIXIR PHARMA - NOTES FOR APP REVIEW

1. WHO WE ARE, WHO THE APP IS FOR
Elixir Pharma is a French pharmaceutical wholesaler ([TO COMPLETE: exact regulatory status, authorisation number]). We supply community pharmacies. The app is the ordering tool of pharmacists and their staff. It is not for the public: nothing is sold to consumers and no medical advice is given. Our authorisation is attached, with an English summary.

2. WHY AN ACCOUNT IS REQUIRED (3.2)
We verify each pharmacy before opening its account. Any community pharmacy in France may apply to become a customer. The app is open to a whole profession, not to the staff of one organisation: this is why we chose public distribution. If you consider that unlisted distribution fits better, please tell us and we will request it.

3. DEMO ACCOUNT
There is no password. Step 1: enter the e-mail address. Step 2: enter the 6-digit code. For the demo account the code is fixed and no e-mail is sent.
E-mail: [TO COMPLETE]
Code: [TO COMPLETE]
The account stays open permanently. It shows a sample catalogue without medicines and sample orders. A banner says "Démonstration : aucune commande n'est transmise": its orders are simulated and never shipped. Customer accounts use the same screens and functions, with the full catalogue, which includes medicines.

4. NATIVE FEATURES (4.2)
The screens are web content hosted by us, in a native shell. Native features:
- Barcode scanner: tap "Scanner" beside the search field on the home screen. It reads EAN-13 and DataMatrix codes and opens the product. Three sample codes are attached (PDF): show them on another screen.
- Push notifications: menu > "Notifications" > "Activer les notifications", then "Envoyer une notification de test".
- Documents: "Mes commandes" > an order > "Facture" or "Bons de livraison". The PDF opens in the system viewer and can be saved or shared.
- Offline screen with retry.
The administration area of the website cannot be reached from the app.

5. NO IN-APP PURCHASE (3.1.3(e))
The app only orders physical goods, delivered to the pharmacy and invoiced outside the app. No payment, no subscription, no digital content.

6. CAMERA
Two uses only: scanning a product barcode, and photographing a supporting document attached to an order for a few products (a prescription whose patient identity the pharmacist has masked beforehand). Permission is asked at first use, never at launch. The app works without it.

7. NOTIFICATIONS (4.5.4)
Optional, never required to order. Four switches: orders, back in stock, service information, offers. Offers are off by default.

8. ACCOUNT DELETION (5.1.1(v))
The app does not create accounts: we open them. A user can still request deletion in the app: menu > "Mon compte" > "Supprimer mon compte". The screen confirms the request, gives the time needed and lists what we must keep by law (orders, invoices). The privacy policy is linked on the sign-in screen and in "Mon compte".

9. PRIVACY
No advertising, no tracking, no analytics SDK. The website's AI assistant is not available in the app.

10. OTHER
Language: French. Availability: [TO COMPLETE: France]. Tested on: [TO COMPLETE: devices, iOS versions]. External services: [TO COMPLETE]. Contact during review: [TO COMPLETE: name, e-mail, phone].
```
(3 276 caractères, 3 277 octets sur 4 000. Il reste environ 700 octets pour remplacer les mentions « TO COMPLETE ».)

**Ce que ces notes affirment et qu'il faut pouvoir tenir**

- « Toute pharmacie d'officine de France peut demander à devenir cliente » : c'est l'argument central face à la règle 3.2. **[À VALIDER]** : est-ce exact, sans exception ?
- « Grossiste pharmaceutique » : formule provisoire. **[À COMPLÉTER PAR ELIXIR : statut réglementaire exact]**.
- Les libellés « Scanner », « Supprimer mon compte » et le bandeau de démonstration viennent de la conception. Ils sont à relire sur l'appli finale. La rubrique « MON COMPTE » du menu et les libellés « Notifications », « Activer les notifications », « Envoyer une notification de test », « Mes commandes », « Facture » et « Bons de livraison » existent déjà dans le site.
- « Un contenu web que nous hébergeons » (*web content hosted by us*) : le site est servi sous un nom de domaine qui n'est pas celui de la société. **[À VALIDER]** : Elixir confirme qu'elle maîtrise ce nom de domaine, et sait le dire au relecteur s'il le demande.
- « L'autorisation est demandée au premier usage, jamais au lancement » et « Les offres sont désactivées par défaut » : à constater sur l'iPhone (voir § 0). La seconde phrase est fausse tant que le code n'a pas changé.
- « Services externes » (*External services*) : Apple demande la liste des prestataires dont l'appli dépend. Le code en montre quatre familles : un hébergeur du site et de ses fonctions (Netlify), un service de connexion et de base de données (Supabase), le logiciel de gestion de la société (Odoo) et un service d'envoi d'e-mails (Resend), plus le service de notifications d'Apple. **[À COMPLÉTER PAR ELIXIR : liste confirmée]**. Aucun prestataire de paiement. Aucun service d'intelligence artificielle dans l'appli, puisque l'assistant y est masqué.
- Le compte de démonstration montre un catalogue sans médicament, alors que les clientes voient le catalogue complet. Les notes le disent franchement : Apple sanctionne ce qui est caché au relecteur, pas ce qui lui est expliqué.
- Les numéros entre parenthèses sont ceux des règles d'Apple (*App Review Guidelines*).

---

## 7. Règle 3.2 : l'explication, puis le repli « distribution non répertoriée »

**Le risque.** Une appli réservée aux clientes d'une société est le cas qu'Apple conteste le plus souvent. Son message de rejet habituel dit en substance : l'appli est faite pour une entreprise précise, ses partenaires, ses clients ou ses employés, alors que la distribution publique a été choisie. Cette phrase ne figure pas dans le texte publié de la règle 3.2, relu le 22/12/2026 : c'est une pratique des relecteurs, connue par les témoignages de développeurs. Il n'y a donc pas de seuil écrit, et le résultat dépend du relecteur.

**La réponse, en trois temps.**

1. Les notes (§ 5 et 6) expliquent d'avance pourquoi l'appli est publique : elle s'adresse à toute une profession, et non au personnel d'une seule organisation.
2. Si Apple oppose quand même la règle 3.2, répondre dans le fil de la relecture avec les mêmes arguments, et proposer un appel.
3. Si Apple maintient sa position, demander la **distribution non répertoriée** (*unlisted app distribution*).

**Ce qu'est la distribution non répertoriée**, d'après la page d'Apple lue le 22/12/2026 :

- l'appli reste sur l'App Store, mais elle n'apparaît ni dans la recherche, ni dans les catégories, ni dans les classements. On l'installe par un lien direct ;
- la demande se fait par un formulaire d'Apple, après avoir soumis l'appli à la relecture et ajouté une phrase dans les notes ;
- la demande est refusée si l'appli est encore en version d'essai ;
- le choix vaut pour toutes les versions suivantes. La page ne dit pas si l'on peut revenir à la distribution publique : **à tenir pour définitif** ;
- toute personne qui a le lien peut installer l'appli. La connexion par compte professionnel reste donc la seule barrière, comme aujourd'hui.

**Ce que cela change pour les pharmacies** : rien dans l'appli. Elles reçoivent le lien par e-mail, par le site ou par un code à scanner, au lieu de chercher « Elixir Pharma » dans l'App Store.

**[À VALIDER]** : la présidente accepte-t-elle ce repli d'avance ? La conception le prévoit (section 10 f).

Phrase à ajouter en tête des notes anglaises si l'on bascule sur ce repli :

```
This app is intended for unlisted distribution. We have submitted the unlisted app distribution request form.
```

---

## 8. Confidentialité de l'app : réponses au formulaire d'Apple (étiquettes)

Ces réponses sont déduites du code du site et de la coquille iPhone, lus le 22/12/2026. Apple compte aussi ce que recueille le site affiché dans l'appli : c'est donc le site qui fait l'essentiel de la liste. Les libellés anglais sont ceux de la page d'Apple ; les libellés français sont à lire à l'écran.

### Première question : recueillez-vous des données avec cette appli ?

**Oui.**

### Données recueillies, toutes « liées à l'utilisateur »

Tout ce que l'appli recueille est rattaché au compte de l'officine. Rien n'est recueilli de façon anonyme. La colonne « Finalités » reprend les choix du formulaire d'Apple.

| Type de donnée (libellé d'Apple) | Ce que c'est dans l'appli | Finalités à cocher |
|---|---|---|
| Coordonnées → **Adresse e-mail** (*Email Address*) | L'adresse saisie pour se connecter. Elle sert aussi aux e-mails de service : code de connexion, confirmation de commande, retour en stock. | Fonctionnalité de l'app (*App Functionality*). **[À VALIDER]** : si Elixir envoie des e-mails commerciaux à cette adresse, cocher aussi Publicité ou marketing du développeur. |
| Identifiants → **Identifiant utilisateur** (*User ID*) | Le code CIP de l'officine et l'identifiant de son compte. | Fonctionnalité de l'app ; Analyse (*Analytics*) ; Personnalisation du produit (*Product Personalization*) ; Publicité ou marketing du développeur (*Developer's Advertising or Marketing*) |
| Identifiants → **Identifiant de l'appareil** (*Device ID*) | L'adresse technique que donne Apple pour envoyer les notifications à ce téléphone. Elle n'est enregistrée que si la pharmacie active les notifications, avec le type d'appareil et les dates d'activation, de dernière utilisation et de dernier envoi. | Fonctionnalité de l'app ; Publicité ou marketing du développeur |
| Achats → **Historique d'achats** (*Purchase History*) | Les commandes passées. | Fonctionnalité de l'app ; Personnalisation du produit ; Analyse |
| **Historique de recherche** (*Search History*) | Les mots recherchés dans le catalogue, avec le nombre de résultats. | Analyse |
| Données d'utilisation → **Interactions avec le produit** (*Product Interaction*) | Les favoris, les demandes « M'avertir du retour », et le produit ajouté au panier à la suite d'une recherche. | Fonctionnalité de l'app ; Analyse |
| Contenu utilisateur → **Photos ou vidéos** (*Photos or Videos*) | La photo du justificatif jointe à une commande. | Fonctionnalité de l'app |
| Contenu utilisateur → **Autre contenu utilisateur** (*Other User Content*) | Le justificatif joint sous forme de fichier PDF. | Fonctionnalité de l'app |
| Santé et forme → **Santé** (*Health*) **[À VALIDER]** | Le justificatif est une ordonnance dont le pharmacien a masqué l'identité du patient. Le médicament, la posologie, la date et le prescripteur restent lisibles. | Fonctionnalité de l'app |

**Pourquoi ces finalités**

- *Analyse* : l'équipe d'Elixir consulte les recherches les plus fréquentes et les recherches sans résultat, pour compléter le catalogue. Ces recherches sont enregistrées avec le CIP de l'officine.
- *Personnalisation du produit* : la rubrique « À renouveler » et les suggestions du panier s'appuient sur les commandes passées.
- *Publicité ou marketing du développeur* : Apple range dans cette case les messages commerciaux envoyés directement aux utilisateurs. Les notifications « Offres et nouveautés » en sont. Elles ne partent que si la pharmacie les a activées. Il n'y a aucune publicité de tiers.

**Sur la ligne « Santé » [À VALIDER par le pharmacien responsable et le référent à la protection des données].** Apple range dans cette case toute donnée médicale fournie par l'utilisateur. Une ordonnance au nom masqué n'identifie plus directement le patient, mais ce masquage est fait et déclaré par la pharmacie, et l'appli ne le contrôle pas. La réponse prudente est de cocher « Santé ». Ne pas la cocher engagerait la société sur un point que l'appli ne garantit pas. La politique de confidentialité doit de toute façon décrire ce traitement : le document est transmis au laboratoire concerné, puis effacé au bout de 90 jours (durée lue dans le code, **[À VALIDER PAR ELIXIR]**). Cocher « Santé » place ces documents sous la règle 5.1.3 d'Apple : pas d'usage publicitaire, et aucune information de santé gardée dans iCloud. L'appli ne doit donc pas conserver ces fichiers sur le téléphone.

### Données non recueillies par l'appli

| Type de donnée | Réponse | Explication |
|---|---|---|
| Nom, téléphone, adresse postale | Non recueillis par l'appli | Le nom, l'adresse et le téléphone de l'officine viennent du fichier clients d'Elixir. L'appli ne les demande pas. **Exception** : si la demande d'accès « Devenir cliente » devient un formulaire dans l'appli, il faudra ajouter Nom, Numéro de téléphone et Adresse, finalité Fonctionnalité de l'app. |
| Informations financières, moyens de paiement | Non | Aucun paiement dans l'appli. |
| Position, précise ou approximative | Non | L'appli ne demande pas la position et le site ne l'utilise pas. |
| Contacts du téléphone | Non | |
| Informations sensibles | Non | |
| Historique de navigation | Non | L'appli n'affiche que le site de commande. |
| E-mails ou messages, enregistrements sonores | Non | L'assistant conversationnel est masqué dans l'appli. Pas de micro. |
| Assistance client | Non déclaré | La demande de suppression de compte est rare, facultative et faite par l'utilisateur lui-même : Apple permet de ne pas la déclarer, à condition que le formulaire affiche clairement le nom du compte et ce qui est envoyé. À revoir si l'assistant est rouvert. |
| Données publicitaires | Non | Aucune publicité. |
| Diagnostic (pannes, performances) | Non | Aucun outil de rapport de panne ni de mesure dans l'appli. |
| Environnement, corps | Non | La conception prévoit que l'image de l'appareil photo soit lue sur le téléphone, et que seul le code lu soit utilisé. À contrôler quand le lecteur sera écrit (voir § 11). |

### Suivi (*tracking*)

**Non. Aucune donnée ne sert à suivre l'utilisateur.**

Au sens d'Apple, suivre, c'est croiser les données de l'appli avec celles d'autres sociétés pour de la publicité ciblée, ou les céder à un courtier en données. L'appli ne fait ni l'un ni l'autre :

- aucune publicité, aucun traceur publicitaire, aucun outil d'analyse de tiers, ni dans la coquille iPhone ni dans le site ;
- l'appli ne demande pas l'identifiant publicitaire du téléphone, et n'affiche donc pas la fenêtre « Autoriser le suivi » ;
- la coquille iPhone déclare elle-même « aucun suivi » dans son manifeste de confidentialité.

### Trois précisions pour répondre juste

1. **Adresse de connexion à Internet (adresse IP).** Le site s'en sert pour limiter les essais de connexion abusifs. Elle n'est pas écrite en clair dans la base : seule une empreinte y est gardée. Les essais sont comptés sur une heure au plus, et un ménage automatique efface les traces de plus d'un jour. Elle ne sert ni à localiser, ni à identifier un appareil. Elle n'est donc pas déclarée. **[À COMPLÉTER PAR ELIXIR : durée de conservation des journaux chez l'hébergeur du site]** : si l'hébergeur garde les adresses IP plus longtemps, le mentionner dans la politique de confidentialité.
2. **Destinataires.** Les étiquettes d'Apple ne listent pas les destinataires, mais la politique de confidentialité le doit : Apple pour l'acheminement des notifications, le laboratoire concerné pour un justificatif, et les prestataires techniques. **[À COMPLÉTER PAR ELIXIR : hébergeurs, prestataire d'envoi des e-mails, pays d'hébergement, durées de conservation, nom du délégué à la protection des données ou du référent]**.
3. **Manifeste de confidentialité de la coquille iPhone.** Sa liste des données recueillies est encore vide. Elle doit reprendre le tableau ci-dessus avant l'envoi à Apple, pour que le manifeste et les étiquettes disent la même chose.

Ces réponses sont à relire à chaque nouvelle fonction. En particulier : si l'assistant conversationnel est rouvert dans l'appli, il faudra ajouter les messages échangés, citer le prestataire d'intelligence artificielle et recueillir un accord explicite avant le premier envoi (règle 5.1.2 d'Apple).

---

## 9. Chiffrement : déclaration pour l'exportation

**Réponse : l'appli n'utilise aucun chiffrement autre que celui du système d'Apple.**

- Les échanges avec le site passent par la connexion sécurisée du téléphone (HTTPS). L'appli n'embarque aucun outil de chiffrement propre.
- Le projet iPhone porte déjà la mention correspondante (`ITSAppUsesNonExemptEncryption` = non). Apple ne pose donc pas la question à chaque envoi.
- Si App Store Connect pose quand même la question du type de chiffrement, choisir la réponse « aucun des algorithmes mentionnés ci-dessus » (ni chiffrement propriétaire, ni chiffrement standard ajouté à celui du système). Libellé exact à revérifier le jour de la soumission.
- **Aucun document à fournir.** D'après la page d'Apple lue le 22/12/2026, la déclaration française de chiffrement n'est demandée que si l'appli utilise un chiffrement qui ne vient pas du système.
- À revoir si l'on ajoute un jour un coffre de session, un verrouillage ou tout autre outil de chiffrement.

Réserve : la règle française elle-même (contrôle des moyens de cryptologie, ANSSI) n'a pas été relue à la source. **[À VALIDER PAR ELIXIR]** en cas de doute.

---

## 10. Ce que la présidente doit valider ou compléter

**À compléter (informations que seule la société détient)**

1. Dénomination sociale exacte pour la mention de droits d'auteur et le compte développeur.
2. Statut réglementaire exact de l'établissement, autorité, numéro d'autorisation, et la pièce à joindre avec son résumé en anglais.
3. Adresse de la page d'assistance, de la page « Mentions légales et confidentialité » (à créer) et, si souhaité, du site de présentation.
4. Téléphone et e-mail à publier au titre du statut de commerçant ; adresse du numéro D-U-N-S vérifiée, car Apple l'affiche d'office.
5. Personne à contacter pendant la relecture : nom, e-mail, téléphone, capable de répondre en anglais.
6. Identifiants du compte de démonstration, saisis dans App Store Connect seulement.
7. Hébergeurs, prestataire d'e-mails, pays d'hébergement, durées de conservation, délégué ou référent à la protection des données : pour la politique de confidentialité.
8. Appareils et versions d'iOS sur lesquels l'appli a été essayée.

**À valider (choix proposés dans cette fiche)**

9. Nom « Elixir Pharma » et sous-titre « Commandes pour les officines ».
10. Description, texte promotionnel et mots-clés, relus par le pharmacien responsable.
11. Catégorie « Économie et entreprise » seule, sans catégorie secondaire.
12. Classification d'âge : « Informations médicales ou de traitement » = peu fréquent (13 ans et plus). « Fréquent » ne décrirait pas l'appli.
13. Question « Publicité » : Non, sauf si un laboratoire paie pour être mis en avant dans l'appli.
14. Droits sur les photos et les vidéos des produits.
15. Distribution en France seule, mise en ligne manuelle.
16. Affirmation « toute pharmacie d'officine de France peut demander à devenir cliente ».
17. Repli « distribution non répertoriée » accepté d'avance si Apple oppose la règle 3.2, en sachant qu'il est à tenir pour définitif.
18. Nom de domaine sous lequel le site est servi : la société confirme qu'elle le maîtrise.
19. E-mails commerciaux envoyés ou non à l'adresse de connexion (étiquette « Adresse e-mail », § 8).
20. Ligne « Santé » des étiquettes de confidentialité, pour les ordonnances au nom masqué.
21. Durée de 90 jours pour l'effacement des justificatifs, lue dans le code.
22. Compte de démonstration : catalogue d'exemple sans aucun médicament, commandes simulées, compte ouvert en permanence.

**À faire avant la soumission (voir § 0)**

23. Construire puis constater sur un iPhone : lecteur de code-barres, documents, notifications, offres désactivées par défaut, « Supprimer mon compte », lien de confidentialité dès l'écran de connexion, autorisation de l'appareil photo demandée au premier usage seulement.
24. Remplacer, dans l'appli, le renvoi vers le formulaire extérieur de demande d'accès.
25. Manifeste de confidentialité de la coquille iPhone : rempli le 22/12/2026 d'après le § 8 (neuf types de données, liés au compte, sans suivi). À retoucher si une réponse du § 8 change, notamment la ligne « Santé ».
26. Relire les libellés cités dans les notes et corriger les notes s'ils ont changé.
27. Décider si le catalogue et les prix restent lisibles sans connexion (conception, section 10 f), puisque la fiche dit l'appli réservée aux clientes.
28. Ouvrir un compte de démonstration réservé à Apple, distinct de celui de l'autre magasin d'applications.
29. Essayer l'appli sur un iPad, où elle s'affiche au format iPhone (voir § 11).
30. Recompter les notes en octets une fois les mentions « TO COMPLETE » remplacées : la limite est de 4 000 octets.

---

## 11. Ce qui n'a pas pu être vérifié

- **Aucun essai sur un téléphone.** Tout vient de la lecture du code et des documents.
- **Le code change encore.** La copie de travail a été relue le 22/12/2026 ; elle n'est ni enregistrée dans l'historique du dépôt, ni mise en ligne. Le tableau du § 0 est à refaire sur la version soumise.
- **iPad.** L'appli vise l'iPhone seul. Apple demande pourtant qu'une appli iPhone fonctionne sur iPad « chaque fois que possible » (règle 2.4.1), et un relecteur peut l'essayer sur un iPad, où elle s'affiche au format iPhone. Cet essai n'a pas été fait.
- **Les fonctions du § 0 qui ne sont pas encore écrites.** Les étiquettes de confidentialité devront être relues quand elles le seront.
- **Vidéos de produits.** Certaines fiches affichent une vidéo par un lecteur de vidéos extérieur, chargé au clic. À essayer sur iPhone : si ce lecteur permet de naviguer librement sur le web sans quitter l'appli, la réponse « Accès web sans restriction : Non » ne tient plus. Il faudrait alors masquer ces vidéos dans l'appli.
- **Images et vidéos servies par des tiers.** Les photos des produits et les vignettes des vidéos viennent de serveurs extérieurs, qui voient l'adresse de connexion du téléphone. Je n'ai pas établi ce qu'ils en conservent. À mentionner dans la politique de confidentialité.
- **Bibliothèque de lecture des codes-barres sur iPhone.** Elle est téléchargée à la compilation et n'a pas pu être lue. Je n'ai pas vérifié qu'elle ne transmet rien : à contrôler avant de signer les étiquettes.
- **Journaux de l'hébergeur du site.** Leur contenu et leur durée de conservation ne se lisent pas dans le code.
- **Pratique d'Apple sur la règle 3.2.** Le message de rejet cité vient de témoignages de développeurs, pas d'un texte d'Apple. Aucun cas public d'appli professionnelle acceptée après explication n'a été retrouvé.
- **Libellés français d'App Store Connect.** Les questions ont été lues en anglais. Les traductions de cette fiche sont indicatives.
- **Réponses possibles au questionnaire d'âge.** La page d'Apple donne les questions et les classements, pas la liste des réponses proposées pour chacune.
- **Nouvelle échéance du questionnaire d'âge** notée dans la conception (12/01/2027) : non retrouvée sur les pages lues.
- **Questionnaire de chiffrement d'App Store Connect** : libellés exacts non relus.
- **Règle française sur les moyens de cryptologie** : non relue à la source.
- **Statut de commerçant.** La page d'Apple ne dit pas ce qui arrive à une appli dont l'éditeur ne l'a pas déclaré. À déclarer avant la soumission.
- **Limite de la mention de droits d'auteur** et **possibilité de joindre des fichiers aux notes** : la page d'Apple lue ne les précise pas. La page sur la relecture demande bien de « joindre » les justificatifs dans la rubrique d'informations pour la relecture.
- **Textes de droit français** cités par les relectures internes (publicité des médicaments, données de santé) : repris de ces relectures, non relus ici.

---

## 12. Pages officielles d'Apple consultées le 22/12/2026

Tout ce qui en est tiré est à revérifier le jour de la soumission.

| Sujet | Page |
|---|---|
| Règles de relecture (2.1, 2.3.1, 2.3.6, 2.3.7, 2.3.10, 2.4.1, 3.1.3(e), 3.2, 4.2, 4.5.4, 4.8, 5.1.1, 5.1.2, 5.1.3) | https://developer.apple.com/app-store/review/guidelines/ |
| Nom, sous-titre, catégories, droits de contenu | https://developer.apple.com/help/app-store-connect/reference/app-information/app-information |
| Texte promotionnel, description, mots-clés (100 octets), adresses, droits d'auteur, notes (4 000 octets) | https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information |
| Questionnaire de classification d'âge | https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions et https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating |
| Définition des catégories | https://developer.apple.com/app-store/categories/ |
| Dispositif médical réglementé | https://developer.apple.com/help/app-store-connect/manage-app-information/declare-regulated-medical-device-status |
| Étiquettes de confidentialité | https://developer.apple.com/app-store/app-privacy-details/ |
| Préparer la relecture (compte de démonstration, code, justificatifs) | https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review |
| Suppression de compte | https://developer.apple.com/support/offering-account-deletion-in-your-app/ |
| Distribution non répertoriée | https://developer.apple.com/support/unlisted-app-distribution/ |
| Chiffrement | https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/ et https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption/ |
| Statut de commerçant | https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/ |
| Adresses de confidentialité (obligatoire, facultative) | https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy |

---

## Annexe pour l'équipe technique : où chaque affirmation se vérifie

| Affirmation | Où la vérifier |
|---|---|
| iPhone seul, français, texte de l'appareil photo, chiffrement « non » | `elixir-appli/ios/App/App/Info.plist` ; `elixir-appli/ios/App/App.xcodeproj/project.pbxproj` (`TARGETED_DEVICE_FAMILY = 1`) |
| Aucun suivi déclaré ; neuf types de données déclarés, comme au § 8 | `elixir-appli/ios/App/App/PrivacyInfo.xcprivacy` |
| Aucun outil de publicité ou d'analyse dans la coquille iPhone | `elixir-appli/package.json` ; `elixir-appli/ios/App/CapApp-SPM/Package.swift` |
| Aucun outil de publicité, d'analyse ou de paiement dans le site | `elixir-commande/package.json` ; recherche sans résultat dans `src/`, `index.html` et `netlify/functions/` |
| Connexion par e-mail puis code ; comptes réservés aux officines connues | `elixir-commande/netlify/functions/pharmacy-otp-send.js`, `pharmacy-otp-verify.js` |
| Adresse IP gardée en base sous forme d'empreinte ; fenêtre d'une heure, ménage des traces de plus d'un jour | `elixir-commande/netlify/functions/rate-limit.js` ; `pharmacy-otp-send.js` |
| Recherches enregistrées avec le CIP, statistiques réservées à l'équipe | `elixir-commande/netlify/functions/search-track.js` ; `src/components/OrderEntry.jsx` |
| Commandes enregistrées avec l'e-mail et le CIP du compte | `elixir-commande/netlify/functions/order-save.js` |
| Suggestions d'après les commandes passées | `elixir-commande/netlify/functions/ml-recommend.js` |
| Favoris et alertes de retour en stock rattachés à l'officine | `elixir-commande/netlify/functions/favoris.js`, `restock-alert.js` |
| Appareil enregistré pour les notifications, quatre types tous activés par défaut aujourd'hui, pas d'offre par e-mail de secours | `elixir-commande/sql/push-schema.sql` ; `netlify/functions/push-abonnement.js` ; `src/notifications/regles.js` (`CATEGORIES_DEFAUT`) |
| Activation des notifications dans l'appli ; rubrique « MON COMPTE » du menu | `elixir-commande/src/natif/notifications-natif.js` ; `src/notifications/client.js` ; `src/notifications/entree.jsx` |
| Vidéos de produits par un lecteur extérieur ; photos servies par un tiers | `elixir-commande/src/components/ProductMedia.jsx` |
| Page hors connexion avec « Réessayer » | `elixir-appli/www/hors-ligne.html` |
| Justificatif : ordonnance au nom masqué, transmise au laboratoire, effacée à 90 jours | `elixir-commande/src/components/JustifCartBlock.jsx` ; `netlify/functions/_lab-justif.js` |
| Assistant, administration et CRM fermés dans l'appli | `elixir-commande/src/App.jsx` ; `elixir-commande/index.html` ; `src/natif/detection.js` |
| Demande d'accès renvoyée vers un formulaire extérieur | `elixir-commande/src/App.jsx`, écran « Devenez client » |
