import { creerCacheCrm } from "./_crm-cache.js";
import { creerStockCrm, erreurCrm } from "./_crm-stock.js";
import { adressesProches } from "./_crm-annuaire.js";
import { ACTEUR_SYSTEME, REGLAGES_PLAN_DEFAUT } from "./_crm-regles.js";
import { jourParis, joursOuvresEntre } from "./_crm-calendrier.js";
import { jourIndex, dateDe, classerLigne, construireSeries, gardeEntrees, CA, J } from "./_crm-ml.js";
import { odoo } from "./_odoo-rpc.js";
import { lireFactures, lancerMoteur, alerterAdmins } from "./crm-indicateurs-background.js";

const jour = (date, n) => dateDe(jourIndex(date) + n);
function mois(date, n) {
  const [a, m, j] = date.split("-").map(Number);
  const premier = new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 10);
  return jour(premier, Math.min(j, new Date(Date.UTC(a, m + n, 0)).getUTCDate()) - 1);
}
const ok = donnees => ({ statut: 200, donnees });
const indisponible = () => ({ statut: 503, donnees: { error: "Calcul indisponible." } });
class ErreurEtape extends Error {}
const echec = code => { throw new ErreurEtape(code); };
const verifierEcriture = r => { if (!r) echec("blobs_indisponible"); };
const index = (lignes, cle) => new Map(lignes.map(l => [l[cle], l]));
const nombres = objet => Object.fromEntries(Object.entries(objet).filter(([, v]) => Number.isFinite(v)));
const signaler = (bilan, code) => {
  if (!bilan.signalements.includes(code)) bilan.signalements.push(code);
};

function suivi(maintenant, budgetMs = 720000) {
  const depart = maintenant().getTime(), debut = Date.now();
  const ecoule = () => Math.max(Date.now() - debut, maintenant().getTime() - depart);
  const budget = {
    restant: () => budgetMs - ecoule(),
    verifier: () => { if (ecoule() >= budgetMs) echec("delai_depasse"); },
  };
  const bilan = { etapes: [], signalements: [], memoire_mo: 0 };
  const passage = { bilan, budget, relancer: () => ecoule() >= 540000, erreur: null, arret: false };
  passage.etape = async (etape, code, travail, fatal = true) => {
    const debut = ecoule();
    const ligne = { etape, statut: "saute", code: null, duree_ms: 0, compteurs: {} };
    bilan.etapes.push(ligne);
    try {
      if (passage.arret || !travail) return;
      budget.verifier();
      ligne.compteurs = await travail() ?? {};
      budget.verifier();
      ligne.statut = "ok";
    } catch (e) {
      ligne.statut = "echec";
      ligne.code = e instanceof ErreurEtape ? e.message : code;
      if (budget.restant() <= 0) ligne.code = "delai_depasse";
      if (ligne.code === "delai_depasse") passage.arret = true;
      if (fatal || passage.arret) passage.erreur ??= ligne.code;
    } finally {
      ligne.duree_ms = ecoule() - debut;
      bilan.memoire_mo = Math.max(bilan.memoire_mo, Math.ceil(process.memoryUsage().rss / 1048576));
      if (bilan.memoire_mo > 800) signaler(bilan, "memoire");
    }
  };
  return passage;
}

