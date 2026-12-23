# Fiche Google Play — « Elixir Pharma » (`fr.elixirpharma.commande`)

> État au 22/12/2026 au soir : **projet de fiche, rien n'est soumis, rien n'est en ligne**. Ce document se recopie
> rubrique par rubrique dans la Play Console. La présidente a indiqué le 22/12/2026 que le compte Google est déjà
> ouvert, et confirmé le soir même qu'il est au nom de la société, de type « Organisation » (§ 3.3).
> Dépôt public : ce fichier ne contient ni code d'accès, ni mot de passe, ni chiffre d'activité. Le code du compte de
> relecture se saisit **directement dans la Play Console**, jamais ici.
> Mise à jour du 22/12/2026 au soir, d'après le code de la branche `appli-stores` : le lecteur de code-barres, les
> documents, les notifications et le compte de relecture sont écrits et enregistrés dans l'historique du dépôt. Les
> deux pages publiques, le panneau « Mon compte » et la demande de suppression (lot 8) sont écrits, mais pas encore
> enregistrés dans l'historique. Rien n'a été essayé sur un vrai téléphone ni sur le téléphone Android simulé. Les
> textes ont été recomptés. Les pages officielles de Google ont été lues le 22/12/2026 au matin, pas relues depuis.
> Réalignée le 22/12/2026, après les corrections de la revue contradictoire du lot 8 : § 0, § 2.1, § 2.2, § 2.6,
> § 2.10 et § 6 relus sur l'état final du code et des deux textes publics ; comptes refaits par commande.
> Décisions de la présidente du 22/12/2026 au soir, reportées dans cette fiche : cinq points des deux textes publics
> validés (§ 2.1, § 2.10) ; procédure interne de suppression confiée à l'équipe qualité (§ 2.10) ; envoi des e-mails
> du site en production à vérifier (§ 6) ; public « 18 ans et plus » sur les deux boutiques (§ 2.5) ; compte Google
> au nom de la société, de type « Organisation » (§ 3.3).
> Seconde réponse de la présidente, le 22/12/2026 au soir, reportée ici : le compte Apple du prestataire technique
> est de type Individuel ; la présidente a décidé de le faire convertir en compte Organisation au nom de la société
> PHICO SAS, distincte d'ELIXIR PHARMA (§ 3.3). La conversion n'est pas demandée à ce jour, et Apple peut la
> refuser. Si elle aboutit, le vendeur affiché sera « PHICO » sur l'App Store et ELIXIR PHARMA SAS sur Google
> Play. Les 40 produits d'exemple sont déclarés validés par le pharmacien responsable ; la trace écrite reste à
> joindre (§ 2.2). Côté Google, rien ne change. Aucun texte à coller n'a changé.

Documents voisins, dans ce même dossier : `fiche-app-store.md` (les réponses communes aux deux boutiques doivent rester
identiques), `confidentialite-et-suppression-de-compte.md`, `captures-et-visuels.md`, `demarches-et-calendrier.md`.

**Comment lire ce document**

- « [À COMPLÉTER PAR ELIXIR : …] » : une information que seule la société détient. Rien n'a été inventé à sa place.
- « [À VALIDER PAR ELIXIR : …] » : une proposition, ou une décision, que la société doit confirmer avant l'envoi.
- « Décidé par la présidente le 22/12/2026 : … » : un point tranché par sa réponse du 22/12/2026 au soir. Ce qui
  n'est pas écrit après ces mots n'est pas tranché.
- « À revérifier le jour de la soumission » : une règle de Google lue le 22/12/2026 (ou non lue), qui peut avoir changé.
- « À constater à l'écran » : le libellé exact de la Play Console n'a pas pu être lu sans compte ; la réponse à donner
  est indiquée, le libellé peut différer.
- Les réponses sur les données viennent de la lecture du code du site et de la coquille (colonne « Ce que montre le
  code »). L'appli affiche le site en ligne : **cette fiche est à relire à chaque évolution du site qui touche aux
  données, aux notifications ou aux bibliothèques embarquées.**

---

## 0. Ce qui doit exister avant de remplir la Play Console

Ces sept points conditionnent plusieurs réponses de la fiche. Tant qu'ils manquent ou ne sont pas en ligne, les
réponses correspondantes seraient fausses le jour de la relecture.

| # | Préalable | État constaté dans le code le 22/12/2026 au soir |
|---|---|---|
| 1 | Page publique « Politique de confidentialité » (page web ordinaire, pas un PDF, lisible sans connexion, depuis tout pays), citant l'appli | **Écrite, pas en ligne.** Texte : `elixir-commande/legal/confidentialite.md`. La page est produite à la construction du site, à l'adresse `https://elixir-commande.expepharma.com/confidentialite/` (titre : « Politique de confidentialité et mentions légales »). Elle n'existera en ligne qu'après la mise en production, que seule la présidente décide. Cinq points des deux textes publics validés par la présidente le 22/12/2026 (§ 2.1, § 2.10) ; le reste du texte est à valider par Elixir avant (§ 2.1). |
| 2 | Page publique « Supprimer mon compte », utilisable sans l'appli, qui nomme « Elixir Pharma » | **Écrite, pas en ligne.** Texte : `elixir-commande/legal/supprimer-mon-compte.md`. Adresse : `https://elixir-commande.expepharma.com/supprimer-mon-compte/`. Mêmes réserves (§ 2.10). |
| 3 | Dans l'appli : lien vers la politique de confidentialité et demande « Supprimer mon compte » | **Écrits (lot 8), pas encore enregistrés dans l'historique, pas en ligne.** Lien « Mentions légales et confidentialité » au bas de l'écran de connexion (dans l'appli : à l'étape de l'adresse e-mail, pas à celle du code) et dans le panneau « Mon compte » ; demande de suppression dans ce même panneau (§ 2.10). Jamais essayés sur un téléphone. |
| 4 | Page publique des conditions générales (demandée par le statut de commerçant, voir § 3.6) | Absente. La page du point 1 contient les mentions légales, pas de conditions générales. |
| 5 | Compte de relecture pour les relecteurs de Google (lot 7) | **Écrit et enregistré dans l'historique.** Conception validée par Elixir le 22/12/2026 (`elixir-commande/docs/compte-demonstration.md`). Il ne s'ouvrira qu'une fois le site mis en ligne et quatre réglages posés à la main par Elixir chez l'hébergeur du site : `DEMO_OUVERT=1`, `DEMO_CODE_GOOGLE`, `DEMO_CODE_APPLE`, `DEMO_JETON_SECRET`. |
| 6 | Lecteur de code-barres, ouverture des documents dans l'appli, notifications de l'appli | **Écrits et enregistrés dans l'historique.** Pas en ligne. Jamais essayés sur un vrai téléphone. Les notifications demandent en plus sept réglages chez l'hébergeur (voir `demarches-et-calendrier.md`). |
| 7 | Décision écrite sur les ordonnances « anonymisées » jointes en justificatif (données de santé ou non), signée du pharmacien responsable et du référent à la protection des données | À prendre (voir § 2.6 et § 2.7) |

Déjà écrit et enregistré dans l'historique du dépôt (rien n'est en ligne) : assistant conversationnel masqué dans
l'appli, import d'un bon de commande par fichier masqué dans l'appli, administration et CRM inaccessibles dans
l'appli, sauvegarde Android désactivée, Firebase réglé pour rester muet tant que la pharmacie n'active pas les
notifications, bouton « Prendre une photo » pour le justificatif sur Android, alerte « Offres et nouveautés »
désactivée au départ dans l'appli, demande d'ouverture de compte sans formulaire extérieur dans l'appli (coordonnées
d'Elixir Pharma seulement).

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

Elixir Pharma est un grossiste-répartiteur pharmaceutique, titulaire de l'autorisation d'établissement pharmaceutique n° 2024_192_5 délivrée par l'ANSM.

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
Vous choisissez ce que vous recevez : suivi de vos commandes, retours en stock, informations d'Elixir Pharma, offres. Chaque alerte se règle séparément et se coupe à tout moment. Les offres sont désactivées au départ : vous seul les activez. Les notifications ne sont jamais nécessaires pour commander.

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

(2 863 caractères, recomptés le 22/12/2026 au soir : il reste plus de 1 000 caractères de marge.)

Décidé par la présidente le 22/12/2026 : le numéro d'autorisation 2024_192_5, tel qu'il figure dans les deux textes
publics, est validé.

[À VALIDER PAR ELIXIR : le libellé de la phrase sur le statut de la société, deuxième paragraphe du texte. Elle
reprend les mentions légales publiées sur www.elixirpharma.fr ; le pharmacien responsable en confirme le libellé.]

Ce texte décrit l'appli telle qu'elle sera une fois la branche `appli-stores` mise en production. Aujourd'hui, rien
de ce qui suit n'est en ligne : le lecteur de code-barres, l'ouverture des documents dans l'appli, les notifications
de l'appli avec les offres désactivées au départ (écrits et enregistrés dans l'historique), et la suppression depuis
« Mon compte » ou depuis le site (lot 8, écrit, pas encore enregistré). Voir § 0, points 2, 3 et 6. Ne pas publier
la fiche avant la mise en ligne.

### 1.5 Coordonnées affichées sur la fiche

| Champ | Valeur | Remarque |
|---|---|---|
| Adresse e-mail (obligatoire) | pharmacien@elixirpharma.fr | Publique. Elle doit rester relevée tant que l'appli est publiée : Google y écrit et les pharmacies aussi. |
| Téléphone (facultatif) | +33 1 86 04 39 95 | Public. |
| Site web (recommandé) | https://www.elixirpharma.fr | [À VALIDER PAR ELIXIR : adresse proposée, site public de la société.] |
| Politique de confidentialité | https://elixir-commande.expepharma.com/confidentialite/ | [À VALIDER PAR ELIXIR : adresse proposée.] La page n'y sera lisible qu'après la mise en production. Voir § 2.1. |

