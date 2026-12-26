import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { creerBlobsMemoire } from "./banc/crm-banc.mjs";
import { creerSeriesCrm } from "../netlify/functions/_crm-series.js";
import { jourIndex } from "../netlify/functions/_crm-ml.js";

let ok = 0, ko = 0;
async function test(nom, fn) {
  try { await fn(); ok++; }
  catch (e) { ko++; console.error("✗", nom, e); }
}
const url = "https://site-fictif.test", maj = "2026-03-01T10:00:00.000Z";
const hacher = data => createHash("sha256").update(JSON.stringify(data)).digest("hex");
const prefixe = hacher(["crm-v2", url]) + "/";
const panne = { ok: false, code: "blobs_indisponible" };
const debut = "2026-01-01", fin = "2026-01-31", fevrier = "2026-02-01";
const janvier = { debut, fin }, periode = { depuis: debut, jusqua: fin };
const ligne = (date, id = 1) => [jourIndex(date), id, id, 1, 25];
const fiche = (id, vu_le) => ({ cip: "299000" + id, vu_le });
const donnees = (date, id = 1) => ({
  lignes: [ligne(date, id)], officines: { [id]: fiche(id, date) },
  produits: { [id]: { nom: "Produit fictif " + id, cip: "", tva: null } },
});
const mois = "lignes/2026-01.json", manifeste = "etat/series.json";

function banc() {
  const magasin = creerBlobsMemoire(), ecritures = [];
  magasin.setJSON = () => assert.fail("Écriture par setJSON");
  const { set } = magasin;
  magasin.set = async (k, data, options) => {
    assert.equal(typeof data, "string");
    assert.ok(k.startsWith(prefixe));
    assert.ok(options.onlyIfMatch || options.onlyIfNew);
    ecritures.push(k.slice(prefixe.length));
    return set(k, data, options);
  };
  const serie = creerSeriesCrm({ seriesMagasin: magasin, url, maintenant: () => new Date(maj) });
  return { serie, magasin, ecritures, objet: k => magasin.entrees.get(prefixe + k)?.data };
}

await test("Fiche commerciale, avoir, registre, exclusion et dernier jour sous CIP", () => {
  const { serie } = banc();
  const d = {
    partners: [{ id: 1, ref: " 2990001 " }, { id: 2 }, { id: 3 }, { id: 4 },
      { id: 5, cip: "2990005" }, { id: 6, commercial_partner_id: [1] }, { id: 7, cip: "2990007" }],
    produits: [{ id: 8, name: "Produit fictif", default_code: "2990008", taxes_id: [1, 2] }],
    taxes: [{ id: 1, company_id: [1], amount: 20 }, { id: 2, company_id: [2], amount: 2.1 }],
    lignes: [6, 1, 2, 3, 4, 5].map(i => [i === 6 ? fin : debut, i, 8, "", 2, 50, 0, i === 6 ? "out_refund" : "out_invoice"]),
  };
  const r = serie.lignesDepuisNuit(d, { connus: new Set([2, 5]), officines: { 3: fiche(3, debut) }, effaces: new Set([5]) });
  assert.deepEqual(r.lignes, [[jourIndex(fin), 1, 8, 2, -50], ...[1, 2, 3].map(id => [jourIndex(debut), id, 8, 2, 50])]);
  const sansEffaces = serie.lignesDepuisNuit(d, { connus: new Set([2, 5]), effaces: new Set(["5", 1]) });
  assert.deepEqual(sansEffaces.lignes, [[jourIndex(debut), 2, 8, 2, 50]]);
  assert.deepEqual(r.officines, { 1: fiche(1, fin) });
  assert.deepEqual(r.produits, { 8: { nom: "Produit fictif", cip: "2990008", tva: 2.1 } });
});

