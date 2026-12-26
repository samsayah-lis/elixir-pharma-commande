import { z } from "zod";
import * as ml from "./_crm-ml.js";
import { jourIndex, dateDe, CA, COURANT, GLP, FOND } from "./_crm-ml.js";
import { erreurCrm } from "./_crm-stock.js";
import { contactee, estApercuCrm, masquer, uuid, valider, version } from "./_crm-regles.js";
import { estOuvre, jourParis, partiesParis } from "./_crm-calendrier.js";
import { adressesProches, TERRITOIRE_ANNUAIRE } from "./_crm-annuaire.js";

const gammes = ["chers", "glp", "fond"];
const ages = [7, 14, 30, 60, 90, 180];
const inscrites = ["inscrite_recente", "inscrite_tiede", "inscrite_ancienne"];
const urgences = { perdue: 2, essai: 4, silence: 1, decrochage: 2, baisse: 3, gamme: 3, risque: 1,
  inscrite_recente: 1, inscrite_tiede: 2, inscrite_ancienne: 4, demarrage: 3, a_consolider: 3, potentiel: 3 };
const planDe = motif => motif === "potentiel" ? "developpement" :
  [...inscrites, "demarrage", "a_consolider"].includes(motif) ? "lancement" : "reconquete";
const trancheAge = age => ages.find(a => age <= a) ?? null;
const dateIndex = t => typeof t === "number" ? t : jourIndex(t);
const moisDe = t => dateDe(t).slice(0, 7);
function decaler(mois, n) {
  const [a, m] = mois.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}
const debut = mois => jourIndex(mois + "-01");
const somme = (l, f) => l.reduce((s, v, i) => s + f(v, i), 0);
const positives = l => l.filter(v => v[CA] > 0);
const entre = (l, a, b) => l.filter(([j]) => j > a && j <= b);
function montant(l, gamme) {
  const total = k => somme(l, v => v[k]);
  if (gamme === "chers") return Math.max(0, total(COURANT) - total(FOND) - total(GLP));
  return total(({ ensemble: COURANT, fond: FOND, glp: GLP, total: CA })[gamme]);
}

export function indiceMarche(series, j1, j2, gamme) {
  j1 = dateIndex(j1);
  j2 = dateIndex(j2);
  const rapports = [];
  for (const l of series.values()) {
    if (!l.some(v => v[0] <= j1 - 120 && v[CA] > 0)) continue;
    const base = montant(entre(l, j1 - 120, j1 - 30), gamme) / 3;
    if (base >= 500) rapports.push(montant(entre(l, j2 - 30, j2), gamme) / base);
  }
  return rapports.length < 30 ? null : ml.mediane(rapports);
}

function indicesDuJour(series, j1, j2) {
  const ensemble = indiceMarche(series, j1, j2, "ensemble") ?? 1;
  return Object.fromEntries(["ensemble", ...gammes].map(g => [g,
    g === "ensemble" ? ensemble : indiceMarche(series, j1, j2, g) ?? ensemble]));
}

// Fermeture (7.2) : un trou isolé sur soixante jours, rythme normal en dehors. Ses jours sortent du calcul.
function fermetureIsolee(factures, t, { serie, mois, jours, attendu, joursBase }, reglages = {}) {
  const { jours: mini = 9, duree_max = 30, part_base = 0.75 } = reglages, rythme = part_base * joursBase / 90;
  const dates = [...factures.map(([j]) => j), t + 1], trous = [];
  for (let i = 1; i < dates.length; i++)
    if (dates[i] > t - 90 && dates[i] - dates[i - 1] > mini) trous.push([dates[i - 1], dates[i]]);
  const recents = trous.filter(([, apres]) => apres > t - 60);
  let normale = -Infinity; // Réouverture du premier de deux congés.
  // Deux congés : le premier, sorti des trente jours, est oublié si le rythme a été tenu au moins deux semaines entre
  // les deux. Un troisième trou en quatre-vingt-dix jours est une habitude.
  if (recents.length === 2 && trous.length === 2) {
    const [[, ouverture], [fin]] = recents, entreDeux = factures.filter(([j]) => j >= ouverture && j <= fin).length;
    if (ouverture <= t - 30 && fin - ouverture >= 14 && entreDeux >= rythme * (fin - ouverture + 1)) {
      recents.shift();
      normale = ouverture;
    }
  }
  if (recents.length !== 1) return null;
  const [[avant, apres]] = recents, enCours = apres > t, reprise = t - apres + 1;
  const ouverts = 30 - (apres - 1 - Math.max(avant, t - 30));
  // Un trou en cours devient un silence après trente jours ; terminé, il reste une fermeture jusqu'au seuil des perdues.
  if (ouverts >= 30 || apres - avant - 1 > (enCours ? duree_max : 59)) return null;
  // Trop peu de jours ouverts pour juger : une seule commande ferait l'alerte. Pendant l'arrêt, les trente jours qui le
  // précèdent sont jugés à la place, pour ne pas effacer une baisse déjà installée.
  if (ouverts < mini) {
    if (!enCours) return { etat: "reprise", periodes: [] };
    const debut = Math.max(avant - 30, normale - 1);
    return { etat: "en_cours", periodes: [{ l: entre(serie, debut, avant), part: (avant - debut) / 30 }] };
  }
  if (jours < rythme * ouverts) return null;
  // Les jours de ce trou tombés dans la base (J-120 à J-30) en sont retirés aussi, sinon l'attendu serait trop bas.
  const pleine = 90 / (90 - Math.max(0, t - 30 - avant));
  const periodes = [{ l: mois, part: pleine * ouverts / 30 }];
  if (enCours) return { etat: "en_cours", periodes };
  // Après quelques jours de recul, des achats qui ne reviennent pas sont aussi jugés seuls, depuis la réouverture.
  const depuis = { l: entre(mois, apres - 1, t), part: pleine * reprise / 30 };
  const faible = reprise >= mini && montant(depuis.l, "ensemble") < part_base * attendu * depuis.part;
  return faible ? { etat: "reprise_faible", periodes: [...periodes, depuis] } : { etat: "reprise", periodes };
}

function situation(l, t, fiche, indices, reglages) {
  const factures = positives(l).filter(([j]) => j <= t);
  const premier = Math.min(fiche.premiere_facture ? jourIndex(fiche.premiere_facture) : Infinity,
    factures[0]?.[0] ?? Infinity);
  const anciennete = premier <= t ? t - premier : null;
  const recence = factures.length ? t - factures.at(-1)[0] : anciennete;
  const mois = entre(l, t - 30, t), avant = entre(l, t - 120, t - 30);
  const jours = positives(mois), courant_30 = montant(mois, "ensemble");
  const base_mensuelle = montant(avant, "ensemble") / 3;
  const bases = Object.fromEntries(gammes.map(g => [g, montant(avant, g) / 3]));
  const ordinaire = somme(gammes, g => bases[g] * indices[g]);
  // Pas de rythme connu pendant les premiers mois.
  const fermeture = anciennete >= 60 ? fermetureIsolee(factures, t,
    { serie: l, mois, jours: jours.length, attendu: ordinaire, joursBase: positives(avant).length }, reglages) : null;
  // La période la plus défavorable donne l'indice et les gammes touchées.
  const periodes = fermeture?.periodes ?? [{ l: mois, part: 1 }];
  const indice = ordinaire > 0 && periodes.length ?
    Math.min(...periodes.map(({ l, part }) => montant(l, "ensemble") / (ordinaire * part))) : null;
  let etape_vie;
  if (anciennete == null) etape_vie = "inscrite";
  else if (recence >= 60 || recence == null) {
    etape_vie = montant(factures, "total") >= 3000 && moisDe(factures[0][0]) !== moisDe(factures.at(-1)[0])
      ? "perdue" : "essai_sans_suite";
  } else if (anciennete < 60) etape_vie = "demarrage";
  else if (anciennete <= 180 && (courant_30 < 1500 || jours.length < 4)) etape_vie = "a_consolider";
  else etape_vie = jours.length >= 10 ? "reguliere" : "occasionnelle";

  let alerte = null, touchees = [];
  if (recence >= 31 && recence <= 59) alerte = "silence";
  else if (recence != null && recence < 60) {
    touchees = gammes.filter(g => bases[g] >= 1500 &&
      periodes.some(({ l, part }) => montant(l, g) < 0.3 * bases[g] * indices[g] * part));
    if (anciennete >= 120 && base_mensuelle >= 2000 && indice != null && indice <= 0.75)
      alerte = indice < 0.5 ? "decrochage" : "baisse";
    else if (touchees.length) alerte = "gamme";
  }
  return { bases, fermeture: fermeture?.etat ?? null, jours: jours.length,
    colonnes: { etape_vie, alerte, gammes: touchees,
    recence, anciennete, ca_30: montant(mois, "total"), courant_30, base_mensuelle, indice } };
}

