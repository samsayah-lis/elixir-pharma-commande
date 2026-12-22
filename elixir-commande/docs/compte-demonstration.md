# Compte de relecture des stores (lot 7) — conception

État : conception du 22/12/2026, **validée par Elixir le 22/12/2026** ; écriture en cours sur la branche `appli-stores` (§ 13 : état du code et écarts par rapport à la conception). Rien n'est en ligne.
Elle remplace `docs/appli-stores.md` § 10.e (qui prévoyait un utilisateur Supabase marqué : abandonné, voir § 12).

Méthode : cinq lectures du code (connexion, 100 fonctions Netlify, front, dossier des stores), trois conceptions
concurrentes, trois critiques (attaquant, production, relecteur), une synthèse, deux contre-vérifications. Les seize
failles restantes sont intégrées ci-dessous (§ 11).

## 1. Principe

Apple et Google exigent un compte pour entrer dans l'appli sans boîte e-mail de pharmacie. Le code d'accès leur est
remis : il est **tenu pour public**. La conception ne repose donc pas sur son secret, mais sur trois faits :

1. **Aucune session réelle.** Le relecteur ne reçoit pas un jeton Supabase mais un jeton signé par le site
   (`elxdemo.<charge>.<HMAC>`), que seule une fonction nouvelle, `demo.js`, sait vérifier.
2. **Le réel refuse par défaut.** Ce jeton est invalide pour toutes les autres fonctions, présentes ou futures :
   `auth.js:26` rend `null` sur tout refus de Supabase, donc `order-save` → 401 avant toute écriture (l. 133),
   `send-email` → 401 (l. 51), `mes-commandes`, `chat-fichier`, CRM → 401. Vérifié dans le code.
3. **Rien n'est stocké côté serveur.** Pas d'utilisateur, pas de ligne `elixir_pharmacies`, pas de table, pas de
   migration. La commande du relecteur vit sur son téléphone ; la notification d'essai part sans enregistrer l'appareil.

Le circuit de commande (`order-save`, `submit-order`, `send-email`, `_relais`, PharmaML, Odoo) n'est **pas modifié**.

## 2. Connexion du relecteur

- **Adresses** : `apple@…` et `google@…` sous un suffixe écrit en dur dans le code (proposé :
  `@relecture.elixirpharma.fr`, sans boîte aux lettres). Une variable mal remplie ne peut donc pas désigner une pharmacie.
- **Code** : six chiffres, un par magasin, dans les variables Netlify `DEMO_CODE_APPLE` et `DEMO_CODE_GOOGLE`.
- **`pharmacy-otp-send.js` et `pharmacy-otp-verify.js`** : le suffixe est testé par une constante, AVANT la limite
  durable et avant tout appel à Supabase ou Odoo. Une adresse de pharmacie ne charge jamais le code de démonstration ;
  une adresse du suffixe ne touche jamais Supabase Auth (aucun e-mail envoyé, aucun compteur des pharmacies entamé).
- **La porte ne répond jamais au format d'une vraie connexion** : `{ success: false, demo: true, … }` à l'envoi,
  `{ success: false, demo: true, jeton_demo }` à la vérification. Un front qui ne connaît pas le mode (ancienne version,
  retour arrière) affiche une erreur au lieu d'ouvrir une session « sans mode », qui montrerait le catalogue réel.
- **Porte fermée** (interrupteur coupé, variable absente ou mal formée, hôte non autorisé) : jamais `unknown` — qui
  mènerait à l'écran « Pharmacie non reconnue » et à un vrai e-mail interne — mais un message bilingue « Compte de
  relecture momentanément fermé / Review account temporarily closed ».
- **Hôtes** : la porte et `demo.js` n'acceptent que les hôtes de `SITE_HOSTS` (`_api-http.js:10`). Les aperçus et
  déploiements de branche tournent avec les variables de production : ils sont refusés par l'hôte, et les quatre
  variables sont posées en portée « Production » seulement.
