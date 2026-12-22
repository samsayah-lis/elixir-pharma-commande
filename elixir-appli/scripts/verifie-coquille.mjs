import { readFileSync, readdirSync, statSync, realpathSync } from 'node:fs';
import { dirname, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lire = (chemin) => readFileSync(resolve(racine, chemin), 'utf8');
let echecs = 0;
let controles = 0;
function verifier(message, controle) {
  controles++;
  try {
    if (!controle()) throw new Error('Contrôle non satisfait');
    console.log(`✓ ${message}`);
  } catch {
    echecs++;
    console.error(`✗ ${message}`);
  }
}
const configuration = () => JSON.parse(lire('capacitor.config.json'));
const horsLigne = () => lire('www/hors-ligne.html');
const projet = () => lire('ios/App/App.xcodeproj/project.pbxproj');

verifier("L'adresse SITE correspond à server.url", () => {
  const sites = [...horsLigne().matchAll(/\bconst\s+SITE\s*=\s*(["'])(.*?)\1/g)];
  return sites.length === 1 && sites[0][2].replace(/\/$/, '') === configuration().server.url.replace(/\/$/, '');
});
verifier('La page hors-ligne ne référence aucune ressource externe', () => {
  const html = horsLigne();
  // Refuser aussi les ressources relatives : Android ne sert que cette page locale.
  const attributs = [...html.matchAll(/\b(src|href|srcset|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)];
  const urls = [...html.matchAll(/\burl\s*\(\s*(["']?)(.*?)\1\s*\)/gi)];
  return attributs.every((m) => m[1].toLowerCase() === 'href' && /^(mailto:|tel:)/i.test(m[2] ?? m[3] ?? m[4]))
    && urls.every((m) => /^data:/i.test(m[2])) && !/@import\b/i.test(html);
});
verifier('La page hors-ligne ne contient pas location.reload', () => !/location\s*\.\s*reload\b/.test(horsLigne()));
verifier('server.errorPath désigne un fichier existant dans www/', () => {
  const www = realpathSync(resolve(racine, 'www'));
  const fichier = realpathSync(resolve(www, configuration().server.errorPath));
  const chemin = relative(www, fichier);
  return chemin !== '' && !chemin.startsWith(`..${sep}`) && chemin !== '..' && !chemin.startsWith(sep) && statSync(fichier).isFile();
});
verifier('server.url est en https, sans trafic en clair ni session de test', () => {
  const { server } = configuration();
  return /^https:\/\/[a-z0-9.-]+$/.test(server.url) && server.cleartext !== true && !('allowNavigation' in server);
});
verifier('Les copies iPhone et Android de la configuration et des pages locales sont à jour (npx cap sync)', () => {
  const sansListe = (o) => { const { packageClassList, ...reste } = o; return JSON.stringify(reste); };   // liste ajoutée par cap sync (iPhone)
  const attendu = sansListe(configuration());
  return [['ios/App/App/capacitor.config.json', 'ios/App/App/public'], ['android/app/src/main/assets/capacitor.config.json', 'android/app/src/main/assets/public']]
    .every(([copie, pages]) => sansListe(JSON.parse(lire(copie))) === attendu
      && readdirSync(resolve(racine, 'www')).filter((f) => f.endsWith('.html')).every((f) => lire(`www/${f}`) === lire(`${pages}/${f}`)));
});
verifier("iPhone : la page reste dans la zone sûre (App.swift), sans contentInset dans la configuration", () => {
  const swift = lire('ios/App/App/App.swift');
  const vue = swift.match(/CapacitorView\(\)([\s\S]*?)\n\s*\}/);
  // seule exception admise sur la vue web : le clavier ; les bandes pétrole sont peintes derrière elle
  return !!vue && !/ignoresSafeArea\(\s*\)|ignoresSafeArea\(\.all|\.container/.test(vue[1])
    && /Color\([^)]*\)\s*\.ignoresSafeArea\(\)/.test(swift) && !configuration().ios?.contentInset;
});
verifier("Info.plist contient l'usage de la caméra et la région fr", () => {
  const plist = lire('ios/App/App/Info.plist');
  return /<key>NSCameraUsageDescription<\/key>\s*<string>[^<]+<\/string>/.test(plist)
    && /<key>CFBundleDevelopmentRegion<\/key>\s*<string>fr<\/string>/.test(plist);
});
verifier('Le manifeste de confidentialité existe et figure dans les ressources Xcode', () => {
  lire('ios/App/App/PrivacyInfo.xcprivacy');
  const pbx = projet();
  const ref = pbx.match(/([A-F0-9]{24}) \/\* PrivacyInfo\.xcprivacy \*\/ = \{isa = PBXFileReference;/)?.[1];
  const build = pbx.match(new RegExp(`([A-F0-9]{24}) /\\* PrivacyInfo\\.xcprivacy in Resources \\*/ = \\{isa = PBXBuildFile; fileRef = ${ref} `))?.[1];
  const ressources = pbx.match(/isa = PBXResourcesBuildPhase;[\s\S]*?files = \(([\s\S]*?)\);/)?.[1];
  const groupes = [...pbx.matchAll(/isa = PBXGroup;[\s\S]*?children = \(([\s\S]*?)\);/g)];
  return !!ref && !!build && ressources?.includes(build) && groupes.some((m) => m[1].includes(ref));
});
verifier('Le manifeste de confidentialité déclare les données recueillies (stores/fiche-app-store.md § 8), sans suivi', () => {
  const m = lire('ios/App/App/PrivacyInfo.xcprivacy');
  const types = [...m.matchAll(/<string>NSPrivacyCollectedDataType([A-Za-z]+)<\/string>/g)].map((x) => x[1]).filter((t) => !t.startsWith('Purpose'));
  return ['EmailAddress', 'UserID', 'DeviceID', 'PurchaseHistory'].every((t) => types.includes(t))
    && !/<key>NSPrivacyCollectedDataTypeTracking<\/key>\s*<true\/>/.test(m) && /<key>NSPrivacyTracking<\/key>\s*<false\/>/.test(m);
});
verifier("Android : appareil photo facultatif et appli d'appareil photo déclarée (justificatifs)", () => {
  const m = lire('android/app/src/main/AndroidManifest.xml');
  return /<uses-feature android:name="android\.hardware\.camera" android:required="false"/.test(m)
    && /<queries>[\s\S]*android\.media\.action\.IMAGE_CAPTURE[\s\S]*<\/queries>/.test(m);
});
verifier('Android : aucune version publiable sans Firebase, et le binaire annonce Firebase au site (plugin Coquille)', () =>
  /GradleException\("android\/app\/google-services\.json manque/.test(lire('android/app/build.gradle'))
  && /registerPlugin\(CoquillePlugin\.class\);[\s\S]*super\.onCreate/.test(lire('android/app/src/main/java/fr/elixirpharma/commande/MainActivity.java'))
  && /@CapacitorPlugin\(name = "Coquille"[,)]/.test(lire('android/app/src/main/java/fr/elixirpharma/commande/CoquillePlugin.java')));
verifier('Les droits APNs existent et sont référencés dans les deux configurations Xcode', () => {
  lire('ios/App/App/App.entitlements');
  const pbx = projet();
  return /isa = PBXFileReference;[^\n]*path = App\.entitlements;/.test(pbx)
    && [...pbx.matchAll(/CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements;/g)].length === 2;
});
verifier('La sauvegarde Android est désactivée', () => /<application\b[^>]*\bandroid:allowBackup\s*=\s*"false"/s.test(lire('android/app/src/main/AndroidManifest.xml')));
for (const nom of ['firebase_messaging_auto_init_enabled', 'firebase_analytics_collection_enabled']) {
  verifier(`Android : ${nom} est désactivé`, () => {
    const balises = lire('android/app/src/main/AndroidManifest.xml').match(/<meta-data\b[^>]*>/g) ?? [];
    const correspondantes = balises.filter((balise) => balise.includes(`android:name="${nom}"`));
    return correspondantes.length === 1 && /android:value="false"/.test(correspondantes[0]);
  });
}
verifier('Aucun fichier de clés ou de configuration privée dans la coquille (hors node_modules)', () => {
  // même liste que .gitignore (dépôt public)
  const interdits = /(?:\.(?:jks|keystore|p8|p12|pem|cer|mobileprovision)$|^(?:google-services\.json|GoogleService-Info\.plist|keystore\.properties)$|service-account.*\.json$|firebase-adminsdk.*\.json$|^\.env)/i;
  function parcourir(dossier) {
    let valide = true;
    for (const entree of readdirSync(dossier, { withFileTypes: true })) {
      if (entree.name === 'node_modules' && entree.isDirectory()) continue;
      if (interdits.test(entree.name)) {
        console.error(`  Fichier interdit : ${relative(racine, resolve(dossier, entree.name))}`);
        valide = false;
      }
      // Ne pas suivre de liens vers des dossiers extérieurs au projet.
      if (entree.isDirectory() && !parcourir(resolve(dossier, entree.name))) valide = false;
    }
    return valide;
  }
  return parcourir(racine);
});
console.log(echecs ? `Résultat : ${echecs} contrôle(s) en échec sur ${controles}.` : `Résultat : ${controles} contrôles réussis.`);
process.exitCode = echecs ? 1 : 0;