export function referencesA(lignes, t) {
  t = dateIndex(t);
  const produits = new Set();
  for (const [j, , p, , m] of lignes) if (j > t - 60 && j <= t && m > 0 && p != null) produits.add(p);
  return produits.size;
}

export function scoresEssai(observations, { horizon, fin, l2 = 5, moisEssai = 6, minPositifs = 15, variables }) {
  const obs = observations.filter(o => !o.en_plan && (o.y === 0 || o.y === 1));
  const traits = o => variables ? o.x.slice(0, variables) : o.x;
  const scores = [];
  for (let k = moisEssai; k > 0; k--) {
    const a = debut(decaler(moisDe(fin), -k)), b = debut(decaler(moisDe(fin), 1 - k));
    const app = obs.filter(o => o.t + horizon < a), essai = obs.filter(o => o.t >= a && o.t < b);
    const positifs = somme(app, o => o.y);
    if (!essai.length || positifs < minPositifs || app.length - positifs < minPositifs) continue;
    const modele = ml.entrainerLogistique(app.map(traits), app.map(o => o.y), { l2 });
    for (const o of essai) scores.push({ id: o.id, t: o.t, s: ml.probabilite(modele, traits(o)), regle: o.regle, y: o.y });
  }
  return scores;
}

function fusionner(lignes) {
  const groupes = lignes.map(l => ({ ...l }));
  while (groupes.length > 1) {
    const i = groupes.findIndex(g => g.effectif < 30);
    if (i < 0) break;
    const j = i === groupes.length - 1 ? i - 1 : i;
    const a = groupes[j], b = groupes[j + 1];
    a.a = b.a;
    a.positifs += b.positifs;
    a.effectif += b.effectif;
    groupes.splice(j + 1, 1);
  }
  return groupes;
}

function calibrer(scores, seuils) {
  const modele = [], regle = [];
  if (!scores.length) return { modele, regle };
  const bornes = [0, ...seuils, 1];
  const groupes = bornes.slice(1).map((a, i) => ({ de: bornes[i], a, effectif: 0, positifs: 0 }));
  for (const o of scores) {
    const g = groupes.find(g => o.s < g.a) ?? groupes.at(-1);
    g.effectif++;
    g.positifs += o.y;
  }
  const tries = [...scores].sort((a, b) => a.regle - b.regle);
  let rang = 0;
  for (const g of fusionner(groupes)) {
    const lot = tries.slice(rang, rang + g.effectif);
    rang += g.effectif;
    const positifs = somme(lot, o => o.y);
    modele.push({ ...g, frequence: ml.estimerTaux(g.positifs, g.effectif).taux });
    regle.push({ de: lot[0].regle, a: tries[rang]?.regle ?? lot.at(-1).regle, effectif: lot.length,
      positifs, frequence: ml.estimerTaux(positifs, lot.length).taux });
  }
  return { modele, regle };
}

const tranche = (l, v) => v == null ? null : l?.find(g => v < g.a) ?? l?.at(-1) ?? null;
const distinctes = obs => new Set(obs.map(o => o.id)).size;
function apprendre(nom, observations, options, risque) {
  const obs = observations.filter(o => !o.en_plan && o.y != null && Number.isFinite(o.regle));
  const variantes = (["risque", "baisse"].includes(nom) ? Object.values(ml.VARIANTES_RISQUE) : [null])
    .map(variables => ({ variables, resultat: ml.entrainerEtEvaluer(obs, { ...options, variables }) }));
  const { variables, resultat: { modele, mesures } } = ml.choisirVariante(variantes) ?? variantes[0];
  const scores = scoresEssai(obs, { ...options, variables });
  const taille = scores.length ? Math.max(1, Math.round(scores.length * 0.05)) : 0;
  const positifs = distinctes(scores.filter(o => o.y));
  const reperes = cle => distinctes([...scores].sort((a, b) => b[cle] - a[cle]).slice(0, taille).filter(o => o.y));
  const quartiles = scores.length ? [0.25, 0.5, 0.75].map(q => ml.quantile(scores.map(o => o.s), q)) : [];
  delete mesures.motif;
  if (!obs.length) mesures.taux_de_base = null;
  Object.assign(mesures, {
    pharmacies: distinctes(obs), pharmacies_positives: distinctes(obs.filter(o => o.y)),
    pharmacies_essai: distinctes(scores), pharmacies_positives_essai: positifs,
    tranches: calibrer(scores, nom === "risque" ? [risque?.moyen ?? 0.05, risque?.fort ?? 0.2] : quartiles),
    quartiles, essai: { periodes: mesures.par_mois.length, positifs,
      reperes_modele: reperes("s"), reperes_regle: reperes("regle"), taille_tete: taille }
  });
  mesures.fiable = mesures.fiable && mesures.pharmacies_positives_essai >= 8 &&
    (nom === "demarrage" || mesures.rappel_5 >= mesures.rappel_5_regle - 0.01);
  return { nom, parametres: modele ?? {}, mesures, fiable: mesures.fiable, observations: obs.length, fige: false, scores };
}

function premieresFactures(ctx, compteId) {
  const dates = new Map();
  for (const [odoo, id] of ctx.parOdoo ?? []) {
    if (compteId != null && id !== compteId) continue;
    const date = ctx.fiches?.get(odoo)?.premiere_facture;
    if (date && (!dates.has(id) || date < dates.get(id))) dates.set(id, date);
  }
  return dates;
}

export function premiereFactureCompte(ctx, compteId) {
  return premieresFactures(ctx, compteId).get(compteId) ?? null;
}

function population(ctx, apprentissage = false) {
  const dates = premieresFactures(ctx);
  const opposition = new Set((ctx.oppositions ?? []).filter(o => o.canal === "tous" && !o.leve_le).map(o => o.compte_id));
  const fiches = new Map(), series = new Map();
  for (const [id, c] of ctx.comptes) {
    if (!c.odoo_id || c.archive || c.statut === "hors_cible" || c.fusion_vers) continue;
    const principale = ctx.fiches?.get(c.odoo_id);
    if (!principale || principale.etat === "inconnu") {
      if (!apprentissage && ctx.scoresPrecedents.has(id)) fiches.set(id, { c, precedent: ctx.scoresPrecedents.get(id) });
      continue;
    }
    const fiche = { ...principale, premiere_facture: dates.get(id) ?? null };
    const exclusion = fiche.etat !== "eligible" ? fiche.etat : !TERRITOIRE_ANNUAIRE.includes(c.departement)
      ? "hors_territoire" : opposition.has(id) ? "opposition" : null;
    const l = ctx.seriesParCompte.get(id) ?? [];
    const depuis = c.sans_cip_depuis ?? (fiche.etat === "bloquee" ? fiche.depuis : null);
    // La date connue est celle du premier constat, parfois bien après le blocage : le silence qui la précède n'apprend rien.
    const veille = apprentissage && depuis ? jourIndex(depuis) - 1 : Infinity;
    const limite = Number.isFinite(veille) ? positives(l).findLast(([j]) => j <= veille)?.[0] ?? veille : Infinity;
    fiches.set(id, { c, fiche, exclusion, l, limite });
    if (!exclusion || exclusion === "opposition" ||
      (exclusion === "bloquee" && Number.isFinite(limite) && TERRITOIRE_ANNUAIRE.includes(c.departement)))
      series.set(id, Number.isFinite(limite) ? l.filter(([j]) => j <= limite) : l);
  }
  return { fiches, series };
}

