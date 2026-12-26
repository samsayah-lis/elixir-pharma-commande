// Hors ligne, données inventées : node scripts/test-crm-regles.mjs.
import assert from "node:assert/strict";
import { ROLES, peut, masquer, normaliserTelephone, departement, schemasCreation as C, schemasModification as M, droits } from "../netlify/functions/_crm-regles.js";
let ok = 0, ko = 0;
const test = (nom, fn) => { try { fn(); ok++; } catch (e) { ko++; console.error("✗", nom, e.message); } };
const id = "00000000-0000-4000-8000-000000000001";
const propre = { statut: "prospect", auteur_email: "commercial@exemple.test", proprietaire_email: "commercial@exemple.test" };
// Résultats attendus : admin, commercial, service_client, lecture.
const matrice = [
  ...["comptes", "contacts", "activites", "opportunites", "ca"].flatMap(r => ["lire", "lister"].map(a => [r, a, null, [true, true, true, true]])),
  ["marge", "lire", null, [true, false, false, false]],
  ...["compte", "global", "etat"].map(a => ["indicateurs", a, null, [true, true, true, true]]),
  ["indicateurs", "relancer", null, [true, false, false, false]],
  ...["creer", "modifier"].flatMap(a => [
    ["comptes", a, propre, [true, true, false, false]],
    ...["client", "ancien_client", "hors_cible"].map(statut => ["comptes", a, { statut }, [true, a === "modifier", false, false]]),
    ["comptes", a, { ...propre, odoo_id: 1 }, [true, a === "modifier", false, false]],
    ["contacts", a, null, [true, true, true, false]],
    ["opportunites", a, propre, [true, true, false, false]],
    ["opportunites", a, { proprietaire_email: "autre@exemple.test" }, [true, false, false, false]],
  ]),
  ["activites", "creer", null, [true, true, true, false]],
  ...["modifier", "terminer"].flatMap(a => [
    ["activites", a, propre, [true, true, true, false]],
    ["activites", a, { assigne_email: "commercial@exemple.test" }, [true, true, true, false]],
    ["activites", a, { auteur_email: "autre@exemple.test" }, [true, false, false, false]],
    ["activites", a, {}, [true, false, false, false]],
  ]),
  ...["attribuer", "archiver"].map(a => ["comptes", a, propre, [true, false, false, false]]),
  ...["equipe", "reglages"].flatMap(r => ["lire", "lister", "enregistrer"].map(a => [r, a, null, [true, false, false, false]])),
  ["journal", "lister", null, [true, false, false, false]],
  ["equipe", "chercher", null, [true, false, false, false]],
];
for (const [r, a, ligne, attendu] of matrice) for (const [i, role] of ROLES.entries()) test(`${role} ${r}.${a} ${JSON.stringify(ligne)}`, () => {
  assert.equal(peut({ role, email: "commercial@exemple.test" }, a, r, ligne), attendu[i]);
  assert.equal(peut({ role: "pharmacie" }, a, r, ligne), false);
});
for (const role of ROLES) for (const r of ["comptes", "contacts", "activites", "opportunites", "equipe", "reglages", "journal", "ca", "marge"]) {
  test(`action inconnue ${role}/${r}`, () => assert.equal(peut({ role }, "supprimer", r, propre), false));
}
test("aucune propriété implicite par e-mail absent", () => assert.equal(peut({ role: "commercial" }, "modifier", "activites", {}), false));
test("ressource inconnue refusée", () => assert.equal(peut({ role: "admin" }, "lire", "inconnue"), false));
test("journal non modifiable", () => assert.equal(peut({ role: "admin" }, "modifier", "journal"), false));
test("droits conditionnels", () => assert.equal(droits({ role: "commercial" }).activites.modifier, "propres"));
for (const [cp, dep] of [["75000", "75"], ["20000", "2A"], ["20190", "2A"], ["20200", "2B"], ["20600", "2B"], ["97100", "971"], ["97200", "972"], ["97300", "973"], ["97400", "974"], ["97600", "976"], ["98700", "987"], [null, null]]) test(`département ${cp}`, () => assert.equal(departement(cp), dep));
for (const s of ["01 00 00 00 00", "0033 (1) 00.00.00.00", "+33-1-00-00-00-00"]) test(`téléphone fictif ${s}`, () => assert.equal(normaliserTelephone(s), "+33100000000"));
test("téléphone outre-mer", () => assert.equal(normaliserTelephone("+262 000 000 000"), "+262000000000"));
test("normalisation compte", () => { const r = C.comptes.parse({ nom: " pharmacie-fictive-01 ", email: "COMMERCIAL@exemple.test", code_postal: "20200" }); assert.equal(r.departement, "2B"); assert.equal(r.email, "commercial@exemple.test"); assert.equal(r.statut, "prospect"); });
test("patch sans défauts", () => assert.deepEqual(M.comptes.parse({ nom: "pharmacie-fictive-02" }), { nom: "pharmacie-fictive-02" }));
test("effacer code postal efface département", () => assert.equal(M.comptes.parse({ code_postal: null }).departement, null));
const valides = { comptes: { nom: "pharmacie-fictive-01" }, contacts: { nom: "contact-fictif", compte_id: id }, activites: { compte_id: id, titre: "appel-fictif", type: "appel", auteur_email: "commercial@exemple.test" },
  opportunites: { compte_id: id, titre: "opportunite-fictive", proprietaire_email: "commercial@exemple.test" }, equipe: { utilisateur_id: id, email: "commercial@exemple.test", nom_affiche: "membre-fictif", role: "lecture" }, reglages: {} };