- **Jeton** : charge `{ v, c: "apple" | "google", e: empreinte du code, iat, premier, exp }`, HMAC-SHA256 avec
  `DEMO_JETON_SECRET` (32 caractères au moins). Trente jours glissants, quatre-vingt-dix jours au plus depuis la première
  entrée. L'empreinte du code est vérifiée à chaque appel : changer le code évince les sessions ouvertes.
- **Limites** : en mémoire seulement (`creerLimiteur`), par IP : 10 codes faux par quart d'heure. Pas de compteur par
  adresse ni de plafond global sur la connexion : un tiers ne doit pas pouvoir fermer la porte aux relecteurs. Assumé,
  puisque le code n'est pas une barrière.
- **Écran du code** : texte bilingue propre (« Compte de relecture : saisissez le code d'accès à 6 chiffres des notes
  de relecture. / Review account: enter the 6-digit access code from the review notes. »).
- **Dans l'appli seulement** : dans un navigateur ordinaire, « Ce compte s'utilise dans l'application Elixir Pharma. »
- **Entrée depuis un état déconnecté seulement** : si une session existe (pharmacie, admin, reconnexion en cours), le
  ménage de la déconnexion est fait d'abord (oubli de l'appareil pour les notifications, documents du cache), attendu
  3 s au plus, puis purge et rechargement.
- **Fermer** = retirer `DEMO_OUVERT` **puis redéployer** ; cela évince aussi les relecteurs. Le jeton est sans état :
  une porte rouverte avec le même secret, ou un code remis à son ancienne valeur, rend valables les jetons déjà émis.
  **Pour évincer définitivement, changer `DEMO_JETON_SECRET`.**
- **Ouvrir** = `DEMO_OUVERT=1` (exactement le chiffre 1). Absent, vide ou `0` : fermé volontairement, sans trace. Toute
  autre valeur (« true », une espace en trop…) : fermé aussi, avec une ligne « porte mal configurée » dans les journaux.
- **Journal de la porte** (ni adresse, ni code, ni jeton) : `{ demo: "entree", magasin, jour }` à chaque entrée,
  `{ demo: "refus", jour }` quand une connexion atteint dix codes faux, « porte indisponible » si la porte casse.
- **Portée réelle de la limite** : dix codes faux par quart d'heure, par connexion (IPv4, ou préfixe IPv6 /64) et par
  instance de la fonction. Un tiers qui dispose de milliers d'adresses retrouve un code à six chiffres en quelques
  heures : le code n'est pas une barrière (§ 11), et ce qu'il ouvre ne contient que le catalogue inventé. Une connexion
  bloquée n'est jamais oubliée avant la fin de son quart d'heure. Pour écarter un tiers : retirer `DEMO_OUVERT`.
- **Secret** : tiré au hasard, jamais tapé à la main (`openssl rand -base64 32`). Un secret de moins de 32 caractères
  ou trop pauvre (moins de 12 caractères différents) laisse la porte fermée (« mal configurée »).

## 3. Ce que le relecteur voit

- **Mode installé avant React** (`src/demo/mode.js`, chargé à la demande par `main.jsx` quand le jeton rangé porte le
  préfixe) :
  - purge, à chaque démarrage, de tout le stockage hors d'une liste fermée (jeton, identité, état local de la
    démonstration) ;
  - remplacement de `fetch` et `sendBeacon` : tout appel à une fonction devient `demo?f=<fonction>`, toute autre
    origine est bloquée ; table fermée des noms connus, refus de démarrer sur un nom inconnu ;
  - `demo?f=etat` au démarrage : jeton refusé → purge et `location.replace("/")` (jamais un simple changement d'état) ;
  - si le morceau ne se charge pas : refus de démarrer, pas de repli sur le site réel ;
  - sur l'adresse de l'admin ou du CRM : le mode refuse de démarrer.
- **Bandeau permanent**, hors React : « Compte de relecture — aucune commande n'est transmise ».
- **Accueil** : officine au nom neutre, mises en avant et « À renouveler » fictifs, un menu à paliers. Les rubriques
  réelles (« Mounjaro / Wegovy », « Médicaments chers »…) sont retirées par une **liste blanche** appliquée après toute
  la fusion des menus : seules restent les rubriques déclarées par le jeu de démonstration. Masqués aussi :
  justificatifs, commandes groupées, péremption, accès API, « Étiquettes promo », « Catalogue PDF ».
- **Recherche et lecteur de code-barres** : moteur réel (`_recherche.js`, module pur) sur le jeu fictif. Trois codes
  d'exemple joints aux notes de relecture (deux EAN-13 en préfixe 2, réservé aux usages internes, et un DataMatrix).
  Une vraie boîte scannée → « absent du catalogue ».
- **Envoi d'une commande** : séquence du site inchangée ; `demo.js` reconstruit les lignes depuis le jeu (aucun texte
  libre accepté) et répond « enregistrée ».