async function historique(ctx) {
  const [inscriptions, activites] = await Promise.all([
    ctx.stock.toutes("plan_inscriptions", { temoin: "eq.false", select: "id,compte_id,statut,plan,motif,attendu,sortie,temoin,resultat" }),
    ctx.stock.toutes("activites", { statut: "eq.fait", inscription_id: "not.is.null", select: "inscription_id,realise_at" })
  ]);
  const parId = new Map(inscriptions.filter(i => !i.temoin).map(i => [i.id, i.compte_id]));
  const jours = new Map();
  for (const a of activites) {
    const id = parId.get(a.inscription_id);
    if (!id || !a.realise_at) continue;
    if (!jours.has(id)) jours.set(id, []);
    jours.get(id).push(jourIndex(jourParis(a.realise_at)));
  }
  return { inscriptions, enPlan: (id, t, horizon) => jours.get(id)?.some(j => j > t && j <= t + horizon) ?? false };
}

const idDe = (ctx, id) => ctx.parOdoo?.get(id) ?? id;
function ajouterLigne(parCompte, id, ligne) {
  if (!parCompte.has(id)) parCompte.set(id, []);
  parCompte.get(id).push(ligne);
}
function croissance(series, lignes, t) {
  const etats = [];
  for (const [id, l] of series) {
    const references = referencesA(lignes.get(id) ?? [], t);
    const e = ml.etatCroissance(l, t, { references, service: 0.9, lignesDemandees: 0, lignesSite: 0 });
    if (e) etats.push({ id, t, ...e });
  }
  return ml.ajouterEcartsSemblables(etats);
}
const panier = (achats, depuis = "") => {
  const produits = new Set();
  for (const [mois, lignes] of achats ?? []) if (mois >= depuis)
    for (const [p, q] of lignes) if (q > 0) produits.add(p);
  return produits;
};

async function detailProduits(ctx, { series: serie, fiches }, premier, fin, enPlan, faireCroissance) {
  const observations = [], achats = new Map(), fenetre = new Map();
  const frais = new Set();
  for (const [id, produit] of ctx.produits) if (ml.classerLigne(produit).frais) frais.add(id);
  const complet = moisDe(fin + 1) !== moisDe(fin) ? moisDe(fin) : decaler(moisDe(fin), -1);
  const premierEssai = decaler(complet, -11);
  let t = premier + 240;
  for (let mois = moisDe(premier); mois <= moisDe(fin); mois = decaler(mois, 1)) {
    ctx.budget?.verifier();
    const premierJour = debut(mois), dernier = Math.min(fin, debut(decaler(mois, 1)) - 1);
    const lignes = await ctx.lireLignes({ depuis: mois + "-01", jusqua: dateDe(dernier) });
    for (const [j, brut, p, q, m] of lignes) {
      const id = idDe(ctx, brut);
      if (!serie.has(id) || j > fiches.get(id).limite || j < premierJour || j > dernier || !p) continue;
      if (faireCroissance && j > t - 60 && m > 0) ajouterLigne(fenetre, id, [j, id, p, q, m]);
      if (mois < premierEssai || frais.has(p)) continue;
      if (!achats.has(id)) achats.set(id, new Map());
      const a = achats.get(id);
      if (!a.has(mois)) a.set(mois, new Map());
      const quantites = a.get(mois);
      quantites.set(p, (quantites.get(p) ?? 0) + (m < 0 ? -1 : 1) * Math.abs(q));
    }
    if (!faireCroissance) continue;
    for (; t <= dernier; t += 14) {
      const presents = new Map([...serie].filter(([id]) => t <= fiches.get(id).limite));
      const etats = croissance(presents, fenetre, t);
      for (const e of etats) e.apres = ml.caSuivant(serie.get(e.id), t, Math.min(fin, fiches.get(e.id).limite), 90);
      const panel = etats.filter(e => e.apres != null && e.reference > 500);
      const marche = panel.length ? ml.mediane(panel.map(e => e.apres / e.reference)) : 1;
      for (const { id, x, apres, reference } of etats) {
        const base = marche * reference;
        observations.push({ id, t, x, regle: x[4], en_plan: enPlan(id, t, 90),
          y: apres == null ? null : Number(apres > 1.3 * base && apres - base > 1500) });
      }
    }
    for (const [id, l] of fenetre) fenetre.set(id, l.filter(([j]) => j > t - 60));
  }
  return { observations, achats, complet, fiches };
}

function affinite({ achats, complet, fiches }, fin, enPlan) {
  const essais = [2, 3, 4].map(n => {
    const mois = decaler(complet, -n), t = debut(decaler(mois, 1)) - 1;
    const horsPlan = new Map([...achats].filter(([id]) => fiches.get(id).limite >= debut(decaler(mois, 3)) - 1 &&
      !enPlan(id, t, debut(decaler(mois, 3)) - 1 - t)));
    return { mois, ...ml.evaluerAffinite(horsPlan, mois) };
  });
  const poids = e => e.nouvelles_acheteuses ?? 0;
  const total = somme(essais, poids);
  const mesures = { nouvelles_acheteuses: total, periodes: essais.map(e => e.mois) };
  for (const k of ["auc", "auc_regle", "rappel_cible", "rappel_hasard", "produits", "cible"])
    mesures[k] = total && essais.every(e => !poids(e) || e[k] != null) ? somme(essais, e => (e[k] ?? 0) * poids(e)) / total : null;
  const fiable = mesures.auc >= 0.6 && mesures.rappel_cible > mesures.rappel_hasard && mesures.auc >= mesures.auc_regle - 0.01;
  const paniers = new Map([...achats].filter(([id]) => fiches.get(id).limite >= fin).map(([id, a]) => [id, panier(a, decaler(moisDe(fin), -5))]));
  const { proches, frequence } = ml.construireAffinite(paniers, { minPharmacies: 8, minCommunes: 3, voisins: 50 });
  return { nom: "affinite", observations: paniers.size, fiable, mesures: { ...mesures, fiable }, fige: false,
    parametres: { proches: [...proches].map(([p, voisins]) => [p, [...voisins]]), frequence: [...frequence] } };
}

function photos({ series, fiches }, premier, fin, enPlan) {
  const risque = [], baisse = [], demarrage = [], installees = [];
  for (let t = premier + 150; t <= fin; t += 7) {
    const panel = [];
    for (const [id, l] of series) {
      const borne = Math.min(fin, fiches.get(id).limite);
      if (t > borne) continue;
      const tr = ml.traitsRisque(l, t, { service: 0.9 });
      if (!tr) continue;
      const { x, regle, referenceCourant: ref } = tr;
      risque.push({ id, t, x, regle, y: ml.etiquetteSilence(l, t, borne, 45), en_plan: enPlan(id, t, 45) });
      const apres = ml.caSuivant(l, t, borne, 56);
      if (ref >= 1500 && apres != null) panel.push({ id, x, ref, apres });
    }
    const marche = ml.mediane(panel.map(o => o.apres / o.ref));
    for (const { id, x, ref, apres } of panel) baisse.push({ id, t, x, regle: -x[3],
      y: Number(apres < 0.5 * marche * ref), en_plan: enPlan(id, t, 56) });
  }
  for (const [id, l] of series) {
    const d = ml.traitsDemarrage(l, { fenetre: 21, service: 0.9, lignesDemandees: 0 });
    const premiere = fiches.get(id).fiche.premiere_facture;
    if (!d || d.t0 < premier + 60 || (premiere && jourIndex(premiere) !== d.t0)) continue;
    const y = ml.etiquetteInstallee(l, d.t0, Math.min(fin, fiches.get(id).limite)), en_plan = enPlan(id, d.t0, 90);
    demarrage.push({ id, t: d.t0, x: d.x, regle: d.jf, y, en_plan });
    if (y && !en_plan) installees.push(montant(entre(l, d.t0 + 59, d.t0 + 89), "ensemble"));
  }
  return { risque, baisse, demarrage, valeur: installees.length ? ml.mediane(installees) : null };
}

