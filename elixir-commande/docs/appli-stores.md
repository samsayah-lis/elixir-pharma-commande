# Appli des stores (App Store et Google Play) — conception

> Demande de Zineb du 22/12/2026 : « je veux une appli disponible dans les store android et apple pour elixir commande
> (pour les pharmacies donc) ».
> État : **conception, rien n'est en ligne**. Branche `appli-stores`. Dépôt PUBLIC : aucun secret, aucune donnée réelle,
> aucune clé de signature dans ce dépôt.
> Suite de `docs/notifications.md` (appli installable et Web Push, octobre 2026) : ici, une vraie appli publiée.

## 1. Ce que sera l'appli

Une appli « Elixir Pharma » pour iPhone, iPad et Android, réservée aux pharmacies clientes, avec la même connexion
(e-mail puis code à 6 chiffres) et les mêmes écrans que le site de commande, plus ce qu'un site ne sait pas faire :

| Fonction native | Ce que la pharmacie y gagne |
|---|---|
| N1. Notifications natives | Retour en stock, commandes, informations, offres : reçues comme celles de n'importe quelle appli, sans « ajouter à l'écran d'accueil » |
| N2. Lecteur de code-barres | Viser une boîte (EAN-13 ou DataMatrix) au comptoir ou en réserve : le produit s'ouvre dans la Saisie de commande |
| N3. Documents | Factures, avoirs, bons de livraison, relevés : ouverts dans la visionneuse du téléphone, à enregistrer ou partager |
| N4. Confort d'appli | Écran clair sans connexion, écran de démarrage, encoche et barre de gestes respectées, bouton Retour d'Android |
| N5. Liens directs | Un lien `?cip=`, `?menu=`, `?commandes=1` reçu par e-mail ou WhatsApp ouvre l'appli au bon endroit |

Prévu après la première version : coffre de session (Keychain / Keystore) avec restauration sur un nouveau téléphone
(exigence Google « Zero-Tap Sign-In » d'avril 2027) et verrouillage par Face ID / empreinte.

## 2. Architecture retenue

**Une coquille native Capacitor 9 qui affiche le site en ligne**, pour les deux plateformes.

- Dossier `elixir-appli/` à la racine du dépôt, à côté de `elixir-commande/` : son propre `package.json`, hors du build
  Netlify, hors du lint et du contrôle des zones du site. Projets `ios/` (Swift Package Manager, pas de CocoaPods) et
  `android/` générés par Capacitor ; plugins officiels `@capacitor/*` seulement.
- `server.url` = l'adresse de production du site. La vue web reste **cantonnée à ce domaine** ; tout lien externe
  s'ouvre dans le navigateur du téléphone. Sans réseau ou en cas d'erreur : page locale `hors-ligne.html`
  (`server.errorPath`), avec « Réessayer ».
- Le site reconnaît l'appli par le pont que Capacitor injecte dans la page (`window.Capacitor`) et appelle les plugins
  par ce pont. **Aucune dépendance Capacitor n'entre dans le bundle du site** : hors de l'appli, le site ne change pas.
- Tout le code propre à l'appli côté site vit dans `src/natif/` et se charge à la demande.

### Pourquoi le site en ligne et pas une copie embarquée

1. Les règles de commande sont dans le front : prix de ligne et total (`src/tiers.jsx`), colisage et minimums,
   contingentement, péremption courte, heures limites de livraison. `order-save` enregistre ce que le front envoie.
   Une copie embarquée, figée jusqu'à la prochaine validation des stores, continuerait de commander avec d'anciennes
   règles (bascule tarifaire du 20/01/2027, baisses de prix, nouvelles offres).
2. Le site est mis en ligne plusieurs fois par semaine ; une appli embarquée demanderait une soumission aux stores à
   chaque fois, ou un mécanisme de mise à jour à chaud à construire et à faire accepter.
3. Embarquer change l'origine (`capacitor://localhost`, `https://localhost`) : 166 appels relatifs à réécrire, CORS de
   60 fonctions, service worker, bandeau « nouvelle version », liens des e-mails. Autant de risques sur un site en
   production pour 500 pharmacies, sans bénéfice pour elles (le catalogue, les prix et le stock exigent le réseau).

### Ce que ce choix coûte, et la parade

| Risque | Parade |
|---|---|
| Apple 4.2 (« site réemballé ») : vaut dans les deux modes | Fonctions natives N1 à N5 réelles et visibles, notes de relecture qui les décrivent, compte de démonstration |
| La doc de Capacitor dit `server.url` « non prévu pour la production » | Le pont est bien injecté sur l'origine de `server.url` (lu dans le code 9.2, iOS et Android) ; essai sur appareil à chaque montée de version de Capacitor ; si le pont manque, le site se comporte comme dans un navigateur |
| Fonction nouvelle du site visible dans l'appli sans relecture | Les évolutions restent dans l'objet annoncé (commande pour pharmacies) ; toute fonction native nouvelle passe par une version soumise |
| Pas de site, pas d'appli | Page hors-ligne locale ; l'appli ne plante jamais au lancement |

### Pourquoi Capacitor aussi sur Android (et pas une Trusted Web Activity)

La TWA garderait le Web Push actuel, mais dépend du navigateur du téléphone (Samsung Internet non garanti), n'offre
aucune fonction native et ne sait pas répondre à « Zero-Tap Sign-In » sans code natif. iOS impose de toute façon une
coquille et des notifications natives : un seul socle pour les deux plateformes.

### Versions

Capacitor 9.2 (Node 24, Xcode 27, iOS 16+, Android 8+, cible API 37). Les stores exigent le SDK iOS 27 à partir
d'avril 2027 et l'API 36 depuis août 2026 : la 9 est la seule version qui tient l'année. Les téléphones plus anciens
gardent le site et l'appli installable actuelle.

## 3. Ce qui change dans le site (mode « appli »)

Actif seulement quand `window.Capacitor.isNativePlatform()` est vrai. Hors de l'appli : aucun changement de
comportement.

| Sujet | Aujourd'hui | Dans l'appli |
|---|---|---|
| Notifications | Web Push ; sur iPhone, guide « écran d'accueil » ou « ouvrez Safari » | Parcours `natif` : permission du système, jeton d'appareil, mêmes 4 interrupteurs |
| Guides d'installation, code QR « sur téléphone » | Affichés | Masqués (et aucune mention d'Android sur iPhone : Apple 2.3.10) |
| Téléchargement d'un PDF | `blob:` + lien `download` | Fichier écrit par le plugin Filesystem, ouvert par FileViewer, partage possible |
| Recherche et Saisie | Clavier | Icône « Scanner un code-barres » en plus |
| Encoche, barre de gestes | Non gérées (en-tête, tiroir, panier collés aux bords) | `viewport-fit=cover` et marges `env(safe-area-inset-*)` |
| Impression | `window.print()` | Bouton masqué ; « Copier le bon » et le PDF restent |
| Administration et CRM (`/admin`, `#admin`, `#crm`) | Même page | Inaccessibles : retour à l'accueil des pharmacies |
| Mon compte | Notifications, « Compte et confidentialité » (identité, lien légal, « Supprimer mon compte ») : **identique sur le site et dans l'appli** (lot 8) | Le lien légal s'ouvre dans la vue (pas de nouvel onglet) |
| `confirm()`, `alert()`, choix de fichier, `tel:`, liens externes | Navigateur | Pris en charge par Capacitor (vérifié dans son code) |

