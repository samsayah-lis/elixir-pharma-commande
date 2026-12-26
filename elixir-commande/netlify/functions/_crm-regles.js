// Contrat du lot 1 : docs/crm-conception.md. Logique pure, aucun accès réseau.
import { z } from "zod";

export const ROLES = ["admin", "commercial", "service_client", "lecture"];
export const STATUTS = ["prospect", "client", "ancien_client", "hors_cible"];
export const CHAMPS_CRM_COMPTE = ["notes", "etiquettes", "groupement", "logiciel", "email"];
export const CHAMPS_ODOO_COMPTE = ["nom", "odoo_id", "cip", "siret", "adresse", "code_postal", "ville", "departement", "telephone", "statut", "source"];
export const ETAPES = ["a_qualifier", "premier_contact", "rdv", "proposition", "ouverture_compte", "gagnee", "perdue"];
const courriel = v => String(v || "").trim().toLowerCase();
const identique = (a, b) => !!a && !!b && courriel(a) === courriel(b);
export const CODE = /^[a-z][a-z0-9_]{1,29}$/;
export const RESULTATS = ["joint","non_joint","interesse","commande","refus","rappeler","sans_suite","envoye"];
export const FREINS = ["prix","rupture","concurrent","logiciel","tresorerie","livraison","fermeture","autre"];
export const CANAUX_ACTIVITE = ["telephone","whatsapp","email","visite"];
export const CLES_MASQUEES_LECTURE = ["mobile","lien_whatsapp","lien_mailto"];
export const ACTEUR_SYSTEME = { id: "00000000-0000-4000-8000-000000000000", email: "" };
const hotes = ["commandes-elixir.netlify.app", "elixir-commande.expepharma.com"];
export const estApercuCrm = event => /^[a-z0-9-]+--commandes-elixir\.netlify\.app$/.test(String(event?.headers?.host || event?.headers?.Host || "").toLowerCase());
export function baseSiteCrm(env = process.env) {
  let h;
  try { h = new URL(String(env.URL || "")).hostname.toLowerCase(); } catch { /* absente */ }
  return `https://${hotes.includes(h) ? h : hotes[0]}`;
}
export const VOLETS = {
  reconquete: { perdues: ["perdue","essai"], a_retenir: ["silence","decrochage","baisse","gamme","risque"] },
  lancement: { comptes_ouverts: ["inscrite_recente","inscrite_tiede","inscrite_ancienne"], premiers_mois: ["demarrage","a_consolider"] },
};
export const voletDe = (modele, motif) => Object.entries(VOLETS[modele] || {}).find(([, motifs]) => motifs.includes(motif))?.[0] ?? null;

const gestes = {
  tous: {
    accueil: ["jour"], equipe: ["noms"], intelligence: ["etat","compte"], plans: ["synthese","lister","lire","action"],
    promotions: ["lister","lire","menus","candidats","produits","audience","mesure"], messages: ["lister","lire","apercu","envois"],
    canaux: ["etat"], objectifs: ["synthese","lister"],
  },
  equipe: { plans: ["controler"], messages: ["marquer"], oppositions: ["lister","creer"] },
  commercial: {
    plans: ["inscrire","suspendre","reprendre","sortir"], promotions: ["creer","modifier","decaler","dupliquer","proposer"],
    messages: ["creer","modifier","decaler","dupliquer"],
  },
  admin: {
    comptes: ["fusionner","defusionner","effacer_communications"], intelligence: ["lancer","reprise","suspendre","reprendre"],
    plans: ["enregistrer","demarrer","mettre_en_pause","dupliquer","transferer","replanifier"], promotions: ["cibler","archiver","suggerer"],
    messages: ["valider","envoyer","annuler"], oppositions: ["lever"], canaux: ["enregistrer","regler","ouvrir","fermer"],
    objectifs: ["enregistrer","valider","proposer"],
  },
};
const niveaux = new Map(Object.entries(gestes).flatMap(([niveau, objets]) =>
  Object.entries(objets).flatMap(([r, verbes]) => verbes.map(a => [`${r}.${a}`, niveau]))));