export function creerMoteur(deps = {}) {
  const maintenant = deps.maintenant ?? (() => new Date());
  const stock = creerStockCrm({ ...deps, invalidationCache: false });
  async function executer(corps) {
    const { mode, si_absent } = corps;
    const aujourdhui = jourParis(maintenant()), veille = jour(aujourdhui, -1);
    const suiviPassage = suivi(maintenant, deps.budgetMs);
    const { bilan, budget } = suiviPassage;
    if (!await stock.schemaLot()) return ok({ schema: false });
    if (si_absent && (await stock.requete("moteur_passages", {
      mode: "eq.nuit", statut: "eq.termine", date_calcul: "eq." + veille, select: "id", limit: 1,
    })).lignes.length) return ok({ deja: true });
    const passage = await stock.commencerMoteur(mode, veille);
    if (!passage) return ok({ en_cours: true });
    const ctx = { date: veille, aujourdhui, maintenant, passage, stock, deps, budget, bilan };
    let suite;
    try {
      if (mode === "nuit") suite = await nuit(ctx, corps, suiviPassage);
      else if (mode === "reprise") suite = await reprise(ctx, corps, suiviPassage);
      else suite = await envoi(ctx, corps, suiviPassage);
    } catch (e) {
      suiviPassage.erreur ??= e instanceof ErreurEtape ? e.message : "blobs_indisponible";
    }
    if (mode === "nuit") await creerCacheCrm(deps).invalider();
    if (budget.restant() <= 0) {
      suiviPassage.erreur ??= "delai_depasse";
      delete bilan.a_suivre;
      suite = null;
    }
    const erreur_code = suiviPassage.erreur, statut = erreur_code ? "echec" : "termine";
    if (!await stock.cloreMoteur(passage.id, { statut, bilan, erreur_code })) return indisponible();
    if (si_absent && erreur_code) {
      try { await alerterAdmins(deps); } catch { /* Notification facultative. */ }
    }
    if (suite) {
      try { await lancerMoteur(suite, deps); } catch { return indisponible(); }
    }
    return erreur_code ? indisponible() : ok({ termine: true });
  }
  return { nuit: executer, reprise: executer, envoi: executer };
}

async function magasin(deps) {
  const module = deps.modules?.series ?? await import("./_crm-series.js");
  return module.creerSeriesCrm(deps);
}

async function envoi({ stock, deps, maintenant, budget, bilan }, { message, saut = 0 }, suivi) {
  let suite;
  await suivi.etape("envoi", "envoi", async () => {
    const canaux = deps.modules?.canaux ?? await import("./_crm-canaux.js");
    const r = await canaux.envoyerEmails({ message }, { stock, deps, maintenant, budget });
    if (r.restants && !r.arret && suivi.relancer()) {
      if (!r.envoyes || saut >= 20) echec("envoi");
      suite = { mode: "envoi", message, saut: saut + 1 };
    }
    const compteurs = nombres(r);
    if (["plafond_jour", "hors_fenetre", "quota_jour", "quota_mois", "verrou_ferme", "suspendu"].includes(r.arret))
      compteurs.arret = r.arret;
    return compteurs;
  });
  if (!suivi.erreur && suite) {
    bilan.a_suivre = true;
    return suite;
  }
}

async function reprise({ stock, deps, maintenant, budget, date, aujourdhui, bilan }, { saut = 0, tout_refaire }, suivi) {
  budget.verifier();
  const series = await magasin(deps);
  await series.manifeste();
  const etat = (!tout_refaire && await series.lireEtat("reprise")) || {
    ancre: date, total: 13, fenetres_faites: [], terminee: false, lancee_le: null, tentatives: 0, derniere_avancee: null,
  };
  const sauver = async () => verifierEcriture(await series.ecrireEtat("reprise", etat));
  etat.sauts = saut;
  if (etat.lancee_le !== aujourdhui) {
    etat.tentatives = etat.lancee_le === jour(aujourdhui, -1) ? etat.tentatives + 1 : 1;
    etat.lancee_le = aujourdhui;
  }
  await sauver();
  let connus;
  try { connus = new Set((await stock.toutes("comptes", { select: "odoo_id", odoo_id: "not.is.null" })).map(c => c.odoo_id)); }
  catch { echec("base_indisponible"); }
  let avance = false;
  for (let k = 0; k < 13; k++) {
    if (etat.fenetres_faites.includes(k)) continue;
    budget.verifier();
    if (suivi.relancer()) {
      if (!avance || saut >= 20) echec("delai_depasse");
      bilan.a_suivre = true;
      return { mode: "reprise", saut: saut + 1 };
    }
    const debut = jour(etat.ancre, -60 * (k + 1) - 4), fin = jour(etat.ancre, -60 * k);
    await suivi.etape("fenetre", "blobs_indisponible", async () => {
      let donnees;
      try {
        donnees = await lireFactures({ debut, fin, tentatives: 2, ex: deps.odoo ?? odoo, verifierDelai: budget.verifier });
      } catch { budget.verifier(); echec("odoo_indisponible"); }
      const officines = await series.lireOfficines(), effaces = new Set(Object.keys(await series.lireEffacements()).map(Number));
      const fenetre = series.lignesDepuisNuit(donnees, { connus, officines, effaces });
      verifierEcriture((await series.enregistrerFenetre(fenetre, { debut, fin })).ok);
      etat.fenetres_faites.push(k);
      etat.derniere_avancee = maintenant().toISOString();
      etat.tentatives = 0;
      etat.terminee = etat.fenetres_faites.length === 13;
      await sauver();
      avance = true;
      return { k, debut, fin, lignes: fenetre.lignes.length };
    });
    if (suivi.erreur) return;
    if (!etat.terminee && deps.pauseRepriseMs !== 0) await new Promise(resolve => setTimeout(resolve, deps.pauseRepriseMs ?? 1000));
  }
  if (!etat.terminee) { etat.terminee = true; await sauver(); }
  return { mode: "nuit", apres_reprise: true };
}

