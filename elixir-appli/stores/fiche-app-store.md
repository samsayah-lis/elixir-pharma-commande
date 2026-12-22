# Fiche App Store — « Elixir Pharma » (iPhone)

> Fiche prête à recopier dans App Store Connect, pour l'identifiant `fr.elixirpharma.commande`.
> Rédigée le 22/12/2026, mise à jour le 22/12/2026 au soir (compte de relecture, « Mon compte », pages légales). Rien n'est soumis : ce document prépare la soumission.
> Conception de référence : `elixir-commande/docs/appli-stores.md` (la section 10 prévaut) et, pour le compte de relecture, `elixir-commande/docs/compte-demonstration.md`.
> Dépôt public : ce fichier ne contient ni code d'accès, ni mot de passe, ni chiffre d'activité.
> Contre-vérifiée le 22/12/2026 sur le code et sur les pages d'Apple : les corrections sont reportées dans le texte, les réserves sont aux § 10 et 11.
> Réalignée le 22/12/2026 au soir sur le lot 8 tel qu'il est après les corrections de sa revue (demande de suppression, « Mon compte », écran de connexion, pages légales).
> Mise à jour le 22/12/2026 au soir, après les réponses de la présidente : classification relevée à 18 ans et plus, cinq points des textes légaux validés, procédure de suppression confiée à l'équipe qualité, compte Apple tenu par le prestataire technique et non par la société (§ 3).
> Mise à jour le 22/12/2026 en fin de soirée, après une nouvelle réponse de la présidente : le compte Apple du prestataire est de type Individuel ; sa conversion en compte Organisation, au nom de la société PHICO SAS, sera demandée à Apple, qui ne l'a pas encore acceptée (§ 3) ; la validation des 40 produits d'exemple par le pharmacien responsable est déclarée faite (lecture de sa réponse par l'équipe technique), sa trace écrite reste à joindre.

**Comment lire cette fiche**

- **[À COMPLÉTER PAR ELIXIR : …]** : une information que seule la société détient. Rien n'a été inventé à sa place.
- **[À VALIDER PAR ELIXIR : …]** : une proposition à confirmer par la présidente ou par le pharmacien responsable.
- **« Décidé par la présidente le 22/12/2026 »** et **« Validé par la présidente le 22/12/2026 »** : une réponse qu'elle a donnée ce soir-là. Elle est reportée telle quelle. Ce qu'elle ne tranche pas garde son marqueur.
- **« à revérifier le jour de la soumission »** : un point lu sur une page d'Apple le 22/12/2026, ou non lu, qui peut changer d'ici la soumission.
- Les textes à recopier sont dans des cadres gris. Le nombre de caractères est indiqué entre parenthèses, avec la limite d'Apple.

---

## 0. Avant de recopier : ce qui est écrit, et ce qui n'existe pas encore

Au 22/12/2026 au soir, tout ce que cette fiche annonce est écrit dans le code. Mais **rien n'est en ligne, et rien n'a été essayé sur un téléphone**. Apple peut rejeter une appli, ou la retirer, quand sa fiche annonce une fonction qu'elle n'offre pas (règle 2.3.1). **Chaque ligne ci-dessous doit être constatée sur l'appli finale avant la soumission.**

Deux états dans le tableau :

- **« Commité »** : enregistré dans l'historique de la branche `appli-stores` (commits 1a2be1f et de1397e). La branche n'est pas poussée.
- **« Écrit, non commité »** : le lot 8 du 22/12/2026, présent dans les fichiers de travail seulement.

### Ce qui est écrit

| Ce que la fiche annonce | État au 22/12/2026 au soir |
|---|---|
| Lecteur de code-barres et de Datamatrix | Commité. C'est un bouton rond à icône, sans mot, dans la barre de recherche et dans « Saisie de commande ». Le code lu remplit la recherche et les résultats s'affichent. |
| Factures et bons de livraison ouverts dans la visionneuse du téléphone | Commité. Le document peut être enregistré ou partagé. Les copies sont effacées à la déconnexion et à chaque démarrage de l'appli. |
| Notifications reçues par l'appli | Commité. Elles ne marcheront qu'une fois la clé de notifications d'Apple créée dans le compte Apple qui publie l'appli (le compte Apple du prestataire, une fois converti en compte Organisation au nom de PHICO SAS ; ce n'est pas un compte d'ELIXIR PHARMA : § 3) et les variables posées chez l'hébergeur (voir plus bas). |
| Offres désactivées par défaut dans l'appli | Commité. À l'activation, l'appli coche trois alertes sur quatre ; « Offres et nouveautés » s'active ensuite d'un interrupteur. |
| Demande d'accès sans quitter l'appli | Commité : dans l'appli, l'écran « Devenez client » ne montre qu'une adresse e-mail et un téléphone. Le formulaire en ligne ne reste que sur le site. Écrit, non commité : le bouton « Pas encore client ? Devenir client » sous « Continuer → », dès l'écran de connexion. Il ouvre ce même écran, alors titré « Devenir client ». |
| « Supprimer mon compte » dans « Mon compte » | Écrit, non commité. La pharmacie connectée coche une case, puis envoie sa demande ; l'équipe la reçoit par e-mail ; la pharmacie reçoit un accusé de réception avec un numéro, que l'écran affiche aussi. Dès que la demande est enregistrée, l'appareil est déconnecté, son panier le quitte au même instant et il ne reçoit plus de notifications ; le message reste à l'écran jusqu'à « Terminer » (ou la croix). **Aucune suppression automatique** : la suppression elle-même est faite à la main par l'équipe, et confirmée par e-mail au plus tard 30 jours après la demande. |
| Lien « Mentions légales et confidentialité » sur l'écran de connexion et dans « Mon compte » | Écrit, non commité. Dans l'appli, le lien de l'écran de connexion est à l'étape de l'adresse e-mail ; il n'est pas affiché à l'étape du code. Les deux pages publiques (confidentialité, suppression de compte) sont produites à la construction du site, à partir de deux textes rangés dans `elixir-commande/legal/`. |
| Compte de relecture pour Apple (code d'accès, catalogue inventé sans médicament, bandeau) | Commité. La demande de suppression d'exemple de ce compte est écrite, non commitée. |
| Appli « réservée aux pharmacies clientes » | L'écran de connexion barre l'entrée. Mais les adresses techniques qui servent le catalogue et les prix répondent encore sans connexion (conception, section 10 f : point « hors chantier, à décider »). **[À VALIDER PAR ELIXIR : laisser en l'état ou fermer, puisque la fiche et les notes disent que l'accès est réservé]** |
| Assistant conversationnel masqué dans l'appli | Commité. |
| Administration et CRM inaccessibles dans l'appli | Commité. |
| Écran hors connexion avec « Réessayer » | Commité, dans la coquille. |
| iPhone seul, texte d'usage de l'appareil photo en français, chiffrement déclaré « non » | Commité, dans le projet iPhone. |
| Manifeste de confidentialité de la coquille iPhone : neuf types de données, aucun suivi | Commité. Il dit la même chose que le § 8. |

### Ce qui n'existe pas encore

1. **La mise en ligne.** Le lot 8 doit d'abord être commité. La mise en production du site est décidée par la présidente seule. Tant qu'elle n'est pas faite, ni le compte de relecture, ni « Mon compte », ni les pages publiques n'existent pour Apple.
2. **Les deux pages publiques en ligne.** Les adresses du § 2 ne répondront qu'après la mise en production. Leurs textes sont rédigés. Cinq de leurs points sont validés par la présidente le 22/12/2026 ; le reste est à valider par Elixir (§ 2 et § 10).
3. **Les variables chez l'hébergeur du site**, posées à la main par Elixir, jamais dans le dépôt : `DEMO_OUVERT=1`, `DEMO_CODE_APPLE`, `DEMO_CODE_GOOGLE`, `DEMO_JETON_SECRET`, en plus des sept variables des notifications. Sans elles, le compte de relecture reste fermé et aucune notification ne part. **L'envoi d'e-mails du site en production reste à vérifier** : la clé d'envoi doit être posée chez l'hébergeur. La présidente a donné son accord à cette vérification le 22/12/2026 ; elle n'est pas faite. Sans cette clé, une demande de suppression de compte n'aboutit pas : l'équipe n'est pas prévenue, et l'écran dit que la demande n'a pas pu être enregistrée.
4. **La clé de notifications d'Apple** et le réglage du projet iPhone : le droit de notifications y est encore en mode « développement », et l'identifiant d'équipe Apple n'y figure pas. La clé se crée dans le compte Apple qui publie l'appli, et l'identifiant d'équipe (10 caractères) est celui de ce compte. Aujourd'hui, c'est le compte Apple du prestataire, de type Individuel : il est le seul à pouvoir créer cette clé (rôle de titulaire ou d'administrateur). Décidé par la présidente le 22/12/2026 : faire convertir ce compte en compte Organisation au nom de PHICO SAS (§ 3). La conversion se demande à Apple, qui peut la refuser. Elle passe d'abord : la clé, l'identifiant d'équipe et la signature se créent après elle, par prudence, car Apple ne dit pas ce qu'ils deviennent quand un compte est converti.
5. **Tout essai sur un vrai iPhone** : lecteur, notification d'essai, ouverture d'un PDF, autorisation de l'appareil photo, suppression de compte. Aucun n'a été fait.
6. **Les captures d'écran** : aucune n'a été produite.
7. **La planche des trois codes d'exemple** (PDF à joindre pour le relecteur) : elle n'existe pas. Les codes, eux, sont fixés (§ 4).
8. **La procédure de suppression effective d'un compte** : elle est manuelle, et n'est pas écrite. Décidé par la présidente le 22/12/2026 : elle sera écrite par l'équipe qualité de la société. Un e-mail lui est préparé, en brouillon, à pharmacien@elixirpharma.fr, qui est aussi la boîte où arrivent les demandes. Elle reste à écrire avant la mise en ligne.
9. **La validation écrite, par le pharmacien responsable, de la liste des 40 produits inventés** du compte de relecture : la trace écrite et datée n'est pas au dossier. Réponse de la présidente le 22/12/2026 : « Fiches validées par le pharmacien responsable ». Lecture retenue par l'équipe technique : la validation des 40 produits d'exemple par le pharmacien responsable est déclarée faite le 22/12/2026. La trace écrite et datée reste à joindre au dossier.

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
- **[À VALIDER PAR ELIXIR : la société a le droit d'afficher ces visuels (banque d'images des produits, accords avec les laboratoires)]**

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
| Publicité (*Advertising*) | **Non** | Apple vise la promotion payante dans l'appli. Les offres affichées sont celles du catalogue d'Elixir. **[À VALIDER PAR ELIXIR : aucun laboratoire ne paie pour être mis en avant dans l'appli ; sinon répondre Oui]** |
| Grossièretés ou humour vulgaire | Aucun | |
| Thèmes d'horreur ou de peur | Aucun | |
| Alcool, tabac, drogues : consommation ou références | Aucun | Apple vise ce qui montre ou évoque la consommation d'alcool, de tabac ou d'autres substances (ivresse, cigarette, prise de drogue). Un catalogue professionnel de produits n'en montre pas. |
| Rencontres et relations | Non | |
| **Informations médicales ou de traitement** (*Medical or Treatment Information*) | **Peu fréquent** | Apple vise un contenu qui pose un diagnostic ou qui guide un traitement. L'appli n'en donne pas : ni notice, ni posologie, ni conseil. Mais le catalogue nomme des médicaments, et certains intitulés de rubrique disent ce qu'ils traitent. « Peu fréquent » est la réponse prudente. « Fréquent » ne décrirait pas l'appli ; cette réponse la ferait passer à 16 ans et plus et obligerait à la déclaration de dispositif médical. Apple exige des réponses sincères (règle 2.3.6) : à revoir si l'appli affichait un jour des notices ou des conseils de traitement. **[À VALIDER PAR ELIXIR : réponse « Peu fréquent »]** |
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
| Catégories d'âge et relèvement (*Age Categories and Override*) | **Relèvement à 18 ans et plus** (*Override to Higher Age Rating*) | Décidé par la présidente le 22/12/2026 (voir sous le tableau). L'appli n'est pas faite pour les enfants. |

**Résultat du questionnaire : 13 ans et plus**, d'après le tableau d'Apple (« informations médicales peu fréquentes »). Avec « Aucun » à cette question, le résultat serait 4 ans et plus.

**Classification affichée : 18 ans et plus.** Décidé par la présidente le 22/12/2026 : 18 ans. Le questionnaire donne 13 ans et plus ; la société choisit de relever elle-même la classification à 18 ans et plus, par l'option de relèvement d'Apple (*Override to Higher Age Rating*). Dans App Store Connect : répondre au questionnaire comme ci-dessus, puis choisir 18 ans et plus dans cette option. Le libellé et l'emplacement exacts de l'option sont à lire à l'écran. Cette décision ne change aucune autre réponse du tableau : la réponse « Peu fréquent » reste à valider.

Déclaration « dispositif médical réglementé » : pour une appli distribuée dans l'Union européenne, au Royaume-Uni ou aux États-Unis, Apple ne la demande que si la catégorie est Médecine ou Forme et santé, ou si la réponse à la question « Informations médicales ou de traitement » est « Fréquent ». Avec les choix de cette fiche, elle n'est pas demandée. Si la question apparaît quand même, la réponse est **Non** : l'appli n'est pas un dispositif médical.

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
- **[À VALIDER PAR ELIXIR : texte relu par le pharmacien responsable, avec les captures d'écran, avant la soumission]**

### Mots-clés (100 au plus, séparés par des virgules, sans espace)

```
pharmacie,officine,pharmacien,commande,grossiste,parapharmacie,cip,stock,facture,livraison,scan
```
(95 caractères sur 100. Apple compte en octets : ce texte est sans accent, il pèse donc aussi 95 octets.)

Le nom de l'appli n'est pas répété, comme Apple le demande. Aucun nom de laboratoire, de médicament, d'autre appli ni d'autre société : Apple l'interdit dans les mots-clés. Chaque mot a plus de deux lettres, comme Apple l'exige.

### Adresses web

Adresses proposées. **[À VALIDER PAR ELIXIR : les quatre adresses ci-dessous]**

| Champ | Valeur |
|---|---|
| URL d'assistance (obligatoire) | `https://www.elixirpharma.fr/contact.html`. Apple exige de vraies coordonnées : vérifier que cette page donne bien l'adresse postale (53 rue des Fontenelles, 78920 Ecquevilly), l'e-mail (pharmacien@elixirpharma.fr) et le téléphone (01 86 04 39 95). La page n'a pas été relue pour cette fiche. |
| URL marketing (facultative) | `https://www.elixirpharma.fr`, ou laisser vide. |
| URL de la politique de confidentialité (obligatoire) | `https://elixir-commande.expepharma.com/confidentialite/`. Titre de la page : « Politique de confidentialité et mentions légales ». **Cette adresse ne répondra qu'après la mise en production du site** (§ 0) : ne pas soumettre avant. La page dit ce que l'appli recueille, pourquoi, combien de temps, à qui c'est transmis, et comment demander la suppression. |
| URL « choix de confidentialité » (facultative) | `https://elixir-commande.expepharma.com/supprimer-mon-compte/`, ou laisser vide. Même réserve : en ligne après la mise en production seulement. Apple dit seulement que cette adresse est facultative. |

Les deux pages de confidentialité sont sous le même nom de domaine que le site affiché par l'appli. Leur texte est dans `elixir-commande/legal/confidentialite.md` et `elixir-commande/legal/supprimer-mon-compte.md`.

Validés par la présidente le 22/12/2026, cinq points de ces deux textes, et eux seuls : le délai de 30 jours pour confirmer une suppression de compte ; les durées de conservation ; la liste des prestataires et leurs pays ; le numéro d'autorisation 2024_192_5 ; le contact pour les données personnelles. **[À VALIDER PAR ELIXIR : le reste de ces deux textes, avant la mise en ligne]**

### Mention de droits d'auteur

```
2026 ELIXIR PHARMA
```

Apple ajoute lui-même le signe ©. ELIXIR PHARMA est la dénomination portée par les mentions légales de www.elixirpharma.fr. L'année est celle où les droits sont nés : mettre 2027 si l'on préfère l'année de publication.

### Captures d'écran (rappel)

Captures iPhone seulement, puisque la première version ne vise pas l'iPad. Même règle que la description : aucun médicament, aucun nom de laboratoire, aucun prix réel. Elles se font avec le compte de relecture, dont le catalogue est inventé. Ce compte affiche en permanence le bandeau « Compte de relecture — aucune commande n'est transmise » : une capture prise avec lui le montre. Aucune capture n'est produite à ce jour ; le détail est dans `captures-et-visuels.md`.

---

## 3. Tarif, pays, statut de commerçant

| Champ | Valeur |
|---|---|
| Prix | Gratuit. Aucun achat intégré. |
| Pays de distribution | **France seule.** Les clientes sont des officines françaises. Limiter à la France évite les règles propres aux autres pays. **[À VALIDER PAR ELIXIR : France seule]** |
| Mode de distribution | Publique. Repli décidé d'avance : « non répertoriée » (voir § 7). |
| Statut de commerçant (règlement européen sur les services numériques) | À déclarer, dans le compte qui publie l'appli. Après la conversion décidée le 22/12/2026 (voir sous le tableau), si Apple l'accepte, ce compte sera au nom de PHICO SAS : le statut de commerçant sera donc déclaré au nom de PHICO, et non d'ELIXIR PHARMA. Pour une société, Apple affiche de lui-même l'adresse rattachée à son numéro D-U-N-S, et demande un téléphone et un e-mail à publier sur la fiche. PHICO a un D-U-N-S existant, à ranger dans le coffre : il ne s'écrit pas dans ce dépôt, qui est public. **[À COMPLÉTER PAR ELIXIR : vérifier l'adresse rattachée au D-U-N-S de PHICO, car c'est elle qu'Apple affichera]** **[À VALIDER PAR ELIXIR : le téléphone et l'e-mail à publier. La proposition faite avant cette décision était +33 1 86 04 39 95 et pharmacien@elixirpharma.fr, ceux d'ELIXIR PHARMA, déjà publics : à confirmer ou à remplacer, maintenant que le compte sera au nom de PHICO]** Point non relu sur la page d'Apple pour ce cas (un compte au nom d'une société, pour le service d'une autre) : à revérifier. |
| Mise en ligne après validation | **Manuelle**, pour choisir le jour de l'annonce aux pharmacies. **[À VALIDER PAR ELIXIR : mise en ligne manuelle]** |

**Compte développeur Apple : ce n'est pas celui de la société.** Précisé par la présidente le 22/12/2026 au soir : le compte Apple déjà ouvert est celui du prestataire technique de la société. Il est ouvert sous l'identifiant Apple personnel de ce prestataire ; cet identifiant ne s'écrit pas dans ce dépôt, qui est public. Dans cette fiche : « le compte Apple du prestataire ». Décidé par la présidente le 22/12/2026 : ce compte est aujourd'hui de type Individuel ; il n'est pas ouvert de nouveau compte ; ce compte est à faire convertir en compte Organisation, au nom de la société PHICO SAS. C'était la question ouverte n° 1. La conversion se demande à Apple : elle n'est ni demandée, ni acceptée à ce jour. Puis, une fois la conversion faite : **[À COMPLÉTER PAR ELIXIR : nom exact du vendeur affiché, identifiant d'équipe]**

