// macOS : node scripts/genere-visuels.mjs (ou npm run visuels).
// Aucun paquet ni accès réseau ; CHROME peut désigner un autre exécutable.
import { execFileSync } from 'node:child_process';
import { inflateSync } from 'node:zlib';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const RES = 'android/app/src/main/res';
const ASSETS = 'ios/App/App/Assets.xcassets';
const sorties = [];
function ajouter(source, sortie, largeur, hauteur = largeur, opaque = false) {
  sorties.push({ source, sortie, largeur, hauteur, opaque });
}

// Dimensions relevées avec sips sur les ressources Capacitor d'origine.
ajouter('icone', `${ASSETS}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024, 1024, true);
// Lancement iPhone : fond pétrole du storyboard + croix de 160 points (au lieu de trois images de 2 732 px)
for (const [suffixe, cote] of [['', 160], ['@2x', 320], ['@3x', 480]]) {
  ajouter('croix', `${ASSETS}/Croix.imageset/croix${suffixe}.png`, cote);
}
const densites = [
  ['mdpi', 48, 108, 24, 480, 320],
  ['hdpi', 72, 162, 36, 800, 480],
  ['xhdpi', 96, 216, 48, 1280, 720],
  ['xxhdpi', 144, 324, 72, 1600, 960],
  ['xxxhdpi', 192, 432, 96, 1920, 1280],
];
for (const [densite, icone, premierPlan, notification, paysageL, paysageH] of densites) {
  ajouter('icone', `${RES}/mipmap-${densite}/ic_launcher.png`, icone, icone, true);
  ajouter('icone-ronde', `${RES}/mipmap-${densite}/ic_launcher_round.png`, icone);
  ajouter('premier-plan', `${RES}/mipmap-${densite}/ic_launcher_foreground.png`, premierPlan);
  ajouter('notification', `${RES}/drawable-${densite}/ic_notification.png`, notification);
  ajouter('lancement', `${RES}/drawable-land-${densite}/splash.png`, paysageL, paysageH, true);
  ajouter('lancement', `${RES}/drawable-port-${densite}/splash.png`, paysageH, paysageL, true);
}
ajouter('lancement', `${RES}/drawable/splash.png`, 480, 320, true);

function executer(programme, args) {
  try {
    return execFileSync(programme, args, { encoding: 'utf8', timeout: 60_000, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (erreur) {
    throw new Error(`${programme} : ${erreur.code || erreur.signal || `sortie ${erreur.status}`}\n${erreur.stderr || erreur.message}`);
  }
}
function informations(fichier) {
  const info = executer('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', '-g', 'hasAlpha', fichier]);
  return {
    largeur: Number(/pixelWidth:\s*(\d+)/.exec(info)?.[1]),
    hauteur: Number(/pixelHeight:\s*(\d+)/.exec(info)?.[1]),
    alpha: /hasAlpha:\s*(yes|no)/.exec(info)?.[1],
  };
}

// Part des pixels qui portent le motif : opaques (image transparente) ou différents du coin (image à fond plein).
// Une capture prise avant le dessin donne une image vide aux bonnes dimensions : ce contrôle la refuse.
function partDuMotif(fichier) {
  const d = readFileSync(fichier);
  let i = 8, largeur = 0, hauteur = 0, type = 0;
  const morceaux = [];
  while (i < d.length) {
    const n = d.readUInt32BE(i), nom = d.toString('latin1', i + 4, i + 8);
    if (nom === 'IHDR') { largeur = d.readUInt32BE(i + 8); hauteur = d.readUInt32BE(i + 12); type = d[i + 17]; }
    if (nom === 'IDAT') morceaux.push(d.subarray(i + 8, i + 8 + n));
    i += 12 + n;
  }
  const o = type === 6 ? 4 : type === 2 ? 3 : 0;
  if (!o) throw new Error(`PNG de type ${type} inattendu`);
  const brut = inflateSync(Buffer.concat(morceaux)), pas = largeur * o + 1;
  let avant = Buffer.alloc(largeur * o), coin = null, motif = 0;
  for (let y = 0; y < hauteur; y++) {
    const f = brut[y * pas], l = Buffer.from(brut.subarray(y * pas + 1, (y + 1) * pas));
    for (let x = 0; x < l.length; x++) {
      const a = x >= o ? l[x - o] : 0, b = avant[x], c = x >= o ? avant[x - o] : 0;
      if (f === 1) l[x] = (l[x] + a) & 255;
      else if (f === 2) l[x] = (l[x] + b) & 255;
      else if (f === 3) l[x] = (l[x] + ((a + b) >> 1)) & 255;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); l[x] = (l[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
    }
    coin ||= [l[0], l[1], l[2]];
    for (let x = 0; x < l.length; x += o) {
      if (o === 4 ? l[x + 3] > 200 && (coin.length === 3 && brut.length && (l[x] > 150)) : Math.abs(l[x] - coin[0]) + Math.abs(l[x + 1] - coin[1]) + Math.abs(l[x + 2] - coin[2]) > 90) motif++;
    }
    avant = l;
  }
  return motif / (largeur * hauteur);
}

let dossier;
let etape = 'Vérification des outils (Chrome et sips)';
let ecrits = 0;
try {
  executer(CHROME, ['--version']);
  executer('sips', ['--version']);
  dossier = mkdtempSync(join(tmpdir(), 'elixir-visuels-'));
  for (const [index, sortie] of sorties.entries()) {
    const { source, largeur, hauteur, opaque } = sortie;
    etape = `Rendu de ${sortie.sortie} (${largeur}×${hauteur})`;
    // Chrome sans interface rend mal les très petites fenêtres (images vides à 96 et 108 px) : chaque image est
    // dessinée en grand (petit côté de 512 px au moins, facteur entier), puis réduite par sips.
    const facteur = Math.max(1, Math.ceil(512 / Math.min(largeur, hauteur)));
    const L = largeur * facteur, H = hauteur * facteur;
    const svg = readFileSync(join(APP, 'visuels', `${source}.svg`)); // dessiné en ligne dans la page
    const page = join(dossier, 'rendu.html');
    // Le SVG carré reste entier et centré : croix à 18 % du petit côté
    // pour les écrans rectangulaires, avec fond pétrole jusqu'aux bords.
    writeFileSync(page, `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${opaque ? '#0f2d3d' : 'transparent'}}
      svg{display:block;width:${L}px;height:${H}px}
      </style></head><body>${svg.toString('utf8')}</body></html>`);
    sortie.temporaire = join(dossier, `${index}.png`);
    executer(CHROME, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${join(dossier, 'profil')}`, '--hide-scrollbars', '--force-device-scale-factor=1',
      // Désactiver les services de fond et bloquer toute résolution réseau.
      '--disable-background-networking', '--disable-component-update', '--disable-sync',
      '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND',
      `--default-background-color=${opaque ? '0f2d3dff' : '00000000'}`,
      `--window-size=${L},${H}`, `--screenshot=${sortie.temporaire}`, pathToFileURL(page).href,
    ]);
    if (facteur > 1) executer('sips', ['-z', String(hauteur), String(largeur), sortie.temporaire]);
    let info = informations(sortie.temporaire);
    if (opaque && info.alpha === 'yes') {
      // Apple refuse même un canal alpha entièrement opaque.
      const jpeg = join(dossier, `${index}.jpg`);
      executer('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '100', sortie.temporaire, '--out', jpeg]);
      executer('sips', ['-s', 'format', 'png', jpeg, '--out', sortie.temporaire]);
      info = informations(sortie.temporaire);
    }
    if (info.largeur !== largeur || info.hauteur !== hauteur || info.alpha !== (opaque ? 'no' : 'yes')) {
      throw new Error(`Rendu invalide : ${info.largeur}×${info.hauteur}, hasAlpha: ${info.alpha}; attendu ${largeur}×${hauteur}, hasAlpha: ${opaque ? 'no' : 'yes'}.`);
    }
    const part = partDuMotif(sortie.temporaire);
    if (!(part > 0.005 && part < 0.6)) throw new Error(`Rendu vide ou plein : le motif couvre ${(part * 100).toFixed(2)} % de l'image.`);
    console.log(`✓ Vérifié : ${sortie.sortie} — ${largeur}×${hauteur}, hasAlpha: ${info.alpha}, motif ${(part * 100).toFixed(1)} %`);
  }
  // Ne remplacer les ressources qu'après validation de tous les rendus.
  for (const sortie of sorties) {
    etape = `Écriture de ${sortie.sortie}`;
    const destination = join(APP, sortie.sortie);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(sortie.temporaire, destination);
    ecrits++;
    console.log(`Écrit : ${sortie.sortie}`);
  }
  console.log(`Résumé : ${ecrits} PNG écrits et vérifiés ; dimensions exactes, icône iPhone sans canal alpha.`);
} catch (erreur) {
  console.error(`ÉCHEC — ${etape}\n${erreur.message}\nCHROME peut définir le chemin de Chrome ; sips nécessite macOS. Si le bac à sable bloque Chrome, relancer hors bac à sable.`);
  console.error(`Résumé : ${ecrits}/${sorties.length} PNG écrits. ${ecrits === 0 ? 'Les images du projet restent intactes.' : 'Relancer pour terminer les écritures.'}`);
  process.exitCode = 1;
} finally {
  if (dossier) rmSync(dossier, { recursive: true, force: true });
}
