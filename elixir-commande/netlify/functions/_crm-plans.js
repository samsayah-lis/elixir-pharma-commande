import { createHash } from "node:crypto";
import { z } from "zod";
import { erreurCrm } from "./_crm-stock.js";
import { ACTEUR_SYSTEME, CODE, FREINS, REGLAGES_PLAN_DEFAUT, VOLETS, email, etapePlanSchema,
  chargesPlans, contactee, masquer, normaliserTelephone, reglagesPlanSchema, uuid, valider, version, voletDe } from "./_crm-regles.js";
import { inscriteACreer } from "./_crm-fiches.js";
import { TERRITOIRE_ANNUAIRE } from "./_crm-annuaire.js";
import { ajouterJoursOuvres, jourLibre, partiesParis, prochainOuvre, jourParis, instantParis } from "./_crm-calendrier.js";
import { jourIndex, dateDe, mediane, gardeEntrees, J, CA, COURANT, GLP, FOND } from "./_crm-ml.js";

const canauxDe = deps => deps?.modules?.canaux ?? import("./_crm-canaux.js");
const contenusDe = deps => deps?.modules?.contenus ?? import("./_crm-contenus.js");
const ordrePlans = ["reconquete","lancement","developpement"];
const actifs = ["en_attente", "en_cours", "en_pause"];
const active = i => actifs.includes(i.statut);
const inscrite = motif => motif.startsWith("inscrite_");
const ajouter = (jour, n) => dateDe(jourIndex(jour) + n);
const jours = (du, au) => jourIndex(au) - jourIndex(du);
const somme = (liste, valeur) => liste.reduce((s, x) => s + (valeur(x) ?? 0), 0);
const par = (liste, cle) => new Map(liste.map(x => [x[cle], x]));
const champs = (x, noms) => Object.fromEntries(noms.split(" ").map(k => [k, x[k] ?? null]));
const hacher = texte => createHash("sha256").update(texte).digest("hex");
const premiere = async (stock, r, filtres) => (await stock.requete(r, { select: "*", ...filtres, limit: 1 })).lignes[0];
const equipeActive = stock => stock.toutes("equipe", { actif: "eq.true" });
const modeleActif = async stock => Object.fromEntries((await stock.toutes("modeles", { actif: "eq.true" })).map(m => [m.nom, m]));
const peutAgir = m => m.actif !== false && m.role !== "lecture";
const responsable = (p, equipe) => equipe.some(m => peutAgir(m) && m.email === p.responsable_email);
const actionNuit = "plans.moteur";
const colonnesActions = "id,version,compte_id,origine,inscription_id,rang_plan,statut,echeance,assigne_email,canal,realise_at,resultat_code,tentative,resultat";
const actionsPlans = (stock, filtres = {}) => stock.toutes("activites", {
  select: colonnesActions, origine: "in.(plan,promotion)", ...filtres,
});

async function catalogue(deps, lignes) {
  const { PLANS_DEFAUT } = await contenusDe(deps);
  const plans = new Map();
  for (const [code, p] of Object.entries(PLANS_DEFAUT)) plans.set(code, {
    id: null, version: null, code, ...p, etat: "preparation", responsable_email: null, defaut: true,
    textes_relus_le: null, textes_relus_par: null, demarre_le: null, reglages: REGLAGES_PLAN_DEFAUT[p.modele],
  });
  for (const p of lignes) {
    const modele = p.modele ?? p.code;
    plans.set(p.code, { ...plans.get(p.code), ...p, modele, defaut: p.defaut ?? false,
      reglages: { ...REGLAGES_PLAN_DEFAUT[modele], ...p.reglages } });
  }
  return plans;
}

export function assigner(compte, plan, equipe) {
  const permis = equipe.filter(peutAgir), disponibles = permis.filter(m => m.capacite_jour > 0);
  const membres = disponibles.length ? disponibles : permis;
  for (const adresse of [compte.commercial_email, compte.commercial_odoo_email])
    if (adresse && membres.some(m => m.email === adresse)) return adresse;
  const rang = (a,b) => Number(b.role === "commercial") - Number(a.role === "commercial")
    || (a.charge ?? 0) - (b.charge ?? 0) || a.email.localeCompare(b.email);
  const [secteur] = membres.filter(m => m.territoires?.includes(compte.departement)).sort(rang);
  if (secteur) return secteur.email;
  if (!responsable(plan,permis)) return null;
  return responsable(plan,membres) ? plan.responsable_email : membres.sort(rang)[0].email;
}

function avecCharge(equipe, actions, inscriptions) {
  const charges = new Map();
  const ouvertes = new Set();
  const compter = email => charges.set(email,(charges.get(email) ?? 0)+1);
  for (const a of actions) if (a.origine === "plan" && a.statut === "a_faire") {
    compter(a.assigne_email);
    ouvertes.add(a.inscription_id);
  }
  for (const i of inscriptions) if (!i.temoin && !ouvertes.has(i.id)) compter(i.assigne_email);
  return equipe.map(m => ({ ...m, charge: charges.get(m.email) ?? 0 }));
}

function calendrier(actions, du, au) {
  const charge = new Map();
  for (const a of actions) {
    if (!a.echeance || !a.assigne_email || !["plan","promotion"].includes(a.origine)
      || !["a_faire","fait"].includes(a.statut)) continue;
    const jour = jourParis(a.echeance);
    if (jour < du || jour > au) continue;
    if (!charge.has(a.assigne_email)) charge.set(a.assigne_email, new Map());
    const agenda = charge.get(a.assigne_email);
    agenda.set(jour, (agenda.get(jour) ?? 0) + 1);
  }
  return charge;
}

const minuit = jour => instantParis(jour,"00:00").toISOString();
const enRetard = (a,jour) => a.statut === "a_faire" && a.echeance && jourParis(a.echeance) < jour;
const occuper = (agenda,jour) => agenda.set(jour,(agenda.get(jour) ?? 0)+1);
const anciennete = (a,b) => Date.parse(a.echeance)-Date.parse(b.echeance) || a.id.localeCompare(b.id);

const essaiReporte = (a,jour) => a.statut === "a_faire" && a.echeance && a.resultat &&
  jourParis(a.echeance) > jour && a.resultat.split("\n").some(ligne =>
    ligne === jour+" — Non joint" || ligne === jour+" — À rappeler");

function reserver(actions,equipe,du,{ au = "9999-12-31",reservations } = {}) {
  const charge = calendrier(actions,du,au), membres = par(equipe,"email"), curseurs = new Map();
  for (const a of actions) {
    if (!a.assigne_email || !["plan","promotion"].includes(a.origine)) continue;
    const retardTermine = a.statut === "fait" && a.realise_at && a.echeance &&
      jourParis(a.realise_at) === du && jourParis(a.echeance) < du;
    if (!retardTermine && !essaiReporte(a,du)) continue;
    if (!charge.has(a.assigne_email)) charge.set(a.assigne_email,new Map());
    occuper(charge.get(a.assigne_email),du);
  }
  for (const a of actions.filter(a => enRetard(a,du)).sort(anciennete)) {
    const email = a.assigne_email, capacite = membres.get(email)?.capacite_jour;
    if (!capacite || !["plan","promotion"].includes(a.origine)) continue;
    if (!charge.has(email)) charge.set(email,new Map());
    const agenda = charge.get(email), jour = jourLibre(agenda,capacite,curseurs.get(email) ?? du);
    curseurs.set(email,jour);
    if (jour > au) continue;
    occuper(agenda,jour);
    reservations?.set(a.id,jour);
  }
  return charge;
}

const lireAgenda = async (stock,du,filtres = {}) => (await Promise.all([
  actionsPlans(stock,{ ...filtres,statut:"eq.a_faire" }),
  actionsPlans(stock,{ ...filtres,statut:"eq.fait",echeance:"gte."+minuit(du) }),
  actionsPlans(stock,{ ...filtres,statut:"eq.fait",echeance:"lt."+minuit(du),realise_at:"gte."+minuit(du) }),
])).flat();

export async function chargePersonnes({ stock, du, au, equipe }) {
  if (equipe) return reserver(await lireAgenda(stock,du),equipe,du,{ au });
  const actions = await actionsPlans(stock,{ statut:"in.(fait,a_faire)",echeance:"gte."+minuit(du) });
  return calendrier(actions,du,au);
}

export async function jourReport(activite,{ stock,maintenant }) {
  const jour = jourParis(maintenant()), email = activite.assigne_email;
  const [equipe,actions] = await Promise.all([equipeActive(stock),lireAgenda(stock,jour,{ assigne_email:"eq."+email })]);
  const capacite = equipe.find(m => m.email === email)?.capacite_jour;
  const charge = reserver(actions.filter(a => a.id !== activite.id),equipe,jour);
  return jourLibre(charge.get(email),capacite || Infinity,ajouterJoursOuvres(jour,1));
}

async function replanifier({ stock,u,maintenant },{ email }) {
  const aujourdhui = jourParis(maintenant()), assigne_email = "eq."+email;
  const [equipe,ouvertes,faites,realisees] = await Promise.all([equipeActive(stock),
    actionsPlans(stock,{ assigne_email,statut:"eq.a_faire" }),
    actionsPlans(stock,{ assigne_email,statut:"eq.fait",echeance:"gte."+minuit(aujourdhui) }),
    actionsPlans(stock,{ assigne_email,statut:"eq.fait",realise_at:"gte."+minuit(aujourdhui) })]);
  const membre = equipe.find(m => m.email === email);
  if (!membre) throw erreurCrm(400,"Cette personne n'est pas active dans l'équipe : transférez ses actions ou réactivez-la.");
  if (membre.role === "lecture") throw erreurCrm(400,"Cette personne est en lecture seule : transférez ses actions ou changez son rôle.");
  const capacite = membre.capacite_jour;
  if (!capacite) throw erreurCrm(400,"Réglez d'abord la capacité de cette personne.");
  const agenda = calendrier(faites,aujourdhui,"9999-12-31").get(email) ?? new Map(), mobiles = [];
  // Une action en retard terminée aujourd'hui a déjà pris une place.
  for (const a of realisees) if (!a.echeance || jourParis(a.echeance) < aujourdhui) occuper(agenda,aujourdhui);
  for (const a of ouvertes) if (a.echeance) {
    if (essaiReporte(a,aujourdhui)) occuper(agenda,aujourdhui);
    const replacee = /(?:^|\n)\d{4}-\d{2}-\d{2} — Replanifiée \(prévue le \d{4}-\d{2}-\d{2}\)$/.test(a.resultat);
    if (a.resultat_code === "rappeler" && !replacee && !enRetard(a,aujourdhui)) occuper(agenda,jourParis(a.echeance));
    else mobiles.push(a);
  }
  const changements = [];
  let jour = aujourdhui;
  for (const a of mobiles.sort(anciennete)) {
    const { jour:prevu,heure,minute } = partiesParis(a.echeance);
    jour = jourLibre(agenda,capacite,prevu > jour ? prevu : jour);
    occuper(agenda,jour);
    if (jour === prevu) continue;
    const h = [heure,minute].map(n => String(n).padStart(2,"0")).join(":");
    changements.push({ a,jour,donnees:{ echeance:instantParis(jour,h).toISOString(),
      resultat:[a.resultat,`${aujourdhui} — Replanifiée (prévue le ${prevu})`].filter(Boolean).join("\n") } });
  }
  // Écrire les dates les plus lointaines d'abord laisse les plus anciennes en tête du prochain lot.
  const lot = changements.reverse().slice(0,50);
  let replanifiees = 0, jusqu_au = null;
  for (let n = 0; n < lot.length; n += 10) await Promise.all(lot.slice(n,n+10).map(async c => {
    try {
      await stock.modifier("activites",c.a.id,c.a.version,c.donnees,u,"plans.replanifier");
      replanifiees++;
      if (!jusqu_au || c.jour > jusqu_au) jusqu_au = c.jour;
    } catch (e) { if (e.status !== 409) throw e; }
  }));
  return { replanifiees,restantes:changements.length-lot.length,jusqu_au };
}

