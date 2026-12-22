# Elixir Pharma — coquille native

Cette coquille Capacitor 9.2 affiche le site de commande en ligne, avec une page
hors-ligne autonome. Elle ne contient aucune règle de commande. Première version :
iPhone et Android. Voir la [conception, notamment le § 10 a](../elixir-commande/docs/appli-stores.md).

Prérequis : Node.js 24 et npm, macOS avec Xcode 27 et ses outils pour iOS,
Java 21 et kit Android (SDK API 37, outils de compilation) pour Android.

Depuis ce dossier, lorsque le réseau et les caches de compilation sont disponibles :

```sh
npm ci
npm run sync
npm run verifie
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
(cd android && ./gradlew assembleDebug)
```

La commande iOS compile pour le simulateur sans signature. Les archives destinées
aux stores nécessitent les comptes et signatures d'Elixir, configurés hors dépôt.
Le droit APNs est initialisé à `development` ; le profil de distribution et les
droits de l'archive devront être vérifiés avant publication. Le manifeste de
confidentialité (`PrivacyInfo.xcprivacy`) déclare les données de
`stores/fiche-app-store.md` § 8 : les deux doivent rester alignés. Les canaux de
notification Android sont créés par le site (`src/natif/notifications-natif.js`).

Android sans `android/app/google-services.json` (fichier jamais commité) :
la version de test se construit, les notifications restent fermées (le plugin
maison `Coquille` l'annonce au site), et Gradle refuse toute version publiable
(`assembleRelease`, `bundleRelease`).

Ne jamais déposer de clés, keystore, certificats privés, profils de provisionnement,
`keystore.properties`, `google-services.json`, `GoogleService-Info.plist`, `.p8`,
`.p12` ou fichiers `.env`. Elixir conserve ces éléments dans son stockage sécurisé
**hors dépôt** et les fournit localement au moment de la signature/configuration.

`cap sync` réécrit les fichiers suivants : ne pas les éditer à la main.

- `ios/App/App/capacitor.config.json`, `ios/App/App/config.xml`, `ios/App/App/public/`
- `ios/App/CapApp-SPM/`
- `android/app/src/main/assets/`
- `android/capacitor.settings.gradle`, `android/app/capacitor.build.gradle`

Après modification de `www/`, relancer la synchronisation avant compilation.
Le contrôle `verifie` compare notamment l'adresse hors-ligne avec `server.url`
et recherche les fichiers interdits sans lire leur contenu.

`npm run visuels` régénère les icônes et écrans de lancement depuis `visuels/` sur macOS avec Chrome et `sips` ; `CHROME` permet de choisir un autre exécutable Chrome.