function table(nom, parametres, observations, fige = false) {
  // retours et gains : les tranches sont aussi dans mesures.table, lisible en base hors de la nuit (inscription manuelle, synthèse).
  return { nom, parametres, observations, fige, fiable: observations > 0,
    mesures: ["retours", "gains"].includes(nom) ? { table: parametres } : {} };
}

function gestes(inscriptions) {
  const lignes = [];
  for (const motif of [...Object.keys(urgences), "manuel"]) {
    const lots = new Map();
    for (const i of inscriptions) if (i.motif === motif && i.sortie && !i.temoin && contactee(i)) ajouterLigne(lots, i.plan, i);
    for (const [plan, lot] of lots) {
      const succes = lot.filter(i => i.statut === "reussi").length;
      const taux = succes / lot.length, avec = lot.filter(i => i.attendu != null);
      const attendu = avec.length ? somme(avec, i => i.attendu) / avec.length : null;
      lignes.push({ plan, motif, succes, ...ml.estimerTaux(succes, lot.length), observe: taux, attendu,
        net: attendu == null ? null : taux - attendu });
    }
  }
  return table("gestes", lignes, somme(lignes, g => g.essais));
}

function gains(croissance, series) {
  const source = croissance.fiable ? "modele" : "regle";
  const groupes = croissance.mesures.tranches[source];
  const cle = source === "modele" ? "s" : "regle";
  const tries = [...croissance.scores].sort((a,b) => a[cle] - b[cle]);
  let rang = 0, limite = groupes[0]?.effectif;
  const indices = new Map();
  const lots = groupes.map(() => []);
  for (const [i, o] of tries.entries()) {
    if (i === limite) limite += groupes[++rang].effectif;
    const l = series.get(o.id), t = o.t;
    const base = montant(entre(l, t - 120, t - 30), "ensemble") / 3;
    if (!indices.has(t)) indices.set(t, [60, 90].map(h => indiceMarche(series, t, t + h, "ensemble") ?? 1));
    const ecarts = indices.get(t).map((indice, k) => {
      const j = t + 60 + 30 * k, ca = montant(entre(l, j - 30, j), "ensemble");
      return { reussi: ca >= 1.15 * base * indice, gain: ca - base * indice };
    });
    lots[rang].push({ y: Number(ecarts.some(e => e.reussi)), gain: ecarts[1].gain });
  }
  return table("gains", groupes.map((g, i) => {
    const lot = lots[i], reussites = lot.filter(o => o.y);
    return { de: g.de, a: g.a, source, frequence: g.frequence, effectif: lot.length,
      attendu: lot.length ? reussites.length / lot.length : null,
      gain: reussites.length ? ml.mediane(reussites.map(o => o.gain)) : null };
  }), croissance.scores.length);
}

function ouvertures(ctx, pop, fin) {
  const lignes = [];
  for (const [odoo, f] of ctx.fiches) {
    if (!f.inscrit_le || f.etat !== "eligible") continue;
    const id = ctx.parOdoo.get(odoo);
    if (id != null && (!pop.series.has(id) || pop.fiches.get(id).c.odoo_id !== odoo)) continue;
    if (id == null && f.departement && !TERRITOIRE_ANNUAIRE.includes(f.departement)) continue;
    const date = id == null ? f.premiere_facture : pop.fiches.get(id).fiche.premiere_facture;
    const t = jourIndex(f.inscrit_le), premier = date ? jourIndex(date) :
      positives(pop.series.get(id) ?? [])[0]?.[0];
    const delai = premier <= fin ? premier - t : null;
    if (t <= fin && !(delai < 0)) lignes.push({ id, t, age: fin - t, delai });
  }
  return lignes;
}

function probabiliteRetour(lignes, motif, valeur) {
  if (motif === "risque") return tranche(lignes?.filter(g => g.motif === motif), valeur)?.attendu ?? null;
  return lignes?.find(g => g.motif === motif && valeur >= g.de && (g.a == null || valeur <= g.a))?.attendu ?? null;
}

function retours(ctx, pop, ouvertures, risque, premier, fin, enPlan, fige) {
  const lignes = [];
  const ajouter = (motif, bornes) => {
    const groupes = bornes.map(([de, a]) => ({ plan: planDe(motif), motif, de, a, effectif: 0, positifs: 0 }));
    lignes.push(...groupes);
    return groupes;
  };
  const duree = (plan, defaut) => ctx.plans?.find(p => p.code === plan)?.reglages?.duree_max_jours ?? defaut;
  const horizon = duree("lancement", 90);
  for (const motif of inscrites) {
    const groupes = ajouter(motif, ages.map((a, i) => [i ? ages[i - 1] + 1 : 0, a]));
    for (const g of groupes) for (const o of ouvertures) {
      if (o.age < g.de + horizon || (o.delai != null && o.delai <= g.de) || enPlan(o.id, o.t + g.de, horizon)) continue;
      g.effectif++;
      if (o.delai != null && o.delai <= g.de + horizon) g.positifs++;
    }
  }
  for (const motif of ["perdue", "essai"]) ajouter(motif, [[60, 89], [90, null]]);
  ajouter("silence", [[31, 44], [45, 59]]);
  for (const motif of ["decrochage", "baisse", "gamme", "a_consolider"]) ajouter(motif, [[0, null]]);
  const tranches = risque?.mesures.tranches?.modele ?? [];
  const groupesRisque = ajouter("risque", tranches.length ? tranches.map(g => [g.de, g.a]) : [[0, 1]]);
  for (const o of risque?.scores ?? []) {
    if (o.t + 45 > fin) continue;
    const g = tranche(groupesRisque, o.s);
    g.effectif++;
    g.positifs += Number(positives(entre(pop.series.get(o.id), o.t + 15, o.t + 45)).length > 0);
  }
  for (let t = premier + 60; t + 30 <= fin; t += 7) {
    ctx.budget?.verifier();
    const indices = indicesDuJour(pop.series, t, t);
    const futurs = [30, 60].map(h => indicesDuJour(pop.series, t, t + h));
    for (const [id, l] of pop.series) {
      const { colonnes: c, bases } = situation(l, t, pop.fiches.get(id).fiche, indices, ctx.reglages.fermeture);
      const motif = motifPrincipal(c, false);
      if (!motif || !["perdue","essai","silence","gamme","decrochage","baisse","a_consolider"].includes(motif)) continue;
      const retour = ["perdue","essai","silence"].includes(motif);
      const h = retour ? duree("reconquete", 60) : 60;
      if (t + h > Math.min(fin, pop.fiches.get(id).limite) || enPlan(id, t, h)) continue;
      const g = lignes.find(g => g.motif === motif && c.recence >= g.de && (g.a == null || c.recence <= g.a));
      if (!g || c.recence == null) continue;
      const reussi = retour ? positives(entre(l, t, t + h)).length > 0 : futurs.some((indices, i) => {
        const mois = entre(l, t + 30 * i, t + 30 * (i + 1));
        if (motif === "a_consolider") return montant(mois, "ensemble") >= 1500 && positives(mois).length >= 4;
        const gamme = motif === "gamme" ? c.gammes[0] : "ensemble";
        return montant(mois, gamme) >= (gamme === "ensemble" ? 0.85 * c.base_mensuelle : 0.6 * bases[gamme]) * indices[gamme];
      });
      g.effectif++;
      if (reussi) g.positifs++;
    }
  }
  const groupes = [...new Set(lignes.map(g => g.motif))].flatMap(m => fusionner(lignes.filter(g => g.motif === m)));
  return table("retours", groupes.map(g => ({ ...g, attendu: g.effectif ? g.positifs / g.effectif : null })),
    somme(groupes, g => g.effectif), fige);
}