function premiereFacture(ctx, c, s) {
  return ctx.premiereFactureCompte?.(ctx, c.id)
    ?? (s.anciennete != null ? ajouter(s.date_calcul ?? ctx.date ?? ctx.aujourdhui, -s.anciennete) : null);
}

function lignesTable(modeles, nom, plan, motif) {
  const m = modeles[nom];
  const table = m?.mesures?.table ?? m?.mesures?.tranches ?? m?.mesures?.[nom] ?? m?.parametres?.table ?? m?.parametres;
  const lignes = Array.isArray(table) ? table : table?.[plan]?.[motif] ?? table?.[motif] ?? [];
  return Array.isArray(lignes) ? lignes : [];
}

function tranche(modeles, nom, plan, motif, valeur) {
  const lignes = lignesTable(modeles,nom,plan,motif).filter(l => (!l.plan || l.plan === plan) && (!l.motif || l.motif === motif));
  if (nom === "gains" || motif === "risque") {
    if (valeur == null) return null;
    // Les tranches de score partagent leur borne, contrairement aux tranches en jours.
    return lignes.find(l => valeur < l.a) ?? lignes.at(-1);
  }
  return lignes.find(l => l.effectif !== 0 && (l.de == null || valeur != null && valeur >= l.de)
    && (l.a == null || valeur != null && valeur <= l.a));
}

function attendu(ctx, p, c, s, motif) {
  if (motif === "manuel") return null;
  if (motif === s.motif_conseille && Object.hasOwn(s.modeles ?? {},"attendu")) return s.modeles.attendu;
  if (motif === "potentiel" && lignesTable(ctx.modeles,"gains",p.code,motif)[0]?.source !== s.modeles?.croissance?.source) return null;
  if (motif === "demarrage") return s.demarrage ?? ctx.modeles.demarrage?.mesures?.taux_de_base ?? null;
  const date = c.inscrit_le ?? ctx.fiches?.get(c.odoo_id)?.inscrit_le;
  const age = date && jours(date, ctx.aujourdhui);
  const valeur = inscrite(motif) ? age : motif === "risque" ? s.risque :
    motif === "potentiel" ? s.modeles?.croissance?.regle ?? s.croissance : s.recence;
  const t = tranche(ctx.modeles, motif === "potentiel" ? "gains" : "retours", p.code, motif, valeur);
  return t?.attendu ?? null;
}

function sequenceDe(etapes, age) {
  let jour = 0, dernier = 0;
  const sequence = [];
  for (const e of etapes) {
    jour += e.delai;
    if (jour < age && !e.condition) continue;
    sequence.push({ ...e, delai: jour - dernier });
    dernier = jour;
  }
  return sequence;
}

const admissible = (p, i) => i.motif !== "perdue" &&
  (p.reglages.enjeu_visite == null || i.enjeu != null && i.enjeu < p.reglages.enjeu_visite);
function entree(ctx, p, c, s, motif, source) {
  const debut = premiereFacture(ctx, c, s);
  const sequence = motif === "demarrage" ? sequenceDe(p.etapes[motif], debut ? jours(debut, ctx.aujourdhui) : 0) : p.etapes[motif];
  const reference = inscrite(motif) ? null : motif === "gamme" ? s.modeles?.enjeu?.valeur : s.base_mensuelle;
  const cle = motif === "potentiel" ? "croissance" : inscrite(motif) ? "activation" : motif;
  const i = { plan: p.code, compte_id: c.id, motif, source, sequence, entree: ctx.aujourdhui,
    reference: reference ?? null, enjeu: s.enjeu ?? null,
    score: s[cle] ?? null, attendu: attendu(ctx, p, c, s, motif) };
  i.temoin = source === "moteur" && admissible(p, i) &&
    parseInt(hacher([p.code,c.id,i.entree].join("|")).slice(0,8), 16) % 100 < p.reglages.temoin_pct;
  return i;
}

function attribuer(ctx,p,i,c) {
  i.assigne_email = assigner(c,p,ctx.equipe);
  const membre = ctx.equipe.find(m => m.email === i.assigne_email);
  if (membre && !i.temoin) membre.charge++;
}

const faible = (ctx, s) => s.demarrage != null && s.demarrage < ctx.modeles.demarrage?.mesures?.quartiles?.[1];
function priorite(ctx, i) {
  if (["silence","risque","inscrite_recente"].includes(i.motif)) return 1;
  if (["perdue","decrochage","inscrite_tiede"].includes(i.motif)
    || i.motif === "demarrage" && faible(ctx, ctx.scores.get(i.compte_id) ?? {})) return 2;
  return ["essai","inscrite_ancienne"].includes(i.motif) ? 4 : 3;
}
const ordre = ctx => (a,b) => priorite(ctx,a) - priorite(ctx,b)
  || ordrePlans.indexOf(a.plan) - ordrePlans.indexOf(b.plan)
  || (b.enjeu ?? -1) - (a.enjeu ?? -1) || a.entree.localeCompare(b.entree) || a.compte_id.localeCompare(b.compte_id);
function ordreFile(ctx) {
  const suite = i => i.statut === "en_cours" || i.rang > 0 || ctx.faites?.has(i.id);
  const comparer = ordre(ctx);
  return (a,b) => Number(!!suite(b))-Number(!!suite(a)) || comparer(a,b);
}

function coordonnees(c, contact) {
  const mobile = [contact?.mobile,c.mobile,c.telephone].map(v => normaliserTelephone(v || "")).find(v => /^\+33[67]\d{8}$/.test(v));
  return { whatsapp: mobile ?? null, email: (contact?.email || c.email || "").toLowerCase().replace(/\s/g,"") || null,
    telephone: normaliserTelephone(c.telephone || contact?.telephone || contact?.mobile || c.mobile || "") };
}

async function disponibilites(ctx, comptes, canaux) {
  const { stock } = ctx;
  const liste = [...comptes.keys()];
  if (!liste.length) return new Map();
  const contacts = par(await stock.toutes("contacts", { principal:"eq.true", actif:"eq.true",
    ...(liste.length === 1 && { compte_id: "eq." + liste[0] }) }), "compte_id");
  const infos = new Map([...comptes].map(([id,c]) => [id, { contact: contacts.get(id) ?? null,
    ...coordonnees(c, contacts.get(id)), interdits: new Set() }]));
  await Promise.all(["telephone","visite","whatsapp","email"].map(async canal => {
    const cles = new Map();
    for (const [id,d] of infos) if (d[canal]) cles.set(id, hacher(canal + "|" + d[canal]));
    const refus = await canaux.opposes({ stock, comptes: liste, canal, empreintes: [...cles.values()] });
    for (const [id,d] of infos) if (refus.comptes.has(id) || refus.empreintes.has(cles.get(id))) d.interdits.add(canal);
  }));
  return infos;
}

function obstacles(e, d, etat) {
  const offre = e.nature === "offre";
  const whatsapp = !d.whatsapp ? "aucun_mobile" : d.interdits.has("whatsapp") ? "opposition_whatsapp" :
    offre && !etat.canaux.find(c => c.code === "whatsapp")?.pret ? "whatsapp_non_pret" : null;
  const email = !d.email ? "aucune_adresse" : d.interdits.has("email") ? "opposition_email" :
    offre && !etat.email.ouvert ? "verrou_ferme" : null;
  return { whatsapp, email };
}

function canalEffectif(e, d, etat) {
  if (e.type === "tache") return null;
  if (e.type === "visite") return d.interdits.has("visite") ? false : "visite";
  const causes = obstacles(e, d, etat);
  if (e.type === "whatsapp" && !causes.whatsapp) return "whatsapp";
  if (["whatsapp","email"].includes(e.type) && !causes.email) return "email";
  return d.interdits.has("telephone") ? false : "telephone";
}

function construireActivite(ctx, i, p, rang, canal, jour) {
  const c = ctx.comptes.get(i.compte_id), s = ctx.scores.get(c.id) ?? {}, e = i.sequence[rang];
  const commercial = ctx.membres.get(i.assigne_email).nom_affiche;
  const variables = { pharmacie: c.nom, contact: ctx.infos.get(c.id).contact?.nom || "Madame, Monsieur",
    commercial, expediteur: commercial + ", " + ctx.contenus.EXPEDITEUR, jours: String(s.recence ?? 0),
    produits: s.produits?.map(x => x.nom).join(", ") || "Aucun produit recommandé",
    raisons: s.raisons?.join("\n") || "Aucune précision supplémentaire",
    ecarts: s.ecart_detail?.slice(0,2).map(x => (x.famille === "fond" ? "Fond de rayon" : "Achats courants") + " : " + Number(x.ecart).toLocaleString("fr-FR", { maximumFractionDigits: 0 }) + " €").join("\n") || "Aucun écart" };
  const rendre = texte => texte ? ctx.canaux.rendre(texte, variables) : "";
  let message = rendre(e.message);
  if (canal === "whatsapp" && !ctx.contactes.has(c.id)) message += "\n\n" + ctx.canaux.MENTION_STOP;
  return { titre: e.titre, type: canal === "telephone" ? "appel" : canal === "whatsapp" || !canal ? "tache" : canal,
    canal, echeance: new Date(instantParis(jour, "09:00")).toISOString(), rang_plan: rang,
    auteur_email: p.responsable_email, assigne_email: i.assigne_email, script: rendre(e.script),
    message, objet: canal === "email" ? rendre(e.objet) || e.titre : null };
}

const sortie = (jour, motif_sortie) => ({ statut: "sorti", motif_sortie, sortie: jour });
async function avancer(ctx, i, modification, activite = null) {
  const contact = ctx.premiers?.get(i.id);
  if (contact && !contactee(i)) modification.resultat = { ...modification.resultat, contact_le:contact };
  try {
    const ligne = await ctx.stock.avancerInscription(i.id, i.rang, activite, modification, ctx.u, ctx.action);
    if (ctx.compteurs) {
      const annulee = modification.sortie && ctx.ouvertes.has(i.id) ? 1 : 0;
      ctx.compteurs.annulees += annulee;
      ctx.compteurs.journal += 1 + Number(!!activite) + annulee;
      if (modification.sortie) ctx.compteurs.sorties++;
      else ctx.compteurs.progressions++;
      if (activite) ctx.compteurs.planifiees++;
    }
    return ligne;
  } catch (e) {
    if (e.status !== 409) throw e;
    return null;
  }
}

