import { z } from "zod";
import { erreurCrm } from "./_crm-stock.js";
import { ACTEUR_SYSTEME, chargesPlans, contactee, CODE, uuid, version, valider, voletDe, reglagesMoteurSchema } from "./_crm-regles.js";
import { jourParis, joursOuvresEntre, instantParis } from "./_crm-calendrier.js";
import { CA, COURANT, J, dateDe, jourIndex, mediane, classerLigne } from "./_crm-ml.js";
import { objectifDuMois } from "./_crm-objectif-mois.js";

const tete = ["ca_total", "reconquete_retenues", "lancement_premieres_commandes", "developpement_gain"];
const indicateurs = {
  __proto__: null,
  ca_total: ["Chiffre d'affaires", "eur"],
  ca_courant: ["Chiffre d'affaires courant", "eur"],
  pharmacies_actives: ["Pharmacies actives"],
  reconquete_retenues: ["Pharmacies retenues", null, "reconquete", "a_retenir"],
  reconquete_retours: ["Perdues revenues", null, "reconquete", "perdues"],
  reconquete_ca_preserve: ["Chiffre d'affaires préservé", "eur", "reconquete"],
  lancement_premieres_commandes: ["Premières commandes", null, "lancement", "comptes_ouverts"],
  lancement_installees: ["Pharmacies installées", null, "lancement", "demarrage"],
  developpement_gain: ["Gain du développement", "eur", "developpement"],
  actions_realisees: ["Actions réalisées"],
  whatsapp_joignables: ["Joignables par WhatsApp"],
};
const bases = ["reconquete", "lancement", "developpement"];
const somme = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0);
const arrondi = n => Math.round(n * 100) / 100;
const moyenne = l => l.length ? somme(l) / l.length : null;
function milieu(l) {
  const valeurs = l.filter(Number.isFinite);
  return valeurs.length ? mediane(valeurs) : null;
}
const indexer = (l, cle) => new Map(l.map(x => [x[cle], x]));
const debut = p => p + "-01";
const mois = (p, n) => {
  const d = new Date(debut(p));
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
const fin = p => dateDe(jourIndex(debut(mois(p, 1))) - 1);
const jours = (p, date) => ({
  passes: date ? joursOuvresEntre(debut(p), date < fin(p) ? date : fin(p)) : 0,
  total: joursOuvresEntre(debut(p), fin(p)),
});
const projection = (n, j) => j.passes && n != null ? arrondi(n / j.passes * j.total) : null;
const chargeModule = async deps => deps.modules?.plans ?? import("./_crm-plans.js");
const seriesCrm = async deps => (deps.modules?.series ?? await import("./_crm-series.js")).creerSeriesCrm(deps);
const nuit = async stock => (await stock.requete("moteur_passages", {
  mode: "eq.nuit", statut: "eq.termine", order: "debut.desc", select: "date_calcul,bilan", limit: 1,
})).lignes[0];
const equipeActive = stock => stock.toutes("equipe", { actif: "eq.true", select: "email,role,capacite_jour" });
const ouvert = i => !i.temoin && ["en_attente", "en_cours"].includes(i.statut);
const clos = i => !i.temoin && ["reussi", "sans_effet", "sorti"].includes(i.statut);
const reussi = i => i.statut === "reussi";
const concerne = (plan, motif, volet) => !volet || (volet === "demarrage" ? motif === volet : voletDe(plan, motif) === volet);
const nombreApercu = a => somme(Object.values(a?.pharmacies ?? {}));

async function lirePlans(stock, deps) {
  const [lignes, { PLANS_DEFAUT }] = await Promise.all([
    stock.toutes("plans"), deps.modules?.contenus ?? import("./_crm-contenus.js"),
  ]);
  const parCode = indexer(lignes, "code");
  return [...bases.map(code => {
    const p = parCode.get(code);
    return { code, etat: "preparation", ...p, etapes: { ...PLANS_DEFAUT[code]?.etapes, ...p?.etapes } };
  }), ...lignes.filter(p => !bases.includes(p.code))];
}

function gain(modeles, score, croissance) {
  const m = modeles.gains, t = m?.parametres;
  const parametres = Array.isArray(t) ? t : t?.table;
  const lignes = parametres?.length ? parametres : m?.mesures?.table;
  const source = lignes?.[0]?.source;
  if (!lignes?.length || (croissance?.source && croissance.source !== source)) return null;
  // _crm-scores.js:154,628-629. Une inscription ne conserve que la fréquence arrondie (l. 728).
  const valeur = source === "regle" ? croissance?.regle : score;
  let g;
  if (valeur != null) g = lignes.find(x => valeur < x.a) ?? lignes.at(-1);
  else if (source === "regle" && score != null) {
    const groupe = lignes.filter(x => x.frequence != null && Math.round(x.frequence * 10000) / 10000 === score);
    if (groupe.length === 1) g = groupe[0];
  }
  return g?.effectif === 0 ? null : g?.gain ?? g?.gain_median ?? null;
}

function cumuler(parc, p, id, total, courant) {
  if (!parc.has(p)) parc.set(p, new Map());
  const comptes = parc.get(p);
  const v = comptes.get(id) ?? [0, 0];
  v[0] += total;
  v[1] += courant;
  comptes.set(id, v);
}

function historique(seriesParCompte, dernier) {
  const premier = mois(dernier, -5);
  const parc = new Map();
  for (const [id, lignes] of seriesParCompte) {
    for (const l of lignes) {
      const p = dateDe(l[J]).slice(0, 7);
      if (p < premier || p > dernier) continue;
      cumuler(parc, p, id, l[CA], l[COURANT]);
    }
  }
  return parc;
}

function tendance(parc, periode, dernier, colonne) {
  const periodes = [];
  for (let p = dernier; periodes.length < 6 && parc.has(p); p = mois(p, -1)) periodes.unshift(p);
  const n = periodes.length;
  if (n < 3) return null;
  const initial = parc.get(periodes[0]);
  const valeurs = periodes.map(p => {
    let constant = 0, nouvelles = 0;
    for (const [id, v] of parc.get(p)) {
      if (initial.has(id)) constant += v[colonne];
      else nouvelles += v[colonne];
    }
    const j = jours(p).total;
    return { niveau: constant / j, nouvelles: nouvelles / j };
  });
  const centre = (n - 1) / 2, base = moyenne(valeurs.map(v => v.niveau));
  let pente = 0, poids = 0;
  valeurs.forEach(({ niveau }, i) => {
    pente += (i - centre) * (niveau - base);
    poids += (i - centre) ** 2;
  });
  pente /= poids;
  const droite = i => base + (i - centre) * pente;
  const dispersion = Math.sqrt(valeurs.reduce((s, v, i) => s + (v.niveau - droite(i)) ** 2, 0) / (n - 2));
  const rang = p => Number(p.slice(0, 4)) * 12 + Number(p.slice(5));
  const j = jours(periode).total, nouvelles = valeurs[n - 1].nouvelles * j;
  const niveau = droite(rang(periode) - rang(periodes[0])) * j + nouvelles;
  return { niveau: arrondi(niveau), nouvelles: arrondi(nouvelles), mois: n, pente,
    fourchette: [arrondi(niveau - 1.645 * dispersion * j), arrondi(niveau + 1.645 * dispersion * j)] };
}

function interpoler(niveau, jalons, periode, origine) {
  const dates = Object.keys(jalons).sort();
  const cible = dates.filter(d => d.startsWith(periode)).pop() ?? dates.find(d => d > fin(periode));
  if (!cible || cible < origine) return null;
  if (cible.startsWith(periode)) return jalons[cible];
  const avant = dates.filter(d => d >= origine && d < debut(periode)).pop();
  const depuis = avant ? dateDe(jourIndex(avant) + 1) : origine;
  const depart = avant ? jalons[avant] : niveau;
  if (depart == null) return null;
  const total = joursOuvresEntre(depuis, cible);
  const part = total ? Math.min(1, joursOuvresEntre(depuis, fin(periode)) / total) : 1;
  return depart + (jalons[cible] - depart) * part;
}

async function capacites({ deps, stock, equipe, inscriptions, actions }, periode) {
  const { chargePersonnes } = await chargeModule(deps);
  const charge = await chargePersonnes({ stock, du: debut(periode), au: fin(periode) });
  const ids = new Set(inscriptions.filter(ouvert).map(i => i.id));
  for (const a of actions) {
    if (a.origine !== "plan" || !a.inscription_id || !ids.has(a.inscription_id) || !duMois(a.echeance, periode)) continue;
    const agenda = charge.get(a.assigne_email), jour = jourParis(a.echeance);
    if (agenda?.get(jour)) agenda.set(jour, agenda.get(jour) - 1);
  }
  const capacites = new Map(), ouvrables = jours(periode).total;
  for (const { email, capacite_jour } of equipe) {
    if (!(capacite_jour > 0)) continue;
    const totale = capacite_jour * ouvrables;
    const prises = somme([...(charge.get(email)?.values() ?? [])], n => Math.min(n, capacite_jour));
    capacites.set(email, { totale, disponible: Math.max(0, totale - prises) });
  }
  return capacites;
}

function repartir(ctx, capacites) {
  const charges = new Map();
  const plans = ctx.plans.map(plan => {
    const code = plan.code, actif = plan.etat === "actif";
    const apercu = ctx.bilan?.plans?.apercu?.[code];
    const population = ctx.inscriptions.filter(i => i.plan === code && ouvert(i));
    const effectifs = actif ? {} : { ...apercu?.pharmacies };
    const charge = new Map();
    function compter(email, n) {
      charge.set(email, (charge.get(email) ?? 0) + n);
      charges.set(email, (charges.get(email) ?? 0) + n);
    }
    for (const i of actif ? population : []) {
      effectifs[i.motif] = (effectifs[i.motif] ?? 0) + 1;
      compter(i.assigne_email, i.sequence?.length || plan.etapes?.[i.motif]?.length || 1);
    }
    const file = somme(Object.values(effectifs));
    const etapes = actif ? somme([...charge.values()])
      : somme(Object.entries(effectifs), ([motif, n]) => n * (plan.etapes?.[motif]?.length || 1));
    const etapes_par_inscription = file ? etapes / file : 0;
    if (!actif && file) {
      for (const c of apercu.charge ?? []) if (c.email) compter(c.email, c.actions);
    }
    return { code, actif, apercu, population, effectifs, file, etapes_par_inscription, charge };
  });
  for (const p of plans) {
    p.capacite = somme([...p.charge], ([email, n]) => n ? (capacites.get(email)?.disponible ?? 0) * n / charges.get(email) : 0);
  }
  return plans;
}

function hypotheses(ctx, { code, actif, apercu, population, effectifs, file, etapes_par_inscription, capacite }) {
  if (!file || !capacite) return [];
  const h = apercu?.hypotheses;
  const naturel = actif ? moyenne(population.map(i => i.attendu).filter(Number.isFinite)) : h?.attendu_moyen;
  if (naturel == null) return [];
  const reglages = ctx.reglages.objectifs;
  let valeur, repli = false;
  if (code === "reconquete") valeur = actif ? milieu(population.map(i => i.reference)) : h?.reference_mediane;
  if (code === "lancement") valeur = ctx.modeles.demarrage?.mesures?.valeur_installee;
  if (code === "developpement") {
    const gainScore = s => gain(ctx.modeles, s?.croissance, s?.modeles?.croissance);
    valeur = actif ? milieu(population.map(i => i.score == null ? gainScore(ctx.scores.get(i.compte_id)) : gain(ctx.modeles, i.score)))
      : milieu([...ctx.scores.values()].filter(s => s.plan_conseille === code).map(gainScore));
    const ecart = actif ? milieu(population.map(i => ctx.scores.get(i.compte_id)?.ecart_semblables)) : h?.ecart_median;
    if (valeur == null && ecart != null) {
      valeur = reglages.part_ecart * ecart;
      repli = true;
    }
  }
  if (valeur == null) return [];
  const traitables = Math.min(file, capacite / etapes_par_inscription);
  return Object.entries(effectifs).filter(([, n]) => n > 0).flatMap(([motif, nombre]) => {
    const closes = ctx.closes.filter(i => i.plan === code && i.motif === motif);
    const n = closes.length, mesure = n >= 30;
    const taux_naturel = mesure ? moyenne(closes.map(i => i.attendu).filter(Number.isFinite)) : naturel;
    if (taux_naturel == null || (mesure && repli)) return [];
    const taux = mesure ? closes.filter(reussi).length / n : Math.min(1, taux_naturel + reglages.taux_depart[code]);
    const volume = traitables * nombre / file;
    const apport = volume * (taux - taux_naturel) * valeur;
    const marge = 1.645 * Math.sqrt(volume * taux * (1 - taux)) * Math.abs(valeur);
    return [{ motif, taux, taux_naturel, valeur, etapes_par_inscription, capacite, file, n,
      source: mesure ? "mesure" : "hypothese_de_depart", volume, apport,
      fourchette: [arrondi(apport - marge), arrondi(apport + marge)] }];
  });
}

async function propositions(ctx, periode, explicite = false) {
  const capacite = await capacites(ctx, periode);
  const lignes = [];
  function ajouter(indicateur, proposition, detail = {}, personne) {
    const [libelle, unite = null, plan] = indicateurs[indicateur];
    const perimetre = personne ? "personne:" + personne : plan ? "plan:" + plan : "global";
    lignes.push({ periode, indicateur, libelle, unite, perimetre, proposition: proposition == null ? null : arrondi(proposition), detail });
  }
  const apports = {};
  const sources = {};
  for (const p of repartir(ctx, capacite)) {
    if (!bases.includes(p.code)) continue;
    const liste = hypotheses(ctx, p);
    if (!liste.length) continue;
    sources[p.code] = liste.every(h => h.source === "mesure") ? "mesure" : "hypothese_de_depart";
    apports[p.code] = arrondi(somme(liste, h => h.apport));
    for (const [code, [, unite, plan, volet]] of Object.entries(indicateurs)) {
      if (plan !== p.code) continue;
      const groupe = liste.filter(h => concerne(plan, h.motif, volet));
      const cible = somme(groupe, h => unite ? h.apport : h.volume * h.taux);
      ajouter(code, unite ? cible : Math.round(cible), groupe.length === 1 ? groupe[0] : { hypotheses: groupe });
    }
  }
  const origine = ctx.aujourdhui.slice(0, 7);
  const dernier = ctx.dernier;
  const total = tendance(ctx.parc, periode, dernier, 0), courant = tendance(ctx.parc, periode, dernier, 1);
  const jalon = interpoler(total?.niveau, ctx.jalons, periode, debut(origine));
  if (capacite.size || explicite) {
    const proposition = total ? total.niveau + somme(Object.values(apports)) : null;
    ajouter("ca_total", jalon ?? proposition, { ...total, apports, sources, jalon });
  }
  ajouter("ca_courant", courant?.niveau, courant ?? {});
  ajouter("pharmacies_actives", [...(ctx.parc.get(dernier)?.values() ?? [])].filter(v => v[0] > 0).length);
  if (capacite.size) ajouter("actions_realisees", somme([...capacite.values()], c => c.totale));
  for (const [email, c] of capacite) ajouter("actions_realisees", c.totale, {}, email);
  ajouter("whatsapp_joignables", ctx.joignables);
  return lignes;
}

const lireCloses = async stock => (await stock.toutes("plan_inscriptions", {
  statut: "in.(reussi,sans_effet,sorti)", temoin: "eq.false",
  select: "id,plan,motif,statut,sortie,attendu,reference,score,resultat",
})).filter(contactee);
const joindre = scores => [...scores.values()].filter(s => !s.exclusion && s.joignable?.whatsapp).length;
const reglages = async stock => (await stock.lister("reglages", { limite: 1 })).lignes[0] ?? {};
async function lireActions(stock, depuis) {
  const borne = "gte." + instantParis(depuis, "00:00").toISOString();
  const lire = filtres => stock.toutes("activites", {
    origine: "in.(plan,promotion)", select: "id,origine,inscription_id,statut,echeance,realise_at,assigne_email,resultat_code,frein",
    ...filtres,
  });
  const lots = await Promise.all([lire({ statut: "eq.a_faire" }), lire({ statut: "eq.fait", realise_at: borne }),
    lire({ statut: "eq.fait", echeance: borne })]);
  return [...indexer(lots.flat(), "id").values()];
}
const modelesActifs = async stock => Object.fromEntries((await stock.toutes("modeles", {
  actif: "eq.true", nom: "in.(gains,demarrage)",
})).map(m => [m.nom, m]));
const duMois = (date, p) => date && jourParis(date).startsWith(p);
const faite = a => a.statut === "fait" && a.resultat_code !== "non_joint";

function realisationPlan(lignes, code, modeles) {
  const preserve = code === "reconquete_ca_preserve", developpement = code === "developpement_gain";
  const valeur = i => preserve ? i.reference : developpement ? gain(modeles, i.score) : 1;
  const mesure = i => developpement ? i.resultat?.gain : valeur(i);
  const succes = lignes.filter(reussi);
  const observe = succes.every(i => mesure(i) != null) ? arrondi(somme(succes, mesure)) : null;
  const comparable = lignes.every(i => i.attendu != null && valeur(i) != null);
  const precision = preserve || developpement ? arrondi : n => Number(n.toFixed(12));
  const attendu = comparable ? precision(somme(lignes, i => i.attendu * valeur(i))) : null;
  const ecart = attendu == null || observe == null ? null : precision(observe - attendu);
  const fourchette = comparable ? arrondi(1.645 * Math.sqrt(somme(lignes, i => i.attendu * (1 - i.attendu) * valeur(i) ** 2))) : null;
  return { realise: preserve || developpement ? ecart : observe, attendu, detail: { observe, ecart, fourchette } };
}

const cumulatif = code => indicateurs[code] && !["pharmacies_actives", "whatsapp_joignables"].includes(code);

function realisations(ctx, periode, objectifs, actions) {
  const debutMois = jourIndex(debut(periode)), limite = jourIndex(ctx.date);
  const ventes = new Map(), actives = new Set();
  for (const [id, lignes] of ctx.seriesParCompte) {
    for (const l of lignes) {
      if (l[J] < debutMois || l[J] > limite) continue;
      if (l[CA] > 0) actives.add(id);
      const v = ventes.get(l[J]) ?? [0, 0];
      v[0] += l[CA];
      v[1] += l[COURANT];
      ventes.set(l[J], v);
    }
  }
  const j = jours(periode, ctx.date);
  const closes = ctx.closes.filter(i => clos(i) && i.sortie?.startsWith(periode));
  const faites = actions.filter(a => faite(a) && duMois(a.realise_at, periode));
  return objectifs.map(o => {
    const code = o.indicateur;
    const [, , plan, volet] = indicateurs[code] ?? [];
    const r = { objectif_id: o.id, realise: o.realise_saisi ?? null, attendu: null, points: [], detail: {} };
    if (plan) Object.assign(r, realisationPlan(closes.filter(i => i.plan === plan && concerne(plan, i.motif, volet)), code, ctx.modeles));
    if (code === "ca_total" || code === "ca_courant") {
      let cumul = 0;
      for (let d = debutMois; d <= limite; d++) {
        cumul += ventes.get(d)?.[code === "ca_total" ? 0 : 1] ?? 0;
        r.points.push({ jour: dateDe(d), realise: arrondi(cumul) });
      }
      r.realise = arrondi(cumul);
    }
    if (code === "pharmacies_actives") r.realise = actives.size;
    if (code === "whatsapp_joignables") r.realise = ctx.joignables;
    if (code === "actions_realisees") r.realise = faites.filter(a => o.perimetre === "global" ||
      o.perimetre === "personne:" + a.assigne_email).length;
    r.projection = cumulatif(code) ? projection(r.realise, j) : null;
    r.detail.donnees_du = ctx.date;
    return r;
  });
}

export async function mettreAJourObjectifs(ctx) {
  if (ctx.etat?.seriesCompletes === false) return { proposes: 0, realises: 0 };
  const { stock, aujourdhui, date } = ctx;
  const scores = ctx.etat?.scoresPublies === false ? ctx.scoresPrecedents : ctx.scores;
  const periode = aujourdhui.slice(0, 7);
  const sansModeles = !ctx.modeles?.gains && !ctx.modeles?.demarrage;
  const [config, closes, actions, modeles] = await Promise.all([reglages(stock), lireCloses(stock),
    lireActions(stock, debut(date.slice(0, 7))), sansModeles ? modelesActifs(stock) : ctx.modeles]);
  const dernier = dernierComplet(periode, date);
  const contexte = { ...ctx, scores, closes, actions, modeles, dernier, jalons: config.jalons ?? {}, joignables: joindre(scores),
    parc: historique(ctx.seriesParCompte, dernier) };
  const lots = await Promise.all([periode, mois(periode, 1)].map(p => propositions(contexte, p)));
  const { ecrits: proposes } = await stock.proposerObjectifs(lots.flat(), false, ACTEUR_SYSTEME, "objectifs.moteur");
  const publie = date.slice(0, 7);
  const objectifs = await stock.toutes("objectifs", { periode: "eq." + publie });
  let mesures = realisations(contexte, publie, objectifs, actions);
  if (sansModeles) {
    const incomplets = objectifs.filter((o, i) => indicateurs[o.indicateur]?.[2] && mesures[i].attendu == null);
    const precedentes = await lireRealises(stock, incomplets);
    mesures = mesures.filter(r => precedentes.get(r.objectif_id)?.attendu == null);
  }
  const { ecrits: realises } = await stock.publierRealises(mesures);
  return { proposes, realises };
}

async function comptesSeries(stock, deps) {
  const [{ tableFusion }, comptes] = await Promise.all([
    deps.modules?.fiches ?? import("./_crm-fiches.js"),
    stock.toutes("comptes", { archive: "eq.false", odoo_id: "not.is.null", select: "id,odoo_id,fusion_vers" }),
  ]);
  const fusion = tableFusion(indexer(comptes, "id"));
  return new Map(comptes.map(c => [c.odoo_id, fusion.get(c.odoo_id) ?? c.odoo_id]));
}

async function parcRecent(series, dernier, stock, deps) {
  const [comptes, produits, lecture] = await Promise.all([comptesSeries(stock, deps), series.lireProduits(),
    series.lire({ depuis: debut(mois(dernier, -5)), jusqua: fin(dernier) })]);
  if (!lecture.complet) throw erreurCrm(503, "Historique de ventes incomplet.");
  const parc = new Map();
  for (const [j, id, produit, quantite, montant] of lecture.lignes) {
    if (!comptes.has(id)) continue;
    const p = dateDe(j).slice(0, 7);
    const fiche = produits[produit];
    const classe = classerLigne({ nom: fiche?.nom, prixUnitaire: quantite ? montant / quantite : 0, tva21: fiche?.tva === 2.1 });
    cumuler(parc, p, comptes.get(id), montant, classe.frais || classe.tresCher ? 0 : montant);
  }
  return parc;
}

function dernierComplet(periode, date) {
  const precedent = mois(periode, -1);
  if (!date || date >= fin(precedent)) return precedent;
  const p = date.slice(0, 7);
  return date === fin(p) ? p : mois(p, -1);
}

async function proposer({ stock, deps, maintenant, u }, periode) {
  const aujourdhui = jourParis(maintenant()), courant = aujourdhui.slice(0, 7);
  const series = await seriesCrm(deps);
  const dernier = dernierComplet(periode < courant ? periode : courant, (await series.manifeste())?.dernier_jour_complet);
  const [config, plans, equipe, inscriptions, closes, scores, passage, modeles, parc, actions] = await Promise.all([
    reglages(stock), lirePlans(stock, deps), equipeActive(stock),
    stock.toutes("plan_inscriptions", { statut: "in.(en_cours,en_attente)", temoin: "eq.false",
      select: "id,plan,motif,compte_id,assigne_email,reference,attendu,score,statut,sequence" }),
    lireCloses(stock), stock.toutes("scores", { select: "compte_id,exclusion,joignable,croissance,modeles,ecart_semblables,plan_conseille" }),
    nuit(stock), modelesActifs(stock), parcRecent(series, dernier, stock, deps), lireActions(stock, debut(periode)),
  ]);
  if (modeles.gains && !modeles.gains.mesures?.table?.length) {
    const fichier = await series.lireModele("gains");
    if (fichier && fichier.empreinte === modeles.gains.empreinte) modeles.gains.parametres = fichier.parametres;
  }
  const lignes = await propositions({ deps, stock, actions, aujourdhui, plans, equipe, inscriptions, closes, dernier, parc, modeles,
    scores: indexer(scores, "compte_id"), joignables: joindre(scores), bilan: passage?.bilan, jalons: config.jalons ?? {},
    reglages: valider(reglagesMoteurSchema, config.moteur ?? {}) }, periode, true);
  return stock.proposerObjectifs(lignes, true, u, "objectifs.proposer");
}

async function lireMois(stock, deps, periode, courant) {
  if (periode > courant) return null;
  try {
    const series = await seriesCrm(deps);
    const date = (await series.manifeste())?.dernier_jour_complet;
    if (!date) return null;
    if (date < debut(periode)) return periode === courant ? { realise: 0, jusqua: null } : null;
    const jusqua = date > fin(periode) ? fin(periode) : date;
    const [lecture, comptes] = await Promise.all([series.lire({ depuis: debut(periode), jusqua }), comptesSeries(stock, deps)]);
    if (!lecture.complet) return null;
    return { realise: arrondi(somme(lecture.lignes, l => comptes.has(l[1]) ? l[4] : 0)), jusqua };
  } catch {
    return null;
  }
}

export async function moisEnCours({ stock, deps, maintenant, periode = jourParis(maintenant()).slice(0, 7) }) {
  if (!await stock.schemaLot()) return null;
  const ventes = await lireMois(stock, deps, periode, jourParis(maintenant()).slice(0, 7));
  if (!ventes) return null;
  const { valeur: cible, source: source_cible } = await objectifDuMois(periode, { stock });
  const prevu = projection(ventes.realise, jours(periode, ventes.jusqua));
  const phrase = prevu == null ? "Le mois commence." : !cible ? "Aucune cible pour ce mois." :
    "Au rythme actuel, " + Math.floor(100 * prevu / cible + 1e-9) + " % de la cible seraient atteints.";
  return { realise: ventes.realise, projection: prevu, cible, source_cible, phrase };
}

async function pilotage({ stock, deps }, periode) {
  const lire = sortie => stock.toutes("plan_inscriptions", {
    sortie, select: "id,plan,compte_id,statut,motif,temoin,controle,assigne_email,sortie,rang,sequence",
  });
  const [passage, plans, equipe, ouvertes, sorties] = await Promise.all([
    nuit(stock), lirePlans(stock, deps), equipeActive(stock),
    lire("is.null"), periode ? lire("gte." + debut(periode)) : [],
  ]);
  return { passage, plans, equipe, inscriptions: ouvertes.concat(sorties) };
}

export async function aDecider({ stock, deps, maintenant, event, contexte, u }) {
  const liste = [], jour = jourParis(maintenant());
  function ajouter(code, texte, rubrique = "Communication", sous_vue = "planning") {
    const prive = !["blocages_lancement", "inscrites_a_trier", "notification_non_partie"].includes(code);
    if (prive && u && u.role !== "admin") return;
    liste.push({ code, texte, rubrique, sous_vue, ...(prive && { reserve: "admin" }),
      ...(code === "objectifs" && { periode: jour.slice(0, 7) }) });
  }
  if (!await stock.schemaLot()) {
    ajouter("sql", "Jouer le script SQL du CRM", "Réglages", "calcul");
    return liste;
  }
  const [{ passage, plans, equipe, inscriptions }, objectifs, messages, promotions, scores, config] = await Promise.all([
    contexte ?? pilotage({ stock, deps }),
    stock.toutes("objectifs", { periode: "eq." + jour.slice(0, 7), statut: "eq.propose", select: "indicateur" }),
    stock.toutes("messages", { statut: "in.(brouillon,valide)", select: "statut,canal,audience,date_prevue,promotion_id,bilan" }),
    stock.toutes("promotions", { select: "id,type,statut,audience_figee_le,menu_cle" }),
    stock.toutes("scores", { select: "compte_id,joignable,motif_conseille,exclusion" }), reglages(stock),
  ]);
  const bilan = passage?.bilan;
  if (bilan?.signalements?.includes("reprise_bloquee"))
    ajouter("reprise_bloquee", "Relancer le chargement de l'historique", "Réglages", "calcul");
  const retards = new Map();
  if (!u || u.role === "admin") {
    const ouvertes = contexte?.actions ?? await stock.toutes("activites", { select: "assigne_email,echeance,statut",
      statut: "eq.a_faire", origine: "in.(plan,promotion)", echeance: "lt." + instantParis(jour, "00:00").toISOString() });
    for (const a of ouvertes) if (a.statut === "a_faire" && a.echeance && jourParis(a.echeance) < jour)
      retards.set(a.assigne_email, (retards.get(a.assigne_email) ?? 0) + 1);
    const n = somme(equipe, m => m.role !== "lecture" && m.capacite_jour > 0 && retards.get(m.email) > m.capacite_jour ? retards.get(m.email) : 0);
    if (n) ajouter("retards_a_replanifier", "Replanifier " + n + " actions en retard", "Réglages", "repartition");
  }
  const pret = plans.find(p => p.etat === "preparation" && p.textes_relus_le && nombreApercu(bilan?.plans?.apercu?.[p.code])
    && equipe.some(m => m.email === p.responsable_email));
  if (pret && scores.length && !config.moteur?.suspendu && equipe.some(m => m.capacite_jour > 0))
    ajouter("plan_pret", "Démarrer le plan " + (pret.nom ?? pret.code), "Plans d'action", null);
  if (objectifs.some(o => tete.includes(o.indicateur)))
    ajouter("objectifs", "Valider les objectifs du mois", "Tableau de bord", "objectifs");
  const proches = messages.filter(m => Math.abs(jourIndex(m.date_prevue) - jourIndex(jour)) < 7);
  const parId = indexer(promotions, "id");
  if (proches.some(m => m.audience === "cibles" && parId.has(m.promotion_id) && !parId.get(m.promotion_id).audience_figee_le))
    ajouter("liste_a_arreter", "Arrêter la liste des destinataires", "Communication", "promotions");
  const nombre = (n, action) => n + (n > 1 ? " messages à " : " message à ") + action;
  const brouillons = proches.filter(m => m.statut === "brouillon");
  if (brouillons.length) ajouter("message_a_valider", nombre(brouillons.length, "valider"));
  const valides = messages.filter(m => m.statut === "valide");
  const envois = valides.filter(m => m.date_prevue <= jour && ["email", "whatsapp", "telephone", "visite"].includes(m.canal));
  if (envois.length) ajouter("message_a_envoyer", nombre(envois.length, "envoyer"));
  const terminees = promotions.filter(p => p.type === "offre_prix" && p.statut === "terminee" && p.menu_cle);
  if (terminees.length) {
    const { menusDuSite } = deps.modules?.promotions ?? await import("./_crm-promotions.js");
    const menu = (await menusDuSite({ stock })).find(m => m.etat === "en_ligne" && terminees.some(p => p.menu_cle === m.cle));
    if (menu) ajouter("menu_a_masquer", "Masquer le menu « " + menu.nom + " » sur le site", "Communication", "promotions");
  }
  if (valides.length) {
    const { etatCanaux } = deps.modules?.canaux ?? await import("./_crm-canaux.js");
    const { canaux } = await etatCanaux({ stock, deps, maintenant, event });
    if (canaux.some(c => !c.pret && valides.some(m => m.canal === c.code)))
      ajouter("canal_a_ouvrir", "Ouvrir un canal pour les messages prêts", "Réglages", "canaux");
  }
  const enPlan = new Set(inscriptions.filter(i => !i.sortie).map(i => i.compte_id));
  const inscrites = inscriptions.filter(i => !i.temoin && !i.sortie && i.plan === "lancement" && voletDe(i.plan, i.motif) === "comptes_ouverts");
  const tri = scores.filter(s => !s.exclusion && s.motif_conseille === "a_trier" && !enPlan.has(s.compte_id));
  if (inscrites.length || tri.length) {
    const comptes = indexer(await stock.toutes("comptes", { select: "id,tournee", archive: "eq.false" }), "id");
    const parCompte = indexer(scores, "compte_id");
    if (inscrites.some(i => {
      const tournee = comptes.get(i.compte_id)?.tournee?.trim();
      return !tournee || tournee === "0" || !i.controle?.logiciel?.fait ||
        !(i.controle?.compte_site?.fait || parCompte.get(i.compte_id)?.joignable?.site);
    })) ajouter("blocages_lancement", "Compléter les contrôles des pharmacies inscrites", "Plans d'action", null);
    if (tri.some(s => comptes.has(s.compte_id))) ajouter("inscrites_a_trier", "Trier les comptes ouverts", "Plans d'action", null);
  }
  if (valides.some(m => m.canal === "push" && (m.bilan?.refus || m.date_prevue < jour)))
    ajouter("notification_non_partie", "Vérifier une notification non partie");
  return liste;
}

function feux(mois, plans, actions, jour) {
  function feu(taux, vert, orange, texte) {
    if (taux == null) return { niveau: "gris", texte: "Pas encore de repère" };
    return { niveau: taux >= vert ? "vert" : taux >= orange ? "orange" : "rouge", texte: Math.floor(taux * 100 + 1e-9) + " % " + texte };
  }
  const depuis = dateDe(jourIndex(jour) - 6);
  const dues = actions.filter(a => {
    if (a.origine !== "plan" || !a.echeance) return false;
    const date = jourParis(a.echeance);
    return date >= depuis && (date < jour || (date === jour && a.statut === "fait"));
  });
  const aTemps = dues.filter(a => a.statut === "fait" && a.realise_at && jourParis(a.realise_at) <= jourParis(a.echeance));
  const ouvertes = actions.filter(a => a.statut === "a_faire");
  const retard = ouvertes.filter(a => a.echeance && jourParis(a.echeance) < jour).length / (ouvertes.length || 1);
  return {
    ca: feu(mois?.cible && mois.projection != null ? mois.projection / mois.cible : null, 1, 0.9, "de la cible en projection"),
    plans: !dues.length || !plans.some(p => p.etat === "actif") ? { niveau: "gris", texte: "Aucune action de plan due" }
      : feu(aTemps.length / dues.length, 0.8, 0.5, "des actions de plan faites à temps"),
    actions: { niveau: !retard ? "vert" : retard <= 0.1 ? "orange" : "rouge", texte: Math.ceil(retard * 100 - 1e-9) + " % des actions en retard" },
  };
}

function moyens({ plans, equipe, inscriptions, passage }, lignes, activites, periode) {
  const parId = indexer(inscriptions, "id"), pourquoi = [];
  const charges = chargesPlans(plans, equipe, inscriptions, activites, passage?.bilan?.plans?.apercu);
  const moyens = plans.map(p => {
    const plan = p.code, apercu = passage?.bilan?.plans?.apercu?.[plan];
    const fileActive = inscriptions.filter(i => i.plan === plan && ouvert(i));
    const actif = p.etat === "actif";
    const attente = fileActive.filter(i => i.statut === "en_attente" && (!i.sequence || (i.rang ?? 0) < i.sequence.length));
    const file = actif ? attente.length : nombreApercu(apercu);
    const personnes = new Set(actif ? fileActive.map(i => i.assigne_email) : apercu?.charge?.map(c => c.email).filter(Boolean));
    const capacite_jour = somme(equipe, m => !personnes.size || personnes.has(m.email) ? m.capacite_jour ?? 0 : 0);
    const groupe = activites.filter(a => parId.get(a.inscription_id)?.plan === plan);
    const faites = groupe.filter(a => duMois(a.realise_at, periode) && a.statut === "fait");
    const prevues = groupe.filter(a => duMois(a.echeance, periode)).length;
    const freins = {};
    for (const a of faites) if (a.frein) freins[a.frein] = (freins[a.frein] ?? 0) + 1;
    if (Object.keys(freins).length) pourquoi.push({ plan, nom: p.nom ?? null, freins });
    const ligne = lignes.find(l => l.objectif.perimetre === "plan:" + plan && tete.includes(l.objectif.indicateur));
    const o = ligne?.objectif, valide = o?.statut === "valide" && o.cible != null;
    const cible = valide ? o.cible : o?.proposition;
    const h = (Array.isArray(ligne?.hypotheses) ? ligne.hypotheses : [ligne?.hypotheses]).filter(x => x?.source);
    const volume = somme(h, x => x.volume);
    const poids = volume || h.length;
    const moyen = cle => poids ? somme(h, x => x[cle] * (volume ? x.volume : 1)) / poids : null;
    const rendement = volume > 0
      ? somme(h, x => plan === "developpement" ? x.apport : x.volume * x.taux) / somme(h, x => x.volume * x.etapes_par_inscription) : null;
    const besoin = rendement > 0 && cible != null ? Math.ceil(Math.max(0, cible) / rendement * 5 / jours(periode).total) : null;
    const introduction = valide ? "Pour tenir la cible il faut " : "Pour tenir la proposition du calcul (non validée), il faut ";
    const phrase = !capacite_jour ? "Capacité par jour non réglée : impossible d'estimer les moyens." :
      besoin == null ? "Pas encore assez d'historique pour estimer les moyens." :
        introduction + besoin + " actions par semaine ; la répartition réglée en permet " + capacite_jour * 5 + " pour tous les plans.";
    const { jours_pour_ecouler } = charges.get(plan);
    return { plan, nom: p.nom ?? null, etat: p.etat, file, capacite_jour, jours_pour_ecouler,
      actions: { faites: faites.length, prevues }, taux: moyen("taux"), taux_naturel: moyen("taux_naturel"), valeur: moyen("valeur"),
      source: h.length ? h.every(x => x.source === "mesure") ? "mesure" : "hypothese_de_depart" : null, n: somme(h, x => x.n), phrase };
  });
  return { moyens, pourquoi };
}

async function objectifsVisibles({ stock, u }, periode, perimetre) {
  const lignes = await stock.toutes("objectifs", { periode: "eq." + periode });
  return lignes.filter(o => (!perimetre || perimetre === o.perimetre) &&
    (!o.perimetre.startsWith("personne:") || u.role === "admin" || o.perimetre === "personne:" + u.email));
}

async function lireRealises(stock, objectifs) {
  const lignes = [];
  for (let i = 0; i < objectifs.length; i += 100) {
    const ids = objectifs.slice(i, i + 100).map(o => o.id);
    lignes.push(...await stock.toutes("objectifs_realises", { objectif_id: "in.(" + ids.join(",") + ")" }));
  }
  return indexer(lignes, "objectif_id");
}

function hypothesesCa(detail, plans) {
  const { niveau = null, fourchette = null, apports = {}, sources = {}, jalon } = detail ?? {};
  return { niveau, fourchette, apports: jalon != null ? [] : Object.entries(apports).map(([plan, apport]) => ({
    plan, nom: plans.find(p => p.code === plan)?.nom ?? null, apport, source: sources[plan] ?? null,
  })) };
}

async function synthese(req, periode) {
  const jour = jourParis(req.maintenant()), semaine = dateDe(jourIndex(jour) - 6);
  const [contexte, objectifs, actions, mois] = await Promise.all([pilotage(req, periode), objectifsVisibles(req, periode),
    lireActions(req.stock, semaine < debut(periode) ? semaine : debut(periode)), moisEnCours({ ...req, periode })]);
  const [decisions, mesures] = await Promise.all([aDecider({ ...req, contexte: { ...contexte, actions } }), lireRealises(req.stock, objectifs)]);
  const lignes = objectifs.map(o => {
    const r = mesures.get(o.id);
    const { id, version, indicateur, perimetre, libelle, unite = null, proposition = null, cible = null, statut, realise_saisi } = o;
    return { objectif: { id, version, indicateur, perimetre, libelle, unite, proposition, cible, statut, realise_saisi },
      realise: o.source === "manuel" ? realise_saisi ?? null : r?.realise ?? null, attendu: r?.attendu ?? null,
      observe: r?.detail?.observe ?? null, ecart: r?.detail?.ecart ?? null, fourchette: r?.detail?.fourchette ?? null,
      projection: cumulatif(indicateur) ? r?.projection ?? null : null, points: r?.points ?? [],
      hypotheses: indicateur === "ca_total" ? hypothesesCa(o.detail, contexte.plans)
        : o.detail?.hypotheses ?? (o.detail?.source ? o.detail : null) };
  });
  const donnees_du = [...mesures.values()].find(r => r.detail?.donnees_du)?.detail.donnees_du ?? contexte.passage?.date_calcul ?? null;
  return { periode, jours_ouvres: jours(periode, donnees_du), donnees_du, feux: feux(mois, contexte.plans, actions, jour),
    tete: tete.flatMap(code => lignes.filter(l => l.objectif.indicateur === code)),
    suivis: lignes.filter(l => !tete.includes(l.objectif.indicateur)), ...moyens(contexte, lignes, actions, periode),
    a_decider: decisions.slice(0, 3), mois };
}

const periodeSchema = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);
const cibleSysteme = z.number().finite().positive().max(999999999999);
const perimetre = z.string().regex(/^(global|plan:[a-z][a-z0-9_]{1,29}|personne:[^\s]{3,200})$/)
  .refine(p => !p.startsWith("personne:") || z.email().safeParse(p.slice(9)).success);