## 4. Notifications natives

- **iPhone : APNs en direct** (HTTP/2, clé `.p8`, jeton ES256) ; le plugin officiel donne le jeton APNs, pas besoin de
  Firebase dans l'appli iOS. **Android : FCM HTTP v1** (compte de service, OAuth2), sans `firebase-admin`.
- Table `push_abonnements` : nouvelle colonne `canal` (`webpush` par défaut, `apns`, `fcm`) et `environnement`
  (APNs bac à sable ou production). Une ligne native garde le même modèle : `endpoint` = identifiant unique de
  l'appareil (`apns:<jeton>` ou `fcm:<jeton>`), `auth` = secret tiré au hasard par l'appli à l'activation (même preuve
  de possession que le Web Push pour « oublier » et « renouveler »). Migration SQL additive, jouée avant le code.
- Envoi : `envoyerAAppareils` (`netlify/functions/_push.js`) aiguille par canal ; mêmes catégories, plafonds, repli
  e-mail, ménage. Jeton refusé (APNs 410, FCM `UNREGISTERED`) : ligne retirée, comme un 404/410 Web Push.
- Toucher une notification ouvre l'adresse prévue (`/?cip=`, `/?menu=`, `/?commandes=1`…), même liste blanche.
- Offres et promotions : interrupteur **désactivé par défaut dans l'appli**, activé par la pharmacie (Apple 4.5.4).
  Les notifications ne sont jamais nécessaires pour commander.
- Une pharmacie qui a déjà installé l'appli web sur le même téléphone recevrait les deux : à l'activation dans
  l'appli, message « supprimez l'ancienne icône Elixir de l'écran d'accueil ».
- Secrets (clé APNs, compte de service FCM) : variables Netlify, jamais dans le dépôt ni dans une consigne de code.

## 5. Compte de démonstration pour la relecture (à valider avant d'écrire)

Apple et Google exigent un compte qui fonctionne, sans code reçu par e-mail. Principe proposé :

- une pharmacie de démonstration (adresse dédiée, fiche de test), désignée par des variables Netlify ;
- pour cette adresse seule : pas d'e-mail, un code fixe connu des relecteurs, remplaçable à tout moment ; variables
  absentes = compte fermé ;
- **aucune commande de ce compte ne part** : ni enregistrement réel, ni e-mail à l'équipe, ni relais PharmaML, ni
  Odoo, ni laboratoire ; les écritures à effet extérieur répondent « fait » sans rien faire ;
- un catalogue visible sans médicament de prescription pour les captures d'écran des fiches (publicité auprès du
  public), à valider par le pharmacien responsable.

Ce lot touche le circuit des commandes : conception détaillée et accord de Zineb avant tout code.

## 6. Ce qui ne peut venir que d'Elixir Pharma

| Démarche | Qui | Délai indicatif |
|---|---|---|
| Vérifier le numéro D-U-N-S (raison sociale et adresse identiques au Kbis) | Zineb | 0 à 30 jours |
| Apple Developer Program au nom d'ELIXIR PHARMA SAS (99 USD par an) | Zineb, titulaire du compte | **Ouvert** (dit par Zineb le 22/12/2026) ; reste à confirmer : compte au nom de la société, identifiant d'équipe |
| Google Play Console « Organisation » (25 USD une fois) | Zineb, compte Google de la société | **Ouvert** (dit par Zineb le 22/12/2026) ; reste à confirmer : type « Organisation » |
| Statut de commerçant (DSA) : e-mail et téléphone publiés sur les fiches | Zineb | Avec les comptes |
| Politique de confidentialité publique mise à jour pour l'appli | Zineb + pharmacien responsable | Avant la soumission |
| Justificatif d'autorisation de l'établissement, pour les relecteurs | Pharmacien responsable | Avant la soumission |
| Clé APNs, projet Firebase, clé de téléversement Android | Créés sur les comptes de la société | Après ouverture des comptes |

Identifiants définitifs après le premier envoi aux stores : identifiant d'appli `fr.elixirpharma.commande` (iOS et
Android), nom « Elixir Pharma ». À confirmer avant le premier envoi.

## 7. Lots