async function contexte(ctx) {
  const { stock, deps } = ctx;
  const contenus = deps.modules?.contenus ?? await import("./_crm-contenus.js");
  const [reglages, equipe, comptes, plans, inscriptions, oppositions, scores] = await Promise.all([
    stock.reglagesMoteur(),
    stock.toutes("equipe", { actif: "eq.true", select: "email,nom_affiche,role,territoires,capacite_jour" }),
    stock.toutes("comptes"),
    stock.toutes("plans"),
    stock.toutes("plan_inscriptions", { statut: "in.(en_attente,en_cours,en_pause)" }),
    stock.toutes("oppositions", { leve_le: "is.null" }),
    stock.toutes("scores", { order: "compte_id.asc" }),
  ]);
  ctx.reglages = reglages.moteur;
  ctx.etat.suspendu = ctx.reglages.suspendu;
  ctx.equipe = equipe.map(m => ({ ...m, capacite_jour: m.capacite_jour ?? null }));
  ctx.inscriptions = inscriptions;
  ctx.oppositions = oppositions;
  ctx.scoresPrecedents = index(scores, "compte_id");
  const parCode = index(plans, "code");
  const defauts = contenus.PLANS_DEFAUT;
  ctx.plans = [...new Set([...Object.keys(defauts), ...parCode.keys()])].map(code => {
    const p = parCode.get(code), modele = p?.modele ?? defauts[code].modele;
    return { code, modele, etat: p?.etat ?? "preparation", responsable_email: p?.responsable_email ?? null,
      etapes: p?.etapes ?? defauts[code].etapes, reglages: { ...REGLAGES_PLAN_DEFAUT[modele], ...p?.reglages }, version: p?.version ?? null };
  });
  return { comptes, version: reglages.version };
}

function relier(ctx, comptes, module) {
  ctx.comptes = index(comptes.filter(c => !c.archive), "id");
  const ids = new Map([...ctx.comptes.values()].filter(c => c.odoo_id).map(c => [c.odoo_id, c.id]));
  const fusion = new Map([...module.tableFusion(index(comptes, "id"))].filter(([, principal]) => ids.has(principal)));
  ctx.parOdoo = new Map(ids);
  for (const [id, principal] of fusion) ctx.parOdoo.set(id, ids.get(principal));
  ctx.lireLignes = async options => {
    const lignes = await ctx.series.lireLignes(options);
    return lignes.map(([j, id, ...reste]) => [j, fusion.get(id) ?? id, ...reste]);
  };
}