Le compte « Organisation » affiche en plus, sur la page du développeur : la dénomination légale, le numéro D-U-N-S,
l'adresse légale, l'e-mail et le téléphone « développeur » (vérifiés par un code envoyé par Google). Valeurs connues,
reprises des mentions légales publiées sur www.elixirpharma.fr : ELIXIR PHARMA, 53 rue des Fontenelles, 78920
Ecquevilly. Elles doivent être identiques au Kbis.

[À COMPLÉTER PAR ELIXIR : numéro D-U-N-S, et nom exact affiché sur le compte développeur.]

---

## 2. Rubrique « Contenu de l'application »

### 2.1 Politique de confidentialité

| Champ | Réponse |
|---|---|
| Adresse de la politique | https://elixir-commande.expepharma.com/confidentialite/ |

[À VALIDER PAR ELIXIR : cette adresse est une proposition. La page n'y sera lisible qu'après la mise en production du
site, que seule la présidente décide : ne pas enregistrer l'adresse dans la Play Console avant.]

Google exige une page web ordinaire, publique, lisible sans connexion et depuis tout pays, pas un PDF ni un fichier à
télécharger. La page est écrite ainsi. Elle est produite à la construction du site à partir du texte
`elixir-commande/legal/confidentialite.md`. Son titre est « Politique de confidentialité et mentions légales ».

La même page s'ouvre depuis l'appli par le lien « Mentions légales et confidentialité » : au bas de l'écran de
connexion, et dans le panneau « Mon compte » (menu ☰, groupe « MON COMPTE », entrée « Compte et confidentialité »).
Corrigé le 22/12/2026 : dans l'appli, le lien de l'écran de connexion s'affiche à l'étape de l'adresse e-mail et sur
l'écran « Devenir client », plus à l'étape du code.

Ce que la page dit déjà, et qui correspond au § 2.6 : les données utilisées et leurs usages (points 3 et 4), l'appareil
photo et les notifications facultatives (point 5), ce qui reste sur l'appareil (point 6), les prestataires et les
pays (points 7 et 8), les durées de conservation (point 9), les droits et le contact (point 11), et la suppression du
compte, par un renvoi vers la page du § 2.10. Elle est rédigée sans passage laissé en blanc, à partir du code et des
mentions légales du site public.

Décidé par la présidente le 22/12/2026 : sont validés, tels que la page les écrit, la liste des prestataires et leurs
pays, les durées de conservation, le numéro d'autorisation 2024_192_5 et le contact pour les données personnelles
(pharmacien@elixirpharma.fr et le 01 86 04 39 95). Cette validation porte sur ces points, et sur eux seuls.

[À VALIDER PAR ELIXIR : le reste du texte de la page avant la mise en ligne, en particulier les bases légales. Les
points de détail restés ouverts dans `confidentialite-et-suppression-de-compte.md` ne sont pas couverts par la
réponse du 22/12/2026.]

[À COMPLÉTER PAR ELIXIR : existence d'un délégué à la protection des données. La page donne pour contact
pharmacien@elixirpharma.fr et le 01 86 04 39 95, sans nommer de délégué ; s'il en existe un, l'ajouter. La validation
du contact, le 22/12/2026, ne répond pas à cette question.]

Durées que le code applique déjà et que la page reprend : justificatif joint effacé 90 jours après la demande, et au
bout de 2 jours s'il n'a été rattaché à aucune commande ; historique des envois de notifications effacé après
90 jours ; appareil sans visite depuis 12 mois retiré de la liste des notifications ; journal des envois d'alertes de
retour en stock gardé 60 jours ; messages d'information ou d'offre rédigés par Elixir gardés 12 mois. Les autres
durées de la page viennent des obligations légales qu'elle cite. Décidé par la présidente le 22/12/2026 : les durées
de conservation, telles que la page les écrit, sont validées. Sa réponse ne couvre pas deux points restés ouverts
dans `confidentialite-et-suppression-de-compte.md` : les durées que la page cite sans chiffre (durée imposée par la
réglementation pharmaceutique, par exemple), et les données que le code n'efface jamais de lui-même (recherches,
habitudes de commande, journal de transmission des commandes, par exemple). Ils restent à valider par Elixir.

### 2.2 Accès à l'appli