await test("Remplacement borné, filtrage, couverture et manifeste en dernier", async () => {
  const { serie, ecritures, objet } = banc();
  const milieu = "2026-01-15";
  assert.deepEqual(await serie.enregistrerFenetre({ lignes: [debut, milieu, fin].map(d => ligne(d)) }, janvier),
    { ok: true, mois: ["2026-01"] });
  assert.ok((await serie.enregistrerFenetre(donnees(milieu, 2), { debut: milieu, fin: milieu })).ok);
  assert.equal(ecritures.at(-1), manifeste);
  assert.deepEqual((await serie.lire(periode)).lignes.sort(), [ligne(debut), ligne(fin), ligne(milieu, 2)].sort());
  assert.deepEqual(await serie.lireLignes({ ...periode, produits: [2] }), [ligne(milieu, 2)]);
  const octets = Buffer.byteLength(JSON.stringify(objet(mois)));
  assert.deepEqual((await serie.manifeste()).mois["2026-01"], { lignes: 3, octets, couvert_du: debut, couvert_au: fin, maj });
  assert.deepEqual(await serie.sante(), { mois: [{ mois: "2026-01", lignes: 3, octets, maj }], dernier_jour_complet: fin });
});

await test("Découpage au 16, lecture et remplacement dans le mois découpé", async () => {
  const { serie, objet } = banc();
  const a = ligne("2026-01-15"), b = ligne("2026-01-16", 2);
  const lignes = Array(160000).fill(a).concat(Array(160000).fill(b));
  assert.ok(Buffer.byteLength(JSON.stringify(lignes)) > 4 * 1024 ** 2);
  assert.ok((await serie.enregistrerFenetre({ lignes }, janvier)).ok);
  assert.equal(objet(mois), undefined);
  assert.equal(objet("lignes/2026-01-a.json").lignes.length, 160000);
  assert.equal(objet("lignes/2026-01-b.json").lignes.length, 160000);
  assert.ok((await serie.enregistrerFenetre(donnees(fin), { debut: fin, fin })).ok);
  assert.equal((await serie.lire(periode)).lignes.length, 320001);
  assert.deepEqual(await serie.effacerCompte([1]), { lignes_retirees: 160001 });
  assert.equal((await serie.lire(periode)).lignes.length, 160000);
});

await test("Refus avant toute écriture même si le second mois est suspect", async () => {
  const { serie, ecritures } = banc();
  const bornes = { debut, fin: fevrier };
  await serie.enregistrerFenetre({ lignes: Array(1002).fill(ligne(fevrier)) }, bornes);
  ecritures.length = 0;
  assert.deepEqual(await serie.enregistrerFenetre({ lignes: Array(500).fill(ligne(fevrier)) }, bornes),
    { ok: false, code: "remplacement_refuse" });
  assert.deepEqual(ecritures, []);
  assert.ok((await serie.enregistrerFenetre({ lignes: Array(501).fill(ligne(fevrier)) }, bornes)).ok);
});

await test("Échec du second mois sans avance de la date", async () => {
  const { serie, magasin } = banc();
  await serie.enregistrerFenetre(donnees(debut), janvier);
  const { set } = magasin;
  magasin.set = (k, ...args) => {
    if (k.endsWith("2026-02.json")) throw Error("Panne fictive");
    return set(k, ...args);
  };
  assert.deepEqual(await serie.enregistrerFenetre(donnees(debut), { debut, fin: fevrier }), panne);
  assert.equal((await serie.manifeste()).dernier_jour_complet, fin);
});

for (const cle of [mois, "produits.json", "officines.json", manifeste]) {
  await test("Trois essais sur conflit de " + cle, async () => {
    const { serie, magasin } = banc();
    let essais = 0;
    const { set } = magasin;
    magasin.set = (k, ...args) => {
      if (k === prefixe + cle) { essais++; return { modified: false }; }
      return set(k, ...args);
    };
    assert.deepEqual(await serie.enregistrerFenetre(donnees(debut), janvier), panne);
    assert.equal(essais, 3);
    assert.equal(await serie.manifeste(), null);
  });
}

await test("Relecture impossible, magasin en panne et paramètres invalides", async () => {
  const { serie, magasin, ecritures } = banc();
  const { getWithMetadata } = magasin;
  magasin.getWithMetadata = k => {
    if (k.endsWith(mois)) throw Error("Panne fictive");
    return getWithMetadata(k);
  };
  assert.deepEqual(await serie.enregistrerFenetre(donnees(debut), janvier), panne);
  assert.deepEqual(ecritures, []);
  assert.deepEqual(await serie.enregistrerFenetre(null, null), panne);
  magasin.etat.panne = true;
  await assert.rejects(serie.lire(periode), { code: "blobs_indisponible" });
  await assert.rejects(serie.lireEffacements(), { code: "blobs_indisponible" });
  assert.deepEqual(await serie.enregistrerFenetre(donnees(debut), janvier), panne);
});