async function fiches(ctx, module, comptes, dernier) {
  const { series, deps, budget, aujourdhui } = ctx;
  let precedent;
  try { precedent = await series.lireOfficines(); }
  catch { echec("blobs_indisponible"); }
  const connus = new Set(comptes.map(c => c.odoo_id).filter(Boolean));
  const r = await module.lireFiches({ ex: deps.odoo ?? odoo, connus, verifierDelai: budget.verifier });
  if (!r.ok) echec(r.code === "odoo_douteux" ? r.code : "odoo_indisponible");
  if (!r.lues || r.lues < 0.9 * (dernier?.fiches_lues ?? 0)) echec("odoo_douteux");
  if (r.commerciaux === false) {
    const anciens = index(comptes, "odoo_id");
    for (const f of r.fiches) f.commercial_odoo_email = anciens.get(f.odoo_id)?.commercial_odoo_email ?? null;
  }
  const rendues = index(r.fiches, "odoo_id");
  const aClasser = [...ctx.comptes.values(), ...r.fiches.filter(f => !connus.has(f.odoo_id) &&
    (/^2\d{6}$/.test(f.cip) || precedent[f.odoo_id]))];
  const classement = module.classerFiches(r.fiches, { comptes: aClasser, precedent, aujourdhui });
  const constats = {}, sauvegarde = [], compteurs = { lues: r.lues, eligibles: 0, bloquees: 0 };
  ctx.fiches = new Map();
  for (const [id, c] of classement) {
    const f = rendues.get(id);
    const sans_cip_depuis = c.etat === "bloquee" ? c.depuis : null;
    constats[id] = { sans_cip_depuis, absente_depuis: f ? null : c.depuis };
    if (/^2\d{6}$/.test(f?.cip)) constats[id].cip = f.cip;
    if (c.etat === "eligible") compteurs.eligibles++;
    if (c.etat === "bloquee") compteurs.bloquees++;
    ctx.fiches.set(id, { ...c, inscrit_le: f?.inscrit_le ?? null, tournee: f?.tournee ?? null,
      departement: f?.departement ?? null, commercial_odoo_email: f?.commercial_odoo_email ?? null,
      mobile: f?.mobile ?? null, premiere_facture: f?.premiere_facture ?? null });
    if (f && (connus.has(id) || module.inscriteACreer(ctx.fiches.get(id), aujourdhui))) {
      const { odoo_id, nom, cip, adresse, code_postal, ville, departement, telephone, mobile, inscrit_le, tournee, commercial_odoo_email } = f;
      sauvegarde.push({ odoo_id, nom, cip, adresse, code_postal, ville, departement, telephone, mobile, inscrit_le,
        tournee, commercial_odoo_email, sans_cip_depuis });
    }
  }
  ctx.etat.fichesOk = true;
  return { compteurs, constats, sauvegarde };
}

function* classerLignes(lignes, ctx) {
  for (const [j, odooId, produit, quantite, montant] of lignes) {
    const id = ctx.parOdoo.get(odooId);
    if (!id) continue;
    const p = ctx.produits.get(produit);
    const classe = classerLigne({ nom: p?.nom, prixUnitaire: quantite ? Math.abs(montant / quantite) : 0, tva21: p?.tva === 2.1 });
    yield { id, produit, date: dateDe(j), quantite, montant, classe };
  }
}

async function lecture(ctx, dernier) {
  const { date, series, aujourdhui, etat, bilan, achats, seriesParCompte } = ctx;
  etat.seriesEnRetard = joursOuvresEntre(jour(date, 1), aujourdhui) > 5;
  if (etat.seriesEnRetard) signaler(bilan, "series_en_retard");
  for (const [id, p] of Object.entries(await series.lireProduits())) ctx.produits.set(Number(id), p);
  const premier = date.slice(0, 7) + "-01", fin = jourIndex(date), recents = [];
  let lignes_veille = 0, facturees_30j = 0;
  for (let n = -25; n <= 0; n++) {
    ctx.budget.verifier();
    const depuis = mois(premier, n), jusqua = n ? jour(mois(premier, n + 1), -1) : date;
    const r = await series.lire({ depuis, jusqua });
    if (!r.complet) echec("series_incompletes");
    for (const [j] of r.lignes) if (j > fin - 60) lignes_veille++;
    const donnees = construireSeries(classerLignes(r.lignes, ctx));
    for (const [id, jours] of donnees.series) {
      if (!seriesParCompte.has(id)) seriesParCompte.set(id, []);
      seriesParCompte.get(id).push(...jours);
    }
    if (n < -5) continue;
    recents.push(depuis.slice(0, 7));
    for (const [id, detail] of donnees.achats) {
      if (!achats.has(id)) achats.set(id, new Map());
      for (const [m, quantites] of detail) achats.get(id).set(m, quantites);
    }
  }
  for (const jours of seriesParCompte.values()) if (jours.some(v => v[J] > fin - 30 && v[CA] > 0)) facturees_30j++;
  const paniers = {};
  for (const [id, detail] of achats) {
    const produits = new Set();
    for (const quantites of detail.values()) for (const [p, q] of quantites) if (q > 0) produits.add(p);
    paniers[ctx.comptes.get(id).odoo_id] = [...produits];
  }
  verifierEcriture(await series.ecrirePaniers({ maj: ctx.maintenant().toISOString(), mois: recents, paniers }));
  etat.seriesCompletes = true;
  // Avant l'étape modeles : une nuit anormale ne doit ni remplacer ni figer un calcul.
  // Après trois nuits coupées, une panne devient la référence : les volumes ne sont tenus pour vérifiés que trente jours
  // après la dernière coupure.
  etat.volumesVerifies = dernier?.lignes_veille > 0 && !(dernier.derniere_coupure > jour(aujourdhui, -30));
  if (dernier && (dernier.facturees_30j > 0 && Math.abs(facturees_30j - dernier.facturees_30j) * 5 > dernier.facturees_30j ||
    lignes_veille * 2 < dernier.lignes_veille)) {
    etat.coupeCircuit = true;
    signaler(bilan, "coupe_circuit");
  }
  return { facturees_30j, lignes_veille };
}