for (const [r, d] of Object.entries(valides)) {
  test(`création ${r}`, () => assert.equal(C[r].safeParse(d).success, true));
  test(`champ inconnu ${r}`, () => assert.equal(C[r].safeParse({ ...d, marge: 0 }).success, false));
  test(`patch vide ${r}`, () => assert.equal(M[r].safeParse({}).success, false));
  test(`patch version protégée ${r}`, () => assert.equal(M[r].safeParse({ version: 2 }).success, false));
}
for (const [r, patch] of [["comptes", { statut: "inconnu" }], ["contacts", { fonction: "inconnue" }], ["activites", { type: "inconnu" }], ["opportunites", { etape: "inconnue" }], ["equipe", { role: "inconnu" }], ["reglages", { seuils: { fictif: -1 } }], ["comptes", { email: "invalide" }], ["comptes", { telephone: "123" }], ["opportunites", { probabilite: 101 }], ["opportunites", { date_visee: "2026-02-30" }]]) test(`validation ${r}/${JSON.stringify(patch)}`, () => assert.equal(M[r].safeParse(patch).success, false));
const sensible = { marge: 0, lignes: [{ marge_brute: 0, nom: "fictif", detail: { marges: 0, ca: 0 } }] };
for (const role of ROLES) test(`masquage récursif ${role}`, () => assert.deepEqual(masquer({ role }, sensible), role === "admin" ? sensible : { lignes: [{ nom: "fictif", detail: { ca: 0 } }] }));
test("masquage sans mutation", () => assert.equal(sensible.lignes[0].detail.marges, 0));
test("jalons : dates valides seulement", () => {
  assert.equal(C.reglages.safeParse({ jalons: { "2026-12-01": 123 } }).success, true);
  assert.equal(M.reglages.safeParse({ jalons: { "2026-02-30": 123 } }).success, false);
  assert.equal(M.reglages.safeParse({ jalons: { "fictif": 123 } }).success, false);
});
import { estApercu, siteBaseEnv } from "../netlify/functions/_push.js";
import { estApercuCrm, baseSiteCrm, reglagesMoteurSchema, etapePlanSchema, reglagesPlanSchema, REGLAGES_PLAN_DEFAUT,
  voletDe, terminerSchema, actionsLot, filtresSchema } from "../netlify/functions/_crm-regles.js";
import { PLANS_DEFAUT } from "../netlify/functions/_crm-contenus.js";
const groupes = [
  ["accueil.jour equipe.noms intelligence.etat intelligence.compte plans.synthese plans.lister plans.lire plans.action promotions.lister promotions.lire promotions.menus promotions.candidats promotions.produits promotions.audience promotions.mesure messages.lister messages.lire messages.apercu messages.envois canaux.etat objectifs.synthese objectifs.lister", 4],
  ["oppositions.lister oppositions.creer plans.controler messages.marquer", 3],
  ["plans.inscrire plans.suspendre plans.reprendre plans.sortir promotions.creer promotions.modifier promotions.decaler promotions.dupliquer promotions.proposer messages.creer messages.modifier messages.decaler messages.dupliquer", 2],
  ["messages.valider messages.envoyer messages.annuler promotions.cibler promotions.archiver promotions.suggerer plans.enregistrer plans.demarrer plans.mettre_en_pause plans.dupliquer plans.transferer plans.replanifier objectifs.enregistrer objectifs.valider objectifs.proposer canaux.enregistrer canaux.regler canaux.ouvrir canaux.fermer intelligence.lancer intelligence.reprise intelligence.suspendre intelligence.reprendre oppositions.lever comptes.fusionner comptes.defusionner comptes.effacer_communications", 1],
];
test("Liste fermée", () => assert.deepEqual(actionsLot.slice().sort(), groupes.flatMap(([s]) => s.split(" ")).sort()));
for (const [i, role] of ROLES.entries()) {
  const u = { role, email: propre.auteur_email }, d = droits(u);
  for (const [liste, nombre] of groupes) for (const action of liste.split(" ")) test(role + " " + action, () => {
    const [r,a] = action.split(".");
    assert.equal(peut(u,a,r), i < nombre);
    assert.equal(d[r][a], i < nombre);
  });
  test("Restrictions " + role, () => {
    assert.equal(peut(u,"creer","oppositions",{canal:"tous"}), i === 0);
    for (const origine of ["plan","promotion"]) {
      assert.equal(peut(u,"terminer","activites",{origine,assigne_email:u.email}), i < 3);
      assert.equal(peut(u,"terminer","activites",{origine}), i === 0);
    }
    const prive = { mobile:"+33600000001", lien_mailto:"mailto:test@exemple.test", lien_whatsapp:"lien fictif" };
    const panneau = { ...prive, compte:prive, contact:prive, derniers_contacts:[{ ...prive, titre:"Test" }] };
    assert.deepEqual(masquer(u,panneau), i === 3 ? { compte:{},contact:{},derniers_contacts:[{titre:"Test"}] } : panneau);
  });
}
const hote = "commandes-elixir.netlify.app", autre = "elixir-commande.expepharma.com";
for (const host of [hote,autre,"test--"+hote,"PR-1--"+hote,"test--"+hote+".test",""])
  test("Hôte " + host, () => {
    for (const headers of [{host},{Host:host}]) assert.equal(estApercuCrm({headers}),estApercu({headers}));
  });