await test("Trois lectures, mois absent, mois invalide et protection des données", async () => {
  const { serie, magasin, objet, ecritures } = banc();
  await serie.enregistrerFenetre(donnees(debut), { debut, fin: fevrier });
  objet(mois).lignes = [[1]];
  magasin.entrees.delete(prefixe + "lignes/2026-02.json");
  const { getWithMetadata } = magasin;
  let essais = 0;
  magasin.getWithMetadata = k => { if (k.endsWith(mois)) essais++; return getWithMetadata(k); };
  assert.deepEqual(await serie.lire({ depuis: debut, jusqua: "2026-03-01" }),
    { lignes: [], complet: false, mois_illisibles: ["2026-01"], mois_manquants: ["2026-02", "2026-03"] });
  assert.equal(essais, 3);
  ecritures.length = 0;
  assert.deepEqual(await serie.enregistrerFenetre(donnees(debut), janvier), panne);
  assert.deepEqual(ecritures, []);
});

await test("Trois fenêtres concurrentes sur le même mois", async () => {
  const { serie } = banc();
  const dates = [debut, "2026-01-15", fin];
  const resultats = await Promise.all(dates.map(date =>
    serie.enregistrerFenetre(donnees(date), { debut: date, fin: date })));
  assert.ok(resultats.every(r => r.ok));
  assert.deepEqual((await serie.lire(periode)).lignes.sort(), dates.map(d => ligne(d)).sort());
  assert.equal((await serie.manifeste()).mois["2026-01"].lignes, 3);
});

await test("Refus sans étiquette, aucune avance ni demande validée", async () => {
  const { serie, magasin } = banc();
  assert.ok((await serie.enregistrerFenetre(donnees(debut), janvier)).ok);
  magasin.etat.refus = true;
  assert.deepEqual(await serie.enregistrerFenetre(donnees(fevrier), { debut: fevrier, fin: fevrier }), panne);
  assert.equal((await serie.manifeste()).dernier_jour_complet, fin);
  assert.equal(await serie.noterEffacement([1]), false);
  assert.deepEqual(await serie.lireEffacements(), {});
  magasin.set = () => ({ modified: true });
  assert.equal(await serie.noterEffacement([1]), false);
});

const indisponible = { code: panne.code, status: 503, message: "Historique des ventes indisponible pour le moment." };
await test("Identifiants d’effacement invalides refusés avant écriture", async () => {
  const { serie, ecritures } = banc();
  for (const id of [0, -1, 1.5, "1.5", "abc", "", null, true]) {
    await assert.rejects(serie.effacerCompte(["1", id]), indisponible);
    assert.throws(() => serie.lignesDepuisNuit({}, { effaces: new Set([id]) }), indisponible);
  }
  assert.deepEqual(ecritures, []);
});

await test("Appel synchrone bloqué, trois secondes simulées et un seul essai", async () => {
  const { magasin, serie } = banc();
  await serie.enregistrerFenetre(donnees(debut), janvier);
  const rapide = creerSeriesCrm({ seriesMagasin: magasin, seriesSynchrone: true, url });
  const { getWithMetadata } = magasin;
  magasin.getWithMetadata = k => k.endsWith(mois) ? new Promise(() => {}) : getWithMetadata(k);
  const minuterie = globalThis.setTimeout;
  let duree = 0;
  try {
    globalThis.setTimeout = (fn, ms) => minuterie(() => { duree += ms; fn(); }, 0);
    await assert.rejects(rapide.lireLignes(periode), indisponible);
    assert.equal(duree, 3000);
  } finally { globalThis.setTimeout = minuterie; }
  let essais = 0;
  magasin.set = () => { essais++; return { modified: false }; };
  assert.equal(await rapide.noterEffacement([1]), false);
  assert.equal(essais, 1);
});