async function modeles(ctx, version, forcer) {
  const { stock, series, deps, aujourdhui } = ctx;
  const actifs = index(await stock.toutes("modeles", { actif: "eq.true" }), "nom");
  const fichiers = new Map();
  for (const m of actifs.values()) {
    let fichier = null;
    for (let essai = 0; essai < 3; essai++) {
      ctx.budget.verifier();
      try { fichier = await series.lireModele(m.nom); break; }
      catch { /* Les autres modèles restent utilisables. */ }
    }
    fichiers.set(m.nom, fichier);
    const valide = fichier && fichier.empreinte === m.empreinte;
    ctx.modeles[m.nom] = { parametres: valide ? fichier.parametres : null, fiable: !!valide && m.fiable,
      entraine_le: m.entraine_le, mesures: m.mesures };
  }
  if (!ctx.reglages.service_le) {
    const r = await stock.ecrireReglagesMoteur(version, "service_le", aujourdhui, ACTEUR_SYSTEME, "comptes.fiche");
    ctx.reglages = r.moteur;
  }
  const module = deps.modules?.scores ?? await import("./_crm-scores.js");
  const copie = { ...ctx, entrainer: !!forcer, modeles: { ...ctx.modeles },
    series: { ...series, lireModele: nom => fichiers.has(nom) ? fichiers.get(nom) : series.lireModele(nom) } };
  const { modeles } = await module.entrainerModeles(copie);
  ctx.modeles = copie.modeles;
  return { actives: modeles.length };
}

function ecarterJumelles(ctx, lignes) {
  const facturees = [...ctx.comptes.values()].filter(c => c.odoo_id && !c.fusion_vers &&
    (ctx.fiches.get(c.odoo_id)?.premiere_facture || ctx.seriesParCompte.get(c.id)?.some(j => j[CA] > 0)));
  for (const score of lignes) {
    if (!/^(demarrage$|a_consolider$|inscrite_)/.test(score.motif_conseille)) continue;
    const compte = ctx.comptes.get(score.compte_id);
    if (!compte || !facturees.some(c => c.id !== compte.id &&
      (c.cip && c.cip === compte.cip || adressesProches(c, compte)))) continue;
    score.raisons = [...new Set(["Fiche jumelle possible", ...(score.raisons ?? [])])].slice(0, 4);
    score.plan_conseille = score.motif_conseille = null;
  }
}

async function scores(ctx) {
  const { deps, stock, bilan } = ctx;
  const module = deps.modules?.scores ?? await import("./_crm-scores.js");
  const canaux = deps.modules?.canaux ?? await import("./_crm-canaux.js");
  const r = await module.calculerScores(ctx);
  ecarterJumelles(ctx, r.scores);
  bilan.effectifs = r.effectifs;
  ctx.scores = index(r.scores, "compte_id");
  const joignables = await canaux.joignabilite(ctx);
  for (const s of r.scores) s.joignable = joignables.get(s.compte_id) ?? { email: 0, whatsapp: false, push: false, site: false };
  ctx.budget.verifier();
  const resultat = await stock.publierScores(ctx.passage.id, ctx.date, r.scores);
  for (const s of r.scores) s.date_calcul = ctx.date;
  ctx.etat.scoresPublies = true;
  return resultat;
}