function echeanceEtape(i,rang,debut,derniere) {
  const e = i.sequence[rang];
  if (i.motif === "demarrage") {
    if (!debut) return null;
    return prochainOuvre(ajouter(debut,somme(i.sequence.slice(0,rang+1), x => x.delai)));
  }
  if (derniere?.realise_at)
    return ajouterJoursOuvres(jourParis(derniere.realise_at),derniere.resultat_code === "interesse" ? 1 : Math.max(1,e.delai));
  return ajouterJoursOuvres(i.entree,e.delai);
}

const visitePrevue = (p,i) => p?.reglages.enjeu_visite != null && i.enjeu != null && i.enjeu >= p.reglages.enjeu_visite;

function prochaine(ctx, i, p, modification, derniere) {
  const c = ctx.comptes.get(i.compte_id), s = ctx.scores.get(i.compte_id) ?? {};
  if (motifExclusion(ctx,c,s)
    || i.statut === "en_pause" || p.etat !== "actif" || !responsable(p, ctx.equipe)) return null;
  const debut = premiereFacture(ctx,c,s);
  const attente = modification.resultat?.attente_jusqua ?? i.resultat?.attente_jusqua;
  if (attente > ctx.aujourdhui) return null;
  let rang = modification.rang ?? i.rang;
  for (; rang < i.sequence.length; modification.rang = ++rang) {
    const e = i.sequence[rang];
    if (e.condition === "enjeu_visite" && !visitePrevue(p,i)) continue;
    if (e.condition === "score_faible") {
      if (!debut || jours(debut,s.date_calcul ?? ctx.date ?? ctx.aujourdhui) < 21) return null;
      if (s.demarrage != null && ctx.modeles.demarrage?.mesures?.quartiles?.[1] == null) return null;
      if (!faible(ctx,s)) continue;
    }
    const canal = canalEffectif(e,ctx.infos.get(c.id),ctx.etatCanaux);
    if (canal === false) continue;
    const capacite = ctx.membres.get(i.assigne_email)?.capacite_jour;
    if (!capacite || !p.reglages.horizon_planification) return null;
    let date = echeanceEtape(i,rang,debut,derniere);
    if (!date) return null;
    const plancher = prochainOuvre(ctx.aujourdhui);
    const fin = ajouterJoursOuvres(plancher,p.reglages.horizon_planification-1);
    const agenda = ctx.charge.get(i.assigne_email) ?? new Map();
    if (date < plancher) date = plancher;
    date = jourLibre(agenda,capacite,date);
    if (date > fin) return null;
    agenda.set(date,(agenda.get(date) ?? 0)+1);
    ctx.charge.set(i.assigne_email,agenda);
    return construireActivite(ctx,i,p,rang,canal,date);
  }
  return null;
}

async function progresser(ctx, i) {
  if (!active(i)) return i;
  const ouverte = ctx.ouvertes.get(i.id);
  const premier = !contactee(i) && ctx.premiers.has(i.id);
  if (ouverte) {
    if (!ctx.infos.get(i.compte_id)?.interdits.has(ouverte.canal) || ctx.opposes.has(i.compte_id))
      return premier ? avancer(ctx,i,{}) : i;
    const suite = await annulerCanal(ctx,i,ouverte);
    if (!suite) return null;
    ctx.ouvertes.delete(i.id);
    const agenda = ctx.charge.get(ouverte.assigne_email);
    if (agenda && ouverte.echeance) {
      const jour = ctx.reservations.get(ouverte.id) ?? jourParis(ouverte.echeance);
      if (agenda.has(jour)) agenda.set(jour,agenda.get(jour)-1);
    }
    i = suite;
  }
  const p = ctx.plans.get(i.plan), derniere = ctx.faites.get(i.id);
  const modification = {};
  // Une opposition peut avoir annulé l'activité juste avant une interruption de F5.
  const annulee = ctx.annulees.get(i.id);
  if (annulee?.rang_plan === i.rang && ctx.infos.get(i.compte_id)?.interdits.has(annulee.canal))
    modification.rang = i.rang + 1;
  if (derniere?.rang_plan === i.rang) {
    if (derniere.resultat_code === "refus") return avancer(ctx,i,sortie(ctx.aujourdhui,"refus"));
    modification.rang = i.rang + 1;
    if (derniere.resultat_code === "commande") modification.resultat = {
      attente_jusqua: ajouterJoursOuvres(jourParis(derniere.realise_at),10),
    };
  }
  if (i.motif === "gamme" && !i.resultat?.gamme) {
    const gamme = ctx.scores.get(i.compte_id)?.gammes?.[0];
    if (gamme) modification.resultat = { ...modification.resultat, gamme };
  }
  if (i.motif === "potentiel" && i.resultat?.gain_median == null) {
    const enjeu = ctx.scores.get(i.compte_id)?.modeles?.enjeu;
    if (enjeu?.formule === "gain_median") modification.resultat = { ...modification.resultat, gain_median:enjeu.valeur };
  }
  const a = i.temoin || !p ? null : prochaine(ctx,i,p,modification,derniere);
  return a || premier || Object.keys(modification).length ? avancer(ctx,i,modification,a) : i;
}

function indexerActions(ctx,actions) {
  ctx.ouvertes = new Map();
  ctx.faites = new Map();
  ctx.premiers = new Map();
  ctx.annulees = new Map();
  for (const a of actions) {
    if (a.origine !== "plan") continue;
    if (a.statut === "fait" && a.realise_at) {
      const jour = jourParis(a.realise_at);
      if (jour < (ctx.premiers.get(a.inscription_id) ?? "9999-12-31")) ctx.premiers.set(a.inscription_id,jour);
    }
    const index = a.statut === "fait" ? ctx.faites : a.statut === "annule" ? ctx.annulees : ctx.ouvertes;
    if ((index.get(a.inscription_id)?.rang_plan ?? -1) <= a.rang_plan) index.set(a.inscription_id,a);
  }
}

async function preparerProgression(ctx, actions, lignes) {
  const { stock, deps, maintenant } = ctx;
  ctx.canaux = await canauxDe(deps);
  ctx.contenus = await contenusDe(deps);
  ctx.membres = par(ctx.equipe,"email");
  ctx.reservations = new Map();
  ctx.charge = reserver(actions,ctx.equipe,ctx.aujourdhui,{ reservations:ctx.reservations });
  indexerActions(ctx,actions);
  const comptes = new Map();
  for (const i of lignes) if (!i.temoin && ctx.comptes.has(i.compte_id))
    comptes.set(i.compte_id,ctx.comptes.get(i.compte_id));
  [ctx.etatCanaux,ctx.infos,ctx.contactes] = await Promise.all([
    ctx.canaux.etatCanaux({ stock, deps, maintenant }),
    disponibilites(ctx,comptes,ctx.canaux),
    comptes.size ? ctx.canaux.dejaContactes({ stock, canal:"whatsapp", comptes:[...comptes.keys()] }) : new Set(),
  ]);
}

function valeurGamme(l, gamme) {
  if (gamme === "fond") return l[FOND];
  if (gamme === "glp") return l[GLP];
  if (gamme === "chers") return Math.max(0,l[COURANT]-l[FOND]-l[GLP]);
  return l[COURANT];
}

function duree(i,p) {
  if (i.motif === "manuel") return Math.min(p.reglages.reussite_jours ?? Infinity,p.reglages.duree_max_jours);
  const dernier = { risque:45, decrochage:60, baisse:60, gamme:60, a_consolider:60, potentiel:90 }[i.motif];
  return Math.min(dernier ?? Infinity,p.reglages.duree_max_jours);
}

function jugement(ctx, i, c, s) {
  const { motif, reference } = i;
  const serie = ctx.seriesParCompte?.get(c.id) ?? [];
  const contact = i.temoin ? i.entree : i.resultat?.contact_le ?? ctx.premiers.get(i.id);
  if (!contact) {
    if (i.rang >= i.sequence.length && jours(i.entree,ctx.aujourdhui) >= ctx.plans.get(i.plan).reglages.duree_max_jours)
      return sortie(ctx.aujourdhui,"jamais_contactee");
    return;
  }
  const debut = jourIndex(contact), fin = jourIndex(ctx.date), age = fin-debut;
  const limite = duree(i,ctx.plans.get(i.plan));
  const resultat = (succes, date, valeur, indice = null) => ({
    statut: succes ? "reussi" : "sans_effet", sortie: ctx.aujourdhui,
    resultat: { critere: motif, juge_le: dateDe(date), valeur, reference, indice,
      gain: indice != null && reference != null ? valeur - reference*indice : null },
  });
  if (inscrite(motif) || ["silence","perdue","essai","manuel"].includes(motif)) {
    const depart = i.temoin ? debut-1 : debut;
    const facture = serie.find(l => l[J] > depart && l[J] <= Math.min(fin,debut+limite) && l[CA] > 0);
    if (facture) return resultat(true,facture[J],facture[CA]);
    const premiere = premiereFacture(ctx,c,s);
    if (inscrite(motif) && premiere && jourIndex(premiere) > depart && jourIndex(premiere) <= Math.min(fin,debut+limite))
      return resultat(true,jourIndex(premiere),1);
  } else if (motif === "demarrage") {
    const premiere = premiereFacture(ctx,c,s);
    const date = premiere && jourIndex(premiere)+90;
    if (date && fin >= date) {
      const lignes = serie.filter(l => l[J] >= date-30 && l[J] < date);
      const valeur = somme(lignes,l => l[COURANT]);
      return resultat(valeur >= 3000 && lignes.filter(l => l[CA]>0).length >= 6,date,valeur);
    }
  } else {
    const dates = motif === "risque" ? [45] : motif === "potentiel" ? [60,90] : [30,60];
    for (const n of dates) {
      if (age < n || n > limite) break;
      const date = debut+n, lignes = serie.filter(l => l[J] > date-30 && l[J] <= date);
      const factures = lignes.filter(l => l[CA] > 0).length;
      if (motif === "risque") return resultat(factures > 0,date,factures);
      const gamme = motif === "gamme" ? i.resultat?.gamme ?? s.gammes?.[0] : "ensemble";
      const valeur = somme(lignes,l => valeurGamme(l,gamme));
      if (motif === "a_consolider") {
        const succes = valeur >= 1500 && factures >= 4;
        if (succes || n === limite) return resultat(succes,date,valeur);
        continue;
      }
      const indice = ctx.indice(debut,date,gamme ?? "ensemble");
      const seuil = motif === "gamme" ? 0.6 : motif === "potentiel" ? 1.15 : 0.85;
      const succes = reference != null && valeur >= reference*indice*seuil;
      if (succes || n === limite) return resultat(succes,date,valeur,indice);
    }
  }
  if (age >= limite) return resultat(false,debut+limite,0);
}

