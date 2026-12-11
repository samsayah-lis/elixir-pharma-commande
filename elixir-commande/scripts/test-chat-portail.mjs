// Portail hors ligne : appels Odoo et comptage PostgREST simulés.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { activerAccesPortail } from "../netlify/functions/_chat-portail.js";
import { executerOutil } from "../netlify/functions/_chat-outils.js";
import { creerStock } from "../netlify/functions/_chat-stock.js";
import { COMPANY_ID } from "../netlify/functions/_odoo-rpc.js";

const ctx = { odooId: 595, mode: "complet" };
const maintenant = () => new Date("2026-12-11T12:00:00Z");
const journaux = [], log = console.log;
console.log = texte => journaux.push(JSON.parse(texte));
globalThis.fetch = () => { throw new Error("Réseau interdit"); };
function simuler(options = {}) {
  const appels = [];
  const ligne = { id: 21, partner_id: [595, "Pharmacie"], email: "pharmacie@exemple.fr", user_id: [42, "Utilisateur"],
    is_internal: false, is_portal: false, email_state: "ok", login_date: false, ...options.ligne };
  const enfant = { ...ligne, id: 22, partner_id: [596, "Contact enfant"], email: "enfant@exemple.fr" };
  const odoo = async (modele, methode, args, kwargs, delai) => {
    appels.push({ modele, methode, args });
    assert.deepEqual(kwargs.context, { allowed_company_ids: [COMPANY_ID], lang: "fr_FR" });
    assert.equal(delai.timeoutMs, ["create", "action_grant_access", "action_invite_again"].includes(methode) ? 25000 : 6000);
    if (methode === options.erreur) throw new Error("Erreur simulée contenant une adresse privée");
    if (modele === "portal.wizard" && methode === "create") {
      assert.deepEqual(args, [{ partner_ids: [[6, 0, [595]]] }]); return 10;
    }
    if (modele === "portal.wizard.user" && methode === "search_read") {
      assert.deepEqual(args, [[["wizard_id", "=", 10], ["partner_id", "=", 595]]]);
      return options.absente ? [enfant] : [enfant, ligne];
    }
    if (modele === "portal.wizard.user" && ["action_grant_access", "action_invite_again"].includes(methode)) {
      assert.deepEqual(args, [[21]]); return true;
    }
    if (modele === "mail.mail" && methode === "search_count") {
      assert.deepEqual(args, [[["model", "=", "portal.wizard.user"], ["res_id", "=", 21], ["state", "=", "exception"]]]);
      return options.echecs || 0;
    }
    if (modele === "res.users" && methode === "read") {
      assert.deepEqual(args, [[42]]); assert.deepEqual(kwargs.fields, ["login"]);
      return [{ id: 42, login: options.login || ligne.email }];
    }
    throw new Error("Appel inattendu");
  };
  return { appels, deps: { odoo, maintenant, reglages: {} } };
}
const actions = faux => faux.appels.filter(a => a.methode.startsWith("action_"));
for (const [etat, options, action] of [
  ["cree", {}, "action_grant_access"],
  ["renvoye", { ligne: { is_portal: true } }, "action_invite_again"],
  ["renvoye", { ligne: { is_portal: true, login_date: "2026-12-01" } }, "action_invite_again"],
  ["renvoye", { ligne: { is_portal: true, email_state: "exist" } }, "action_invite_again"],
  ["email_invalide", { ligne: { email_state: "ko" } }, null],
  ["email_deja_utilise", { ligne: { email_state: "exist" } }, null],
  ["interne", { ligne: { is_internal: true, email_state: "ko" } }, null],
  ["mail_echec", { echecs: 1 }, "action_grant_access"],
  ["incertain", { erreur: "action_grant_access" }, "action_grant_access"],
  ["incertain", { ligne: { is_portal: true }, erreur: "action_invite_again" }, "action_invite_again"],
  ["incertain", { erreur: "search_count" }, "action_grant_access"],
  ["cree", { erreur: "read" }, "action_grant_access"],   // envoi confirmé : l'identifiant illisible ne change pas l'état
  ["indisponible", { erreur: "create" }, null],
  ["indisponible", { erreur: "search_read" }, null],
  ["indisponible", { absente: true }, null],
]) {
  const faux = simuler(options);
  const r = await executerOutil("acces_digipharmacie", {}, ctx, faux.deps);
  assert.equal(r.erreur, false, etat);
  assert.equal(r.contenu.etat, etat);
  assert.deepEqual(r.ui_actions, []);
  assert.equal(r.contenu.deja_connecte, !!options.ligne?.login_date);
  assert.deepEqual(actions(faux).map(a => a.methode), action ? [action] : []);
  assert.ok(r.contenu.message.length <= 300);
  assert.ok(!JSON.stringify(r).includes("pharmacie@exemple.fr"));
  assert.ok(!JSON.stringify(r).includes("enfant@exemple.fr"));
  assert.equal(r.contenu.identifiant_masque, null);
}
for (const [email, masque] of [["a@exemple.fr", "a…@exemple.fr"], ["ab@exemple.fr", "a…@exemple.fr"], ["abc@exemple.fr", "ab…@exemple.fr"]]) {
  const faux = simuler({ ligne: { email }, login: "autre@exemple.fr" });
  const r = await executerOutil("acces_digipharmacie", {}, ctx, faux.deps);
  assert.equal(r.contenu.adresse_masquee, masque);
  assert.equal(r.contenu.identifiant_masque, "au…@exemple.fr");
  assert.ok(!JSON.stringify(r).includes("autre@exemple.fr"));
}
{
  const faux = simuler({ login: "connexion" });
  assert.equal((await activerAccesPortail(ctx, faux.deps)).identifiant_masque, "co…");
}
{
  const faux = simuler();
  assert.equal((await executerOutil("acces_digipharmacie", {}, { ...ctx, mode: "conseiller_seul" }, faux.deps)).erreur, true);
  assert.equal((await executerOutil("acces_digipharmacie", { email: "autre@exemple.fr" }, ctx, faux.deps)).erreur, true);
  assert.equal((await activerAccesPortail({ ...ctx, mode: "conseiller_seul" }, faux.deps)).etat, "indisponible");
  assert.equal(faux.appels.length, 0);
}
// Tester la fonction locale sans élargir les exports du module de production.
const source = readFileSync(new URL("../netlify/functions/_chat-portail.js", import.meta.url), "utf8")
  .replace(/^import .*;\n/gm, "").replace("export async function", "async function");