// Références sans action : refaites tant qu'aucun plan n'a démarré, figées à la première nuit saine qui suit un démarrage (7.6).
const references = ["activation", "retours"];
const noms = ["risque", "baisse", "croissance", "demarrage", "affinite", "activation", "retours", "gains", "gestes"];
async function charger(ctx, ligne) {
  const fichier = await ctx.series.lireModele(ligne.nom);
  const valide = fichier && fichier.empreinte === ligne.empreinte;
  ctx.modeles[ligne.nom] = { parametres: valide ? fichier.parametres : null, fiable: Boolean(valide && ligne.fiable),
    entraine_le: ligne.entraine_le, mesures: ligne.mesures };
}

export async function entrainerModeles(ctx) {
  const actifs = await ctx.stock.toutes("modeles", { actif: "eq.true" });
  ctx.modeles = {};
  const date = ctx.aujourdhui ?? ctx.date;
  for (const ligne of actifs) if (noms.includes(ligne.nom)) await charger(ctx, ligne);
  // Une nuit coupée ou suspendue, ou des volumes non vérifiés (7.6), ne figent rien : une table figée ne se remplace plus.
  const { coupeCircuit, suspendu, volumesVerifies } = ctx.etat ?? {};
  const figer = volumesVerifies && !coupeCircuit && !suspendu && ctx.plans.some(p => p.etat !== "preparation");
  const dus = noms.filter(nom => {
    const ancien = actifs.find(m => m.nom === nom);
    if (ancien?.fige) return false;
    if (!ancien || ctx.entrainer) return true;
    // Des ventes incomplètes ne remplacent pas un calcul existant ; une référence attend en plus des volumes vérifiés.
    if (coupeCircuit || (references.includes(nom) && !volumesVerifies)) return false;
    return (figer && references.includes(nom)) || jourIndex(date) - jourIndex(ancien.entraine_le) > 7;
  });
  if (actifs.some(a => a.fiable && !a.fige && !dus.includes(a.nom))) {
    const nuit = await premierPassage(ctx.stock, { mode: "eq.nuit", statut: "eq.termine" });
    for (const [nom, date] of Object.entries(nuit?.bilan?.effectifs?.modeles_conserves ?? {})) {
      const m = ctx.modeles[nom];
      if (m && m.entraine_le === date) m.mesures = { ...m.mesures, conserve: true };
    }
  }
  const modeles = [];
  if (!dus.length) return { modeles };
  const manifeste = await ctx.series.manifeste();
  const mois = Object.keys(manifeste?.mois ?? {}).sort()[0];
  if (!mois) throw erreurCrm(503, "Historique indisponible.");
  const premier = debut(mois), fin = jourIndex(ctx.date), pop = population(ctx, true);
  const { inscriptions, enPlan } = await historique(ctx);
  const nouveaux = {};
  if (dus.some(n => ["risque","baisse","demarrage","retours"].includes(n))) {
    const obs = photos(pop, premier, fin, enPlan);
    for (const [nom, horizon] of [["risque",45], ["baisse",56], ["demarrage",90]]) {
      if (!dus.includes(nom) && !(nom === "risque" && dus.includes("retours"))) continue;
      ctx.budget?.verifier();
      nouveaux[nom] = apprendre(nom, obs[nom], { horizon, fin, moisEssai: nom === "demarrage" ? 9 : 6 }, ctx.reglages.risque);
      if (nom === "demarrage") nouveaux[nom].mesures.valeur_installee = obs.valeur;
    }
  }
  if (dus.some(n => ["croissance","gains","affinite"].includes(n))) {
    const calcul = dus.includes("croissance") || dus.includes("gains");
    const detail = await detailProduits(ctx, pop, premier, fin, enPlan, calcul);
    if (calcul) {
      nouveaux.croissance = apprendre("croissance", detail.observations, { horizon: 90, fin, l2: 10 });
      if (dus.includes("gains")) nouveaux.gains = gains(nouveaux.croissance, pop.series);
    }
    if (dus.includes("affinite")) nouveaux.affinite = affinite(detail, fin, enPlan);
  }
  if (dus.includes("activation") || dus.includes("retours")) {
    const borne = Math.min(fin, ctx.reglages.service_le ? jourIndex(ctx.reglages.service_le) - 1 : fin);
    const fiches = ouvertures(ctx, pop, borne);
    if (dus.includes("activation")) {
      const sansPlan = fiches.filter(o => !enPlan(o.id, o.t, o.delai ?? o.age));
      const tranches = ages.map(seuil => {
        const observables = sansPlan.filter(o => o.age >= seuil + 30);
        return ml.tableActivation(observables.filter(o => o.delai != null).map(o => o.delai),
          observables.filter(o => o.delai == null).map(o => o.age), [seuil])[0];
      });
      nouveaux.activation = table("activation", tranches, sansPlan.filter(o => o.age >= ages[0] + 30).length, figer);
    }
    if (dus.includes("retours")) nouveaux.retours = retours(ctx, pop, fiches, nouveaux.risque, premier, borne, enPlan, figer);
  }
  if (dus.includes("gestes")) nouveaux.gestes = gestes(inscriptions);
  for (const nom of dus) {
    ctx.budget?.verifier();
    const m = nouveaux[nom];
    delete m.scores;
    const positifs = m.mesures.positifs_essai ?? m.mesures.nouvelles_acheteuses;
    if (ctx.modeles[nom]?.fiable && (positifs < 10 || (nom === "gains" && nouveaux.croissance?.mesures.positifs_essai < 10))) {
      const actif = ctx.modeles[nom];
      actif.mesures = { ...actif.mesures, conserve: true };
      continue;
    }
    const { empreinte } = await ctx.series.ecrireModele(nom, m.parametres);
    const { observations, mesures, fiable, fige } = m;
    try {
      await ctx.stock.activerModele({ nom, observations, mesures, fiable, fige, empreinte, entraine_le: date });
    } catch (e) {
      if (!references.includes(nom) || e.status !== 409) throw e;
      const [active] = await ctx.stock.toutes("modeles", { actif: "eq.true", nom: "eq." + nom });
      if (active) await charger(ctx, active);
      continue;
    }
    ctx.modeles[nom] = { parametres: m.parametres, fiable, entraine_le: date, mesures };
    modeles.push(m);
  }
  return { modeles };
}

function noter(score, nom, modele, traits) {
  if (!traits) return;
  const { x, regle } = traits;
  if (!Number.isFinite(regle)) return;
  const source = modele?.fiable && modele.parametres?.poids ? "modele" : "regle";
  const valeur = source === "modele" ? ml.probabilite(modele.parametres, x) : regle;
  const groupe = tranche(modele?.mesures?.tranches?.[source], valeur);
  score.modeles[nom] = source === "modele" ? { source } : { source, regle };
  if (!groupe) return;
  score[nom] = source === "modele" ? valeur : groupe.frequence;
  if (nom === "risque") score.risque_frequence = groupe.frequence;
}

function motifPrincipal(c, fiable, reprise = false) {
  if (c.etape_vie === "perdue") return "perdue";
  if (c.etape_vie === "essai_sans_suite") return "essai";
  if (c.alerte) return c.alerte;
  if (fiable && !reprise && c.risque != null && c.risque_nuits_fort >= 2) return "risque";
  if (c.etape_vie === "inscrite") {
    const age = c.modeles?.age_fiche;
    return age == null || age > 180 ? "a_trier" : inscrites[age < 30 ? 0 : age <= 90 ? 1 : 2];
  }
  if (["demarrage","a_consolider"].includes(c.etape_vie)) return c.etape_vie;
  return null;
}

function moyenneActive(l) {
  const mois = new Map();
  for (const v of l) ajouterLigne(mois, moisDe(v[0]), v);
  const actifs = [...mois.values()].filter(l => positives(l).length).slice(-3);
  return actifs.length ? somme(actifs, l => montant(l, "ensemble")) / actifs.length : null;
}

