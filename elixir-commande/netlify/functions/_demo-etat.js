import { createHmac, timingSafeEqual } from "node:crypto";
import { PRODUITS, OFFICINE, COMMANDES_EXEMPLE, VERSION_JEU } from "../../src/demo/jeu.js";
import { IDS_CATEGORIES } from "../../src/notifications/regles.js";
export const JOUR = 86400e3;
export const PAR_CODE = new Map(PRODUITS.map(p => [p.cip, p]));
export const vide = () => ({ v: VERSION_JEU, commandes: [], favoris: [], alertes: [], notif: { categories: ["stock", "commandes", "infos"] } });
const objet = o => !!o && typeof o === "object" && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;
const ferme = (o, requis, optionnels = []) => objet(o) && requis.every(k => Object.hasOwn(o, k)) && Object.keys(o).every(k => [...requis, ...optionnels].includes(k));
export const codesValides = a => Array.isArray(a) && a.length <= PRODUITS.length && a.every(c => typeof c === "string" && PAR_CODE.has(c)) && new Set(a).size === a.length;
export const categoriesValides = a => Array.isArray(a) && a.length <= IDS_CATEGORIES.length && a.every(c => IDS_CATEGORIES.includes(c)) && new Set(a).size === a.length;
const lignesValides = a => Array.isArray(a) && a.length > 0 && a.length <= 40 && a.every(l => Array.isArray(l) && l.length === 2 && PAR_CODE.has(l[0]) && Number.isInteger(l[1]) && l[1] >= 1 && l[1] <= 999) && new Set(a.map(l => l[0])).size === a.length;
export const encoder = e => Buffer.from(JSON.stringify(e)).toString("base64url");
export function lireEtat(texte, maintenant) {
  try {
    if (typeof texte !== "string" || texte.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(texte)) return vide();
    const brut = Buffer.from(texte, "base64url");
    if (brut.toString("base64url") !== texte) return vide();
    const e = JSON.parse(brut.toString("utf8"));
    if (!ferme(e, ["v", "commandes", "favoris", "alertes", "notif"]) || e.v !== VERSION_JEU ||
      ![e.favoris, e.alertes, e.commandes].every(Array.isArray) ||
      !ferme(e.notif, ["categories"], ["endpoint_abrege"]) || !Array.isArray(e.notif.categories) ||
      (e.notif.endpoint_abrege !== undefined && (typeof e.notif.endpoint_abrege !== "string" || !/^(apns|fcm):[a-f0-9]{32}$/.test(e.notif.endpoint_abrege)))) return vide();
    // Une entrée périmée ou inconnue ne doit pas faire perdre les autres réglages de l'appareil.
    e.favoris = [...new Set(e.favoris.filter(c => PAR_CODE.has(c)))];
    e.alertes = [...new Set(e.alertes.filter(c => PAR_CODE.has(c)))];
    e.notif.categories = [...new Set(e.notif.categories.filter(c => IDS_CATEGORIES.includes(c)))];
    const ids = new Set();
    e.commandes = e.commandes.filter(c => {
      if (!ferme(c, ["id", "t", "lignes"]) || !Number.isSafeInteger(c.id) || c.id <= 0 || c.id > maintenant + 120000 ||
        !Number.isSafeInteger(c.t) || c.t < maintenant - 90 * JOUR || c.t > maintenant + 120000 || !lignesValides(c.lignes) || ids.has(c.id)) return false;
      ids.add(c.id); return true;
    }).slice(0, 8);
    return e;
  } catch { return vide(); }
}
// Plafond sur l'en-tête encodé (plus strict que 4 Ko de JSON). On conserve la commande la plus récente entière.
export function bornerEtat(e) {
  e.commandes = e.commandes.slice(0, 8);
  while (encoder(e).length > 4096 && e.commandes.length > 1) e.commandes.pop();
  while (encoder(e).length > 4096 && e.alertes.length) e.alertes.pop();
  while (encoder(e).length > 4096 && e.favoris.length) e.favoris.pop();
  return encoder(e);
}
export function lignesDuCorps(items) {
  const resultat = new Map();
  for (const l of Array.isArray(items) ? items.slice(0, 400) : []) {
    if (!PAR_CODE.has(l?.cip) || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > 999) continue;
    if (!resultat.has(l.cip) && resultat.size >= 40) continue;
    resultat.set(l.cip, Math.min(999, (resultat.get(l.cip) || 0) + l.qty));
  }
  return [...resultat];
}
export function itemsDe(lignes) {
  return lignes.map(([cip, qty]) => {
    const p = PAR_CODE.get(cip);
    const pn = (p.price_tiers || []).filter(t => t.min_qty <= qty).at(-1)?.price ?? p.pn;
    return { cip, name: p.name, qty, pn, total: pn * qty };
  });
}
export const jourParis = d => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
export const heureParis = d => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(d));
export function commandesDe(etat, t) {
  // Dates relatives au jour parisien, heure fixe à midi Paris (y compris changement d'heure).
  const jour = Date.parse(`${jourParis(t)}T12:00:00Z`);
  const exemples = COMMANDES_EXEMPLE.map(c => {
    const midiUtc = jour - c.jours_avant * JOUR;
    const decalage = Number(heureParis(midiUtc).slice(0, 2)) - 12;
    return { ...c, t: midiUtc - decalage * 3600000 };
  });
  return [...etat.commandes.map(c => ({ ...c, appareil: true, statut: t - c.t >= 300000 ? "sorties" : "en_cours" })), ...exemples].map(c => {
    const items = itemsDe(c.lignes), date = new Date(c.t).toISOString();
    const preparee = t - c.t >= 300000;
    const libelle = c.appareil ? `Commande d'exemple — ${preparee ? "préparée sur cet appareil, non transmise" : "enregistrée sur cet appareil, non transmise"}`
      : ({ en_cours: "En préparation", sorties: "Préparée", facturees: "Terminée", partiellement_servies: "Partiellement préparée" })[c.statut] + " — exemple fictif";
    return { ...c, reference: c.appareil ? `DEMO-${c.id}` : c.id, date, items, libelle,
      totalHt: items.reduce((s, l) => s + l.total, 0), nbLignes: items.length,
      pharmacyName: OFFICINE.name, pharmacyCip: OFFICINE.cip, pharmacyEmail: "", isClient: true,
      csv: "", enteredBy: null, processed: c.appareil ? false : c.statut !== "en_cours", source: "catalogue" };
  }).sort((a, b) => b.t - a.t);
}
export function commandePublique(c, detail = false) {
  const servie = c.statut !== "en_cours", partielle = c.statut === "partiellement_servies";
  const lignes = c.items.map((l, i) => ({ produit: l.name, cip: l.cip, commande: l.qty,
    servi: servie ? (partielle && i === 0 ? l.qty - 1 : l.qty) : 0, non_servi: partielle && i === 0 ? 1 : 0 }));
  return { reference: c.reference, date: jourParis(c.date), heure: heureParis(c.date), origine: "site", etat: c.libelle,
    lignes: detail ? lignes : lignes.length, lignes_non_servies: lignes.filter(l => l.servi === 0 && l.non_servi > 0).length, lignes_partielles: lignes.filter(l => l.servi > 0 && l.non_servi > 0).length,
    factures: [], avoirs: [], reference_site: c.appareil ? String(c.id) : null,
    ...(detail ? { entierement_non_servie: false, etapes: [{ cle: "enregistree", libelle: "Enregistrée pour exemple", date: jourParis(c.date), fait: true },
      { cle: "preparee", libelle: "Préparée pour exemple", date: servie ? jourParis(c.date) : null, fait: servie }], lots: [], livraisons: [], retours: [] } : {}) };
}
const mac = (secret, texte) => createHmac("sha256", secret).update(`demo-document-v1:${texte}`).digest();
export function signerDocument(c, config, session, t) {
  const texte = encoder({ v: VERSION_JEU, reference: c.reference, date: c.date, lignes: c.lignes, exp: Math.min(t + 900000, session.exp * 1000), c: session.c });
  return `${texte}.${mac(config.secret, texte).toString("base64url")}`;
}
export function lireDocument(id, config, session, t) {
  try {
    if (typeof id !== "string" || id.length > 4096) return null;
    const [texte, signature, extra] = id.split(".");
    if (extra !== undefined || !/^[A-Za-z0-9_-]+$/.test(texte) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return null;
    const sig = Buffer.from(signature, "base64url");
    if (sig.toString("base64url") !== signature || !timingSafeEqual(sig, mac(config.secret, texte))) return null;
    const c = JSON.parse(Buffer.from(texte, "base64url").toString("utf8"));
    if (c.v !== VERSION_JEU || c.c !== session.c || !Number.isSafeInteger(c.exp) || t >= c.exp || !/^DEMO-\d{3,16}$/.test(c.reference) ||
      !Number.isFinite(Date.parse(c.date)) || !lignesValides(c.lignes)) return null;
    return { ...c, items: itemsDe(c.lignes) };
  } catch { return null; }
}