const appeler = vm.runInNewContext(`${source}\nappeler;`, { COMPANY_ID, setTimeout, clearTimeout });
for (const [modele, methode] of [["portal.wizard.user", "action_revoke_access"], ["res.partner", "write"], ["res.users", "write"], ["portal.wizard", "read"]]) {
  assert.throws(() => appeler({ odoo: () => assert.fail("appel interdit exécuté") }, modele, methode, []), /interdit/);
}
// Coupure simulée : l'action reste incertaine, sans second essai.
{
  const faux = simuler();
  let tentatives = 0;
  const activer = vm.runInNewContext(`${source}\nactiverAccesPortail;`, {
    COMPANY_ID, depsParDefaut: d => d, journalJson: () => {},
    setTimeout: (f, ms) => setTimeout(f, ms === 25000 ? 5 : ms), clearTimeout,
  });
  const r = await activer(ctx, { odoo: (...args) => {
    if (args[1] === "action_grant_access") { tentatives++; return new Promise(() => {}); }
    return faux.deps.odoo(...structuredClone(args));
  } });
  assert.equal(r.etat, "incertain"); assert.equal(tentatives, 1);
}
// Stock réel, HTTP simulé : fiche, période glissante et filtre de l'outil.
{
  const tours = [
    { odoo_id: 999, created_at: maintenant().toISOString(), outils: '["acces_digipharmacie"]' },
    { odoo_id: 595, created_at: "2026-12-10T11:59:59Z", outils: '["acces_digipharmacie"]' },
    { odoo_id: 595, created_at: maintenant().toISOString(), outils: '["rechercher_factures"]' },
  ];
  const stock = creerStock({ url: "https://stock.test", cle: "factice", maintenant, fetch: async (url, options) => {
    const u = new URL(url);
    assert.equal(u.pathname, "/rest/v1/chat_tours");
    assert.equal(u.searchParams.get("odoo_id"), "eq.595");
    assert.equal(u.searchParams.get("created_at"), "gte.2026-12-10T12:00:00.000Z");
    assert.equal(u.searchParams.get("outils"), "like.*acces_digipharmacie*");
    assert.ok(options.headers.Prefer.includes("count=exact"));
    const n = tours.filter(t => t.odoo_id === 595 && Date.parse(t.created_at) >= Date.parse("2026-12-10T12:00:00Z") && t.outils.includes("acces_digipharmacie")).length;
    return new Response("[]", { headers: { "Content-Range": `0-0/${n}` } });
  } });
  const faux = simuler();
  for (let i = 0; i < 4; i++) {
    const avant = faux.appels.length;
    const r = await executerOutil("acces_digipharmacie", {}, ctx, { ...faux.deps, stock });
    assert.equal(r.erreur, false);
    assert.equal(r.contenu.etat, i < 3 ? "cree" : "limite");
    if (i === 3) assert.equal(faux.appels.length, avant);
    tours.push({ odoo_id: 595, created_at: maintenant().toISOString(), outils: '["acces_digipharmacie"]' });
  }
}
for (const j of journaux.filter(j => j.evt === "portail")) {
  assert.deepEqual(Object.keys(j).sort(), ["app", "at", "duree_ms", "etat", "evt"]);
}
assert.ok(!JSON.stringify(journaux).includes("@"));
console.log = log;
console.log("✓ Portail : états, contacts enfants, délais, liste blanche, confidentialité et quota 3/24 h.");
