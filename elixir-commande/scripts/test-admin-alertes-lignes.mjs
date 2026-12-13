import { etatStock, lignesAlertes, filtrerLignes, trierLignes, resumeLignes, cipsAttendus, csvLignes } from "../src/components/admin-alertes-lignes.js";
let ok = 0, ko = 0;
const eq = (nom, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`✗ ${nom} → ${JSON.stringify(a)} attendu ${JSON.stringify(b)}`); } };
const produits = [
  { cip: "001", nom: "Zinc", pret: true, prix: 12.5, cip_servi: "009", pharmacies: [
    { nom: "Étoile", cip: "101", depuis: "2026-12-01T23:30:00Z" },
    { nom: null, cip: "999", pharmacy_cip: "102", depuis: "2026-12-03T12:00:00Z" },
  ] },
  { cip: "002", nom: "Acide", en_stock: true, pharmacies: [{ nom: "Étoile", cip: "101", depuis: "2026-12-02T12:00:00Z" }] },
  { cip: "003", nom: "Baume", connu: true, pharmacies: [{ nom: "Alpha", cip: "103", depuis: "2026-11-30T12:00:00Z" }] },
  { cip: "004", nom: null, pharmacies: [{ nom: "Alpha", cip: "103", depuis: "2026-12-04T12:00:00Z" }] },
];
const ls = lignesAlertes(produits);
eq("aplatissement", ls.length, 5);
eq("clé et repli CIP", ls[0].cle, "101|001");
eq("priorité pharmacy_cip", ls[1].cle, "102|001");
eq("noms nuls", [ls[1].pharmacieNom, ls[4].produitNom], [null, null]);
eq("objets d'origine", [ls[0].produit === produits[0], ls[0].pharmacie === produits[0].pharmacies[0]], [true, true]);
eq("CIP servi", ls[0].cipServi, "009");
eq("états", ls.map(l => l.etat), ["pret", "pret", "sans_prix", "rupture", "absent"]);
eq("priorité états", [etatStock({ pret: true, en_stock: true, connu: true }), etatStock({ en_stock: true, connu: true }), etatStock(null)], ["pret", "sans_prix", "absent"]);
eq("accents et casse", filtrerLignes(ls, "ETOILE").length, 2);
eq("tous les mots", filtrerLignes(ls, "  etoile  ZINC ").map(l => l.cle), ["101|001"]);
eq("CIP pharmacie et produit", filtrerLignes(ls, "102 001").map(l => l.cle), ["102|001"]);
eq("aucun résultat", filtrerLignes(ls, "etoile baume"), []);
eq("filtre vide", filtrerLignes(ls, "  "), ls);
const cles = (tri) => trierLignes(ls, tri).map(l => l.cle);
eq("tri pharmacie puis produit", cles("pharmacie"), ["103|003", "103|004", "101|002", "101|001", "102|001"]);
eq("tri produit puis pharmacie", cles("produit"), ["101|002", "103|003", "101|001", "102|001", "103|004"]);
eq("tri date", cles("date"), ["103|003", "101|001", "101|002", "102|001", "103|004"]);
eq("tri stock", cles("stock"), ["101|001", "102|001", "101|002", "103|003", "103|004"]);
eq("tri stock puis produit", trierLignes([{ ...ls[0], produitNom: "Z" }, { ...ls[2], etat: "pret" }], "stock").map(l => l.cip), ["002", "001"]);
for (const tri of ["pharmacie", "produit", "date", "stock"]) {
  const egalites = [{ ...ls[0], cle: "b" }, { ...ls[0], cle: "a" }];
  eq(`tri stable ${tri}`, trierLignes(egalites, tri).map(l => l.cle), ["b", "a"]);
}
eq("tableau intact", ls.map(l => l.cle), ["101|001", "102|001", "101|002", "103|003", "103|004"]);
eq("résumé", resumeLignes(ls), { lignes: 5, pharmacies: 3, produits: 4 });
eq("CIP et quantités distinctes", cipsAttendus([...ls, ls[0]]), [{ cip: "001", qty: 2 }, { cip: "002", qty: 1 }, { cip: "003", qty: 1 }, { cip: "004", qty: 1 }]);
const maintenant = Date.parse("2026-12-05T23:30:00Z");
const csv = csvLignes(ls, maintenant);
eq("en-têtes", csv.split("\r\n")[0], "Pharmacie;CIP pharmacie;Produit;CIP produit;Demandée le;Jours d'attente;État du stock;Prix net HT");
eq("date Paris, jours et prix français", csv.split("\r\n")[1], "Étoile;101;Zinc;001;02/12/2026;4;En stock;12,50");
eq("CRLF", [csv.split("\r\n").length, /(?<!\r)\n/.test(csv)], [6, false]);
eq("prix absent", csv.split("\r\n")[3].endsWith(";En stock, prix manquant;"), true);
eq("guillemets et sauts de ligne", csvLignes([{ ...ls[0], pharmacieNom: 'A;"B"\nC' }], maintenant).includes('"A;""B""\nC";101'), true);
for (const prefixe of ["=", "+", "-", "@", "\t", "\r"]) {
  const texte = csvLignes([{ ...ls[0], pharmacieNom: `${prefixe}danger`, produitNom: `${prefixe}danger` }], maintenant);
  eq(`protection texte ${JSON.stringify(prefixe)}`, texte.split(`'${prefixe}danger`).length, 3);
}
// un CIP vient de la demande d'une pharmacie : protégé comme un texte ; jours et prix (calculés) ne le sont pas
eq("CIP protégés, prix négatif sans apostrophe", csvLignes([{ ...ls[0], pharmacieCip: "+101", cip: "=1+1", prix: -2.5 }], maintenant).split("\r\n")[1], "Étoile;'+101;Zinc;'=1+1;02/12/2026;4;En stock;-2,50");
eq("prix zéro", csvLignes([{ ...ls[0], prix: 0 }], maintenant).endsWith(";0,00"), true);
eq("date invalide", csvLignes([{ ...ls[0], depuis: "invalide" }], maintenant).includes(";001;;;En stock;"), true);
for (const entree of [null, undefined, {}, "texte"]) {
  eq("produits non-tableau", lignesAlertes(entree), []);
  eq("résumé vide", resumeLignes(entree), { lignes: 0, pharmacies: 0, produits: 0 });
  eq("CIP vides", cipsAttendus(entree), []);
  eq("filtre invalide", filtrerLignes(entree, "a"), []);
  eq("tri invalide", trierLignes(entree, "date"), []);
  eq("CSV vide", csvLignes(entree), csv.split("\r\n")[0]);
}
eq("entrées invalides ignorées", lignesAlertes([null, {}, { cip: "1" }, { cip: "2", pharmacies: {} }, { cip: "3", pharmacies: [null, {}, "x"] }]), []);
console.log(`${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);