function motifExclusion(ctx,c,s) {
  if (!c) return "introuvable";
  if (c.archive || c.fusion_vers || c.statut === "hors_cible") return "archive";
  if (!c.odoo_id) return "non_reliee";
  if (ctx.opposes.has(c.id)) return "opposition";
  if (s.exclusion) return s.exclusion;
  if (!TERRITOIRE_ANNUAIRE.includes(c.departement)) return "hors_territoire";
  if (c.sans_cip_depuis) return "bloquee";
  const fiche = ctx.fiches?.get(c.odoo_id);
  if (fiche && fiche.etat !== "eligible") return fiche.etat;
  return null;
}

async function sortiesDuJour(ctx, inscriptions) {
  const exclusions = [], autres = [];
  for (const i of inscriptions) {
    const c = ctx.comptes.get(i.compte_id), s = ctx.scores.get(i.compte_id) ?? {};
    const raison = motifExclusion(ctx,c,s);
    if (raison === "inconnu") continue;
    if (["bloquee","disparue","hors_territoire","non_reliee"].includes(raison)) {
      const fiche = ctx.fiches?.get(c.odoo_id);
      const confirme = raison === "hors_territoire" ? ctx.scoresPrecedents?.get(c.id)?.exclusion === raison :
        fiche?.confirme || (raison === "bloquee" && c.sans_cip_depuis && c.sans_cip_depuis < ctx.aujourdhui)
        || (raison === "disparue" && !fiche);
      if (confirme) exclusions.push([i,sortie(ctx.aujourdhui,raison === "bloquee" ? raison : "ineligible")]);
      continue;
    }
    const fait = ctx.faites.get(i.id);
    const refus = fait?.rang_plan === i.rang && fait.resultat_code === "refus";
    const modification = raison || refus ? sortie(ctx.aujourdhui, c?.fusion_vers ? "fusion" :
      raison === "opposition" ? raison : refus ? "refus" : "archive") : jugement(ctx,i,c,s);
    if (modification) autres.push([i,modification]);
  }
  if (exclusions.length > 10) ctx.signaux.add("sorties_en_masse");
  else autres.push(...exclusions);
  for (const [i,d] of autres) await avancer(ctx,i,d);
}

function chargeFile(equipe,lignes) {
  const charge = equipe.map(m => ({ email:m.email, par_jour:m.capacite_jour ?? null,
    actions:somme(lignes.filter(i => i.assigne_email === m.email),i => i.sequence.length) }));
  const actions = somme(lignes.filter(i => !i.assigne_email),i => i.sequence.length);
  if (actions) charge.push({ email:null, par_jour:null, actions });
  return charge;
}

const enObservation = (p,motif) => !p.etapes[motif]?.length || p.reglages.observation?.includes(motif);
function sansCompte(ctx,p,en_observation) {
  if (p.modele !== "lancement") return [];
  const lignes = [], comptes = new Set([...ctx.comptes.values()].map(c => c.odoo_id));
  const valeur = ctx.modeles.demarrage?.mesures?.valeur_installee;
  for (const [odoo_id,fiche] of ctx.fiches ?? []) {
    if (comptes.has(odoo_id) || ctx.parOdoo?.has(odoo_id) || !inscriteACreer(fiche,ctx.aujourdhui)) continue;
    const age = jours(fiche.inscrit_le,ctx.aujourdhui);
    const motif = age < 30 ? "inscrite_recente" : age <= 90 ? "inscrite_tiede" : "inscrite_ancienne";
    if (enObservation(p,motif)) {
      en_observation[motif] = (en_observation[motif] ?? 0)+1;
      continue;
    }
    const probabilite = attendu(ctx,p,fiche,{},motif);
    const i = { motif, sequence:p.etapes[motif], attendu:probabilite, reference:null,
      enjeu:valeur != null && probabilite != null ? valeur*(1-probabilite) : null };
    attribuer(ctx,p,i,fiche);
    lignes.push(i);
  }
  return lignes;
}

function apercu(ctx,p,lignes,en_observation) {
  const pharmacies = {}, enjeu = {};
  const sans_compte = {}, manquantes = sansCompte(ctx,p,en_observation);
  for (const i of manquantes) {
    sans_compte[i.motif] = (sans_compte[i.motif] ?? 0)+1;
    lignes.push(i);
  }
  for (const i of lignes) {
    pharmacies[i.motif] = (pharmacies[i.motif] ?? 0)+1;
    enjeu[i.motif] = (enjeu[i.motif] ?? 0)+(i.enjeu ?? 0);
  }
  const possibles = lignes.filter(i => admissible(p,i));
  const valeurs = lignes.map(i => i.attendu).filter(x => x != null);
  const references = lignes.map(i => i.reference).filter(x => x != null);
  const ecarts = p.modele === "developpement" ? lignes.map(i => ctx.scores.get(i.compte_id).ecart_semblables).filter(x => x != null) : [];
  return { calcule_le:ctx.aujourdhui, pharmacies, enjeu, sans_compte, en_observation, charge:chargeFile(ctx.equipe,lignes),
    temoins_possibles:possibles.length, enjeu_temoins:somme(possibles,i => i.enjeu),
    attendu: valeurs.length && valeurs.length === lignes.length ? somme(lignes,i => i.attendu) : null, ecart:null,
    hypotheses:{ attendu_moyen:valeurs.length ? somme(valeurs,x => x)/valeurs.length : null,
      reference_mediane:references.length ? mediane(references) : null, ecart_median:ecarts.length ? mediane(ecarts) : null } };
}

function conseilChange(ctx,i) {
  if (i.source !== "moteur" || i.temoin || i.statut === "en_pause" || contactee(i) || ctx.faites.has(i.id)
    || ctx.ouvertes.get(i.id)?.resultat_code === "rappeler") return false;
  const p = ctx.plans.get(i.plan), s = ctx.scores.get(i.compte_id);
  if (!p || p.modele === "libre" || !s || s.exclusion) return false;
  const avant = ctx.scoresPrecedents?.get(i.compte_id);
  const date = s.date_calcul ?? ctx.date;
  if (avant?.date_calcul >= date || motifExclusion(ctx,ctx.comptes.get(i.compte_id),s)) return false;
  if (enObservation(p,i.motif)) return "observation";
  if (s.plan_conseille && ordrePlans.indexOf(s.plan_conseille) < ordrePlans.indexOf(i.plan)) return false;
  if (s.plan_conseille === i.plan) {
    if (p.etat !== "actif" || s.motif_conseille === "risque" || s.motif_conseille === i.motif) return false;
    if (priorite(ctx,{ ...i,motif:s.motif_conseille }) < priorite(ctx,i)) return "rentree";
  }
  if (i.motif !== "potentiel" && avant?.date_calcul < date &&
    (avant.plan_conseille !== i.plan || avant.motif_conseille !== i.motif)) return "sortie";
  return false;
}

async function entreesDuJour(ctx, historique, autorise, changements, vagueRefusee = false) {
  // Projeter les places libérées avant de vérifier la vague, sans encore fermer de suivi.
  const rentrees = new Map(), observations = new Set();
  for (const i of changements.values()) {
    if (i.changement === "rentree") rentrees.set(i.compte_id,i);
    if (i.changement === "observation") observations.add(i.compte_id);
  }
  const restantes = historique.filter(i => !changements.has(i.id));
  const enCours = par(restantes.filter(active),"compte_id");
  const repos = new Set(), aujourd = ctx.aujourdhui;
  let risques = 0;
  for (const i of historique) {
    if (i.motif === "risque" && jours(i.entree,aujourd) < 7) risques++;
    if (!i.sortie || ["ineligible","bloquee","plan_prioritaire","conseil_change"].includes(i.motif_sortie)) continue;
    if (jours(i.sortie,aujourd) >= ctx.plans.get(i.plan)?.reglages.repos_jours) continue;
    if (inscrite(i.motif) && i.statut === "reussi" && ctx.scores.get(i.compte_id)?.motif_conseille === "demarrage") continue;
    repos.add(i.plan + i.compte_id);
  }
  const entrees = new Map();
  for (const p of ctx.plans.values()) {
    const candidats = [], en_observation = {};
    const pret = responsable(p,ctx.equipe);
    if (!pret && p.etat === "actif") ctx.signaux.add("sans_responsable");
    if (p.modele !== "libre") for (const [id,s] of ctx.scores) {
      const c = ctx.comptes.get(id), motif = s.motif_conseille;
      if (s.plan_conseille !== p.code || !p.etapes[motif] || motifExclusion(ctx,c,s) || repos.has(p.code+id)) continue;
      if (ctx.fiches && ctx.fiches.get(c.odoo_id)?.etat !== "eligible") continue;
      if (motif === "demarrage" && (s.etape_vie && s.etape_vie !== "demarrage" ||
        jours(premiereFacture(ctx,c,s),aujourd) >= 60)) continue;
      if (inscrite(motif) && c.inscrit_le && jours(c.inscrit_le,aujourd) > 180) continue;
      const autre = enCours.get(id);
      if (autre && (autre.source !== "moteur" || ordrePlans.indexOf(autre.plan) <= ordrePlans.indexOf(p.code))) continue;
      const i = entree(ctx,p,c,s,motif,"moteur");
      if (enObservation(p,motif) || !i.sequence.length) {
        observations.delete(id);
        if (!autre) en_observation[motif] = (en_observation[motif] ?? 0)+1;
        continue;
      }
      candidats.push(i);
    }
    const places = (p.reglages.taille_max ?? Infinity) - restantes.filter(i => i.plan === p.code && active(i)).length;
    const lignes = [];
    const projection = { ...ctx, equipe:ctx.equipe.map(m => ({ ...m })) };
    const comparer = ordre(ctx);
    for (const i of candidats.sort((a,b) => rentrees.has(b.compte_id)-rentrees.has(a.compte_id) || comparer(a,b))) {
      if (lignes.length >= places) break;
      if (i.motif === "risque") {
        if (risques >= (ctx.reglages.risque?.max_semaine ?? 10)) continue;
        risques++;
      }
      attribuer(projection,p,i,ctx.comptes.get(i.compte_id));
      lignes.push(i);
    }
    ctx.compteurs.apercu[p.code] = apercu(projection,p,[...lignes],en_observation);
    if (autorise && pret && p.etat === "actif" && lignes.length) entrees.set(p.code,lignes);
  }
  for (const lignes of entrees.values()) for (const i of lignes) {
    rentrees.delete(i.compte_id);
    observations.delete(i.compte_id);
  }
  if (rentrees.size) {
    for (const i of rentrees.values()) changements.delete(i.id);
    return entreesDuJour(ctx,historique,autorise,changements);
  }
  if (!entrees.size && !changements.size) return;
  const partis = new Set(historique.filter(i => i.source === "moteur").map(i => i.plan));
  const nombre = somme([...entrees],([code,l]) => partis.has(code) ? l.length : 0);
  if (vagueRefusee || ctx.historiqueEntrees && gardeEntrees(ctx.historiqueEntrees,nombre).refus) {
    ctx.signaux.add("entrees_en_masse");
    if (changements.size) return entreesDuJour(ctx,historique,autorise,new Map(),true);
    for (const code of partis) entrees.delete(code);
  } else {
    for (const i of changements.values()) {
      if (!await avancer(ctx,i,sortie(aujourd,"conseil_change"))) enCours.set(i.compte_id,i);
      else if (observations.has(i.compte_id)) {
        const { en_observation } = ctx.compteurs.apercu[i.plan];
        en_observation[i.motif] = (en_observation[i.motif] ?? 0)+1;
      }
    }
  }
  for (const lignes of entrees.values()) for (let n=0; n<lignes.length; n+=200) {
    const paquet = lignes.slice(n,n+200).filter(i => !changements.has(enCours.get(i.compte_id)?.id));
    if (!paquet.length) continue;
    for (const i of paquet) {
      attribuer(ctx,ctx.plans.get(i.plan),i,ctx.comptes.get(i.compte_id));
      const autre = enCours.get(i.compte_id);
      if (autre) await avancer(ctx,autre,sortie(aujourd,"plan_prioritaire"));
    }
    const creees = await ctx.stock.entrerEnPlan(paquet,ctx.u,ctx.action);
    ctx.compteurs.entrees += creees.length;
    ctx.compteurs.journal += creees.length;
  }
}

