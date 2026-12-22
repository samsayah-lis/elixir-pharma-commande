# Confidentialité et suppression de compte — application « Elixir Pharma »

> **BROUILLONS — NE PAS PUBLIER EN L'ÉTAT.**
> Ce fichier contient deux textes à faire valider par Elixir Pharma et par son conseil avant toute mise en ligne :
> la politique de confidentialité de l'application (partie C) et la page publique « Supprimer mon compte » (partie D).
> Rédigé le 22/12/2026 d'après le code du dépôt (branche `appli-stores`, travail en cours non commité compris) et la
> conception `elixir-commande/docs/appli-stores.md` (section 10). Rien n'est en ligne.
> Contre-vérifié le même jour sur le code et sur les pages officielles d'Apple et de Google : les ajouts de cette relecture sont regroupés en partie G (points 26 à 37) et signalés dans les tableaux de la partie B.

Conventions de lecture :

- **[À COMPLÉTER PAR ELIXIR : …]** : information que le code ne donne pas (identité juridique, hébergeurs, durées, noms). Rien n'a été inventé à la place.
- **[À VALIDER PAR LE CONSEIL : …]** : rédaction proposée sur un point de droit, à confirmer.
- **« prévu »** : décrit dans la conception, mais pas encore écrit dans le code à la date du relevé. Le texte publié ne doit l'affirmer que lorsque ce sera fait (liste en partie B, tableau 2).

Sommaire : A. Mode d'emploi — B. Ce que le code établit — C. Brouillon 1, politique de confidentialité — D. Brouillon 2, page « Supprimer mon compte » — E. Textes courts de l'application — F. Procédure interne à écrire — G. Points que seule la société peut trancher — H. Sources et limites.

---

## A. Mode d'emploi

**Où publier.** Deux pages publiques du site, lisibles sans se connecter, à une adresse stable :
[À COMPLÉTER PAR ELIXIR : adresse de la page « Politique de confidentialité »] et
[À COMPLÉTER PAR ELIXIR : adresse de la page « Supprimer mon compte »].
Google exige une adresse active, publique, non limitée à un pays, qui ne soit pas un PDF et dont le contenu ne puisse pas être modifié par un visiteur, avec un titre qui dise « politique de confidentialité » et un contact pour les questions de confidentialité. La société nommée sur la fiche du store doit figurer dans le texte.

**Où mettre les liens.**

| Emplacement | Politique de confidentialité | Supprimer mon compte |
|---|---|---|
| Fiche App Store (App Store Connect) | Champ « URL de la politique de confidentialité » | — (Apple demande le parcours dans l'application) |
| Fiche Google Play (Play Console) | Champ « Règles de confidentialité » | Formulaire « Sécurité des données », questions sur la suppression : adresse de la page |
| Dans l'application | Écran de connexion (avant la saisie de l'e-mail) et « Mon compte » — prévu | « Mon compte » : « Demander la suppression de mon compte et de mes données » — prévu |
| Page affichée sans connexion (`www/hors-ligne.html`) | Recommandé par la relecture réglementaire ; aujourd'hui la page ne porte que le nom, l'e-mail et le téléphone | — |

**À noter.** Le site de commande n'a aujourd'hui ni page de politique de confidentialité, ni mentions légales, ni parcours de suppression de compte (recherche dans `elixir-commande/src` : seuls existent l'encart « Vos données » des notifications et celui de l'assistant). Ces deux pages sont donc à créer, pas à mettre à jour.

---

## B. Ce que le code établit (relevé du 22/12/2026)

### Tableau 1 — Faits vérifiés dans le code

Les chemins sont relatifs à la racine du dépôt.