for (const URL of ["https://"+hote,"https://"+autre,"https://test--"+hote,"http://"+autre,"","invalide"])
  test("URL " + URL, () => {
    assert.equal(baseSiteCrm({URL}),siteBaseEnv({URL}));
    assert.ok([hote,autre].some(h => baseSiteCrm({URL}) === "https://"+h));
  });
test("Réglages du moteur", () => assert.deepEqual(reglagesMoteurSchema.parse({}), {
  suspendu:false, service_le:null, risque:{fort:0.2,moyen:0.05,max_semaine:10}, fermeture:{jours:9,part_base:0.75,duree_max:30,attente:14},
  pression:{semaine_max:2,promotions_30j:2,whatsapp_jour:20,email_jour:200},
  information:{politique_publiee_le:null,information_envoyee_le:null,delai_jours:15},
  email:{expediteur:null,sources:["crm"],ouvert:false,ouvert_par:null,ouvert_le:null,pied:null},
  whatsapp:{numero_emetteur:null}, planning:{modeles:[]}, textes:{},
  objectifs:{part_ecart:0.25,taux_depart:{reconquete:0.1,lancement:0.1,developpement:0.1}}, conservation:{envois_mois:12,cibles_mois:24},
}));
test("Une fermeture exige au moins un jour", () => {
  assert.equal(reglagesMoteurSchema.parse({ fermeture:{ jours:1 } }).fermeture.jours,1);
  assert.equal(reglagesMoteurSchema.safeParse({ fermeture:{ jours:0 } }).success,false);
});
test("Réglage des fermetures enregistré avant la durée maximale", () => {
  const { fermeture } = reglagesMoteurSchema.parse({ fermeture:{ jours:10,part_base:0.8,attente:20 } });
  assert.deepEqual(fermeture,{ jours:10,part_base:0.8,duree_max:30,attente:20 });
});
test("Observation facultative, anciens réglages inchangés", () => {
  const avant=REGLAGES_PLAN_DEFAUT.reconquete;
  assert.deepEqual(reglagesPlanSchema.parse(avant),avant);
  assert.deepEqual(reglagesPlanSchema.parse({...avant,observation:["baisse"]}).observation,["baisse"]);
  assert.equal(reglagesPlanSchema.safeParse({...avant,observation:"baisse"}).success,false);
});
test("Schémas stricts", () => {
  for (const [schema, valeur] of [[reglagesMoteurSchema,{}],[etapePlanSchema,PLANS_DEFAUT.reconquete.etapes.perdue[0]],
    [reglagesPlanSchema,REGLAGES_PLAN_DEFAUT.libre],[terminerSchema,{}],[filtresSchema,{}]]) {
    schema.parse(valeur);
    assert.equal(schema.safeParse({...valeur,inconnue:true}).success,false);
  }
  for (const capacite_jour of [0,null,99]) M.equipe.parse({capacite_jour});
  for (const capacite_jour of [-1,1.5,100]) assert.equal(M.equipe.safeParse({capacite_jour}).success,false);
  M.contacts.parse({canal_prefere:"whatsapp"});
  for (const objet of ["plans","plan_inscriptions","promotions","messages","canaux","oppositions","objectifs"]) filtresSchema.parse({objet});
  for (const [r,d] of [["comptes",{mobile:null}],["activites",{script:"test"}],["reglages",{moteur:{}}]]) assert.equal(M[r].safeParse(d).success,false);
});
for (const [modele, valeurs] of Object.entries(REGLAGES_PLAN_DEFAUT)) test(modele, () => {
  reglagesPlanSchema.parse(valeurs);
  for (const [motif, etapes] of Object.entries(PLANS_DEFAUT[modele]?.etapes || {manuel:[]})) {
    const attendu = Object.entries({perdues:["perdue","essai"],a_retenir:["silence","decrochage","baisse","gamme","risque"],
      comptes_ouverts:["inscrite_recente","inscrite_tiede","inscrite_ancienne"],premiers_mois:["demarrage","a_consolider"]}).find(([,l]) => l.includes(motif));
    assert.equal(voletDe(modele,motif), attendu?.[0] ?? null);
    for (const etape of etapes) {
      etapePlanSchema.parse(etape);
      if (["whatsapp","email"].includes(etape.type)) assert.ok(etape.message.includes("{expediteur}"));
    }
  }
});
console.log(`CRM règles : ${ok} ok, ${ko} ko`);
process.exit(ko ? 1 : 0);