| Question | Réponse |
|---|---|
| L'accès à tout ou partie de l'appli est-il restreint ? | **Oui** : toute l'appli demande une connexion. |
| Nom des instructions | `Review account` |
| Nom d'utilisateur | `google@relecture.elixirpharma.fr` |
| Mot de passe | [code à 6 chiffres remis à part — ne pas l'écrire ici] |
| Autres instructions | Texte anglais ci-dessous |

L'adresse est réservée à Google (Apple en a une autre). Elle est écrite dans le code ; elle n'a pas de boîte aux
lettres et ne reçoit rien. Le code est permanent, choisi par Elixir, et ne figure dans aucun fichier du dépôt : la
présidente le tape elle-même dans la Play Console.

Ce que Google exige (lu le 22/12/2026) : des identifiants réutilisables qui contournent le code à usage unique,
valables à tout moment et depuis tout pays, fournis en anglais. Un identifiant qui ne marche plus peut suffire à faire
refuser l'appli, et Google relit à chaque mise à jour. Cinq jeux d'instructions au plus.

Texte à coller dans « Autres instructions » (anglais obligatoire) :

```
Elixir Pharma is a business-to-business ordering app for community pharmacies that are existing customers of the publisher, ELIXIR PHARMA, a French pharmaceutical wholesale distributor (pharmaceutical establishment authorisation no. 2024_192_5, issued by the French medicines agency ANSM). It is not available to the general public and nothing is sold to consumers. Accounts are opened by the publisher after it has verified the pharmacy: there is no sign-up in the app. On the sign-in screen, "Pas encore client ? Devenir client" only shows our e-mail address and phone number.

Real users sign in with their e-mail address, then a 6-digit one-time code sent by e-mail. The review account needs no mailbox:
1. Open the app. The review account works in the app only, not on the website.
2. On the sign-in screen ("Bienvenue"), type the username given above in "Adresse e-mail" and tap "Continuer →".
3. In "Code d'accès / Access code", type the 6-digit code given above as password and tap "Se connecter →". The code is permanent and reusable. No e-mail is sent.
4. You are signed in as "Pharmacie de démonstration". A permanent banner reads "Compte de relecture — aucune commande n'est transmise" (Review account — no order is transmitted).

After 10 incorrect codes, sign-in is blocked for up to 15 minutes ("Too many incorrect codes: try again in ... min"). No link or button unblocks it: wait, then type the same code again.

WHAT THIS ACCOUNT SHOWS
An example catalogue: 40 invented products of one invented brand, "Exemple & Cie", in five sections. No medicine, no medical device, no real product, no real price. Real customer pharmacies see the range that a wholesale distributor supplies to pharmacies, including medicines. Medicines are left out of the review account because French rules on the advertising of medicines restrict what may be shown to people who are not healthcare professionals.

Orders are examples: after "Envoyer la commande" in the basket, the app says "Commande d'exemple : rien n'a été transmis." (Example order: nothing was transmitted). The order is kept on the device only and listed in "Mes commandes" (clipboard icon in the top bar) as "Commande d'exemple", next to 8 sample orders. Nothing is shipped or invoiced.

Not shown in this account, although real customer accounts have them: attaching a supporting document to an order (so the camera is used by the barcode scanner only), group orders, short-dated products, the links "Étiquettes promo" and "Catalogue PDF", invoices (only delivery notes open here).

FEATURES TO TRY
- Barcode scanner: round icon button, without a label, in the search bar at the top and in menu ☰ > "OUTILS" > "Saisie de commande". The code read fills the search field and the matching products are listed. A box bought in a shop is not in the example catalogue: no product is found. Sample codes: EAN-13 2000000000015 (Savon Nuage de papier); EAN-13 2000000000114 (Gel pour le visage Ruban violet); DataMatrix containing ]d201020000000002131728123110DEMO (Brosse à cheveux Petit pompon). Typing an EAN-13 number in the search field gives the same result.
- Notifications: menu ☰ > "MON COMPTE" > "Notifications" > "Activer les notifications", allow, then "Envoyer une notification de test" (3 tests per 10 minutes, 5 per day). The "Offres et nouveautés" (offers) alert is off by default.
- Documents: in "Mes commandes", tap "Voir le détail" on an order, then "Bons de livraison": a sample PDF, watermarked "SPÉCIMEN", opens in the phone's document viewer.
- Privacy policy: link "Mentions légales et confidentialité" at the bottom of the first sign-in screen ("Bienvenue"; not shown on the code screen), and in menu ☰ > "MON COMPTE" > "Compte et confidentialité".
- Account deletion: menu ☰ > "MON COMPTE" > "Compte et confidentialité" > "Supprimer mon compte", tick the confirmation box (the send button is greyed out until then), tap "Envoyer ma demande de suppression". In the review account this is a sample request, and the screen says so in French and in English: nothing is sent or deleted. Tap "Terminer": you are signed out and can sign in again with the same username and code. In a real account, the request goes to the publisher and the device is signed out at once; the user receives an acknowledgement e-mail with a request number, also shown on screen, and the deletion is confirmed by e-mail within 30 days.

On a tablet (screen 1024 px wide or more) there is no ☰ menu: use the round account icon and the bell icon in the top bar.

No payment and no in-app purchase: goods are physical, delivered to the pharmacy and invoiced outside the app. The interface is in French only. Contact: pharmacien@elixirpharma.fr, +33 1 86 04 39 95.
```

(4 716 caractères, 4 747 octets, recomptés par commande le 22/12/2026 après les corrections du lot 8. **La limite de
ce champ n'est pas connue** : elle ne se lit qu'avec un compte, et elle peut être bien plus basse que cette longueur.
À constater à l'écran avant de coller. Si le champ refuse le texte de peu, retirer dans cet ordre : la ligne
« Privacy policy », le paragraphe « Not shown in this account », la phrase sur les tablettes, puis la dernière phrase
de la ligne « Account deletion ».)

Si le champ n'accepte que quelques centaines de caractères, coller à la place cette version courte. Elle ne garde que
ce qu'il faut pour entrer ; le reste se donne alors au relecteur sur demande, par e-mail :

```
B2B ordering app for pharmacies that are customers of ELIXIR PHARMA, a French pharmaceutical wholesaler. Not for the public. Review account, in the app only: type the username in "Adresse e-mail", tap "Continuer →", type the password in "Code d'accès / Access code", tap "Se connecter →". No e-mail is sent. Example catalogue, invented products; orders are not transmitted. Account deletion: menu ☰ > "MON COMPTE" > "Compte et confidentialité". Interface in French.
```

(465 caractères, 473 octets.)

Ce texte suit le parcours réel du compte de relecture, relu dans le code le 22/12/2026 au soir
(`elixir-commande/docs/compte-demonstration.md`, `netlify/functions/_demo-porte.js`, `src/demo/jeu.js`,
`src/compte/`) ; les lignes « Privacy policy » et « Account deletion » ont été reprises après les corrections du
lot 8. Il n'a pas été essayé sur un téléphone : à relire mot à mot, l'appli en main, avant l'envoi.

À savoir avant de le coller :

- **Le compte ne s'ouvre que dans l'appli.** Sur le site, la même adresse affiche « Ce compte s'utilise dans
  l'application Elixir Pharma. »
- **Aucun lien ne débloque le compte.** Après 10 codes faux, la connexion est bloquée 15 minutes au plus : le quart
  d'heure se compte à partir du premier code faux, et l'écran indique les minutes qui restent (« Trop de codes
  erronés : réessayez dans … min. / Too many incorrect codes: try again in … min. »). Il faut attendre, puis retaper
  le même code. Le blocage vise la connexion Internet d'où viennent les essais, pas le compte.
- **Le compte doit rester ouvert en permanence** : Google relit l'appli à chaque mise à jour. Il se ferme si le réglage
  `DEMO_OUVERT` est retiré chez l'hébergeur.
- **Le code de Google ne se change jamais seul.** Toute modification se fait en même temps que la mise à jour de la
  Play Console. Changer le code déconnecte aussi les relecteurs déjà entrés.
- **Depuis tout pays** : aucun filtre par pays n'a été trouvé dans le code du compte. Aucun essai n'a été fait depuis
  l'étranger.
- **Ce que montre ce compte, et rien d'autre** : l'accueil, la « Saisie de commande » et les cinq rayons d'exemple.
  Sont donc masqués : les justificatifs (l'appareil photo n'y sert qu'au lecteur), les commandes groupées, la page
  des produits à péremption courte, les liens « Étiquettes promo » et « Catalogue PDF », les factures (seul « Bons de
  livraison » s'ouvre), et tous les autres menus du catalogue réel, dont l'aide au choix d'un fauteuil roulant,
  citée dans la politique de confidentialité. L'assistant et l'accès par API ne sont proposés à personne dans
  l'appli : le texte anglais n'en parle pas.
- **Où sont les écrans cités.** « Mes commandes » s'ouvre par l'icône en forme de bloc-notes, en haut de l'écran
  (sur téléphone, elle n'a pas de libellé). La fenêtre a deux onglets : « Toutes mes commandes », où chaque commande
  se déplie par « Voir le détail » et montre le bouton « Bons de livraison » ; « Commandes en ligne », où la commande
  porte la pastille « Exemple ». Le document s'ouvre dans la visionneuse du téléphone, pas dans l'appli elle-même.
  « Saisie de commande » est dans le menu ☰, groupe « OUTILS ».
- **Sur tablette** (écran d'au moins 1 024 points de large), le menu ☰ n'existe pas : « Mon compte » s'ouvre par le
  bouton rond de l'en-tête, et « Notifications » par la cloche de l'en-tête.
- **« Devenir client ».** Le relecteur verra ce bouton sur l'écran de connexion. Le texte anglais dit qu'il n'affiche
  que l'e-mail et le téléphone d'Elixir Pharma : c'est ce qui justifie la réponse « non » à la question sur la
  création de compte (§ 2.10).
- **Notifications d'essai** : 3 essais par 10 minutes, 5 par jour et par appareil. Elles ne partiront qu'une fois les
  réglages des notifications posés chez l'hébergeur (§ 0, point 6).

Quatre points restent ouverts sur ce texte :

- [À VALIDER PAR ELIXIR : le libellé de la phrase anglaise sur le statut de la société, par le pharmacien
  responsable ; même contenu qu'au § 1.4.] Décidé par la présidente le 22/12/2026 : le numéro d'autorisation
  2024_192_5 est validé (§ 1.4).
- [À VALIDER PAR ELIXIR : la phrase qui explique l'absence de médicaments dans le compte de relecture. Elle résume les
  règles françaises sur la publicité des médicaments, telles que les relectures internes les ont lues sur le site de
  l'ANSM ; à faire valider par le pharmacien responsable.]
- La liste des 40 produits inventés. Réponse de la présidente du 22/12/2026 au soir : « Fiches validées par le
  pharmacien responsable ». Lecture retenue par l'équipe technique : la validation des 40 produits d'exemple du
  compte de relecture par le pharmacien responsable est déclarée faite le 22/12/2026. Cette phrase ne lève aucun
  autre marqueur de la fiche.
  [À COMPLÉTER PAR ELIXIR : la trace écrite et datée de cette validation, à joindre au dossier.]
- [À COMPLÉTER PAR ELIXIR : lien public vers une planche imprimable des trois codes d'exemple. Cette planche n'existe
  pas encore. Quand elle existera, ajouter à la fin de la ligne « Barcode scanner » : `Printable sheet of the three
  codes:` suivi du lien. En attendant, le texte se suffit : les trois codes y sont écrits.]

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
| Restreindre l'accès des mineurs (option proposée quand « 18 ans et plus » est la seule tranche) | [À VALIDER PAR ELIXIR : activer cette option. Recommandé : oui.] Les utilisateurs que Google estime mineurs ne peuvent alors ni trouver ni installer l'appli. |

Décidé par la présidente le 22/12/2026 : 18 ans et plus, sur les deux boutiques. Ici, la tranche « 18 ans et plus »
est la seule cochée. Côté Apple, le questionnaire donne 13 ans et plus, et la société relève elle-même la
classification à 18 ans et plus, par l'option qu'Apple propose pour cela (voir `fiche-app-store.md`). Cette réponse
ne tranche ni l'option « Restreindre l'accès des mineurs » ci-dessus, dont le marqueur reste, ni la ligne « Santé »
(§ 2.6), ni les questions du questionnaire de classification (§ 2.4).

Public réel : pharmaciens d'officine et membres de leurs équipes, tous professionnels. L'appli ne contient aucun
contenu destiné aux enfants ; les règles « Familles » de Google ne s'appliquent donc pas.

### 2.6 Sécurité des données

Ces réponses et la politique de confidentialité (§ 2.1, texte `elixir-commande/legal/confidentialite.md`) décrivent les
mêmes faits. Elles ont été comparées le 22/12/2026 au soir, puis de nouveau après les corrections apportées à la
politique le même jour : elles concordent. Les points où la politique en dit plus que le formulaire de Google sont
repris dans « Points d'attention ». Toute retouche de l'une oblige à relire l'autre.

Définitions de Google (lues le 22/12/2026). « Collecter » : faire sortir une donnée du téléphone, y compris par le site
affiché dans l'appli et par les bibliothèques embarquées. « Partager » : la transmettre à un tiers. Ne compte pas
comme un partage : le recours à un prestataire qui traite la donnée pour le compte de l'éditeur, ni une transmission
que l'utilisateur déclenche lui-même en sachant à qui elle va.

#### Questions générales

| Question | Réponse | Ce que montre le code |
|---|---|---|
| L'appli collecte-t-elle ou partage-t-elle des données utilisateur ? | **Oui** | Connexion par e-mail, commandes, recherches, notifications. |
| Toutes les données collectées sont-elles chiffrées pendant leur transfert ? | **Oui** | L'appli n'ouvre que l'adresse sécurisée (https) du site ; les bibliothèques de Google transmettent en https d'après leurs pages officielles. À revérifier sur le fichier de publication : voir « Points d'attention » plus bas. |
| Proposez-vous un moyen de demander la suppression des données ? | **Oui** | Adresse : https://elixir-commande.expepharma.com/supprimer-mon-compte/ (proposée ; en ligne après la mise en production). Voir § 2.10. |
| Création de compte | Voir § 2.10 | |

#### Données collectées, type par type

Aucune de ces données n'est vendue. Aucune n'est « partagée » au sens de Google (colonne « Partagée » : non partout),
sous réserve des deux lectures signalées plus bas. À la question « traitement éphémère » (donnée gardée en mémoire le
seul temps de répondre), répondre non pour chaque type.

| Catégorie Google | Type Google | Collectée | Partagée | Obligatoire ou au choix de l'utilisateur | Finalités à cocher | Ce que montre le code |
|---|---|---|---|---|---|---|
| Informations personnelles | Adresse e-mail | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Gestion du compte ; Communications du développeur | Adresse saisie à la connexion ; rattachée aux commandes, aux demandes de retour en stock et à l'appareil qui reçoit les notifications. Elle reçoit aussi l'accusé de réception d'une demande de suppression de compte. |
| Informations personnelles | Identifiants utilisateur | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Gestion du compte ; Analyse ; Personnalisation ; Publicité ou marketing | Code CIP de l'officine, lu sur la fiche cliente : il identifie le compte, les commandes et les recherches enregistrées. C'est aussi par lui que se calcule la liste « À renouveler », et qu'Elixir choisit les officines qui reçoivent une notification d'offre (à toutes, ou à une liste de codes CIP). |
| Informations financières | Historique des achats | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Personnalisation ; Analyse | Commandes : produits, quantités, total, date. La liste « À renouveler » se calcule à partir des commandes passées, ainsi que le profil d'achat de l'officine, lu par l'équipe d'Elixir. Aucune donnée de paiement. |
| Photos et vidéos | Photos | Oui | Non | Au choix | Fonctionnement de l'appli | Photo d'un justificatif, seulement pour les produits commandés au laboratoire sur justificatif. |
| Fichiers et documents | Fichiers et documents | Oui | Non | Au choix | Fonctionnement de l'appli | Même justificatif, joint en PDF. |
| Activité dans l'appli | Historique des recherches dans l'appli | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Analyse | Le texte cherché dans la Saisie de commande part au serveur, qui renvoie les produits ; chaque recherche y est ensuite enregistrée avec le CIP de l'officine et le nombre de résultats, et l'équipe d'Elixir en tire des statistiques (recherches fréquentes, recherches sans résultat). |
| Activité dans l'appli | Interactions avec l'appli | Oui | Non | Obligatoire | Analyse | Produit mis au panier à partir d'une recherche, enregistré avec la recherche. |
| Activité dans l'appli | Autres actions | Oui | Non | Au choix | Fonctionnement de l'appli ; Gestion du compte | Favoris, demandes « M'avertir du retour », réglages des notifications, demande de suppression du compte (numéro et date de la demande). |
| Infos et performances de l'appli | Diagnostics | Oui | Non | Au choix | Analyse | Collecté par la bibliothèque de lecture de codes-barres de Google (ML Kit), quand le lecteur est utilisé : durées de traitement, codes d'erreur, modèle et système du téléphone, nom et version de l'appli. Le lecteur de l'appli Android est réglé sur cette bibliothèque. |
| Appareil ou autres identifiants | Appareil ou autres identifiants | Oui | Non | Obligatoire | Fonctionnement de l'appli ; Communications du développeur ; Publicité ou marketing ; Prévention de la fraude, sécurité et conformité ; Analyse | Jeton de notification et identifiant d'installation Firebase, créés seulement si la pharmacie active les notifications ; identifiants d'installation de ML Kit ; empreinte de l'adresse réseau, utilisée pour limiter les tentatives de connexion. |

Les finalités « Personnalisation » et « Publicité ou marketing » des identifiants utilisateur, et « Analyse » de
l'historique des achats, ont été ajoutées à la relecture du 22/12/2026 au soir : la fiche App Store les coche déjà
pour les mêmes données (son § 8), et le code les confirme (`netlify/functions/push-admin.js` pour les envois à une
liste d'officines, `ml-recommend.js` pour « À renouveler »). [À VALIDER PAR ELIXIR : ces trois finalités, les mêmes
sur les deux boutiques.]

Deux précisions sur la dernière ligne. « Publicité ou marketing » : l'alerte « Offres et nouveautés » est une
communication commerciale, même facultative. Dans l'appli, elle est désactivée au départ : la pharmacie seule
l'active, et peut la couper à tout moment. « Obligatoire » : le jeton de notification et les identifiants du lecteur
dépendent d'un choix de la pharmacie, mais l'empreinte de l'adresse réseau est relevée à chaque demande de code de
connexion ; la réponse la plus prudente est donc « obligatoire ». Ranger cette empreinte parmi les identifiants
d'appareil est une lecture, Google ne classant pas l'adresse réseau dans un type précis.

Où lire ces faits dans le code (dossier `elixir-commande/`, sauf mention contraire) :

- connexion et limitation des tentatives : `netlify/functions/pharmacy-otp-send.js`, `pharmacy-otp-verify.js`,
  `rate-limit.js` ;
- commandes : `netlify/functions/order-save.js` ; liste « À renouveler » : `ml-recommend.js`, `_renouveler.js` ;
- recherches : `netlify/functions/search-track.js`, `src/components/OrderEntry.jsx` ;
- favoris et retours en stock : `netlify/functions/favoris.js`, `restock-alert.js` ;
- justificatif : `src/components/JustifCartBlock.jsx`, `netlify/functions/lab-justif.js`, `_lab-justif.js` ;
- notifications : `netlify/functions/push-abonnement.js`, `_push-natif.js`, `sql/push-schema.sql`,
  `src/notifications/regles.js` ;
- lecteur de codes-barres : `src/natif/scanner.js`, `src/components/natif/BoutonScanner.jsx` ;
- demande de suppression de compte : `netlify/functions/compte-suppression.js`, `_compte-suppression.js`,
  `src/compte/` ;
- politique de confidentialité : `legal/confidentialite.md` ;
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

Les mesures saisies dans l'aide au choix d'un fauteuil roulant (largeur mesurée, ou poids et taille) servent à un
calcul fait sur le téléphone et ne sont pas envoyées : elles ne sont pas à déclarer. La politique de confidentialité
dit la même chose.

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
     être la même que sur l'App Store. **Constat du 22/12/2026 : les deux fiches ne disent pas encore la même chose.**
     Côté Apple, la ligne « Santé » est aujourd'hui déclarée, sous réserve de validation (fiche App Store et
     déclaration de confidentialité embarquée dans l'appli iPhone) : c'est la lecture B. Ici, le tableau retient la
     lecture A. Une seule décision doit aligner les deux.
     Décidé par la présidente le 23/12/2026 : la ligne « Santé » n'est pas déclarée (lecture A), sur les deux boutiques. Le formulaire de Google Play a été rempli ainsi le 23/12/2026, et le manifeste de la coquille iPhone ne la déclare plus. Le justificatif reste déclaré sous « Photos ou vidéos » et « Autre contenu utilisateur ». La confirmation écrite du pharmacien responsable et du référent à la protection des données reste à joindre.
   - La qualification au regard du RGPD est une question distincte, que ces formulaires ne règlent pas.
2. **Ce que reçoit le laboratoire : « partagé » ou non.** Pour un produit commandé au laboratoire sur justificatif, le
   laboratoire reçoit le bon de commande, le nom, le code CIP et l'adresse de l'officine, le détail de la commande et
   le justificatif anonymisé : la politique de confidentialité le dit à son point 7. Le tableau retient « non
   partagé », parce que la pharmacie déclenche elle-même cet envoi en sachant à qui il va. L'écran l'annonce (« Elixir
   commande ce produit au laboratoire avec votre commande et l'ordonnance anonymisée comme justificatif »). Si cette
   lecture n'est pas retenue : passer à « partagée », finalité « Fonctionnement de l'appli », les types « Photos »,
   « Fichiers et documents », « Historique des achats » et « Identifiants utilisateur ».

#### Points d'attention

- **Prestataires.** L'hébergement du site, la base de données, l'envoi des e-mails, l'acheminement des notifications
  et l'hébergement des logiciels d'Elixir (gestion, transmission des commandes) passent par des prestataires. Leur
  liste et leurs pays figurent aux points 7 et 8 de la politique de confidentialité. Décidé par la présidente le
  22/12/2026 : cette liste et ces pays sont validés ; les garanties de transfert, prestataire par prestataire, ne
  sont pas couvertes par sa réponse et restent à valider par Elixir.
  La politique liste aussi des prestataires qui ne servent que depuis le site, pas dans l'appli : Anthropic, service
  d'intelligence artificielle (assistant, import d'un bon de commande), et les services de notification des
  navigateurs (Google, Apple, Mozilla ou Microsoft), tous deux ajoutés aux corrections du 22/12/2026 et nommés par
  la politique, et le formulaire en ligne de demande d'ouverture de compte. Ils ne changent aucune réponse de ce
  formulaire. Les prestataires ne comptent pas comme un partage s'ils
  traitent les données pour le compte d'Elixir : [À COMPLÉTER PAR ELIXIR : contrats signés avec chacun, qui le
  confirment]. Pour les deux bibliothèques de
  Google (acheminement des notifications, lecture de codes-barres), les pages officielles indiquent que les données ne
  sont pas transférées à des tiers ; le tableau retient donc « non partagée ».
- **Chiffrement.** Ni les sources ni le fichier d'essai compilé le 22/12/2026 à 8 h 20 n'autorisent d'échange non
  chiffré. Le rédacteur de cette fiche avait relevé ce réglage dans un essai antérieur du même jour : vérifier sur le
  fichier de publication qu'il n'est pas revenu avant de répondre « oui ».
- **Firebase.** Il n'est présent que pour acheminer les notifications sur Android. La collecte d'analyse est désactivée
  et l'enregistrement auprès de Google n'a lieu que lorsque la pharmacie active les notifications. À confirmer par un
  essai réseau au premier lancement.
- **Notifications d'offres.** Fait dans le code : dans l'appli, l'alerte « Offres et nouveautés » est désactivée au
  départ. L'écran d'activation précise que les offres et nouveautés s'activent ensuite, d'un interrupteur, dans
  « Notifications ». La politique de confidentialité dit la même chose à son point 4.
- **Lecteur de codes-barres.** L'image vue par l'appareil photo est analysée sur le téléphone ; Elixir ne reçoit que le
  code lu, qui sert à la recherche. La bibliothèque de Google envoie à Google des informations techniques de
  diagnostic et d'usage : ce sont les lignes « Diagnostics » et « Appareil ou autres identifiants » du tableau, et la
  ligne « Google (bibliothèque de lecture de codes-barres) » du point 7 de la politique.
- **Images et vidéos hébergées par des tiers.** La politique de confidentialité signale que certaines fiches produit
  affichent une image ou une vidéo hébergée par un tiers, ce qui transmet à ce tiers l'adresse réseau du téléphone.
  Google ne classe pas l'adresse réseau dans un type précis ; le tableau ne retient pas de partage pour ce simple
  affichage. [À VALIDER PAR ELIXIR : cette lecture.]
- **Profil d'achat.** La politique de confidentialité déclare un profil d'achat de l'officine, calculé à partir des
  commandes et lu par l'équipe d'Elixir pour suivre la relation commerciale. Le tableau range l'historique des achats
  sous « Fonctionnement de l'appli », « Personnalisation » et « Analyse », comme la fiche App Store.
  [À VALIDER PAR ELIXIR : si ce profil sert à choisir à qui envoyer des offres, ajouter « Publicité ou marketing » à
  l'historique des achats, sur les deux boutiques.]
- **E-mails commerciaux.** La politique de confidentialité écrit que les e-mails envoyés à l'adresse du compte, à la
  place d'une notification, ne sont jamais des offres. Si Elixir envoie par ailleurs des offres par e-mail à cette
  adresse, ajouter « Publicité ou marketing » aux finalités de l'adresse e-mail, et corriger la politique.
  [À VALIDER PAR ELIXIR : offres par e-mail à l'adresse du compte, oui ou non.]
- **Assistant.** S'il est rouvert dans l'appli, ajouter « Messages > Autres messages dans l'appli », corriger la
  politique, qui range aujourd'hui le service d'intelligence artificielle « depuis le site seulement », et refaire le
  questionnaire de classification.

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
(§ 1.4), instructions d'accès (§ 2.2), et dans l'appli elle-même.

Constat du 22/12/2026 : l'écran de connexion ne porte pas cette mention (il dit « Saisissez votre adresse e-mail pour
accéder au catalogue »). Elle figure sur l'écran affiché sans réseau et dans la politique de confidentialité.
[À VALIDER PAR ELIXIR : ajouter « réservé aux pharmacies d'officine clientes » à l'écran de connexion.]

Prévoir une réponse en anglais avec le justificatif d'autorisation de l'établissement
([À COMPLÉTER PAR ELIXIR : copie de l'autorisation d'établissement pharmaceutique, à tenir prête]) et un aller-retour
de relecture dans le calendrier.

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

| Autorisation | Demandée à l'utilisateur ? | À quoi elle sert | Ce que dit la politique de confidentialité (son point 5) |
|---|---|---|---|
| Appareil photo | Oui, à la première utilisation | Lire le code-barres ou le Datamatrix d'une boîte ; photographier un justificatif | Demandé au premier scan d'une boîte ou à la première photo d'un justificatif. En cas de refus : recherche au clavier, et fichier déjà présent sur le téléphone. |
| Notifications | Oui, quand la pharmacie active les notifications | Suivi des commandes, retours en stock, offres, informations | Demandées quand la pharmacie les active dans le menu « Mon compte ». En cas de refus : rien ne change pour commander. |
| Accès à Internet, état du réseau | Non (accordées d'office) | Afficher le site de commande ; signaler l'absence de connexion | |
| Vibreur | Non (accordée d'office) | Retour tactile | |
| Réception des messages de Google, maintien en éveil | Non (accordées d'office) | Recevoir les notifications | |

L'appli ne demande ni la position, ni les contacts, ni le micro, ni l'accès aux photos du téléphone (le choix d'un
fichier passe par la fenêtre du système, sans autorisation).

L'image vue par le lecteur de code-barres est analysée sur le téléphone ; seul le code lu sert à la recherche. Google
l'écrit dans les conditions de sa bibliothèque de lecture (page lue le 22/12/2026, modifiée le 14/05/2025) : le
traitement des images se fait entièrement sur l'appareil et elles ne sont pas envoyées à ses serveurs ; la
bibliothèque lui envoie en revanche des mesures d'utilisation et de performance (déclarées au § 2.6). Le lecteur est
écrit et demande cette bibliothèque (réglage lu dans `elixir-commande/src/natif/scanner.js`). À constater sur le
fichier de publication et sur un vrai téléphone.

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
| Adresse de suppression du compte | https://elixir-commande.expepharma.com/supprimer-mon-compte/ — à fournir **dans tous les cas**. [À VALIDER PAR ELIXIR : adresse proposée ; la page n'y sera lisible qu'après la mise en production.] |
| Peut-on demander la suppression de données sans supprimer le compte ? | **Oui**, même page (son point 6). [À VALIDER PAR ELIXIR : cette réponse.] |

**Le chemin dans l'appli** (lot 8, écrit le 22/12/2026 ; pas encore en ligne, jamais essayé sur un téléphone) :

1. Menu ☰, groupe « MON COMPTE », entrée « Compte et confidentialité ». Sur ordinateur ou sur une tablette tenue en
   largeur : bouton rond « Mon compte » de l'en-tête, à côté du nom de la pharmacie.
2. Le panneau « Mon compte » s'ouvre. Il montre le nom de l'officine, l'adresse e-mail, le code CIP, l'entrée
   « Notifications » et le lien « Mentions légales et confidentialité ».
3. Section « Supprimer mon compte » : toucher le bouton « Supprimer mon compte ».
4. Cocher la case « Je demande la suppression du compte … et des données qui lui sont liées. » (l'adresse e-mail du
   compte s'affiche à la place des points).
5. Toucher « Envoyer ma demande de suppression ». Le bouton reste grisé tant que la case n'est pas cochée ; pendant
   l'envoi, il affiche « Envoi… ».
6. L'écran affiche « Demande enregistrée (n° …). », puis « Un e-mail vous confirmera la suppression au plus tard
   30 jours après votre demande. Cet appareil est maintenant déconnecté : il ne recevra plus de notifications. »
   Corrigé le 22/12/2026 : l'appareil est déconnecté dès que la demande est enregistrée, sans attendre, et son
   panier le quitte au même instant ; le message reste à l'écran jusqu'au bouton « Terminer » (ou la croix, ou le
   bouton Retour d'Android), qui ramène à l'écran de connexion. Il ne se referme plus par la touche Échap ni par un
   clic à côté.

Entre les étapes 3 et 4, l'écran explique ce que la demande entraîne (accès fermé et données du compte effacées au
plus tard 30 jours après, documents de l'officine conservés, comptes des collègues non touchés) et propose un lien
« En savoir plus » vers la page publique.

**Ce que fait la demande.** L'équipe d'Elixir reçoit un e-mail avec la liste des sept gestes à faire. La pharmacie
reçoit un accusé de réception par e-mail, avec un numéro de la forme `SUP-AAAAMMJJ-XXXX` ; le même numéro s'affiche à
l'écran, et si l'accusé n'a pas pu partir, l'écran le dit (« L'accusé de réception n'a pas pu vous être envoyé :
gardez ce numéro. »). Une seconde demande faite dans les 30 jours rappelle le même numéro, sans en créer un autre :
l'écran affiche « Votre demande n° … du … est déjà enregistrée. », et l'équipe reçoit un e-mail de rappel (aucun dans
les 10 premières minutes qui suivent la demande, puis un par 24 heures au plus). Si ce rappel ne part pas, l'écran
affiche « Votre demande n° … est déjà enregistrée. Nous n'avons pas pu prévenir l'équipe de votre nouvelle demande :
réessayez dans un instant, ou écrivez à pharmacien@elixirpharma.fr. », et l'appareil reste connecté. Limite connue et
acceptée : deux appels arrivés à la même milliseconde peuvent encore donner deux numéros et deux e-mails à l'équipe.
**Rien n'est supprimé automatiquement** : la suppression est faite à la main par l'équipe, et confirmée par e-mail au
plus tard 30 jours après la demande.

**Dans le compte de relecture**, la demande est un exemple. L'écran affiche, en français puis en anglais : « Compte de
relecture : demande d'exemple. Rien n'a été envoyé ni supprimé. Vous allez seulement être déconnecté. / Review
account: sample request. Nothing was sent or deleted; you are only signed out. » Le relecteur est déconnecté quand il
touche « Terminer » ; il peut se reconnecter avec la même adresse et le même code.

**La page publique** (texte `elixir-commande/legal/supprimer-mon-compte.md`) nomme « Elixir Pharma », comme la fiche.
Elle dit :

- comment faire la demande dans l'appli ou sur le site : le chemin décrit ci-dessus, libellé par libellé, avec la
  précision que l'appareil est déconnecté et ne reçoit plus de notifications dès que la demande est enregistrée ;
- comment faire la demande sans l'appli : un e-mail à pharmacien@elixirpharma.fr depuis l'adresse du compte, avec pour
  objet « Suppression de compte », en indiquant le nom et le code CIP de l'officine, ou un appel au 01 86 04 39 95 ;
- ce qui se passe ensuite : accusé de réception par e-mail avec le numéro de la demande (il s'affiche aussi à
  l'écran), fermeture de l'accès, effacement, confirmation par e-mail au plus tard 30 jours après la demande ; la
  demande peut être annulée avant cette confirmation ;
- ce qui est supprimé avec le compte : l'accès, les appareils inscrits aux notifications, les alertes de retour en
  stock de cette adresse, la session sur l'appareil ; la copie des favoris et les préférences d'affichage restent sur
  l'appareil jusqu'à la désinstallation de l'appli ;
- ce qui est supprimé quand le dernier compte de l'officine disparaît, ou à la demande du titulaire : favoris,
  historique des recherches, historique des notifications, justificatifs encore gardés dans la base du site ;
- ce qui n'est pas effacé, corrigé le 22/12/2026 : les habitudes de commande et le profil d'achat de l'officine, que
  la page dit « recalculés tant que ces commandes existent », à partir des commandes conservées ;
- ce qui est conservé et pourquoi : commandes, bons de livraison et numéros de lot (traçabilité pharmaceutique),
  factures et avoirs (10 ans), justificatifs déjà transmis à un laboratoire, fiche de l'officine, trace de la demande ;
- comment supprimer certaines données sans supprimer le compte.

Décidé par la présidente le 22/12/2026 : le délai de 30 jours pour confirmer une suppression de compte et les durées
de conservation, tels que la page les écrit, sont validés.

[À VALIDER PAR ELIXIR : le reste du texte de cette page avant la mise en ligne. La page écrit « durée imposée par la
réglementation pharmaceutique » sans la chiffrer : la réponse du 22/12/2026 ne donne pas ce chiffre.]

Pourquoi fournir la page même en répondant « non » : l'écran de connexion porte un bouton « Pas encore client ?
Devenir client », sous « Continuer → ». Google peut y voir un parcours de création de compte hors de l'appli. Deux
précautions :

1. Fait dans le code : dans l'appli, ce bouton n'ouvre aucun formulaire. Il affiche seulement l'adresse e-mail et le
   téléphone d'Elixir Pharma. Le formulaire en ligne ne reste que sur le site, hors de l'appli.
2. Si un relecteur retient quand même la création de compte, basculer la réponse sur « oui, identifiant et autre
   moyen d'authentification » (adresse e-mail et code à usage unique) : la page et la demande dans l'appli sont alors
   déjà en place.

À prévoir côté Elixir : la suppression effective reste une procédure manuelle. Retirer l'adresse e-mail de la fiche
cliente ne suffit pas à fermer l'accès, et tant qu'elle y reste, la synchronisation recrée le compte. Il faut donc
retirer l'adresse de la fiche cliente, retirer le compte du site et retirer le compte de connexion, puis effacer les
données listées ci-dessus. L'e-mail reçu par l'équipe rappelle ces gestes, en sept lignes.

Décidé par la présidente le 22/12/2026 : la procédure interne de traitement des demandes de suppression de compte
sera écrite par l'équipe qualité de la société. Un e-mail lui est préparé (brouillon) à pharmacien@elixirpharma.fr,
la boîte où arrivent aussi les demandes. La procédure n'est pas encore écrite : elle doit l'être avant la mise en
ligne.

[À COMPLÉTER PAR ELIXIR : procédure interne écrite par l'équipe qualité — qui traite la demande, dans quel délai, où
la trace est gardée.]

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
est donc pas soumis, d'après ce texte. La présidente a confirmé le 22/12/2026 que le compte est de ce type (§ 3.3).
À constater à l'écran, maintenant que le compte est ouvert : si la Play Console
réclame une « demande d'accès à la production », c'est que le test est exigé.

Recommandé de toute façon : test interne avec l'équipe, puis test fermé avec quelques pharmacies pilotes. Le test
fermé oblige à avoir rempli toute la rubrique « Contenu de l'application », déclaration de santé comprise.

### 3.3 Vérification du développeur

| Sujet | Ce qu'il faut faire |
|---|---|
| Compte « Organisation » | La présidente a indiqué le 22/12/2026 que le compte Google est déjà ouvert. Un compte « Organisation » demande : un numéro D-U-N-S valide (l'obtenir peut prendre jusqu'à 30 jours), une dénomination et une adresse identiques au Kbis, le site web de la société, un téléphone et un e-mail vérifiés par code. Décidé par la présidente le 22/12/2026 : elle confirme que le compte Google Play est au nom de la société, de type « Organisation ». Ce type n'a pas été lu à l'écran par le rédacteur. [À VALIDER PAR ELIXIR : la vérification d'identité de Google est terminée.] |
| Vérification des développeurs Android | En vigueur depuis le 30/09/2026 dans quatre pays (Brésil, Indonésie, Singapour, Thaïlande), étendue au reste du monde en 2027. Pour un compte Play Console déjà vérifié, Google enregistre l'appli automatiquement dans la quasi-totalité des cas. Rien à faire de plus, sinon contrôler sur la page d'accueil de la Play Console que l'appli est bien enregistrée. |
| Signature | L'appli est envoyée au format demandé par Google et signée par Google Play ; la clé d'envoi reste chez Elixir, hors du dépôt. À constater à l'écran. |

**Le compte Apple n'est pas dans la même situation (rappel ; côté Google, rien ne change).** Réponse de la présidente
du 22/12/2026 : le compte développeur Apple n'est pas celui de la société. C'est le compte Apple du prestataire
technique de la société. Seconde réponse, le 22/12/2026 au soir : ce compte est aujourd'hui de type Individuel (une
personne).

Décidé par la présidente le 22/12/2026 : ne pas ouvrir de nouveau compte Apple ; faire convertir le compte du
prestataire en compte Organisation, au nom de la société PHICO SAS. Pour la demande à Apple, PHICO utilisera le nom
de domaine expepharma.com et une adresse e-mail sur ce domaine.

PHICO SAS est une société distincte d'ELIXIR PHARMA. D'après un rapport d'identité de société fourni par la
présidente : le prestataire en est l'un des associés ; la présidente d'ELIXIR PHARMA en est la présidente ; son activité déclarée est le conseil de gestion. PHICO a déjà un numéro D-U-N-S
(D-U-N-S existant, à ranger dans le coffre ; il ne s'écrit pas dans ce dépôt public). Ce n'est pas le numéro
D-U-N-S d'ELIXIR PHARMA demandé au § 1.5 pour le compte Google.

Ce que dit Apple de la conversion (site d'Apple lu le 22/12/2026, repris par résumé ; libellé exact : page « mise à
jour des informations du compte » de l'aide développeur d'Apple) :

- La conversion d'un compte Individuel en compte Organisation se demande à Apple par un formulaire. Ce n'est pas un
  bouton. Apple n'annonce aucun délai.
- Le demandeur doit être fondateur ou cofondateur de l'organisation et fournir son numéro D-U-N-S. Apple peut
  demander des justificatifs.
- Les conditions d'un compte Organisation s'appliquent : une entité juridique, le pouvoir d'engager la société, une
  adresse e-mail de travail sur le nom de domaine de l'organisation, un site public rattaché à l'organisation.
- Non trouvé chez Apple : ce que deviennent l'identifiant d'équipe, les clés et les certificats après la conversion ;
  si le compte reste attaché à l'identifiant personnel du titulaire. Pour un compte Organisation, le rôle de
  titulaire peut être transmis à une autre personne habilitée ; ce n'est pas confirmé pour un compte converti.

Ce que cela change pour l'iPhone (règles de relecture d'Apple relues par résumé le 22/12/2026 ; libellé exact : page
des règles de relecture d'Apple, dont l'adresse est au § 7 de la présente fiche) :

- **Le nom affiché : deux noms selon le téléphone.** Apple affiche comme vendeur de l'appli le nom du titulaire du
  compte : la raison sociale pour un compte Organisation. Après la conversion, le vendeur affiché sur l'App Store
  sera « PHICO » (raison sociale de la fiche D-U-N-S), pas ELIXIR PHARMA. Sur Google Play, ce sera ELIXIR PHARMA SAS.
- **Le risque de refus.** Règle 5.1.1(ix) d'Apple : une appli qui rend un service dans un domaine très réglementé (la
  santé en fait partie) doit être soumise par l'entité juridique qui rend le service, et non par un développeur
  individuel. Règle 5.2.1 : l'appli est soumise par la personne ou l'entité qui détient les droits, ou qui les a
  reçus en licence. Avec un compte Organisation au nom de PHICO, le risque de refus diminue par rapport à un compte
  Individuel, mais il demeure : l'autorisation de grossiste-répartiteur est celle d'ELIXIR PHARMA, pas celle de
  PHICO.
- **La parade prévue.** Une lettre signée d'ELIXIR PHARMA autorisant PHICO SAS à publier l'appli en son nom, jointe
  aux pièces de relecture avec le justificatif d'autorisation ; et une phrase dans les notes de relecture d'Apple,
  en anglais, pour dire qui soumet l'appli. Ces notes sont presque pleines (il reste 52 octets sur 4 000) : elles
  ne sont pas modifiées à ce jour. Tout cela se règle dans `fiche-app-store.md`, pas dans la Play Console.
  [À COMPLÉTER PAR ELIXIR : la lettre signée d'ELIXIR PHARMA autorisant PHICO SAS ; et, dans les notes de relecture
  d'Apple, la phrase anglaise qui dit qui soumet l'appli, à écrire en libérant de la place.]
- **À vérifier avant la demande de conversion.**
  - [À COMPLÉTER PAR ELIXIR : les mentions légales du site expepharma.com nomment-elles PHICO SAS, avec le même nom
    et la même adresse que la fiche D-U-N-S ? Non vérifié : le site ne se lit pas sans navigateur.]
  - [À COMPLÉTER PAR ELIXIR : la qualité de fondateur ou de cofondateur du demandeur. Les statuts de PHICO
    trancheront ; la présidente de PHICO peut confirmer ou signer.]
  - [À COMPLÉTER PAR ELIXIR : le site, l'e-mail et le téléphone sont absents de la fiche D-U-N-S de PHICO ; les y
    faire ajouter si possible.]
- **L'ordre.** La conversion d'abord. La clé de notification Apple (.p8), l'identifiant d'équipe et la signature se
  créent après la conversion : c'est une prudence, leur sort après une conversion n'étant pas documenté. Le statut
  de commerçant, la fiche de l'appli et le contrat avec Apple seront au nom de PHICO.
- **Les textes légaux ne changent pas.** L'éditeur du service reste ELIXIR PHARMA. PHICO SAS n'apparaît que comme
  compte de publication chez Apple. Les fiches et les textes à coller de Google Play restent au nom d'ELIXIR PHARMA.
  [À VALIDER PAR ELIXIR : la politique de confidentialité et la fiche App Store doivent-elles mentionner PHICO SAS,
  le nom du vendeur affiché sur l'App Store étant différent de celui de l'éditeur ?]
- **Si Apple refuse la conversion.** Repli : ouvrir un compte Organisation neuf, au nom de PHICO ou au nom d'ELIXIR
  PHARMA. L'équipe technique recommande ELIXIR PHARMA du point de vue de la règle 5.1.1(ix) ; la présidente ne l'a
  pas retenu.
- **Le calendrier.** Le chemin critique devient la conversion du compte Apple, de délai inconnu. Côté Google, rien
  ne change.

Le détail est à lire dans `fiche-app-store.md` et `demarches-et-calendrier.md`. Aucune réponse de la présente fiche
n'en dépend : le compte Google Play reste celui de la société.

### 3.4 Exigences techniques datées

| Date | Exigence | État |
|---|---|---|
| Dès le premier envoi ; blocage au 01/02/2027 | Toute appli qui vise Android 15 ou plus récent doit fonctionner sur les téléphones à pages mémoire de 16 Ko. À partir du 01/02/2027, une mise à jour qui ne le fait pas ne peut plus être publiée. | L'appli vise le niveau 37 : la règle la concerne dès maintenant. Elle embarque du code compilé (lecteur de code-barres, appareil photo). Sur le fichier d'essai du 22/12/2026 (8 h 20), les cinq bibliothèques compilées pour téléphones 64 bits sont alignées sur 16 Ko. À refaire sur le fichier de publication avant le premier envoi, et à essayer sur un appareil ou un simulateur à pages de 16 Ko. |
| 15/02/2027 | Seuils de consommation de mémoire ; seuils d'optimisation du code pour les applis que Google y soumet. | À suivre dans la Play Console dès le pilote. |
| Avril 2027 (jour non publié) | Toute appli avec connexion doit rétablir la session sans nouvelle saisie sur un nouveau téléphone (« Zero-Tap Sign-In »). Google prévoit des dispenses pour certains secteurs réglementés, qu'il applique lui-même : ne pas compter dessus. | Non couvert par la première version : lot 9 de la conception, à livrer mi-mars 2027. |

### 3.5 Règle sur les applis qui affichent un site

Google interdit seulement d'afficher un site « sans l'autorisation de son propriétaire ». Le site de commande
appartient à Elixir, mais son adresse n'est pas sur le nom de domaine de la société : garder de quoi prouver, sur
demande, qu'Elixir en est bien l'exploitant ([À COMPLÉTER PAR ELIXIR : pièce justificative]). La politique de
confidentialité, servie à cette même adresse, nomme ELIXIR PHARMA comme éditeur : c'est un premier élément. L'adresse
affichée par l'appli est figée à la publication : à confirmer avant le premier envoi.

### 3.6 Statut de commerçant (droit européen)

| Règle | À faire |
|---|---|
| Un compte neuf déclare son statut dès sa création. | Déclarer « commerçant ». Le compte étant déjà ouvert, contrôler dans la Play Console que la déclaration a été faite ; sinon la faire sans attendre. `demarches-et-calendrier.md` relève, pour les comptes existants, une date limite au 01/02/2027 (page de Google lue le 22/12/2026, à revérifier). [À VALIDER PAR ELIXIR : statut déclaré à l'ouverture du compte.] |
| Un commerçant se voit demander, pour chaque appli, un lien vers ses conditions d'utilisation (« terms of service ») ; il certifie aussi ne proposer que des produits et services conformes au droit applicable. | [À COMPLÉTER PAR ELIXIR : adresse publique des conditions générales] |
| À partir du 01/03/2027, les coordonnées, le numéro D-U-N-S et ce lien (s'il est fourni) sont affichés publiquement. | Vérifier que l'e-mail et le téléphone déclarés sont ceux que la société veut voir publiés. |

---

## 4. Éléments graphiques

Règle de contenu commune à tous les visuels : **aucun médicament, aucun nom de laboratoire, aucun dispositif médical,
aucun vrai produit, aucun prix réel ni remise réelle**. Pas de mention de classement, de prix ou de promotion
(« n° 1 », « meilleur », « gratuit », « nouveau », « remise »). Validation écrite du pharmacien responsable avant
l'envoi.

Les captures se font avec le catalogue du compte de relecture, tel qu'il est écrit dans le code
(`elixir-commande/src/demo/jeu.js`) : l'officine « Pharmacie de démonstration », une seule marque inventée,
« Exemple & Cie », et 40 produits inventés rangés en cinq rayons de huit : « Atelier toilette » (le seul à paliers de
quantité), « Carnet du visage », « Coin des petits », « Rituel du sourire », « Objets du quotidien ». Avec ce
catalogue, le bandeau « Compte de relecture — aucune commande n'est transmise » reste affiché : il sera visible sur
les captures. [À VALIDER PAR ELIXIR : captures montrant ce bandeau.]

Le détail des visuels (titres, textes de remplacement, pas à pas) est dans `captures-et-visuels.md`, qui fait foi.
Aucune capture, aucune bannière et aucune icône de fiche n'est produite à ce jour.

| Élément | Exigé ? | Dimensions et format | État |
|---|---|---|---|
| Icône | Oui | 512 × 512 px, PNG 32 bits avec couche alpha, 1 024 Ko au plus | À exporter depuis le dessin de l'icône de l'appli (`elixir-appli/visuels/icone.svg`), pour que la fiche et le téléphone montrent la même icône. Le fichier de 512 × 512 px du site (`elixir-commande/public/icones/elixir-512.png`) est l'icône du site : ne pas le reprendre sans comparer. À contrôler à l'aperçu de la Play Console. |
| Bannière de présentation | Oui | 1 024 × 500 px, JPEG ou PNG 24 bits sans couche alpha | À créer. Logo et une phrase institutionnelle, sans produit. Phrase proposée dans `captures-et-visuels.md` : « La commande en ligne des pharmacies clientes » (44 caractères). [À VALIDER PAR ELIXIR : cette phrase.] |
| Captures d'écran pour téléphone | Oui, 2 au moins, 8 au plus | JPEG ou PNG 24 bits sans couche alpha ; chaque côté entre 320 et 3 840 px ; format 9:16 (portrait) ; 8 Mo au plus par image. Recommandé : 1 080 × 1 920 px, et au moins 4 captures de cette taille, que Google demande pour ses mises en avant. | À produire depuis l'appli Android, avec le compte de relecture. |
| Captures pour tablette 7 pouces et 10 pouces | Non | Si elles sont fournies : 9:16 ou 16:9, chaque côté entre 1 080 et 7 680 px, d'après la page lue (qui en recommande au moins 4). À constater à l'écran. | Facultatif. La première version vise les téléphones. Rien dans la coquille n'écarte les tablettes : si Elixir veut s'en tenir aux téléphones, l'exclusion se règle dans la Play Console (à constater à l'écran). |
| Vidéo de présentation | Non | Lien YouTube | Aucune prévue. |

Captures prévues : huit images en portrait, les mêmes écrans que pour l'App Store, une phrase courte en français
au-dessus de chacune. Ordre et titres : `captures-et-visuels.md`.

1. L'accueil.
2. La recherche.
3. Le lecteur de code-barres : le bouton rond à icône de la barre de recherche (il ne porte pas le mot « Scanner »),
   puis le produit retrouvé.
4. Un rayon à paliers de quantité : « Atelier toilette ».
5. Le panier.
6. « Mes commandes » et un bon de livraison. Le compte de relecture n'a pas de facture : seul le bouton « Bons de
   livraison » s'affiche, et le document porte le filigrane « SPÉCIMEN ».
7. Le réglage des notifications.
8. Favoris, retours en stock, produits à renouveler.

L'écran de connexion n'est pas retenu : il ne montre rien de l'appli.

---

## 5. Ce que la présidente doit valider ou compléter

Retiré de cette liste, parce que tranché ou fait depuis la première version de la fiche : l'accord sur le compte de
relecture (donné le 22/12/2026), son adresse (écrite dans le code), le remplacement du formulaire « Devenez client »
par des coordonnées dans l'appli, l'écriture des deux pages publiques et de la demande de suppression, l'alerte
d'offres désactivée au départ, le choix de la bibliothèque de lecture de codes-barres.

**À compléter (informations que seule la société détient)**

1. Numéro D-U-N-S, et nom exact affiché sur le compte développeur (§ 1.5, § 3.3).
2. Adresse publique des conditions générales, seule page encore absente (§ 0, § 3.6).
3. Existence d'un délégué à la protection des données, à ajouter à la politique s'il y en a un (§ 2.1).
4. Code à 6 chiffres du compte de relecture, saisi dans la Play Console seulement ; et les quatre réglages à poser
   chez l'hébergeur pour ouvrir ce compte (§ 0, § 2.2).
5. Planche imprimable des trois codes d'exemple et son lien public : elle n'existe pas encore (§ 2.2).
6. Procédure interne écrite de suppression d'un compte (§ 2.10). Décidé par la présidente le 22/12/2026 : l'équipe
   qualité l'écrit ; un e-mail lui est préparé (brouillon) à pharmacien@elixirpharma.fr. Elle reste à écrire avant la
   mise en ligne.
7. Contrats signés avec les prestataires, qui confirment qu'ils travaillent pour le compte d'Elixir (§ 2.6).
8. Copie de l'autorisation de l'établissement, à tenir prête en cas de refus (§ 2.7), et pièce prouvant qu'Elixir
   exploite le site affiché par l'appli (§ 3.5).

**À valider ou à décider**

9. Mise en production du site avec les lots 7 et 8 : décision de la présidente seule. Sans elle, ni les deux pages,
   ni le compte de relecture, ni le panneau « Mon compte » n'existent pour Google (§ 0).
10. Texte des deux pages publiques avant leur mise en ligne, et les trois adresses proposées : politique de
    confidentialité, suppression de compte, site web (§ 1.5, § 2.1, § 2.10). Décidé par la présidente le 22/12/2026 :
    cinq points de ces textes sont validés — le délai de 30 jours pour confirmer une suppression de compte, les
    durées de conservation, la liste des prestataires et leurs pays, le numéro d'autorisation 2024_192_5, le contact
    pour les données personnelles. Le reste des deux textes et les trois adresses restent à valider.
11. Compte Google (§ 3.3, § 3.6). Décidé par la présidente le 22/12/2026 : elle confirme qu'il est au nom de la
    société, de type « Organisation ». Restent à valider : la vérification d'identité et le statut de commerçant.
12. Phrase sur le statut de la société, en français (§ 1.4) et en anglais (§ 2.2) : validation du libellé par le
    pharmacien responsable. Décidé par la présidente le 22/12/2026 : le numéro d'autorisation 2024_192_5 est validé.
13. Nom « Elixir Pharma », brève description et description complète ; validation écrite du pharmacien responsable sur
    les textes et les captures (§ 1, § 4).
14. Catégorie « Professionnel », identique à celle de l'App Store (§ 1.1).
15. Liste des 40 produits inventés du compte de relecture : validation par le pharmacien responsable déclarée faite
    le 22/12/2026 (réponse de la présidente, lecture de l'équipe technique) ; la trace écrite et datée reste à
    joindre au dossier. Reste à valider : la phrase anglaise qui explique l'absence de médicaments (§ 2.2).
16. Ordonnances jointes en justificatif : déclarées ou non comme informations de santé, la même réponse pour les deux
    boutiques ; envoi au laboratoire « partagé » ou non — décision écrite du pharmacien responsable et du référent à
    la protection des données (§ 2.6).
17. Déclaration « aucune fonction de santé », et solution de repli (§ 2.7).
18. Mention « réservé aux pharmacies d'officine clientes » à ajouter ou non à l'écran de connexion (§ 2.7).
19. Réponse « non » aux questions sur l'alcool et le tabac du questionnaire de classification (§ 2.4).
20. Option de restriction d'accès des mineurs : à valider (§ 2.5). Décidé par la présidente le 22/12/2026 : public
    « 18 ans et plus » des deux côtés. Côté Apple, le questionnaire donne 13 ans et plus et la société relève
    elle-même la classification à 18 ans et plus.
21. Réponse « non » sur la création de compte, et réponse « oui » sur la suppression de données sans supprimer le
    compte (§ 2.10).
22. Quatre points du § 2.6 : offres par e-mail à l'adresse du compte, usage du profil d'achat, images hébergées par
    des tiers, et les trois finalités ajoutées pour dire la même chose que la fiche App Store.
23. Tablettes : proposer ou non l'appli aux tablettes Android, ce qui décide des captures pour tablette et d'une
    éventuelle exclusion à régler dans la Play Console (§ 4).
24. E-mail et téléphone publiés : confirmer que ce sont ceux que la société veut voir affichés durablement (§ 1.5,
    § 3.6).
25. Visuels : phrase de la bannière, et captures montrant le bandeau du compte de relecture (§ 4).
26. Compte Apple, pour mémoire (il ne se règle pas dans la Play Console). Décidé par la présidente le 22/12/2026 :
    faire convertir le compte du prestataire, aujourd'hui de type Individuel, en compte Organisation au nom de la
    société PHICO SAS ; ne pas ouvrir de nouveau compte. La conversion n'est pas demandée à ce jour, et Apple peut
    la refuser. Restent ouverts (§ 3.3) : les trois vérifications avant
    la demande (mentions légales du site expepharma.com, qualité de fondateur ou cofondateur du demandeur, fiche
    D-U-N-S à compléter), la lettre d'ELIXIR PHARMA autorisant PHICO SAS, la phrase à ajouter aux notes de
    relecture d'Apple, et la mention ou non de PHICO SAS dans la politique de confidentialité et sur la fiche
    App Store. Conséquence, si la conversion aboutit : le vendeur affiché sera « PHICO » sur l'App Store et
    ELIXIR PHARMA SAS sur Google Play.

---

## 6. Ce qui n'a pas pu être vérifié

- Les libellés exacts de la Play Console (questionnaire de classification, questions sur la création et la suppression
  de compte, liste des rubriques de « Contenu de l'application », liste des tags), et la longueur admise pour le champ
  « Autres instructions » : ils ne se lisent qu'avec un compte.
- Le compte Google : la présidente a indiqué qu'il est ouvert, puis confirmé le 22/12/2026 au soir qu'il est au nom
  de la société, de type « Organisation ». Ce type n'a pas été lu à l'écran. La vérification d'identité et le statut
  de commerçant ne sont pas établis.
- Le compte Apple : c'est celui du prestataire technique, pas celui de la société ; il est de type Individuel, et
  la présidente a décidé de le faire convertir en compte Organisation au nom de PHICO SAS (réponses du 22/12/2026,
  § 3.3). Ce
  type n'a pas été lu à l'écran. La conversion n'est pas demandée à ce jour ; son délai n'est pas connu, et Apple
  peut la refuser. Ne sont pas vérifiés : les mentions légales du site expepharma.com, la qualité de fondateur ou
  de cofondateur du demandeur, le contenu de la fiche D-U-N-S de PHICO (le rapport d'identité fourni par la
  présidente n'a pas été recoupé avec une autre source). Non trouvé chez Apple : le sort de l'identifiant d'équipe,
  des clés et des certificats après une conversion. Les règles d'Apple et sa page sur la conversion, citées au
  § 3.3, ont été lues par résumé le 22/12/2026, pas mot à mot.
- L'envoi des e-mails du site en production (dont l'accusé de réception et l'e-mail à l'équipe du § 2.10) :
  pas vérifié. Décidé par la présidente le 22/12/2026 : il sera vérifié ; la clé d'envoi doit être posée chez
  l'hébergeur. La vérification reste à faire.
- Le fichier de publication : la liste des autorisations, l'absence d'identifiant publicitaire et l'interdiction des
  échanges non chiffrés ont été lues dans un fichier d'essai compilé le 22/12/2026 (relu à 8 h 20), pas dans le fichier
  signé qui sera envoyé à Google. Le respect des pages mémoire de 16 Ko a été contrôlé sur ce seul fichier d'essai,
  sans essai sur appareil.
- Le fonctionnement réel sur un téléphone : rien n'a été essayé, ni sur un vrai téléphone ni sur le téléphone Android
  simulé. Lecteur de code-barres, documents, notifications, compte de relecture, panneau « Mon compte » et demande de
  suppression sont décrits d'après le code.
- Le lot 8 (pages publiques, panneau « Mon compte », demande de suppression) n'est pas encore enregistré dans
  l'historique du dépôt. Les libellés du § 2.2 et du § 2.10 ont été relus dans le code le 22/12/2026, après les
  corrections de la revue contradictoire ; ils restent à relire dans l'appli avant l'envoi. Un reste connu, non
  corrigé au second recontrôle du 22/12/2026 au soir : un renouvellement de session déjà parti peut réécrire les
  jetons juste après la déconnexion.
- Les deux pages publiques ne sont pas en ligne : leur affichage n'a pas pu être constaté. Comme tout le site, elles
  demandent aux moteurs de recherche de ne pas les référencer ; elles restent lisibles par tous. À constater que la
  Play Console les accepte ainsi.
- L'ouverture du compte de relecture depuis l'étranger : aucun filtre par pays dans le code, aucun essai.
- Les réglages posés chez l'hébergeur (compte de relecture, notifications) : non consultés.
- Le fait que Firebase ne transmet rien à Google avant l'activation des notifications : réglage lu dans le code, pas
  confirmé par un essai réseau.
- La bibliothèque de lecture de codes-barres : le code demande celle de Google ; non constaté sur le fichier de
  publication ni sur un téléphone.
- Le calendrier mondial de la vérification des développeurs Android en 2027 (dates précises par boutique) : seule
  l'échéance du 30/09/2026 et l'extension « en 2027 » ont été lues sur la page officielle.
- La dispense de test fermé pour un compte « Organisation » : déduite du silence de la page, qui ne vise que les
  comptes personnels.
- La catégorie de repli de la déclaration de santé : aucune de celles que Google décrit ne correspond à une commande
  entre professionnels ; le choix se fera avec Google, s'il conteste.
- La dispense de déclaration de santé pour le test interne : déduite du silence de la page.
- La façon d'écarter les tablettes dans la Play Console, si Elixir le souhaite.
- La cohérence avec `fiche-app-store.md`, comparée à la relecture du 22/12/2026 au soir sur : la catégorie, le compte
  de relecture et son parcours, les adresses des deux pages, les données déclarées et leurs finalités. Un écart
  reste, signalé dans le texte : la ligne « Santé » (§ 2.6). L'âge affiché est tranché depuis (§ 2.5 ; § 5,
  point 20) : 18 ans et plus des deux côtés, à contrôler dans la fiche App Store une fois la décision reportée.
  S'ajoute un écart qui tient aux comptes, et qui restera après la conversion décidée le 22/12/2026 : le vendeur
  affiché est ELIXIR PHARMA SAS sur Google Play, et sera « PHICO » sur l'App Store si la conversion aboutit (§ 3.3). La fiche
  App Store était elle-même en cours de relecture ce soir-là : à recomparer avant l'envoi, en particulier la durée
  du blocage après 10 codes faux (15 minutes au plus, § 2.2), les lignes sur la politique de confidentialité et sur
  la suppression de compte des notes de relecture (§ 2.2, reprises après les corrections du lot 8) et les finalités
  du § 2.6.
- La règle de proportion des captures d'écran : la page lue indique que le grand côté ne dépasse pas 2,3 fois le
  petit ; le format recommandé ici (1 080 × 1 920 px) respecte cette règle et l'ancienne (2 fois).
- Les contrats des prestataires, dont dépend la qualification « prestataire » plutôt que « partage ».
- Les pages officielles de Google : lues le 22/12/2026 au matin, pas relues pour cette mise à jour.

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
| Règles de relecture d'Apple, 5.1.1(ix) et 5.2.1, pour le rappel du § 3.3 (relues par résumé le 22/12/2026, pas mot à mot) | https://developer.apple.com/app-store/review/guidelines/ |
| Conversion d'un compte Apple Individuel en compte Organisation, pour le rappel du § 3.3 (lue par résumé le 22/12/2026) | Aide développeur d'Apple, page « mise à jour des informations du compte ». Adresse non reportée dans cette fiche ; au 22/12/2026 au soir, `demarches-et-calendrier.md` et `fiche-app-store.md` ne la portent pas encore : à y reporter, puis ici, avant l'envoi |

Sources internes : `elixir-commande/docs/appli-stores.md` ; `elixir-commande/docs/compte-demonstration.md`, qui
remplace sa section 10 e pour le compte de relecture ; les deux textes de `elixir-commande/legal/` ; les six critiques
du 22/12/2026 ; le code du site (`elixir-commande/`) et de la coquille (`elixir-appli/`), relu le 22/12/2026 au soir.