const lireActives = (stock, filtres = {}) => stock.toutes("plan_inscriptions", { statut:"in.("+actifs.join(",")+")", ...filtres });
export async function appliquerPlans(contexte) {
  const { stock, deps, etat, reglages } = contexte;
  const compteurs = { sorties:0, entrees:0, planifiees:0, progressions:0, annulees:0, signalements:[], apercu:{}, journal:0 };
  const ctx = { ...contexte, compteurs, u:ACTEUR_SYSTEME, action:actionNuit, signaux:new Set(),
    plans:await catalogue(deps,contexte.plans), modeles:{ ...await modeleActif(stock), ...contexte.modeles },
    scores:etat.scoresPublies ? contexte.scores : contexte.scoresPrecedents ?? contexte.scores ?? new Map(),
    opposes:new Set((contexte.oppositions ?? []).filter(o => o.canal === "tous" && !o.leve_le).map(o => o.compte_id)) };
  const autorise = etat.scoresPublies && !etat.suspendu && !reglages.suspendu && !etat.coupeCircuit &&
    !etat.seriesEnRetard && etat.seriesCompletes !== false && etat.fichesOk !== false;
  const { indiceMarche, premiereFactureCompte } = deps?.modules?.scores ?? await import("./_crm-scores.js");
  ctx.premiereFactureCompte = premiereFactureCompte;
  const indices = new Map();
  ctx.indice = (du,au,gamme) => {
    const cle = [du,au,gamme].join("|");
    if (!indices.has(cle)) indices.set(cle,indiceMarche(ctx.seriesParCompte,du,au,gamme)
      ?? (gamme === "ensemble" ? 1 : ctx.indice(du,au,"ensemble")));
    return indices.get(cle);
  };
  const actions = await actionsPlans(stock);
  const initiales = await lireActives(stock);
  const absentes = initiales.filter(i => !ctx.comptes.has(i.compte_id));
  if (absentes.length) {
    ctx.comptes = new Map(ctx.comptes);
    for (let n=0;n<absentes.length;n+=100) {
      const ids = absentes.slice(n,n+100).map(i => i.compte_id);
      for (const c of await stock.toutes("comptes",{ id:"in.("+ids.join(",")+")" })) ctx.comptes.set(c.id,c);
    }
  }
  indexerActions(ctx,actions);
  if (autorise) await sortiesDuJour(ctx,initiales);
  const historique = await stock.toutes("plan_inscriptions",{ select:"id,compte_id,statut,plan,motif,entree,sortie,motif_sortie,source,rang,assigne_email,temoin" });
  const premieresSorties = compteurs.sorties;
  const apresSorties = premieresSorties ? await actionsPlans(stock) : actions;
  ctx.equipe = avecCharge(ctx.equipe.filter(peutAgir),apresSorties,historique.filter(active));
  const suivies = par(initiales,"id"), changements = new Map();
  if (autorise) for (const i of historique) {
    const suivi = suivies.get(i.id);
    const changement = active(i) && suivi && conseilChange(ctx,suivi);
    if (changement) changements.set(i.id,{ ...suivi,changement });
  }
  await entreesDuJour(ctx,historique,autorise,changements);
  const lignes = await lireActives(stock);
  const courantes = compteurs.sorties > premieresSorties ? await actionsPlans(stock) : apresSorties;
  await preparerProgression(ctx,courantes,lignes);
  lignes.sort(ordreFile(ctx));
  for (const i of lignes) {
    ctx.budget?.verifier();
    await progresser(ctx,i);
  }
  contexte.inscriptions = await lireActives(stock);
  if (compteurs.journal > 300) ctx.signaux.add("journal_lourd");
  compteurs.signalements = [...ctx.signaux];
  return compteurs;
}

async function contexteCompte(req, compte_id) {
  const { stock, deps, maintenant } = req;
  const [c,s,opposition] = await Promise.all([stock.lire("comptes",compte_id),
    premiere(stock,"scores",{ compte_id:"eq."+compte_id }),
    premiere(stock,"oppositions",{ compte_id:"eq."+compte_id,canal:"eq.tous",leve_le:"is.null" })]);
  if (!c) throw erreurCrm(404,"Pharmacie introuvable.");
  return { stock,deps,maintenant,aujourdhui:jourParis(maintenant()), comptes:new Map([[c.id,c]]),
    scores:new Map([[c.id,s ?? {}]]), opposes:new Set(opposition ? [c.id] : []) };
}

async function premierContact(stock,i) {
  const action = await premiere(stock,"activites",{
    inscription_id:"eq."+i.id, statut:"eq.fait", order:"realise_at.asc", select:"realise_at",
  });
  return action?.realise_at ? jourParis(action.realise_at) : null;
}

async function cloture(req,i,motif,details = {}) {
  const contact = !contactee(i) && await premierContact(req.stock,i);
  if (contact) details.contact_le = contact;
  return { ...sortie(jourParis(req.maintenant()),motif), ...(Object.keys(details).length && { resultat:details }) };
}

export async function apresActivite({ activite:a, donnees, u }, req) {
  if (!a.inscription_id || a.origine !== "plan") return { inscription:null };
  const { stock,deps,maintenant } = req;
  const i = await stock.lire("plan_inscriptions",a.inscription_id);
  if (!i || !active(i) || a.statut !== "fait" || i.rang !== a.rang_plan) return { inscription:i };
  const precedent = i.rang && !contactee(i) && await premierContact(stock,i);
  const contact = precedent || jourParis(a.realise_at);
  const acteur = { stock, u, action:"activites.terminer", premiers:new Map([[i.id,contact]]) };
  if ((a.resultat_code ?? donnees.resultat_code) === "refus")
    return { inscription:await avancer(acteur,i,sortie(jourParis(maintenant()),"refus")) };
  const [ctx,plans,equipe,modeles,actions] = await Promise.all([contexteCompte(req,i.compte_id),
    stock.toutes("plans"),equipeActive(stock),modeleActif(stock),
    lireAgenda(stock,jourParis(maintenant()))]);
  Object.assign(ctx,acteur,{ plans:await catalogue(deps,plans), equipe,modeles });
  await preparerProgression(ctx,actions,[i]);
  ctx.premiers.set(i.id,contact);
  ctx.faites.set(i.id,{ ...a, resultat_code:a.resultat_code ?? donnees.resultat_code });
  return { inscription:await progresser(ctx,i) };
}

export async function sortirCompte({ compte_id, motif_sortie }, req) {
  const [i] = await lireActives(req.stock,{ compte_id:"eq."+compte_id });
  if (i) await avancer({ ...req, action:motif_sortie === "fusion" ? "comptes.fusionner" : "oppositions.creer" },
    i,await cloture(req,i,motif_sortie));
}

export async function apresOpposition({ compte_id,canal }, req) {
  if (canal === "tous") return sortirCompte({ compte_id,motif_sortie:"opposition" },req);
  const { stock } = req;
  const [i] = await lireActives(stock,{ compte_id:"eq."+compte_id });
  if (!i) return;
  const a = await premiere(stock,"activites",{ inscription_id:"eq."+i.id,origine:"eq.plan",statut:"eq.a_faire",canal:"eq."+canal });
  if (!a) return;
  await annulerCanal({ ...req,action:"oppositions.creer" },i,a);
}

async function annulerCanal(ctx,i,a) {
  try {
    await ctx.stock.modifier("activites",a.id,a.version,{ statut:"annule" },ctx.u,ctx.action);
  } catch (e) {
    if (e.status === 409) return null;
    throw e;
  }
  if (ctx.compteurs) {
    ctx.compteurs.annulees++;
    ctx.compteurs.journal++;
  }
  return avancer(ctx,i,{ rang:i.rang+1 });
}

function verification(ctx,a,d) {
  if (ctx.opposes.has(a.compte_id) || d.interdits.has(a.canal)) return {
    ok:false,code:"opposition",texte:"Cette pharmacie a refusé ce canal : message non envoyé." };
  const c = ctx.comptes.get(a.compte_id), s = ctx.scores.get(a.compte_id);
  const code = motifExclusion(ctx,c,s);
  return code ? { ok:false,code,texte:"Cette pharmacie n'est plus à contacter." } : { ok:true,code:null,texte:null };
}

export async function verifierActivite(a,req) {
  const ctx = await contexteCompte(req,a.compte_id);
  const infos = await disponibilites(ctx,ctx.comptes,await canauxDe(req.deps));
  return verification(ctx,a,infos.get(a.compte_id));
}

function blocages(i,c,s) {
  if (!inscrite(i.motif)) return [];
  const controles = i.controle ?? {}, liste = [];
  if (!c.tournee?.trim() || c.tournee.trim() === "0") liste.push({ code:"tournee",libelle:"À débloquer : attribuer une tournée" });
  if (!s.joignable?.site && !controles.compte_site?.fait) liste.push({ code:"compte_site",libelle:"À débloquer : confirmer le compte du site" });
  if (!controles.logiciel?.fait) liste.push({ code:"logiciel",libelle:"À débloquer : vérifier le logiciel" });
  return liste;
}

function resultats(canal) {
  if (["telephone","visite"].includes(canal)) return ["joint","non_joint","interesse","commande","refus","rappeler","sans_suite"];
  if (canal) return ["envoye","refus","sans_suite"];
  return ["interesse","commande","refus","sans_suite"];
}

function finObservation(i,p,ctx) {
  const debut = premiereFacture(ctx,ctx.comptes.get(i.compte_id),ctx.scores.get(i.compte_id));
  if (!i.temoin && !contactee(i)) return i.sortie ?? null;
  const limite = ajouter(i.temoin ? i.entree : i.resultat.contact_le,duree(i,p));
  const jugement = i.motif === "demarrage" && debut ? ajouter(debut,90) : limite;
  return i.sortie ?? (jugement < limite ? jugement : limite);
}

