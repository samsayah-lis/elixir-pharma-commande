// ── Pages publiques « Politique de confidentialité et mentions légales » et « Supprimer mon compte » : plugin Vite ──
// Exigées par l'App Store et Google Play (docs/appli-stores.md). Les textes sont dans legal/*.md (seule source, relue par
// Elixir) ; ce plugin les rend en HTML dans legal/gabarit.html, hors du bundle React : /confidentialite/ et
// /supprimer-mon-compte/ au build (fichiers réels, servis par Netlify avant le repli sur index.html) comme en
// développement. Aucun script, aucune ressource externe : les deux polices de la charte sont émises à nom fixe (/legal/).
// Le convertisseur ne connaît que : # et ##, paragraphes, listes, tableaux, **gras**, liens mailto:, tel: et /chemin.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PAGES = {
  "confidentialite/index.html": "legal/confidentialite.md",
  "supprimer-mon-compte/index.html": "legal/supprimer-mon-compte.md",
};
const POLICES = {
  "legal/ibm-plex-sans.woff2": "node_modules/@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2",
  "legal/poppins-600.woff2": "node_modules/@fontsource/poppins/files/poppins-latin-600-normal.woff2",
};
const lire = nom => readFileSync(join(APP, nom));
const echapper = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// Analyse les marqueurs avant échappement : aucun HTML fourni par le Markdown n'est exécuté.
function inline(s) {
  const motif = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*/g;
  let html = "", fin = 0;
  for (const m of s.matchAll(motif)) {
    html += echapper(s.slice(fin, m.index));
    if (m[3]) html += `<strong>${echapper(m[3])}</strong>`;
    else {
      // Refuse aussi les URL protocol-relative et les antislashs interprétés comme des slashs.
      const sur = /^(mailto:|tel:|\/(?!\/))/.test(m[2]) && !/[\\\s\u0000-\u001f]/.test(m[2]);
      html += sur ? `<a href="${echapper(m[2])}">${inline(m[1])}</a>` : inline(m[1]);
    }
    fin = m.index + m[0].length;
  }
  return html + echapper(s.slice(fin));
}
export function rendre(markdown) {
  const lignes = markdown.replace(/\r/g, "").split("\n"), sortie = [], ids = new Map();
  let titre = "";
  const cellules = l => l.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
  const bloc = l => /^(#{1,2} |[-] |\d+\. |\|)/.test(l);
  for (let i = 0; i < lignes.length;) {
    const l = lignes[i].trim();
    if (!l) { i++; continue; }
    if (l.startsWith("# ")) { titre = l.slice(2); sortie.push(`<h1>${inline(titre)}</h1>`); i++; }
    else if (l.startsWith("## ")) {
      const texte = l.slice(3), base = texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section";
      const n = (ids.get(base) || 0) + 1; ids.set(base, n);
      sortie.push(`<h2 id="${base}${n > 1 ? `-${n}` : ""}">${inline(texte)}</h2>`); i++;
    } else if (l.startsWith("|") && lignes[i + 1] && cellules(lignes[i + 1]).every(c => /^:?-+:?$/.test(c))) {
      // data-th : sur téléphone, chaque ligne devient une fiche et chaque cellule rappelle le titre de sa colonne (gabarit)
      const entetes = cellules(l);
      let table = `<div class="tableau" role="region" aria-label="Tableau" tabindex="0"><table><thead><tr>${entetes.map(c => `<th scope="col">${inline(c)}</th>`).join("")}</tr></thead><tbody>`;
      i += 2;
      while (i < lignes.length && lignes[i].trim().startsWith("|")) table += `<tr>${cellules(lignes[i++]).map((c, k) => `<td data-th="${echapper(entetes[k] || "")}">${inline(c)}</td>`).join("")}</tr>`;
      sortie.push(table + "</tbody></table></div>");
    } else if (/^(- |\d+\. )/.test(l)) {
      const ordonne = /^\d/.test(l), tag = ordonne ? "ol" : "ul", re = ordonne ? /^\d+\. / : /^- /;
      const items = [];
      while (i < lignes.length && re.test(lignes[i].trim())) items.push(`<li>${inline(lignes[i++].trim().replace(re, ""))}</li>`);
      sortie.push(`<${tag}>${items.join("")}</${tag}>`);
    } else {
      const p = [l]; i++;
      while (i < lignes.length && lignes[i].trim() && !bloc(lignes[i].trim())) p.push(lignes[i++].trim());
      sortie.push(`<p>${inline(p.join(" "))}</p>`);
    }
  }
  return { titre, html: sortie.join("\n") };
}
export function page(nom) {
  if (!Object.hasOwn(PAGES, nom)) throw new Error(`Page inconnue : ${nom}`);
  const { titre, html } = rendre(lire(PAGES[nom]).toString());
  const autre = nom.startsWith("confidentialite/") ? '<a href="/supprimer-mon-compte/">Supprimer mon compte</a>' : '<a href="/confidentialite/">Mentions légales et confidentialité</a>';
  const valeurs = { titre: echapper(titre), description: echapper(`${titre} de l'application et du site de commande Elixir Pharma.`), contenu: html, autre };
  return lire("legal/gabarit.html").toString().replace(/\{\{(titre|description|contenu|autre)\}\}/g, (_, cle) => valeurs[cle]);
}
export default function pagesLegales() {
  return {
    name: "pages-legales",
    generateBundle() {
      for (const nom of Object.keys(PAGES)) this.emitFile({ type: "asset", fileName: nom, source: page(nom) });
      for (const [nom, source] of Object.entries(POLICES)) this.emitFile({ type: "asset", fileName: nom, source: lire(source) });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const chemin = String(req.url || "").split("?")[0];
        const nom = chemin.replace(/^\//, "");
        if (Object.hasOwn(POLICES, nom)) { res.setHeader("Content-Type", "font/woff2"); return res.end(lire(POLICES[nom])); }
        const route = /^\/(confidentialite|supprimer-mon-compte)\/?$/.exec(chemin);
        if (!route) return next();
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.end(page(`${route[1]}/index.html`));
      });
    },
  };
}