| Lot | Contenu | Dépend des comptes |
|---|---|---|
| 1 | Coquille `elixir-appli/` : configuration, page hors-ligne, icônes, écran de démarrage, autorisations | Non |
| 2 | Site, mode « appli » : détection, masquages, zones sûres, admin inaccessible, Mon compte | Non |
| 3 | Notifications natives, serveur : canal, envoi APNs et FCM, SQL, essais avec faux services | Non (essais réels : oui) |
| 4 | Notifications natives, site : parcours `natif`, panneau | Non |
| 5 | Documents natifs et lecteur de code-barres | Non |
| 6 | Liens directs : fichiers `.well-known`, ouverture dans l'appli | Oui (identifiant d'équipe, empreinte de signature) |
| 7 | Compte de démonstration | Accord de Zineb |
| 8 | Fiches des stores, captures, notes de relecture, pilote TestFlight et test interne Google | Oui |

## 8. Mise en service, dans l'ordre

1. SQL additif des notifications (colonnes `canal`, `environnement`), joué par Zineb.
2. Site (lots 2 à 5) mis en ligne : sans effet hors de l'appli.
3. Variables Netlify des notifications natives.
4. Appli en test : TestFlight (iPhone) et test interne (Android), avec quelques pharmacies pilotes.
5. Soumission aux deux stores, notes de relecture en anglais, compte de démonstration.

Retour arrière : l'appli ne contient aucune règle de commande ; retirer le mode « appli » du site ou fermer les
canaux natifs se fait par une mise en ligne du site, sans passer par les stores.

## 9. Échéances à tenir après la publication

| Date | Échéance |
|---|---|
| 12/01/2027 | Apple : nouveau questionnaire de classification d'âge |
| 01/02/2027 | Google : pages mémoire de 16 Ko ; statut de commerçant |
| 15/02/2027 | Google : seuils mémoire |
| Avril 2027 | Apple : SDK iOS 27 ; Google : « Zero-Tap Sign-In » |
| Fin août 2027 | Google : API 37 probable |
| Chaque année | Renouvellement Apple (99 USD) ; montée de version de Capacitor |

## 10. Corrections après critique (22/12/2026)

Six relectures indépendantes (Apple, Google, Capacitor, production, usage en officine, réglementaire), chacune contre-vérifiée
sur pièces. L'architecture est confirmée. **En cas d'écart avec les sections 1 à 9, cette section prévaut.**

### a. Coquille (lot 1)