function interdiction(ctx,a,i,v) {
  if (i?.temoin) return { code:"temoin",libelle:"Cette pharmacie fait partie du groupe de comparaison." };
  if (v.ok) return null;
  if (ctx.opposes.has(a.compte_id)) return { code:"opposition_compte",libelle:"Cette pharmacie a demandé à ne plus être contactée." };
  if (v.code === "opposition") return { code:"opposition_canal",libelle:a.canal === "telephone"
    ? "Cette pharmacie a demandé à ne plus être appelée." : "Cette pharmacie a refusé ce canal." };
  if (v.code === "archive") return { code:"archivee",libelle:"Cette pharmacie est archivée ou hors cible." };
  return { code:"bloquee",libelle:v.texte };
}

async function panneau(req) {
  const { stock,deps,b,u } = req;
  const a = await stock.lire("activites",valider(uuid,b.id));
  if (!a || !["plan","promotion"].includes(a.origine)) throw erreurCrm(404,"Action introuvable.");
  const canaux = await canauxDe(deps);
  const compte_id = a.compte_id;
  const [ctx,i,m,etat,derniers_contacts,contenus] = await Promise.all([
    contexteCompte(req,compte_id),a.inscription_id && stock.lire("plan_inscriptions",a.inscription_id),
    a.message_id && stock.lire("messages",a.message_id), canaux.etatCanaux(req),
    canaux.derniersContacts({ stock,compte_id,limite:5 }),contenusDe(deps),
  ]);
  const c = ctx.comptes.get(compte_id), s = ctx.scores.get(compte_id);
  const d = (await disponibilites(ctx,ctx.comptes,canaux)).get(compte_id);
  const v = verification(ctx,a,d), interdit = interdiction(ctx,a,i,v);
  const p = i && await premiere(stock,"plans",{ code:"eq."+i.plan });
  const promotion = m?.promotion_id && await stock.lire("promotions",m.promotion_id);
  const e = i?.sequence[a.rang_plan];
  let repli = null, lien_mailto = null, lien_whatsapp = null;
  if (["whatsapp","email"].includes(e?.type) && e.type !== a.canal) {
    const causes = obstacles(e,d,etat);
    repli = { de:e.type,raison:causes[e.type] ?? (a.canal === "telephone" ? causes.email : null) };
  }
  if (!interdit && u.role !== "lecture") {
    if (a.canal === "whatsapp" && d.whatsapp && (e?.nature !== "offre" || !obstacles(e,d,etat).whatsapp))
      lien_whatsapp = canaux.lienWhatsapp(d.whatsapp,a.message);
    if (a.canal === "email" && d.email && (e?.nature !== "offre" || etat.email.ouvert)) {
      let corps = a.message;
      if (e?.nature === "offre") {
        const lien = canaux.lienOpposition({ compte_id,adresse:d.email },{ env:deps.env ?? process.env });
        const pied = etat.reglages?.email?.pied ?? (await stock.reglagesMoteur()).moteur.email.pied;
        if (!lien) throw erreurCrm(400,"Adresse inutilisable.");
        corps += "\n\n"+canaux.piedEmail(pied,lien);
      }
      lien_mailto = canaux.lienMailto(d.email,a.objet,corps);
    }
  }
  return masquer(u,{
    activite:{ ...champs(a,"id version type canal titre echeance statut tentative assigne_email auteur_email rang_plan script message objet"), notes:a.resultat ?? a.notes ?? null,
      etapes_total:i?.sequence.length ?? null },
    inscription:i ? { ...champs(i,"id version plan motif statut temoin entree rang sortie"), controle:i.controle ?? {},
      volet:voletDe(p.modele,i.motif),plan_nom:p.nom,fin:finObservation(i,p,ctx) } : null,
    promotion:promotion ? champs(promotion,"id nom") : null,
    compte:{ ...champs(c,"id nom ville telephone mobile tournee"), ...champs(s,"etape_vie alerte") },
    contact:d.contact && champs(d.contact,"id version nom fonction telephone mobile email canal_prefere"),
    raisons:s.raisons ?? [],produits:s.produits ?? [],ecarts:s.ecart_detail ?? [],objections:contenus.OBJECTIONS?.[i?.motif] ?? [],
    repli,lien_whatsapp,lien_mailto,blocages:i ? blocages(i,c,s) : [],verification:v,derniers_contacts,
    interdit,resultats:interdit ? ["sans_suite"] : resultats(a.canal),
  });
}

const code = z.string().regex(CODE);
const nom = z.string().trim().min(1).max(80);
const reglagesSaisis = reglagesPlanSchema.extend({
  enjeu_visite:reglagesPlanSchema.shape.enjeu_visite.nullable(),
  reussite_jours:reglagesPlanSchema.shape.reussite_jours.nullable(),
});
const schemas = {
  enregistrer:{ code,nom:nom.optional(),modele:z.enum([...ordrePlans,"libre"]).optional(),responsable_email:email.optional(),
    etapes:z.record(code,z.array(etapePlanSchema)).optional(),reglages:reglagesSaisis.optional(),relus:z.boolean().optional() },
  demarrer:{ code,temoin_pct:z.literal([0,5,10,15,20]).optional() }, mettre_en_pause:{ code }, lire:{ code },
  dupliquer:{ code,motif:code,nouveau_code:code,nom },
  inscrire:{ code,comptes:z.array(uuid).min(1).max(100),motif:code.optional() },
  sortir:{ motif_sortie:z.enum(["manuel","refus"]),frein:z.enum(FREINS).optional(),note:z.string().max(4000).optional() },
  controler:{ cle:z.enum(["logiciel","compte_site"]),fait:z.boolean() },
  replanifier:{ email },transferer:{ de:email,vers:email,plan:code.optional() },
  suspendre:{}, reprendre:{}, action:{}, synthese:{}, lister:{},
};
const filtres = z.strictObject({ plan:code.optional(),statut:z.enum([...actifs,"reussi","sans_effet","sorti"]).optional(),
  motif:code.optional(),volet:z.enum([...Object.values(VOLETS).flatMap(Object.keys),"a_trier"]).optional(),
  assigne_email:email.optional(),page:z.number().int().min(1).default(1),limite:z.number().int().min(1).max(100).default(50) });

function verifierEtapes(p,etapes) {
  for (const [motif,sequence] of Object.entries(etapes)) {
    if (!Object.hasOwn(p.etapes,motif)) throw erreurCrm(400,"Motif inconnu.");
    if (new Set(sequence.map(e => e.cle)).size !== sequence.length) throw erreurCrm(400,"Chaque étape doit avoir une clé différente.");
    for (const e of sequence) {
      if (["whatsapp","email"].includes(e.type) && !e.message.includes("{expediteur}"))
        throw erreurCrm(400,"Le message doit dire qui écrit : gardez {expediteur}.");
      for (const cle of ["message","objet","script"]) {
        const reste = e[cle].replace(/\{(pharmacie|contact|commercial|jours|expediteur)\}/g,"");
        if (/[{}]/.test(cle === "script" ? reste.replace(/\{(raisons|produits|ecarts)\}/g,"") : reste))
          throw erreurCrm(400,"Variable inconnue ou accolade incorrecte.");
      }
    }
  }
}

async function ecrirePlan(req,d,p,plans) {
  const { stock,u,maintenant,b,verbe } = req;
  const action = "plans."+verbe;
  if (verbe === "dupliquer") {
    if (plans.has(d.nouveau_code)) throw erreurCrm(409,"Ce code existe déjà.");
    if (!Object.hasOwn(p.etapes,d.motif)) throw erreurCrm(400,"Motif inconnu.");
    return stock.creer("plans",{ code:d.nouveau_code,nom:d.nom,modele:"libre",etat:"preparation",
      etapes:{ manuel:p.etapes[d.motif] },reglages:REGLAGES_PLAN_DEFAUT.libre },u,action);
  }
  const valeurs = champs(p,"code nom modele etat responsable_email etapes reglages textes_relus_le textes_relus_par");
  if (verbe === "mettre_en_pause") {
    if (p.etat !== "actif") throw erreurCrm(409,"Ce plan n'est pas actif.");
    valeurs.etat = "en_pause";
  } else if (verbe === "demarrer") {
    if (p.etat === "actif") throw erreurCrm(409,"Ce plan est déjà actif.");
    const equipe = await equipeActive(stock), manques = [];
    if (!responsable(p,equipe)) manques.push("Choisissez un responsable actif.");
    if (!p.textes_relus_le) manques.push("Relisez les textes et marquez-les comme relus.");
    if (d.temoin_pct == null) manques.push("Choisissez la part du groupe de comparaison.");
    if (!equipe.some(m => peutAgir(m) && m.capacite_jour > 0)) manques.push("Réglez d'abord la répartition.");
    if ((await stock.reglagesMoteur()).moteur.suspendu) manques.push("Reprenez le calcul suspendu.");
    if (manques.length) throw erreurCrm(400,manques.join("\n"));
    if (!await premiere(stock,"scores",{ select:"compte_id" })) throw erreurCrm(409,"Le calcul n'a pas encore tourné.");
    Object.assign(valeurs,{ etat:"actif",demarre_le:maintenant().toISOString(),demarre_par:u.email,
      reglages:{ ...p.reglages,temoin_pct:d.temoin_pct } });
  } else {
    if (d.reglages?.observation?.some(m => !Object.hasOwn(d.etapes ?? p.etapes,m))) throw erreurCrm(400,"Motif inconnu.");
    if (d.reglages && d.reglages.taille_max == null && REGLAGES_PLAN_DEFAUT[p.modele]?.taille_max != null)
      throw erreurCrm(400,"Indiquez le nombre d'inscriptions actives au maximum.");
    if (d.modele && d.modele !== p.modele) throw erreurCrm(400,"Le modèle ne peut pas changer.");
    if (d.responsable_email && !responsable(d,await equipeActive(stock))) throw erreurCrm(400,"Choisissez un responsable actif.");
    if (d.etapes) {
      verifierEtapes(p,d.etapes);
      if (!d.relus && p.etat !== "preparation") throw erreurCrm(400,"Relisez les textes avant de les enregistrer.");
      valeurs.textes_relus_le = valeurs.textes_relus_par = null;
    }
    for (const k of ["nom","responsable_email","etapes","reglages"]) if (d[k] != null) valeurs[k] = d[k];
    if (d.relus) Object.assign(valeurs,{ textes_relus_le:maintenant().toISOString(),textes_relus_par:u.email });
  }
  if (!p.id) return stock.creer("plans",valeurs,u,action);
  return stock.modifier("plans",p.id,valider(version,b.version),valeurs,u,action);
}

