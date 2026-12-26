import { z } from "zod";
import { instantParis, jourParis, partiesParis } from "./_crm-calendrier.js";
import { peut, valider, voletDe } from "./_crm-regles.js";

const vide = z.strictObject({});

async function parId(stock, table, ids, colonnes) {
  const uniques = [...new Set(ids.filter(Boolean))], lots = [];
  for (let i = 0; i < uniques.length; i += 100) {
    lots.push(stock.toutes(table, { select: "id," + colonnes, id: `in.(${uniques.slice(i, i + 100).join(",")})` }));
  }
  return new Map((await Promise.all(lots)).flat().map(l => [l.id, l]));
}

async function mesActions(stock, email, date, jour, plans) {
  const lundi = new Date(jour);
  lundi.setUTCDate(lundi.getUTCDate() + 8 - (partiesParis(date).js || 7));
  const fin = instantParis(lundi.toISOString().slice(0, 10), "00:00");
  const { lignes, total } = await stock.requete("activites", {
    select: "id,version,type,canal,titre,echeance,tentative,compte_id,origine,inscription_id,rang_plan",
    assigne_email: "eq." + email, statut: "eq.a_faire", origine: "in.(plan,promotion)",
    echeance: "lt." + fin.toISOString(), order: "echeance.asc,id.asc", limit: 200,
  });
  const [comptes, inscriptions] = await Promise.all([
    parId(stock, "comptes", lignes.map(a => a.compte_id), "nom"),
    parId(stock, "plan_inscriptions", lignes.map(a => a.inscription_id), "plan,motif,sequence"),
  ]);
  const groupes = { retard: [], jour: [], semaine: [], total };
  for (const { inscription_id, ...a } of lignes) {
    const inscription = inscriptions.get(inscription_id), plan = plans.get(inscription?.plan);
    const j = jourParis(a.echeance);
    const groupe = j < jour ? "retard" : j === jour ? "jour" : "semaine";
    groupes[groupe].push({
      ...a, compte_nom: comptes.get(a.compte_id)?.nom ?? null, plan_nom: plan?.nom ?? null,
      volet: voletDe(plan?.modele, inscription?.motif), motif: inscription?.motif ?? null,
      etapes_total: inscription?.sequence.length ?? null,
    });
  }
  return groupes;
}

async function messagesDuJour(stock, u, jour) {
  const groupes = { a_valider: [], a_envoyer: [], a_marquer: [] };
  if (!peut(u, "marquer", "messages")) return groupes;
  const admin = u.role === "admin";
  const messages = await stock.toutes("messages", {
    select: "id,canal,date_prevue,titre,promotion_id,statut", date_prevue: "lte." + jour,
    statut: admin ? "in.(brouillon,valide,en_cours)" : "in.(valide,en_cours)", order: "date_prevue.asc,heure_prevue.asc,id.asc",
  });
  // Tout canal ajouté est manuel. Le mode des canaux de base ne peut pas changer.
  const aEnvoyer = ["email", "whatsapp", "telephone", "visite"];
  const promotions = await parId(stock, "promotions", messages.map(m => m.promotion_id), "nom");
  for (const { promotion_id, statut, ...m } of messages) {
    const ligne = { ...m, promotion_nom: promotions.get(promotion_id)?.nom ?? null };
    if (m.canal === "site") continue;
    if (statut === "brouillon" && admin && m.date_prevue === jour) groupes.a_valider.push(ligne);
    else if ((statut === "valide" && !aEnvoyer.includes(m.canal) && m.canal !== "push") || (statut === "en_cours" && m.canal === "whatsapp"))
      groupes.a_marquer.push(ligne);
    else if (statut === "valide" && admin && aEnvoyer.includes(m.canal))
      groupes.a_envoyer.push(ligne);
  }
  return groupes;
}

async function alertesDuJour(stock) {
  const comptes = await stock.toutes("comptes_suivi", {
    select: "id,nom,archive,statut,alerte,etape_vie,scores_du", scores_du: "not.is.null", order: "nom.asc,id.asc",
  });
  const groupe = () => ({ total: 0, lignes: [] });
  const alertes = { decrochage: groupe(), silence: groupe(), demarrage: groupe() };
  function ajouter(g, c) {
    g.total++;
    if (g.total <= 50) g.lignes.push({ id: c.id, compte_id: c.id, compte_nom: c.nom });
  }
  for (const c of comptes) {
    if (c.archive || c.statut === "hors_cible") continue;
    if (["decrochage", "silence"].includes(c.alerte)) ajouter(alertes[c.alerte], c);
    if (c.etape_vie === "demarrage") ajouter(alertes.demarrage, c);
  }
  return { calcule: comptes.length > 0, donnees_du: comptes[0]?.scores_du ?? null, alertes: comptes.length ? alertes : null };
}