| Sujet | Ce que fait le code | Preuve |
|---|---|---|
| Connexion | Adresse e-mail, puis code à 6 chiffres. Le code n'est envoyé que si l'adresse figure sur une fiche cliente. Le compte de connexion est créé au premier code. Pour une adresse inconnue, l'écran affiche « Pharmacie non reconnue » et un lien « Devenez client » vers un formulaire de demande d'accès, qui s'ouvre hors de l'application et qui est hébergé par un tiers (Asana). | `elixir-commande/netlify/functions/pharmacy-otp-send.js`, `pharmacy-otp-verify.js`, `elixir-commande/src/App.jsx` (étape « new_client ») |
| Identité de l'officine | Nom, code CIP, adresse, code postal, ville, téléphone, adresse e-mail : copiés de la fiche cliente du logiciel de gestion. Rien de cela n'est saisi dans l'application. | `elixir-commande/netlify/functions/_pharmacies.js` |
| Session sur le téléphone | Jetons de session, adresse e-mail, nom et CIP de l'officine, panier en cours, copie de la liste des favoris, préférences d'affichage : gardés dans le stockage de l'application. Si les notifications sont activées : l'identifiant de notification du téléphone et un secret propre à l'appareil, gardés dans les préférences de l'application (`src/natif/notifications-natif.js`). La déconnexion efface les jetons, l'adresse, le nom et le CIP, et vide le panier ; la copie des favoris et les préférences restent sur le téléphone. | `elixir-commande/src/App.jsx` (`handleLogout`, `favKey`) |
| Limite d'essais | L'adresse IP sert à compter les demandes de code et les codes erronés ; elle est gardée sous forme d'empreinte, pas en clair ; les compteurs de plus d'un jour sont effacés par un ménage qui ne passe pas à heure fixe. | `elixir-commande/netlify/functions/rate-limit.js` |
| Commandes | Enregistrées au nom du compte vérifié (nom, e-mail, CIP, lignes, prix, date), transmises par e-mail à l'équipe, puis vers le portail PharmaML et le logiciel de gestion. | `order-save.js`, `send-email.js`, `submit-order.js` |
| Suivi et documents | Commandes, lots, factures, avoirs et bons de livraison lus dans le logiciel de gestion, pour la seule fiche de l'officine. États de paiement et soldes ne sont pas lus. Chaque téléchargement passe par une autorisation courte (15 minutes) et un compteur journalier. | `mes-commandes.js`, `chat-fichier.js` |
| Favoris | Liste de codes produits, rattachée à la **fiche de l'officine** (pas à une adresse e-mail). | `favoris.js`, `elixir-commande/sql/favoris.sql` |
| Retour en stock | Produit demandé, CIP de l'officine, adresse e-mail, dates ; e-mail d'avertissement ; journal des passages gardé 60 jours. | `restock-alert.js`, `_restock.js` |
| Recherches | Mots saisis, CIP de l'officine, nombre de résultats, produit choisi, ajout au panier. Aucune purge trouvée. | `search-track.js`, `elixir-commande/src/components/OrderEntry.jsx` |
| Suggestions « À renouveler » | Fréquence et quantité moyenne par produit, calculées à partir des commandes de l'officine. | `_renouveler.js`, table `pharmacy_patterns` (`supabase-migrations.sql`) |
| Classement des officines | Pour chaque officine : un profil d'achat (par exemple « régulier », « dormant »), une note, le nombre de commandes, le montant total, le panier moyen, le nombre de produits différents, l'ancienneté de la dernière commande. Calculé à partir des commandes, lu par l'administration seulement. | `ml-recommend.js` (`computeSegments`, table `ec_pharmacy_segments`) |
| Commandes groupées | Accessibles dans l'application ; seul l'import d'un fichier y est masqué. | `src/components/GroupOrders.jsx` |
| Aide au choix d'un fauteuil roulant | L'écran demande une largeur mesurée « patient assis », ou un poids et une taille. Le calcul se fait sur le téléphone : seul le produit choisi va au panier, rien d'autre n'est envoyé ni enregistré. | `src/components/WheelchairOrder.jsx`, `src/wheelchair-logic.js` |
| Notifications | Par appareil activé : identifiant technique remis par Apple ou Google, adresse e-mail du compte, CIP et nom de l'officine, libellé de l'appareil, alertes choisies, dates d'activation, de dernière ouverture, de dernier envoi, dernière erreur. Quatre alertes : retour en stock, commandes et réclamations, informations, offres et nouveautés. **Aujourd'hui, l'activation coche les quatre, offres comprises** (`CATEGORIES_DEFAUT`) ; la conception prévoit les offres décochées dans l'application (tableau 2). Dix appareils au plus par officine. Jeton jamais écrit dans les journaux. | `sql/push-schema.sql`, `push-abonnement.js`, `_push-natif.js`, `src/notifications/regles.js` |
| Acheminement des notifications | iPhone : service de notifications d'Apple. Android : Firebase Cloud Messaging de Google. | `_push-natif.js` (adresses `api.push.apple.com`, `fcm.googleapis.com`) |
| Conservation des notifications | Appareil supprimé à la désactivation, au retrait, quand Apple ou Google le déclare introuvable, après 12 mois sans ouverture, ou quand l'adresse n'est plus rattachée à l'officine. Historique des envois et événements de suivi reçus de l'entrepôt (commande, réclamation) : 90 jours. Messages composés par Elixir : 12 mois. | `push-menage.js`, `docs/notifications.md` § 8 |
| Justificatif | L'officine coche une attestation (« cette commande répond au besoin d'un patient en France ») et, pour certains laboratoires, une case « renouvellement ». Selon le laboratoire, elle joint, obligatoirement ou non, une **ordonnance dont elle a masqué l'identité du patient** (photo ou PDF, trois au plus). Le masquage est déclaré par l'officine, il n'est pas contrôlé ; médicament, posologie, date et prescripteur restent lisibles. Le fichier est gardé 90 jours dans la base du site (2 jours s'il n'est rattaché à aucune commande), joint au bon de commande dans le logiciel de gestion, et envoyé par e-mail au laboratoire avec le nom, le CIP et l'adresse de l'officine, la référence et le détail de la commande. | `src/components/JustifCartBlock.jsx`, `_lab-justif.js` |
| E-mails | Retour en stock et e-mail de secours des notifications : Resend. E-mail de commande à l'équipe : EmailJS. E-mail au laboratoire : envoyé par le logiciel de gestion. Les e-mails de retour en stock et de secours appellent une police de caractères hébergée par Google, chargée à l'ouverture si la messagerie l'autorise. | `_restock.js`, `_push-messages.js`, `send-email.js`, `_lab-justif.js` |
| Avis de nouvelle commande | Si une adresse d'avis est réglée sur le serveur, chaque commande y envoie le nom et l'adresse e-mail de l'officine, le montant et le nombre de lignes. Le réglage n'a pas été lu : on ne sait ni s'il est en service ni chez qui. | `order-save.js` (`NOTIFY_WEBHOOK_URL`) |
| Journaux gardés dans la base | Chaque transmission de commande laisse une ligne de journal (numéro, nom de l'officine, résultat) : aucune purge trouvée. Les comptes retirés par la synchronisation sont recopiés dans une sauvegarde datée : aucune purge trouvée. | `submit-order.js`, `pharmacy-sync-now.js` |
| Hébergement | Site et services : Netlify. Base de données et service de connexion : Supabase. | `netlify.toml`, variables `SUPABASE_*` lues par les fonctions |
| Images et vidéos de tiers | Certaines fiches affichent une vignette et, au clic, une vidéo YouTube en mode « sans cookie » ; quelques images viennent du site d'un fabricant. La photo d'un produit est lue à l'adresse enregistrée sur sa fiche : base du site, ou serveur d'un tiers quand l'administration a repris la photo d'une banque d'images. | `src/components/ProductMedia.jsx`, `src/wheelchair-media.js`, `product-upload-image.js` |
| Publicité, mesure d'audience | Aucun outil de publicité ni de mesure d'audience d'un tiers dans le site ni dans la coquille (recherche négative). Les seules statistiques d'usage sont celles qu'Elixir tient elle-même sur les recherches (ligne « Recherches » : mots les plus cherchés, recherches sans résultat, part des recherches suivies d'un ajout au panier). Manifeste de confidentialité Apple : aucun suivi, et **aucun type de donnée collectée déclaré à ce jour** (liste vide). | `elixir-commande/package.json`, `elixir-appli/package.json`, `search-track.js`, `ios/App/App/PrivacyInfo.xcprivacy` |
| Autorisations iPhone | Un seul texte de demande déclaré : l'appareil photo, en français. L'autorisation des notifications est demandée par le système, sans texte à déclarer. | `elixir-appli/ios/App/App/Info.plist` |
| Autorisations Android | Internet, état du réseau, vibration, appareil photo, notifications, et deux autorisations techniques de la messagerie de Google. Ni position, ni contacts, ni micro, ni stockage. | Manifeste fusionné d'une compilation d'essai (`android/app/build/intermediates/merged_manifests/debug`) |
| Firebase sur Android | Démarrage automatique de la messagerie désactivé, collecte d'analyse désactivée. | `elixir-appli/android/app/src/main/AndroidManifest.xml` |
| Sauvegarde Android | Sauvegarde Google et transfert vers un autre téléphone exclus pour toutes les données de l'application. | `AndroidManifest.xml`, `res/xml/data_extraction_rules.xml` |
| Lecteur de code-barres sur Android | La coquille embarque la bibliothèque ML Kit de Google (lecture faite sur le téléphone, modèle inclus dans l'application). | `node_modules/@capacitor/barcode-scanner/android/build.gradle` |
| Assistant, administration, CRM | Masqués ou inaccessibles dans l'application ; l'import de fichier des commandes groupées aussi. | `src/App.jsx`, `src/components/GroupOrders.jsx`, `index.html`, `src/styles/tokens.css` |

### Tableau 2 — Prévu par la conception, pas encore écrit

Les deux brouillons décrivent l'application telle qu'elle sera soumise. Ces points doivent exister avant la publication, sinon les phrases correspondantes seraient fausses.

Le code de l'application est en cours d'écriture : trois lignes de ce tableau ont changé d'état entre la rédaction et la contre-vérification, le même jour. Ce tableau est donc à refaire juste avant la publication.

| Point | État au 22/12/2026 |
|---|---|
| Lien « Politique de confidentialité » sur l'écran de connexion et dans « Mon compte » | Absent du code |
| Formulaire « Demander la suppression de mon compte et de mes données » dans « Mon compte » | Absent du code |
| Suppression effective d'un compte (fonction ou procédure) | Inexistante ; voir partie F |
| Activation des notifications dans l'application (demande d'autorisation, enregistrement du jeton) | Côté serveur écrit ; côté application écrit dans le travail en cours, à la contre-vérification (`src/natif/notifications-natif.js`), non essayé sur un téléphone |
| Retrait de l'appareil à la déconnexion, pour l'application | Écrit dans le travail en cours, à la contre-vérification (`src/notifications/entree.jsx`), non essayé sur un téléphone |
| Lecteur de code-barres, ouverture des documents dans la visionneuse, effacement des copies à la déconnexion | Non écrits côté application |
| Encart « Vos données » des notifications | Adapté à l'application dans le travail en cours, à la contre-vérification (`src/notifications/Notifications.jsx`) ; à relire avec la politique pour que les deux textes disent la même chose |
| Alerte « Offres et nouveautés » décochée par défaut dans l'application, avec une phrase d'accord à l'écran | Non écrit : l'activation coche aujourd'hui les quatre alertes (`src/notifications/regles.js`, `CATEGORIES_DEFAUT`). Tant que ce n'est pas fait, la phrase du point 4 de la politique est fausse, et la règle 4.5.4 d'Apple n'est pas respectée |
| Lien « Devenir client » visible sur l'écran de connexion avant la saisie | Aujourd'hui le lien n'apparaît qu'après la saisie d'une adresse inconnue |
| Lien vers la politique sur la page affichée sans connexion | Absent de `www/hors-ligne.html` |