async function inscrire(req,d,p) {
  const { stock,u,maintenant } = req;
  if (p.etat !== "actif") throw erreurCrm(409,"Ce plan n'est pas actif.");
  if (d.motif && !Object.hasOwn(p.etapes,d.motif)) throw erreurCrm(400,"Motif inconnu.");
  const refus = "Ce motif n'a aucune étape : ajoutez-en une dans le plan, ou choisissez un autre motif.";
  if (d.motif && !p.etapes[d.motif].length) throw erreurCrm(400,refus);
  const ids = "in.("+d.comptes.join(",")+")";
  const [comptes,scores,actives,oppositions,equipe,actions,modeles] = await Promise.all([
    stock.toutes("comptes",{ id:ids }),stock.toutes("scores",{ compte_id:ids,order:"compte_id.asc" }),
    lireActives(stock,{ select:"id,compte_id,assigne_email,temoin" }),stock.toutes("oppositions",{ compte_id:ids,canal:"eq.tous",leve_le:"is.null" }),
    equipeActive(stock),actionsPlans(stock,{ statut:"eq.a_faire" }),modeleActif(stock),
  ]);
  if (!responsable(p,equipe)) throw erreurCrm(409,"Choisissez un responsable actif.");
  const ctx = { equipe:avecCharge(equipe,actions,actives),modeles,aujourdhui:jourParis(maintenant()),
    opposes:new Set(oppositions.map(o => o.compte_id)) };
  const clients = par(comptes,"id"), notes = par(scores,"compte_id"), deja = par(actives,"compte_id");
  const lignes = [], ignorees = [];
  for (const compte_id of d.comptes) {
    const c = clients.get(compte_id), s = notes.get(compte_id) ?? {};
    const raison = deja.has(compte_id) ? "deja_inscrite" : motifExclusion(ctx,c,s);
    if (raison) { ignorees.push({ compte_id,raison }); continue; }
    const motif = d.motif ?? (p.etapes[s.motif_conseille] ? s.motif_conseille : Object.keys(p.etapes)[0]);
    if (!Object.hasOwn(p.etapes,motif)) throw erreurCrm(400,"Motif inconnu.");
    const i = entree(ctx,p,c,s,motif,"manuel");
    if (!i.sequence.length) throw erreurCrm(400,refus);
    attribuer(ctx,p,i,c);
    lignes.push(i);
    deja.set(compte_id,true);
  }
  const inscrites = lignes.length ? await stock.entrerEnPlan(lignes,u,"plans.inscrire") : [];
  const creees = par(inscrites,"compte_id");
  for (const i of lignes) if (!creees.has(i.compte_id)) ignorees.push({ compte_id:i.compte_id,raison:"deja_inscrite" });
  return { inscrites,ignorees };
}

async function modifierInscription(req,d,plans) {
  const { stock,u,maintenant,b,verbe } = req;
  const i = await stock.lire("plan_inscriptions",valider(uuid,b.id));
  if (!i) throw erreurCrm(404,"Inscription introuvable.");
  if (i.version !== valider(version,b.version)) throw erreurCrm(409,"Cette inscription a changé : rechargez.");
  let modification;
  if (verbe === "suspendre") {
    if (!["en_cours","en_attente"].includes(i.statut)) throw erreurCrm(409,"Cette inscription est déjà en pause ou close.");
    modification = { statut:"en_pause" };
  } else if (verbe === "reprendre") {
    if (i.statut !== "en_pause" || plans.get(i.plan)?.etat !== "actif") throw erreurCrm(409,"Inscription ou plan indisponible pour la reprise.");
    modification = { statut:"en_cours" };
  } else if (verbe === "controler") {
    const controle = { ...i.controle,[d.cle]:{ fait:d.fait,par:u.email,le:maintenant().toISOString() } };
    return stock.modifier("plan_inscriptions",i.id,i.version,{ controle },u,"plans.controler");
  } else modification = await cloture(req,i,d.motif_sortie,{ frein:d.frein,note:d.note });
  return stock.avancerInscription(i.id,i.rang,null,modification,u,"plans."+verbe);
}

async function transferer({ stock,u },d) {
  if (d.de === d.vers || !(await equipeActive(stock)).some(m => peutAgir(m) && m.email === d.vers))
    throw erreurCrm(400,"Choisissez une autre personne active.");
  const lignes = await lireActives(stock,{ assigne_email:"eq."+d.de,...(d.plan && { plan:"eq."+d.plan }) });
  const lot = lignes.slice(0,50);
  const ouvertes = lot.length ? await actionsPlans(stock,{ statut:"eq.a_faire",inscription_id:"in.("+lot.map(i => i.id).join(",")+")" }) : [];
  for (let n=0;n<lot.length;n+=10) await Promise.all(lot.slice(n,n+10).map(i =>
    stock.avancerInscription(i.id,i.rang,null,{ assigne_email:d.vers },u,"plans.transferer")));
  return { inscriptions:lot.length,activites:ouvertes.length,restantes:lignes.length-lot.length };
}

function wilson(lignes) {
  const n = lignes.length;
  if (!n) return null;
  const taux = lignes.filter(i => i.statut === "reussi").length/n, z = 1.645;
  const centre = (taux+z*z/(2*n))/(1+z*z/n);
  const rayon = z*Math.sqrt(taux*(1-taux)/n+z*z/(4*n*n))/(1+z*z/n);
  return { nombre:n,taux,bas:centre-rayon,haut:centre+rayon };
}

function mesure(closes,modeles) {
  const suivies = closes.filter(i => !i.temoin), traitees = suivies.filter(contactee), temoins = closes.filter(i => i.temoin);
  const reussies = traitees.filter(i => i.statut === "reussi");
  const comparables = traitees.filter(i => i.attendu != null);
  const observees = reussies.length, sans_comparaison = traitees.length-comparables.length;
  const attendu = comparables.length && !sans_comparaison ? somme(comparables,i => i.attendu) : null;
  const ecart = attendu == null ? null : observees-attendu;
  const marge = attendu == null ? null : 1.645*Math.sqrt(somme(comparables,i => i.attendu*(1-i.attendu)));
  const sans_contact = suivies.length-traitees.length;
  const a = wilson(suivies), b = wilson(temoins);
  let comparaison = null;
  if (a && b) {
    const difference = a.taux-b.taux;
    const bas = difference-Math.hypot(a.taux-a.bas,b.haut-b.taux);
    const haut = difference+Math.hypot(a.haut-a.taux,b.taux-b.bas);
    comparaison = { traitees:a,temoins:b,difference,bas,haut,indicatif:b.nombre<20,
      non_concluant:(bas<=0 && haut>=0) || (sans_contact>0 && sans_contact>=suivies.length/10) };
  }
  const gainMedian = i => {
    if (i.resultat?.gain_median != null) return i.resultat.gain_median;
    const t = tranche(modeles,"gains",i.plan,i.motif,i.score);
    return t?.source === "modele" ? t.gain ?? t.gain_median : null;
  };
  return { nombre:traitees.length,sans_contact,observees,attendu,ecart,fourchette:marge,sans_comparaison,comparaison,
    taux_net:ecart == null ? null : ecart/traitees.length,hypothese:traitees.length<30,
    reconquete_ca_preserve:attendu != null && traitees.every(i => i.plan === "reconquete" && i.reference != null)
      ? somme(reussies,i => i.reference)-somme(traitees,i => i.attendu*i.reference) : null,
    developpement_gain:attendu != null && traitees.every(i => i.plan === "developpement" && gainMedian(i) != null)
      ? somme(reussies,i => i.resultat?.gain)-somme(traitees,i => i.attendu*gainMedian(i)) : null };
}

function gestes(closes,actions,modeles) {
  const ids = par(closes,"id"), premiers = new Map(), canaux = {};
  for (const a of actions) {
    if (!ids.has(a.inscription_id) || a.statut !== "fait" || !a.canal) continue;
    const groupe = canaux[a.canal] ??= { nombre:0,aboutis:0 };
    groupe.nombre++;
    if (a.resultat_code !== "non_joint") groupe.aboutis++;
    const ancien = premiers.get(a.inscription_id);
    if (!ancien || ancien.rang_plan > a.rang_plan) premiers.set(a.inscription_id,a);
  }
  for (const g of Object.values(canaux)) {
    g.taux = g.aboutis/g.nombre;
    g.hypothese = g.nombre<30;
  }
  const premier_contact = {};
  for (const resultat of ["joint","non_joint"]) premier_contact[resultat] = mesure(closes.filter(i => {
    const a = premiers.get(i.id);
    return a && (a.resultat_code === "non_joint" || /^\d{4}-\d{2}-\d{2} — Non joint$/m.test(a.resultat) ? "non_joint" : "joint") === resultat;
  }),modeles);
  return { premier_contact,canaux };
}

function replis(p,etat) {
  const offres = Object.values(p.etapes).flat().filter(e => e.nature === "offre");
  const whatsapp = offres.some(e => e.type === "whatsapp") && !etat.canaux.find(c => c.code === "whatsapp")?.pret;
  const email = offres.some(e => e.type === "email") && !etat.email.ouvert;
  return [
    whatsapp && { de:"whatsapp",vers:etat.email.ouvert ? "email" : "appel",raison:"whatsapp_non_pret" },
    email && { de:"email",vers:"appel",raison:"verrou_ferme" },
  ].filter(Boolean);
}

async function lectureGlobale(req,plans) {
  const { stock,maintenant } = req;
  const liste = req.verbe === "lister";
  const colonnes = "id,version,plan,compte_id,motif,statut,temoin,rang,assigne_email,enjeu,entree,sortie,motif_sortie,attendu,resultat";
  const [comptes,scores,equipe,inscriptions,actions,modeles] = await Promise.all([
    stock.toutes("comptes",{ select:"id,nom,inscrit_le,tournee,archive,statut,odoo_id" }),
    stock.toutes("scores",{ order:"compte_id.asc",select:"compte_id,exclusion,joignable,motif_conseille,date_calcul,anciennete,demarrage" }),
    equipeActive(stock),stock.toutes("plan_inscriptions",{select:colonnes+",sequence"+(liste ? "" : ",controle,reference,score")}),
    actionsPlans(stock,{ statut:"in.(a_faire,fait)" }),modeleActif(stock),
  ]);
  return { plans,comptes:par(comptes,"id"),scores:par(scores,"compte_id"),equipe,inscriptions,actions,modeles,
    aujourdhui:jourParis(maintenant()) };
}

function phrasePlan(p,apercu,mois) {
  const s = n => n > 1 ? "s" : "";
  if (p.etat !== "preparation") {
    const debut = mois.observees+" retour"+s(mois.observees)+" ce mois-ci";
    if (mois.attendu == null) return debut+(p.modele === "libre" ? " · résultat brut, sans comparaison." : " · sans point de comparaison.");
    const n = Math.round(mois.attendu);
    return debut+" ; environ "+n+(n > 1 ? " se seraient produits" : " se serait produit")+" sans action.";
  }
  if (!apercu) return "Le calcul n'a pas encore tourné.";
  const total = volet => somme(VOLETS[p.modele][volet],m => apercu.pharmacies[m]);
  const n = somme(Object.values(apercu.pharmacies),x => x);
  let texte = n+" pharmacie"+s(n)+" à contacter";
  if (p.modele === "reconquete") {
    const a = total("a_retenir"), b = total("perdues");
    texte = a+" pharmacie"+s(a)+" à retenir et "+b+" perdue"+s(b)+" à rappeler";
  } else if (p.modele === "lancement") {
    const a = total("comptes_ouverts"), b = total("premiers_mois");
    texte = a+" compte"+s(a)+" ouvert"+s(a)+" et "+b+" pharmacie"+s(b)+" à accompagner les premiers mois";
  }
  const d = apercu.jours_pour_ecouler;
  return texte+(!d ? "." : " ; toutes les étapes demandent "+d+" jour"+s(d)+" ouvré"+s(d)+" à la répartition réglée, autres plans actifs compris.");
}

