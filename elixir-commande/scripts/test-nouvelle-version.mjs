// Node seul : DOM minimal et horloge simulée, aucune lecture réseau réelle.
import assert from "node:assert/strict";
import { nomBundle, demarrer, afficher } from "../src/nouvelle-version.js";
let ok = 0, ko = 0;
async function test(nom, fn) { try { await fn(); ok++; console.log(`OK ${nom}`); } catch (e) { ko++; console.error(`KO ${nom}`, e); } }
class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.events = new Map(); this.attributes = {}; }
  set innerHTML(_) { throw new Error("innerHTML interdit"); }
  setAttribute(k, v) { this.attributes[k] = v; }
  appendChild(e) { e.parent = this; this.children.push(e); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(e => e !== this); this.parent = null; }
  addEventListener(nom, fn) { if (!this.events.has(nom)) this.events.set(nom, new Set()); this.events.get(nom).add(fn); }
  removeEventListener(nom, fn) { this.events.get(nom)?.delete(fn); }
  async emettre(nom) { await Promise.all([...(this.events.get(nom) || [])].map(fn => fn())); }
}
function contexte(src = "/assets/index-ancien.js") {
  const doc = new Element("document"); doc.head = new Element("head"); doc.body = new Element("body"); doc.visibilityState = "visible";
  doc.createElement = tag => new Element(tag);
  doc.querySelector = sel => {
    if (sel.startsWith("script[")) return src?.includes("assets/index-") ? { src } : null;
    return [...doc.head.children, ...doc.body.children].find(e => sel === `#${e.id}` || sel === `.${e.className}`) || null;
  };
  let temps = 0, compteur = 0, reloads = 0;
  const timers = new Map();
  const ajouter = (fn, ms, repete) => { const id = ++compteur; timers.set(id, { fn, ms, repete, prochain: temps + ms }); return id; };
  const fenetre = { location: { reload: () => { reloads++; } },
    setTimeout: (fn, ms) => ajouter(fn, ms, false), setInterval: (fn, ms) => ajouter(fn, ms, true), clearInterval: id => timers.delete(id),
    fetch: async () => { throw new Error("Réseau interdit"); } };
  async function avancer(ms) {
    const fin = temps + ms;
    for (;;) {
      const entree = [...timers.entries()].filter(([, t]) => t.prochain <= fin).sort((a, b) => a[1].prochain - b[1].prochain)[0];
      if (!entree) break;
      const [id, t] = entree; temps = t.prochain;
      if (t.repete) t.prochain += t.ms; else timers.delete(id);
      await t.fn();
    }
    temps = fin;
  }
  return { doc, fenetre, maintenant: () => temps, avancer, timers, reloads: () => reloads, bandeau: () => doc.querySelector(".ex-nouvelle-version") };
}
await test("nomBundle : première occurrence, URL absolue, variantes et absence", () => {
  assert.equal(nomBundle('<script src="/assets/index-Ab_12-xy.js"></script><script src="/assets/index-second.js">'), "assets/index-Ab_12-xy.js");
  assert.equal(nomBundle("https://exemple.test/assets/index-ABC.js?v=1"), "assets/index-ABC.js");
  for (const texte of [null, "", "/src/main.jsx", "assets/autre-123.js", "assets/index-.js"]) assert.equal(nomBundle(texte), null);
});
await test("développement ou script absent : aucun écouteur, timer ni lecture", () => {
  for (const src of [null, "/src/main.jsx"]) {
    const c = contexte(src); assert.equal(demarrer(c), null); assert.equal(c.doc.events.size, 0); assert.equal(c.timers.size, 0);
  }
});
await test("même nom : aucun bandeau, contrôle périodique visible", async () => {
  const c = contexte(); let lectures = 0;
  demarrer({ ...c, lire: async () => { lectures++; return '/assets/index-ancien.js'; } });
  await c.avancer(15 * 60000); assert.equal(lectures, 1); assert.equal(c.bandeau(), null);
  await c.avancer(15 * 60000); assert.equal(lectures, 2);
});
await test("nom différent : une seule alerte et arrêt des lectures", async () => {
  const c = contexte(); let lectures = 0;
  const d = demarrer({ ...c, lire: async () => { lectures++; return '/assets/index-nouveau.js'; } });
  await c.doc.emettre("visibilitychange"); assert(c.bandeau()); assert.equal(lectures, 1);
  await c.avancer(60 * 60000); await d.verifier(); await c.doc.emettre("visibilitychange");
  assert.equal(lectures, 1); assert.equal(c.doc.body.children.length, 1); assert.equal(c.reloads(), 0);
  assert.equal(c.timers.size, 0); assert.equal(c.doc.events.get("visibilitychange").size, 0);
});
await test("erreur de lecture ou HTML sans nom : silence, puis nouvel essai", async () => {
  const c = contexte(); let lectures = 0;
  const d = demarrer({ ...c, lire: async () => { lectures++; if (lectures === 1) throw new Error("hors ligne"); return lectures === 2 ? "maintenance" : "/assets/index-nouveau.js"; } });
  await d.verifier(); assert.equal(c.bandeau(), null);
  await c.avancer(5 * 60000); await d.verifier(); assert.equal(c.bandeau(), null);
  await c.avancer(5 * 60000); await d.verifier(); assert(c.bandeau());
});
await test("minMs : une lecture au plus, y compris après un échec", async () => {
  const c = contexte(); let lectures = 0;
  const d = demarrer({ ...c, lire: async () => { lectures++; throw new Error("panne"); } });
  await d.verifier(); await d.verifier(); await c.doc.emettre("visibilitychange"); assert.equal(lectures, 1);
  await c.avancer(5 * 60000 - 1); await d.verifier(); assert.equal(lectures, 1);
  await c.avancer(1); await d.verifier(); assert.equal(lectures, 2);
});
await test("onglet caché : aucune lecture ; retour visible : vérification", async () => {
  const c = contexte(); c.doc.visibilityState = "hidden"; let lectures = 0;
  const d = demarrer({ ...c, lire: async () => { lectures++; return "/assets/index-ancien.js"; } });
  await d.verifier(); await c.avancer(30 * 60000); assert.equal(lectures, 0);
  c.doc.visibilityState = "visible"; await c.doc.emettre("visibilitychange"); assert.equal(lectures, 1);
});
await test("lecture en cours : pas de chevauchement ; arrêt explicite ignore le résultat tardif", async () => {
  const c = contexte(); let finir, lectures = 0;
  const d = demarrer({ ...c, minMs: 0, lire: () => { lectures++; return new Promise(r => { finir = r; }); } });
  const attente = d.verifier(); await d.verifier(); assert.equal(lectures, 1);
  d.arreter(); finir("/assets/index-nouveau.js"); await attente; assert.equal(c.bandeau(), null);
  await c.avancer(30 * 60000); await d.verifier(); assert.equal(lectures, 1);
});
await test("lecture par défaut : no-store, sans identifiants ; HTTP en erreur ignoré", async () => {
  const c = contexte(); let statut = false;
  c.fenetre.fetch = async (url, opts) => {
    assert.equal(url, "/"); assert.deepEqual(opts, { cache: "no-store", credentials: "omit" });
    return { ok: statut, text: async () => "/assets/index-nouveau.js" };
  };
  const d = demarrer(c); await d.verifier(); assert.equal(c.bandeau(), null);
  statut = true; await c.avancer(5 * 60000); await d.verifier(); assert(c.bandeau());
});
await test("bandeau unique, statut accessible, boutons et styles adaptatifs", () => {
  const c = contexte(); const b = afficher(c); assert.equal(afficher(c), b); assert.equal(b.attributes.role, "status");
  assert.deepEqual(b.children.map(e => e.textContent), ["Une nouvelle version du site est disponible.", "Recharger", "Plus tard"]);
  assert.equal(b.children[1].className, "ex-btn-petrole"); assert.equal(b.children[1].type, "button");
  const style = c.doc.head.children[0].textContent;
  assert(style.includes("min-width:640px")); assert(style.includes("max-width:380px")); assert(style.includes("z-index:10001"));
});
await test("Plus tard : retiré puis réaffiché à 30 minutes, sans rechargement", async () => {
  const c = contexte(); const b = afficher(c); await b.children[2].emettre("click"); assert.equal(c.bandeau(), null);
  assert.equal(afficher(c), null); await c.avancer(30 * 60000 - 1); assert.equal(c.bandeau(), null);
  await c.avancer(1); assert(c.bandeau()); assert.equal(c.doc.head.children.length, 1); assert.equal(c.reloads(), 0);
  await c.bandeau().children[2].emettre("click"); await c.avancer(30 * 60000); assert(c.bandeau());
});
await test("Recharger : uniquement sur action explicite", async () => {
  const c = contexte(); const b = afficher(c); assert.equal(c.reloads(), 0);
  await b.children[1].emettre("click"); assert.equal(c.reloads(), 1);
});
await test("Recharger : double clic ignoré, nouvel essai après 3 secondes sans navigation", async () => {
  const c = contexte(), b = afficher(c).children[1];
  await b.emettre("click"); await b.emettre("click");
  assert.equal(c.reloads(), 1); assert.equal(b.disabled, true);
  await c.avancer(2999); await b.emettre("click"); assert.equal(c.reloads(), 1);
  await c.avancer(1); assert.equal(b.disabled, false);
  await b.emettre("click"); assert.equal(c.reloads(), 2);
});
console.log(`${ok} OK, ${ko} échec(s)`);
process.exitCode = ko ? 1 : 0;