---

## C. BROUILLON 1 — Politique de confidentialité

> Brouillon à valider. Texte à publier une fois les mentions entre crochets complétées.

### Politique de confidentialité de l'application « Elixir Pharma »

*Version du [À COMPLÉTER PAR ELIXIR : date d'entrée en vigueur].*

#### 1. Qui est responsable de vos données

L'application « Elixir Pharma » est éditée par [À COMPLÉTER PAR ELIXIR : dénomination sociale exacte, forme juridique, capital, adresse du siège, numéro d'immatriculation — identiques au Kbis et au nom affiché sur les fiches App Store et Google Play], [À COMPLÉTER PAR ELIXIR : statut réglementaire exact de l'établissement et autorité qui a délivré son autorisation]. Cette société décide de l'usage des données décrites ici : elle en est le responsable de traitement.

Pour toute question : pharmacien@elixirpharma.fr — 01 86 04 39 95 — [À COMPLÉTER PAR ELIXIR : adresse postale].

Délégué à la protection des données : [À COMPLÉTER PAR ELIXIR : nom et coordonnées du délégué, ou, s'il n'y en a pas, le nom de la personne qui répond aux demandes].

#### 2. À qui s'adresse l'application

L'application est réservée aux pharmacies d'officine clientes d'Elixir Pharma et à leurs équipes. Elle ne s'adresse ni au public ni aux mineurs. Les comptes sont ouverts par Elixir Pharma après vérification de l'officine : il n'est pas possible de créer un compte dans l'application. La connexion se fait avec votre adresse e-mail, puis un code à 6 chiffres reçu par e-mail.

Si votre adresse n'est pas reconnue, l'écran de connexion vous propose un formulaire de demande d'ouverture de compte. Ce formulaire s'ouvre hors de l'application ; ce que vous y saisissez est décrit au point 7.

L'application sert à commander. Elle n'enregistre aucune information qui permette d'identifier un patient. Deux fonctions touchent toutefois à la situation d'un patient : le justificatif décrit au point 3, que vous anonymisez avant de l'envoyer, et l'aide au choix de la taille d'un fauteuil roulant, dont les mesures ne quittent pas votre téléphone.

#### 3. Les données que nous traitons

| Donnée | Ce que cela recouvre | D'où elle vient |
|---|---|---|
| Adresse e-mail de connexion | L'adresse que votre officine a communiquée à Elixir Pharma. Elle sert d'identifiant et reçoit le code de connexion. | Votre fiche cliente ; vous la saisissez à la connexion. |
| Identité de l'officine | Nom, code CIP, adresse, téléphone. | Votre fiche cliente, tenue par Elixir Pharma. |
| Commandes | Produits, quantités, prix, date, numéro de commande, panier en cours ; vos participations aux commandes groupées. | Vos saisies dans l'application. |
| Suivi et documents | État de vos commandes, lots livrés, factures, avoirs, bons de livraison. Chaque téléchargement de document est compté, pour éviter les abus. | Le logiciel de gestion d'Elixir Pharma. |
| Favoris et alertes de retour en stock | Les produits que vous marquez, ceux dont vous attendez le retour, la date de la demande. | Vos choix dans l'application. |
| Recherches | Les mots que vous cherchez, associés au code CIP de l'officine, le nombre de résultats, le produit choisi. | Votre usage de la recherche. |
| Habitudes de commande | Pour chaque produit que vous commandez régulièrement : fréquence et quantité moyenne. Pour l'officine : un profil d'achat établi d'après le nombre de commandes, leur montant, la variété des produits et la date de la dernière commande ; il n'est lu que par l'équipe d'Elixir Pharma. | Calculées à partir de vos commandes. |
| Notifications (si vous les activez) | Pour chaque téléphone : un identifiant technique remis par Apple ou Google, l'adresse e-mail du compte, le nom et le code CIP de l'officine, le type d'appareil (par exemple « iPhone · application »), les alertes choisies, les dates d'activation, de dernière ouverture et de dernier envoi. Nous gardons aussi l'historique des notifications envoyées (sujet, date, résultat). | Votre téléphone, au moment de l'activation. |
| Justificatif d'une commande | Pour certains médicaments, le laboratoire n'accepte la commande que sur justificatif. Vous attestez alors que la commande répond au besoin d'un patient en France et, si le laboratoire le prévoit, qu'il s'agit d'un renouvellement. Selon le laboratoire, vous joignez aussi une photo ou un PDF d'une ordonnance **dont vous avez masqué le nom, le prénom, la date de naissance et le numéro de sécurité sociale du patient** ; le médicament, la posologie, la date et le prescripteur restent lisibles. [À VALIDER PAR LE CONSEIL : qualification de ce document, voir partie G, point 4.] | Vous, au moment de la commande. |
| Aide au choix d'un fauteuil roulant | Si ce menu vous est proposé : la largeur mesurée, ou le poids et la taille, que vous saisissez pour trouver la bonne taille de fauteuil. Le calcul se fait sur votre téléphone ; ces chiffres ne sont ni envoyés à Elixir Pharma ni enregistrés. | Vous ; rien ne quitte le téléphone. |
| Lecture d'un code-barres | L'appareil photo lit le code-barres ou le Datamatrix d'une boîte. Elixir Pharma ne reçoit que le code lu, qui sert à chercher le produit ; l'image n'est pas enregistrée. | Votre téléphone. |
| Données techniques et de sécurité | Adresse IP de votre connexion, date et heure de vos demandes, type d'appareil. Pour limiter les essais de connexion, l'adresse IP est gardée sous une forme qui ne permet pas de la relire. Les journaux techniques de notre hébergeur peuvent contenir l'adresse e-mail et le code CIP. Nous gardons aussi un journal de la transmission de chaque commande (numéro, nom de l'officine, résultat). | Votre téléphone et notre hébergeur. |

**Ce que l'application ne fait pas.** Elle ne lit ni votre position, ni vos contacts, ni votre micro. Elle n'affiche aucune publicité et ne contient aucun outil de publicité ni de mesure d'audience fourni par un tiers ; les seules statistiques d'usage que nous tenons sont celles des recherches décrites ci-dessus. Sur Android, le lecteur de code-barres repose sur une bibliothèque de Google qui lui envoie des informations techniques (voir le point 7). Elle ne vous suit pas d'une application à l'autre. Elle n'encaisse aucun paiement : vos commandes sont facturées par Elixir Pharma comme d'habitude, hors de l'application.

#### 4. Pourquoi nous utilisons ces données

[À VALIDER PAR LE CONSEIL : la colonne « fondement » est une proposition.]