function conseiller(ctx, c, motif, l, bases) {
  c.motif_conseille = motif;
  if (!motif || motif === "a_trier") return;
  c.plan_conseille = planDe(motif);
  const { demarrage, croissance, retours, gains } = ctx.modeles;
  const mesures = demarrage?.mesures;
  const faible = c.demarrage != null && c.demarrage < mesures?.quartiles?.[1];
  c.modeles.classe_urgence = motif === "demarrage" && faible ? 2 : urgences[motif];
  let valeur = c.base_mensuelle, formule = "base_retours";
  const critere = inscrites.includes(motif) ? c.modeles.age_fiche : motif === "risque" ? c.risque : c.recence;
  let attendu = probabiliteRetour(retours?.parametres, motif, critere);
  let probabilite = attendu == null ? null : 1 - attendu;
  if (motif === "risque") {
    formule = "base_risque";
    probabilite = c.risque_frequence;
  } else if (["perdue","essai"].includes(motif)) {
    valeur = moyenneActive(l);
    formule = "mois_actifs";
  } else if (motif === "gamme") {
    valeur = bases[c.gammes[0]];
    formule = "gamme";
  } else if (c.plan_conseille === "lancement") {
    valeur = mesures?.valeur_installee ?? null;
    formule = "installee_retours";
    if (!inscrites.includes(motif)) {
      formule = "installee_demarrage";
      const p = c.demarrage ?? mesures?.taux_de_base;
      probabilite = p == null ? null : 1 - p;
      if (motif === "demarrage") attendu = p ?? null;
    }
  } else if (motif === "potentiel") {
    const table = gains?.parametres;
    const source = c.modeles.croissance?.source;
    const g = c.croissance == null || (table?.[0]?.source && table[0].source !== source)
      ? null : tranche(table, c.modeles.croissance?.regle ?? c.croissance);
    attendu = g?.attendu ?? null;
    probabilite = c.croissance ?? croissance?.mesures?.taux_de_base ?? null;
    formule = g?.gain != null ? "gain_median" : "hypothese_depart";
    valeur = g?.gain ?? (ctx.reglages.objectifs?.part_ecart ?? 0.25) * c.ecart_semblables;
  }
  c.modeles.attendu = attendu;
  c.modeles.enjeu = { formule, valeur, probabilite };
  c.enjeu = valeur == null || probabilite == null ? null : valeur * probabilite;
}

const explications = {
  jours_factures: "Le nombre de jours facturés compte dans la prévision.",
  recence: "Le délai depuis la dernière commande compte dans la prévision.",
  recence_sur_rythme: "Le délai entre commandes change par rapport au rythme habituel.",
  tendance_jours: "La fréquence des commandes a changé.",
  tendance_ca: "Le montant des commandes évolue ces dernières semaines.",
  irregularite: "Les commandes sont irrégulières d’une semaine à l’autre.",
  semaines_vides: "Certaines semaines restent sans commande.",
  plus_long_silence: "Les commandes ont connu une interruption.",
  tendance_lignes: "Le nombre de lignes facturées évolue.",
  ecart_semblables: "Des pharmacies semblables commandent davantage.",
  ecart_fond_semblables: "Le fond de rayon diffère de celui de pharmacies semblables."
};
function expliquer(c, situation, traits, modeles, jumelle) {
  const phrases = [];
  const duree = n => n + (n > 1 ? " jours." : " jour.");
  if (jumelle) phrases.push("Fiche jumelle possible");
  if (situation.fermeture) phrases.push(situation.fermeture === "en_cours" ? "Fermeture possible" : "Reprise après fermeture");
  if (c.etape_vie === "inscrite") {
    phrases.push("Aucune commande enregistrée.", c.modeles.age_fiche == null ? "Date d’ouverture inconnue." :
      "Fiche ouverte depuis " + duree(c.modeles.age_fiche));
  } else {
    phrases.push(c.recence == null ? "Aucune facture récente." : c.recence ?
      "Aucune commande depuis " + duree(c.recence) : "Dernière commande le jour du calcul.");
    if (c.etape_vie === "demarrage" && c.anciennete < 21) phrases.push("Trop tôt pour conclure.");
    if (c.alerte === "gamme") phrases.push("Les achats ont fortement diminué dans une gamme.");
    if (["baisse","decrochage"].includes(c.alerte)) phrases.push("Les achats courants sont en dessous du rythme attendu.");
    const factures = situation.jours > 1 ? situation.jours + " jours facturés" :
      situation.jours ? "1 jour facturé" : "Aucun jour facturé";
    phrases.push(factures + " sur les trente derniers jours.");
    const nom = !c.motif_conseille || c.motif_conseille === "potentiel" ? "croissance" : c.plan_conseille === "lancement" ? "demarrage" :
      c.alerte === "baisse" ? "baisse" : "risque";
    if (c.modeles[nom]?.source === "modele" && traits[nom]) {
      const raisons = ml.raisons(modeles[nom].parametres, traits[nom].x, ml["NOMS_" + nom.toUpperCase()] ?? ml.NOMS_RISQUE, // « baisse » emploie les variables du risque
        { sens: nom === "demarrage" ? -1 : 1, nombre: 2 });
      for (const r of raisons) if (explications[r.variable]) phrases.push(explications[r.variable]);
    }
  }
  return phrases.slice(0, 4);
}

function recommandations(ctx, etats, classerProduit) {
  const achats = new Map();
  for (const [id, a] of ctx.achats ?? []) achats.set(id, panier(a));
  const produits = new Map();
  for (const [id, p] of ctx.produits ?? []) if (classerProduit(p) === "hors_medicament")
    produits.set(id, { id, cip: p.cip, nom: p.nom });
  const aff = ctx.modeles.affinite;
  const proches = aff?.parametres?.proches;
  const affinite = aff?.fiable && proches ? { proches: new Map([...proches].map(([p, v]) => [p, new Map(v)])) } : null;
  const coordonnees = [...etats.values()].map(e => [e.id, [e.chers, e.glp, e.anciennete / 30].map(v => Math.log1p(Math.max(0, v)))]);
  const ecarts = [0,1,2].map(k => {
    const moyenne = somme(coordonnees, v => v[1][k]) / coordonnees.length;
    return Math.sqrt(somme(coordonnees, v => (v[1][k] - moyenne) ** 2) / coordonnees.length) || 1;
  });
  const positions = new Map(coordonnees);
  return id => {
    if (!produits.size) return [];
    const deja = achats.get(id) ?? new Set(), rangs = new Map();
    if (affinite) {
      for (const p of produits.keys()) if (!deja.has(p)) {
        const valeur = ml.scoreAffinite(affinite, deja, p);
        if (valeur > 0) rangs.set(p, valeur);
      }
    } else {
      const x = positions.get(id);
      const voisins = coordonnees.filter(([autre]) => autre !== id).map(([autre, y]) =>
        [autre, x ? somme(y, (v, k) => ((v - x[k]) / ecarts[k]) ** 2) : 0]);
      for (const [autre] of voisins.sort((a,b) => a[1] - b[1]).slice(0, 25))
        for (const p of achats.get(autre) ?? []) if (!deja.has(p) && produits.has(p)) rangs.set(p, (rangs.get(p) ?? 0) + 1);
    }
    return [...rangs].sort((a,b) => b[1] - a[1]).slice(0, 5).map(([p]) => produits.get(p));
  };
}

function ligneVide(compte_id, exclusion) {
  return { compte_id, exclusion, etape_vie: null, alerte: null, gammes: [], recence: null, anciennete: null,
    ca_30: null, courant_30: null, base_mensuelle: null, indice: null, risque: null, risque_niveau: null,
    risque_frequence: null, risque_nuits_fort: 0, baisse: null, croissance: null, demarrage: null, activation: null,
    ecart_semblables: null, ecart_detail: [], enjeu: null, plan_conseille: null, motif_conseille: null,
    raisons: [], produits: [], modeles: {}, joignable: { email: 0, whatsapp: false, push: false, site: false } };
}