export const actionsLot = [...niveaux.keys()];
export function peut(u, action, ressource, r) {
  if (!ROLES.includes(u?.role)) return false;
  const admin = u.role === "admin", commercial = u.role === "commercial", service = u.role === "service_client";
  const niveau = niveaux.get(`${ressource}.${action}`);
  if (niveau) {
    if (ressource === "oppositions" && action === "creer" && r?.canal === "tous") return admin;
    return admin || niveau === "tous" || niveau === "equipe" && (commercial || service) || niveau === "commercial" && commercial;
  }
  if (ressource === "tableau") return ["synthese", "periode"].includes(action) || action === "marge" && admin;
  if (ressource === "accueil") return action === "synthese";
  if (ressource === "import_suivi") return admin && ["apercu", "appliquer"].includes(action);
  if (ressource === "annuaire") return admin && ["etat", "relancer"].includes(action);
  if (ressource === "rapprochements") return admin && ["lister", "valider", "rejeter", "defaire"].includes(action);
  if (ressource === "indicateurs") return action === "relancer" ? admin : ["compte", "global", "etat"].includes(action);
  if (ressource === "marge") return action === "lire" && admin;
  if (["equipe", "reglages", "journal"].includes(ressource)) {
    if (action === "chercher") return admin && ressource === "equipe";
    return admin && (ressource === "journal" ? action === "lister" : ["lire", "lister", "enregistrer"].includes(action));
  }
  if (!["comptes", "contacts", "activites", "opportunites", "ca"].includes(ressource)) return false;
  if (["lire", "lister"].includes(action)) return true;
  if (ressource === "comptes") {
    if (["attribuer", "archiver"].includes(action)) return admin;
    if (action === "modifier") return admin || commercial; // Les champs sont contrôlés dans l’API.
    return action === "creer" && (admin || (commercial && r?.statut === "prospect" && !r?.odoo_id));
  }
  if (ressource === "contacts") return ["creer", "modifier"].includes(action) && (admin || commercial || service);
  if (ressource === "activites") {
    if (action === "creer") return admin || commercial || service;
    return ["modifier", "terminer"].includes(action) && (admin || ((commercial || service) &&
      (identique(u.email, r?.auteur_email) || identique(u.email, r?.assigne_email))));
  }
  if (ressource === "opportunites") return ["creer", "modifier"].includes(action) &&
    (admin || (commercial && identique(u.email, r?.proprietaire_email)));
  return false;
}
const ressources = ["tableau", "accueil", "comptes", "contacts", "activites", "opportunites", "equipe", "reglages", "journal",
  "marge", "ca", "indicateurs", "annuaire", "rapprochements", "import_suivi", "intelligence", "plans", "promotions", "messages",
  "oppositions", "canaux", "objectifs"];
const verbes = [...new Set(["synthese", "periode", "marge", "apercu", "appliquer", "defaire", "valider", "rejeter", "chercher",
  "lire", "lister", "creer", "modifier", "terminer", "attribuer", "archiver", "enregistrer", "compte", "global", "relancer", "etat",
  ...actionsLot.map(action => action.split(".")[1])])];
