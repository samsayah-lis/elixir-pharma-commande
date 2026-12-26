import { creerCacheCrm } from "./_crm-cache.js";
import { syntheseTableau, syntheseAccueil, minuitParis, pipeline } from "./_crm-synthese.js";
// PostgREST privé. L'audit est atomique via crm_auditer (sql/crm-schema.sql).
import { objectifDuMois } from "./_crm-objectif-mois.js";
import { jourParis } from "./_crm-calendrier.js";
import { voletDe, ACTEUR_SYSTEME, reglagesMoteurSchema, filtresSchema, valider, uuid, version as versionSchema, CHAMPS_ODOO_COMPTE } from "./_crm-regles.js";
const memoireProcessus = {};
const ordres = { scores: "compte_id.asc", promotion_cibles: "rang.asc,compte_id.asc", promotion_mesures: "promotion_id.asc", objectifs_realises: "objectif_id.asc" };
const colonnesActivites = lot => "id,compte_id,titre,type,echeance,realise_at,statut,resultat,auteur_email,assigne_email,notes,contact_id,opportunite_id,version,created_at,updated_at,import_empreinte" +
  (lot ? ",origine,inscription_id" : "");
function noterDate(dates, a, lot) {
  if (lot && a.origine && a.origine !== "saisie" && a.statut === "a_faire") return;
  const d = a.realise_at || a.created_at;
  if (d && (!dates.has(a.compte_id) || d > dates.get(a.compte_id))) dates.set(a.compte_id, d);
}
const ressources = [
  "scores", "modeles", "moteur_passages", "plans", "plan_inscriptions", "promotions", "promotion_cibles", "promotion_mesures",
  "canaux", "messages", "message_envois", "oppositions", "objectifs", "objectifs_realises", "comptes_suivi", "rapprochements",
  "rpc/crm_commencer_moteur", "rpc/crm_publier_scores", "rpc/crm_activer_modele", "rpc/crm_entrer_en_plan", "rpc/crm_avancer_inscription",
  "rpc/crm_figer_audience", "rpc/crm_mesurer_promotion", "rpc/crm_ouvrir_envois", "rpc/crm_ouvrir_activites", "rpc/crm_enregistrer_opposition",
  "rpc/crm_proposer_objectifs", "rpc/crm_publier_realises", "rpc/crm_purger_promotions", "rpc/crm_effacer_communications",
  "comptes", "contacts", "activites", "opportunites", "equipe", "reglages", "journal", "indicateurs", "synchros", "comptes_indicateurs", "rpc/crm_importer_suivi", "rpc/crm_commencer_synchro", "rpc/crm_publier_indicateurs"];
const tris = { comptes: ["nom", "ville", "statut", "departement", "ca", "evolution", "profil", "action_proposee", "non_servi", "derniere_activite", "enjeu"], contacts: ["nom", "compte", "fonction", "email"], activites: ["echeance", "statut"],
  opportunites: ["etape", "date_visee", "titre"], equipe: ["nom_affiche"], reglages: [], journal: [] };
const filtres = { comptes: ["source", "statut", "commercial_email", "departement", "archive", "profil", "action_proposee", "etape_vie", "plan_conseille", "alerte"], contacts: ["compte_id", "fonction"],
  activites: ["compte_id", "statut", "assigne_email", "type"], opportunites: ["compte_id", "etape", "proprietaire_email"],
  equipe: ["utilisateur_id"], reglages: [], journal: ["objet", "objet_id"] };