- **Mes commandes** : huit commandes d'exemple à dates relatives (toujours récentes), plus celle du relecteur, gardée
  sur l'appareil, libellée « Commande d'exemple — enregistrée sur cet appareil, non transmise », puis « préparée » après
  quelques minutes.
- **Document PDF** : produit à la demande (`_demo-pdf.js`), filigrane « SPÉCIMEN », numéro `DEMO-…`, sans mentions
  légales ni en-tête de facture réelle.
- **Notifications** : activation normale (autorisation du téléphone) ; `demo.js` rend un appareil synthétique dans
  `statut` et `abonner` (sinon le site désinscrit l'appareil juste après l'activation) ; le bouton d'essai appelle
  `envoyerNatif` directement — vraie notification APNs / FCM, texte fixe, endpoint `apns:` ou `fcm:` seulement, rien
  d'écrit. Plafonds : 3 par 10 minutes par IP, 5 par jour et par appareil, 200 par jour au total (ce dernier ne ferme
  que ce bouton) ; un envoi qui n'aboutit pas n'est pas compté. L'essai n'exige aucune preuve de possession de
  l'appareil : il faut connaître le jeton complet d'un téléphone où l'appli est installée, pour un texte fixe et anodin.
- **Identifiant de l'officine** : `DEMO01`, volontairement non numérique. `_relais.js:452` et `RE_CIP` refusent ce qui
  n'est pas un CIP à chiffres : même en cas d'erreur, rien ne peut partir vers PharmaML.

### État gardé sur le téléphone

Commande envoyée, favoris, alertes « M'avertir du retour » et réglages de notification du relecteur ne sont stockés
nulle part chez Elixir. Le site joint à chaque appel l'en-tête `X-Demo-Etat` (liste fermée : codes du jeu, quantités,
horodatages ; aucun texte libre) ; `demo.js` le valide, écarte ce qui n'est pas conforme, et rend l'état complet après
chaque écriture. Le site le range tel quel. Les écritures partent une à la fois (deux écritures simultanées
s'écraseraient). L'état n'est pas signé : il ne contient que les données d'exemple du relecteur lui-même.

## 4. Catalogue sans médicament

- Source unique versionnée : `src/demo/jeu.js`, lue par `demo.js`, le banc d'essai, les captures et les tests.
- Une quarantaine de produits **inventés**, marque inventée unique, sans photo de produit réel, prix ronds, EAN-13 en
  préfixe 2, aucune allégation de santé.
- Les lectures publiques réelles (`products-get`, `stock-get`, `config-get`…) ne sont ni modifiées ni appelées en
  démonstration ; `demo.js` rend toujours une valeur explicite pour les réglages d'affichage et les promotions (sinon
  celles gardées dans le stockage resteraient affichées).

## 5. Étanchéité

