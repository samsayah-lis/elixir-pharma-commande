import { createHash } from "node:crypto";
import { z } from "zod";
import { erreurCrm } from "./_crm-stock.js";
import { ACTEUR_SYSTEME, CODE, baseSiteCrm, estApercuCrm, uuid, version, valider, reglagesMoteurSchema } from "./_crm-regles.js";
import { dansFenetreEnvoi, jourParis, instantParis, prochainOuvre, jourLibre } from "./_crm-calendrier.js";
import { decalerJour } from "./_crm-indicateurs.js";
import { empreinte, fabriquerJeton, lireJeton, normaliserAdresse, secretsOpposition } from "./_crm-jeton.js";
import { lienValide, verifierMessage, verifierProgrammation } from "../../src/notifications/regles.js";
import { splitEmails } from "./_pharmacies.js";
import { odoo } from "./_odoo-rpc.js";

export const CANAUX_BASE = [
  ["site","Menu du site","automatique"], ["whatsapp_groupe","Groupe WhatsApp","manuel"],
  ["push","Notification de l'appli","automatique"], ["email","E-mail","automatique"],
  ["whatsapp","WhatsApp individuel","assiste"], ["telephone","Téléphone","assiste"],
  ["visite","Visite","assiste"], ["colis","Dépliant dans les colis","manuel"],
].map(([code, libelle, mode], ordre) => ({ code, libelle, mode, couleur: null, actif: code !== "colis", ordre, base: true }));
export const MENTION_STOP = "Répondez STOP pour ne plus recevoir nos messages.";

const PROGRAMMES_MAX = 50;
const MOTEUR = "messages.moteur";
const menuAbsent = "Le menu du site n'est pas en ligne : activez-le dans l'admin du site, puis validez.";
const changement = "Le contenu a changé depuis la validation : validez de nouveau.";
const plans = deps => deps.modules?.plans ?? import("./_crm-plans.js");
const promotions = deps => deps.modules?.promotions ?? import("./_crm-promotions.js");
const contenus = deps => deps.modules?.contenus ?? import("./_crm-contenus.js");
const sha = texte => createHash("sha256").update(texte).digest("hex");
const index = lignes => new Map(lignes.map(l => [l.id, l]));
const choisir = (objet, cles) => Object.fromEntries(cles.map(k => [k, objet[k] ?? null]));
const compteIds = comptes => comptes instanceof Map ? [...comptes.keys()] : [...comptes].map(c => c.id ?? c);
const bloque = c => !c || c.archive || c.statut === "hors_cible" || !!c.exclusion || !!c.fusion_vers;
const terminee = p => ["terminee", "archivee"].includes(p?.statut);
const activite = m => ["telephone", "visite"].includes(m.canal);
const enCours = m => ["programme", "en_cours"].includes(m.statut);
const strict = z.strictObject;
const code = z.string().regex(CODE);
const date = z.iso.date();
const page = z.number().int().min(1).max(100000).default(1);
const vide = strict({});
const conflitVersion = "Conflit de version : rechargez l'enregistrement.";
function exiger(ok, texte = "Entrée invalide.", statut = 400) {
  if (!ok) throw erreurCrm(statut, texte);
}
function verifierVersion(l, v) {
  exiger(l.version === valider(version, v), conflitVersion, 409);
}
async function lire(stock, table, id) {
  const ligne = await stock.lire(table, id);
  exiger(ligne, "Enregistrement introuvable.", 404);
  return ligne;
}
async function parLots(stock, table, cle, valeurs, params = {}) {
  const liste = [...new Set(valeurs)].filter(Boolean), resultat = [];
  for (let i = 0; i < liste.length; i += 80)
    resultat.push(...await stock.toutes(table, { ...params, [cle]: "in.(" + liste.slice(i, i + 80).join(",") + ")" }));
  return resultat;
}
function sansAdresse(v) {
  if (typeof v === "string") return !v.includes("@") ? v : v.replace(/[^\s<>"'@]+@[^\s<>"'@.]+[.][^\s<>"'@]+/gu, "[adresse masquée]");
  if (Array.isArray(v)) return v.map(sansAdresse);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sansAdresse(x)]));
  return v;
}