export const erreurCrm = (status, message) => Object.assign(new Error(message), { status });
export function creerStockCrm(deps = {}) {
  const env = deps.env ?? process.env, memoire = deps.fetch ? {} : memoireProcessus;
  const url = deps.url ?? env.SUPABASE_URL, cle = deps.cle ?? env.SUPABASE_SERVICE_ROLE_KEY;
  const cache = creerCacheCrm(deps);
  const invalider = () => deps.invalidationCache === false ? Promise.resolve() : cache.invalider();
  const http = deps.fetch || fetch, maintenant = deps.maintenant || (() => new Date());
  const table = r => { if (!ressources.includes(r)) throw erreurCrm(400, "Objet inconnu."); return r.startsWith("rpc/") ? r : `crm_${r}`; };
  async function requete(r, params, method = "GET", body, u, action) {
    if (r === "rapprochements" && method !== "GET") throw erreurCrm(403, "Lecture seule.");
    return interroger(table(r), params, method, body, u, action);
  }
  async function interroger(t, params, method = "GET", body, u, action) {
    if (!url || !cle) throw erreurCrm(503, "Base indisponible.");
    let res, data;
    try {
      res = await http(`${url}/rest/v1/${t}?${new URLSearchParams(params)}`, { method,
        headers: { apikey: cle, Authorization: `Bearer ${cle}`, "Content-Type": "application/json",
          Prefer: "return=representation,count=exact", ...(u ? { "x-crm-acteur": u.id, "x-crm-email": u.email, "x-crm-action": action } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(8000) });
      data = await res.json();
    } catch {
      if (res?.status === 409) throw erreurCrm(409, "Conflit : cet enregistrement existe déjà.");
      throw erreurCrm(503, "Base indisponible.");
    }
    if (!res.ok) {
      if (["23503", "23514", "22P02", "22007", "22008", "22003"].includes(data?.code)) throw erreurCrm(400, "Entrée invalide ou référence inexistante.");
      if (data?.code === "40001") throw erreurCrm(409, "Cet élément a changé entre-temps : rechargez.");
      if (data?.code === "23505" || res.status === 409) throw erreurCrm(409, "Conflit : cet enregistrement existe déjà.");
      throw Object.assign(erreurCrm(503, "Base indisponible."), { code: data?.code });
    }
    if (!Array.isArray(data)) throw erreurCrm(503, "Réponse de la base illisible.");
    const total = Number(res.headers.get("content-range")?.split("/")[1]);
    return { lignes: data, total: Number.isFinite(total) ? total : data.length };
  }
  // Toutes les pages serveur utilisent un ordre stable et une taille de 1 000.
  async function toutes(r, params = {}) {
    const lignes = [];
    for (let offset = 0; ; offset += 1000) {
      const lot = await requete(r, { select: "*", order: ordres[r] || "id.asc", ...params, limit: 1000, offset });
      lignes.push(...lot.lignes);
      if (lot.lignes.length < 1000) return lignes;
    }
  }
  async function schemaLot() {
    if (memoire.presente) return true;
    if (memoire.sonde) return memoire.sonde;
    if (memoire.reessai > maintenant().getTime()) return false;
    memoire.sonde = requete("moteur_passages", { select: "id", limit: 1 })
      .then(() => true, e => {
        if (!["PGRST205","PGRST202","42P01","42703"].includes(e.code)) throw erreurCrm(503, "Base indisponible.");
        memoire.reessai = maintenant().getTime() + 60000;
        return false;
      }).then(presente => (memoire.presente = presente)).finally(() => { delete memoire.sonde; });
    return memoire.sonde;
  }
  async function synthese(r, email) {
    const date = maintenant(), lot = await schemaLot();
    const [comptes, activites, opportunites, global, objectif] = await Promise.all([
      toutes("comptes_indicateurs", {
        select: "id,nom,odoo_id,statut,archive,commercial_email,created_at,periode_fin,ca,profil,action_proposee,prev:indicateurs->prev",
        order: "created_at.asc,id.asc",
      }),
      toutes("activites", { select: colonnesActivites(lot), order: "created_at.asc,id.asc" }),
      r === "tableau" ? toutes("opportunites", { order: "created_at.asc,id.asc" }) : [],
      r === "tableau" ? instantanes(0) : null,
      r === "tableau" ? objectifDuMois(jourParis(date).slice(0, 7), { stock: { schemaLot, requete, lister } }) : null,
    ]);
    const dates = new Map();
    for (const a of activites) noterDate(dates, a, lot);
    const comptesDates = comptes.map(c => ({ ...c,
      indicateurs: c.periode_fin ? { ca:c.ca,prev:c.prev,profil:c.profil,action:c.action_proposee } : null,
      derniere_activite: dates.get(c.id) || null }));
    if (r === "accueil") return syntheseAccueil(comptesDates, activites, email, date);
    global.objectif_mensuel_global = objectif.valeur;
    return syntheseTableau(comptesDates, opportunites, activites, global, date);
  }
  async function taches(email) {
    const lignes=await toutes("activites",{select:colonnesActivites(await schemaLot()),assigne_email:`eq.${email}`,statut:"eq.a_faire",type:"in.(tache,rendez_vous)",order:"created_at.asc,id.asc"});
    const groupes=syntheseAccueil([],lignes,email,maintenant()).taches;
    for(const g of Object.values(groupes))g.lignes=await nommer(g.lignes);
    return groupes;
  }
  async function nommer(lignes) {
    const ids = [...new Set(lignes.map(l => l.compte_id))], noms = new Map();
    for (let i = 0; i < ids.length; i += 100) {
      const lot = await requete("comptes", { id: `in.(${ids.slice(i,i+100).join(",")})`, select: "id,nom", limit: 100 });
      for (const c of lot.lignes) noms.set(c.id, c.nom);
    }
    return lignes.map(l => ({ ...l, compte_nom: noms.get(l.compte_id) || "" }));
  }
  async function lister(r, options = {}) {
    table(r);
    const f = valider(filtresSchema, r === "journal" ? { tri: "created_at", ...options } : options);
    if (!["created_at", ...(r === "journal" ? [] : ["updated_at"]), ...tris[r]].includes(f.tri)) throw erreurCrm(400, "Tri invalide.");
    const nulles = r === "comptes" && ["enjeu", "ca"].includes(f.tri) ? ".nullslast" : "";
    const p = { select: "*", order: `${f.tri === "derniere_activite" ? "nom" : f.tri}.${f.sens}${nulles},id.asc`, limit: f.limite, offset: (f.page - 1) * f.limite };
    if (r === "contacts" && (f.recherche || f.tri === "compte")) {
      p.select = "*,crm_comptes(nom),compte_recherche:crm_comptes()";
      if (f.tri === "compte") p.order = `crm_comptes(nom).${f.sens},id.asc`;
    }
    const conditions = [];
    for (const [k, v] of Object.entries(f)) {
      if (["page", "limite", "tri", "sens"].includes(k)) continue;
      if (k === "vue_tableau" && r === "opportunites") continue;
      if (r === "activites" && ["echeance_debut", "echeance_fin", "retard"].includes(k)) {
        if (k === "retard" && v) conditions.push("statut.eq.a_faire", `echeance.lt.${maintenant().toISOString()}`);
        if (k === "echeance_debut") conditions.push(`echeance.gte.${minuitParis(v)}`);
        if (k === "echeance_fin") conditions.push(`echeance.lt.${minuitParis(v, 1)}`);
        continue;
      }
      if (filtres[r].includes(k)) p[k] = `eq.${v}`;
      else if (r === "comptes" && /^(ca|evolution|non_servi)_(min|max)$/.test(k)) {
        const [, colonne, borne] = k.match(/^(ca|evolution|non_servi)_(min|max)$/);
        // Plusieurs bornes d'une même colonne passent par AND, pas par une clé écrasée.
        p.and = p.and ? `${p.and.slice(0, -1)},${colonne}.${borne === "min" ? "gte" : "lte"}.${v})` :
          `(${colonne}.${borne === "min" ? "gte" : "lte"}.${v})`;
      }
      else if (k === "echeance_avant" && r === "activites") p.echeance = `lte.${v}`;
      else if (k === "recherche" && ["comptes", "contacts", "activites"].includes(r)) {
        // Les métacaractères PostgREST sont neutralisés, puis URLSearchParams encode l'URL.
        const q = v.replace(/[^\p{L}\p{N}\s'-]/gu, " ").trim();
        if (!q) throw erreurCrm(400, "Recherche invalide.");
        const champs = r === "comptes" ? ["nom", "ville", "cip", "finess"] : r === "contacts" ? ["nom", "prenom", "fonction"] : ["titre"];
        const clauses = champs.map(c => `${c}.ilike.*${q}*`);
        if (r === "contacts") {
          p["compte_recherche.nom"] = `ilike.*${q}*`;
          clauses.push("compte_recherche.not.is.null");
          // La recherche porte aussi sur les libellés français affichés (ex. « Préparateur »).
          const fonctions = { titulaire:"Titulaire",cotitulaire:"Cotitulaire",adjoint:"Adjoint",preparateur:"Préparateur",acheteur:"Acheteur",comptable:"Comptable",autre:"Autre" };
          for (const [code,libelle] of Object.entries(fonctions)) if (libelle.toLocaleLowerCase("fr-FR").includes(q.toLocaleLowerCase("fr-FR"))) clauses.push(`fonction.eq.${code}`);
        }
        p.or = `(${clauses.join(",")})`;
      } else throw erreurCrm(400, "Filtre invalide pour cet objet.");
    }
    if (conditions.length) p.and = `(${conditions.join(",")})`;
    if (r === "comptes" && f.archive === undefined) p.archive = "eq.false";
    if (r === "comptes") p.select = "id,nom,ville,statut,source,commercial_email,departement,archive,odoo_id,cip,finess,version,created_at,updated_at,ca,evolution,profil,action_proposee,non_servi,periode_fin,prev:indicateurs->prev,marge:indicateurs->marge";
    if (r === "opportunites" && f.vue_tableau) {
      const resumes=await toutes(r,{...p,select:"etape,montant_mensuel_estime,probabilite"});
      const colonnes=await Promise.all(pipeline(resumes).filter(c=>!f.etape || c.etape===f.etape).map(async({lignes,...c})=>{
        const page=await requete(r,{...p,etape:`eq.${c.etape}`,select:"id,compte_id,titre,etape,montant_mensuel_estime,probabilite,proprietaire_email,date_visee,motif_perte,version",limit:30,offset:(f.page-1)*30});
        return {...c,nombre:lignes.length,lignes:await nommer(page.lignes),page:f.page};
      }));
      return {colonnes,total:resumes.length,page:f.page,limite:30};
    }
    if (r !== "comptes") {
      const resultat = await requete(r, p);
      resultat.total ??= resultat.lignes.length;
      if (["contacts", "activites", "opportunites"].includes(r)) {
        resultat.lignes = await nommer(resultat.lignes.map(({ crm_comptes, compte_recherche, ...l }) => l)); // eslint-disable-line no-unused-vars
      }
      if (r === "activites") {
        const actions = resultat.lignes.filter(a => a.origine === "plan");
        if (actions.length) {
          const ids = [...new Set(actions.map(a => a.inscription_id).filter(Boolean))];
          const inscriptions = ids.length ? (await requete("plan_inscriptions", {
            select: "id,plan,motif,sequence", id: `in.(${ids.join(",")})`,
          })).lignes : [];
          const { lignes: plans } = await requete("plans", { select: "code,nom,modele" });
          const parId = new Map(inscriptions.map(i => [i.id, i]));
          const parCode = new Map(plans.map(p => [p.code, p]));
          for (const a of actions) {
            const inscription = parId.get(a.inscription_id), plan = parCode.get(inscription?.plan);
            a.plan_nom = plan?.nom ?? null;
            a.motif = inscription?.motif ?? null;
            a.volet = voletDe(plan?.modele, a.motif);
            a.etapes_total = inscription?.sequence?.length ?? null;
          }
        }
      }
      return { ...resultat, page: f.page, limite: f.vue_tableau ? resultat.total : f.limite };
    }
    const lot = await schemaLot(), vue = lot ? "comptes_suivi" : "comptes_indicateurs";
    if (lot) p.select += ",etape_vie,alerte,plan_conseille,motif_conseille,exclusion,enjeu,risque_niveau,scores_du";
    else {
      for (const cle of ["etape_vie", "alerte", "plan_conseille"]) delete p[cle];
      if (f.tri === "enjeu") p.order = "nom.asc,id.asc";
    }
    let resultat;
    if (f.tri === "derniere_activite") {
      const lignes = await toutes(vue, p);
      resultat = { lignes, total: lignes.length };
    } else resultat = await requete(vue, p);
    const dates = new Map();
    const select = "compte_id,created_at,realise_at" + (lot ? ",origine,statut" : "");
    for (let i = 0; i < resultat.lignes.length; i += 100) {
      const ids = resultat.lignes.slice(i, i + 100).map(c => c.id);
      const activites = await toutes("activites", { compte_id: `in.(${ids.join(",")})`, select, order: "created_at.desc,id.asc" });
      for (const a of activites) noterDate(dates, a, lot);
    }
    resultat.lignes = resultat.lignes.map(c => ({ ...c,
      indicateurs:c.periode_fin ? {ca:c.ca,prev:c.prev,profil:c.profil,action:c.action_proposee,marge:c.marge} : null,
      derniere_activite: dates.get(c.id) || null }));
    if (f.tri === "derniere_activite") {
      resultat.lignes.sort((a, b) => !a.derniere_activite ? !b.derniere_activite ? a.id.localeCompare(b.id) : 1 : !b.derniere_activite ? -1 :
        a.derniere_activite.localeCompare(b.derniere_activite) * (f.sens === "desc" ? -1 : 1) || a.id.localeCompare(b.id));
      resultat.lignes = resultat.lignes.slice((f.page - 1) * f.limite, f.page * f.limite);
    }
    return { ...resultat, page: f.page, limite: f.limite };
  }
  async function lire(r, id) {
    return (await requete(r, { id: `eq.${valider(uuid, id)}`, select: "*", limit: 1 })).lignes[0] || null;
  }
  async function adapter(r, data) {
    if (r === "activites" && (data.resultat_code || data.frein) && !await schemaLot())
      throw erreurCrm(400, "Ce résultat nécessite la mise à jour du CRM.");
    if (r === "equipe" && Object.hasOwn(data, "capacite_jour") && !await schemaLot()) {
      data = { ...data };
      delete data.capacite_jour;
    }
    return data;
  }
  async function creer(r, data, u, action = `${r}.creer`) {
    if (r === "journal") throw erreurCrm(403, "Journal en ajout automatique seulement.");
    const iso = maintenant().toISOString();
    const rows = (await requete(r, { select: "*" }, "POST", { ...await adapter(r, data), version: 1, created_at: iso, updated_at: iso }, u, action)).lignes;
    if (!rows[0]) throw erreurCrm(503, "Écriture non confirmée.");
    await invalider();
    return rows[0];
  }
  async function modifier(r, id, version, data, u, action = `${r}.modifier`) {
    if (r === "journal") throw erreurCrm(403, "Journal non modifiable.");
    valider(uuid, id); valider(versionSchema, version);
    const rows = (await requete(r, { id: `eq.${id}`, version: `eq.${version}`, select: "*" }, "PATCH",
      { ...await adapter(r, data), version: version + 1, updated_at: maintenant().toISOString() }, u, action)).lignes;
    if (!rows[0]) {
      if (!await lire(r, id)) throw erreurCrm(404, "Enregistrement introuvable.");
      throw erreurCrm(409, "Conflit de version : rechargez l'enregistrement.");
    }
    await invalider();
    return rows[0];
  }
  const instantanes = async odooId => {
    if (!Number.isSafeInteger(odooId) || odooId < 0) throw erreurCrm(400, "Compte Odoo invalide.");
    let rows = (await requete("indicateurs", { odoo_id: `eq.${odooId}`, order: "periode_fin.desc", limit: 26,
      select:odooId ? "*" : "odoo_id,periode_fin,calcule_le,indicateurs:donnees->indicateurs,marge:donnees->marge,ca_avec_cout:donnees->ca_avec_cout,marge_taux:donnees->marge_taux",
    })).lignes;
    if(!odooId)rows=rows.map(({odoo_id,periode_fin,calcule_le,indicateurs,marge,ca_avec_cout,marge_taux})=>({odoo_id,periode_fin,calcule_le,donnees:{indicateurs,marge,ca_avec_cout,marge_taux}}));
    return { dernier: rows[0] || null, historique: rows };
  };
  const etatSynchro = async () => (await requete("synchros", { order: "debut.desc,id.desc", limit: 1 })).lignes[0] || null;
  const commencerSynchro = async date => (await requete("rpc/crm_commencer_synchro", {}, "POST", { p_date: date })).lignes[0] || null;
  const publierIndicateurs = async (id, instantanes, compteurs) => {
    const rows = (await requete("rpc/crm_publier_indicateurs", {}, "POST", { p_id: id, p_instantanes: instantanes, p_compteurs: compteurs })).lignes;
    if (!rows.length) throw erreurCrm(409, "Passage expiré.");
    return rows[0];
  };
  const echouerSynchro = async (id, compteurs) => requete("synchros", { id: `eq.${id}`, statut: "eq.en_cours" }, "PATCH", {
    statut: "erreur", fin: maintenant().toISOString(), updated_at: maintenant().toISOString(), compteurs,
    erreur: "Synchronisation interrompue : vérifier les réglages et la disponibilité des services.",
  });
  const champsFiche = ["mobile","inscrit_le","tournee","commercial_odoo_email","sans_cip_depuis"];
  async function synchroniser(data, fiche, creation, initial) {
    if (!Number.isSafeInteger(data.odoo_id) || data.odoo_id <= 0) throw erreurCrm(400, "Compte Odoo invalide.");
    data = Object.fromEntries(Object.entries(data).filter(([k]) => CHAMPS_ODOO_COMPTE.includes(k) || fiche && champsFiche.includes(k)));
    // Relecture à chaque conflit : ni notes perdues, ni hors_cible écrasé en cas de course.
    for (let tentative = 0; tentative < 5; tentative++) {
      const c = fiche && !tentative ? initial : (await requete("comptes", { odoo_id: `eq.${data.odoo_id}`, limit: 1 })).lignes[0];
      if (c?.statut === "hors_cible") return "ignores";
      const action = fiche ? "comptes.fiche" : "comptes.synchroniser_odoo";
      try {
        if (c) {
          const patch = Object.fromEntries(Object.entries(data).filter(([k]) => fiche ? champsFiche.includes(k) : k !== "source"));
          if (Object.entries(patch).every(([k, v]) => (fiche ? c[k] ?? null : c[k]) === v)) return "inchanges";
          await modifier("comptes", c.id, c.version, patch, ACTEUR_SYSTEME, action);
          return "modifies";
        }
        if (!creation) return "ignores";
        await creer("comptes", { ...data, ...(fiche ? { statut: "prospect" } : {}), source: "odoo" }, ACTEUR_SYSTEME, action);
        return "crees";
      } catch (e) { if (e.status !== 409) throw e; }
    }
    throw erreurCrm(409, "Compte modifié simultanément, synchronisation à reprendre.");
  }
  const synchroniserCompte = data => synchroniser(data, false, true);
  async function enregistrerFiches(fiches, { creer = false } = {}) {
    const bilan = { crees: 0, modifies: 0, inchanges: 0, ignores: 0 };
    if (!fiches.length) return bilan;
    if (!await schemaLot()) return { ...bilan, ignores: fiches.length };
    const select = ["id","version","odoo_id","statut",...champsFiche].join(",");
    for (let i = 0; i < fiches.length; i += 100) {
      const lot = fiches.slice(i, i + 100);
      const ids = lot.map(f => f.odoo_id);
      if (ids.some(id => !Number.isSafeInteger(id) || id <= 0)) throw erreurCrm(400, "Compte Odoo invalide.");
      const comptes = await toutes("comptes", { select, odoo_id: `in.(${ids.join(",")})` });
      const parId = new Map(comptes.map(c => [c.odoo_id, c]));
      for (const fiche of lot) bilan[await synchroniser(fiche, true, creer, parId.get(fiche.odoo_id))]++;
    }
    return bilan;
  }
  async function donneesImport() {
    const result={};for(const r of ['comptes','activites']){result[r]=[];for(let offset=0;;offset+=1000){const d=await requete(r,{select:r==='comptes'?'id,cip,nom':'import_empreinte',order:'id.asc',offset,limit:1000});result[r].push(...d.lignes);if(d.lignes.length<1000)break;}}return result;
  }
  const importerSuivi=async(lignes,u)=>{
    const n=(await requete('rpc/crm_importer_suivi',{},'POST',{p_lignes:lignes},u,'activites.importer_suivi')).lignes[0]?.creees;
    await invalider();return n;
  };
  const rpc = async (nom, corps, u, action) => (await requete("rpc/" + nom, {}, "POST", corps, u, action)).lignes;
  const unique = async (...args) => (await rpc(...args))[0] ?? null;
  async function cloreMoteur(id, { statut, bilan, erreur_code = null }) {
    const filtre = { id: `eq.${id}`, statut: "eq.en_cours" };
    const passage = (await requete("moteur_passages", { ...filtre, select: "version", limit: 1 })).lignes[0];
    if (!passage) return false;
    const fin = maintenant().toISOString();
    return !!(await requete("moteur_passages", filtre, "PATCH", {
      statut, bilan, erreur_code, fin, updated_at: fin, version: passage.version + 1,
    })).lignes.length;
  }
  async function reglagesMoteur() {
    const select = await schemaLot() ? "id,version,moteur" : "id,version";
    const ligne = (await requete("reglages", { select, limit: 1 })).lignes[0];
    if (!ligne) throw erreurCrm(503, "Réglages indisponibles.");
    return { id: ligne.id, version: ligne.version, moteur: valider(reglagesMoteurSchema, ligne.moteur ?? {}) };
  }
  async function ecrireReglagesMoteur(version, cle, valeur, u, action) {
    if (!await schemaLot()) throw erreurCrm(503, "Réglages du moteur indisponibles.");
    const courant = await reglagesMoteur();
    if (courant.version !== version) throw erreurCrm(409, "Conflit de version : rechargez l'enregistrement.");
    const moteur = valider(reglagesMoteurSchema, { ...courant.moteur, [cle]: valeur });
    const ligne = await modifier("reglages", courant.id, version, { moteur }, u, action);
    return { version: ligne.version, moteur };
  }
  async function configSite(cles) {
    if (!cles.length) return {};
    const { lignes } = await interroger("ec_config", { key: `in.(${cles.join(",")})`, select: "key,value" });
    return Object.fromEntries(lignes.map(l => [l.key, l.value]));
  }
  async function comptesSite(odooIds) {
    const resultat = [];
    for (let i = 0; i < odooIds.length; i += 100) {
      const filtre = `in.(${odooIds.slice(i, i + 100).join(",")})`;
      resultat.push(...(await interroger("elixir_pharmacies", { odoo_id: filtre, select: "odoo_id,email" })).lignes);
    }
    return resultat;
  }
  return {
    requete, toutes, schemaLot, rpc, cloreMoteur, enregistrerFiches, reglagesMoteur, ecrireReglagesMoteur, configSite, comptesSite,
    commencerMoteur: (p_mode, p_date) => unique("crm_commencer_moteur", { p_mode, p_date }),
    publierScores: (p_passage, p_date, p_scores) => unique("crm_publier_scores", { p_passage, p_date, p_scores }),
    activerModele: p_modele => unique("crm_activer_modele", { p_modele }),
    entrerEnPlan: (p_lignes, u, action) => rpc("crm_entrer_en_plan", { p_lignes }, u, action),
    avancerInscription: (p_inscription, p_rang_attendu, p_activite, p_changement, u, action) =>
      unique("crm_avancer_inscription", { p_inscription, p_rang_attendu, p_activite, p_changement }, u, action),
    figerAudience: (p_promotion, p_version, p_cibles, u, action) => unique("crm_figer_audience", { p_promotion, p_version, p_cibles }, u, action),
    mesurerPromotion: (p_promotion, p_cibles, p_mesure, p_etat) => unique("crm_mesurer_promotion", { p_promotion, p_cibles, p_mesure, p_etat }),
    ouvrirEnvois: (p_message, p_version, p_lignes, u, action) => unique("crm_ouvrir_envois", { p_message, p_version, p_lignes }, u, action),
    ouvrirActivites: (p_message, p_version, p_activites, u, action) => unique("crm_ouvrir_activites", { p_message, p_version, p_activites }, u, action),
    enregistrerOpposition: ({ compte_id, canal, empreinte, source, motif, auteur_email }, u, action) =>
      unique("crm_enregistrer_opposition", { p_compte: compte_id, p_canal: canal, p_empreinte: empreinte, p_source: source, p_motif: motif, p_auteur: auteur_email }, u, action),
    proposerObjectifs: (p_lignes, p_remplacer, u, action) => unique("crm_proposer_objectifs", { p_lignes, p_remplacer }, u, action),
    publierRealises: p_lignes => unique("crm_publier_realises", { p_lignes }),
    purgerPromotions: (p_envois_avant, p_cibles_avant) => unique("crm_purger_promotions", { p_envois_avant, p_cibles_avant }),
    effacerCommunications: (p_compte, u, action) => unique("crm_effacer_communications", { p_compte }, u, action),
    taches, synthese, donneesImport, importerSuivi, lister, lire, creer, modifier, instantanes, etatSynchro, commencerSynchro, publierIndicateurs, echouerSynchro, synchroniserCompte };
}