for (const date of [fin, fevrier]) {
  await test("Écritures concurrentes du " + date + " et du " + debut, async () => {
    const { serie } = banc();
    const resultats = await Promise.all([date, debut].map((d, i) =>
      serie.enregistrerFenetre(donnees(d, i + 1), { debut: d, fin: d })));
    assert.ok(resultats.every(r => r.ok));
    const etat = await serie.manifeste();
    assert.equal(etat.dernier_jour_complet, date);
    assert.deepEqual(Object.keys(etat.mois).sort(), date === fin ? ["2026-01"] : ["2026-01", "2026-02"]);
    assert.equal(Object.values(etat.mois).reduce((n, m) => n + m.lignes, 0), 2);
    assert.deepEqual(Object.keys(await serie.lireProduits()), ["1", "2"]);
    assert.deepEqual(Object.keys(await serie.lireOfficines()), ["1", "2"]);
    assert.deepEqual((await serie.lire({ depuis: debut, jusqua: date })).lignes.sort(), [ligne(date), ligne(debut, 2)].sort());
  });
}

await test("Une lecture réussit au troisième essai", async () => {
  const { serie, magasin } = banc();
  await serie.enregistrerFenetre(donnees(debut), janvier);
  let essais = 0;
  const { getWithMetadata } = magasin;
  magasin.getWithMetadata = k => {
    if (k.endsWith(mois) && ++essais < 3) throw Error("Panne passagère");
    return getWithMetadata(k);
  };
  assert.deepEqual(await serie.lire(periode), {
    lignes: [ligne(debut)], complet: true, mois_illisibles: [], mois_manquants: [],
  });
  assert.equal(essais, 3);
});

await test("Effacement et purge des mois écrits avant une panne du manifeste", async () => {
  const { serie, magasin, objet } = banc();
  const { set } = magasin;
  magasin.set = (k, ...args) => k.endsWith(manifeste) ? { modified: false } : set(k, ...args);
  assert.deepEqual(await serie.enregistrerFenetre(donnees(debut), janvier), panne);
  magasin.set = set;
  assert.deepEqual(await serie.effacerCompte([1]), { lignes_retirees: 1 });
  assert.deepEqual(objet(mois).lignes, []);
  assert.equal(await serie.manifeste(), null);
  assert.deepEqual(await serie.purger({ avant: "2026-02" }), { mois_supprimes: 1 });
  assert.equal(objet(mois), undefined);
});

await test("États, remplacement des paniers et empreinte recalculée", async () => {
  const { serie, objet } = banc();
  assert.equal(await serie.lireEtat("moteur"), null);
  assert.ok(await serie.ecrireEtat("moteur", { maj }));
  assert.deepEqual(await serie.lireEtat("moteur"), { maj });
  const paniers = { maj, mois: ["2026-01"], paniers: { 1: [1] } };
  assert.ok(await serie.ecrirePaniers(paniers));
  assert.deepEqual(await serie.lirePaniers(), paniers);
  await serie.ecrirePaniers({ ...paniers, paniers: {} });
  assert.deepEqual((await serie.lirePaniers()).paniers, {});
  const parametres = { poids: [1, 2] }, empreinte = hacher(parametres);
  assert.equal(await serie.lireModele("risque"), null);
  assert.deepEqual(await serie.ecrireModele("risque", parametres), { empreinte });
  assert.deepEqual(await serie.lireModele("risque"), { parametres, empreinte });
  objet("modeles/risque.json").poids.pop();
  assert.notEqual((await serie.lireModele("risque")).empreinte, empreinte);
  const table = [{ seuil: 7, effectif: 10, probabilite: 0.4 }];
  await serie.ecrireModele("activation", table);
  assert.deepEqual((await serie.lireModele("activation")).parametres, table);
});

await test("Délai de 15 secondes sur une opération bloquée", async () => {
  const { serie, magasin } = banc();
  magasin.getWithMetadata = () => new Promise(() => {});
  const minuterie = globalThis.setTimeout;
  let duree;
  try {
    globalThis.setTimeout = (fn, ms) => { duree = ms; return minuterie(fn, 0); };
    assert.deepEqual(await serie.enregistrerFenetre(donnees(debut), janvier), panne);
    assert.equal(duree, 15000);
  } finally { globalThis.setTimeout = minuterie; }
});