const schemas = {
  enregistrer: { periode: periodeSchema, indicateur: z.string().regex(CODE), perimetre,
    libelle: z.string().trim().min(1).max(500).optional(), unite: z.string().trim().max(20).nullable().optional(),
    cible: z.number().optional(), realise_saisi: z.number().nullable().optional() },
  valider: { objectifs: z.array(z.strictObject({ id: uuid, version, cible: cibleSysteme })).min(1).max(8) },
  proposer: { periode: periodeSchema }, lister: {}, synthese: {},
};

function validation(req, cible) {
  return { cible, statut: "valide", valide_par: req.u.email, valide_le: req.maintenant().toISOString() };
}

async function enregistrer(req, d) {
  const { b, stock, u } = req;
  const systeme = Object.hasOwn(indicateurs, d.indicateur);
  if (systeme && (d.realise_saisi !== undefined || d.libelle !== undefined || d.unite !== undefined))
    throw erreurCrm(400, "Seul un objectif libre accepte ces champs.");
  if (systeme) {
    valider(cibleSysteme, d.cible);
    const [, , plan] = indicateurs[d.indicateur];
    if (d.perimetre !== (plan ? "plan:" + plan : "global") &&
      !(d.indicateur === "actions_realisees" && d.perimetre.startsWith("personne:")))
      throw erreurCrm(400, "Périmètre incompatible avec cet indicateur.");
  }
  const data = { ...d, ...(d.cible == null ? {} : validation(req, d.cible)) };
  if (b.id) {
    const o = await stock.lire("objectifs", b.id);
    if (!o) throw erreurCrm(404, "Objectif introuvable.");
    if (["periode", "indicateur", "perimetre"].some(k => d[k] !== o[k])) throw erreurCrm(400, "Objectif incompatible.");
    return stock.modifier("objectifs", b.id, b.version, data, u, b.action);
  }
  if (!systeme && !d.libelle) throw erreurCrm(400, "Donnez un libellé à cet objectif.");
  if (systeme) [data.libelle, data.unite = null] = indicateurs[d.indicateur];
  return stock.creer("objectifs", { ...data, source: systeme ? "systeme" : "manuel" }, u, b.action);
}

