// Hors ligne, Node seul : node scripts/test-admin-commandes.mjs
import { statutCommande, alerteCommande, filtrerCommandes, compterVues, originesPresentes } from "../src/components/admin-commandes.js";
let ok = 0, ko = 0;
const eq = (label, got, exp) => { if (JSON.stringify(got) === JSON.stringify(exp)) ok++; else { ko++; console.log("✗", label, "→", JSON.stringify(got), "attendu", JSON.stringify(exp)); } };
const maintenant = new Date(2026, 11, 13, 12).getTime(), jour = 86400000;
const orders = [
  { id:104, date:new Date(maintenant).toISOString(), pharmacyName:"Pharmacie de l’Étoile", pharmacyEmail:"CONTACT@EXEMPLE.FR", pharmacyCip:"0123456", source:"catalogue", items:[{cip:"3400123456789",name:"Crème réparatrice",synced_ref:"REF-ÉTÉ"}] },
  { id:103, date:new Date(maintenant - jour).toISOString(), source:"api", avisAuto:{code:"double"}, items:[{handled_at:"date"}], enteredBy:"Elixir" },
  { id:102, date:new Date(maintenant - 7 * jour).toISOString(), source:"camp1", processed:true, avisAuto:{code:"recommande"}, items:[{synced_at:"date"}] },
  { id:101, date:new Date(maintenant - 30 * jour).toISOString(), source:"a_verifier", items:[{synced_at:"date"}] },
  { id:100, date:"invalide", source:"justificatif", avisAuto:{code:"recommande"} },
];
const ids = (f = {}, donnees = orders) => filtrerCommandes(donnees, {vue:"toutes", ...f}, maintenant).map(o => o.id);
eq("attente", statutCommande(orders[0]), "attente");
eq("traitée prioritaire", statutCommande(orders[2]), "traitee");
eq("partielle sans envoi", statutCommande(orders[1]), "partielle");
eq("partielle envoyée", statutCommande(orders[3]), "partielle");
eq("sans lignes", statutCommande({}), "attente");
eq("alerte double", alerteCommande(orders[1]), true);
eq("alerte recommande", alerteCommande(orders[4]), true);
eq("alerte source", alerteCommande(orders[3]), true);
eq("traitée sans alerte", alerteCommande(orders[2]), false);
eq("pas d’alerte", alerteCommande({}), false);
eq("à traiter", ids({vue:"a_traiter"}), [104,103,101,100]);
eq("alertes", ids({vue:"alertes"}), [103,101,100]);
eq("partielles", ids({vue:"partielles"}), [103,101]);
eq("traitées", ids({vue:"traitees"}), [102]);
eq("toutes, ordre conservé", ids(), [104,103,102,101,100]);
eq("compteurs", compterVues(orders), {a_traiter:4,alertes:3,partielles:2,traitees:1,toutes:5});
eq("jour local", ids({periode:"jour"}), [104]);
eq("7 jours borne incluse", ids({periode:"7j"}), [104,103,102]);
eq("30 jours borne incluse", ids({periode:"30j"}), [104,103,102,101]);
for (const jours of [7,30]) {
  const dates = [-jours * jour - 1, -jours * jour, 0, 1].map((delta, id) => ({id, date:new Date(maintenant + delta).toISOString()}));
  eq(`${jours} jours bornes à la milliseconde`, ids({periode:`${jours}j`}, dates), [1,2]);
}
const debut = new Date(2026,11,13).getTime();
eq("bornes du jour civil local", ids({periode:"jour"}, [debut-1,debut,new Date(2026,11,14).getTime()-1,new Date(2026,11,14).getTime()].map((date,id) => ({id,date:new Date(date).toISOString()}))), [1,2]);
eq("accents et casse", ids({recherche:"ETOILE crème"}), [104]);
eq("mots répartis entre champs", ids({recherche:"  reparatrice  0123456 CONTACT 104 ref-ete "}), [104]);
eq("CIP produit", ids({recherche:"3400123456789"}), [104]);
eq("tous les mots requis", ids({recherche:"etoile absent"}), []);
eq("recherche blanche", ids({recherche:"   "}), [104,103,102,101,100]);
eq("origine API", ids({origine:"api"}), [103]);
eq("origine saisie", ids({origine:"saisie"}), [103]);
eq("origine campagne", ids({origine:"camp1"}), [102]);
eq("combinaison des filtres", ids({vue:"partielles",periode:"7j",origine:"saisie",recherche:"103"}), [103]);
eq("combinaison exclue", ids({vue:"traitees",origine:"api"}), []);
eq("origines et campagne nommée", originesPresentes(orders,[{id:"camp1",name:"Campagne hiver"}]), [
  {valeur:"catalogue",libelle:"Site",n:1}, {valeur:"api",libelle:"API",n:1}, {valeur:"justificatif",libelle:"Justificatif labo",n:1},
  {valeur:"a_verifier",libelle:"À vérifier",n:1}, {valeur:"saisie",libelle:"Saisie Elixir",n:1}, {valeur:"camp1",libelle:"Campagne hiver",n:1},
]);
eq("campagne inconnue", originesPresentes([{source:"inconnue"}]), [{valeur:"inconnue",libelle:"inconnue",n:1}]);
eq("comptage origines multiples", originesPresentes([{source:"api",enteredBy:"A"},{source:"api",enteredBy:"B"}]), [{valeur:"api",libelle:"API",n:2},{valeur:"saisie",libelle:"Saisie Elixir",n:2}]);
eq("origines vides", originesPresentes([], [{id:"absente",name:"Absente"}]), []);
eq("liste vide", ids({}, []), []);
eq("compteurs vides", compterVues([]), {a_traiter:0,alertes:0,partielles:0,traitees:0,toutes:0});
const copie = JSON.stringify(orders);
filtrerCommandes(orders, {vue:"alertes",recherche:"103"}, maintenant);
compterVues(orders); originesPresentes(orders);
eq("entrée non modifiée", JSON.stringify(orders), copie);
console.log(`\n${ok} OK, ${ko} KO`);
process.exitCode = ko ? 1 : 0;