| Sortie | Ce qui l'empêche |
|---|---|
| Tables de commandes, stock décrémenté, alertes de l'entrepôt | `order-save` réel refuse le jeton (401) avant l'INSERT ; le mode ne l'appelle même pas |
| E-mails internes ou clients | `send-email` refuse le jeton (401) ; la porte fermée ne rend jamais `unknown` |
| PharmaML, Odoo | aucune fonction de ce circuit n'accepte le jeton ; identifiant `DEMO01` non numérique |
| CRM, statistiques, quotas, suggestions | aucune écriture : rien n'atteint les tables lues par ces calculs |
| Notifications vers de vraies pharmacies | `demo.js` n'écrit ni ne lit `push_abonnements` |
| Données d'une vraie pharmacie | `demo.js` n'importe ni `auth.js`, ni `odoo.js`, ni `_relais.js` ; purge du stockage à chaque démarrage |
| Fonctions d'administration et du CRM | `demo.js` répond 403 `hors_demo` ; les vraies refusent le jeton |
| Fonction ajoutée demain | le jeton y est refusé d'office ; un test échoue si `src/` cite une fonction non classée |

Ceinture en plus : refus explicite du préfixe `elxdemo.` en tête de `verifySupabaseToken` (`auth.js`), `lireUtilisateur`
(`_chat-perimetre.js`) et `verifierCrm` (`_crm-acces.js`) — trois lignes, sans dépendre de la réponse de Supabase.

## 6. Fichiers

- **Créer** : `netlify/functions/demo.js`, `_demo-porte.js`, `_demo-pdf.js` ; `src/demo/jeu.js`, `mode.js`,
  `etat-local.js` ; `scripts/test-demo-*.mjs` ; `scripts/demo/parcours.mjs` (parcours de contrôle quotidien) ; planche
  des trois codes d'exemple.
- **Modifier** : `auth.js`, `_chat-perimetre.js`, `_crm-acces.js` (une ligne chacun) ; `pharmacy-otp-send.js`,
  `pharmacy-otp-verify.js` (une branche chacun) ; `src/main.jsx` ; `src/App.jsx` (écran du code, entrée, liste blanche
  des rubriques, déconnexion) ; `src/liens-outils.js` ; `scripts/banc/plugin.mjs` ; les fiches de `elixir-appli/stores/`.
- **Supabase** : rien. **Coquille** : rien, pas de nouveau binaire.
- **Variables Netlify** (portée Production) : `DEMO_OUVERT`, `DEMO_CODE_APPLE`, `DEMO_CODE_GOOGLE`, `DEMO_JETON_SECRET`.
  Posées à la main par Elixir ; jamais dans le dépôt (public), jamais dans une consigne.

## 7. Tests à écrire

1. Jeton : signature, expiration, âge maximal, empreinte du code, secret absent, jeton forgé.
2. Balayage : chaque fonction réelle appelée avec un jeton `elxdemo.` et un `fetch` espion → refus, aucune requête
   d'écriture vers Supabase, Odoo, la messagerie ou le relais.
3. `demo.js` : chaque route avec un `fetch` qui lève (sauf APNs / FCM, injectés en doublures) ; graphe d'imports sans
   `auth`, `odoo`, `_relais` ; hôte hors `SITE_HOSTS` → refus.
4. Porte : variables absentes → mêmes appels qu'aujourd'hui pour une pharmacie ; adresse du suffixe → jamais Supabase,
   jamais `unknown`, jamais `success: true` ; code mal formé → porte « mal configurée ».
5. Catalogue : aucun code en 3400, aucun CIP du site, mots interdits (mg, comprimé, gélule, vaccin, noms des rubriques
   réelles), clé de contrôle juste ; `DEMO01` refusé par les deux contrôles de CIP ; les trois codes passent le lecteur.
6. Contrat : forme de chaque réponse comparée à celle des vraies fonctions ; scénario complet des notifications
   (activer, statut, essai, relance, désactiver) ; horloge à J + 60, exemples toujours récents.
7. Front, sur le bundle construit : stockage rempli de valeurs réelles puis entrée → aucun libellé réel au premier
   rendu ; tout appel réécrit ; déconnexion → stockage vide.
