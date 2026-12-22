import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pagesLegales, { rendre, PAGES, page } from "./pages-legales-plugin.mjs";
const chemin = nom => new URL(`../${nom}`, import.meta.url);
const lire = nom => readFileSync(chemin(nom), "utf8");
const { titre, html } = rendre('# Essai\n\n<script>alert("x")</script> &\n\n## Éléments\n\n## Éléments\n\n- **gras**\n- suite\n\n1. premier\n2. second\n\n| a | b |\n|---|---|\n| <img> | c |\n\n[mail](mailto:a@b.fr) [tel](tel:+33123) [page](/test/) [danger](javascript:alert) [web](https://exemple.fr) [distant](//exemple.fr)');
assert.equal(titre, "Essai");
assert(html.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp;"));
assert(html.includes('<h2 id="elements">') && html.includes('<h2 id="elements-2">'));
assert(html.includes('<ul><li><strong>gras</strong></li><li>suite</li></ul>'));
assert(html.includes('<ol><li>premier</li><li>second</li></ol>'));
assert(html.includes('class="tableau"') && html.includes('<th scope="col">a</th>') && html.includes('<td data-th="a">&lt;img&gt;</td>'));   // data-th : titre de la colonne, affiché sur téléphone
for (const cible of ['mailto:a@b.fr', 'tel:+33123', '/test/']) assert(html.includes(`href="${cible}"`));
assert(!/href="(?:javascript:|https:|\/\/)/.test(html));
assert(html.includes('danger web distant'));
assert(!rendre('[x](/\\evil) [y](/a"onclick="bad)').html.includes('onclick="bad"'));
const emis = new Map();
pagesLegales().generateBundle.call({ emitFile: f => emis.set(f.fileName, f.source) });
let middleware;
pagesLegales().configureServer({ middlewares: { use: fn => { middleware = fn; } } });
for (const [nom, source] of Object.entries(PAGES)) {
  const doc = page(nom), md = lire(source);
  assert.equal((doc.match(/<h1>/g) || []).length, 1);
  for (const h of md.matchAll(/^## (.+)$/gm)) assert(doc.includes(rendre(`## ${h[1]}`).html));
  for (const texte of ['925 224 172', '53 rue des Fontenelles', 'pharmacien@elixirpharma.fr', 'href="/"', 'noindex, nofollow, noarchive, noai, noimageai']) assert(doc.includes(texte), `${nom}: ${texte}`);
  assert(!/<script|\[À |\{\{/.test(doc));
  // Sans viewport-fit=cover : dans l'appli Android, Capacitor garde alors ses bandes sous la barre d'état (comme pour le site).
  assert(!doc.includes('viewport-fit'), `${nom}: viewport-fit`);
  // Apple 2.3.10 : la page s'ouvre dans l'appli iPhone, elle ne nomme aucun système de téléphone.
  assert(!/android|iphone/i.test(doc), `${nom}: système de téléphone nommé`);
  // Un nombre et son unité ne se séparent pas en fin de ligne (espace insécable).
  assert(!/\d (?:chiffres|ans?|jours?|mois|minutes?|heures?)(?![a-zà-ÿ])/i.test(doc), `${nom}: nombre séparable de son unité`);
  // Le convertisseur ne connaît qu'un petit Markdown : rien de ce qu'il ignore ne doit rester dans la page.
  const corpsPage = doc.slice(doc.indexOf('<main'), doc.indexOf('</main>'));
  assert.equal((corpsPage.match(/<a href=/g) || []).length, (md.match(/\]\(/g) || []).length, `${nom}: liens`);
  assert(!/\*\*|\]\(|<p>#|<p>\||<td[^>]*>\s*\|/.test(corpsPage), `${nom}: Markdown non converti`);
  for (const m of doc.matchAll(/(?:src|href)="([^"]+)"/g)) assert(/^(\/(?!\/)|#|mailto:|tel:)/.test(m[1]), m[1]);
  for (const m of doc.matchAll(/url\("([^"]+)"\)/g)) assert(m[1].startsWith('/legal/'));
  const autre = nom.startsWith('confidentialite') ? 'supprimer-mon-compte' : 'confidentialite';
  assert(doc.includes(`href="/${autre}/"`));
  assert.equal(emis.get(nom), doc);
  for (const suffixe of ['', '/', '/?test=1']) {
    let contenu, type;
    middleware({ url: '/' + nom.split('/')[0] + suffixe }, { setHeader: (k, v) => { if (k === 'Content-Type') type = v; }, end: v => { contenu = v; } }, () => assert.fail('route manquée'));
    assert.equal(contenu, doc); assert.equal(type, 'text/html; charset=utf-8');
  }
}
for (const police of ['legal/ibm-plex-sans.woff2', 'legal/poppins-600.woff2']) {
  assert(emis.get(police).length > 1000);
  middleware({ url: '/' + police }, { setHeader() {}, end: v => assert.deepEqual(v, emis.get(police)) }, () => assert.fail('police manquée'));
}
let suite = false;
middleware({ url: '/inconnue' }, {}, () => { suite = true; }); assert(suite);
console.log('✓ Markdown sûr, deux pages, middleware et polices locales');