| Finalité | Données utilisées | Fondement proposé |
|---|---|---|
| Vous reconnaître, ouvrir et protéger votre session | Adresse e-mail, identité de l'officine, données de sécurité | Exécution du contrat qui vous lie à Elixir Pharma ; intérêt légitime à protéger les comptes |
| Recevoir, préparer, livrer et facturer vos commandes ; traiter vos réclamations | Commandes, identité de l'officine | Exécution du contrat |
| Tenir la traçabilité des médicaments et la comptabilité | Commandes, lots, factures, bons de livraison | Obligation légale |
| Vous donner accès à vos factures et bons de livraison | Suivi et documents | Exécution du contrat |
| Transmettre au laboratoire le justificatif qu'il exige | Justificatif, nom et code CIP de l'officine, commande | Exécution du contrat [À VALIDER PAR LE CONSEIL : fondement complémentaire si le justificatif est une donnée de santé] |
| Tenir vos favoris et vous avertir d'un retour en stock | Favoris, alertes, adresse e-mail | Service rendu à votre demande |
| Vous envoyer les notifications de suivi : commandes, réclamations, retours en stock, informations de service | Données de notification | Votre accord, donné en activant les notifications [À VALIDER PAR LE CONSEIL] |
| Vous envoyer les notifications d'offres et de nouveautés | Données de notification | Votre accord. Cette alerte est désactivée par défaut dans l'application ; vous seul l'activez. |
| Vous proposer les produits à renouveler ; repérer les produits cherchés et absents du catalogue ; mesurer si la recherche aboutit à une commande | Habitudes de commande, recherches | Intérêt légitime à améliorer le service |
| Suivre la relation commerciale avec votre officine | Commandes, profil d'achat de l'officine | Intérêt légitime [À VALIDER PAR LE CONSEIL] [À COMPLÉTER PAR ELIXIR : usage exact de ce profil] |
| Prévenir les abus et les accès frauduleux | Données techniques et de sécurité | Intérêt légitime |

Si aucun de vos téléphones ne reçoit nos notifications, une information de service ou le suivi d'une commande ou d'une réclamation peut vous être envoyé par e-mail à l'adresse du compte. Ce n'est jamais une offre commerciale.

Les notifications ne sont jamais nécessaires pour commander. [À VALIDER PAR LE CONSEIL : la phrase « Aucune décision produisant des effets à votre égard n'est prise par un traitement entièrement automatisé » n'est à garder que si le conseil la confirme ; le site applique des règles automatiques à la commande, par exemple des quantités limitées sur certains produits.] [À CONFIRMER PAR ELIXIR : « Elixir Pharma ne vend ni ne loue vos données. »]

#### 5. Les autorisations demandées à votre téléphone

| Autorisation | Quand elle est demandée | À quoi elle sert | Si vous refusez |
|---|---|---|---|
| Appareil photo | Au premier scan d'une boîte, ou à la première photo d'un justificatif | Lire un code-barres ou un Datamatrix ; photographier un justificatif | Vous cherchez le produit au clavier et vous joignez un fichier déjà présent sur le téléphone |
| Notifications | Quand vous les activez dans « Mon compte » | Vous avertir d'une commande, d'un retour en stock, d'une information ou d'une offre | Rien ne change pour commander |

Sur Android, l'application utilise aussi, sans vous poser de question, l'accès à Internet, l'état de la connexion et le vibreur.

Pour joindre un fichier, c'est le sélecteur de votre téléphone qui s'ouvre : l'application ne reçoit que le fichier que vous choisissez. Vous pouvez retirer une autorisation à tout moment dans les réglages du téléphone.

#### 6. Ce qui reste sur votre téléphone

L'application garde sur le téléphone ce qu'il faut pour vous laisser connecté : les jetons de session, l'adresse e-mail, le nom et le code CIP de l'officine, le panier en cours, une copie de la liste de vos favoris et vos préférences d'affichage ; si vous activez les notifications, l'identifiant de notification de ce téléphone. Un document que vous ouvrez est copié le temps de la lecture, puis effacé à la déconnexion.

Sur Android, ces informations sont exclues de la sauvegarde Google et ne sont pas transférées vers un nouveau téléphone. La déconnexion efface la session et vide le panier ; la copie de vos favoris et vos préférences d'affichage restent sur le téléphone jusqu'à la désinstallation. [À COMPLÉTER PAR ELIXIR : sur iPhone, sort de ces informations dans la sauvegarde du téléphone — non établi par le code.] Désinstaller l'application efface tout ce qui est sur le téléphone, mais ne supprime pas votre compte (voir la page « Supprimer mon compte »).

#### 7. Qui reçoit vos données

Vos données sont lues par les personnes habilitées d'Elixir Pharma, pour préparer vos commandes et vous répondre.

Elles sont aussi traitées, pour notre compte, par les prestataires suivants. Ils agissent sur nos instructions et sont tenus d'assurer une protection équivalente à celle décrite ici. [À CONFIRMER PAR ELIXIR : contrats de sous-traitance en place avec chacun.]

