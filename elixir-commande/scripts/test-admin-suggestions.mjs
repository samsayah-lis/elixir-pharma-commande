// Hors ligne, Node seul : node scripts/test-admin-suggestions.mjs
import { pharmaciesARelancer, rupturesAPrevoir, dejaEnRupture, dernierCalcul } from "../src/components/admin-suggestions.js";
let ok = 0, ko = 0;
const eq = (label, got, exp) => { if (JSON.stringify(got) === JSON.stringify(exp)) ok++; else { ko++; console.log("✗", label, "→", JSON.stringify(got), "attendu", JSON.stringify(exp)); } };
const pharmacie = { pharmacy_name: "Pharmacie du Centre", pharmacy_cip: "0012345", total_orders: 3, total_ca: 100, avg_interval_days: 20, days_since_last: 31 };
const eligible = changements => pharmaciesARelancer([{ ...pharmacie, ...changements }]).length;
eq("3 commandes incluses", eligible({}), 1);
eq("2 commandes exclues", eligible({ total_orders: 2 }), 0);
eq("exactement 1,5 intervalle exclu", eligible({ days_since_last: 30 }), 0);
eq("juste au-dessus de 1,5 inclus", eligible({ days_since_last: 30.01 }), 1);
eq("avant le seuil exclu", eligible({ days_since_last: 29 }), 0);
eq("rythme court, 7 jours exclus", eligible({ avg_interval_days: 1, days_since_last: 7 }), 0);
eq("rythme court, 8 jours inclus", eligible({ avg_interval_days: 1, days_since_last: 8 }), 1);
eq("rythme court, 6 jours exclus", eligible({ avg_interval_days: 1, days_since_last: 6 }), 0);
eq("120 jours inclus", eligible({ days_since_last: 120 }), 1);
eq("au-delà de 120 exclu", eligible({ days_since_last: 120.01 }), 0);
eq("intervalle null exclu", eligible({ avg_interval_days: null }), 0);
eq("intervalle zéro exclu", eligible({ avg_interval_days: 0 }), 0);
eq("intervalle négatif exclu", eligible({ avg_interval_days: -1 }), 0);
eq("intervalle absent exclu", eligible({ avg_interval_days: undefined }), 0);
eq("champs et retard, sans CA", pharmaciesARelancer([pharmacie]), [{ pharmacy_name: "Pharmacie du Centre", pharmacy_cip: "0012345", days_since_last: 31, avg_interval_days: 20, retard: 11 }]);
const segments = Array.from({ length: 10 }, (_, i) => ({ ...pharmacie, pharmacy_cip: String(i), total_ca: i * 100 }));
const copieSegments = JSON.stringify(segments);
eq("tri CA décroissant et maximum par défaut", pharmaciesARelancer(segments).map(p => p.pharmacy_cip), ["9", "8", "7", "6", "5", "4", "3", "2"]);
eq("maximum personnalisé pharmacies", pharmaciesARelancer(segments, 2).map(p => p.pharmacy_cip), ["9", "8"]);
eq("maximum zéro pharmacies", pharmaciesARelancer(segments, 0), []);
eq("pharmacies vides", pharmaciesARelancer([]), []);
eq("segments non modifiés", JSON.stringify(segments), copieSegments);
const predictions = [
  { cip: "a", days_before_rupture: 3, velocity: 4, stock: 12 },
  { cip: "b", days_before_rupture: 0, velocity: 2, stock: 0 },
  { cip: "c", days_before_rupture: 3, velocity: 8, stock: 24 },
];
const copiePredictions = JSON.stringify(predictions);
eq("tri délai puis vitesse décroissante", rupturesAPrevoir(predictions).map(p => p.cip), ["c", "a"]);
eq("champs rupture conservés", rupturesAPrevoir(predictions, 1), [predictions[2]]);
eq("maximum zéro ruptures", rupturesAPrevoir(predictions, 0), []);
eq("maximum par défaut ruptures", rupturesAPrevoir(Array.from({ length: 10 }, () => predictions[0])).length, 8);
eq("ruptures vides", rupturesAPrevoir([]), []);
eq("déjà en rupture, champs conservés", dejaEnRupture(predictions), [predictions[1]]);
eq("déjà en rupture vide", dejaEnRupture([]), []);
eq("déjà en rupture maximum zéro", dejaEnRupture(predictions, 0), []);
eq("déjà en rupture maximum par défaut", dejaEnRupture(Array.from({ length: 10 }, () => predictions[1])).length, 8);
const bornes = [
  { cip: "zero", days_before_rupture: 0, level: "critical", velocity: 5 },
  { cip: "negatif", days_before_rupture: -1, velocity: 10 },
  { cip: "rupture", days_before_rupture: 2, level: "rupture", velocity: 7 },
  { cip: "un", days_before_rupture: 1, level: "critical", velocity: 2 },
  { cip: "quatorze", days_before_rupture: 14, level: "warning", velocity: 3 },
];
eq("à venir : jours positifs et niveau hors rupture", rupturesAPrevoir(bornes).map(p => p.cip), ["un", "quatorze"]);
eq("déjà : niveau rupture OU jours non positifs, tri vitesse", dejaEnRupture(bornes).map(p => p.cip), ["negatif", "rupture", "zero"]);
eq("déjà : coupe après tri", dejaEnRupture(bornes, 1).map(p => p.cip), ["negatif"]);
eq("prédictions non modifiées", JSON.stringify(predictions), copiePredictions);
eq("date vide", dernierCalcul([], []), null);
eq("dates absentes ou invalides", dernierCalcul([{}, { updated_at: "invalide" }], [{ updated_at: null }]), null);
const ancien = "2026-12-10T12:00:00Z", recent = "2026-12-13T11:00:00Z";
eq("date récente dans les prédictions", dernierCalcul([{ updated_at: ancien }], [{ updated_at: recent }]), recent);
eq("date récente dans les segments", dernierCalcul([{ updated_at: recent }], [{ updated_at: ancien }]), recent);
eq("comparaison des instants avec fuseaux", dernierCalcul([{ updated_at: "2026-12-13T12:00:00+02:00" }], [{ updated_at: recent }]), recent);
eq("date dans une seule liste", dernierCalcul([], [{ updated_at: ancien }]), ancien);
console.log(`\n${ok} OK, ${ko} KO`);
process.exitCode = ko ? 1 : 0;