await test("Registre absent, constats conservés, CIP vide ignoré et registre illisible", async () => {
  const { serie, objet } = banc();
  assert.deepEqual(await serie.lireOfficines(), {});
  await serie.enregistrerFenetre(donnees(fin), janvier);
  const constats = { sans_cip_depuis: debut, absente_depuis: fin };
  assert.ok(await serie.enregistrerOfficines({ 1: constats }));
  await serie.enregistrerFenetre({ lignes: [], officines: { 1: { cip: "" }, 2: { cip: "" } } }, janvier);
  await serie.enregistrerFenetre(donnees(debut), janvier);
  assert.deepEqual(await serie.lireOfficines(), { 1: { ...fiche(1, fin), ...constats } });
  objet("officines.json")[1] = {};
  await assert.rejects(serie.lireOfficines(), { code: "blobs_indisponible" });
  assert.equal(await serie.enregistrerOfficines({}), false);
});

await test("Demandes concurrentes, effacement sur deux mois, non-réapparition et purge", async () => {
  const { serie, ecritures, objet } = banc();
  const bornes = { debut, fin: fevrier };
  const d = { ...donnees(debut), lignes: [ligne(debut), ligne(fevrier), ligne(fevrier, 3)] };
  assert.ok((await serie.enregistrerFenetre(d, bornes)).ok);
  ecritures.length = 0;
  assert.deepEqual(await Promise.all([1, 2].map(id => serie.noterEffacement([id]))), [true, true]);
  assert.ok(ecritures.every(k => k === "etat/effacements.json"));
  const demande = { demande_le: maj, fait_le: null };
  assert.deepEqual(await serie.lireEffacements(), { 1: demande, 2: demande });
  assert.deepEqual(await serie.effacerCompte(Object.keys(await serie.lireEffacements())), { lignes_retirees: 2 });
  assert.deepEqual(await serie.lireOfficines(), {});
  assert.deepEqual((await serie.sante()).mois.map(m => m.lignes), [0, 1]);
  assert.ok(await serie.noterEffacement([1], { fait: true }));
  assert.deepEqual((await serie.lireEffacements())[1], { ...demande, fait_le: maj });
  assert.ok((await serie.enregistrerFenetre(d, bornes)).ok);
  assert.deepEqual((await serie.lire({ depuis: debut, jusqua: fevrier })).lignes, [ligne(fevrier, 3)]);
  assert.deepEqual(await serie.lireOfficines(), {});
  assert.deepEqual(await serie.purger({ avant: "2026-02" }), { mois_supprimes: 1 });
  assert.equal(objet(mois), undefined);
  assert.deepEqual(Object.keys((await serie.manifeste()).mois), ["2026-02"]);
});

await test("En production, le magasin réel lit par l'adresse directe malgré connectLambda", async () => {
  const { initialiserCacheCrm } = await import("../netlify/functions/_crm-cache.js");
  const appels = [], vrai = globalThis.fetch, avertir = console.warn, contexte = process.env.NETLIFY_BLOBS_CONTEXT;
  globalThis.fetch = async adresse => { appels.push(String(adresse)); return new Response(null, { status: 404 }); };
  console.warn = () => {};
  const evenement = charge => ({ blobs: Buffer.from(JSON.stringify(charge)).toString("base64"),
    headers: { "x-nf-site-id": "site-fictif", "x-nf-deploy-id": "0123456789abcdef01234567" } });
  try {
    initialiserCacheCrm(evenement({ url: "https://bord.test", url_uncached: "https://direct.test", token: "jeton-fictif" }));
    assert.equal(await creerSeriesCrm({ url }).manifeste(), null);
    assert.match(appels.at(-1), /^https:\/\/direct\.test\/region:eu-central-1\/site-fictif\/site:crm-series\//);
    initialiserCacheCrm(evenement({ url: "https://bord.test", token: "jeton-fictif" }));
    assert.equal(await creerSeriesCrm({ url }).manifeste(), null);
    assert.match(appels.at(-1), /^https:\/\/bord\.test\/region:eu-central-1\//);
  } finally {
    globalThis.fetch = vrai; console.warn = avertir;
    if (contexte === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = contexte;
  }
});

console.log("Séries CRM —", ok, "ok,", ko, "ko");
process.exit(ko ? 1 : 0);