async function historiqueAvantJour({ stock, aujourdhui }, dernier) {
  const entrees = [...(dernier?.entrees ?? [])];
  let refus_entrees = dernier?.refus_entrees ?? 0;
  if (dernier?.jour === aujourdhui) {
    entrees.pop();
    if (refus_entrees) {
      // Un passage en progression seule peut avoir remplacé le bilan du refus de ce matin.
      const refus = bilan => bilan?.signalements?.includes("entrees_en_masse");
      if (refus(dernier.bilan) || (await stock.toutes("moteur_passages", {
        mode: "eq.nuit", statut: "eq.termine", date_calcul: "eq." + jour(aujourdhui, -1), select: "bilan",
      })).some(p => refus(p.bilan))) refus_entrees--;
    }
  }
  return { entrees, refus_entrees };
}

async function plans(ctx, historiqueEntrees) {
  const { etat, bilan, deps, stock } = ctx;
  const progressionSeule = !etat.scoresPublies || etat.coupeCircuit || etat.suspendu;
  const confirmees = new Set(ctx.inscriptions.filter(i => {
    const fiche = ctx.fiches?.get(ctx.comptes.get(i.compte_id)?.odoo_id);
    return fiche?.confirme || ctx.scores.get(i.compte_id)?.exclusion === "hors_territoire";
  }).map(i => i.id));
  const masse = !progressionSeule && confirmees.size > 10;
  if (masse) signaler(bilan, "sorties_en_masse");
  const module = deps.modules?.plans ?? await import("./_crm-plans.js");
  const partis = new Set();
  let bloquer = false;
  function interdire(id, changement) {
    if (changement?.statut !== "sorti") return false;
    if (progressionSeule) return true;
    if (["bloquee", "ineligible"].includes(changement.motif_sortie)) return masse || !confirmees.has(id);
    if (bloquer && changement.motif_sortie === "conseil_change") return true;
    if (!bloquer || changement.motif_sortie !== "plan_prioritaire") return false;
    const inscription = ctx.inscriptions.find(i => i.id === id);
    return partis.has(ctx.scores.get(inscription?.compte_id)?.plan_conseille);
  }
  // F4 est découpée par plan. Compter la totalité avant le premier paquet si le seuil est atteignable.
  const actifs = new Set(ctx.plans.filter(p => p.etat === "actif").map(p => p.code));
  const candidats = [...ctx.scores.values()].filter(s => actifs.has(s.plan_conseille) && !s.exclusion);
  if (!progressionSeule && actifs.size) {
    for (const i of await stock.toutes("plan_inscriptions", { source: "eq.moteur", select: "plan" })) partis.add(i.plan);
  }
  const possible = [...partis].some(code => actifs.has(code));
  if (!progressionSeule && candidats.length > gardeEntrees(historiqueEntrees, candidats.length).plafond) {
    let total = 0;
    const simulation = {
      requete: (r, q, methode = "GET") => methode === "GET" ? stock.requete(r, q) : Promise.reject(new Error()),
      toutes: stock.toutes, lire: stock.lire,
      // Lectures seules que les modules réels (canaux, plans) appellent aussi pendant la simulation.
      schemaLot: stock.schemaLot, reglagesMoteur: stock.reglagesMoteur, configSite: stock.configSite, comptesSite: stock.comptesSite,
      rpc: async () => { throw new Error(); },
      creer: async () => { throw new Error(); },
      modifier: async (_, id, version, donnees) => ({ id, ...donnees, version: version + 1 }),
      entrerEnPlan: async lignes => { total += lignes.filter(i => partis.has(i.plan)).length; return []; },
      avancerInscription: async (id, rang, activite, changement) => {
        if (interdire(id, changement)) throw erreurCrm(409, "Sortie suspendue.");
        return { ...ctx.inscriptions.find(i => i.id === id), ...changement };
      },
    };
    const essai = await module.appliquerPlans({ ...ctx, historiqueEntrees, stock: simulation, inscriptions: structuredClone(ctx.inscriptions),
      bilan: structuredClone(bilan) });
    ctx.budget.verifier();
    // Les plans peuvent avoir retenu la vague avant même le premier appel à F4.
    bloquer = essai.signalements.includes("entrees_en_masse") || gardeEntrees(historiqueEntrees, total).refus;
    if (bloquer) signaler(bilan, "entrees_en_masse");
  }
  let comptees = 0;
  const garde = {
    ...stock,
    entrerEnPlan: async (lignes, ...args) => {
      const surveille = partis.has(lignes[0]?.plan);
      if (surveille && gardeEntrees(historiqueEntrees, lignes.length).refus) { bloquer = true; signaler(bilan, "entrees_en_masse"); }
      if (progressionSeule || bloquer && surveille) return [];
      const creees = await stock.entrerEnPlan(lignes, ...args);
      if (surveille) comptees += creees.length;
      return creees;
    },
    avancerInscription: async (id, rang, activite, changement, ...args) => {
      if (interdire(id, changement) || activite && etat.suspendu) throw erreurCrm(409, "Action suspendue.");
      return stock.avancerInscription(id, rang, activite, changement, ...args);
    },
  };
  const contextePlans = { ...ctx, historiqueEntrees, stock: garde };
  const r = await module.appliquerPlans(contextePlans);
  ctx.inscriptions = contextePlans.inscriptions;
  bilan.plans = { apercu: r.apercu, journal: r.journal };
  if (r.journal > 300) signaler(bilan, "journal_lourd");
  for (const code of r.signalements) if (["sans_responsable", "sorties_en_masse", "entrees_en_masse"].includes(code)) signaler(bilan, code);
  if (possible && !bilan.signalements.includes("entrees_en_masse")) ctx.entreesComptees = comptees;
  return nombres(r);
}