function arrondirScore(c) {
  const arrondir = (objet, cle, decimales) => {
    if (objet[cle] != null) objet[cle] = Number(objet[cle].toFixed(decimales));
  };
  for (const k of ["ca_30","courant_30","base_mensuelle","ecart_semblables","enjeu"]) arrondir(c, k, 2);
  for (const k of ["risque","risque_frequence","baisse","croissance","demarrage","activation"]) arrondir(c, k, 4);
  for (const detail of c.ecart_detail) {
    arrondir(detail, "ecart", 2);
    arrondir(detail, "repere", 2);
  }
  arrondir(c.modeles, "attendu", 4);
  if (c.modeles.enjeu) {
    arrondir(c.modeles.enjeu, "valeur", 2);
    arrondir(c.modeles.enjeu, "probabilite", 4);
  }
}

function bilanScores(ctx, scores, t) {
  const modeles_conserves = {};
  for (const [nom, m] of Object.entries(ctx.modeles)) if (m.mesures?.conserve) modeles_conserves[nom] = m.entraine_le;
  const bilan = { modeles_conserves, etape_vie: {}, alerte: {}, plan_conseille: {}, exclusion: {}, enjeu: {}, inscrites: {} };
  const ajouter = (g, k, n = 1) => { if (k) g[k] = (g[k] ?? 0) + n; };
  for (const c of scores) {
    for (const k of ["etape_vie","alerte","exclusion"]) ajouter(bilan[k], c[k]);
    if (c.plan_conseille) {
      const g = bilan.plan_conseille[c.plan_conseille] ??= {};
      ajouter(g, c.motif_conseille);
      ajouter(bilan.enjeu, c.motif_conseille, c.enjeu ?? 0);
    }
  }
  for (const [odoo, f] of ctx.fiches ?? []) if (!ctx.parOdoo.has(odoo) && f.etat === "eligible" && !f.premiere_facture &&
    (!f.departement || TERRITOIRE_ANNUAIRE.includes(f.departement))) {
    ajouter(bilan.inscrites, trancheAge(t - jourIndex(f.inscrit_le)) ?? "a_trier");
  }
  return bilan;
}

export async function calculerScores(ctx) {
  const t = jourIndex(ctx.date), { series, fiches } = population(ctx);
  const modules = ctx.deps.modules;
  const { classerProduit } = modules?.promotions ?? await import("./_crm-promotions.js");
  const lignes = new Map();
  for (const ligne of await ctx.lireLignes({ depuis: dateDe(t - 59), jusqua: ctx.date }))
    ajouterLigne(lignes, idDe(ctx, ligne[1]), ligne);
  const etats = new Map(croissance(series, lignes, t).map(e => [e.id, e]));
  lignes.clear();
  const recommander = recommandations(ctx, etats, classerProduit);
  const indices = indicesDuJour(series, t, t);
  const modeles = ctx.modeles, seuils = ctx.reglages.risque;
  const scores = [], candidats = [];
  const historiques = [...fiches.values()].filter(v => v.fiche?.premiere_facture || v.l?.some(j => j[CA] > 0));
  for (const [id, { c: compte, fiche, l, exclusion, precedent }] of fiches) {
    if (precedent) {
      // F2 retire les comptes absents du lot publié.
      const ligne = ligneVide(id, null);
      for (const k of Object.keys(ligne)) if (Object.hasOwn(precedent, k)) ligne[k] = precedent[k];
      scores.push(ligne);
      continue;
    }
    const c = ligneVide(id, exclusion);
    scores.push(c);
    if (exclusion) {
      c.raisons = ["Fiche écartée du calcul.", "Aucun plan conseillé."];
      continue;
    }
    const s = situation(l, t, fiche, indices, ctx.reglages.fermeture);
    Object.assign(c, s.colonnes);
    c.modeles.age_fiche = fiche.inscrit_le ? Math.max(0, t - jourIndex(fiche.inscrit_le)) : null;
    if (c.etape_vie === "inscrite" && modeles.activation?.parametres)
      c.activation = ml.chanceActivation(modeles.activation.parametres, c.modeles.age_fiche);
    const r = ml.traitsRisque(l, t, { service: 0.9 }), e = etats.get(id);
    const d = c.anciennete >= 21 ? ml.traitsDemarrage(l, { fenetre: 21 }) : null;
    const traits = { risque: r, baisse: r?.referenceCourant >= 1500 ? { x: r.x, regle: -r.x[3] } : null,
      croissance: e && { x: e.x, regle: e.x[4] }, demarrage: d && d.t0 + 21 <= t &&
        (!fiche.premiere_facture || d.t0 === jourIndex(fiche.premiere_facture)) ? { x: d.x, regle: d.jf } : null };
    for (const nom of Object.keys(traits)) noter(c, nom, modeles[nom], traits[nom]);
    if (c.risque != null) c.risque_niveau = c.risque >= (seuils?.fort ?? 0.2) ? "fort" :
      c.risque >= (seuils?.moyen ?? 0.05) ? "moyen" : "faible";
    if (c.risque_niveau === "fort") {
      const precedent = ctx.scoresPrecedents.get(id);
      const ecart = precedent?.date_calcul ? t - jourIndex(precedent.date_calcul) : 1;
      c.risque_nuits_fort = ecart === 0 ? Math.max(1, precedent.risque_nuits_fort) :
        1 + (ecart === 1 ? precedent?.risque_nuits_fort ?? 0 : 0);
    }
    c.ecart_semblables = e?.ecart ?? 0;
    if (e) c.ecart_detail = [{ famille: "ensemble", ecart: e.ecart, repere: e.potentiel },
      { famille: "fond", ecart: e.ecartFond, repere: e.potentielFond }]
      .filter(v => v.ecart > 0).sort((a,b) => b.ecart - a.ecart);
    const reprise = s.fermeture === "reprise"; // Pas de risque tant que la fermeture pèse sur le calcul.
    const fermee = reprise || s.fermeture === "en_cours"; // Ni de développement, pendant la fermeture non plus.
    const motif = motifPrincipal(c, c.modeles.risque?.source === "modele", reprise);
    const jumelle = planDe(motif) === "lancement" && historiques.some(({ c: autre }) =>
      autre.id !== compte.id && ((compte.cip && compte.cip === autre.cip) || adressesProches(compte, autre)));
    if (!motif && !fermee) candidats.push(c);
    else if (motif && !jumelle) conseiller(ctx, c, motif, l, s.bases);
    c.raisons = expliquer(c, s, traits, modeles, jumelle);
    c.produits = recommander(id);
  }
  const rang = c => (c.croissance ?? 1) * c.ecart_semblables;
  candidats.sort((a,b) => rang(b) - rang(a) || b.ecart_semblables - a.ecart_semblables ||
    (b.croissance != null && a.croissance != null ? (b.modeles.croissance?.regle ?? 0) - (a.modeles.croissance?.regle ?? 0) : 0));
  const taille = ctx.plans.find(p => p.code === "developpement")?.reglages?.taille_max ?? 80;
  for (const c of candidats.slice(0, taille)) conseiller(ctx, c, "potentiel");
  for (const c of scores) arrondirScore(c);
  const effectifs = bilanScores(ctx, scores, t);
  ctx.scores = new Map(scores.map(c => [c.compte_id, c]));
  ctx.bilan.effectifs = effectifs;
  return { scores, effectifs };
}

const signaux = ["reprise_bloquee", "coupe_circuit", "series_en_retard", "sorties_en_masse", "entrees_en_masse",
  "sans_responsable", "memoire", "journal_lourd", "mois_lourd", "series_illisibles"];
const premierPassage = async (stock, filtres) => (await stock.requete("moteur_passages",
  { ...filtres, order: "debut.desc,id.desc", limit: 1 })).lignes[0] ?? null;

async function enCours(stock, date) {
  const p = await premierPassage(stock, { mode: "in.(nuit,reprise)", statut: "eq.en_cours" });
  return p && date - Date.parse(p.debut) < 1200000 ? { mode: p.mode, debut: p.debut } : null;
}