async function pilotage({ stock, deps, maintenant, event, u }) {
  const objectifs = deps.modules?.objectifs ?? import("./_crm-objectifs.js");
  async function lire(nom, params) {
    try {
      const module = await objectifs;
      return await module[nom](params);
    } catch {
      return null;
    }
  }
  const [mois, decisions] = await Promise.all([
    lire("moisEnCours", { stock, deps, maintenant }),
    u.role === "admin" ? lire("aDecider", { stock, deps, maintenant, event }) : [],
  ]);
  return { mois, a_decider: decisions?.slice(0, 3) ?? null };
}

async function historiqueCharge(deps) {
  try {
    const series = deps.modules?.series ?? await import("./_crm-series.js");
    return (await series.creerSeriesCrm(deps).lireEtat("reprise"))?.terminee === true;
  } catch {
    return null;
  }
}

async function demarrage(stock, deps, plans, jour) {
  const tete = ["ca_total", "reconquete_retenues", "lancement_premieres_commandes", "developpement_gain"];
  const [historique, equipe, objectifs, { moteur }] = await Promise.all([
    historiqueCharge(deps),
    stock.toutes("equipe", { select: "capacite_jour", actif: "eq.true" }),
    stock.toutes("objectifs", { select: "periode,indicateur,statut", indicateur: `in.(${tete.join(",")})` }),
    stock.reglagesMoteur(),
  ]);
  const validations = new Map(), propositions = new Set();
  for (const { periode, indicateur, statut } of objectifs) {
    if (statut === "propose") propositions.add(periode);
    if (statut !== "valide") continue;
    if (!validations.has(periode)) validations.set(periode, new Set());
    validations.get(periode).add(indicateur);
  }
  const valides = [...validations].some(([periode, codes]) => codes.size === tete.length && !propositions.has(periode));
  const n = equipe.filter(m => m.capacite_jour != null).length;
  const repartition = "Équipe et répartition réglées" + (n === equipe.length ? "" :
    ` : ${n} personne${n > 1 ? "s" : ""} sur ${equipe.length} ${n > 1 ? "ont" : "a"} une capacité`);
  const politique = moteur.information.politique_publiee_le;
  const etape = (code, fait, texte, rubrique, sous_vue = null) => ({ code, fait, texte, rubrique, sous_vue });
  const etapes = [
    etape("sql", true, "Script SQL joué", "Réglages", "calcul"),
    etape("historique", !!historique, historique === null ? "Vérifier le chargement de l'historique" : "Historique chargé", "Réglages", "calcul"),
    etape("repartition", equipe.some(m => m.capacite_jour > 0), repartition, "Réglages", "repartition"),
    etape("textes", plans.some(p => p.textes_relus_le), "Textes relus", "Plans d'action"),
    etape("objectifs", valides, "Objectifs validés", "Tableau de bord", "objectifs"),
    etape("politique", !!politique && politique <= jour, "Politique de confidentialité publiée (nécessaire pour les offres par WhatsApp et l'e-mail)", "Réglages", "canaux"),
    etape("plan", plans.some(p => p.demarre_le), "Premier plan démarré", "Plans d'action"),
  ];
  return { etapes, termine: etapes.every(e => e.fait || e.code === "politique") };
}

export async function traiter(requete) {
  const { stock, deps, u, b, maintenant } = requete;
  valider(vide, b.donnees ?? {});
  valider(vide, b.filtres ?? {});
  if (!await stock.schemaLot()) return { donnees: { schema: false } };
  const date = maintenant(), jour = jourParis(date);
  const plans = stock.toutes("plans", { select: "code,nom,modele,textes_relus_le,demarre_le" });
  const [actions, messages, alertes, objectifs, assistant] = await Promise.all([
    plans.then(lignes => mesActions(stock, u.email, date, jour, new Map(lignes.map(p => [p.code, p])))),
    messagesDuJour(stock, u, jour),
    alertesDuJour(stock),
    pilotage(requete),
    u.role === "admin" ? plans.then(lignes => demarrage(stock, deps, lignes, jour)) : null,
  ]);
  return { donnees: { schema: true, ...alertes, actions, messages, ...objectifs, demarrage: assistant } };
}