export function droits(u) {
  // Les valeurs « propres » et « prospects » sont des conditions, jamais des autorisations globales.
  return Object.fromEntries(ressources.map(r => [r, Object.fromEntries(verbes.map(a => [a,
      peut(u, a, r) || (u.role === "commercial" && r === "comptes" && ["creer", "modifier"].includes(a) ? "prospects" :
        ["commercial", "service_client"].includes(u.role) && r === "activites" && ["modifier", "terminer"].includes(a) ? "propres" :
          u.role === "commercial" && r === "opportunites" && ["creer", "modifier"].includes(a) ? "propres" : false)]))]));
}
export function masquer(u, donnees) {
  if (Array.isArray(donnees)) return donnees.map(d => masquer(u, d));
  if (donnees && typeof donnees === "object") return Object.fromEntries(Object.entries(donnees)
    .filter(([k]) => u.role !== "lecture" || !CLES_MASQUEES_LECTURE.includes(k))
    .filter(([k]) => peut(u, "lire", "marge") || !k.toLowerCase().startsWith("marge"))
    .map(([k, v]) => [k, masquer(u, v)]));
  return donnees;
}
export function normaliserTelephone(v) {
  let s = v.trim().replace(/[\s.()\-]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (/^0[1-9]\d{8}$/.test(s)) s = `+33${s.slice(1)}`;
  return s;
}
export function departement(cp) {
  if (!/^\d{5}$/.test(cp || "")) return null;
  if (cp.startsWith("20")) return Number(cp) < 20200 ? "2A" : "2B";
  return /^(97|98)/.test(cp) ? cp.slice(0, 3) : cp.slice(0, 2);
}
const texte = z.string().trim().max(500);
const nom = texte.min(1);
const notes = z.string().trim().max(20000).nullable().optional();
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const uuid = z.uuid();
export const version = z.number().int().min(1).max(2147483646);
const tel = z.string().transform(normaliserTelephone).pipe(z.string().regex(/^\+[1-9]\d{7,14}$/)).nullable().optional();
const nullable = s => s.nullable().optional();
const date = nullable(z.iso.date());
const instant = nullable(z.iso.datetime({ offset: true }));
const montant = z.number().finite().nonnegative().max(999999999999);
const dep = z.string().regex(/^(?:0[1-9]|[1-8]\d|9[0-5]|2A|2B|97\d|98\d)$/);
const formes = {
  comptes: z.strictObject({ nom, odoo_id: nullable(z.number().int().positive()), finess: nullable(z.string().regex(/^\d{9}$/)),
    siret: nullable(z.string().regex(/^\d{14}$/)), cip: nullable(z.string().regex(/^\d{7,13}$/)), adresse: nullable(texte),
    code_postal: nullable(z.string().regex(/^\d{5}$/)), ville: nullable(texte), telephone: tel, email: nullable(email),
    statut: z.enum(STATUTS).default("prospect"), source: z.enum(["odoo", "annuaire", "saisie"]).default("saisie"),
    commercial_email: nullable(email), groupement: nullable(texte), logiciel: nullable(texte),
    etiquettes: z.array(nom).max(50).default([]), notes, archive: z.boolean().default(false) }),
  contacts: z.strictObject({ compte_id: uuid, rpps: nullable(z.string().regex(/^\d{11}$/)), nom, prenom: nullable(texte),
    fonction: z.enum(["titulaire", "cotitulaire", "adjoint", "preparateur", "acheteur", "comptable", "autre"]).default("autre"),
    telephone: tel, mobile: tel, email: nullable(email), canal_prefere: nullable(z.enum(CANAUX_ACTIVITE)),
    principal: z.boolean().default(false), actif: z.boolean().default(true), notes }),
  activites: z.strictObject({ compte_id: uuid, titre: nom, type: z.enum(["appel", "visite", "email", "rendez_vous", "note", "tache"]),
    echeance: instant, realise_at: instant, statut: z.enum(["a_faire", "fait", "annule"]).default("a_faire"), resultat: notes,
    auteur_email: email, assigne_email: nullable(email), contact_id: nullable(uuid), opportunite_id: nullable(uuid), notes }),
  opportunites: z.strictObject({ compte_id: uuid, titre: nom, etape: z.enum(ETAPES).default("a_qualifier"),
    montant_mensuel_estime: nullable(montant), probabilite: nullable(z.number().min(0).max(100)), date_visee: date,
    motif_perte: notes, proprietaire_email: email, notes }),
  equipe: z.strictObject({ utilisateur_id: uuid, email, nom_affiche: nom, role: z.enum(ROLES),
    capacite_jour: nullable(z.number().int().min(0).max(99)), territoires: z.array(dep).max(150).default([]), objectif_mensuel: nullable(montant), actif: z.boolean().default(true) }),
  reglages: z.strictObject({ cibles_indicateurs: z.strictObject({
    fond_de_rayon: montant, specialites_cheres: montant, glp1: montant, seuil_demande_isolee: montant,
    origine: nom,
  }).optional(), territoire_indicateurs: z.array(dep).max(150).optional(), objectif_mensuel_global: nullable(montant),
    jalons: z.record(z.iso.date(), montant).default({}),
    cibles_par_pharmacie: z.record(uuid, montant).default({}), seuils: z.record(z.string().min(1).max(100), montant).default({}) }),
};
const normaliser = (r, d) => r === "comptes" && Object.hasOwn(d, "code_postal") ? { ...d, departement: departement(d.code_postal) } : d;
export const schemasCreation = Object.fromEntries(Object.entries(formes).map(([r, s]) => [r, s.transform(d => normaliser(r, d))]));
export const schemasModification = Object.fromEntries(Object.entries(formes).map(([r, s]) => [r,
  // optional à l'extérieur : les valeurs par défaut de création ne doivent pas écraser une modification partielle.
  z.strictObject(Object.fromEntries(Object.entries(s.shape).map(([k, v]) => [k, (v instanceof z.ZodDefault ? v.removeDefault() : v).optional()])))
    .refine(d => Object.keys(d).length > 0, "Au moins un champ est requis").transform(d => normaliser(r, d))]));
export function valider(schema, valeur) {
  const r = schema.safeParse(valeur);
  if (!r.success) throw Object.assign(new Error(`Entrée invalide : ${r.error.issues.map(i => i.path.join(".") || "objet").join(", ")}.`), { status: 400 });
  return r.data;
}
export const filtresSchema = z.strictObject({ page: z.number().int().min(1).max(100000).default(1), limite: z.number().int().min(1).max(100).default(50),
  tri: z.string().regex(/^[a-z_]+$/).default("updated_at"), sens: z.enum(["asc", "desc"]).default("desc"),
  vue_tableau: z.boolean().optional(), fonction: nom.optional(), type: nom.optional(), retard: z.boolean().optional(),
  echeance_debut: z.iso.date().optional(), echeance_fin: z.iso.date().optional(),
  source: z.enum(["saisie", "odoo", "annuaire"]).optional(),
  recherche: z.string().trim().min(1).max(100).optional(), statut: nom.optional(), commercial_email: email.optional(),
  departement: dep.optional(), archive: z.boolean().optional(), compte_id: uuid.optional(), assigne_email: email.optional(),
  proprietaire_email: email.optional(), etape: z.enum(ETAPES).optional(), echeance_avant: z.iso.datetime({ offset: true }).optional(),
  ca_min: z.number().finite().optional(), ca_max: z.number().finite().optional(),
  evolution_min: z.number().finite().optional(), evolution_max: z.number().finite().optional(),
  non_servi_min: z.number().nonnegative().optional(), non_servi_max: z.number().nonnegative().optional(),
  profil: z.string().max(100).optional(), action_proposee: z.string().max(200).optional(),
  etape_vie: z.string().regex(CODE).optional(), plan_conseille: z.string().regex(CODE).optional(), alerte: z.string().regex(CODE).optional(),
  objet: z.enum([...Object.keys(formes), "rapprochements", "plans", "plan_inscriptions", "promotions", "messages", "canaux", "oppositions", "objectifs"]).optional(), objet_id: uuid.optional(), utilisateur_id: uuid.optional() });

export const terminerSchema = z.strictObject({
  resultat: z.string().trim().max(20000).optional(), resultat_code: z.enum(RESULTATS).optional(),
  frein: z.enum(FREINS).optional(), rappel_le: z.iso.datetime({ offset: true }).optional(), ne_plus_contacter: z.boolean().optional(),
});
const code = z.string().regex(CODE);
const entier = z.number().int().nonnegative();
const part = z.number().min(0).max(1);
export const etapePlanSchema = z.strictObject({
  cle: code, delai: entier.max(60), type: z.enum(["appel","whatsapp","email","visite","tache"]), nature: z.enum(["suivi","offre"]),
  titre: z.string().trim().min(1).max(120), script: z.string().max(4000), message: z.string().max(1500),
  objet: z.string().max(120), condition: z.enum(["enjeu_visite","score_faible"]).nullable(),
});
export function chargesPlans(plans, equipe, inscriptions, actions, apercus = {}) {
  const capacites = new Map(equipe.map(m => [m.email, m.capacite_jour]));
  const parPlan = new Map(plans.map(p => [p.code, new Map()])), commun = new Map();
  const compter = (charge, email, n) => charge.set(email, (charge.get(email) ?? 0) + n);
  for (const p of plans) if (p.etat === "preparation")
    for (const c of apercus[p.code]?.charge ?? []) compter(parPlan.get(p.code), c.email, c.actions);
  for (const i of inscriptions) if (!i.temoin && ["en_attente","en_cours"].includes(i.statut) && parPlan.has(i.plan))
    compter(parPlan.get(i.plan), i.assigne_email, Math.max(0, (i.sequence?.length ?? 1) - (i.rang ?? 0)));
  for (const p of plans) if (p.etat === "actif")
    for (const [email, n] of parPlan.get(p.code)) compter(commun, email, n);
  for (const a of actions) if (a.origine === "promotion" && a.statut === "a_faire") compter(commun, a.assigne_email, 1);
  return new Map(plans.map(p => {
    let etapes = 0, jours_pour_ecouler = 0;
    for (const [email, n] of parPlan.get(p.code)) {
      if (!n) continue;
      const capacite = email && capacites.get(email), total = (commun.get(email) ?? 0) + (p.etat === "actif" ? 0 : n);
      etapes += n;
      jours_pour_ecouler = capacite && jours_pour_ecouler != null ? Math.max(jours_pour_ecouler, Math.ceil(total / capacite)) : null;
    }
    return [p.code, { etapes, jours_pour_ecouler }];
  }));
}

export const contactee = inscription => !!inscription.resultat?.contact_le;
export const reglagesPlanSchema = z.strictObject({
  observation: z.array(code).optional(),
  temoin_pct: z.literal([0,5,10,15,20]), taille_max: entier.optional(), repos_jours: entier, duree_max_jours: entier,
  enjeu_visite: montant.optional(), horizon_planification: entier, reussite_jours: entier.optional(),
});
const commun = { temoin_pct: 0, repos_jours: 60, duree_max_jours: 60, horizon_planification: 5 };
export const REGLAGES_PLAN_DEFAUT = {
  reconquete: { ...commun, enjeu_visite: 3000 }, lancement: { ...commun, duree_max_jours: 90 },
  developpement: { ...commun, duree_max_jours: 90, taille_max: 80 }, libre: { ...commun, reussite_jours: 30 },
};
const modelePlanning = z.strictObject({ code, nom, lignes: z.array(z.strictObject({
  canal: code, decalage: z.number().int(), heure: z.iso.time({ precision: -1 }).nullable(),
  audience: z.enum(["toutes","groupe","cibles"]), taille: entier.nullable(),
})) });
const texteCanal = z.strictObject({ titre: z.string(), corps: z.string() });
const pied = z.strictObject({ raison_sociale: texte, adresse: texte, raison: texte, mention: texte });
const bloc = forme => z.strictObject(forme).prefault({});
const jourNul = z.iso.date().nullable().default(null);
export const reglagesMoteurSchema = z.strictObject({
  suspendu: z.boolean().default(false), service_le: jourNul,
  risque: bloc({ fort: part.default(0.20), moyen: part.default(0.05), max_semaine: entier.default(10) }),
  // attente : accepté pour les réglages déjà enregistrés, plus lu.
  fermeture: bloc({ jours: entier.min(1).default(9), part_base: part.default(0.75), duree_max: entier.default(30), attente: entier.default(14) }),
  pression: bloc({ semaine_max: entier.default(2), promotions_30j: entier.default(2), whatsapp_jour: entier.default(20), email_jour: entier.default(200) }),
  information: bloc({ politique_publiee_le: jourNul, information_envoyee_le: jourNul, delai_jours: entier.default(15) }),
  email: bloc({ expediteur: email.nullable().default(null), sources: z.array(z.enum(["crm","site"])).default(["crm"]),
    ouvert: z.boolean().default(false), ouvert_par: email.nullable().default(null), ouvert_le: z.iso.datetime({ offset: true }).nullable().default(null),
    pied: pied.nullable().default(null) }),
  whatsapp: bloc({ numero_emetteur: texte.nullable().default(null) }),
  planning: bloc({ modeles: z.array(modelePlanning).default([]) }),
  textes: z.record(code, z.strictObject({ offre_prix: texteCanal.optional(), mise_en_avant: texteCanal.optional(), medicament: texteCanal.optional() })).default({}),
  objectifs: bloc({ part_ecart: part.default(0.25), taux_depart: bloc({
    reconquete: part.default(0.10), lancement: part.default(0.10), developpement: part.default(0.10),
  }) }),
  conservation: bloc({ envois_mois: entier.default(12), cibles_mois: entier.default(24) }),
});