- **iPhone** : `AppDelegate` relaie le jeton APNs au plugin (`capacitorDidRegisterForRemoteNotifications`, et l'échec) ;
  fichier de droits `App.entitlements` (`aps-environment`) ; `NSCameraUsageDescription` en français (scan d'une boîte et photo
  d'un justificatif) ; langue de développement `fr` ; manifeste de confidentialité `PrivacyInfo.xcprivacy` (UserDefaults
  CA92.1, dates de fichiers C617.1, aucun suivi). **Première version iPhone seul** (`TARGETED_DEVICE_FAMILY = 1`) : l'iPad
  garde le site et peut être ajouté plus tard, l'inverse est impossible. À confirmer par Elixir.
- **Android** : `allowBackup="false"` et règles d'extraction vides (les jetons de session ne partent ni dans la sauvegarde
  Google ni vers un nouveau téléphone) ; Firebase muet tant que la pharmacie n'active pas les notifications
  (`firebase_messaging_auto_init_enabled=false`, `firebase_analytics_collection_enabled=false`) ; filtre de liens limité à la
  racine du site (jamais `/admin` ni `/api/`) : **reporté au lot 6** (liens universels), rien n'est câblé aujourd'hui.
  Appareil photo facultatif (`uses-feature required="false"`) et bloc `<queries>` pour « Prendre une photo ». Plugin
  maison **`Coquille`** (`CoquillePlugin.java`) : `etat()` dit si le binaire embarque Firebase, `camera()` demande
  l'autorisation de l'appareil photo en français avant d'ouvrir le lecteur. Aucune version publiable ne se construit sans
  `google-services.json` (Gradle s'arrête).
- **Configuration** : `appendUserAgent: "ElixirAppli/1"` (le site reconnaît l'appli même si le pont manque) ;
  **écran de lancement (état livré)** : sur Android, celui du système (croix dorée sur pétrole), retiré par le plugin
  après 1,2 s (`launchAutoHide: true`) ; sur iPhone, storyboard pétrole + croix, puis voile SwiftUI plein écran tenu
  1,6 s par `App.swift` (celui du plugin était décalé par la zone sûre). Durées fixes : suffisant tant que le site
  s'affiche en moins de deux secondes, à revoir (retrait au premier rendu) si le pilote montre un écran blanc ;
  `PushNotifications.presentationOptions` ; plugin `@capacitor/status-bar` retiré (doublon de `SystemBars`).
- **Zones sûres sans toucher au site (état livré)** : sur iPhone, `App.swift` (SwiftUI) tient la vue web dans la zone
  sûre sur un fond pétrole plein écran ; `ios.contentInset` est interdit (`verifie-coquille.mjs` le refuse : avec
  `always`, la page défilait sous l'horloge). Sur Android, `SystemBars` compense lui-même tant que la page n'a pas
  `viewport-fit=cover`. `index.html` reste intact : le rendu de Safari et de l'appli web installée ne change pas.
  Vérifié dans les deux téléphones virtuels (horloge blanche sur bande pétrole).
- **Page hors-ligne** : un seul fichier autonome (styles, dessin et script en ligne), « Réessayer » par `location.replace`,
  reprise automatique à l'événement `online`, texte couvrant « pas de connexion » et « site momentanément indisponible »
  (Android l'affiche aussi sur une erreur HTTP, pas l'iPhone). L'adresse du site y est en dur : un test compare avec la
  configuration.
- **Dépôt public** : `.gitignore` durci avant le premier commit (`*.jks`, `*.keystore`, `keystore.properties`, `*.p8`, `*.p12`,
  `*.mobileprovision`, `google-services.json`, `GoogleService-Info.plist`, compte de service, `.env*`).

### b. Mode « appli » du site (lot 2)

- **Une seule détection**, sans import, évaluée une fois, qui ne peut pas lever d'exception : pont présent
  (`window.Capacitor?.isNativePlatform?.() === true`) **ou** agent utilisateur `ElixirAppli/`. Le bundle principal ne reçoit
  que cette fonction et un import à la demande de `src/natif/` ; les masquages passent par des règles `html[data-natif] …`.
- **Notifications** : `lireEnv()` gagne `natif` et `appli` ; `parcours()` rend `natif` (pont présent) ou `non_supporte`
  (appli sans pont), jamais `ouvrir_safari` ni `installer_ios` ; `libelleAppareil` dit « iPhone · application ».
- **Admin et CRM** : cinq entrées à fermer dans l'appli (script d'`index.html`, `#admin`, `#crm`, raccourci clavier,
  boutons « Ouvrir l'administration »).
- **Bouton Retour d'Android** : écouteur `backButton` — fermer la surface du dessus, sinon `history.back()`, sinon
  `App.minimizeApp()`.
- **Textes de site** masqués ou adaptés : guides d'installation, code QR, « nouvelle version du site », bouton Imprimer,
  lien « Accès API », mentions d'autres plateformes (Apple 2.3.10).
- **Assistant et import de fichier par IA** : **masqués dans l'appli pour la première version** (Apple 5.1.2(i) exige un
  accord explicite avant tout envoi à une IA tierce). Les documents (N3) n'en dépendent pas. À rouvrir avec un écran d'accord.
- **Android, justificatif** : second bouton « Prendre une photo » (`accept="image/*" capture="environment"`), la vue web
  d'Android n'offrant pas l'appareil photo sur le champ actuel.
- **Écran de connexion** : liens « Mentions légales et confidentialité » et « Devenir client » visibles avant la saisie.
  **Mon compte** : formulaire « Supprimer mon compte » dans l'appli (demande authentifiée, accusé, délai annoncé, données
  conservées par obligation), et page publique équivalente pour Google.
- `confirm()` et `alert()` gardent des boutons « Cancel / OK » en anglais dans la vue native : accepté pour la première
  version, l'`alert` courant remplacé par le message du site.

### c. Notifications natives (lots 3 et 4)

- **Pas de nouvelle colonne** : le canal se déduit du préfixe de l'adresse (`apns:` ou `fcm:`), par une seule fonction. Le
  code tolère donc un SQL joué en retard.
- **Correctif préalable, mis en ligne seul** : une ligne dont l'adresse ne commence pas par `https:` est ignorée, ni envoyée
  ni retirée. Sans lui, un retour à un déploiement antérieur effacerait tous les appareils natifs au premier envoi. Ce
  déploiement devient le plancher sous lequel on ne revient plus.
- `configNatif()` séparé de `configPush()` : une erreur de clé APNs ou FCM n'éteint jamais le Web Push. La branche native
  ne lève jamais ; un refus d'authentification du fournisseur interrompt le canal sans retirer d'appareil ; retrait
  seulement sur APNs 410 et FCM `UNREGISTERED`.
- Jeton APNs mis en minuscules et contrôlé (`^[0-9a-f]{64,200}$`), jeton FCM contrôlé (`^[A-Za-z0-9_:-]{64,900}$`) ;
  environnement APNs décidé par le serveur (production, puis bac à sable sur `BadDeviceToken`) ; « renouveler » refusé pour
  le natif ; plateforme imposée par le canal ; jamais de jeton dans les journaux.
- Charge APNs `{ aps: { alert: { title, body }, sound }, url }` (`apns-topic` = identifiant de l'appli) ; message FCM avec
  `notification` **et** `data.url`. L'adresse reçue au toucher repasse par la liste blanche du site.
- Android : le parcours natif ne s'affiche que si le serveur dit FCM configuré (sans `google-services.json`,
  `register()` arrête l'appli). Canaux créés au démarrage.
- Secrets : limite de 4 Ko des variables d'environnement des fonctions — ne stocker que `client_email`, `private_key`,
  `project_id` ; mesurer avant ; repli : stockage serveur hors variables. Secrets natifs limités au contexte Production.
- Règle de contenu (pharmacien responsable) : une notification qui nomme un médicament s'en tient à la dénomination, la
  présentation, la condition commerciale et les dates ; titre générique pour un médicament de prescription.

### d. Lecteur de code-barres et documents (lot 5)

- Plugin `CapacitorBarcodeScanner`, méthode `scanBarcode`, **toutes les options obligatoires sur iPhone** :
  `{ hint: 17, scanInstructions, scanButton: false, scanText: " ", cameraDirection: 1, scanOrientation: 3,
  android: { scanningLibrary: "mlkit" } }` ; annulation = code `OS-PLUG-BARC-0006` (silence), refus de la caméra = `0007`.
- **Le DataMatrix ne trouve rien tel quel** : fonction pure qui retire `]d2` / `]C1` et les séparateurs, lit le GTIN
  (`01` + 14 chiffres) et en tire le CIP13 (`03400…`), sinon garde un code à 13 chiffres. Testée hors appareil.
- Bouton « Scanner » dans les deux champs de recherche, mode appli seulement, visible dès l'accueil.
- Documents : `fetch` avec jeton → base64 → `Filesystem.writeFile({ directory: "CACHE", recursive: true })` →
  `FileViewer.openDocumentFromLocalPath` ; repli `Share.share({ files })` ; dossier vidé à la déconnexion. Jamais de
  navigation principale vers un fichier.

### e. Compte de démonstration (lot 7, toujours soumis à l'accord d'Elixir)

> **Remplacé le 22/12/2026 par `docs/compte-demonstration.md`** (jeton signé par le site, aucune session Supabase,
> rien de stocké). Les points ci-dessous sont gardés pour mémoire ; le premier (utilisateur marqué) est abandonné.

- Marqueur porté par la donnée (`app_metadata.demo` de l'utilisateur), pas par une variable : retirer une variable ne doit
  pas transformer une session de démonstration en session de pharmacie.
- Garde **fermée par défaut** au point unique de vérification des jetons : pour ce compte, seules les lectures listées
  répondent ; toute autre fonction, présente ou future, refuse. Aucune ligne de démonstration dans les tables de commandes ;
  les « fait » sont répondus par le site, comme en essai à blanc. Pas de fiche Odoo, pas d'accès API, pas de commandes groupées.
- Code fixe tenu pour public : compteur d'essais propre, comparaison à temps constant, journal et alerte à chaque connexion,
  refus sur un aperçu, code changé après chaque relecture.
- Ce que le relecteur doit voir : notifications (bouton d'essai), un document PDF d'exemple, trois codes-barres d'exemple
  joints aux notes, des commandes d'exemple dans « Mes commandes », bandeau permanent « Démonstration : aucune commande
  n'est transmise ».
- **Catalogue de démonstration sans aucun médicament** (parapharmacie, hygiène, produits fictifs) : la publicité auprès du
  public ne tolère qu'une partie des médicaments non soumis à prescription, et le relecteur n'est pas un pharmacien. Fiche,
  captures et mots-clés des stores : même règle, aucun nom de laboratoire pharmaceutique.

### f. Stores, conformité, calendrier

- **Apple 3.2** (appli pour les clients d'une entreprise) : motif de rejet le plus probable. Notes de relecture en anglais
  (qui est l'éditeur, qui peut obtenir un compte, aucun achat dans l'appli, pas à pas des fonctions natives, codes d'exemple) ;
  repli décidé d'avance : distribution non répertoriée.
- **Google** : restauration de session exigée en avril 2027 (lot 9, à livrer mi-mars) ; déclarations de la Play Console à
  rédiger dans le dépôt (sécurité des données : Firebase, ML Kit, contenu de la vue web ; santé ; suppression de compte) ;
  statut de commerçant déclaré dès la création du compte.
- **Bonnes pratiques de distribution** : fiche de modification et analyse de risque avant le lot 1 en production ;
  protocole et rapport de vérification approuvés par le pharmacien responsable avant le pilote avec de vraies commandes.
- **Pilote TestFlight externe** : passe par une relecture bêta, donc le compte de démonstration doit exister avant ; sinon
  premier pilote limité à l'équipe.
- **Ordonnances jointes** : à qualifier (données de santé ?) avant les déclarations des stores ; rappel « masquez nom, date
  de naissance et numéro de sécurité sociale » au-dessus du bouton.
- **Origine du site** : l'adresse affichée par l'appli est figée à la publication ; à confirmer avec les identifiants.
- Hors chantier, à décider : le catalogue et les prix se lisent aujourd'hui sans connexion ; limite durable de la connexion admin.

## 11. Corrections après la revue du code (22/12/2026)

Revue contradictoire du code (chaque constat contre-vérifié sur le code des plugins Capacitor 9.2). Ce qui suit est
l'état livré ; il prévaut sur les sections précédentes.

### a. Notifications natives

- **Écouteurs permanents du jeton** (`src/natif/notifications-natif.js`) : sur Android le plugin retient les événements
  `registration` émis sans écouteur et les rejoue au prochain `addListener` ; un jeton déjà supprimé pouvait être
  enregistré. Les écouteurs sont posés une fois, et une attente n'accepte qu'un événement reçu après son propre `register()`.
- **Le binaire Android dit s'il embarque Firebase** : plugin maison `Coquille.etat()` → `{ fcm }`. Le canal n'est prêt que si
  le serveur ET le binaire disent oui ; sinon ni `register()` ni `unregister()` (qui arrêteraient l'appli), et la carte
  d'activation ne s'affiche pas. `canalPret(v)` est asynchrone.
- **Jeton relu à chaque démarrage** (`verifierJeton`, appelé par `demarrage.js`) : un iPhone restauré depuis une sauvegarde
  garde l'ancien jeton dans `Preferences` alors qu'Apple en délivre un nouveau. S'il a changé : nouvel abonnement auprès du
  serveur (mêmes catégories), puis oubli de l'ancien ; échec → ancien jeton remis en place, nouvel essai au prochain démarrage.
- **Déconnexion** : l'appareil est oublié même si l'autorisation a été coupée dans les Réglages (`pushManager.gardee()`).
- **Toucher rejoué** (Android, activité recréée) : ignoré d'après l'identifiant de la notification, gardé par `Preferences`.
  Pas sur iPhone, où l'identifiant est celui du regroupement (`apns-collapse-id`).

### b. Bouton Retour d'Android

`src/natif/demarrage-natif.js` émet d'abord `elixir:retour` sur `document` (remontant, annulable). La visionneuse de photo
(`Lightbox` de `ProductMedia.jsx`) l'écoute sur `window` en phase de capture et se ferme la première. `App.jsx` (phase de
remontée, ne fait rien si l'événement est déjà annulé) ferme ensuite la surface du dessus, une par appui, dans l'ordre :
sélecteur de pharmacie, vue client, offres du moment, Mes commandes, Notifications, assistant, panier, tiroir de
navigation. Sinon `history.back()`, sinon l'appli passe en arrière-plan. Le bandeau « À recommander » n'est PAS une
surface (il est en ligne dans la page). Non traités (état local d'un composant enfant) : présentation de l'assistant
(fermé dans l'appli), menu de copie des CIP.

### c. Divers

- Lecteur de code-barres : sur Android, l'autorisation de l'appareil photo est demandée par `Coquille.camera()` avant
  d'ouvrir le lecteur (sa fenêtre de refus est en anglais, texte figé dans la bibliothèque) ; refus → message du site.
- `BoutonScanner` chargé avec repli (un morceau introuvable ne remplace plus toute l'appli par l'écran d'erreur).
- Documents du cache natif vidés aussi à la déconnexion ; import du démarrage natif réessayé (3 s, puis `online`).
- Bandeau de nouvelle version : « Recharger » désactivé au premier appui, réactivé 3 s après si la page est toujours là
  (fenêtre « Quitter le site ? » annulée dans un navigateur).

### d. Essais faits dans les téléphones virtuels (22/12/2026)

- iPhone (simulateur, appli signée pour le simulateur, site du banc d'essai) : demande d'autorisation, jeton reçu,
  appareil enregistré (« Notifications activées sur cet appareil (iPhone · application) »), notification affichée appli
  ouverte, toucher → « Mes commandes ». Demande d'accès à l'appareil photo en français.
- Android (émulateur, sans Firebase) : carte d'activation absente (canal fermé par le binaire), lecteur ouvert après
  autorisation, Retour ferme le panier puis Mes commandes, puis met l'appli en arrière-plan.
- **Restent à faire sur de vrais téléphones** : lecture réelle d'un code-barres et d'un Datamatrix, envoi réel APNs et FCM,
  ouverture d'un PDF, toucher d'une notification appli fermée, noir bref au lancement de l'iPhone.

### e. Serveur des notifications natives (lot 5c et sa correction)

Classement des réponses des fournisseurs (`netlify/functions/_push-natif.js`, tableau complet dans `docs/notifications.md`) :

- **Propre à un appareil** : n'arrête jamais le canal. Retrait sur preuve seulement (APNs 410, `BadDeviceToken` confirmé au
  bac à sable, FCM `UNREGISTERED`). Tout ce qui se passe au bac à sable reste un échec de cet appareil. Aucun filet des
  « dix échecs » pour le natif.
- **Configuration certaine** (APNs 403 et autres 400, FCM 401 / 403, OAuth refusé, clé illisible) : canal arrêté tout de
  suite, lignes intactes, aucun échec compté ; si rien n'a pu partir, `notifierPharmacie` rend `raison: "configuration"`
  (événement rejouable) et le plafond de la pharmacie n'est pas entamé.
- **Réponse ambiguë** (un appareil OU notre réglage : `DeviceTokenNotForTopic`, `SENDER_ID_MISMATCH`, `INVALID_ARGUMENT`,
  5xx et 429 des fournisseurs) : la ligne est ignorée sans échec ; le canal ne s'arrête qu'à la **troisième d'affilée**
  sans succès entre-temps. Un jeton étranger ou un 503 isolé ne prive plus les autres appareils.
- **Panne passagère** (5xx, 429, OAuth injoignable, délai dépassé, connexion refusée) : remonte dans `passagers` ;
  l'événement de l'entrepôt est rejoué, un différé est reporté de dix minutes, douze heures au plus depuis la première
  échéance (borne fixe, aussi pour le Web Push).
- **Diffusion de l'admin** : le champ d'erreur de l'annonce dit combien d'appareils n'ont pas été joints.
- **Connexion APNs** (`creerSessions`) : la file appartient à l'hôte. Une requête à la fois jusqu'à la première réponse
  autre qu'un 403, puis au plus `maxConcurrentStreams` (≤ 20). Connexion perdue, muette ou `GOAWAY` : les requêtes jamais
  émises repartent sur une connexion neuve (trois par hôte et par lot), les flux acceptés finissent. Premier 403 : partagé
  avec toute la file sans réémettre.
- **Offres désactivées par défaut dans l'appli** : un abonnement natif créé sans catégories reçoit stock, commandes et
  informations ; la pharmacie allume « Offres et nouveautés » elle-même (règle 4.5.4 d'Apple).

### f. Site dans l'appli (lot 5d)

- **Rien de natif pour un navigateur ordinaire** : `client.js` n'importe plus `notifications-natif.js` ; dans l'appli,
  `preparerNavigateur()` le charge à la demande et chaque point d'entrée (démarrage, panneau, carte, déconnexion) l'attend
  avant le premier `navigateur()`. Le module de démarrage s'appelle `demarrage-natif.js` (un fichier `index-*.js` de plus
  aurait faussé le garde-fou du budget).
- **Textes de l'appli** (ternaires sur `APPLI`, textes du site inchangés) : nouvelle version, secours de l'accueil, de
  « Mes commandes » et des notifications (avec un bouton « Recharger »), erreurs d'ouverture d'un document (plus de renvoi
  à l'assistant), « Document ouvert. », copie des CIP, onglet « Commandes en ligne », aide du contingentement
  (`quota-ligne.js` reste pur : libellés passés par le contexte), exemple d'appareil selon la plateforme.
- **Écran « Pharmacie non reconnue »** : dans l'appli, plus de lien vers le formulaire externe ; e-mail et téléphone
  d'Elixir (`mailto:`, `tel:`).
- Panier : une seule colonne quand « Imprimer » est masqué.
- Retouches après la seconde relecture : le panneau « Notifications » ne ferme plus le canal natif en s'ouvrant (refermé
  trop vite, il laissait « Activer » indisponible jusqu'au prochain lancement) ; sur l'écran de connexion, Retour annule
  la reconnexion au lieu de fermer le panier caché ; l'import des notifications natives est réessayé (3 s, puis retour du
  réseau) ; textes restants (écran d'erreur général, commandes groupées, cadeaux, pastille « En ligne »).

### g. Ce qui manque encore avant une soumission

1. **Compte de relecture** des stores (lot 7) : **écrit et commité** (`de1397e`, `docs/compte-demonstration.md`).
   Restent les variables Netlify `DEMO_*`, posées à la main par Elixir, et la validation des produits d'exemple par le
   pharmacien responsable.
2. **Lien « Mentions légales et confidentialité »**, **« Supprimer mon compte »** et les deux pages publiques (lot 8) :
   **écrits** (section 12). Les deux textes de `legal/` sont à valider par Elixir avant toute mise en ligne.
3. Message « retirez l'ancien appareil » quand la pharmacie garde l'ancienne appli web abonnée (deux notifications).
4. Lien « Étiquettes promo » du menu : il sort de l'appli (site externe) ; à masquer ou à assumer.
5. État des appareils natifs dans l'admin (ignorés, dernier refus du fournisseur).
6. Lots 6 (liens universels) et 9 (restauration de session Android, échéance d'avril 2027).
7. Essais sur de vrais téléphones (section d).

### h. Règle de retour arrière

Une fois des appareils natifs enregistrés (`apns:` / `fcm:` dans `push_abonnements`), **ne jamais revenir à une version du
site antérieure à ce code** : l'ancien `_push.js` prendrait ces lignes pour des adresses Web Push invalides et les
supprimerait. Mise en service : code d'abord, variables APNs / FCM ensuite.

De même pour le compte de relecture : **retirer la variable `DEMO_OUVERT` avant tout retour à une version antérieure**
(`docs/compte-demonstration.md` § 9), pour fermer le compte de relecture avant que le code qui le sert ne disparaisse.

Pages publiques (`/confidentialite/`, `/supprimer-mon-compte/`) : elles n'existent que dans les versions du site qui
contiennent le lot 8. Sur une version antérieure, la règle de repli du site affiche à leur place l'écran de connexion,
sans erreur. Donc : ne déclarer ces deux adresses dans App Store Connect et dans la Play Console qu'une fois le lot 8 en
ligne ; ensuite ne plus revenir à une version antérieure ; ouvrir les deux adresses après chaque mise en ligne.

## 12. Lot 8 : lien légal, « Supprimer mon compte », pages publiques (22/12/2026)

Demandé par les deux boutiques : une politique de confidentialité joignable sans compte, et un moyen de demander la
suppression du compte depuis l'appli **et** depuis une adresse publique. Le lot sert aussi le site : rien n'y est
propre à l'appli, sauf la façon d'ouvrir les liens.

### a. Ce qui est livré

- **Deux pages publiques**, sans connexion ni script : `/confidentialite/` et `/supprimer-mon-compte/`. Leur texte vit
  dans `legal/*.md` ; `scripts/pages-legales-plugin.mjs` les met en page au build avec `legal/gabarit.html` (clair et
  sombre, tableaux en fiches sous 640 px). Les textes ne nomment aucun système de téléphone, pour rester acceptables
  sur les deux boutiques.
- **Lien « Mentions légales et confidentialité »** : sur l'écran de connexion (dans l'appli, pas à l'étape du code) et
  dans « Mon compte ». Dans l'appli la page s'ouvre sur place, avec « ← Retour à la commande » ; sur le site, dans un
  nouvel onglet.
- **« Mon compte »** (`src/compte/`, chargé à la demande) : menu → « Compte et confidentialité » ; sur grand écran, le
  bouton rond de l'en-tête. Absent pour un administrateur et pendant une saisie pour une pharmacie.
- **« Supprimer mon compte »** : une case à cocher, puis « Envoyer ma demande de suppression ».
  `netlify/functions/compte-suppression.js` **ne supprime rien** : elle envoie la demande à l'équipe (avec la liste « À
  faire »), un accusé numéroté à la pharmacie, et note une marque sous une empreinte de l'adresse. La suppression est
  une procédure manuelle, confirmée par e-mail au plus tard 30 jours après la demande.
- **Sur l'appareil**, dès que la demande est enregistrée : session, panier, documents ouverts et appareil de
  notification sont retirés ; le reçu reste affiché jusqu'à « Terminer » (ni Échap ni un clic à côté ne le referment).
- **Compte de relecture** : la demande est un exemple (`SUP-EXEMPLE`), rien n'est envoyé ; le message est en français
  et en anglais, puis le compte se referme comme une déconnexion.

### b. Règles du serveur à connaître

- Identité avant tout : rien n'est lu ni écrit sans session valide de pharmacie ; l'adresse vient de la session,
  jamais du corps de la requête.
- **Marque provisoire** écrite avant l'e-mail à l'équipe, **définitive** après. Un essai refait reprend le même
  numéro : tout de suite après un échec connu, après 10 secondes si l'issue du précédent est inconnue.
- **Demande refaite dans les 30 jours** : l'écran affiche « déjà enregistrée », et l'équipe reçoit un rappel portant le
  même numéro — pas dans les 10 premières minutes, puis au plus un par 24 heures.
- L'e-mail à l'équipe est la demande : s'il ne part pas, la réponse est un échec et l'appareil reste connecté.
- Journal : une ligne par appel (issue, statut, motif, cause d'un échec d'envoi), jamais l'adresse ni le CIP.
- **Accepté** : deux appels à la même milliseconde peuvent donner deux numéros et deux e-mails à l'équipe (lecture puis
  écriture, sans verrou en base). La marque n'est jamais purgée : elle ne contient ni adresse ni CIP.

### c. Vérifié

- Tests : `test-compte-suppression`, `test-compte-front`, `test-pages-legales`, `test-natif-retour`, balayage et
  contrat du compte de relecture ; lint, build et `verifie-zones` sans écart.
- À l'écran, sur le banc d'essai : parcours complet, panne d'envoi (session gardée), demande déjà enregistrée, compte
  de relecture, pages en clair et en sombre, téléphone et grand écran.
- Simulateur iPhone et émulateur Android : lien légal ouvert dans l'appli, retour à la commande (lien et bouton Retour).
- Deux revues contradictoires, corrections appliquées.

### d. Pas vérifié

- De vrais téléphones ; l'envoi réel des e-mails ; les pages une fois en ligne.
- La suppression de bout en bout sur l'émulateur Android (seuls le menu, la page et Retour y ont été essayés).

### e. Décisions de la présidente (22/12/2026) et ce qui reste à faire

1. **Textes de `legal/`** : validés pour le délai de 30 jours, les durées de conservation, la liste des prestataires et
   leurs pays, le numéro d'autorisation et le contact pour les données personnelles.
2. **Procédure interne de suppression** (qui traite la demande, où, sous quel délai) : elle sera écrite par l'équipe
   qualité, à qui la demande est adressée par e-mail. À avoir avant la mise en ligne : la liste « À faire » de l'e-mail
   en est le résumé, pas le remplacement.
3. **Envoi d'e-mails du site en production** : à vérifier (clé posée chez l'hébergeur). Sans lui, aucune demande ne peut
   être enregistrée.
4. **Âge** : 18 ans et plus sur les deux boutiques.
5. **Catalogue d'exemple du compte de relecture** : validé par le pharmacien responsable.
6. **Comptes développeur** : celui de Google est au nom de la société (Organisation). Celui d'Apple est aujourd'hui un
   compte Individuel tenu par le prestataire technique ; décision : le faire convertir en compte Organisation au nom de
   PHICO SAS. La demande de conversion est déposée et à l'étude chez Apple (dit par la présidente le 22/12/2026). La clé
   de notification Apple et la signature se font après la conversion
   (`elixir-appli/stores/demarches-et-calendrier.md`, étape 3).

### f. Restes connus

- Sur le site seulement, une clé de préférence de l'assistant garde l'adresse dans le stockage du navigateur après la
  déconnexion (antérieur au lot).
- Un renouvellement de session déjà parti peut se terminer juste après une déconnexion (antérieur au lot).
- Sur iPhone, rien n'exclut les données de l'appli de la sauvegarde du téléphone ; le texte le dit (« selon le
  téléphone »). L'exclusion existe sur Android.
- « ← Retour à la commande » recharge le site : un panneau ouvert avant de suivre « En savoir plus » est à rouvrir.

## 13. Android : version fabriquée avec Firebase, et étude du lot 9 (22/12/2026)

### a. Version Android

- Projet Firebase créé par la société ; `google-services.json` posé dans `elixir-appli/android/app/` (jamais commité).
- `./gradlew bundleRelease assembleDebug` réussit. Le fichier `app-release.aab` n'est **pas signé** : la clé d'envoi
  (keystore) reste à créer par la société, avec son mot de passe, et à ranger au coffre.
- Version d'essai installée dans le téléphone virtuel : Firebase s'initialise sans erreur, l'écran de connexion du
  site s'affiche. Pas vérifié : l'enregistrement réel d'un appareil aux notifications (il faut le site en ligne avec ce
  code, la table des appareils et la clé du compte de service chez l'hébergeur), ni un vrai téléphone.
- `npm run verifie` signale le fichier Firebase comme « fichier interdit » : c'est voulu sur le poste qui fabrique ;
  le contrôle doit être vert dans le dépôt.

### b. Lot 9, restauration de la session sur un nouveau téléphone : étude seulement, aucun code

- L'exigence de Google existe (« Zero-Tap Sign-In restoration », avril 2027) : toute appli avec connexion doit
  rétablir la session sur un nouveau téléphone Android sans action de l'utilisateur. La voie attendue est l'API
  Restore Credentials ; la sauvegarde des jetons, Block Store (trop tard) et les passkeys seuls ne suffisent pas. Une
  dispense existe pour certains secteurs réglementés, appliquée par Google : ne pas compter dessus.
- Elle n'est pas exigée pour la première version : le lot sort de la version 1 et vise une version livrée mi-mars 2027.
- Conception retenue après trois propositions et deux critiques : clé de restauration vérifiée par le serveur (WebAuthn),
  plugin Android séparé qui ne voit aucun jeton, une fonction serveur fermée par défaut
  (`RESTAURATION_MODE = off | identite | session`, absent = off), deux tables privées, jamais de clé pour une adresse
  d'administration ni pour le compte de relecture, restauration fermée dès une demande de suppression de compte.
- Bloquant avant tout code : l'ouverture d'une session sans code e-mail côté fournisseur d'authentification n'a jamais
  été essayée et doit l'être hors production ; il n'existe pas d'environnement d'essai du serveur ; le téléphone virtuel
  actuel n'a pas le Play Store, que les essais de restauration demandent.
- Décisions attendues de la présidente : principe d'une session rouverte sans code, sauvegarde en nuage de la clé
  (oblige à retoucher la politique de confidentialité), tables nouvelles en production, domaine auquel les clés sont
  liées (irréversible), durée de vie d'une clé, compte d'essai déclaré à Google, ce que « pharmacie bloquée » veut dire
  pour la restauration.

### c. Clé de notification chiffrée

La limite de 4 Ko pour les variables des fonctions motive le stockage de la clé FCM chiffrée
en AES-256-GCM dans `netlify/functions/_push-cles.js`. Le dépôt est public : ne jamais y mettre
la clé en clair. Les trois variables FCM à conserver chez l'hébergeur sont `CLES_SECRET`,
`FCM_PROJECT_ID` et `FCM_CLIENT_EMAIL`.

Lancer localement `node scripts/chiffre-cle.mjs <chemin du fichier JSON du compte de service>`.
Au premier lancement, conserver au coffre le secret affiché une fois et le recopier dans `CLES_SECRET`.
Le script affiche les deux valeurs non secrètes à recopier, puis rappelle de supprimer `FCM_PRIVATE_KEY`
chez l'hébergeur (elle reste prioritaire si présente) et de commiter le fichier chiffré.
Ne jamais commiter le JSON du compte de service ni le secret.

Pour une rotation, régénérer la clé chez Firebase, relancer le script avec `CLES_SECRET` déjà renseignée
dans l'environnement local, puis commiter le fichier et déployer. Révoquer l'ancienne clé après vérification.
Le même mécanisme de lecture prend en charge `APNS_KEY_P8` ; le script manuel prépare uniquement FCM.