8. Statique : toute fonction citée dans `src/` (y compris par l'assistant et les notifications) est classée.

## 8. Risques résiduels

- Le code est public : n'importe qui peut voir le jeu fictif et s'envoyer la notification d'essai sur un téléphone
  qu'il possède. Rien d'autre.
- Le catalogue et les prix réels sont déjà lisibles **sans connexion** (`products-get`, `stock-get` sont publics) :
  hors de ce chantier, mais à connaître.
- Dérive : `demo.js` imite la forme des vraies réponses ; parades : tests 6 et 8, parcours quotidien.
- À constater sur de vrais téléphones : notification d'essai, PDF, lecteur, purge au lancement.
- Une variable Netlify modifiée ne prend effet qu'après un redéploiement.

## 9. Lots et ordre

0. **Commit du chantier de l'appli** sur la branche `appli-stores` (49 fichiers aujourd'hui non commités) : les lots 2
   à 4 en dépendent (`_push-natif.js`, `src/natif/*`).
1. Ceinture (trois lignes) + tests 1 et 2. Sans effet visible.
2. `jeu.js`, `_demo-pdf.js`, `demo.js` (variables absentes : 404) + tests 3, 5, 6.
3. Porte, variables toujours absentes + test 4.
4. Front : `mode.js`, écran du code, liste blanche, banc + tests 7 et 8, budget du bundle.
5. Porte et front partent **dans la même mise en ligne**. Puis variables posées, essais sur vrais iPhone et Android.
6. Parcours quotidien, planche des codes, notes de relecture, fiches des stores.

Règle de retour arrière (reprise dans `docs/appli-stores.md` § 11.h) : retirer `DEMO_OUVERT` avant tout retour à une
version antérieure du site.

## 10. Décisions d'Elixir

1. Suffixe des adresses de relecture (proposé `@relecture.elixirpharma.fr`).
2. Nom de l'officine fictive, marque et liste des produits inventés, prix ; **validation écrite du pharmacien
   responsable** (aucun médicament, aucune allégation).
3. Libellé du bandeau : « Compte de relecture » (recommandé) ou « Démonstration ».
4. Entrée dans l'appli seulement (recommandé), pas depuis le site.
5. Code permanent, changé seulement sur incident (recommandé).
6. Suivi par un relevé quotidien avec seuil d'anomalie, plutôt qu'une alerte à chaque connexion (recommandé).
7. Commande, favoris et alertes du relecteur gardés sur son téléphone : la fiche Google ne peut plus dire que « toutes
   les fonctions sont identiques » — à réécrire.
8. Suppression de compte : simulée pour ce compte, quand l'écran existera (lot 8).

## 11. Failles trouvées par les contre-vérifications, et réponse

| Faille | Réponse retenue |
|---|---|
| Porte au format d'une vraie connexion : un front ancien ouvrirait une session montrant le catalogue réel | jamais `success: true` ni `token` (§ 2) ; porte et front livrés ensemble |
| Porte fermée → `unknown` → vrai e-mail interne | réponse bilingue dédiée, suffixe testé avant tout (§ 2) |
| `statut` sans appareil : le site désinscrit le téléphone après l'activation | appareil synthétique (§ 3), scénario complet au test 6 |
| Essai par `envoyerAAppareils` : dépend de VAPID, accepte un endpoint web | `envoyerNatif` direct, `apns:` / `fcm:` seulement, plafond global du bouton |
| Changer le code n'évince personne ; aperçus avec les variables de production | empreinte du code dans le jeton, âge maximal, hôtes de `SITE_HOSTS`, portée Production |
| Limite par IP contournable, écritures dans `kv_store` | le code n'est pas une barrière ; limiteur en mémoire, journal agrégé par jour |
| Purge faite par la page réelle avant le rechargement | purge par `mode.js` à chaque démarrage, liste blanche des clés et des rubriques |
| Abonnement natif d'une vraie pharmacie conservé | ménage de la déconnexion avant l'entrée, clé des préférences natives purgée |
| Refus en cours de session → écran de connexion muet | purge puis rechargement complet ; fonction inconnue → `{}` |
| Repli de CIP « 0000001 » | supprimé : `DEMO01` seulement |
| Lot 2 dépendant du chantier non commité | étape 0 (§ 9) |

## 12. Approches écartées