export function rendre(texte, variables) {
  return texte.split(/\r?\n/).filter(ligne => {
    const cle = ligne.trim().match(/^\{(conditions|accroche)\}$/)?.[1];
    return !cle || String(variables[cle] ?? "").trim();
  }).map(ligne => ligne.replace(/\{(\w+)\}|[{}]/g, (mot, cle) => {
    exiger(cle && Object.hasOwn(variables, cle) && String(variables[cle] ?? "").trim(), "Variable absente ou inconnue : " + mot);
    return variables[cle];
  })).join("\n");
}
export function lienWhatsapp(numero, texte) {
  return /^\+33[67]\d{8}$/.test(numero) ? "https://wa.me/" + numero.slice(1) + "?text=" + encodeURIComponent(texte) : null;
}
export function lienMailto(adresse, objet, corps) {
  const a = normaliserAdresse("email", adresse);
  if (!a || /[?#&]/.test(a)) return null;
  return "mailto:" + a + "?subject=" + encodeURIComponent(objet.replace(/[\r\n\u2028\u2029]+/g, " ")) + "&body=" + encodeURIComponent(corps);
}
export function lienOpposition({ compte_id, adresse }, { env }) {
  const e = empreinte("email", adresse);
  if (!e) return null;
  const [secret] = secretsOpposition(env);
  exiger(secret, "Lien d'opposition indisponible.", 503);
  return baseSiteCrm(env) + "/.netlify/functions/crm-opposition?j=" + fabriquerJeton({ compte_id, empreinte: e }, secret);
}
const piedComplet = p => ["raison_sociale", "adresse", "raison", "mention"].every(k => typeof p?.[k] === "string" && p[k].trim()) &&
  z.url({ protocol: /^https?$/ }).safeParse(p.mention).success;
export function piedEmail(pied, lien) {
  exiger(piedComplet(pied) && lien, "Pied d'e-mail incomplet.");
  return [pied.raison_sociale, pied.adresse, pied.raison,
    "Vous pouvez vous opposer à nos offres à tout moment, sans incidence sur vos commandes. Ne plus recevoir nos offres : " + lien,
    "Politique de confidentialité : " + pied.mention].join("\n");
}
const echapper = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
function documentHtml(titre, corps) {
  const texte = corps.split(/(https?:\/\/[^\s<>"']+)/g).map(s => {
    if (!/^https?:\/\//.test(s)) return echapper(s);
    const lien = s.replace(/[.,;:!?)»]+$/u, "");
    const t = echapper(lien);
    return '<a href="' + t + '">' + t + '</a>' + echapper(s.slice(lien.length));
  }).join("").replaceAll("\n", "<br>");
  return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>' + echapper(titre) +
    '</title></head><body><h1>' + echapper(titre) + '</h1><p>' + texte + '</p></body></html>';
}

export async function opposes({ stock, canal, comptes = [], empreintes = [] }) {
  const params = { canal: "in.(" + canal + ",tous)", leve_le: "is.null", select: "compte_id,empreinte" };
  const [c, e] = await Promise.all([
    parLots(stock, "oppositions", "compte_id", compteIds(comptes), { ...params, empreinte: "is.null" }),
    parLots(stock, "oppositions", "empreinte", empreintes, params),
  ]);
  return { comptes: new Set(c.map(l => l.compte_id)), empreintes: new Set(e.map(l => l.empreinte)) };
}

async function historique(stock, comptes, du) {
  const ids = compteIds(comptes);
  const depuis = du && "gte." + instantParis(du, "00:00").toISOString();
  const [actions, lignes] = await Promise.all([
    parLots(stock, "activites", "compte_id", ids, { statut: "eq.fait", ...(du && { realise_at: depuis }),
      select: "compte_id,realise_at,canal,type,origine,titre,resultat_code,assigne_email,auteur_email" }),
    parLots(stock, "message_envois", "compte_id", ids, { statut: "eq.envoye", ...(du && { fait_le: depuis }) }),
  ]);
  return { actions, lignes };
}
export async function pression({ stock, comptes, du, au }) {
  const { actions, lignes } = await historique(stock, comptes, du);
  const total = new Map();
  const vus = new Set();
  function compter(id, instant, message) {
    if (!instant) return;
    const jour = jourParis(new Date(instant));
    if (jour < du || jour > au) return;
    if (message) {
      const cle = message + "|" + id;
      if (vus.has(cle)) return;
      vus.add(cle);
    }
    total.set(id, (total.get(id) || 0) + 1);
  }
  for (const a of actions) if (["plan", "promotion"].includes(a.origine) && a.resultat_code !== "non_joint") compter(a.compte_id, a.realise_at);
  for (const l of lignes) compter(l.compte_id, l.fait_le, l.message_id);
  return total;
}
const semaine = (stock, comptes, au) => pression({ stock, comptes, du: decalerJour(au, -6), au });
async function messagesDesLignes(stock, lignes) {
  return index(await parLots(stock, "messages", "id", lignes.map(l => l.message_id), { select: "id,titre,canal,envoye_par" }));
}
export async function dejaContactes({ stock, canal, comptes }) {
  const { actions, lignes } = await historique(stock, comptes);
  const messages = await messagesDesLignes(stock, lignes);
  const ids = new Set(actions.filter(a => a.canal === canal && a.resultat_code === "envoye").map(a => a.compte_id));
  for (const l of lignes) if (messages.get(l.message_id)?.canal === canal) ids.add(l.compte_id);
  return ids;
}
export async function derniersContacts({ stock, compte_id, limite = 5 }) {
  const { actions, lignes } = await historique(stock, [compte_id]);
  const messages = await messagesDesLignes(stock, lignes);
  const noms = new Map();
  for (const p of await stock.toutes("equipe")) {
    for (const cle of [p.id, p.utilisateur_id, p.email]) if (cle) noms.set(cle, p.nom_affiche);
  }
  return sansAdresse([
    ...actions.map(a => ({ le: a.realise_at, canal: a.canal ?? (a.type === "appel" ? "telephone" : a.type),
      origine: a.origine ?? "saisie", titre: a.titre, resultat_code: a.resultat_code ?? null,
      par: noms.get(a.assigne_email || a.auteur_email) ?? null })),
    ...lignes.map(l => {
      const m = messages.get(l.message_id);
      return { le: l.fait_le, canal: m?.canal, origine: "promotion", titre: m?.titre ?? null,
        resultat_code: "envoye", par: noms.get(l.fait_par) ?? noms.get(m?.envoye_par) ?? (l.fait_par === ACTEUR_SYSTEME.id ? "Système" : null) };
    }),
  ].sort((a, b) => Date.parse(b.le) - Date.parse(a.le)).slice(0, Math.max(0, Math.min(5, limite))));
}

async function notifications(deps) {
  if (deps.push) return deps.push;
  const p = await import("./_push.js");
  return { config: () => p.configPush(deps.env), stock: p.creerStockPush(deps), lancer: p.lancerEnvoi };
}
async function contactsParCompte(stock, comptes) {
  const map = new Map();
  for (const c of await parLots(stock, "contacts", "compte_id", compteIds(comptes), { actif: "eq.true", order: "principal.desc,id.asc" })) {
    if (!map.has(c.compte_id)) map.set(c.compte_id, []);
    map.get(c.compte_id).push(c);
  }
  return map;
}
function mobile(c, contacts) {
  const principal = contacts.get(c?.id)?.find(x => x.principal);
  return [principal?.mobile, c?.mobile, c?.telephone, principal?.telephone].map(n => normaliserAdresse("whatsapp", n))
    .find(n => lienWhatsapp(n, "")) ?? null;
}
async function adressesSite(ids, deps) {
  const resultat = new Set();
  for (let i = 0; i < ids.length; i += 200) {
    const fiches = await (deps.odoo ?? odoo)("res.partner", "search_read", [[["commercial_partner_id", "in", ids.slice(i, i + 200)],
      ["active", "=", true], ["email", "!=", false], ["company_id", "in", [2, false]]]],
    { fields: ["email", "commercial_partner_id"], context: { allowed_company_ids: [2], lang: "fr_FR" } }, { timeoutMs: 20000 });
    for (const f of fiches) for (const a of splitEmails(f.email)) resultat.add(f.commercial_partner_id[0] + "|" + a);
  }
  return resultat;
}
async function coordonnees({ stock, deps, comptes, reglages }, nuit = false) {
  const sources = reglages.email.sources;
  const ids = [...new Set([...comptes.values()].map(c => c.odoo_id).filter(Boolean))];
  const contacts = await contactsParCompte(stock, comptes);
  const site = nuit || sources.includes("site") ? await stock.comptesSite(ids) : [];
  const actuelles = sources.includes("site") ? await adressesSite(ids, deps) : new Set();
  const parFiche = new Map();
  for (const { odoo_id, email } of site) {
    if (!parFiche.has(odoo_id)) parFiche.set(odoo_id, []);
    const a = normaliserAdresse("email", email);
    if (a && actuelles.has(odoo_id + "|" + a)) parFiche.get(odoo_id).push(a);
  }
  const resultat = new Map();
  for (const [id, c] of comptes) {
    const liste = sources.includes("crm") ? [...(contacts.get(id) ?? []).map(x => x.email), c.email] : [];
    liste.push(...(parFiche.get(c.odoo_id) ?? []));
    const adresses = new Map();
    for (const a of liste) {
      const e = empreinte("email", a);
      if (e) adresses.set(e, normaliserAdresse("email", a));
    }
    resultat.set(id, { adresses, mobile: mobile(c, contacts), site: parFiche.has(c.odoo_id) });
  }
  return resultat;
}
export async function joignabilite(ctx) {
  const { stock, deps, comptes } = ctx;
  const infos = await coordonnees(ctx, true);
  const push = await notifications(deps);
  const abonnes = new Set((await push.stock?.abonnements.tous() ?? []).filter(a => a.role === "pharmacie").map(a => a.pharmacy_cip));
  const resultats = new Map();
  const liste = [...infos.values()];
  const e = await opposes({ stock, canal: "email", comptes, empreintes: liste.flatMap(x => [...x.adresses.keys()]) });
  const w = await opposes({ stock, canal: "whatsapp", comptes, empreintes: liste.map(x => empreinte("whatsapp", x.mobile)) });
  const p = await opposes({ stock, canal: "push", comptes });
  for (const [id, { adresses, mobile, site }] of infos) resultats.set(id, {
    email: e.comptes.has(id) ? 0 : Math.min(3, [...adresses.keys()].filter(a => !e.empreintes.has(a)).length),
    whatsapp: !!mobile && !w.comptes.has(id) && !w.empreintes.has(empreinte("whatsapp", mobile)),
    push: !p.comptes.has(id) && abonnes.has(comptes.get(id).cip), site,
  });
  return resultats;
}

export async function listerCanaux(stock) {
  const canaux = new Map(CANAUX_BASE.map(c => [c.code, { id: null, version: null, ...c }]));
  for (const c of await stock.toutes("canaux")) {
    const base = canaux.get(c.code);
    canaux.set(c.code, { ...base, ...c, base: !!base, mode: base?.mode ?? "manuel" });
  }
  return [...canaux.values()].sort((a, b) => a.ordre - b.ordre);
}
const publiee = (i, jour) => !!i.politique_publiee_le && i.politique_publiee_le <= jour;
function verrou({ information: i, email }, jour, env = process.env) {
  const conditions = [
    ["information", publiee(i, jour) && i.information_envoyee_le && decalerJour(i.information_envoyee_le, i.delai_jours) <= jour, "direction"],
    ["variable", (env.CONTEXT === undefined || env.CONTEXT === "production") && env.CRM_EMAIL_COMMERCIAL === "oui", "developpeur"],
    ["reglage", email.expediteur && email.ouvert, "admin"],
    ["secrets", secretsOpposition(env).length && env.RESEND_API_KEY, "developpeur"],
    ["pied", piedComplet(email.pied), "admin"],
  ].map(([code, ok, qui]) => ({ code, ok: !!ok, qui }));
  return { conditions, ouvert: conditions.every(c => c.ok) };
}
const clesReglages = ["risque", "pression", "information", "email", "whatsapp", "planning", "textes", "objectifs", "conservation"];
async function etat({ stock, deps, maintenant }) {
  const jour = jourParis(maintenant());
  const { moteur, version } = await stock.reglagesMoteur();
  const email = verrou(moteur, jour, deps.env);
  const push = await notifications(deps);
  const [canaux, personnes, scores, comptes, ouverture, abonnements] = await Promise.all([
    listerCanaux(stock), stock.toutes("equipe", { actif: "eq.true" }),
    stock.toutes("scores", { order: "compte_id.asc", select: "compte_id,joignable,exclusion" }),
    stock.toutes("comptes", { archive: "eq.false", select: "id,cip,statut,telephone,mobile,fusion_vers" }),
    push.stock?.reglages.lire({ frais: true }), push.stock?.abonnements.tous(),
  ]);
  const parId = index(comptes);
  const refus = new Map();
  for (const o of await stock.toutes("oppositions", { leve_le: "is.null", empreinte: "is.null", select: "compte_id,canal" })) {
    if (!refus.has(o.compte_id)) refus.set(o.compte_id, new Set());
    refus.get(o.compte_id).add(o.canal);
  }
  const eligibles = scores.filter(s => !s.exclusion && !bloque(parId.get(s.compte_id)) &&
    /^2\d{6}$/.test(parId.get(s.compte_id).cip) && !refus.get(s.compte_id)?.has("tous"));
  const abonnes = new Set((abonnements ?? []).filter(a => a.role === "pharmacie").map(a => a.pharmacy_cip));
  const capacite = personnes.some(p => p.capacite_jour > 0);
  const joignables = new Map();
  for (const c of canaux) {
    const raisons = [];
    if (!c.actif) raisons.push("inactif");
    if (c.code === "email" && !email.ouvert) raisons.push("verrou_ferme");
    if (c.code === "whatsapp") {
      if (!moteur.whatsapp.numero_emetteur) raisons.push("numero_absent");
      if (!publiee(moteur.information, jour)) raisons.push("politique_non_publiee");
    }
    if (c.code === "push") {
      if (!push.config().ok) raisons.push("notifications_incompletes");
      if (ouverture?.ouverture === "fermee") raisons.push("notifications_fermees");
      if (!abonnes.size) raisons.push("aucun_abonne");
    }
    if (["telephone", "visite"].includes(c.code) && !capacite) raisons.push("capacite_absente");
    c.raisons = raisons;
    c.pret = !raisons.length;
    const ids = new Set(eligibles.filter(s => {
      if (refus.get(s.compte_id)?.has(c.code)) return false;
      const compte = parId.get(s.compte_id);
      if (c.code === "push") return abonnes.has(compte.cip) && s.joignable?.push !== false;
      if (c.code === "telephone") return compte.telephone || compte.mobile;
      return ["whatsapp", "site", "email"].includes(c.code) ? s.joignable?.[c.code] : true;
    }).map(s => s.compte_id));
    joignables.set(c.code, ids);
    c.portee = ids.size;
  }
  return { canaux, email, moteur, version, jour, eligibles, personnes, joignables, parId, scores };
}
export async function etatCanaux(ctx) {
  const { stock, deps, u } = ctx;
  const { canaux, email, moteur, version, jour } = await etat(ctx);
  const secrets = secretsOpposition(deps.env);
  const essai = { compte_id: ACTEUR_SYSTEME.id, empreinte: sha("essai") };
  const retour = secrets.length && lireJeton(fabriquerJeton(essai, secrets[0]), secrets);
  const { total } = await stock.requete("oppositions", { select: "id", limit: 1, source: "eq.lien",
    created_at: "gte." + instantParis(decalerJour(jour, -29), "00:00").toISOString() });
  return { canaux, email, version, reglages: u?.role === "admin" ? choisir(moteur, clesReglages) : null,
    opposition: { secret: !!secrets.length, ancien: ((deps.env ?? process.env).CRM_OPPOSITION_SECRET_ANCIEN?.length ?? 0) >= 32, essai: retour?.empreinte === essai.empreinte &&
      retour.compte_id === essai.compte_id, par_lien_30j: total } };
}

function coderPlannings(modeles, livres) {
  const pris = new Set(livres.map(m => m.code));
  for (const m of modeles) {
    if (m?.code == null) continue;
    exiger(!pris.has(m.code), "Ce code de planning est déjà utilisé.");
    pris.add(m.code);
  }
  return modeles.map(m => {
    if (m?.code !== undefined || typeof m?.nom !== "string") return m;
    const nom = m.nom.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const base = (/^[a-z].+/.test(nom) ? nom : "planning_" + nom).slice(0, 30);
    let code = base;
    for (let i = 2; pris.has(code); i++) {
      const suffixe = "_" + i;
      code = base.slice(0, 30 - suffixe.length) + suffixe;
    }
    pris.add(code);
    return { ...m, code };
  });
}

async function actionCanaux(ctx, d) {
  const { stock, b, u, verbe, deps, maintenant } = ctx;
  if (verbe === "enregistrer") {
    const data = valider(strict({ code, libelle: z.string().trim().min(1).max(40), couleur: z.string().regex(/^#[0-9a-f]{6}$/).nullish(),
      actif: z.boolean().optional(), ordre: z.number().int().optional() }), d);
    const base = CANAUX_BASE.find(c => c.code === data.code);
    data.mode = base?.mode ?? "manuel";
    if (b.id) {
      exiger((await lire(stock, "canaux", b.id)).code === data.code);
      return stock.modifier("canaux", b.id, b.version, data, u, b.action);
    }
    return stock.creer("canaux", { actif: base?.actif ?? true, ordre: base?.ordre ?? 100, ...data }, u, b.action);
  }
  if (verbe !== "regler") valider(vide, d);
  if (verbe === "etat") return await stock.schemaLot() ? etatCanaux(ctx) : { schema: false };
  valider(version, b.version);
  const { moteur } = await stock.reglagesMoteur();
  let cle = "email", valeur;
  if (verbe === "regler") {
    ({ cle, valeur } = valider(strict({ cle: z.enum([...clesReglages, "fermeture"]), valeur: z.record(z.string(), z.unknown()) }), d));
    if (cle === "email") {
      exiger(!Object.keys(valeur).some(k => k.startsWith("ouvert")), "Utilisez la commande d'ouverture du canal.");
      valeur = { ...moteur.email, ...valeur };
    }
    if (cle === "planning" && Array.isArray(valeur.modeles)) {
      const { MODELES_PLANNING } = await contenus(deps);
      valeur.modeles = coderPlannings(valeur.modeles, MODELES_PLANNING ?? []);
    }
    valider(reglagesMoteurSchema, { ...moteur, [cle]: valeur });
  } else {
    exiger(["ouvrir", "fermer"].includes(verbe));
    const ouvert = verbe === "ouvrir";
    valeur = { ...moteur.email, ouvert, ouvert_par: ouvert ? u.email : null, ouvert_le: ouvert ? maintenant().toISOString() : null };
    if (ouvert) {
      const manques = verrou({ ...moteur, email: valeur }, jourParis(maintenant()), deps.env).conditions.filter(c => !c.ok);
      exiger(!manques.length, "Conditions manquantes : " + manques.map(c => c.code).join(", "), 409);
    }
  }
  return stock.ecrireReglagesMoteur(b.version, cle, valeur, u, b.action);
}

const motif = z.string().trim().min(1).max(1000);
function dateMotif(texte) {
  const [date, heure, suite] = texte.split(/\s+/);
  if (suite !== undefined) return false;
  if (heure && !/^(?:[01]?\d|2[0-3])[:h.][0-5]\d$/.test(heure)) return false;
  const parties = date.split(/[./_-]/);
  if (parties.length !== 3) return false;
  if (parties[0].length === 4) parties.reverse();
  const [jour, mois, annee] = parties;
  return /^(?:0?[1-9]|[12]\d|3[01])$/.test(jour) && /^(?:0?[1-9]|1[0-2])$/.test(mois) &&
    (/^(?:19|20)\d\d$/.test(annee) || (heure && /^\d\d$/.test(annee)));
}
function motifPublic(valeur) {
  // Examiner la suite entière pour ne jamais isoler une date au milieu d'un numéro.
  return valeur && sansAdresse(valeur).replace(/\+?\d(?:[\s()./_-]*\d){8,}(?:[:h]\d\d)?/g,
    suite => dateMotif(suite) ? suite : "[numéro masqué]");
}
function oppositionPublique(l) {
  const resultat = choisir(l, ["id", "version", "compte_id", "canal", "source", "motif", "created_at", "leve_le", "leve_motif"]);
  for (const k of ["motif", "leve_motif"]) resultat[k] = motifPublic(resultat[k]);
  return resultat;
}
async function pageOppositions({ stock, deps }, f) {
  const champs = ["id", "nom", "ville", "cip"];
  const offset = (f.page - 1) * 100;
  const params = { order: "created_at.desc,id.asc", ...(f.actives && { leve_le: "is.null" }) };
  const liens = await stock.toutes("oppositions", { ...params, source: "eq.lien", canal: "eq.email", select: "empreinte" });
  const partages = new Map(liens.filter(l => l.empreinte).map(l => [l.empreinte, new Set()]));
  let comptes, lignes, total, rapprochement_incomplet;
  if (partages.size) {
    comptes = index(await stock.toutes("comptes", { select: "id,nom,ville,cip,email,odoo_id",
      ...(f.compte_id && { id: "eq." + f.compte_id }) }));
    const { moteur } = await stock.reglagesMoteur();
    let infos;
    const lireOdoo = async (...args) => {
      try { return await (deps.odoo ?? odoo)(...args); }
      catch (e) { rapprochement_incomplet = true; throw e; }
    };
    try {
      infos = await coordonnees({ stock, deps: { ...deps, odoo: lireOdoo }, comptes, reglages: moteur });
    } catch (e) {
      if (!rapprochement_incomplet) throw e;
      infos = await coordonnees({ stock, deps, comptes, reglages: { email: { sources: ["crm"] } } });
    }
    for (const [id, info] of infos) {
      for (const e of info.adresses.keys()) partages.get(e)?.add(id);
    }
    // Une même opposition peut chevaucher deux pages une fois les officines rapprochées.
    lignes = [];
    total = 0;
    const refus = await stock.toutes("oppositions", params);
    for (const l of refus) {
      if (!l.leve_le && l.canal === "email") partages.get(l.empreinte)?.delete(l.compte_id);
    }
    for (const l of refus) {
      const ids = new Set([l.compte_id]);
      if (l.source === "lien" && l.canal === "email") for (const id of partages.get(l.empreinte) ?? []) ids.add(id);
      for (const compte_id of ids) {
        if (f.compte_id && compte_id !== f.compte_id) continue;
        if (total >= offset && lignes.length < 100) lignes.push({ ...l, compte_id });
        total++;
      }
    }
  } else {
    ({ lignes, total } = await stock.requete("oppositions", { ...params, select: "*", limit: 100, offset,
      ...(f.compte_id && { compte_id: "eq." + f.compte_id }) }));
    if (!f.compte_id && lignes.length) {
      const ids = [...new Set(lignes.map(l => l.compte_id).filter(Boolean))];
      comptes = ids.length ? index(await stock.toutes("comptes", { select: champs.join(","), id: "in.(" + ids.join(",") + ")" })) : new Map();
    }
  }
  return { total, ...(rapprochement_incomplet && { rapprochement_incomplet }), lignes: lignes.map(l => {
    const ligne = oppositionPublique(l);
    if (!f.compte_id) {
      ligne.compte = choisir(comptes.get(l.compte_id) ?? { id: l.compte_id }, champs);
      for (const cle of ["nom", "ville"]) ligne.compte[cle] = motifPublic(ligne.compte[cle]);
    }
    return ligne;
  }) };
}

async function refusDesDoublons(stock, refus) {
  if (!refus.empreinte) return [];
  const memes = await stock.toutes("oppositions", { canal: "eq." + refus.canal, empreinte: "eq." + refus.empreinte,
    leve_le: "is.null", select: "id,version,compte_id" });
  if (memes.length < 2) return [];
  const vus = new Set([refus.compte_id]);
  let niveau = [refus.compte_id];
  while (niveau.length) {
    const doublons = await parLots(stock, "comptes", "fusion_vers", niveau, { select: "id" });
    niveau = doublons.map(c => c.id).filter(id => !vus.has(id));
    for (const id of niveau) vus.add(id);
  }
  return memes.filter(l => l.id !== refus.id && vus.has(l.compte_id));
}

async function actionOppositions(ctx, d) {
  const { stock, b, u, verbe, deps, maintenant } = ctx;
  if (verbe === "lister") {
    valider(vide, d);
    const f = valider(strict({ compte_id: uuid.optional(), actives: z.boolean().optional(), page }), b.filtres ?? {});
    const { lignes, ...bilan } = await pageOppositions(ctx, f);
    // Une clôture et une saisie directe ont toutes deux la source « manuel » en base.
    const manuelles = lignes.filter(l => l.source === "manuel").map(l => l.id);
    const journal = await parLots(stock, "journal", "objet_id", manuelles,
      { select: "objet_id", objet: "eq.oppositions", action: "eq.activites.terminer" });
    const actions = new Set(journal.map(j => j.objet_id));
    return { lignes: lignes.map(l => actions.has(l.id) ? { ...l, origine: "action" } : l), ...bilan };
  }
  if (verbe === "lever") {
    exiger(u.role === "admin", "Accès refusé.", 403);
    const { motif: leve_motif } = valider(strict({ motif }), d);
    const l = await lire(stock, "oppositions", b.id);
    exiger(!l.leve_le, "Opposition déjà levée.", 409);
    verifierVersion(l, b.version);
    const champs = { leve_motif: motifPublic(leve_motif), leve_le: maintenant().toISOString(), leve_par: u.email };
    const lever = ligne => stock.modifier("oppositions", ligne.id, ligne.version, champs, u, b.action);
    // Garder le refus principal actif et visible si une levée annexe échoue.
    for (const doublon of await refusDesDoublons(stock, l)) await lever(doublon);
    return oppositionPublique(await lever(l));
  }
  exiger(verbe === "creer");
  const x = valider(strict({ compte_id: uuid, canal: z.enum(["tous", "email", "whatsapp", "telephone", "push", "visite"]),
    motif: motif.optional(), valeur: motif.optional() }), d);
  if (x.canal === "tous") {
    exiger(u.role === "admin", "Accès refusé.", 403);
    exiger(x.motif && !x.valeur, "Un motif est obligatoire pour exclure le compte.");
  }
  const e = empreinte(x.canal, x.valeur);
  exiger(!x.valeur || e);
  exiger(!(await lire(stock, "comptes", x.compte_id)).fusion_vers,
    "Cette fiche est rattachée à une autre : enregistrez le refus sur la fiche principale.", 409);
  const cible = { compte_id: x.compte_id, canal: x.canal };
  const resultat = await stock.enregistrerOpposition({ ...cible, empreinte: e, source: "manuel", motif: motifPublic(x.motif), auteur_email: u.email }, u, b.action);
  await (await plans(deps)).apresOpposition(cible, { stock, deps, maintenant, u });
  return resultat;
}

const champsMessage = {
  promotion_id: uuid.nullish(), canal: code, date_prevue: date,
  heure_prevue: z.iso.time({ precision: -1 }).default("10:00"),
  titre: z.string().max(500).nullish(), corps: z.string().max(20000).default(""),
  lien: z.string().max(500).nullish(), audience: z.enum(["toutes", "cibles", "groupe"]).optional(),
  taille: z.number().int().positive().max(2147483647).nullish(), notes: z.string().max(5000).nullish(),
};
const brouillon = { statut: "brouillon", valide_par: null, valide_le: null, valide_empreinte: null,
  attestation_nom: null, attestation_le: null, bilan: {}, erreur_code: null };
const audienceParDefaut = canal => canal === "whatsapp_groupe" ? "groupe" :
  ["push", "whatsapp", "telephone", "visite"].includes(canal) ? "cibles" : "toutes";
const menus = async ctx => (await promotions(ctx.deps)).menusDuSite({ stock: ctx.stock });
const lirePromotion = (stock, m) => m.promotion_id ? lire(stock, "promotions", m.promotion_id) : null;
const menuEnLigne = (p, menu) => p?.type !== "offre_prix" || menu?.etat === "en_ligne";
function verifierTextes({ titre, corps, notes }) {
  exiger(![titre, corps, notes].some(t => /[^\s@]@[^\s@.]+[.][^\s@]|\[adresse masquée\]/iu.test(t)),
    "N'écrivez pas d'adresse e-mail dans ce texte.");
}
function verifierTarif(p) {
  exiger(p?.classe_contenu !== "medicament" || p.menu_cle,
    "Ce médicament n'a pas de prix de menu : rattachez la promotion à un menu du site.");
}
function chemin(m, p) {
  if (p?.classe_contenu === "medicament") {
    const lien = lienValide("/?cip=" + p.produits?.[0]?.cip);
    exiger(lien, "Code produit absent ou invalide.");
    return lien;
  }
  const lien = lienValide(m.lien || (p?.menu_cle ? "/?menu=" + p.menu_cle : "/"));
  exiger(lien, "Le lien doit mener à une page du site.");
  return lien;
}
async function preparerBrouillon(ctx, d) {
  const m = valider(strict(champsMessage), d);
  verifierTextes(m);
  const p = await lirePromotion(ctx.stock, m);
  exiger(m.canal !== "site" || p?.menu_cle, "Cette promotion n'a pas de menu sur le site : pas de message Menu du site.");
  exiger(!terminee(p), "Cette promotion est terminée.", 409);
  exiger((await listerCanaux(ctx.stock)).some(c => c.code === m.canal), "Canal inconnu.");
  const audience = audienceParDefaut(m.canal);
  m.audience ??= audience;
  exiger((m.audience === audience || (m.canal === "email" && m.audience === "cibles")) && (p || m.audience !== "cibles"), "Audience invalide.");
  if (p?.classe_contenu === "medicament") {
    verifierTarif(p);
    const modele = (await contenus(ctx.deps)).TEXTES_CANAUX[m.canal]?.medicament;
    exiger(modele && (!m.titre || m.titre === modele.titre) && (!m.corps || m.corps === modele.corps), "Le texte réglementé ne peut être modifié.");
    verifierTextes(modele);
    Object.assign(m, modele);
  }
  exiger(m.canal !== "email" || !/[\n\r\u2028\u2029]/.test(m.titre), "Objet sur une seule ligne.");
  return { ...brouillon, ...choisir(m, Object.keys(champsMessage)), lien: chemin(m, p) };
}
const euros = n => Number(n).toFixed(2).replace(".", ",") + " € HT";
async function composer(ctx, m, p, menu) {
  verifierTarif(p);
  const { EXPEDITEUR, TEXTES_CANAUX } = await contenus(ctx.deps);
  const medicament = p?.classe_contenu === "medicament";
  if (medicament) {
    const modele = TEXTES_CANAUX[m.canal]?.medicament;
    exiger(modele && m.titre === modele.titre && m.corps === modele.corps, "Le texte réglementé ne peut être modifié.");
  }
  const produits = (p?.produits ?? []).map(x => ({ nom: x.nom, prix: menu?.produits.find(y => y.cip === x.cip)?.prix }));
  const prix = produits.map(x => x.prix).filter(x => x != null && Number.isFinite(+x));
  const lien = chemin(m, p);
  const variables = {
    produit: produits.length === 1 ? produits[0].nom : p?.nom,
    prix: prix.length && prix.length === produits.length ? (prix.length > 1 ? "à partir de " : "") + euros(Math.min(...prix)) : "",
    liste: produits.slice(0, 10).map(x => x.nom + (x.prix == null ? "" : " — " + euros(x.prix))).join("\n"),
    fin: p?.fin?.split("-").reverse().join("/"), conditions: p?.conditions, accroche: p?.accroche, expediteur: EXPEDITEUR,
    lien: m.canal === "push" ? lien : baseSiteCrm(ctx.deps.env) + lien,
  };
  const titre = rendre(m.titre ?? "", variables);
  if (medicament && m.canal === "push") exiger(!m.corps.includes("{lien}"), "Le lien doit rester dans le champ de la notification.");
  const corps = rendre(m.corps, variables);
  verifierTextes({ titre, corps });
  if (medicament) exiger(!/promo/i.test([titre, corps, lien].join("\n")), "Texte non autorisé pour un médicament.");
  if (["email", "whatsapp", "whatsapp_groupe"].includes(m.canal)) exiger(corps.trim(), "Le texte est vide.");
  if (m.canal === "email") exiger(titre.trim() && !/[\n\r\u2028\u2029]/.test(titre), "Objet obligatoire sur une seule ligne.");
  if (m.canal.startsWith("whatsapp")) exiger([...corps].length <= 700, "700 caractères au plus.");
  if (m.canal === "push") {
    const v = verifierMessage({ type: "promotion", titre, corps, url: lien, repli_email: false });
    exiger(v.ok, v.erreurs.join(" "));
  }
  const signature = sha(JSON.stringify([titre, corps, lien, m.canal, m.audience, m.taille, m.date_prevue, m.heure_prevue, p?.audience_figee_le]));
  return { titre, corps, lien, signature };
}
async function contexteMessage(ctx, m, verifier = false) {
  const p = await lirePromotion(ctx.stock, m);
  if (verifier) {
    exiger(!terminee(p), "Cette promotion est terminée.", 409);
    exiger(!listeRequise(m, p) || p?.audience_figee_le, "Arrêtez d'abord la liste des destinataires.", 409);
  }
  const menu = p?.menu_cle && (await menus(ctx)).find(x => x.cle === p.menu_cle);
  if (verifier) exiger(menuEnLigne(p, menu), menuAbsent, 409);
  const refusContenu = m.canal === "email" && m.statut === "en_cours" && ctx.verbe === "envoyer" ?
    "Le prix ou le texte a changé : dupliquez le message pour les pharmacies restantes." : changement;
  let texte;
  try { texte = await composer(ctx, m, p, menu); }
  catch (e) {
    if (verifier && e.status === 400) throw erreurCrm(409, refusContenu);
    throw e;
  }
  if (verifier) exiger(m.valide_empreinte === texte.signature, refusContenu, 409);
  return { p, menu, texte };
}
function instantPrevu(m) {
  try { return instantParis(m.date_prevue, m.heure_prevue); }
  catch { throw erreurCrm(400, "Heure prévue invalide."); }
}
const individuel = m => ["email", "whatsapp", "push", "telephone"].includes(m.canal);
const listeRequise = (m, p) => m.audience === "cibles" || (individuel(m) && p?.temoin_pct > 0);
function controles(m, p, menu, etat, erreur) {
  const canal = etat.canaux.find(c => c.code === m.canal);
  return [
    ["texte", !erreur, erreur || "Texte et lien valides.", 400],
    ["identite", m.canal !== "whatsapp" || m.corps.includes("{expediteur}"), "Le message doit dire qui écrit : gardez {expediteur}.", 400],
    ["date", m.date_prevue >= etat.jour, "La date prévue doit être aujourd'hui ou plus tard."],
    ["canal", !!canal?.pret, m.canal === "email" ? "Prêt, en attente de l'ouverture du canal" : "Le canal n'est pas prêt."],
    ["liste", !listeRequise(m, p) || !!p?.audience_figee_le, "Arrêtez d'abord la liste des destinataires."],
    ...(p?.menu_cle ? [["menu", menuEnLigne(p, menu), menuAbsent]] : []),
    ["horaire", m.canal !== "push" || dansFenetreEnvoi(instantPrevu(m)), "Horaire de notification interdit."],
  ];
}
async function validerMessage(ctx, m, d) {
  const { stock, b, u, maintenant } = ctx;
  const { attestation_nom } = valider(strict({ attestation_nom: z.string().trim().min(1).max(200).optional() }), d);
  exiger(m.statut === "brouillon" && m.canal !== "site", "Ce message ne peut pas être validé.", 409);
  const p = await lirePromotion(stock, m);
  exiger(!terminee(p), "Cette promotion est terminée.", 409);
  const menu = p?.menu_cle && (await menus(ctx)).find(x => x.cle === p.menu_cle);
  verifierTarif(p);
  exiger(menuEnLigne(p, menu), menuAbsent, 409);
  for (const [, ok, texte, statut] of controles(m, p, menu, await etat(ctx))) exiger(ok, texte, statut ?? 409);
  const rendu = await composer(ctx, m, p, menu);
  exiger(p?.classe_contenu !== "medicament" || attestation_nom, "Attestation du pharmacien responsable obligatoire.");
  const iso = maintenant().toISOString();
  const resultat = await stock.modifier("messages", m.id, b.version, { statut: "valide", valide_par: u.email,
    valide_le: iso, valide_empreinte: rendu.signature, attestation_nom: attestation_nom ?? null, attestation_le: attestation_nom ? iso : null }, u, b.action);
  if (p?.statut === "brouillon") await stock.modifier("promotions", p.id, p.version, { statut: "planifiee" }, u, b.action);
  return resultat;
}

async function cibles(stock, m, p) {
  if (!listeRequise(m, p)) {
    const scores = await stock.toutes("scores", { order: "compte_id.asc", select: "compte_id,exclusion" });
    return scores.filter(s => !s.exclusion).map(c => c.compte_id);
  }
  const liste = await stock.toutes("promotion_cibles", { promotion_id: "eq." + m.promotion_id,
    statut: "eq.ciblee", temoin: "eq.false", order: "rang.asc,compte_id.asc" });
  return liste.map(c => c.compte_id);
}
async function comptesActuels(stock, ids) {
  const [comptes, suivi] = await Promise.all([parLots(stock, "comptes", "id", ids),
    parLots(stock, "comptes_suivi", "id", ids, { select: "id,archive,statut,exclusion" })]);
  const parId = index(comptes);
  return new Map(suivi.map(c => [c.id, { ...parId.get(c.id), ...c }]));
}
async function selection(stock, m, p) {
  let ids = await cibles(stock, m, p);
  if (!activite(m) && m.taille) ids = ids.slice(0, m.taille);
  const parId = await comptesActuels(stock, ids);
  return ids.map(id => parId.get(id)).filter(c => !bloque(c) && /^2\d{6}$/.test(c.cip));
}
async function cipsNotification(stock, m) {
  const liste = await selection(stock, m);
  const refus = await opposes({ stock, canal: "push", comptes: liste });
  return [...new Set(liste.filter(c => !refus.comptes.has(c.id)).map(c => c.cip))];
}
async function audienceMessage(ctx, m, p) {
  if (!p || p.audience_figee_le) return cibles(ctx.stock, m, p);
  try {
    const a = await (await promotions(ctx.deps)).audiencePromotion(p, ctx);
    return a.cibles.filter(c => !c.temoin && c.statut !== "exclue").sort((a, b) => a.rang - b.rang).map(c => c.compte_id);
  } catch (e) {
    if (![409, 503].includes(e.status)) throw e;
    return null;
  }
}
async function abonnementsEligibles({ deps, maintenant }, et) {
  const push = await notifications(deps);
  if (!push.stock) return new Map();
  const cips = [...et.joignables.get("push")].map(id => et.parId.get(id).cip);
  const { parCip } = await (await import("./_push.js")).destinataires(push.stock,
    { audience: "liste", cips, categorie: "offres" }, { maintenant });
  return parCip;
}
async function portee(ctx, m, p, et, audiences = new Map()) {
  let ids;
  if (listeRequise(m, p)) {
    if (!audiences.has(m.promotion_id)) audiences.set(m.promotion_id, audienceMessage(ctx, m, p));
    ids = await audiences.get(m.promotion_id);
    if (!ids) return null;
  } else if (m.canal === "email" && m.taille) {
    ids = et.scores.filter(s => !s.exclusion).map(s => s.compte_id);
  } else return { visees: et.eligibles.length, joignables: et.canaux.find(c => c.code === m.canal)?.portee ?? 0 };
  const limite = m.taille ?? (activite(m) ? 15 : ids.length);
  const visees = Math.min(ids.length, limite);
  const retenus = activite(m) ? ids : ids.slice(0, limite);
  const joignables = retenus.filter(id => et.joignables.get(m.canal)?.has(id));
  if (m.canal === "push") {
    et.abonnements ??= abonnementsEligibles(ctx, et);
    const parCip = await et.abonnements;
    const cips = new Set(joignables.map(id => et.parId.get(id).cip).filter(cip => parCip.has(cip)));
    return { visees, joignables: cips.size };
  }
  return { visees, joignables: Math.min(limite, joignables.length) };
}
async function listerMessages(ctx) {
  const { stock, b } = ctx;
  const f = valider(strict({ du: date, au: date, canal: code.optional(), statut: z.enum(["brouillon", "valide", "programme",
    "en_cours", "envoye", "echec", "annule"]).optional(), promotion_id: uuid.optional() }), b.filtres);
  exiger(f.du <= f.au && f.au <= decalerJour(f.du, 91), "92 jours au plus.");
  const params = { and: "(date_prevue.gte." + f.du + ",date_prevue.lte." + f.au + ")", order: "date_prevue.asc,heure_prevue.asc,id.asc" };
  for (const k of ["canal", "statut", "promotion_id"]) if (f[k]) params[k] = "eq." + f[k];
  const messages = await stock.toutes("messages", params);
  if (!messages.length) return { lignes: [] };
  const [et, catalogue] = await Promise.all([etat(ctx), menus(ctx)]);
  const promos = index(await parLots(stock, "promotions", "id", messages.map(m => m.promotion_id)));
  const audiences = new Map(), lignes = [];
  const demandes = new Map();
  for (const m of messages) if (listeRequise(m, promos.get(m.promotion_id))) demandes.set(m.promotion_id, m);
  const liste = [...demandes.values()];
  for (let i = 0; i < liste.length; i += 5) {
    await Promise.all(liste.slice(i, i + 5).map(m => {
      const calcul = audienceMessage(ctx, m, promos.get(m.promotion_id));
      audiences.set(m.promotion_id, calcul);
      return calcul;
    }));
  }
  for (const m of messages) {
    const p = promos.get(m.promotion_id);
    const menu = catalogue.find(x => x.cle === p?.menu_cle);
    const alerte = !["brouillon", "valide"].includes(m.statut) ? null : m.date_prevue < et.jour ? "date_passee" :
      !menuEnLigne(p, menu) ? "menu_hors_ligne" : !et.canaux.find(c => c.code === m.canal)?.pret ? "canal_ferme" : null;
    lignes.push({ ...choisir(m, ["id", "version", "promotion_id", "canal", "date_prevue", "heure_prevue", "titre", "statut", "audience", "taille"]),
      promotion_nom: p?.nom ?? null, alerte, portee: await portee(ctx, m, p, et, audiences) });
  }
  return { lignes };
}

function refusNotification(code, texte = code) {
  throw Object.assign(erreurCrm(409, texte), { code });
}
export async function creerAnnonceCrm(message, cips, { stock, deps, event, maintenant, admin_email, programme_pour = null }) {
  if (estApercuCrm(event)) refusNotification("apercu");
  if (message.promotion_id) {
    const autorises = await cipsNotification(stock, message);
    const demandes = cips && new Set(cips);
    cips = demandes ? autorises.filter(cip => demandes.has(cip)) : autorises;
  }
  if (!Array.isArray(cips)) refusNotification("message");
  if (cips.length > 500) refusNotification("trop_de_cips", "500 pharmacies au plus par notification.");
  const v = verifierMessage({ type: "promotion", audience: "liste", repli_email: false, cips, titre: message.titre,
    corps: message.corps, url: message.lien, programme_pour });
  if (!v.ok) refusNotification("message", v.erreurs.join(" "));
  const idem = "crm-" + message.id;
  if (!/^[A-Za-z0-9-]{8,64}$/.test(idem)) refusNotification("idem");
  const push = await notifications(deps);
  if (!push.config().ok || !push.stock) refusNotification("configuration");
  const { annonces, reglages } = push.stock;
  const m = v.message;
  const empreinte = sha(JSON.stringify([m.type, m.titre, m.corps, m.url, m.audience, m.cips, false, programme_pour])).slice(0, 32);
  function existante(annonce) {
    if (["annulee", "erreur"].includes(annonce.statut) || annonce.idem_empreinte !== empreinte) refusNotification("idem_reutilise");
    return { annonce };
  }
  const deja = await annonces.parIdem(idem);
  if (deja) return existante(deja);
  if ((await reglages.lire({ frais: true })).ouverture === "fermee") refusNotification("fermee");
  const instant = maintenant();
  if (programme_pour) {
    const prog = verifierProgrammation(programme_pour, instant.getTime());
    if (!prog.ok) refusNotification("programmation");
    if ((await annonces.programmees(PROGRAMMES_MAX + 1)).length >= PROGRAMMES_MAX) refusNotification("trop_de_programmes");
    m.programme_pour = prog.iso;
  } else if ((await annonces.enCours(new Date(+instant - 900000).toISOString())).length || (await annonces.diffusionEnCours()).length)
    refusNotification("en_cours");
  if (!dansFenetreEnvoi(programme_pour ? new Date(programme_pour) : instant)) refusNotification("hors_fenetre");
  const r = await annonces.creer({ ...m, idem, idem_empreinte: empreinte, source: "crm", admin_email, destinataire_nom: null,
    statut: programme_pour ? "programmee" : "en_file", en_file_le: programme_pour ? null : instant.toISOString() });
  if (r.existante) return existante(r.annonce);
  if (!programme_pour) {
    const { siteBase } = await import("./_push.js");
    try { await push.lancer(siteBase(event), r.annonce.id); }
    catch { /* push-programmes reprend les annonces restées en file. */ }
  }
  return { annonce: r.annonce };
}
async function annoncer(ctx, m, texte, nuit) {
  const { stock, maintenant, u, b } = ctx;
  const prevu = instantPrevu(m);
  const admin_email = nuit ? m.valide_par : u.email;
  const programme_pour = nuit || prevu - maintenant() > 300000 ? prevu.toISOString() : null;
  const { annonce } = await creerAnnonceCrm({ ...m, ...texte }, null, { ...ctx, admin_email, programme_pour });
  return stock.modifier("messages", m.id, m.version, { reference_externe: annonce.id, envoye_par: admin_email,
    statut: annonce.statut === "programmee" ? "programme" : "en_cours", bilan: {} }, nuit ? ACTEUR_SYSTEME : u, nuit ? MOTEUR : b.action);
}
export async function suspendreEnvois({ deps, u }) {
  const { stock } = await notifications(deps);
  let annonces_annulees = 0;
  if (stock) for (const a of await stock.annonces.programmees(PROGRAMMES_MAX))
    if (a.source === "crm" && await stock.annonces.annuler(a.id, u.email)) annonces_annulees++;
  return { annonces_annulees };
}

const lignesMessage = (stock, m) => stock.toutes(activite(m) ? "activites" : "message_envois", { message_id: "eq." + m.id });
const modifierSysteme = (stock, table, l, champs) => stock.modifier(table, l.id, l.version, champs, ACTEUR_SYSTEME, MOTEUR);
async function envoiRecent(stock, maintenant) {
  const passages = await stock.toutes("moteur_passages", { mode: "eq.envoi", statut: "eq.en_cours", select: "debut" });
  return passages.some(l => maintenant() - Date.parse(l.debut) < 1200000);
}
async function constater(ctx, m, { lignesRelues, finEnvoi = false } = {}) {
  if (!enCours(m)) return m;
  const { stock, deps, maintenant } = ctx;
  let statut, bilan, erreur_code = null;
  if (m.canal === "push") {
    if (!m.reference_externe) return m;
    const a = await (await notifications(deps)).stock?.annonces.lire(m.reference_externe);
    statut = { programmee: "programme", en_file: "en_cours", en_cours: "en_cours", envoyee: "envoye", erreur: "echec", annulee: "annule" }[a?.statut];
    if (!statut || statut === m.statut) return m;
    if (statut === "echec") erreur_code = "annonce_erreur";
    bilan = Object.fromEntries(Object.entries(a).filter(([k, v]) => k.startsWith("nb_") && Number.isFinite(v)));
  } else {
    if (!activite(m) && !["email", "whatsapp"].includes(m.canal)) return m;
    const lignes = lignesRelues ?? await lignesMessage(stock, m);
    const n = s => lignes.filter(l => l.statut === s).length;
    if (n("a_faire")) return m;
    if (!finEnvoi && m.canal === "email" && n("en_cours") &&
        (ctx.verbe === "lire" || await envoiRecent(stock, maintenant))) return m;
    const pression = m.bilan?.pression ?? 0;
    bilan = activite(m) ? { faites: n("fait"), annulees: n("annule"), pression, ...(m.bilan?.sans_capacite && { sans_capacite: m.bilan.sans_capacite }) } :
      { envoyes: n("envoye"), echecs: n("echec"), opposes: n("oppose"), bloques: n("bloque"),
        ...(m.canal === "email" ? { a_verifier: n("en_cours"), pression } : { sans_coordonnee: n("sans_coordonnee") }) };
    statut = bilan.faites || bilan.envoyes ? "envoye" : "echec";
    if (statut === "echec") erreur_code = "aucun_envoi";
  }
  try {
    return await modifierSysteme(stock, "messages", m, { statut, bilan, erreur_code,
      ...(statut === "envoye" && { envoye_le: maintenant().toISOString() }) });
  } catch (e) {
    if (e.status !== 409) throw e;
    return lire(stock, "messages", m.id);
  }
}
async function nombreDuJour(stock, canal, jour, personne) {
  const lignes = await stock.toutes("message_envois", { statut: "eq.envoye", fait_le: "gte." + instantParis(jour, "00:00").toISOString(),
    ...(personne && { fait_par: "eq." + personne }) });
  const messages = await messagesDesLignes(stock, lignes);
  return lignes.filter(l => messages.get(l.message_id)?.canal === canal && jourParis(new Date(l.fait_le)) === jour).length;
}

async function verifierLignes(ctx, canal, lignes) {
  const { stock, maintenant } = ctx;
  const ids = [...new Set(lignes.map(l => l.compte_id))];
  const comptes = await comptesActuels(stock, ids);
  const contacts = canal === "visite" ? new Map() : await contactsParCompte(stock, ids);
  const numeros = new Map(ids.map(id => {
    const c = comptes.get(id);
    return [id, canal === "whatsapp" ? mobile(c, contacts) : c?.telephone || c?.mobile];
  }));
  const oppositions = await opposes({ stock, canal, comptes: ids, empreintes: [...numeros.values()].map(n => empreinte(canal, n)) });
  const charge = canal === "whatsapp" ? await semaine(stock, ids, jourParis(maintenant())) : new Map();
  const max = canal === "whatsapp" && (await stock.reglagesMoteur()).moteur.pression.semaine_max;
  return lignes.map(l => {
    const id = l.compte_id, c = comptes.get(id), numero = numeros.get(id);
    const oppose = oppositions.comptes.has(id) || oppositions.empreintes.has(empreinte(canal, numero));
    const statut = l.statut !== "a_faire" ? l.statut : oppose ? "oppose" :
      bloque(c) ? "bloque" : canal === "whatsapp" && !numero ? "sans_coordonnee" :
      canal === "whatsapp" && (charge.get(id) ?? 0) >= max ? "reporte" : "a_faire";
    return { ligne: l, compte_nom: c?.nom, numero, statut, oppose };
  });
}
const champsLigne = ["id", "version", "compte_id", "statut", "detail", "fait_le", "fait_par"];
async function envois(ctx, m) {
  const { stock, b } = ctx;
  const f = valider(strict({ page, limite: z.number().int().min(1).max(100).default(100),
    statut: z.enum(["a_faire", "en_cours", "envoye", "echec", "bloque", "oppose", "sans_coordonnee"]).optional() }), b.filtres ?? {});
  const { lignes, total } = await stock.requete("message_envois", { select: "*", message_id: "eq." + m.id,
    order: "id.asc", limit: f.limite, offset: (f.page - 1) * f.limite, ...(f.statut && { statut: "eq." + f.statut }) });
  const whatsapp = m.canal === "whatsapp";
  const noms = !whatsapp && index(await parLots(stock, "comptes", "id", lignes.map(l => l.compte_id), { select: "id,nom" }));
  const etats = whatsapp ? await verifierLignes(ctx, m.canal, lignes) :
    lignes.map(ligne => ({ ligne, compte_nom: noms.get(ligne.compte_id)?.nom, statut: ligne.statut }));
  let avis, corps;
  if (m.statut === "en_cours" && (whatsapp || m.canal === "email")) {
    const { moteur } = await stock.reglagesMoteur();
    if (moteur.suspendu || !(await listerCanaux(stock)).some(c => c.code === m.canal && c.actif))
      avis = "Diffusion suspendue : ne rien envoyer pour l'instant.";
    else {
      try { corps = (await contexteMessage(ctx, m, true)).texte.corps; }
      catch (e) {
        if (e.status !== 409) throw e;
        avis = whatsapp ? "Le prix ou le menu a changé : cet envoi est arrêté. Marquez les lignes restantes en échec, puis dupliquez le message." :
          "Le prix ou le menu a changé : arrêtez l'envoi, puis dupliquez le message pour les pharmacies restantes.";
      }
    }
  }
  const envoyer = whatsapp && corps && etats.some(e => e.statut === "a_faire");
  const deja = envoyer && await dejaContactes({ stock, canal: "whatsapp", comptes: lignes.map(l => l.compte_id) });
  return { total, ...(avis && { avis }), lignes: etats.map(({ ligne, statut, numero, compte_nom, oppose }) => {
    const r = { ...choisir(ligne, champsLigne), compte_nom, statut_effectif: whatsapp ? statut : ligne.statut };
    if (oppose) r.oppose = true;
    if (envoyer && statut === "a_faire") {
      const texte = corps + (deja.has(ligne.compte_id) ? "" : "\n\n" + MENTION_STOP);
      Object.assign(r, { mobile: numero, texte, lien_whatsapp: lienWhatsapp(numero, texte) });
    }
    return r;
  }) };
}
async function marquer(ctx, m, d) {
  const { stock, maintenant, b, u } = ctx;
  const ligneEnvoi = { envoi_id: uuid, version_envoi: version };
  const data = valider(z.union([strict({ fait: z.literal(true) }),
    strict({ ...ligneEnvoi, fait: z.literal(false) }).transform(l => ({ ...l, statut: "echec" })),
    strict({ ...ligneEnvoi, statut: z.enum(["envoye", "echec"]) })]), d);
  const canal = (await listerCanaux(stock)).find(c => c.code === m.canal);
  exiger(data.fait ? canal?.mode === "manuel" : m.canal === "whatsapp", "Ce canal ne se marque pas à la main.");
  const moteur = (await stock.reglagesMoteur()).moteur;
  const jour = jourParis(maintenant());
  if (data.fait) {
    exiger(!moteur.suspendu && canal.actif && m.date_prevue <= jour, "Diffusion indisponible.", 409);
    await contexteMessage(ctx, m, true);
    exiger(m.statut === "valide", "Message non validé.", 409);
    return stock.modifier("messages", m.id, b.version, { statut: "envoye", envoye_le: maintenant().toISOString(), envoye_par: u.email }, u, b.action);
  }
  const ligne = await lire(stock, "message_envois", data.envoi_id);
  exiger(ligne.message_id === m.id);
  exiger(m.statut === "en_cours" && ligne.statut === "a_faire", "Ligne déjà traitée.", 409);
  if (data.statut === "envoye") {
    const [e] = await verifierLignes(ctx, m.canal, [ligne]);
    exiger(e.statut === "a_faire", e.statut === "reporte" ? "Déjà sollicitée cette semaine : à reprendre plus tard." :
      e.statut === "sans_coordonnee" ? "Cette pharmacie n'a plus de numéro de mobile." : "Cette pharmacie n'est plus à contacter.", 409);
    exiger(await nombreDuJour(stock, m.canal, jour, u.id) < moteur.pression.whatsapp_jour, "Plafond WhatsApp du jour atteint.", 409);
  }
  const r = await stock.modifier("message_envois", ligne.id, data.version_envoi,
    { statut: data.statut, fait_le: maintenant().toISOString(), fait_par: u.id }, u, b.action);
  await constater(ctx, m);
  return choisir(r, champsLigne);
}
async function ouvrirActivites(ctx, m, p, texte, et) {
  const { stock, deps, u, b } = ctx;
  const { chargePersonnes, assigner } = await plans(deps);
  const liste = await selection(stock, m, p);
  const actions = await verifierLignes(ctx, m.canal, liste.map(c => ({ compte_id: c.id, statut: "a_faire" })));
  const charge = await semaine(stock, liste, et.jour);
  const du = prochainOuvre(m.date_prevue > et.jour ? m.date_prevue : et.jour);
  const [calendrier, ouvertes] = await Promise.all([chargePersonnes({ stock, du: et.jour, au: "9999-12-31", equipe: et.personnes }),
    stock.toutes("activites", { statut: "eq.a_faire", origine: "eq.plan", select: "assigne_email" })]);
  const charges = new Map();
  for (const a of ouvertes) charges.set(a.assigne_email, (charges.get(a.assigne_email) ?? 0) + 1);
  const equipe = et.personnes.map(p => ({ ...p, charge: charges.get(p.email) ?? 0 }));
  const activites = [];
  let pression = 0, sans_capacite = 0, sans_personne = 0;
  for (const [i, c] of liste.entries()) {
    if (actions[i].statut !== "a_faire") continue;
    if ((charge.get(c.id) ?? 0) >= et.moteur.pression.semaine_max) { pression++; continue; }
    const assigne_email = assigner(c, { ...p, responsable_email: p.responsable_email || u.email }, equipe);
    const capacite = et.personnes.find(x => x.email === assigne_email)?.capacite_jour;
    if (!capacite) { sans_capacite++; sans_personne += !assigne_email; continue; }
    const jours = calendrier.get(assigne_email) ?? new Map();
    calendrier.set(assigne_email, jours);
    const jour = jourLibre(jours, capacite, du);
    jours.set(jour, (jours.get(jour) ?? 0) + 1);
    activites.push({ compte_id: c.id, type: m.canal === "telephone" ? "appel" : "visite", canal: m.canal,
      titre: texte.titre || p.nom, echeance: instantParis(jour, "09:00").toISOString(), assigne_email,
      auteur_email: p.responsable_email || u.email, script: texte.corps, message: null });
    if (activites.length >= (m.taille ?? 15)) break;
  }
  if (!activites.length && sans_capacite) throw Object.assign(erreurCrm(409, sans_personne === sans_capacite
    ? "Choisissez le responsable de la promotion."
    : "Aucune personne assignée n'a de capacité réglée : réglez la répartition, puis réessayez."), { code: "sans_capacite" });
  exiger(activites.length, "Aucune cible disponible pour cette activité.", 409);
  const ouvert = await stock.ouvrirActivites(m.id, m.version, activites, u, b.action);
  if (!pression && !sans_capacite) return ouvert;
  const bilan = { pression, ...(sans_capacite && { sans_capacite }) };
  return stock.modifier("messages", m.id, ouvert.version, { bilan }, u, b.action);
}
async function envoyer(ctx, m) {
  const { stock, deps, maintenant, b, u } = ctx;
  const p = await lirePromotion(stock, m);
  exiger(!terminee(p), "Cette promotion est terminée.", 409);
  const reprise = m.canal === "email" && m.statut === "en_cours";
  exiger(reprise || m.statut === "valide", "Message non validé.", 409);
  const et = await etat(ctx);
  exiger(!et.moteur.suspendu && m.date_prevue <= et.jour && et.canaux.find(c => c.code === m.canal)?.pret,
    "Diffusion indisponible.", 409);
  const { texte } = await contexteMessage(ctx, m, true);
  if (m.canal === "email") {
    exiger(dansFenetreEnvoi(maintenant()), "Hors fenêtre d'envoi.", 409);
    exiger(await nombreDuJour(stock, "email", et.jour) < et.moteur.pression.email_jour, "Plafond du jour atteint.", 409);
    exiger(!await envoiRecent(stock, maintenant), "Un envoi est en cours, réessayez dans quelques minutes.", 409);
    exiger(!reprise || maintenant() - Date.parse(m.pris_le) > 120000, "Reprise trop tôt.", 409);
    await stock.modifier("messages", m.id, m.version, { envoye_par: u.email }, u, b.action);
    await (await import("./crm-indicateurs-background.js")).lancerMoteur({ mode: "envoi", message: m.id }, deps);
    return { demande: true };
  }
  if (m.canal === "push") return annoncer(ctx, m, texte, false);
  if (activite(m)) return ouvrirActivites(ctx, m, p, texte, et);
  exiger(m.canal === "whatsapp", "Ce canal n'a pas d'envoi.");
  const liste = await selection(stock, m, p);
  const lignes = await verifierLignes(ctx, m.canal, liste.map(c => ({ compte_id: c.id, empreinte: "", statut: "a_faire" })));
  return stock.ouvrirEnvois(m.id, m.version, lignes.filter(l => ["a_faire", "reporte"].includes(l.statut))
    .map(({ ligne }) => ({ compte_id: ligne.compte_id, empreinte: "" })), u, b.action);
}

async function resend(ctx, m, l, adresse, email, texte) {
  const { deps } = ctx;
  const env = deps.env ?? process.env;
  const lien = lienOpposition({ compte_id: l.compte_id, adresse }, { env });
  const html = documentHtml(texte.titre, texte.corps + "\n\n" + piedEmail(email.pied, lien));
  try {
    const r = await (deps.fetch ?? fetch)("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(10000),
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json",
        "Idempotency-Key": sha([m.id, l.compte_id, l.empreinte].join("|")) },
      body: JSON.stringify({ from: email.expediteur, to: [adresse], subject: texte.titre, html,
        headers: { "List-Unsubscribe": "<" + lien + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }),
    });
    const raison = r.ok ? null : (await r.json().catch(() => null))?.name;
    if (r.ok || (r.status === 409 && raison === "invalid_idempotent_request")) return { statut: "envoye" };
    const arret = raison === "daily_quota_exceeded" ? "quota_jour" : raison === "monthly_quota_exceeded" ? "quota_mois" : null;
    return arret ? { statut: "echec", detail: "quota", arret } : { statut: "echec", detail: "refus_resend" };
  } catch {
    return { statut: "echec", detail: "delai" };
  }
}
async function arretEmail(ctx, moteur) {
  if (moteur.suspendu) return "suspendu";
  const actif = (await listerCanaux(ctx.stock)).find(c => c.code === "email").actif;
  if (!actif || !verrou(moteur, jourParis(ctx.maintenant()), ctx.deps.env).ouvert) return "verrou_ferme";
}
async function envoyerLigne(ctx, m, l, adresse, email, texte) {
  const { stock, maintenant } = ctx;
  const o = await opposes({ stock, canal: "email", comptes: [l.compte_id], empreintes: [l.empreinte] });
  const refus = o.comptes.has(l.compte_id) || o.empreintes.has(l.empreinte);
  const compte = !refus && (await stock.requete("comptes_suivi", { id: "eq." + l.compte_id, select: "archive,statut,exclusion", limit: 1 })).lignes[0];
  const statut = refus ? "oppose" : !adresse || bloque(compte) ? "bloque" : "en_cours";
  // La version réserve la ligne avant tout appel externe. Une prise interrompue reste à vérifier.
  const prise = await modifierSysteme(stock, "message_envois", l, { statut });
  if (statut !== "en_cours") return { statut };
  const resultat = await resend(ctx, m, l, adresse, email, texte);
  await modifierSysteme(stock, "message_envois", prise, { statut: resultat.statut, detail: resultat.detail ?? null,
    fait_le: maintenant().toISOString(), fait_par: ACTEUR_SYSTEME.id });
  if ((ctx.deps.pauseEmailMs ?? 600) > 0) await new Promise(resolve => setTimeout(resolve, ctx.deps.pauseEmailMs ?? 600));
  return resultat;
}
export async function envoyerEmails({ message }, ctx) {
  const { stock, maintenant, budget } = ctx;
  const jour = jourParis(maintenant());
  let m = await lire(stock, "messages", message);
  exiger(m.canal === "email" && ["valide", "en_cours"].includes(m.statut) && m.date_prevue <= jour, "Envoi indisponible.", 409);
  const { texte, p } = await contexteMessage(ctx, m, true);
  let { moteur } = await stock.reglagesMoteur();
  const bilan = { envoyes: 0, echecs: 0, opposes: 0, bloques: 0, a_verifier: 0, pression: m.bilan?.pression ?? 0, restants: 0 };
  let arret = await arretEmail(ctx, moteur);
  if (arret && m.statut === "valide") return { ...bilan, arret };
  const comptes = arret ? new Map() : index(await selection(stock, m, p));
  const infos = await coordonnees({ ...ctx, comptes, reglages: moteur });
  if (m.statut === "valide") {
    const charge = await semaine(stock, comptes, jour);
    const lignes = [];
    for (const [compte_id, { adresses }] of infos) {
      if ((charge.get(compte_id) ?? 0) >= moteur.pression.semaine_max) { bilan.pression++; continue; }
      for (const empreinte of [...adresses.keys()].slice(0, 3)) lignes.push({ compte_id, empreinte });
    }
    m = await stock.ouvrirEnvois(m.id, m.version, lignes, ACTEUR_SYSTEME, MOTEUR);
    if (bilan.pression) m = await modifierSysteme(stock, "messages", m, { bilan: { pression: bilan.pression } });
  }
  let envoyesJour = await nombreDuJour(stock, "email", jour);
  const lignes = await lignesMessage(stock, m);
  // F8 attribue des UUID sans ordre. Retrouver la priorité des contacts à chaque reprise.
  const priorites = new Map();
  for (const [id, info] of infos) for (const e of info.adresses.keys()) priorites.set(id + e, priorites.size);
  const rang = l => priorites.get(l.compte_id + l.empreinte) ?? Infinity;
  const attente = lignes.filter(l => l.statut === "a_faire").sort((a, b) => rang(a) - rang(b));
  bilan.opposes = lignes.filter(l => l.statut === "oppose").length;
  for (const [i, l] of attente.entries()) {
    if (i % 25 === 0 && !arret) {
      m = await lire(stock, "messages", m.id);
      if (m.statut !== "en_cours") return bilan;
      moteur = (await stock.reglagesMoteur()).moteur;
      arret = await arretEmail(ctx, moteur);
    }
    if (!arret && !dansFenetreEnvoi(maintenant())) arret = "hors_fenetre";
    if (!arret && envoyesJour >= moteur.pression.email_jour) arret = "plafond_jour";
    // Le moteur clôt puis relance à neuf minutes sur les douze du passage.
    if (arret || budget?.restant() <= 3 * 60 * 1000) break;
    const adresse = infos.get(l.compte_id)?.adresses.get(l.empreinte);
    try {
      const r = await envoyerLigne(ctx, m, l, adresse, moteur.email, texte);
      bilan[{ envoye: "envoyes", echec: "echecs", bloque: "bloques", oppose: "opposes" }[r.statut]]++;
      if (r.statut === "envoye") envoyesJour++;
      arret = r.arret;
    } catch (e) {
      if (e.status !== 409) throw e;
    }
  }
  const apres = await lignesMessage(stock, m);
  bilan.restants = apres.filter(l => l.statut === "a_faire").length;
  bilan.a_verifier = apres.filter(l => l.statut === "en_cours").length;
  if (arret && bilan.restants) bilan.arret = arret;
  if (!bilan.restants) await constater(ctx, m, { lignesRelues: apres, finEnvoi: true });
  else {
    const n = statut => apres.filter(l => l.statut === statut).length;
    await modifierSysteme(stock, "messages", m, { bilan: { ...bilan, envoyes: n("envoye"), echecs: n("echec"),
      opposes: n("oppose"), bloques: n("bloque") } });
  }
  return bilan;
}

async function cloturerLignes(ctx, m, fin) {
  const { stock } = ctx;
  if (!fin && m.canal === "email") return 0;
  const ouvertes = (await lignesMessage(stock, m)).filter(l => l.statut === "a_faire");
  if (!ouvertes.length) return 0;
  const etats = fin ? ouvertes.map(ligne => ({ ligne })) : await verifierLignes(ctx, m.canal, ouvertes);
  let annulees = 0;
  for (const { ligne, statut } of etats) {
    if (!fin && !["oppose", "bloque", "sans_coordonnee"].includes(statut)) continue;
    try {
      if (activite(m)) {
        if (ligne.origine !== "promotion") continue;
        await modifierSysteme(stock, "activites", ligne, { statut: "annule" });
        annulees++;
      } else await modifierSysteme(stock, "message_envois", ligne, fin ? { statut: "echec", detail: "fin_promotion" } : { statut });
    } catch (e) {
      if (e.status !== 409) throw e;
    }
  }
  return annulees;
}
export async function messagesDuJour(ctx) {
  const { stock, maintenant, reglages } = ctx;
  const jour = ctx.aujourdhui ?? jourParis(maintenant());
  const bilan = { annonces: 0, rapproches: 0, constates: 0, annulees: 0 };
  const messages = await stock.toutes("messages", { statut: "in.(brouillon,valide,programme,en_cours)" });
  const promos = index(await parLots(stock, "promotions", "id", messages.map(m => m.promotion_id)));
  let catalogue;
  for (const m of messages) {
    const p = promos.get(m.promotion_id);
    if (enCours(m)) {
      if (m.canal !== "push") bilan.annulees += await cloturerLignes(ctx, m, terminee(p));
      if ((await constater(ctx, m)).statut !== m.statut) bilan[m.canal === "push" ? "rapproches" : "constates"]++;
    } else if (terminee(p) || m.date_prevue > jour) continue;
    else if (m.canal === "site") {
      catalogue ??= await menus(ctx);
      if (catalogue.some(x => x.cle === p?.menu_cle && x.etat === "en_ligne")) {
        const iso = maintenant().toISOString();
        try {
          await modifierSysteme(stock, "messages", m, { statut: "envoye", valide_le: iso, valide_par: "systeme", envoye_le: iso });
          bilan.constates++;
        } catch (e) {
          if (e.status !== 409) throw e;
        }
      }
    } else if (m.canal === "push" && m.statut === "valide" && m.date_prevue === jour && !reglages.suspendu) {
      try {
        if (!(await listerCanaux(stock)).find(c => c.code === "push").actif) refusNotification("inactif");
        const { texte } = await contexteMessage(ctx, m, true);
        await annoncer(ctx, m, texte, true);
        bilan.annonces++;
      } catch (e) {
        if (e.status !== 409) throw e;
        const refus = e.code ?? "contenu";
        if (m.bilan?.refus !== refus && (await lire(stock, "messages", m.id)).version === m.version)
          await modifierSysteme(stock, "messages", m, { bilan: { refus } });
      }
    }
  }
  return bilan;
}

async function lireMessage(ctx, m) {
  const message = await constater(ctx, m);
  const p = await lirePromotion(ctx.stock, message);
  const menu = p?.menu_cle && (await menus(ctx)).find(x => x.cle === p.menu_cle);
  const et = await etat(ctx);
  let erreur;
  try { await composer(ctx, message, p, menu); }
  catch (e) { if (e.status !== 400) throw e; erreur = e.message; }
  const liste = controles(message, p, menu, et, erreur).map(([code, ok, texte]) => ({ code, ok, texte: ok ? {
    texte: "Texte et lien valides.", identite: "Expéditeur identifié.", date: "Date valide.", canal: "Canal prêt.",
    liste: "Destinataires définis.", menu: "Menu vérifié.", horaire: "Horaire valide.",
  }[code] : texte }));
  return { message, promotion: p, portee: await portee(ctx, message, p, et), controles: liste };
}
function moisSuivant(jour) {
  const date = new Date(jour);
  date.setUTCMonth(date.getUTCMonth() + 2, 0);
  date.setUTCDate(Math.min(date.getUTCDate(), Number(jour.slice(-2))));
  return date.toISOString().slice(0, 10);
}
async function arreter(ctx, m) {
  const { stock, u, b } = ctx;
  const appel = m.canal === "telephone";
  const lignes = (await lignesMessage(stock, m)).filter(l => l.statut === "a_faire" && (!appel || l.origine === "promotion"));
  for (let i = 0; i < lignes.length; i += 20) {
    await Promise.all(lignes.slice(i, i + 20).map(async l => {
      try {
        await stock.modifier(appel ? "activites" : "message_envois", l.id, l.version,
          appel ? { statut: "annule" } : { statut: "echec", detail: "arrete" }, u, b.action);
      } catch (e) {
        if (e.status !== 409) throw e;
      }
    }));
  }
  const restantes = await lignesMessage(stock, m);
  exiger(!restantes.some(l => l.statut === "a_faire"), conflitVersion, 409);
  return constater(ctx, m, { lignesRelues: restantes });
}
async function verifierAnnonce({ deps, u, verbe }, m) {
  const annonces = (await notifications(deps)).stock?.annonces;
  exiger(annonces, "Notifications indisponibles.", 503);
  const annonce = (m.reference_externe && await annonces.lire(m.reference_externe)) || await annonces.parIdem("crm-" + m.id);
  if (verbe !== "annuler") {
    exiger(!annonce && !m.reference_externe, "Une notification existe déjà pour ce message : annulez-le, puis dupliquez-le.", 409);
    return;
  }
  if (!annonce) exiger(!m.reference_externe && !enCours(m), "Déjà parti.", 409);
  else if (annonce.statut !== "annulee") exiger(await annonces.annuler(annonce.id, u.email), "Déjà parti.", 409);
}
async function actionMessages(ctx, d) {
  const { b, stock, u, verbe, event } = ctx;
  if (["valider", "envoyer", "marquer"].includes(verbe))
    exiger(!estApercuCrm(event), "Indisponible sur un aperçu : rien n'est envoyé ni calculé ici.", 409);
  if (!["creer", "modifier", "decaler", "dupliquer", "valider", "marquer"].includes(verbe)) valider(vide, d);
  if (verbe === "lister") return listerMessages(ctx);
  if (verbe === "creer") return stock.creer("messages", await preparerBrouillon(ctx, d), u, b.action);
  const m = await lire(stock, "messages", b.id);
  if (verbe === "lire") return lireMessage(ctx, m);
  if (verbe === "envois") return envois(ctx, m);
  if (verbe === "apercu") {
    const { texte: { titre, corps, lien } } = await contexteMessage(ctx, m);
    return { titre, corps, lien, document: documentHtml(titre, corps) };
  }
  if (verbe === "dupliquer") {
    const options = valider(z.union([strict({ date_prevue: date }), strict({ mois_suivant: z.literal(true) })]), d);
    const copie = choisir(m, Object.keys(champsMessage));
    copie.date_prevue = options.date_prevue ?? moisSuivant(m.date_prevue);
    return stock.creer("messages", await preparerBrouillon(ctx, copie), u, b.action);
  }
  verifierVersion(m, b.version);
  if (verbe === "valider") return validerMessage(ctx, m, d);
  if (verbe === "envoyer") return envoyer(ctx, m);
  if (verbe === "marquer") return marquer(ctx, m, d);
  let champs;
  if (verbe === "annuler") {
    if (m.statut === "en_cours" && individuel(m) && m.canal !== "push") return arreter(ctx, m);
    exiger(["brouillon", "valide", "programme"].includes(m.statut) || (m.canal === "push" && m.statut === "en_cours"), "Déjà parti.", 409);
    if (m.canal === "push") await verifierAnnonce(ctx, m);
    champs = { statut: "annule" };
  } else {
    if (m.canal === "push" && ["modifier", "decaler"].includes(verbe)) await verifierAnnonce(ctx, m);
    exiger(["brouillon", "valide"].includes(m.statut), "Message non modifiable.", 409);
    if (verbe === "modifier") champs = await preparerBrouillon(ctx, d);
    else {
      exiger(verbe === "decaler");
      const { jours } = valider(strict({ jours: z.number().int().min(-3650).max(3650) }), d);
      champs = { ...brouillon, date_prevue: decalerJour(m.date_prevue, jours) };
    }
  }
  return stock.modifier("messages", b.id, b.version, champs, u, b.action);
}
export async function traiter(ctx) {
  const { ressource, verbe, b } = ctx;
  if (!["lister", "envois"].includes(verbe) || ressource === "canaux") valider(vide, b.filtres ?? {});
  const d = b.donnees ?? {};
  // Script SQL non joué : les lectures le disent, les écritures sont refusées (comme les plans et les objectifs).
  if (ressource !== "canaux" && !await ctx.stock.schemaLot()) {
    if (["lister", "lire", "envois"].includes(verbe)) return { donnees: { schema: false } };
    throw erreurCrm(409, "Cette action nécessite la mise à jour du CRM.");
  }
  if (ressource === "canaux") return { donnees: await actionCanaux(ctx, d) };
  const donnees = sansAdresse(await (ressource === "oppositions" ? actionOppositions(ctx, d) : actionMessages(ctx, d)));
  return donnees.demande ? { statut: 202, donnees } : { donnees };
}