**PHICO SAS** est une société distincte d'ELIXIR PHARMA. D'après le rapport d'identité de société fourni par la présidente : le prestataire en est l'un des associés ; la présidente d'ELIXIR PHARMA en est la présidente. Activité déclarée : conseil de gestion. PHICO a déjà un numéro D-U-N-S : D-U-N-S existant, à ranger dans le coffre. Pour la demande à Apple, PHICO utilisera le nom de domaine expepharma.com et une adresse e-mail sur ce domaine ; cette adresse ne s'écrit pas ici.

Ce que cela change. Ces points viennent des règles d'Apple, relues par résumé le 22/12/2026 ; le libellé exact est à lire sur la page des règles (§ 12).

- **Le nom du vendeur.** Apple affiche comme vendeur de l'appli le nom du titulaire du compte : le nom de la personne pour un compte Individuel, la raison sociale pour un compte Organisation. Après la conversion, le vendeur affiché sur l'App Store sera « PHICO », la raison sociale de sa fiche D-U-N-S, et non « ELIXIR PHARMA ». Sur Google Play, ce sera ELIXIR PHARMA SAS : les pharmacies verront donc deux noms, selon leur téléphone.
- **Le risque de refus.** Règle 5.1.1(ix) d'Apple : une appli qui rend un service dans un domaine très réglementé, dont la santé, doit être soumise par l'entité juridique qui rend le service, et non par un développeur individuel. Règle 5.2.1 : l'appli est soumise par la personne ou l'entité qui détient les droits, ou qui les a reçus en licence. Avec un compte Individuel, le risque de refus à la relecture est réel. Avec le compte converti en compte Organisation au nom de PHICO SAS, ce risque diminue, mais il demeure : l'autorisation de grossiste-répartiteur est celle d'ELIXIR PHARMA, et non celle de PHICO. Parade prévue : une lettre signée d'ELIXIR PHARMA, qui autorise PHICO SAS à publier l'appli en son nom, jointe aux pièces de relecture avec le justificatif d'autorisation (§ 4) ; et une phrase, dans les notes de relecture en anglais, qui dit qui soumet l'appli (elle reste à écrire : § 6).
- **Les clés et la signature.** L'identifiant d'équipe Apple (10 caractères), les clés de notification, la signature, la fiche de l'appli, le statut de commerçant et le contrat avec Apple seront au nom de PHICO, dans le compte converti. Aujourd'hui, le prestataire est le seul à pouvoir créer la clé des notifications (rôle de titulaire ou d'administrateur).

La voie décidée : la conversion du compte, au nom de PHICO SAS. Elle remplace les trois voies (a), (b) et (c) que cette fiche présentait avant la décision. Ce qui vient du site d'Apple a été lu le 22/12/2026, en partie par résumé : le libellé exact est à lire sur les pages d'Apple (§ 12).

- **Comment elle se demande.** La conversion d'un compte Individuel en compte Organisation se demande à Apple par un formulaire (page « mise à jour des informations du compte » de l'aide développeur d'Apple). Ce n'est pas un bouton. Apple n'annonce aucun délai.
- **Ce qu'Apple demande.** Apple écrit que le demandeur doit être fondateur ou cofondateur de l'organisation, et fournir son numéro D-U-N-S ; des justificatifs peuvent être demandés. Les conditions d'un compte Organisation s'appliquent : une entité juridique, le pouvoir d'engager la société, une adresse e-mail de travail sur le nom de domaine de l'organisation, un site public rattaché à l'organisation.
- **À vérifier avant la demande.**
  - **[À COMPLÉTER PAR ELIXIR : les mentions légales du site expepharma.com nomment-elles PHICO SAS, avec le même nom et la même adresse que sa fiche D-U-N-S ? Non vérifié : le site ne se lit pas sans navigateur]**
  - **[À COMPLÉTER PAR ELIXIR : le demandeur a-t-il la qualité de fondateur ou de cofondateur de PHICO SAS ? Les statuts trancheront ; la présidente de PHICO peut confirmer, ou signer la demande]**
  - **[À COMPLÉTER PAR ELIXIR : le site, l'e-mail et le téléphone sont absents de la fiche D-U-N-S de PHICO ; les y faire ajouter si possible]**
- **Ce qui n'a pas été trouvé chez Apple.** Ce que deviennent l'identifiant d'équipe, les clés et les certificats après la conversion ; et si le compte reste attaché à l'identifiant personnel de son titulaire. Pour un compte Organisation, le rôle de titulaire peut être transmis à une autre personne habilitée ; ce n'est pas confirmé pour un compte converti.
- **L'ordre.** La conversion d'abord. La clé de notification d'Apple (fichier .p8), l'identifiant d'équipe et la signature se créent après la conversion, par prudence, puisque leur sort n'est pas documenté. Le statut de commerçant, la fiche de l'appli et le contrat avec Apple seront au nom de PHICO.
- **Repli si Apple refuse la conversion.** Ouvrir un compte Organisation neuf, au nom de PHICO, ou au nom d'ELIXIR PHARMA ; ce second choix est recommandé par l'équipe technique du point de vue de la règle 5.1.1(ix), et n'a pas été retenu par la présidente.

Les textes légaux ne changent pas : l'éditeur du service reste ELIXIR PHARMA. PHICO SAS n'apparaît que comme compte de publication chez Apple. **[À VALIDER PAR ELIXIR : la politique de confidentialité et la fiche App Store doivent-elles mentionner PHICO SAS, puisque le nom du vendeur affiché sera différent de celui de l'éditeur ?]**

Calendrier : le chemin critique devient la conversion du compte, dont le délai est inconnu : Apple n'en annonce aucun. `demarches-et-calendrier.md` est à relire à la lumière de cette décision. Côté Google, rien ne change : le compte Google Play est bien au nom de la société, de type Organisation (réponse de la présidente le 22/12/2026).

---

## 4. Informations pour la relecture (non visibles du public)

| Champ | Valeur |
|---|---|
| Connexion requise | Oui. |
| Nom d'utilisateur | `apple@relecture.elixirpharma.fr`. Cette adresse est fixée dans le code. Elle n'a pas de boîte aux lettres : aucun e-mail ne lui est envoyé. |
| Mot de passe | **[code à 6 chiffres remis à part — ne pas l'écrire ici]**. L'appli n'a pas de mot de passe : on met le code d'accès dans ce champ, et on le répète dans les notes. |
| Personne à contacter | **[À COMPLÉTER PAR ELIXIR : prénom, nom, e-mail]** |
| Téléphone | **[À COMPLÉTER PAR ELIXIR : téléphone de cette personne]**, au format international exigé par Apple (un numéro français s'écrit +33 suivi du numéro sans le premier zéro). Mieux vaut une personne qui puisse répondre en anglais : c'est un conseil, pas une règle écrite d'Apple. |
| Notes | Le texte anglais du § 6. Limite d'Apple : 4 000 octets. |

**Le code d'accès ne s'écrit jamais dans ce dépôt, qui est public.** Il est choisi par Elixir, posé à la main chez l'hébergeur du site, et saisi directement dans App Store Connect : dans le champ « Mot de passe » et dans les notes, à la place de la mention entre crochets.

**Ce qu'il faut savoir sur ce compte**

- Le code est permanent. Aucun e-mail n'est envoyé : le relecteur tape l'adresse, puis le code.
- Le compte ne s'ouvre que dans l'appli. Sur le site, la même adresse affiche : « Ce compte s'utilise dans l'application Elixir Pharma. »
- Dix codes faux bloquent la connexion, 15 minutes au plus (le quart d'heure court depuis le premier code faux). Aucun lien ne débloque : il faut attendre, puis retaper le même code.
- Le compte ne s'ouvre que si le site est en ligne et si les variables du § 0 sont posées. Porte fermée, l'écran affiche « Compte de relecture momentanément fermé. / Review account temporarily closed. »
- Apple peut rejeter la soumission si les identifiants ne fonctionnent plus au moment de la relecture : le compte doit donc rester ouvert tant que l'appli est publiée, et tout changement de code doit être reporté le jour même dans App Store Connect.
- Cette adresse est réservée à Apple. L'autre magasin d'applications a la sienne. Le compte ne garde aucun appareil chez Elixir : le panneau « Notifications » ne montre que le téléphone utilisé.

**Pièces à joindre**

1. L'autorisation de l'établissement, avec un résumé d'une page en anglais : autorisation d'établissement pharmaceutique n° 2024_192_5, délivrée par l'ANSM à ELIXIR PHARMA, grossiste-répartiteur pharmaceutique. **[À COMPLÉTER PAR ELIXIR : la copie de la décision et son résumé en anglais]** Apple demande aux secteurs réglementés de prouver qu'ils sont autorisés à exercer. Le titulaire de l'autorisation (ELIXIR PHARMA) et le titulaire du compte développeur (PHICO SAS, après la conversion décidée le 22/12/2026) ne seront pas la même société : c'est l'objet de la règle 5.1.1(ix) (§ 3). Joindre donc, avec ce justificatif, une lettre signée d'ELIXIR PHARMA qui autorise PHICO SAS à publier l'appli en son nom. **[À COMPLÉTER PAR ELIXIR : cette lettre, signée ; elle n'est pas écrite]**
2. Une planche (PDF) des trois codes d'exemple du compte de relecture. **Elle n'existe pas encore : à produire.** Sans elle, le relecteur ne peut pas essayer le lecteur avec l'appareil photo. Les trois codes :
   - code-barres `2000000000015` : Savon Nuage de papier ;
   - code-barres `2000000000114` : Gel pour le visage Ruban violet ;
   - DataMatrix `]d201020000000002131728123110DEMO` : Brosse à cheveux Petit pompon.
3. La version française des notes (§ 5), pour mémoire.
4. Si possible, une courte vidéo filmée sur un iPhone : un scan, puis une notification reçue.

---

## 5. Notes pour la relecture — version française

Version de référence pour Elixir. Elle dit la même chose que la version anglaise du § 6, qui est celle qui se colle dans App Store Connect.

```
1. QUI NOUS SOMMES, À QUI S'ADRESSE L'APPLI (3.2)
Elixir Pharma est un grossiste-répartiteur pharmaceutique français, autorisé par l'ANSM, l'agence française du médicament (autorisation n° 2024_192_5, jointe avec un résumé en anglais). L'appli est l'outil de commande de nos pharmacies clientes et de leurs équipes. Elle n'est pas destinée au public : aucune vente aux particuliers, aucun conseil médical.
Nous vérifions chaque officine avant d'ouvrir son compte ; l'appli ne permet pas d'en créer un. Toute pharmacie d'officine de France peut en faire la demande (« Pas encore client ? Devenir client » sur l'écran de connexion). L'appli sert toute une profession, et non le personnel d'une seule organisation : nous avons donc choisi la distribution publique. Si vous préférez la distribution non répertoriée, dites-le-nous : nous la demanderons.

2. COMPTE DE RELECTURE
Pas de mot de passe, aucun e-mail envoyé. Saisir l'adresse ci-dessous, toucher « Continuer », saisir le code à 6 chiffres dans « Code d'accès / Access code », toucher « Se connecter ».
E-mail : apple@relecture.elixirpharma.fr
Code d'accès : [code à 6 chiffres remis à part — ne pas l'écrire ici]
Le compte est permanent et ne s'ouvre que dans l'appli. 10 codes faux bloquent la connexion, 15 minutes au plus.
Un bandeau reste en haut de l'écran : « Compte de relecture — aucune commande n'est transmise ». L'officine, la marque et les 40 produits sont inventés : aucun médicament, aucun vrai produit, aucun vrai prix. L'envoi d'une commande affiche « Exemple enregistré » : rien n'est transmis, et la commande apparaît dans « Mes commandes » avec la mention « Commande d'exemple ». Les clientes ont les mêmes écrans, avec notre vrai catalogue, qui comprend des médicaments.
Masqués dans ce compte : les justificatifs demandés pour certains médicaments, les commandes groupées, les offres à péremption courte, la page des laboratoires, une aide au choix de la taille d'un fauteuil roulant, deux liens vers des outils extérieurs (étiquettes, catalogue PDF). Ils ont besoin de vrais produits, de vrais prix ou de données de clientes.

3. FONCTIONS NATIVES (4.2)
Un contenu web que nous hébergeons, dans une coquille native. Fonctions natives :
- Lecteur de code-barres : icône ronde (sans texte) dans la barre de recherche et dans « Saisie de commande ». Le code lu remplit la recherche ; les résultats s'affichent. Codes d'exemple (PDF joint, à afficher sur un autre écran) : 2000000000015, 2000000000114 et un DataMatrix. Une vraie boîte du commerce ne donne aucun résultat.
- Notifications : menu ☰ > « MON COMPTE » > « Notifications » > « Activer les notifications », autoriser, puis « Envoyer une notification de test ».
- Documents : icône en forme de bloc-notes dans l'en-tête (« Mes commandes ») > « Voir le détail » > « Bons de livraison » : un bon de livraison marqué « SPÉCIMEN » s'ouvre dans la visionneuse du téléphone (enregistrer, partager). Pas de facture dans ce compte.
- Écran hors connexion avec « Réessayer ».

4. AUCUN ACHAT INTÉGRÉ (3.1.3(e))
L'appli ne sert qu'à commander des biens physiques, livrés et facturés hors de l'appli. Ni paiement, ni abonnement, ni contenu numérique.

5. APPAREIL PHOTO
L'autorisation est demandée au premier usage, jamais au lancement ; l'appli fonctionne sans elle. Dans ce compte, l'appareil photo ne sert qu'au lecteur. Les clientes peuvent aussi photographier un justificatif (une ordonnance dont le pharmacien a masqué l'identité du patient).

6. NOTIFICATIONS (4.5.4)
Facultatives, jamais nécessaires pour commander. Quatre interrupteurs : retour en stock, commandes, informations de service, offres (désactivées par défaut).

7. SUPPRESSION DE COMPTE (5.1.1(v))
Menu ☰ > « MON COMPTE » > « Compte et confidentialité » > « Supprimer mon compte » : cocher la case, toucher « Envoyer ma demande de suppression ». Dans ce compte, c'est une demande d'exemple : l'écran affiche « Demande enregistrée », rien n'est envoyé ni supprimé ; touchez « Terminer » : vous êtes déconnecté et pouvez vous reconnecter. Pour les clientes, la demande arrive à notre équipe, un e-mail en accuse réception avec un numéro, et la suppression est confirmée par e-mail sous 30 jours ; les commandes, bons de livraison et factures sont conservés comme la loi l'exige. La politique de confidentialité (« Mentions légales et confidentialité ») est liée sur l'écran de connexion et dans « Mon compte ».

8. CONFIDENTIALITÉ, DIVERS
Ni publicité, ni suivi, ni outil d'analyse tiers. Essayée sur : [À COMPLÉTER PAR ELIXIR : appareils et versions d'iOS]. Services externes : Netlify (hébergement), Supabase (base de données, connexion), Resend et EmailJS (e-mails), service de notifications d'Apple (APNs).
```
(4 703 caractères, 4 861 octets. Recompté par commande le 22/12/2026, après relecture. Cette version n'est pas collée dans App Store Connect : la limite de 4 000 octets ne la concerne pas.)

---

## 6. Notes pour la relecture — version anglaise (à coller dans App Store Connect)

```
1. WHO WE ARE, WHO THE APP IS FOR (3.2)
Elixir Pharma is a French pharmaceutical wholesale distributor ("grossiste-répartiteur") authorised by the French medicines agency ANSM (authorisation no. 2024_192_5, attached with an English summary). The app is the ordering tool of our customer pharmacies and their staff. It is not for the public: no sale to consumers, no medical advice.
We check each pharmacy before opening its account; the app cannot create one. Any community pharmacy in France may apply ("Pas encore client ? Devenir client" on the sign-in screen). The app serves a whole profession, not the staff of one organisation, so we chose public distribution. If you prefer unlisted distribution, tell us: we will request it.

2. REVIEW ACCOUNT
No password, no e-mail sent. Enter the e-mail below, tap "Continuer", enter the 6-digit code in "Code d'accès / Access code", tap "Se connecter".
E-mail: apple@relecture.elixirpharma.fr
Access code: [code à 6 chiffres remis à part — ne pas l'écrire ici]
The account is permanent and works only in the app. 10 wrong codes block sign-in for up to 15 minutes.
A banner stays on top: "Compte de relecture — aucune commande n'est transmise" (review account, no order is sent). The pharmacy, the brand and the 40 products are invented: no medicine, no real product or price. Sending an order shows "Exemple enregistré": nothing is transmitted, and the order is listed in "Mes commandes" as "Commande d'exemple". Customers get the same screens with our real catalogue, which includes medicines.
Hidden here: supporting documents for some medicines, group orders, short-dated offers, the manufacturers page, a wheelchair sizing aid, two links to external tools (labels, PDF catalogue). They need real products, prices or customer data.

3. NATIVE FEATURES (4.2)
Web content hosted by us, in a native shell. Native features:
- Barcode scanner: round icon (no text) in the search bar and in "Saisie de commande". The code fills the search field; results appear. Sample codes (PDF attached, show them on another screen): 2000000000015, 2000000000114 and a DataMatrix. A real retail box gives no result.
- Push notifications: menu ☰ > "MON COMPTE" > "Notifications" > "Activer les notifications", allow, then "Envoyer une notification de test".
- Documents: clipboard icon in the header ("Mes commandes") > "Voir le détail" > "Bons de livraison": a delivery note marked "SPÉCIMEN" opens in the system viewer (save, share). No invoice here.
- Offline screen with "Réessayer".

4. NO IN-APP PURCHASE (3.1.3(e))
The app orders physical goods only, delivered and invoiced outside the app. No payment, subscription or digital content.

5. CAMERA
Permission is asked at first use, never at launch; the app works without it. Here it only serves the scanner. Customers can also photograph a supporting document (a prescription, patient identity masked by the pharmacist).

6. NOTIFICATIONS (4.5.4)
Optional, never needed to order. Four switches: back in stock, orders, service information, offers (off by default).

7. ACCOUNT DELETION (5.1.1(v))
Menu ☰ > "MON COMPTE" > "Compte et confidentialité" > "Supprimer mon compte": tick the box, tap "Envoyer ma demande de suppression". Here it is a sample request: the screen shows "Demande enregistrée", nothing is sent or deleted; tap "Terminer": you are signed out and can sign in again. For customers, the request goes to our team, is acknowledged by e-mail with a number, and deletion is confirmed by e-mail within 30 days; orders, delivery notes and invoices are kept as required by law. The privacy policy ("Mentions légales et confidentialité") is linked on the sign-in screen and in "Mon compte".

8. PRIVACY, OTHER
No advertising, no tracking, no analytics SDK. Tested on: [À COMPLÉTER PAR ELIXIR : appareils et versions d'iOS]. External services: Netlify (hosting), Supabase (database, sign-in), Resend and EmailJS (e-mail), APNs (push).
```
(3 925 caractères, 3 948 octets sur 4 000, les deux mentions entre crochets comprises. Recompté par commande le 22/12/2026, après relecture. Avec un code à 6 chiffres et deux appareils cités, le texte pèse environ 3 880 octets. Si App Store Connect comptait deux octets par retour à la ligne, le texte tel qu'il est écrit pèserait 3 980 octets : il passe encore, de 20 octets seulement.)

**Avant de coller ce texte**

- Remplacer la mention du code d'accès par le vrai code, dans App Store Connect seulement.
- Remplacer la mention « À COMPLÉTER PAR ELIXIR » par les appareils et les versions d'iOS réellement essayés.
- Si l'autorisation, son résumé en anglais ou la planche des codes ne sont pas joints : retirer « attached with an English summary » au point 1 et « PDF attached, » au point 3. Les deux codes-barres se tapent aussi dans la recherche.
- Recompter si l'on ajoute quoi que ce soit : la marge est de 52 octets, et de 20 seulement si les retours à la ligne comptent double.

**Ce que ces notes affirment et qu'il faut pouvoir tenir**

- « Nous » (*we*, *our*) : les notes parlent au nom d'ELIXIR PHARMA et ne disent pas qui soumet l'appli. Décidé par la présidente le 22/12/2026 : l'appli sera soumise depuis le compte Apple du prestataire, une fois converti en compte Organisation au nom de PHICO SAS (§ 3). Si Apple accepte cette conversion, le relecteur verra le vendeur « PHICO », qui n'est ni le nom des notes, ni celui de l'autorisation jointe. Il faut ajouter aux notes une phrase qui dit qui soumet : PHICO SAS publie l'appli au nom d'ELIXIR PHARMA, dont la lettre d'autorisation est jointe (§ 4). C'est un avis de rédaction, pas une règle d'Apple relue. **[À COMPLÉTER PAR ELIXIR : cette phrase reste à écrire, en anglais ; il ne reste que 52 octets sur 4 000, il faut donc libérer de la place en retirant autre chose, puis recompter]** Les notes du cadre ci-dessus n'ont pas été modifiées ; la version française du § 5 non plus, et elle devra dire la même chose.
- « Toute pharmacie d'officine de France peut en faire la demande » : c'est l'argument central face à la règle 3.2. **[À VALIDER PAR ELIXIR : est-ce exact, sans exception ?]**
- « Grossiste-répartiteur autorisé par l'ANSM, autorisation n° 2024_192_5 » : repris des mentions légales publiées sur www.elixirpharma.fr. Validé par la présidente le 22/12/2026 : le numéro d'autorisation 2024_192_5. Sa réponse ne dit pas que le numéro a été relu sur la décision de l'ANSM : la copie de cette décision reste à joindre (§ 4), et le numéro s'y relira à ce moment-là.
- « Jointe avec un résumé en anglais » et « PDF joint » : ces deux pièces n'existent pas encore (§ 4). Ces mots sont faux tant qu'elles ne sont pas produites et jointes. Si App Store Connect ne permet pas de joindre un fichier (§ 11), retirer ces mots et proposer d'envoyer les pièces sur demande.
- Tous les libellés entre guillemets ont été relus dans le code le 22/12/2026. Ceux du lot 8 (« Pas encore client ? Devenir client », « Compte et confidentialité », « Supprimer mon compte », « Envoyer ma demande de suppression », « Demande enregistrée », « Terminer », « Mentions légales et confidentialité ») ne sont pas encore commités : à relire sur l'appli finale. Ils ont été relus une seconde fois le 22/12/2026 au soir, dans le code tel qu'il est après les corrections du lot 8 : tous y sont. Trois précisions : le bouton « Envoyer ma demande de suppression » reste grisé tant que la case n'est pas cochée ; « Demande enregistrée » est suivi du numéro de la demande et, dans ce compte, d'une phrase en français et en anglais qui dit que rien n'a été envoyé ni supprimé ; dans l'appli, le lien « Mentions légales et confidentialité » de l'écran de connexion est à l'étape de l'adresse e-mail, pas à celle du code.
- « Mes commandes » : sur un téléphone, ce mot n'est pas écrit. C'est une icône de l'en-tête, en forme de bloc-notes ; le titre « Mes commandes » n'apparaît qu'une fois la fenêtre ouverte. La fenêtre s'ouvre sur l'onglet « Toutes mes commandes » : chaque commande y a un bouton « Voir le détail », qui montre « Bons de livraison ». La commande que le relecteur vient d'envoyer y porte la phrase « Commande d'exemple — enregistrée sur cet appareil, non transmise » ; la pastille « Exemple » est dans l'autre onglet, « Commandes en ligne ». À constater sur l'iPhone.
- « 15 minutes au plus » (*up to 15 minutes*) : le blocage dure jusqu'à la fin du quart d'heure ouvert par le premier code faux.
- « Un contenu web que nous hébergeons » (*web content hosted by us*) : le site est servi sous un nom de domaine qui n'est pas celui de la société. **[À VALIDER PAR ELIXIR : la société maîtrise ce nom de domaine, et sait le dire au relecteur s'il le demande]** Depuis la réponse de la présidente du 22/12/2026, ce même nom de domaine, expepharma.com, est celui que PHICO SAS utilisera pour sa demande à Apple (§ 3) : la réponse à ce point doit dire à qui il appartient.
- « L'autorisation est demandée au premier usage, jamais au lancement » : à constater sur l'iPhone. « Les offres sont désactivées par défaut » : vrai dans le code.
- « Envoyer une notification de test » : le bouton n'aboutit que si la clé de notifications d'Apple et les variables du § 0 sont en place. Dans ce compte, les essais sont limités à 3 par 10 minutes, et à 5 par jour et par appareil.
- « La suppression est confirmée par e-mail sous 30 jours » : c'est un engagement. La suppression est faite à la main par l'équipe, d'après la liste « À faire » de l'e-mail reçu. Validé par la présidente le 22/12/2026 : le délai de 30 jours. Décidé par la présidente le 22/12/2026 : la procédure interne sera écrite par l'équipe qualité de la société. Elle n'est pas encore écrite, et doit l'être avant la mise en ligne (§ 10, point 32).
- « Services externes » (*External services*) : la liste des notes cite cinq des prestataires nommés par la politique de confidentialité (`elixir-commande/legal/confidentialite.md`, point 7). Elle ne cite pas, faute de place : les hébergeurs du logiciel de gestion et du portail de transmission des commandes, que la politique range pourtant parmi les prestataires ; ni les sites tiers qui servent certaines photos et vidéos de produits. Elle ne cite pas non plus ceux que la politique nomme et qui ne servent pas dans l'appli iPhone : Anthropic (service d'intelligence artificielle) et le formulaire en ligne de demande d'ouverture de compte, que la politique rattache au site seulement ; les services de notification des navigateurs (Google, Apple, Mozilla ou Microsoft), sur le site ; le service de notifications des autres téléphones ; la bibliothèque de lecture de codes-barres d'un tiers, que la politique rattache aux « téléphones où l'application l'utilise » (pour l'iPhone, voir la réserve du § 11). Aucun prestataire de paiement. Aucun service d'intelligence artificielle dans l'appli, puisque l'assistant et l'import d'un bon de commande y sont masqués. Validé par la présidente le 22/12/2026 : la liste des prestataires et de leurs pays écrite dans la politique de confidentialité. Cette validation ne porte pas sur le choix fait dans les notes de n'en citer que cinq : **[À VALIDER PAR ELIXIR : liste des services externes, et choix de ne pas citer le logiciel de gestion ni le portail]**
- Le compte de relecture montre un catalogue inventé, sans médicament, et masque quelques fonctions, alors que les clientes voient le catalogue complet. Les notes le disent franchement : Apple sanctionne ce qui est caché au relecteur, pas ce qui lui est expliqué.
- « Masqués dans ce compte » (*Hidden here*) : le compte ne garde que ses cinq rayons inventés, l'accueil et « Saisie de commande ». Tout autre menu d'une cliente en est retiré, donc aussi la page « Laboratoires » et les deux aides « Fauteuil roulant » et « Fauteuil de transfert ». Les notes les citent, puisque la politique de confidentialité publique parle de l'aide au choix d'un fauteuil. **[À VALIDER PAR ELIXIR : ces menus sont bien proposés aux pharmacies dans l'appli ; sinon retirer « the manufacturers page » ou « a wheelchair sizing aid » des notes]** L'assistant et l'accès par API ne sont proposés à personne dans l'appli : les notes n'en parlent pas.
- Les numéros entre parenthèses sont ceux des règles d'Apple (*App Review Guidelines*).

---

## 7. Règle 3.2 : l'explication, puis le repli « distribution non répertoriée »

**Le risque.** Une appli réservée aux clientes d'une société est le cas qu'Apple conteste le plus souvent. Son message de rejet habituel dit en substance : l'appli est faite pour une entreprise précise, ses partenaires, ses clients ou ses employés, alors que la distribution publique a été choisie. Cette phrase ne figure pas dans le texte publié de la règle 3.2, relu le 22/12/2026 : c'est une pratique des relecteurs, connue par les témoignages de développeurs. Il n'y a donc pas de seuil écrit, et le résultat dépend du relecteur.

**La réponse, en trois temps.**

1. Les notes (§ 5 et 6, point 1) expliquent d'avance pourquoi l'appli est publique : elle est réservée aux pharmacies clientes d'un grossiste-répartiteur autorisé, toute pharmacie d'officine de France peut demander un compte, et elle s'adresse donc à toute une profession, non au personnel d'une seule organisation.
2. Si Apple oppose quand même la règle 3.2, répondre dans le fil de la relecture avec les mêmes arguments, et proposer un appel.
3. Si Apple maintient sa position, demander la **distribution non répertoriée** (*unlisted app distribution*).

**Ce qu'est la distribution non répertoriée**, d'après la page d'Apple lue le 22/12/2026 :

- l'appli reste sur l'App Store, mais elle n'apparaît ni dans la recherche, ni dans les catégories, ni dans les classements. On l'installe par un lien direct ;
- la demande se fait par un formulaire d'Apple, après avoir soumis l'appli à la relecture et ajouté une phrase dans les notes ;
- la demande est refusée si l'appli est encore en version d'essai ;
- le choix vaut pour toutes les versions suivantes. La page ne dit pas si l'on peut revenir à la distribution publique : **à tenir pour définitif** ;
- toute personne qui a le lien peut installer l'appli. La connexion par compte professionnel reste donc la seule barrière, comme aujourd'hui.

**Ce que cela change pour les pharmacies** : rien dans l'appli. Elles reçoivent le lien par e-mail, par le site ou par un code à scanner, au lieu de chercher « Elixir Pharma » dans l'App Store.

**[À VALIDER PAR ELIXIR : la présidente accepte ce repli d'avance, en sachant qu'il est à tenir pour définitif]** La conception le prévoit (section 10 f).

Phrase à ajouter en tête des notes anglaises si l'on bascule sur ce repli :

```
This app is intended for unlisted distribution. We have submitted the unlisted app distribution request form.
```
(109 octets.) Pour rester sous 4 000 octets, retirer en échange les deux dernières phrases du point 1 des notes (« The app serves a whole profession… we will request it. »), qui n'ont alors plus d'objet. Le texte pèse alors 3 889 octets, mentions entre crochets comprises (recompté par commande).

---

## 8. Confidentialité de l'app : réponses au formulaire d'Apple (étiquettes)

Ces réponses sont déduites du code du site et de la coquille iPhone, lus le 22/12/2026. Apple compte aussi ce que recueille le site affiché dans l'appli : c'est donc le site qui fait l'essentiel de la liste. Les libellés anglais sont ceux de la page d'Apple ; les libellés français sont à lire à l'écran.

Elles ont été comparées, le 22/12/2026 au soir, à deux autres textes, qui doivent toujours dire la même chose :

- le manifeste de confidentialité de la coquille iPhone (`elixir-appli/ios/App/App/PrivacyInfo.xcprivacy`) : il déclare les neuf mêmes types de données, liés au compte, avec les mêmes finalités, et aucun suivi ;
- la politique de confidentialité (`elixir-commande/legal/confidentialite.md`) : elle décrit les mêmes données, leurs durées et leurs destinataires. Cinq points de ce texte sont validés par la présidente le 22/12/2026 ; le reste est à valider par Elixir (§ 2).

### Première question : recueillez-vous des données avec cette appli ?

**Oui.**

### Données recueillies, toutes « liées à l'utilisateur »

Tout ce que l'appli recueille est rattaché au compte de l'officine. Rien n'est recueilli de façon anonyme. La colonne « Finalités » reprend les choix du formulaire d'Apple.

| Type de donnée (libellé d'Apple) | Ce que c'est dans l'appli | Finalités à cocher |
|---|---|---|
| Coordonnées → **Adresse e-mail** (*Email Address*) | L'adresse saisie pour se connecter. Elle sert aussi aux e-mails de service : code de connexion, retour en stock, confirmation d'une commande groupée, accusé de réception d'une demande de suppression de compte et, si aucun appareil ne reçoit les notifications, suivi d'une commande ou information de service. | Fonctionnalité de l'app (*App Functionality*). **[À VALIDER PAR ELIXIR : aucun e-mail commercial n'est envoyé à cette adresse de connexion ; sinon cocher aussi Publicité ou marketing du développeur, et corriger le manifeste]** |
| Identifiants → **Identifiant utilisateur** (*User ID*) | Le code CIP de l'officine et l'identifiant de son compte. | Fonctionnalité de l'app ; Analyse (*Analytics*) ; Personnalisation du produit (*Product Personalization*) ; Publicité ou marketing du développeur (*Developer's Advertising or Marketing*) |
| Identifiants → **Identifiant de l'appareil** (*Device ID*) | L'adresse technique que donne Apple pour envoyer les notifications à ce téléphone. Elle n'est enregistrée que si la pharmacie active les notifications, avec le type d'appareil, les alertes choisies et les dates d'activation, de dernière ouverture et de dernier envoi. Elle est supprimée quand la pharmacie désactive les notifications, se déconnecte ou retire l'appareil, et au plus tard après 12 mois sans ouverture. | Fonctionnalité de l'app ; Publicité ou marketing du développeur |
| Achats → **Historique d'achats** (*Purchase History*) | Les commandes passées, et ce qui en est calculé : les habitudes de commande et le profil d'achat de l'officine. | Fonctionnalité de l'app ; Personnalisation du produit ; Analyse |
| **Historique de recherche** (*Search History*) | Les mots recherchés dans le catalogue, avec le nombre de résultats et le produit choisi. | Analyse |
| Données d'utilisation → **Interactions avec le produit** (*Product Interaction*) | Les favoris, les demandes « M'avertir du retour », et le produit ajouté au panier à la suite d'une recherche. | Fonctionnalité de l'app ; Analyse |
| Contenu utilisateur → **Photos ou vidéos** (*Photos or Videos*) | La photo du justificatif jointe à une commande. | Fonctionnalité de l'app |
| Contenu utilisateur → **Autre contenu utilisateur** (*Other User Content*) | Le justificatif joint sous forme de fichier PDF. | Fonctionnalité de l'app |
| Santé et forme → **Santé** (*Health*) | Le justificatif est une ordonnance dont le pharmacien a masqué le nom, le prénom, la date de naissance et le numéro de sécurité sociale du patient. Le médicament, la posologie, la date et le prescripteur restent lisibles. | Fonctionnalité de l'app |

**Pourquoi ces finalités**

- *Analyse* : l'équipe d'Elixir consulte les recherches les plus fréquentes et les recherches sans résultat, pour compléter le catalogue. Ces recherches sont enregistrées avec le CIP de l'officine. Le profil d'achat de l'officine, calculé d'après ses commandes, n'est lu que par l'équipe d'Elixir ; la politique de confidentialité dit qu'il sert à « suivre la relation commerciale ». Le code n'établit pas son usage exact. **[À COMPLÉTER PAR ELIXIR : à quoi sert ce profil ; s'il sert à choisir à qui envoyer des offres, ajouter « Publicité ou marketing du développeur » à la ligne « Historique d'achats », ici et dans le manifeste]**
- *Personnalisation du produit* : la rubrique « À renouveler » et les suggestions du panier s'appuient sur les commandes passées.
- *Publicité ou marketing du développeur* : Apple range dans cette case les messages commerciaux envoyés directement aux utilisateurs. Les notifications « Offres et nouveautés » en sont. Elles ne partent que si la pharmacie les a activées ; dans l'appli, elles sont désactivées au départ. Il n'y a aucune publicité de tiers.

**Sur la ligne « Santé ».** **[À VALIDER PAR ELIXIR : ligne « Santé » cochée, avis du pharmacien responsable et du référent à la protection des données]** Apple range dans cette case toute donnée médicale fournie par l'utilisateur. Une ordonnance au nom masqué n'identifie plus directement le patient, mais ce masquage est fait et déclaré par la pharmacie, et l'appli ne le contrôle pas. La réponse prudente est de cocher « Santé ». Ne pas la cocher engagerait la société sur un point que l'appli ne garantit pas. Le manifeste de la coquille iPhone la déclare déjà. La politique de confidentialité décrit ce traitement : le justificatif est transmis au laboratoire qui l'exige ; il est gardé 90 jours dans la base du site, 2 jours s'il n'est rattaché à aucune commande ; la copie jointe au bon de commande suit la durée de conservation de ce bon. Validé par la présidente le 22/12/2026 : les durées de conservation de la politique de confidentialité, dont celles-ci, qui figurent à son point 9 et sont lues dans le code. Cocher « Santé » place ces documents sous la règle 5.1.3 d'Apple : pas d'usage publicitaire, et aucune information de santé gardée dans iCloud. L'appli ne doit donc pas conserver ces fichiers sur le téléphone. Sur iPhone, rien n'exclut les données de l'appli de la sauvegarde du téléphone (reste connu, § 11) : à constater avant la soumission.

Le compte de relecture ne montre pas les justificatifs (§ 5 et 6) : le relecteur ne verra donc pas cette fonction. Elle doit être déclarée quand même, puisque les clientes l'ont.

### Données non recueillies par l'appli

| Type de donnée | Réponse | Explication |
|---|---|---|
| Nom, téléphone, adresse postale | Non recueillis par l'appli | Le nom, l'adresse et le téléphone de l'officine viennent de la fiche cliente tenue par Elixir. L'appli ne les demande pas. Dans l'appli, « Devenir client » ne montre qu'une adresse e-mail et un téléphone à contacter : aucun formulaire. Le formulaire en ligne n'existe que sur le site. **Exception** : si cette demande devenait un formulaire dans l'appli, il faudrait ajouter Nom, Numéro de téléphone et Adresse, finalité Fonctionnalité de l'app. |
| Informations financières, moyens de paiement | Non | Aucun paiement dans l'appli. |
| Position, précise ou approximative | Non | L'appli ne demande pas la position et le site ne l'utilise pas. |
| Contacts du téléphone | Non | |
| Informations sensibles | Non | |
| Historique de navigation | Non | L'appli n'affiche que le site de commande. |
| E-mails ou messages, enregistrements sonores | Non | L'assistant conversationnel est masqué dans l'appli. Pas de micro. |
| Assistance client | Non déclaré | La demande de suppression de compte est rare, facultative et faite par l'utilisateur lui-même. L'écran affiche l'adresse du compte et la phrase à cocher : « Je demande la suppression du compte … et des données qui lui sont liées. » Apple permet de ne pas déclarer une telle demande, à condition que l'écran montre clairement le nom du compte et ce qui est envoyé. À revoir si l'assistant est rouvert. |
| Données publicitaires | Non | Aucune publicité. |
| Diagnostic (pannes, performances) | Non | Aucun outil de rapport de panne ni de mesure dans l'appli iPhone. |
| Mesures saisies dans l'aide au choix d'un fauteuil roulant | Non recueillies | Cette aide demande une largeur mesurée, ou un poids et une taille. Le calcul se fait sur le téléphone : ces chiffres ne sont ni envoyés ni enregistrés. Au sens d'Apple, une donnée n'est recueillie que si elle quitte l'appareil. La ligne « Santé » cochée plus haut ne tient donc qu'aux justificatifs. |
| Environnement, corps | Non | Le lecteur ne rend au site que le code lu. L'image de l'appareil photo n'est ni envoyée ni enregistrée par le site. À constater sur un iPhone, avec la réserve du § 11 sur la bibliothèque de lecture. |

### Suivi (*tracking*)

**Non. Aucune donnée ne sert à suivre l'utilisateur.**

Au sens d'Apple, suivre, c'est croiser les données de l'appli avec celles d'autres sociétés pour de la publicité ciblée, ou les céder à un courtier en données. L'appli ne fait ni l'un ni l'autre :

- aucune publicité, aucun traceur publicitaire, aucun outil d'analyse de tiers, ni dans la coquille iPhone ni dans le site ;
- l'appli ne demande pas l'identifiant publicitaire du téléphone, et n'affiche donc pas la fenêtre « Autoriser le suivi » ;
- la coquille iPhone déclare elle-même « aucun suivi » dans son manifeste de confidentialité.

### Trois précisions pour répondre juste

1. **Adresse de connexion à Internet (adresse IP).** Le site s'en sert pour limiter les essais de connexion abusifs. Elle n'est pas écrite en clair dans la base : seule une empreinte y est gardée. Les essais sont comptés sur une heure au plus, et un ménage automatique efface les traces de plus d'un jour. Elle ne sert ni à localiser, ni à identifier un appareil. Elle n'est donc pas déclarée. **[À COMPLÉTER PAR ELIXIR : durée de conservation des journaux chez l'hébergeur du site]** Si l'hébergeur garde les adresses IP plus longtemps, le mentionner dans la politique de confidentialité.
2. **Destinataires.** Les étiquettes d'Apple ne listent pas les destinataires ; la politique de confidentialité le fait (points 7 et 8) : les prestataires techniques, Apple pour l'acheminement des notifications, le laboratoire concerné pour un justificatif, et les pays hors de l'Union européenne où ces prestataires peuvent traiter des données. Les durées sont à son point 9. Validés par la présidente le 22/12/2026 dans ce texte : la liste des prestataires et leurs pays, les durées de conservation, le contact pour les données personnelles. La question d'un délégué à la protection des données est distincte et reste ouverte : la politique n'en nomme aucun. **[À COMPLÉTER PAR ELIXIR : existence et nom d'un délégué à la protection des données, ou d'un référent]**
3. **Manifeste de confidentialité de la coquille iPhone.** Il déclare les neuf types du tableau ci-dessus, avec les mêmes finalités. Si une réponse de ce § 8 change, notamment la ligne « Santé » ou la ligne « Adresse e-mail », corriger le manifeste le même jour, pour que le manifeste et les étiquettes disent la même chose.

Ces réponses sont à relire à chaque nouvelle fonction. En particulier : si l'assistant conversationnel est rouvert dans l'appli, il faudra ajouter les messages échangés, citer le prestataire d'intelligence artificielle et recueillir un accord explicite avant le premier envoi (règle 5.1.2 d'Apple).

---

## 9. Chiffrement : déclaration pour l'exportation

**Réponse : l'appli n'utilise aucun chiffrement autre que celui du système d'Apple.**

- Les échanges avec le site passent par la connexion sécurisée du téléphone (HTTPS). L'appli n'embarque aucun outil de chiffrement propre.
- Le projet iPhone porte déjà la mention correspondante (`ITSAppUsesNonExemptEncryption` = non). Apple ne pose donc pas la question à chaque envoi.
- Si App Store Connect pose quand même la question du type de chiffrement, choisir la réponse « aucun des algorithmes mentionnés ci-dessus » (ni chiffrement propriétaire, ni chiffrement standard ajouté à celui du système). Libellé exact à revérifier le jour de la soumission.
- **Aucun document à fournir.** D'après la page d'Apple lue le 22/12/2026, la déclaration française de chiffrement n'est demandée que si l'appli utilise un chiffrement qui ne vient pas du système.
- À revoir si l'on ajoute un jour un coffre de session, un verrouillage ou tout autre outil de chiffrement.

Réserve : la règle française elle-même (contrôle des moyens de cryptologie, ANSSI) n'a pas été relue à la source. **[À VALIDER PAR ELIXIR : réponse « aucun chiffrement propre », en cas de doute sur la règle française]**

---

## 10. Ce que la présidente doit valider ou compléter

**À compléter (informations que seule la société détient)**

1. **Question n° 1, tranchée.** Compte développeur Apple : précisé par la présidente le 22/12/2026, le compte ouvert est celui du prestataire technique, pas celui de la société (§ 3). Décidé par la présidente le 22/12/2026 : ce compte est de type Individuel ; pas de nouveau compte ; il est à faire convertir en compte Organisation au nom de la société PHICO SAS. La décision est prise ; la conversion, elle, reste à demander à Apple, qui peut la refuser. Restent à compléter avant la demande à Apple (§ 3) : **[À COMPLÉTER PAR ELIXIR : les mentions légales du site expepharma.com nomment-elles PHICO SAS, avec le même nom et la même adresse que sa fiche D-U-N-S ?]** **[À COMPLÉTER PAR ELIXIR : qualité de fondateur ou de cofondateur du demandeur, d'après les statuts de PHICO]** **[À COMPLÉTER PAR ELIXIR : site, e-mail et téléphone à faire ajouter, si possible, à la fiche D-U-N-S de PHICO]** Puis, après la conversion : nom exact du vendeur affiché ; identifiant d'équipe.
2. Numéro D-U-N-S : c'est celui de PHICO SAS qui sert, puisque le compte sera à son nom. D-U-N-S existant, à ranger dans le coffre ; il ne s'écrit pas ici. Reste à vérifier l'adresse qui lui est rattachée, car Apple l'affiche d'office (§ 3). Un numéro D-U-N-S d'ELIXIR PHARMA ne serait nécessaire que dans le repli où un compte neuf serait ouvert à son nom.
3. Copie de l'autorisation de l'ANSM et résumé d'une page en anglais, à joindre (§ 4). Avec eux : la lettre signée d'ELIXIR PHARMA qui autorise PHICO SAS à publier l'appli en son nom (§ 4), à écrire et à signer.
4. Personne à contacter pendant la relecture : prénom, nom, e-mail, téléphone, capable de répondre en anglais (§ 4).
5. Code d'accès du compte de relecture : saisi dans App Store Connect seulement, jamais ici (§ 4).
6. Appareils et versions d'iOS sur lesquels l'appli a été essayée (notes, point 8).
7. Durée de conservation des journaux chez l'hébergeur du site ; existence d'un délégué ou d'un référent à la protection des données (§ 8).

**À valider (choix proposés dans cette fiche)**

8. Nom « Elixir Pharma » et sous-titre « Commandes pour les officines ».
9. Description, texte promotionnel et mots-clés, relus par le pharmacien responsable.
10. Catégorie « Économie et entreprise » seule, sans catégorie secondaire.
11. Classification d'âge. Décidé par la présidente le 22/12/2026 : 18 ans. Le questionnaire donne 13 ans et plus, et la société relève elle-même la classification à 18 ans et plus (§ 1). Reste à valider : la réponse « Informations médicales ou de traitement » = peu fréquent. « Fréquent » ne décrirait pas l'appli.
12. Question « Publicité » : Non, sauf si un laboratoire paie pour être mis en avant dans l'appli.
13. Droits sur les photos et les vidéos des produits.
14. Distribution en France seule, mise en ligne manuelle.
15. Les quatre adresses web du § 2, et le téléphone et l'e-mail publiés au titre du statut de commerçant (§ 3), à revoir maintenant que ce statut sera déclaré au nom de PHICO.
16. Les deux textes publics : politique de confidentialité et mentions légales, page « Supprimer mon compte ». Validés par la présidente le 22/12/2026, cinq points et eux seuls : le délai de 30 jours pour confirmer une suppression de compte ; les durées de conservation ; la liste des prestataires et leurs pays ; le numéro d'autorisation 2024_192_5 ; le contact pour les données personnelles. Le reste de ces deux textes est à valider. Ces textes ne changent pas avec la décision sur le compte Apple : l'éditeur du service reste ELIXIR PHARMA. **[À VALIDER PAR ELIXIR : la politique de confidentialité et la fiche App Store doivent-elles mentionner PHICO SAS, puisque le vendeur affiché par Apple ne sera pas l'éditeur ? (§ 3)]**
17. Affirmation « toute pharmacie d'officine de France peut demander à devenir cliente ».
18. Numéro de l'autorisation de l'ANSM cité dans les notes. Validé par la présidente le 22/12/2026 : 2024_192_5. Il se relira sur la copie de la décision quand elle sera jointe (point 3).
19. Repli « distribution non répertoriée » accepté d'avance si Apple oppose la règle 3.2, en sachant qu'il est à tenir pour définitif.
20. Nom de domaine sous lequel le site est servi : la société confirme qu'elle le maîtrise. C'est aussi celui que PHICO SAS utilisera pour sa demande à Apple (§ 3 et § 6).
21. Liste des services externes citée dans les notes ; liste des fonctions dites masquées dans le compte de relecture (page « Laboratoires », aide au choix d'un fauteuil).
22. E-mails commerciaux envoyés ou non à l'adresse de connexion (étiquette « Adresse e-mail », § 8) ; usage du profil d'achat de l'officine (étiquette « Historique d'achats », § 8).
23. Ligne « Santé » des étiquettes de confidentialité, pour les ordonnances au nom masqué.
24. Durées de conservation des justificatifs (90 jours, 2 jours sans commande), lues dans le code. Validé par la présidente le 22/12/2026, avec les durées de conservation de la politique de confidentialité (point 16).
25. Délai de 30 jours annoncé pour confirmer une suppression de compte. Validé par la présidente le 22/12/2026.
26. Liste des 40 produits inventés du compte de relecture : validation écrite du pharmacien responsable (aucun médicament, aucune allégation). Réponse de la présidente le 22/12/2026 : « Fiches validées par le pharmacien responsable ». Lecture retenue par l'équipe technique : la validation des 40 produits d'exemple par le pharmacien responsable est déclarée faite le 22/12/2026. La trace écrite et datée reste à joindre au dossier. Cette réponse ne lève aucun autre point de cette liste (points 9, 12 et 23 notamment).
27. Catalogue et prix lisibles sans connexion par les adresses techniques du site (§ 0) : laisser ou fermer.

**À faire avant la soumission (voir § 0)**

28. Commiter le lot 8, puis mettre le site en ligne : décision de la présidente seule.
29. Poser les variables chez l'hébergeur ; vérifier l'envoi d'e-mails du site en production, ce qui demande que la clé d'envoi soit posée chez l'hébergeur (accord de la présidente le 22/12/2026 ; vérification à faire) ; créer la clé de notifications d'Apple ; passer le droit de notifications du projet iPhone en mode « production » ; y inscrire l'identifiant d'équipe. La clé de notifications et l'identifiant d'équipe sont ceux du compte Apple qui publie l'appli : faire d'abord convertir le compte au nom de PHICO SAS (§ 3, et point 1 de cette liste), et ne créer la clé, l'identifiant d'équipe et la signature qu'après. Aujourd'hui, dans le compte Apple du prestataire, lui seul peut créer cette clé.
30. Construire l'appli, puis constater sur un iPhone : connexion du compte de relecture, lecteur avec les trois codes, notification d'essai, bon de livraison « SPÉCIMEN », offres désactivées par défaut, « Supprimer mon compte », lien « Mentions légales et confidentialité » dès l'écran de connexion, autorisation de l'appareil photo demandée au premier usage seulement.
31. Produire la planche (PDF) des trois codes d'exemple.
32. Écrire la procédure interne de suppression effective d'un compte. Décidé par la présidente le 22/12/2026 : c'est l'équipe qualité de la société qui l'écrit. Un e-mail lui est préparé, en brouillon, à pharmacien@elixirpharma.fr, la boîte où arrivent aussi les demandes. À écrire avant la mise en ligne.
33. Produire les captures d'écran (`captures-et-visuels.md`).
34. Relire les libellés cités dans les notes sur l'appli finale, et corriger les notes s'ils ont changé.
35. Essayer l'appli sur un iPad, où elle s'affiche au format iPhone (voir § 11).
36. Recompter les notes anglaises en octets une fois les deux mentions entre crochets remplacées et la phrase qui dit qui soumet ajoutée (§ 6) : la limite est de 4 000 octets, et le texte en pèse déjà 3 948.

---

## 11. Ce qui n'a pas pu être vérifié

- **Aucun essai sur un téléphone.** Tout vient de la lecture du code et des documents.
- **Le lot 8 a été relu deux fois, et n'est pas commité.** « Mon compte », la demande de suppression, les liens de l'écran de connexion et les deux pages publiques sont dans les fichiers de travail, non commités. Ils ont été relus pendant qu'ils s'écrivaient, puis le 22/12/2026 au soir, après les corrections de leur revue : cette fiche est alignée sur ce second état. Les libellés peuvent encore bouger : le tableau du § 0 et les notes sont à relire sur la version soumise.
- **Restes connus du lot 8, non corrigés au second recontrôle du 22/12/2026 au soir.** Sur iPhone, rien n'exclut les données de l'appli de la sauvegarde du téléphone : la politique de confidentialité écrit donc, à son point 6, « Selon le téléphone, la sauvegarde de l'appareil peut contenir les données de l'application. » Un renouvellement de session déjà parti peut réécrire les jetons juste après la déconnexion.
- **Rien n'est en ligne.** Les deux pages publiques et la page de contact de www.elixirpharma.fr n'ont pas été ouvertes pour cette fiche. Les variables posées chez l'hébergeur ne se lisent pas dans le dépôt.
- **Mode de connexion des clientes.** La description dit « un code à 6 chiffres reçu par e-mail ». C'est le mode par défaut du code ; un réglage du serveur peut remettre l'ancien mode, sans code. Ce réglage ne se lit pas dans le dépôt : à constater avant la soumission.
- **Menus réellement proposés aux clientes dans l'appli** (« Laboratoires », « Fauteuil roulant », « Fauteuil de transfert », « Commandes groupées ») : ils dépendent de réglages de l'administration et de la fiche de chaque officine, qui ne se lisent pas dans le dépôt.
- **Pages légales et moteurs de recherche.** Le site envoie à tous ses visiteurs une consigne « ne pas indexer », qui vaut aussi pour les deux pages publiques. Elles restent lisibles par leur adresse. Je n'ai pas trouvé de règle d'Apple qui demande qu'elles soient indexées.
- **iPad.** L'appli vise l'iPhone seul. Apple demande pourtant qu'une appli iPhone fonctionne sur iPad « chaque fois que possible » (règle 2.4.1), et un relecteur peut l'essayer sur un iPad, où elle s'affiche au format iPhone. Cet essai n'a pas été fait.
- **Vidéos de produits.** Certaines fiches affichent une vidéo par un lecteur de vidéos extérieur, chargé au clic. À essayer sur iPhone : si ce lecteur permet de naviguer librement sur le web sans quitter l'appli, la réponse « Accès web sans restriction : Non » ne tient plus. Il faudrait alors masquer ces vidéos dans l'appli.
- **Images et vidéos servies par des tiers.** Les photos des produits et les vignettes des vidéos viennent de serveurs extérieurs, qui voient l'adresse de connexion du téléphone. Je n'ai pas établi ce qu'ils en conservent. La politique de confidentialité le mentionne (point 7).
- **Bibliothèque de lecture des codes-barres sur iPhone.** Elle est téléchargée à la compilation et n'a pas pu être lue. Je n'ai pas vérifié qu'elle ne transmet rien : à contrôler avant de signer les étiquettes.
- **Journaux de l'hébergeur du site.** Leur contenu et leur durée de conservation ne se lisent pas dans le code.
- **Compte Apple du prestataire, et sa conversion.** Son type est Individuel, d'après la réponse de la présidente du 22/12/2026 ; je ne l'ai pas vu à l'écran. Les règles 5.1.1(ix) et 5.2.1, le nom du vendeur affiché et la conversion d'un compte Individuel en compte Organisation ont été relus par résumé le 22/12/2026, pas mot à mot : à relire à la source avant d'envoyer la demande (§ 3 et § 12). Non trouvé chez Apple : le délai de la conversion ; ce que deviennent l'identifiant d'équipe, les clés et les certificats ; si le compte reste attaché à l'identifiant personnel de son titulaire ; si le rôle de titulaire d'un compte converti peut être transmis. Non vérifié : les mentions légales du site expepharma.com (le site ne se lit pas sans navigateur) ; les statuts de PHICO SAS et la qualité de fondateur ou de cofondateur du demandeur ; le rapport d'identité de société, que je n'ai pas lu moi-même pour cette fiche ; ce que devient le statut de commerçant quand le compte est au nom d'une société et le service rendu par une autre. Rien ne dit qu'Apple acceptera la conversion, ni que la lettre d'autorisation suffira face à la règle 5.1.1(ix).
- **Validation des 40 produits d'exemple.** Elle est déclarée faite par la réponse de la présidente du 22/12/2026 ; je n'ai vu aucune trace écrite et datée du pharmacien responsable. La lecture de sa phrase (« Fiches validées par le pharmacien responsable ») comme visant ces 40 produits est celle de l'équipe technique.
- **Pratique d'Apple sur la règle 3.2.** Le message de rejet cité vient de témoignages de développeurs, pas d'un texte d'Apple. Aucun cas public d'appli professionnelle acceptée après explication n'a été retrouvé.
- **Libellés français d'App Store Connect.** Les questions ont été lues en anglais. Les traductions de cette fiche sont indicatives.
- **Réponses possibles au questionnaire d'âge.** La page d'Apple donne les questions et les classements, pas la liste des réponses proposées pour chacune. L'option de relèvement à 18 ans et plus, décidée le 22/12/2026, n'a pas été vue à l'écran : son libellé, son emplacement et ses effets pour les utilisatrices (par exemple un contrôle de l'âge par Apple au téléchargement) sont à constater dans App Store Connect.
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
| Règles de relecture (2.1, 2.3.1, 2.3.6, 2.3.7, 2.3.10, 2.4.1, 3.1.3(e), 3.2, 4.2, 4.5.4, 4.8, 5.1.1, 5.1.2, 5.1.3 ; et, relues par résumé seulement, 5.1.1(ix) et 5.2.1) | https://developer.apple.com/app-store/review/guidelines/ |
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
| Conversion d'un compte Individuel en compte Organisation ; conditions d'un compte Organisation (lues en partie par résumé) | Aide développeur d'Apple, page « mise à jour des informations du compte », et page d'inscription au programme pour les organisations. Les adresses exactes de ces deux pages ne m'ont pas été transmises : à reporter ici par l'équipe technique. |

---

## Annexe pour l'équipe technique : où chaque affirmation se vérifie

| Affirmation | Où la vérifier |
|---|---|
| iPhone seul, français, texte de l'appareil photo, chiffrement « non » | `elixir-appli/ios/App/App/Info.plist` ; `elixir-appli/ios/App/App.xcodeproj/project.pbxproj` (`TARGETED_DEVICE_FAMILY = 1`) |
| Droit de notifications encore en mode « développement » ; pas d'identifiant d'équipe | `elixir-appli/ios/App/App/App.entitlements` ; `project.pbxproj` |
| Aucun suivi déclaré ; neuf types de données déclarés, comme au § 8 | `elixir-appli/ios/App/App/PrivacyInfo.xcprivacy` |
| Aucun outil de publicité ou d'analyse dans la coquille iPhone | `elixir-appli/package.json` ; `elixir-appli/ios/App/CapApp-SPM/Package.swift` |
| Aucun outil de publicité, d'analyse ou de paiement dans le site | `elixir-commande/package.json` ; recherche sans résultat dans `src/`, `index.html` et `netlify/functions/` |
| Connexion par e-mail puis code ; comptes réservés aux officines connues | `elixir-commande/netlify/functions/pharmacy-otp-send.js`, `pharmacy-otp-verify.js` |
| Compte de relecture : adresse, code hors dépôt, aucun e-mail, 10 codes faux → 15 minutes | `elixir-commande/netlify/functions/_demo-porte.js`, `_demo-jeton.js` ; `docs/compte-demonstration.md` |
| Écran du code « Code d'accès / Access code » ; compte utilisable dans l'appli seulement | `elixir-commande/src/App.jsx` (écran de connexion) |
| Bandeau « Compte de relecture — aucune commande n'est transmise » | `elixir-commande/src/demo/mode.js` |
| Officine, marque, 40 produits inventés, trois codes d'exemple, huit commandes d'exemple | `elixir-commande/src/demo/jeu.js` |
| Fonctions masquées dans le compte de relecture (seuls restent les cinq rayons, l'accueil et la saisie) | `elixir-commande/src/demo/mode.js` ; `netlify/functions/demo.js` ; `src/App.jsx` ; `src/liens-outils.js` |
| « Mes commandes » : icône de l'en-tête, onglets, « Voir le détail », « Bons de livraison », mention d'exemple | `elixir-commande/src/App.jsx` ; `src/components/MyOrdersPanel.jsx` ; `src/components/MesCommandesToutes.jsx` ; `netlify/functions/_demo-etat.js` |
| Bon de livraison « SPÉCIMEN », pas de facture dans le compte de relecture | `elixir-commande/netlify/functions/_demo-pdf.js`, `_demo-etat.js` |
| Notification d'essai du compte de relecture et ses plafonds | `elixir-commande/netlify/functions/_demo-notif.js` |
| Lecteur : bouton à icône, code rendu à la recherche | `elixir-commande/src/components/natif/BoutonScanner.jsx` ; `src/natif/scanner.js` ; `src/App.jsx` ; `src/components/OrderEntry.jsx` |
| Documents ouverts dans la visionneuse, effacés à la déconnexion et au démarrage | `elixir-commande/src/natif/documents.js`, `demarrage-natif.js` ; `src/App.jsx` |
| Adresse IP gardée en base sous forme d'empreinte ; fenêtre d'une heure, ménage des traces de plus d'un jour | `elixir-commande/netlify/functions/rate-limit.js` ; `pharmacy-otp-send.js` |
| Recherches enregistrées avec le CIP, statistiques réservées à l'équipe | `elixir-commande/netlify/functions/search-track.js` ; `src/components/OrderEntry.jsx` |
| Commandes enregistrées avec l'e-mail et le CIP du compte | `elixir-commande/netlify/functions/order-save.js` |
| Suggestions d'après les commandes passées | `elixir-commande/netlify/functions/ml-recommend.js` |
| Favoris et alertes de retour en stock rattachés à l'officine | `elixir-commande/netlify/functions/favoris.js`, `restock-alert.js` |
| Appareil enregistré pour les notifications ; offres désactivées par défaut pour un appareil de l'appli ; pas d'offre par e-mail de secours | `elixir-commande/sql/push-schema.sql` ; `netlify/functions/push-abonnement.js` ; `src/notifications/regles.js` ; `src/notifications/Notifications.jsx` |
| Activation des notifications dans l'appli ; groupe « MON COMPTE » du menu | `elixir-commande/src/natif/notifications-natif.js` ; `src/notifications/client.js` ; `src/notifications/entree.jsx` ; `src/compte/entree.jsx` (lot 8) |
| « Mon compte », « Supprimer mon compte », demande d'exemple du compte de relecture (lot 8, non commité) | `elixir-commande/src/compte/PanneauCompte.jsx`, `etats.js` ; `netlify/functions/compte-suppression.js`, `_compte-suppression.js` ; `netlify/functions/demo.js` |
| Liens « Mentions légales et confidentialité » et « Pas encore client ? Devenir client » (lot 8, non commité) | `elixir-commande/src/App.jsx` (écran de connexion) |
| Pages publiques de confidentialité et de suppression de compte (lot 8, non commité) | `elixir-commande/legal/confidentialite.md`, `supprimer-mon-compte.md` ; `scripts/pages-legales-plugin.mjs` |
| Vidéos de produits par un lecteur extérieur ; photos servies par un tiers | `elixir-commande/src/components/ProductMedia.jsx` |
| Aide au choix d'un fauteuil roulant calculée sur l'appareil | `elixir-commande/src/components/WheelchairOrder.jsx` ; `src/wheelchair-logic.js` |
| Page hors connexion avec « Réessayer » | `elixir-appli/www/hors-ligne.html` |
| Justificatif : ordonnance au nom masqué, transmise au laboratoire, effacée à 90 jours | `elixir-commande/src/components/JustifCartBlock.jsx` ; `netlify/functions/_lab-justif.js` |
| Assistant, administration et CRM fermés dans l'appli | `elixir-commande/src/App.jsx` ; `elixir-commande/index.html` ; `src/natif/detection.js` |
| Demande d'accès : coordonnées seulement dans l'appli, formulaire en ligne sur le site seulement | `elixir-commande/src/App.jsx`, écran « Devenez client » |