function alerteEtat(nuit, terminee, reprise, avancee, signales, date) {
  if (["echec","abandonne"].includes(nuit?.statut)) return { niveau: "rouge", code: "nuit_echec" };
  if (terminee && date - Date.parse(terminee.fin ?? terminee.debut) > 30 * 3600000 && estOuvre(jourParis(date)))
    return { niveau: "rouge", code: "nuit_absente" };
  if (reprise && !reprise.bloquee && !reprise.terminee && avancee && date - Date.parse(avancee) > 1800000)
    return { niveau: "orange", code: "reprise_interrompue" };
  const code = signaux.find(c => signales.includes(c) || (c === "reprise_bloquee" && reprise?.bloquee));
  return code ? { niveau: "orange", code } : null;
}

async function etat({ stock, deps, maintenant }) {
  if (!await stock.schemaLot()) return { schema: false };
  const date = maintenant();
  const { creerSeriesCrm } = deps.modules?.series ?? await import("./_crm-series.js");
  const magasin = creerSeriesCrm(deps);
  const illisible = Symbol();
  async function lire(lecture) {
    try { return await lecture(); }
    catch { return illisible; }
  }
  const [reglages, sante, r, dernier, nuit, terminee, en_cours, actifs, scores] = await Promise.all([
    stock.reglagesMoteur(), lire(() => magasin.sante()), lire(() => magasin.lireEtat("reprise")), premierPassage(stock, {}),
    premierPassage(stock, { mode: "eq.nuit" }), premierPassage(stock, { mode: "eq.nuit", statut: "eq.termine" }),
    enCours(stock, date), stock.toutes("modeles", { actif: "eq.true" }),
    stock.toutes("scores", { select: "date_calcul", order: "compte_id.asc" })
  ]);
  const bilan = dernier?.bilan ?? {}, signalements = [...(bilan.signalements ?? [])];
  const series = sante === illisible ? null : sante;
  if ((sante === illisible || r === illisible) && !signalements.includes("series_illisibles"))
    signalements.push("series_illisibles");
  const reprise = r === illisible ? null : { terminee: !!r?.terminee, fenetres_faites: r?.fenetres_faites?.length ?? 0, total: r?.total ?? 13,
    derniere_avancee: r?.derniere_avancee ?? null,
    bloquee: !r?.terminee && (r?.tentatives >= 3 || signalements.includes("reprise_bloquee")) };
  let avancee = r?.derniere_avancee;
  if (!avancee && r?.lancee_le) avancee = (await premierPassage(stock, { mode: "eq.reprise" }))?.debut ?? r.lancee_le;
  const etapes = (bilan.etapes ?? []).map(({ etape, statut, code, duree_ms }) => ({ etape, statut, code, duree_ms }));
  return { schema: true, suspendu: reglages.moteur.suspendu, donnees_du: scores[0]?.date_calcul ?? null,
    dernier: dernier && { mode: dernier.mode, statut: dernier.statut, debut: dernier.debut, fin: dernier.fin,
      erreur_code: dernier.erreur_code, signalements, etapes }, en_cours, reprise, series,
    modeles: actifs.map(({ nom, entraine_le, fiable, fige, mesures }) =>
      ({ nom, entraine_le, fiable, fige, essai: mesures.essai ?? null, conserve: !!mesures.conserve || (entraine_le != null && terminee?.bilan?.effectifs?.modeles_conserves?.[nom] === entraine_le) })),
    memoire_mo: bilan.memoire_mo ?? null,
    comptes_crees: terminee?.bilan?.etapes?.find(e => e.etape === "comptes")?.compteurs?.crees ?? 0,
    alerte: alerteEtat(nuit, terminee, reprise, avancee, signalements, date) };
}

async function compte({ stock, deps, b, u }) {
  const id = valider(uuid, b.id), compte_id = "eq." + id;
  const vide = { calcule: false, score: null, inscription: null, historique: [], fusion: { vers: null, depuis: [] },
    doublon_possible: false, derniers_contacts: [], activite: null };
  if (!await stock.schemaLot()) return vide;
  const { derniersContacts } = deps.modules?.canaux ?? await import("./_crm-canaux.js");
  const [fiche, scores, inscriptions, depuis, doublons, contacts, modeles, actions] = await Promise.all([
    stock.lire("comptes", id), stock.toutes("scores", { compte_id, order: "compte_id.asc" }),
    stock.toutes("plan_inscriptions", { compte_id, order: "entree.desc,id.asc" }),
    stock.toutes("comptes", { fusion_vers: compte_id, select: "id,nom" }),
    stock.requete("rapprochements", { compte_propose: compte_id, statut: "eq.a_valider", select: "id", limit: 1 }),
    derniersContacts({ stock, compte_id: id, limite: 5 }),
    stock.requete("modeles", { nom: "eq.risque", actif: "eq.true", select: "mesures", limit: 1 }),
    stock.toutes("activites", { compte_id, statut: "eq.a_faire", origine: "eq.plan", select: "id,inscription_id,titre,echeance" })
  ]);
  if (!fiche) throw erreurCrm(404, "Compte introuvable.");
  const inscription = inscriptions.find(i => !i.sortie) ?? null;
  const score = scores[0] ? { ...scores[0], risque_taux_de_base: modeles.lignes[0]?.mesures?.taux_de_base ?? null } : null;
  return masquer(u, { calcule: !!score, score, inscription, historique: inscriptions.filter(i => i.sortie),
    fusion: { vers: fiche.fusion_vers ?? null, depuis }, doublon_possible: doublons.lignes.length > 0,
    derniers_contacts: contacts.slice(0, 5), activite: inscription ? actions.find(a => a.inscription_id === inscription.id) ?? null : null });
}

const vide = z.strictObject({});
const lancement = z.strictObject({ entrainer: z.boolean().optional() });
const reprise = z.strictObject({ tout_refaire: z.boolean().optional(), confirmation: z.literal("TOUT REFAIRE").optional() })
  .refine(d => !d.tout_refaire || d.confirmation === "TOUT REFAIRE", { path: ["confirmation"] });

export async function traiter(requete) {
  const { verbe, stock, deps, b, u, maintenant, event } = requete;
  valider(vide, b.filtres ?? {});
  if (["lancer", "reprise"].includes(verbe)) {
    if (estApercuCrm(event)) throw erreurCrm(409, "Indisponible sur un aperçu : rien n'est envoyé ni calculé ici.");
    const d = valider(verbe === "lancer" ? lancement : reprise, b.donnees ?? {});
    const p = await enCours(stock, maintenant());
    if (p) {
      const { heure, minute } = partiesParis(p.debut);
      const hhmm = [heure, minute].map(n => String(n).padStart(2, "0")).join(":");
      throw erreurCrm(409, "Un calcul tourne depuis " + hhmm + ".");
    }
    const { lancerMoteur } = await import("./crm-indicateurs-background.js");
    delete d.confirmation;
    await lancerMoteur({ mode: verbe === "lancer" ? "nuit" : "reprise", ...d }, deps);
    return { statut: 202, donnees: { demande: true } };
  }
  valider(vide, b.donnees ?? {});
  if (verbe === "etat") return { donnees: await etat(requete) };
  if (verbe === "compte") return { donnees: await compte(requete) };
  if (!["suspendre","reprendre"].includes(verbe)) throw erreurCrm(400, "Action inconnue.");
  const suspendu = verbe === "suspendre";
  await stock.ecrireReglagesMoteur(valider(version, b.version), "suspendu", suspendu, u, "intelligence." + verbe);
  if (!suspendu) return { donnees: { suspendu, annonces_annulees: 0 } };
  const { suspendreEnvois } = deps.modules?.canaux ?? await import("./_crm-canaux.js");
  const { annonces_annulees } = await suspendreEnvois({ stock, deps, u, maintenant });
  return { donnees: { suspendu, annonces_annulees } };
}