| Prestataire | Rôle | Données concernées | Pays et garanties |
|---|---|---|---|
| Netlify | Hébergement du site affiché par l'application et de ses services | Toutes les données échangées avec l'application ; journaux techniques | [À COMPLÉTER PAR ELIXIR] |
| Supabase | Base de données du site ; service de connexion par code | Compte de connexion, identité de l'officine, commandes, favoris, alertes, recherches, habitudes de commande et profil d'achat, appareils et historique de notification, justificatifs, compteurs de sécurité | [À COMPLÉTER PAR ELIXIR] |
| [À COMPLÉTER PAR ELIXIR : prestataire qui achemine l'e-mail du code de connexion] | Envoi du code à 6 chiffres | Adresse e-mail | [À COMPLÉTER PAR ELIXIR] |
| Resend | Envoi d'e-mails : retour en stock, e-mail de secours des notifications | Adresse e-mail, nom de l'officine, contenu du message | [À COMPLÉTER PAR ELIXIR] |
| EmailJS | Transmission de chaque commande, par e-mail, à l'équipe d'Elixir Pharma | Nom et adresse e-mail de l'officine, contenu de la commande | [À COMPLÉTER PAR ELIXIR] |
| [À COMPLÉTER PAR ELIXIR : hébergeur du logiciel de gestion] | Logiciel de gestion : fiches clientes, commandes, factures, bons de livraison | Identité de l'officine, commandes, documents, justificatifs joints | [À COMPLÉTER PAR ELIXIR] |
| [À COMPLÉTER PAR ELIXIR : hébergeur du portail de transmission des commandes] | Transmission des commandes vers la préparation | Commandes, code CIP de l'officine | [À COMPLÉTER PAR ELIXIR] |
| Apple (service de notifications), sur iPhone | Acheminement des notifications | Identifiant technique de l'appareil, titre et texte de la notification | [À COMPLÉTER PAR ELIXIR] |
| Google (Firebase Cloud Messaging), sur Android, après activation des notifications | Acheminement des notifications | Identifiant technique de l'appareil et de l'installation, version de l'application, modèle et système du téléphone, titre et texte de la notification | [À COMPLÉTER PAR ELIXIR] |
| Google (bibliothèque ML Kit), sur Android | Lecture des codes-barres par l'appareil photo ; la lecture elle-même se fait sur le téléphone | Informations techniques que Google dit recueillir pour le diagnostic et pour ses statistiques d'usage de la bibliothèque : marque, modèle et système du téléphone, nom et version de l'application, identifiant propre à l'installation, mesures de performance, réglages et type d'événement, codes d'erreur. Google indique les chiffrer pendant leur transport et ne pas les transmettre à des tiers. | [À COMPLÉTER PAR ELIXIR] |
| Asana (formulaire en ligne), hors de l'application | Demande d'ouverture de compte d'une officine qui n'est pas encore cliente | Ce que vous saisissez dans le formulaire [À COMPLÉTER PAR ELIXIR : rubriques du formulaire, durée de conservation des demandes] | [À COMPLÉTER PAR ELIXIR] |
| [À COMPLÉTER PAR ELIXIR : service qui reçoit l'avis de nouvelle commande, s'il est en service ; sinon supprimer cette ligne] | Avis interne à chaque nouvelle commande | Nom et adresse e-mail de l'officine, montant et nombre de lignes de la commande | [À COMPLÉTER PAR ELIXIR] |

**Autres destinataires.**

- Le laboratoire qui exige un justificatif reçoit le bon de commande, le nom, le code CIP et l'adresse de l'officine, la référence et le détail de votre commande, et le justificatif anonymisé.
- Certaines fiches produit affichent une image ou une vidéo hébergée par un tiers (YouTube en mode « sans cookie », site d'un fabricant, banque de photos de produits) : leur affichage transmet à ce tiers l'adresse IP de votre connexion. [À COMPLÉTER PAR ELIXIR : liste de ces hébergeurs d'images.]
- Apple et Google savent, par ailleurs, quel compte a téléchargé l'application sur leur boutique. Ils en sont seuls responsables.
- [À COMPLÉTER PAR ELIXIR : autres destinataires hors application, par exemple transporteurs, expert-comptable, autorités de contrôle.]

Les notifications sont rédigées pour en dire le moins possible : aucune donnée de patient, et aucun montant dans les messages de suivi de commande ou de réclamation.

#### 8. Transferts hors de l'Union européenne

[À COMPLÉTER PAR ELIXIR ET À VALIDER PAR LE CONSEIL : pour chaque prestataire du point 7, pays où les données sont hébergées et garantie applicable (décision d'adéquation, clauses contractuelles types). Le code ne permet pas d'établir ces pays.]

Rédaction proposée : « Certains de nos prestataires sont établis hors de l'Union européenne ou peuvent y traiter des données. Dans ce cas, le transfert est encadré par [garantie]. Vous pouvez en demander une copie à l'adresse du point 1. »

#### 9. Combien de temps nous gardons vos données

Les durées marquées « constatée » sont celles que le code applique aujourd'hui ; elles restent à confirmer par Elixir Pharma.

| Donnée | Durée |
|---|---|
| Compte de connexion (adresse e-mail) | [À COMPLÉTER PAR ELIXIR : durée, par exemple tant que l'adresse figure sur la fiche cliente, puis délai après la fin de la relation] |
| Identité de l'officine (fiche cliente) | [À COMPLÉTER PAR ELIXIR] |
| Commandes, lots, bons de livraison | [À COMPLÉTER PAR ELIXIR : durée imposée par la traçabilité pharmaceutique] |
| Factures et avoirs | [À COMPLÉTER PAR ELIXIR : durée imposée par la comptabilité et la fiscalité] |
| Commandes enregistrées dans la base du site | [À COMPLÉTER PAR ELIXIR : aucune purge dans le code] |
| Favoris | Jusqu'à ce que vous les retiriez [À COMPLÉTER PAR ELIXIR : sort à la fin de la relation] |
| Alertes de retour en stock | Jusqu'à l'avertissement ou au retrait de l'alerte ; journal des envois : 60 jours (constatée) [À COMPLÉTER PAR ELIXIR : durée des demandes déjà averties] |
| Recherches | [À COMPLÉTER PAR ELIXIR : aucune purge dans le code] |
| Habitudes de commande et profil d'achat de l'officine | [À COMPLÉTER PAR ELIXIR] |
| Journal de la transmission des commandes | [À COMPLÉTER PAR ELIXIR : aucune purge dans le code] |
| Demande d'ouverture de compte (formulaire) | [À COMPLÉTER PAR ELIXIR] |
| Appareil de notification | Supprimé quand vous désactivez les notifications, vous déconnectez ou retirez l'appareil, quand Apple ou Google le déclare introuvable, et au plus tard après 12 mois sans ouverture de l'application sur ce téléphone (constatée) |
| Historique des notifications envoyées | 90 jours (constatée) |
| Messages d'information ou d'offre rédigés par Elixir Pharma | 12 mois (constatée) |
| Justificatif | 90 jours dans la base du site, 2 jours s'il n'est rattaché à aucune commande (constatée). Copie jointe au bon de commande dans le logiciel de gestion et copie reçue par le laboratoire : [À COMPLÉTER PAR ELIXIR] |
| Compteurs d'essais de connexion | De l'ordre d'un jour (constatée ; le ménage ne passe pas à heure fixe) |
| Autorisation de téléchargement d'un document | 15 minutes (constatée) |
| Journaux techniques de l'hébergeur | [À COMPLÉTER PAR ELIXIR] |
| Sauvegardes | [À COMPLÉTER PAR ELIXIR] |

#### 10. Comment nous protégeons vos données

Les échanges entre l'application et nos serveurs sont chiffrés. La connexion se fait par un code à usage unique, sans mot de passe à retenir, et le nombre d'essais est limité. Chaque officine ne voit que ses propres commandes et documents. Les données de notification ne sont accessibles qu'à nos services, jamais depuis l'application d'une autre officine. Sur Android, les données de l'application ne partent pas dans la sauvegarde du téléphone. [À COMPLÉTER PAR ELIXIR : autres mesures que la société souhaite annoncer, par exemple habilitations internes.] [À CONFIRMER PAR ELIXIR avant publication : chaque phrase de ce point doit être vérifiée le jour de la publication, y compris pour les accès directs à la base de données ; retirer toute phrase qui ne serait pas vérifiée.]

#### 11. Vos droits

[À VALIDER PAR LE CONSEIL : liste des droits et conditions d'exercice.]

Vous pouvez demander à accéder à vos données, à les faire rectifier ou effacer, à en limiter l'usage, à vous opposer à un traitement fondé sur notre intérêt légitime, et à recevoir les données que vous nous avez fournies. Vous pouvez retirer votre accord à tout moment, sans effet sur ce qui a été fait avant. [À VALIDER PAR LE CONSEIL : mention des directives sur le sort des données après le décès.]

Ce que vous pouvez faire vous-même dans l'application : activer ou désactiver chaque alerte, retirer un téléphone des notifications, retirer un favori ou une alerte de retour en stock, vous déconnecter.

Pour le reste, écrivez à pharmacien@elixirpharma.fr depuis l'adresse de votre compte, ou appelez le 01 86 04 39 95. Nous pouvons vous demander de confirmer votre identité. Nous répondons dans un délai d'un mois [À VALIDER PAR LE CONSEIL : délai et cas de prolongation].

Pour supprimer votre compte, voir la page « Supprimer mon compte » : [À COMPLÉTER PAR ELIXIR : adresse de la page]. Certaines données doivent être conservées malgré une demande d'effacement : elles y sont listées.

#### 12. Réclamation

Si vous estimez, après nous avoir écrit, que vos droits ne sont pas respectés, vous pouvez saisir la Commission nationale de l'informatique et des libertés (CNIL) : en ligne sur www.cnil.fr (« Adresser une plainte »), ou par courrier, 3 place de Fontenoy, 75007 Paris (adresse lue sur la page « Nous contacter » de la CNIL le 22/12/2026 ; à revérifier le jour de la publication).

#### 13. Évolution de cette politique

Nous mettons cette page à jour quand l'application change. La date en tête indique la dernière version. Un changement important vous est signalé dans l'application ou par e-mail. [À CONFIRMER PAR ELIXIR.]

---

## D. BROUILLON 2 — Page publique « Supprimer mon compte »

> Brouillon à valider. Cette page doit s'ouvrir sans connexion et sans l'application, nommer l'application et la société telles qu'elles figurent sur les fiches des stores, et fonctionner réellement le jour de la soumission.

### Supprimer mon compte — application « Elixir Pharma »

Cette page explique comment demander la suppression de votre compte de l'application « Elixir Pharma », éditée par [À COMPLÉTER PAR ELIXIR : dénomination sociale, identique à la fiche du store], et des données qui lui sont liées. Vous pouvez faire cette demande même si vous avez désinstallé l'application.

#### 1. Ce que nous appelons « votre compte »

Votre compte est l'accès attaché à votre adresse e-mail de connexion : c'est lui qui vous ouvre l'application et le site de commande de votre officine. Chaque adresse e-mail d'une officine est un compte distinct.

Supprimer votre compte ne résilie pas la relation commerciale entre votre officine et Elixir Pharma, et ne supprime pas les comptes de vos collègues. Le titulaire de l'officine peut demander la suppression de tous les comptes de l'officine.

#### 2. Comment faire la demande

**Dans l'application.** Ouvrez le menu, puis « Mon compte », puis « Demander la suppression de mon compte et de mes données ». Confirmez. Vous êtes aussitôt déconnecté, et ce téléphone ne reçoit plus de notifications.

**Sans l'application.** [À COMPLÉTER PAR ELIXIR : formulaire en ligne sur cette page, ou à défaut :] écrivez à pharmacien@elixirpharma.fr **depuis l'adresse e-mail du compte**, avec pour objet « Suppression de compte », en indiquant le nom et le code CIP de l'officine. Vous pouvez aussi appeler le 01 86 04 39 95.

**Vérification.** Pour protéger votre officine, nous vérifions que la demande vient bien du titulaire de l'adresse : par un message envoyé à cette adresse, auquel vous répondez, ou par un appel à l'officine. [À VALIDER PAR ELIXIR : mode de vérification retenu.]

#### 3. Ce qui se passe ensuite

1. Vous recevez un accusé de réception par e-mail sous [À COMPLÉTER PAR ELIXIR : délai, par exemple deux jours ouvrés].
2. Votre accès est fermé et vos téléphones sont retirés des notifications.
3. Les données listées au point 4 sont effacées.
4. Vous recevez un e-mail qui confirme la suppression, au plus tard [À COMPLÉTER PAR ELIXIR : délai total ; le droit laisse un mois au plus pour répondre à une demande — À VALIDER PAR LE CONSEIL] après votre demande.

Une fois le compte supprimé, cette adresse e-mail ne permet plus de se connecter. Pour retrouver un accès, il faut en faire la demande à Elixir Pharma.

#### 4. Ce qui est supprimé

[À VALIDER PAR ELIXIR : cette liste engage la société ; elle doit correspondre exactement à la procédure interne de la partie F.]

Avec votre compte :

- votre accès : l'adresse e-mail n'est plus reconnue à la connexion ;
- les téléphones enregistrés pour les notifications, avec les alertes choisies ;
- vos alertes de retour en stock rattachées à cette adresse ;
- ce qui est gardé sur votre téléphone, dès la déconnexion ou la désinstallation.

Quand le dernier compte de l'officine est supprimé, ou à la demande du titulaire :

- les favoris de l'officine ;
- l'historique des recherches et les habitudes de commande calculées pour l'officine ;
- l'historique des notifications envoyées à l'officine ;
- les justificatifs encore gardés dans la base du site ;
- le cas échéant, les conversations tenues avec l'assistant du site de commande sur ordinateur (l'application n'a pas d'assistant).

#### 5. Ce qui est conservé, et pourquoi

La loi impose à un distributeur de médicaments de garder la trace de ce qu'il a livré, et à toute société de garder sa comptabilité. Ces données ne sont donc pas effacées avec votre compte. Elles ne servent plus qu'à répondre à ces obligations. [À VALIDER PAR LE CONSEIL : formulation de ces obligations et textes à citer.]

| Donnée conservée | Raison | Durée |
|---|---|---|
| Commandes, bons de livraison, numéros de lot livrés à l'officine | Traçabilité pharmaceutique | [À COMPLÉTER PAR ELIXIR] |
| Factures et avoirs | Obligations comptables et fiscales | [À COMPLÉTER PAR ELIXIR] |
| Justificatifs déjà transmis à un laboratoire et joints à un bon de commande | Preuve de la commande [À VALIDER PAR LE CONSEIL] | [À COMPLÉTER PAR ELIXIR] |
| Fiche de l'officine : nom, adresse, code CIP, coordonnées | Relation commerciale en cours, puis obligations ci-dessus | [À COMPLÉTER PAR ELIXIR] |
| Trace de votre demande de suppression et de son traitement | Preuve que la demande a été traitée | [À COMPLÉTER PAR ELIXIR] |
| Journaux techniques et sauvegardes | Sécurité [À CONFIRMER PAR ELIXIR : ne garder « ils s'effacent d'eux-mêmes à leur échéance » que si une échéance existe pour chacun ; le code n'en prévoit pas pour le journal de transmission des commandes ni pour la sauvegarde des comptes retirés] | [À COMPLÉTER PAR ELIXIR] |

#### 6. Supprimer certaines données sans supprimer le compte

Vous pouvez, sans rien nous demander : désactiver les notifications ou retirer un téléphone (« Mon compte », « Notifications »), retirer un favori ou une alerte de retour en stock, vous déconnecter.

Pour toute autre demande (par exemple effacer l'historique des notifications ou des recherches de l'officine), écrivez à pharmacien@elixirpharma.fr.

#### 7. Nous contacter

[À COMPLÉTER PAR ELIXIR : dénomination sociale et adresse postale] — pharmacien@elixirpharma.fr — 01 86 04 39 95.
Politique de confidentialité : [À COMPLÉTER PAR ELIXIR : adresse de la page].

---

## E. Textes courts de l'application (brouillons)

Aucun de ces textes n'est soumis à une limite de caractères des stores : les deux pages se déclarent par leur adresse. Le compte est donné pour l'intégration à l'écran. Il inclut le mot « [délai] », à remplacer.

| Emplacement | Texte | Compte |
|---|---|---|
| Lien, écran de connexion et « Mon compte » | « Politique de confidentialité » | (28 caractères) |
| Lien, « Mon compte » | « Demander la suppression de mon compte et de mes données » | (55 caractères) |
| Texte au-dessus du bouton | « Votre accès à l'application et au site de commande sera fermé, et les données de votre compte en ligne seront effacées. Les commandes, factures et bons de livraison de l'officine sont conservés pendant les durées légales. Elixir Pharma vous confirme la suppression par e-mail sous [délai]. » | (289 caractères) |
| Bouton | « Envoyer ma demande de suppression » | (33 caractères) |
| Message après l'envoi | « Demande enregistrée. Vous êtes déconnecté et cet appareil ne reçoit plus de notifications. Un e-mail vous confirmera la suppression sous [délai]. » | (145 caractères) |
| Objet de l'accusé de réception | « Votre demande de suppression de compte Elixir Pharma » | (52 caractères) |
| Objet de l'e-mail de confirmation | « Votre compte Elixir Pharma est supprimé » | (39 caractères) |

---

## F. Procédure interne à écrire (non publique)

Aucune suppression de compte n'existe aujourd'hui pour les pharmacies. La page de la partie D ne peut être publiée que si l'équipe sait faire ce qu'elle annonce. Voici ce que le code impose de traiter.

1. **Empêcher la reconnexion.** Tant que l'adresse e-mail reste sur la fiche cliente du logiciel de gestion, la synchronisation la remet dans la liste des comptes, et le prochain code recrée le compte de connexion (`pharmacy-sync-now.js`, `pharmacy-otp-send.js`). Il faut donc retirer ou bloquer l'adresse sur la fiche, puis supprimer la ligne du compte et le compte de connexion. Retirer l'adresse de la fiche ne suffit pas : la synchronisation garde les anciennes adresses d'une officine restée cliente. À l'inverse, quand elle retire un compte, elle en recopie la ligne dans une sauvegarde datée, sans échéance : la procédure doit dire ce que devient cette copie.
2. **Données rattachées à l'adresse e-mail** : appareils de notification (`push_abonnements`), compte de connexion, et alertes de retour en stock (`restock_alerts` : tenues par officine et par produit, avec l'adresse e-mail à avertir).
3. **Données rattachées à l'officine, pas à l'adresse** : favoris (`ec_favoris`), recherches (`ec_search_patterns`), habitudes de commande (`pharmacy_patterns`), profil d'achat (`ec_pharmacy_segments`), historique des envois et événements de suivi (`push_envois`, `push_evenements`), justificatifs en attente, conversations de l'assistant du site. Elles sont partagées entre toutes les adresses de l'officine : c'est pourquoi le brouillon ne les efface qu'avec le dernier compte ou sur demande du titulaire. L'admin sait déjà effacer l'historique des notifications d'une pharmacie (`docs/notifications.md` § 8).
4. **Données conservées** : commandes du site (`elixir_orders`), journal de transmission des commandes, et tout ce qui est dans le logiciel de gestion.
5. **Traces** : qui a demandé, quand, qui a traité, ce qui a été effacé, date de l'e-mail de confirmation.
6. **Accès par l'API** (hors application) **et commandes groupées** (visibles aussi dans l'application) : à inclure si l'officine en a.
7. **Demandes d'ouverture de compte** reçues par le formulaire externe : hors du périmètre d'un compte, mais à traiter si la personne demande l'effacement.

---

## G. Points que seule la société peut trancher

**Identité et responsabilités**

1. Dénomination sociale exacte, forme, capital, siège, immatriculation, statut réglementaire et autorité de tutelle : identiques sur le Kbis, les fiches des stores et ces deux pages.
2. Délégué à la protection des données : y en a-t-il un ? Sinon, qui répond aux demandes ?
3. Les coordonnées publiques (pharmacien@elixirpharma.fr, 01 86 04 39 95) sont-elles celles à afficher pour les demandes sur les données, ou faut-il une adresse dédiée ?

**Justificatifs (ordonnances anonymisées)**

4. Qualification écrite de ces documents par le pharmacien responsable et le conseil. Le masquage est fait par l'officine et n'est pas contrôlé ; le médicament, la posologie, la date et le prescripteur restent lisibles. La relecture réglementaire estime probable qu'il s'agisse encore de données de santé. La réponse commande : le fondement à écrire au point 4 de la politique, les déclarations aux stores, et la durée de conservation des copies jointes aux bons de commande.
5. Durée de conservation des justificatifs dans le logiciel de gestion, et information donnée aux laboratoires destinataires.

**Durées et suppression**

6. Toutes les durées marquées [À COMPLÉTER] aux parties C (point 9) et D (point 5). Repère à faire confirmer : la relecture réglementaire cite une conservation d'au moins cinq ans pour les enregistrements de transactions d'un distributeur en gros (bonnes pratiques de distribution, chapitre 4.2) ; ce point n'a pas été contre-vérifié et le texte officiel n'a pas été relu pour ce document. La durée comptable est à donner par le conseil ou l'expert-comptable.
7. Confirmer les durées « constatées » (12 mois, 90 jours, 60 jours, 2 jours), ou les faire changer dans le code avant publication.
8. Fixer une durée pour les recherches, les habitudes de commande et les commandes gardées dans la base du site : le code n'en efface aucune.
9. Délai annoncé pour la suppression d'un compte, et délai de l'accusé de réception.
10. Mode de vérification de la demande (réponse à un e-mail, rappel de l'officine).
11. Sort des données communes à l'officine (favoris, recherches, habitudes) quand une seule adresse est supprimée : garder la règle proposée (effacement avec le dernier compte ou sur demande du titulaire) ou une autre.
12. L'adresse supprimée est-elle retirée de la fiche cliente, ou gardée comme contact avec un blocage de la connexion ?
13. Qui traite les demandes, et où la trace est-elle gardée ?
14. Formulaire public de suppression : en créer un, ou s'en tenir à l'e-mail et au téléphone ? Google demande une page qui fonctionne ; Apple demande que la demande parte de l'application.

**Prestataires et transferts**

15. Pour chaque prestataire du point 7 de la politique : pays d'hébergement, contrat de sous-traitance signé, garantie en cas de transfert hors de l'Union européenne. Pour Google (notifications sur Android) : conditions de traitement des données acceptées sur le compte de la société.
16. Prestataire qui achemine l'e-mail du code de connexion : il n'apparaît pas dans le code.
17. Hébergeur du logiciel de gestion et du portail de transmission des commandes.
18. Autres destinataires hors application (transporteurs, expert-comptable).
19. Registre des traitements à mettre à jour : jetons d'appareil, appareil photo, documents copiés sur le téléphone, Apple et Google comme destinataires.

**Rédaction**

20. Fondements proposés au point 4 de la politique, en particulier pour les notifications de suivi (accord ou intérêt légitime).
21. La phrase « aucun outil de mesure d'audience fourni par un tiers » reste vraie pour ce qu'Elixir a choisi d'installer. Mais sur Android, la bibliothèque de lecture de code-barres de Google envoie à Google des informations techniques que Google lui-même décrit comme servant au diagnostic et à ses statistiques d'usage ; la page de Google n'indique aucun réglage pour l'empêcher. Le brouillon le dit aux points 3 et 7. Décider si cette mention convient, et la reprendre à l'identique dans la déclaration « Sécurité des données » de Google Play.
22. Engagement « Elixir Pharma ne vend ni ne loue vos données » : à confirmer.
23. Cette politique couvre l'application. Le site web propose en plus un assistant conversationnel, un import de fichier et un accès par API, qui font intervenir d'autres prestataires. Décider si la même page sert aussi au site ; dans ce cas, elle doit être complétée.
24. Mentions légales et conditions générales de vente : aucune page n'existe sur le site aujourd'hui. À créer en même temps.
25. Version anglaise de ces deux pages pour les relecteurs d'Apple et de Google : utile, à décider.

**Ajouts de la contre-vérification (22/12/2026)**

26. **Google exige très probablement la suppression de compte.** Sa règle vise aussi l'application qui « dirige l'utilisateur vers un parcours de création de compte hors de l'application ». Or l'écran de connexion propose le formulaire « Devenez client ». La page publique de la partie D n'est donc pas une simple précaution côté Google : elle doit fonctionner le jour de la soumission.
27. **Étape de vérification de la demande** (partie D, point 2). Apple n'admet un parcours de confirmation par le service client que pour les secteurs très réglementés, parmi lesquels il cite la santé ; ailleurs, il interdit d'imposer un appel ou un e-mail. Rien ne garantit qu'Apple range l'application dans ces secteurs. Le plus sûr : la demande faite dans l'application, depuis une session ouverte, suffit à elle seule ; la vérification par message ou par appel ne sert que pour les demandes reçues hors de l'application.
28. **Offres décochées par défaut.** La politique l'affirme (point 4) ; le code fait aujourd'hui l'inverse (partie B, tableau 2). À écrire avant la soumission, ou à corriger dans le texte.
29. **Déclarations aux stores.** Les étiquettes de confidentialité d'Apple, le formulaire « Sécurité des données » de Google et le manifeste de confidentialité de l'application (rempli le 22/12/2026 d'après la fiche App Store, § 8) doivent dire la même chose que cette politique : adresse e-mail, commandes, recherches, identifiant d'appareil pour les notifications, fichiers et photos joints, données techniques. Le sort des justificatifs dépend du point 4 ci-dessus.
30. **Formulaire « Devenez client »** : il est hébergé par un tiers (Asana) et s'ouvre hors de l'application. Rubriques demandées, durée de conservation des demandes, contrat avec ce prestataire : à compléter. Décider aussi s'il reste chez ce prestataire.
31. **Avis de nouvelle commande** : le code peut envoyer le nom et l'adresse e-mail de l'officine et le montant de la commande à une adresse réglée sur le serveur. Est-ce en service ? Vers quel service ? Sinon, supprimer la ligne correspondante du point 7 de la politique.
32. **Photos de produits hébergées par des tiers** : en dresser la liste, ou rapatrier ces photos dans la base du site pour ne plus avoir à les citer.
33. **Profil d'achat des officines** (classement calculé à partir des commandes) : à quoi sert-il exactement, et qui le lit ? La politique le mentionne aux points 3 et 4 ; la formulation est à valider.
34. **Aide au choix d'un fauteuil roulant** : elle demande une mesure, un poids ou une taille d'un patient, sans rien envoyer. Confirmer que ce menu est bien proposé aux officines, et en tenir compte dans les réponses « santé » des déclarations aux stores.
35. **Journaux sans échéance** : journal de transmission des commandes, sauvegarde des comptes retirés par la synchronisation. Fixer une durée et l'écrire dans le code.
36. **Mention d'Android et de Google dans une page ouverte depuis l'application iPhone.** C'est l'usage pour une politique commune aux deux boutiques, mais Apple demande de ne pas citer d'autres plateformes dans l'application ni dans sa fiche. À défaut de deux pages, garder ces mentions dans la seule page de politique, jamais dans la fiche ni dans les écrans de l'application.
37. **Police de caractères appelée chez Google à l'ouverture de certains e-mails** (retour en stock, e-mail de secours) : la retirer des modèles, ou la mentionner.

---

## H. Sources et limites

**Règles des stores, pages officielles consultées le 22/12/2026** (aucune n'affiche de date de mise à jour, sauf mention) :

- Apple, App Review Guidelines, 5.1.1(i), 5.1.1(v) et 5.1.1(ix) : https://developer.apple.com/app-store/review/guidelines/ — lien vers la politique sur la fiche et dans l'application ; contenu exigé (données, usages, tiers, conservation et suppression) ; suppression de compte dans l'application quand elle permet d'en créer (« If your app supports account creation, you must also offer account deletion within the app »).
- Apple, même page, 4.5.4 : pas de notification de promotion sans accord explicite recueilli par une phrase affichée dans l'application, avec un moyen d'y renoncer ; les notifications ne doivent pas être nécessaires au fonctionnement.
- Apple, même page, 2.3.10 : ni nom, ni icône, ni image d'une autre plateforme mobile dans l'application ou dans sa fiche (partie G, point 36).
- Apple, « Offering account deletion in your app » : https://developer.apple.com/support/offering-account-deletion-in-your-app/ — traitement manuel admis si le délai est annoncé et la suppression confirmée ; dire ce qui est conservé par obligation légale ; parcours de confirmation par le service client admis dans les secteurs très réglementés seulement (5.1.1(ix) cite notamment la banque et la santé), les autres applications ne devant imposer ni appel ni e-mail.
- Google Play, « User Data » : https://support.google.com/googleplay/android-developer/answer/10144311 — lien dans la Play Console et dans l'application ; adresse active, publique, non limitée à un pays, pas de PDF, contenu non modifiable ; titre « politique de confidentialité » ; société de la fiche nommée ; contact ; données, partage, sécurité, conservation et suppression.
- Google Play, exigences de suppression de compte : https://support.google.com/googleplay/android-developer/answer/13327111 — parcours dans l'application et page web qui fonctionne et qui nomme l'application ou l'éditeur tels qu'ils figurent sur la fiche ; information sur les données conservées ; la règle vise aussi l'application qui « directs the user to an app account creation flow outside of the app » ; seuls les comptes « created and operated offline » en sortent ; étapes supplémentaires admises dans les secteurs très réglementés.
- Google, données collectées par ML Kit : https://developers.google.com/ml-kit/android-data-disclosure (modifiée le 14/05/2025) — données recueillies « for diagnostics and usage analytics », chiffrées pendant le transport, non transmises à des tiers.
- Google, données collectées par Firebase : https://firebase.google.com/docs/android/play-data-disclosure — messagerie : version de l'application ; identifiant propre à l'installation ; marque, modèle et système du téléphone.
- Apple, « App privacy details » : https://developer.apple.com/app-store/app-privacy-details/ — définitions des types de données à déclarer (partie G, point 29).
- CNIL, « Nous contacter » : https://www.cnil.fr/fr/saisir-la-cnil/nous-contacter — adresse postale reprise au point 12 de la politique.

Toutes ces règles sont **à revérifier le jour de la soumission**.

**Ce qui n'a pas pu être vérifié :**

- Apple n'écrit rien sur les comptes ouverts par l'éditeur : sa règle vise l'application qui « permet de créer un compte ». Les deux brouillons prévoient la suppression par prudence, comme la conception. Pour Google, voir la partie G, point 26 : la règle s'applique très probablement.
- Le libellé exact des champs d'App Store Connect et de la Play Console en français (partie A) : non relu à l'écran.
- Le réglage de la bibliothèque de lecture de code-barres (zoom automatique), qui ferait recueillir à Google quelques informations de plus selon sa page.
- Le fait que le serveur soit réglé, ou non, pour envoyer un avis à chaque nouvelle commande, et le contenu du formulaire « Devenez client ».
- Sur iPhone, la présence ou non des données de l'application dans la sauvegarde du téléphone.
- Les pays d'hébergement, les contrats et les durées de conservation chez les prestataires : aucun fichier de configuration secret n'a été ouvert.
- Le prestataire qui envoie l'e-mail du code de connexion.
- Ce que le logiciel de gestion et les laboratoires gardent des justificatifs.
- Les points du tableau 2 (partie B) : ils ne sont pas encore écrits, ou l'ont été le jour même sans essai sur un téléphone. Le fait que l'image d'un code-barres ne quitte pas le téléphone repose sur la conception et sur le fonctionnement de la bibliothèque, pas sur un essai.
- Les échanges réels de l'application avec Google au premier lancement sur Android : aucune écoute du réseau n'a été faite. Les réglages qui les empêchent sont bien dans le manifeste.
- Les autorisations de la version qui sera envoyée aux stores : lues sur une compilation d'essai pour Android et sur le fichier de réglages pour l'iPhone, pas sur les archives définitives.
- Les textes de loi (règlement européen sur la protection des données, bonnes pratiques de distribution en gros, code de commerce) et la recommandation de la CNIL sur les applications mobiles : non relus pour ce travail ; les obligations citées viennent de la relecture réglementaire du 22/12/2026.
- Les phrases du point 10 de la politique sur la protection des données : elles décrivent ce que font les services du site, pas un contrôle de la base de données elle-même.