async function purger({ date, aujourdhui, series, stock, reglages }) {
  const { envois_mois, cibles_mois } = reglages.conservation;
  const purge = await series.purger({ avant: mois(date, -25).slice(0, 7) });
  const limite = duree => [mois(aujourdhui, -duree), jour(aujourdhui, -91)].sort()[0];
  const promotions = await stock.purgerPromotions(limite(envois_mois), limite(cibles_mois));
  const demandes = await series.lireEffacements();
  const ids = Object.keys(demandes).filter(k => !demandes[k].fait_le).map(Number);
  if (ids.length) {
    await series.effacerCompte(ids);
    verifierEcriture(await series.noterEffacement(ids, { fait: true }));
  }
  return { ...purge, ...promotions, effacements: ids.length };
}

async function nuit(ctx, corps, suivi) {
  const { deps, stock, aujourdhui, bilan } = ctx;
  const { etape } = suivi;
  Object.assign(bilan, { effectifs: {}, plans: { apercu: {}, journal: 0 } });
  const etat = { fichesOk: false, seriesCompletes: false, seriesEnRetard: false, scoresPublies: false,
    volumesVerifies: false, coupeCircuit: false, suspendu: false, repriseALancer: false };
  Object.assign(ctx, { etat, fiches: null, modeles: {}, scores: new Map(), produits: new Map(),
    seriesParCompte: new Map(), achats: new Map() });
  let precedent, dernier, base, module, lectureFiches, volumes, compteursPlans;
  await etape("series", "series_illisibles", async () => {
    ctx.series = await magasin(deps);
    const manifeste = await ctx.series.manifeste();
    precedent = await ctx.series.lireEtat("reprise");
    dernier = await ctx.series.lireEtat("moteur");
    if (manifeste?.dernier_jour_complet) ctx.date = manifeste.dernier_jour_complet;
    else if (precedent?.terminee) echec("series_illisibles");
    if (Object.values(manifeste?.mois ?? {}).some(m => m.octets > 3 * 1048576)) signaler(bilan, "mois_lourd");
    try {
      base = await contexte(ctx);
      module = deps.modules?.fiches ?? await import("./_crm-fiches.js");
      relier(ctx, base.comptes, module);
    } catch { echec("base_indisponible"); }
  });
  if (suivi.erreur) suivi.arret = true;
  await etape("reprise", "blobs_indisponible", () => {
    if (precedent?.terminee) return;
    if (precedent?.tentatives >= 3 && (!precedent.derniere_avancee ||
      jourParis(precedent.derniere_avancee) <= jour(aujourdhui, -3))) signaler(bilan, "reprise_bloquee");
    else if (!corps.apres_reprise && precedent?.lancee_le !== aujourdhui) etat.repriseALancer = true;
  });
  await etape("fiches", "odoo_indisponible", async () => {
    lectureFiches = await fiches(ctx, module, base.comptes, dernier);
    return lectureFiches.compteurs;
  });
  await etape("comptes", "base_indisponible", lectureFiches && (async () => {
    const creer = ctx.plans.some(p => p.code === "lancement" && p.etat === "actif");
    const r = await stock.enregistrerFiches(lectureFiches.sauvegarde, { creer });
    verifierEcriture(await ctx.series.enregistrerOfficines(lectureFiches.constats));
    if (r.crees || r.modifies) relier(ctx, await stock.toutes("comptes"), module);
    return r;
  }), false);
  await etape("lecture", "series_incompletes", precedent?.terminee && (async () => {
    volumes = await lecture(ctx, dernier);
    return volumes;
  }));
  const calcul = etat.fichesOk && etat.seriesCompletes && !etat.seriesEnRetard;
  await etape("modeles", "modele", calcul && (() => modeles(ctx, base.version, corps.entrainer)), false);
  await etape("scores", "base_indisponible", calcul && (() => scores(ctx)));
  let historique;
  await etape("plans", "base_indisponible", async () => {
    historique = await historiqueAvantJour(ctx, dernier);
    compteursPlans = await plans(ctx, historique);
    return compteursPlans;
  }, false);
  await etape("promotions", "base_indisponible", precedent?.terminee && (async () => {
    const promotions = deps.modules?.promotions ?? await import("./_crm-promotions.js");
    const canaux = deps.modules?.canaux ?? await import("./_crm-canaux.js");
    const mesures = await promotions.mesurerPromotions(ctx);
    return { ...nombres(mesures), ...nombres(await canaux.messagesDuJour(ctx)) };
  }), false);
  await etape("objectifs", "base_indisponible", precedent?.terminee && (async () => {
    const objectifs = deps.modules?.objectifs ?? await import("./_crm-objectifs.js");
    return nombres(await objectifs.mettreAJourObjectifs(ctx));
  }), false);
  await etape("cloture", "blobs_indisponible", () => purger(ctx));
  if (!suivi.erreur) {
    const recalcul = dernier?.jour === aujourdhui;
    const entrees = [...(dernier?.entrees ?? [])];
    const dejaCompte = recalcul ? entrees.pop() : null;
    const total = ctx.entreesComptees == null ? dejaCompte ?? null : (dejaCompte ?? 0) + ctx.entreesComptees;
    entrees.push(total);
    const refus_entrees = ctx.entreesComptees != null ? 0 : bilan.signalements.includes("entrees_en_masse")
      ? historique.refus_entrees + 1 : dernier?.refus_entrees ?? 0;
    const coupures = etat.coupeCircuit ? (dernier.coupures_de_suite ?? 0) + Number(!recalcul) : 0;
    const coupures_de_suite = coupures < 3 ? coupures : 0;
    const reference = etat.coupeCircuit && coupures < 3 ? dernier : volumes;
    const etatMoteur = { jour: aujourdhui, maj: ctx.maintenant().toISOString(), fiches_lues: lectureFiches.compteurs.lues,
      coupures_de_suite, derniere_coupure: etat.coupeCircuit ? aujourdhui : dernier?.derniere_coupure ?? null,
      facturees_30j: reference?.facturees_30j ?? dernier?.facturees_30j ?? 0,
      lignes_veille: reference?.lignes_veille ?? dernier?.lignes_veille ?? 0, entrees: entrees.slice(-30), refus_entrees, bilan };
    try { verifierEcriture(await ctx.series.ecrireEtat("moteur", etatMoteur)); }
    catch {
      suivi.erreur = "blobs_indisponible";
      Object.assign(bilan.etapes.at(-1), { statut: "echec", code: suivi.erreur });
    }
  }
  if (etat.repriseALancer && bilan.etapes.at(-1).statut === "ok" && suivi.erreur !== "blobs_indisponible")
    return { mode: "reprise" };
}