async function synthese(req,plans) {
  const { stock,deps } = req;
  const canaux = await canauxDe(deps);
  const [ctx,passage,etat] = await Promise.all([lectureGlobale(req,plans),
    premiere(stock,"moteur_passages",{ mode:"eq.nuit",statut:"eq.termine",order:"debut.desc",select:"bilan" }),
    canaux.etatCanaux(req)]);
  const bilan = passage?.bilan, jour = ctx.aujourdhui;
  const dates = Array.from({ length:10 },(_,n) => ajouterJoursOuvres(prochainOuvre(jour),n));
  const charge = ctx.equipe.map(m => {
    const jours = dates.map(jour => ({ jour,prevues:0,faites:0 }));
    const agenda = par(jours,"jour");
    for (const a of ctx.actions) if (a.assigne_email === m.email && a.echeance && a.statut !== "annule") {
      const j = agenda.get(jourParis(a.echeance));
      if (j) j[a.statut === "fait" ? "faites" : "prevues"]++;
    }
    return { ...champs(m,"email nom_affiche capacite_jour"),jours,
      a_replanifier:ctx.actions.filter(a => a.assigne_email === m.email && enRetard(a,jour)).length };
  });
  const joignables = { email:0,whatsapp:0,push:0,site:0 };
  for (const s of ctx.scores.values()) if (!s.exclusion)
    for (const cle of Object.keys(joignables)) if (s.joignable?.[cle]) joignables[cle]++;
  const liste = [], apercus = bilan?.plans?.apercu ?? {};
  const capacites = new Map(ctx.equipe.map(m => [m.email,m.capacite_jour]));
  const charges = chargesPlans([...plans.values()],ctx.equipe,ctx.inscriptions,ctx.actions,apercus);
  for (const p of plans.values()) {
    const lignes = ctx.inscriptions.filter(i => i.plan === p.code && (active(i) || i.sortie > ajouter(jour,-90)));
    const closes = lignes.filter(i => !active(i)), cours = lignes.filter(active);
    const file = cours.filter(i => i.statut === "en_attente" && !i.temoin && i.rang < i.sequence.length);
    const { etapes,jours_pour_ecouler } = charges.get(p.code);
    const effectifs = {}, par_motif = {}, manques = [];
    const temoins = cours.filter(i => i.temoin).length;
    const enjeu = somme(cours.filter(i => !i.temoin && i.statut === "en_cours"),i => i.enjeu);
    for (const i of lignes) {
      if (i.temoin) continue;
      const groupe = effectifs[i.motif] ??= {};
      groupe[i.statut] = (groupe[i.statut] ?? 0)+1;
      if (active(i) && p.modele === "lancement") {
        const c = ctx.comptes.get(i.compte_id);
        for (const blocage of blocages(i,c,ctx.scores.get(i.compte_id) ?? {}))
          manques.push({ compte_id:c.id,compte_nom:c.nom,inscription_id:i.id,...blocage });
      }
    }
    for (const motif of Object.keys(p.etapes)) par_motif[motif] = mesure(closes.filter(i => i.motif === motif),ctx.modeles);
    const mois = mesure(closes.filter(i => i.sortie.slice(0,7) === jour.slice(0,7)),ctx.modeles);
    const apercu = apercus[p.code] ? { ...apercus[p.code],jours_pour_ecouler,
      charge:(apercus[p.code].charge ?? []).map(c => ({ ...c,par_jour:capacites.get(c.email) ?? null })) } : null;
    const phrase = phrasePlan(p,apercu,mois);
    liste.push({ ...champs(p,"code nom modele etat version responsable_email"),
      volets:Object.entries(VOLETS[p.modele] ?? {}).map(([code,motifs]) => ({ code,motifs })),
      effectifs,temoins,enjeu,apercu,file:file.length,etapes_restantes:etapes,jours_pour_ecouler,blocages:manques,replis:replis(p,etat),phrase,
      ...mois,par_motif,mesure:mesure(closes,ctx.modeles),gestes:gestes(closes.filter(i => !i.temoin && contactee(i)),ctx.actions,ctx.modeles) });
  }
  return { plans:liste,charge,joignables,exclues:bilan?.effectifs?.exclusion ?? {} };
}

async function aTrier(stock,ctx) {
  const seuil = ajouter(ctx.aujourdhui,-1096);
  const faites = await stock.toutes("activites",{ select:"compte_id,realise_at",statut:"eq.fait",realise_at:"gte."+seuil });
  const limite = (Number(ctx.aujourdhui.slice(0,4))-3)+ctx.aujourdhui.slice(4);
  const recentes = new Set(faites.filter(a => jourParis(a.realise_at)>limite).map(a => a.compte_id));
  const enCours = par(ctx.inscriptions.filter(active),"compte_id");
  const lignes = [];
  for (const [id,s] of ctx.scores) {
    const c = ctx.comptes.get(id);
    if (!c || c.archive || s.exclusion || s.motif_conseille !== "a_trier" || enCours.has(id)) continue;
    lignes.push({ ...champs({},"id version plan statut rang etapes_total etape_titre activite_id echeance assigne_email enjeu sortie motif_sortie priorite date_estimee attendu"),
      compte_id:id,compte_nom:c.nom,motif:"a_trier",temoin:false,entree:c.inscrit_le,
      a_archiver:!!c.inscrit_le && c.inscrit_le <= limite && s.anciennete == null && !recentes.has(id) });
  }
  return lignes;
}

async function lister(req,plans,f) {
  const ctx = await lectureGlobale(req,plans);
  const { page,limite } = f;
  let lignes;
  if (f.volet === "a_trier") lignes = await aTrier(req.stock,ctx);
  else {
    const equipe = par(ctx.equipe,"email"), dates = new Map();
    const reservations = new Map();
    const charge = reserver(ctx.actions,ctx.equipe,ctx.aujourdhui,{ reservations });
    indexerActions(ctx,ctx.actions);
    const triees = ctx.inscriptions.sort(ordreFile(ctx));
    const curseurs = new Map();
    for (const i of triees) {
      if (plans.get(i.plan)?.etat !== "actif" || !active(i) || i.temoin || i.statut === "en_pause" || !i.sequence[i.rang]) continue;
      const adresse = i.assigne_email, capacite = equipe.get(adresse)?.capacite_jour;
      if (!capacite) continue;
      const agenda = charge.get(adresse) ?? new Map();
      charge.set(adresse,agenda);
      const suites = date => {
        for (const e of i.sequence.slice(i.rang+1)) {
          date = jourLibre(agenda,capacite,ajouterJoursOuvres(date,Math.max(1,e.delai)));
          occuper(agenda,date);
        }
      };
      const ouverte = ctx.ouvertes.get(i.id);
      if (ouverte) {
        if (ouverte.echeance) suites(reservations.get(ouverte.id) ?? jourParis(ouverte.echeance));
        continue;
      }
      let date = jourLibre(agenda,capacite,curseurs.get(adresse) ?? ctx.aujourdhui);
      curseurs.set(adresse,date);
      const s = ctx.scores.get(i.compte_id) ?? {}, e = i.sequence[i.rang];
      const debut = premiereFacture(ctx,ctx.comptes.get(i.compte_id),s);
      const theorique = echeanceEtape(i,i.rang,debut,ctx.faites.get(i.id));
      if (!theorique) continue;
      if (theorique > date) date = theorique;
      if (e.condition === "score_faible") {
        if (!debut) continue;
        const calcul = s.date_calcul ?? ctx.aujourdhui;
        if (jours(debut,calcul) < 21) {
          const disponible = prochainOuvre(ajouter(debut,calcul < ctx.aujourdhui ? 22 : 21));
          if (disponible <= ctx.aujourdhui) continue;
          if (disponible > date) date = disponible;
        } else if (!faible(ctx,s)) continue;
      }
      if (e.condition === "enjeu_visite" && !visitePrevue(plans.get(i.plan),i)) continue;
      if (i.resultat?.attente_jusqua > date) date = prochainOuvre(i.resultat.attente_jusqua);
      date = jourLibre(agenda,capacite,date);
      dates.set(i.id,date);
      occuper(agenda,date);
      suites(date);
    }
    lignes = triees.filter(i => ["plan","statut","motif","assigne_email"].every(k => !f[k] || i[k] === f[k])
      && (!f.volet || voletDe(plans.get(i.plan).modele,i.motif) === f.volet)).map(i => {
      const a = ctx.ouvertes.get(i.id);
      return { ...champs(i,"id version plan compte_id motif statut temoin rang assigne_email enjeu entree sortie motif_sortie attendu"),
        compte_nom:ctx.comptes.get(i.compte_id)?.nom,etapes_total:i.sequence.length,etape_titre:i.sequence[i.rang]?.titre ?? null,
        activite_id:a?.id ?? null,echeance:a?.echeance ?? null,priorite:priorite(ctx,i),date_estimee:dates.get(i.id) ?? null };
    });
  }
  return { lignes:lignes.slice((page-1)*limite,page*limite),total:lignes.length,page,limite };
}

export async function traiter(req) {
  const { stock,deps,verbe,b } = req;
  if (!Object.hasOwn(schemas,verbe)) throw erreurCrm(400,"Action inconnue.");
  const d = valider(z.strictObject(schemas[verbe]),b.donnees ?? {});
  const f = valider(verbe === "lister" ? filtres : z.strictObject({}),b.filtres ?? {});
  if (!await stock.schemaLot()) {
    if (["action","synthese","lister","lire"].includes(verbe)) return { donnees:{ schema:false } };
    throw erreurCrm(409,"Ce plan nécessite la mise à jour du CRM.");
  }
  if (verbe === "action") return { donnees:await panneau(req) };
  if (verbe === "replanifier") return { donnees:await replanifier(req,d) };
  if (verbe === "transferer") return { donnees:await transferer(req,d) };
  const plans = await catalogue(deps,await stock.toutes("plans"));
  const p = plans.get(d.code);
  if (d.code && !p) throw erreurCrm(404,"Plan introuvable.");
  switch (verbe) {
    case "lire": return { donnees:{ plan:p } };
    case "synthese": return { donnees:await synthese(req,plans) };
    case "lister": return { donnees:await lister(req,plans,f) };
    case "inscrire": return { donnees:await inscrire(req,d,p) };
    case "enregistrer": case "demarrer": case "mettre_en_pause": case "dupliquer":
      return { donnees:await ecrirePlan(req,d,p,plans) };
    default: return { donnees:await modifierInscription(req,d,plans) };
  }
}