async function validerLot(req, objectifs) {
  const valides = [], conflits = [];
  for (const { id, version, cible } of objectifs) {
    try {
      valides.push(await req.stock.modifier("objectifs", id, version, validation(req, cible), req.u, req.b.action));
    } catch (e) {
      if (e.status !== 409) throw e;
      conflits.push(id);
    }
  }
  return { valides, conflits };
}

export async function traiter(req) {
  const { verbe, b, stock } = req;
  if (!Object.hasOwn(schemas, verbe)) throw erreurCrm(400, "Action inconnue.");
  const donnees = valider(z.strictObject(schemas[verbe]), b.donnees ?? {});
  const lecture = verbe === "synthese" || verbe === "lister";
  const f = valider(z.strictObject(lecture ? { periode: periodeSchema.optional(),
    ...(verbe === "lister" && { perimetre: perimetre.optional() }) } : {}), b.filtres ?? {});
  const demandee = f.periode ?? donnees.periode;
  const jour = jourParis(req.maintenant());
  const limite = (Number(jour.slice(0, 4)) + 1) + "-12";
  if (demandee && (demandee < "2024-01" || demandee > limite))
    throw erreurCrm(400, "Période hors limites.");
  if (!await stock.schemaLot()) {
    if (lecture) return { donnees: { schema: false } };
    throw erreurCrm(503, "Script SQL du CRM à jouer.");
  }
  const periode = f.periode ?? jour.slice(0, 7);
  switch (verbe) {
    case "lister": return { donnees: { lignes: await objectifsVisibles(req, periode, f.perimetre) } };
    case "synthese": return { donnees: await synthese(req, periode) };
    case "enregistrer": return { donnees: await enregistrer(req, donnees) };
    case "valider": return { donnees: await validerLot(req, donnees.objectifs) };
    case "proposer": return { donnees: await proposer(req, donnees.periode) };
  }
}