- **Utilisateur Supabase marqué** (ancienne § 10.e) : distribue une vraie session à qui connaît le code ; les versions
  anciennes du site et les aperçus ne connaissent pas la garde ; clé de service à la porte.
- **Officine fictive dans les tables** : ouverte par défaut — une ligne `elixir_pharmacies` valide fait du compte public
  un client pour toute fonction non protégée ; une trentaine de fonctions réelles à modifier, pollution des statistiques.
- **Démonstration entièrement dans le front** : ne prouve rien du serveur, notification locale donc nouveau greffon et
  nouveau binaire, jeu embarqué dans le bundle de toutes les pharmacies.

## 13. État du code (22/12/2026) et écarts par rapport à la conception

Écrit par lots, chacun relu, testé, puis attaqué par des relecteurs indépendants dont les constats ont été reproduits
avant correction. Consignes et comptes rendus : hors dépôt (dossier de travail du chantier).

| Lot | Contenu | Tests |
|---|---|---|
| 7a | `_demo-jeton.js`, ceinture (`auth.js`, `_chat-perimetre.js`, `_crm-acces.js`), `estHoteSite` | `test-demo-jeton`, `test-demo-balayage` (toutes les fonctions du site, jeton de démonstration ≡ jeton invalide) |
| 7b | `src/demo/jeu.js`, `src/demo/routes.js`, `demo.js`, `_demo-etat.js`, `_demo-notif.js`, `_demo-pdf.js`, `_push-charge.js` | `test-demo-fonction`, `test-demo-catalogue`, `test-demo-contrat` |
| 7c | `_demo-porte.js`, branche dans `pharmacy-otp-send.js` et `pharmacy-otp-verify.js` | `test-demo-porte` |
| 7d | `src/demo/actif.js`, `mode.js`, `etat-local.js`, `main.jsx`, `App.jsx`, banc local | `test-demo-front` |
| 8a | Route `compte-suppression` : demande fictive sans envoi ni écriture | `test-compte-suppression`, `test-demo-contrat` |

Supprimer mon compte (« Mon compte », lot 8) : demande d'exemple, rien n'est envoyé ni supprimé ; le relecteur est
seulement déconnecté, et peut se reconnecter avec la même adresse.

Écarts assumés :

- **`_push.js`** : `charge()` et `creerLimiteur()` déplacées telles quelles dans `_push-charge.js` (réexportées), pour que
  `demo.js` n'embarque ni `_push.js` ni la bibliothèque Web Push.
- **Écritures publiques existantes**, relevées par le balayage et sans lien avec le jeton : `send-email` envoie un
  e-mail interne « identité non vérifiée » sans session ; `search-track` enregistre une recherche pour un identifiant
  quelconque ; `submit-order` et `api-v1` journalisent les appels refusés ; plusieurs fonctions planifiées répondent à
  un appel direct. Le mode relecture ne les appelle jamais (tout passe par `demo`). Hors chantier, à connaître.
- **Catalogue** : 40 produits inventés, marque « Exemple & Cie », cinq rubriques (« Atelier toilette », « Carnet du
  visage », « Coin des petits », « Rituel du sourire », « Objets du quotidien »). Par prudence : aucun dentifrice,
  aucun produit appliqué sur la peau d'un enfant, aucun nom à lecture cosmétique ou médicale. **Liste à valider par
  écrit par le pharmacien responsable avant toute soumission.**
- **Revue finale (22/12)** : aucune régression trouvée pour les vraies pharmacies ; corrigés : éviction de la table
  des essais, journal de la porte, file d'écritures limitée aux quatre routes qui modifient l'état (favoris, alertes,
  commande, notifications) avec abandon et délai de 20 s, corps des requêtes sur les anciens moteurs Android, session
  réelle jamais gardée sous l'identité de relecture, libellés sur téléphone, classement de l'accueil marqué « aperçu ».
- **Restes** : parcours de contrôle quotidien, planche des trois codes d'exemple, notes de relecture et fiches des
  stores (lot 6) ; essais sur de vrais téléphones (notification d'essai, PDF, lecteur de code-barres).
