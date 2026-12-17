import { objectiveDuplicatesTotal, operationPhase, operationClosed } from "../src/gp-display.js";
import { view } from "../netlify/functions/_gp-view.js";
// Tests du moteur de prix des commandes groupées : node scripts/test-gp-pricing.mjs
// Convention : quantités saisies = unités FACTURÉES ; les UG sont calculées et ajoutées.
import { totalTierFor, objectiveContribution, objectiveIsAdditive, sumSlots, priceLine, priceOrder, objectiveProgress, ugFor, invoiceDiscount, splitInteger, allocateFree, freeBySlot, odooLine, round2, packCheck, packIssues, packLabel } from "../src/gp-pricing.js";
import { summarize } from "../netlify/functions/_gp.js";
import { confirmationEmail } from "../netlify/functions/_gp-mail.js";
let ok = 0, ko = 0;
const eq = (label, got, exp) => { const g = typeof got === "number" ? round2(got) : got; const x = typeof exp === "number" ? round2(exp) : exp; if (JSON.stringify(g) === JSON.stringify(x)) ok++; else { ko++; console.log("✗", label, "→", JSON.stringify(g), "attendu", JSON.stringify(x)); } };
const L1 = { id: "a", price_gross: 10, discount_mode: "paliers", discount_tiers: [{ min_qty: 50, pct: 5 }, { min_qty: 100, pct: 10 }], ug_tiers: [{ min_qty: 12, free_qty: 2 }], weight: 1, vat_rate: 2.1 };
const L2 = { id: "b", price_gross: 20, discount_mode: "unitaire", discount_pct: 3, ug_tiers: [], weight: 2, vat_rate: 20 };

// ── Remise sur facture par paliers (sur les unités facturées)
eq("palier 49", invoiceDiscount(L1, 49).pct, 0); eq("palier 50", invoiceDiscount(L1, 50).pct, 5); eq("palier 150", invoiceDiscount(L1, 150).pct, 10);
eq("prochain palier à 60 : encore 40", invoiceDiscount(L1, 60).next.missing, 40);

// ── 3 remises : 1re, puis 2e et 3e en cascade ou additionnelles
const R = (extra, first = { discount_mode: "unitaire", discount_pct: 30 }) => ({ price_gross: 10, ...first, extra_discounts: extra });
eq("30 % puis 10 % en cascade = 37 %", invoiceDiscount(R([{ mode: "unitaire", pct: 10, combine: "cascade" }]), 1).pct, 37);
eq("30 % + 10 % additionnelle = 40 %", invoiceDiscount(R([{ mode: "unitaire", pct: 10, combine: "additionnelle" }]), 1).pct, 40);
eq("30, 10 cascade, 5 additionnelle = 42 %", invoiceDiscount(R([{ mode: "unitaire", pct: 10, combine: "cascade" }, { mode: "unitaire", pct: 5, combine: "additionnelle" }]), 1).pct, 42);
eq("30, 10 additionnelle, 5 cascade = 43 %", invoiceDiscount(R([{ mode: "unitaire", pct: 10, combine: "additionnelle" }, { mode: "unitaire", pct: 5, combine: "cascade" }]), 1).pct, 43);
const R2 = R([{ mode: "paliers", tiers: [{ min_qty: 50, pct: 5 }], combine: "cascade" }]);
eq("2e remise par paliers : 49 u. → 30 %", invoiceDiscount(R2, 49).pct, 30);
eq("2e remise par paliers : 50 u. → 33,5 %", invoiceDiscount(R2, 50).pct, 33.5);
eq("prochain palier (2e remise) : encore 1 → 33,5 %", [invoiceDiscount(R2, 49).next.rank, invoiceDiscount(R2, 49).next.missing, round2(invoiceDiscount(R2, 49).next.totalPct)], [2, 1, 33.5]);
eq("prix après 3 remises", priceLine({ tier_mode: "individuel", rfa_pct: 0 }, R([{ mode: "unitaire", pct: 10, combine: "cascade" }]), 10, 10).unitAfterInvoice, 6.3);
eq("remise 2 absente ou vide sans effet", invoiceDiscount(R([{ mode: "aucune", combine: "additionnelle" }]), 1).pct, 30);
eq("cumul plafonné à 100 %", invoiceDiscount(R([{ mode: "unitaire", pct: 60, combine: "additionnelle" }, { mode: "unitaire", pct: 30, combine: "additionnelle" }], { discount_mode: "unitaire", discount_pct: 30 }), 1).pct, 100);

// ── UG « 12 + 2 » : 2 offertes par tranche de 12 facturées
eq("UG 11 facturées", ugFor(L1, 11).free, 0); eq("UG 12 facturées", ugFor(L1, 12).free, 2);
eq("UG 23 facturées", ugFor(L1, 23).free, 2); eq("UG 24 facturées", ugFor(L1, 24).free, 4);
eq("prochaine UG à 20 : encore 4 pour +2", [ugFor(L1, 20).next.missing, ugFor(L1, 20).next.gain], [4, 2]);
eq("prochaine UG à 0 : encore 12", ugFor(L1, 0).next.missing, 12);
const LM = { ug_tiers: [{ min_qty: 12, free_qty: 2 }, { min_qty: 24, free_qty: 5 }] };
eq("multi-paliers à 24 : 24+5 l'emporte (5)", ugFor(LM, 24).free, 5);
eq("multi-paliers à 36 : 12+2 donne 6, 24+5 donne 5 → 6", ugFor(LM, 36).free, 6);

// ── Répartition entière au plus fort reste (somme exacte)
eq("4 UG pour 20 et 10 → 3 et 1", splitInteger(4, [{ key: "A", weight: 20 }, { key: "B", weight: 10 }]), { A: 3, B: 1 });
eq("2 UG pour 12 et 11 → 1 et 1", splitInteger(2, [{ key: "A", weight: 12 }, { key: "B", weight: 11 }]), { A: 1, B: 1 });
eq("7 UG pour 3 pharmacies égales → somme 7", Object.values(splitInteger(7, [{ key: "c", weight: 5 }, { key: "a", weight: 5 }, { key: "b", weight: 5 }])).reduce((s, n) => s + n, 0), 7);
eq("égalité : clé la plus petite d'abord", splitInteger(1, [{ key: "b", weight: 5 }, { key: "a", weight: 5 }]), { b: 0, a: 1 });
eq("poids nul → 0", splitInteger(3, [{ key: "a", weight: 0 }, { key: "b", weight: 4 }]), { a: 0, b: 3 });

// ── UG par pharmacie : collectif (groupe 30 → 4 UG répartis) / individuel (chacun sa tranche)
const opC = { id: "op", tier_mode: "collectif", rfa_pct: 2, fee_pct: 2, coop_mode: "aucune" };
const opI = { ...opC, tier_mode: "individuel" };
eq("collectif 20 + 10 → 3 + 1", allocateFree(opC, L1, { A: 20, B: 10 }), { A: 3, B: 1 });
eq("individuel 20 + 10 → 2 + 0", allocateFree(opI, L1, { A: 20, B: 10 }), { A: 2, B: 0 });
// chacun garde ses propres gratuités ; seul le surplus du groupe est réparti
eq("A 12 seule → 2 ; B rejoint avec 5 → A garde 2, B 0", allocateFree(opC, L1, { A: 12, B: 5 }), { A: 2, B: 0 });
eq("A 6 + B 6 → 1 + 1", allocateFree(opC, L1, { A: 6, B: 6 }), { A: 1, B: 1 });
eq("A, B, C à 6 : 18 u. → 2 UG pour le groupe, 1 max chacun", (() => { const a = allocateFree(opC, L1, { A: 6, B: 6, C: 6 }); return [Object.values(a).reduce((s, n) => s + n, 0), Math.max(...Object.values(a))]; })(), [2, 1]);
eq("somme = UG du groupe (30 → 4)", Object.values(allocateFree(opC, L1, { A: 20, B: 10 })).reduce((s, n) => s + n, 0), 4);
eq("paliers multiples : jamais plus que le labo (36 → 6)", Object.values(allocateFree(opC, LM, { A: 24, B: 12 })).reduce((s, n) => s + n, 0), 6);
eq("remise 10 % seule = exactement 10", invoiceDiscount({ discount_mode: "paliers", discount_tiers: [{ min_qty: 50, pct: 10 }] }, 55).pct, 10);

// ── UG d'une pharmacie réparties entre ses dates
eq("30 UG sur 60/60/60 → 10/10/10", freeBySlot(30, { s1: 60, s2: 60, s3: 60 }, ["immediat", "s1", "s2", "s3"]), { s1: 10, s2: 10, s3: 10 });
eq("2 UG sur 5/5/5 → les 2 premières dates", freeBySlot(2, { s1: 5, s2: 5, s3: 5 }, ["immediat", "s1", "s2", "s3"]), { s1: 1, s2: 1 });
eq("somme conservée", Object.values(freeBySlot(5, { immediat: 7, s2: 3 }, ["immediat", "s1", "s2"])).reduce((s, n) => s + n, 0), 5);

// ── Prix : la pharmacie paie ses unités facturées ; les UG s'ajoutent
const pc = priceLine(opC, L1, 20, 100);
eq("collectif : palier 10 % sur 100 facturées", pc.invoicePct, 10);
eq("collectif : net facturé", pc.unitAfterRfa, 10 * 0.9 * 0.98);
const one = priceOrder(opI, [L1], { a: 12 }, { a: 12 });
eq("12 facturées → 2 UG, 14 reçues", [one.rows[0].qty, one.rows[0].free, one.rows[0].received], [12, 2, 14]);
eq("montant = 12 × prix net (UG gratuites)", one.totals.net, 12 * 10 * 0.98);
eq("totaux d'unités", [one.totals.units, one.totals.freeUnits, one.totals.receivedUnits], [12, 2, 14]);
eq("valeur des UG", one.totals.ugValue, 2 * 10);
eq("prix par unité reçue", one.rows[0].receivedUnitNet, 12 * 9.8 / 14);

// ── Récap : coopération par pharmacie + frais
const opK = { ...opC, coop_mode: "par_pharmacie", coop_amount: 10 };
const o = priceOrder(opK, [L1, L2], { a: 20, b: 5 }, { a: 100, b: 5 }, { free: { a: 3 } });
const netL1 = 20 * 10 * 0.9 * 0.98, netL2 = 5 * 20 * 0.97 * 0.98;
eq("brut = facturées × prix brut", o.totals.gross, 300);
eq("UG attribuées reprises", o.rows[0].free, 3);
eq("après RFA", o.totals.net + o.totals.coop, netL1 + netL2); eq("coop", o.totals.coop, 10);
eq("frais 2 %", o.totals.fee, (netL1 + netL2 - 10) * 0.02); eq("total HT", o.totals.totalHT, (netL1 + netL2 - 10) * 1.02);
eq("lignes cohérentes avec le net", o.rows[0].totalNet + o.rows[1].totalNet, o.totals.net);
// coopération « total » au prorata
const opT = { ...opC, coop_mode: "total", coop_amount: 100 };
const oT = priceOrder(opT, [L1], { a: 20 }, { a: 100 }, { groupNetAfterRfa: 100 * 10 * 0.9 * 0.98 });
eq("coop totale : 20 % de 100 €", oT.totals.coop, 20);

// ── Ligne Odoo : 14 unités au prix brut, remise = montant dû
const lo = odooLine(10, 14, 12 * 9);
eq("14 u. × 10 € − 22,86 % ≈ 108 €", [lo.qty, lo.price_unit, lo.discount], [14, 10, 22.86]);
eq("montant Odoo à 1 centime près", Math.abs(lo.qty * lo.price_unit * (1 - lo.discount / 100) - 108) < 0.01, true);
const lf = odooLine(10, 10, 102);   // frais sans remise : pas de remise négative
eq("frais sans remise → prix net au centime, remise 0", [lf.price_unit, lf.discount], [10.2, 0]);
const l3 = odooLine(4.125, 140, 495);   // prix brut à 3 décimales : remise calculée sur 4,13 envoyé à Odoo
eq("prix à 3 décimales : montant Odoo à 1 ct", Math.abs(l3.qty * l3.price_unit * (1 - l3.discount / 100) - 495) < 0.01, true);
const lx = odooLine(4.9, 150, 749.7);   // frais sans remise : prix au centime supérieur + petite remise
eq("frais sans remise : montant exact", Math.abs(lx.qty * lx.price_unit * (1 - lx.discount / 100) - 749.7) < 0.01, true);
// devis d'une livraison : 60 facturées + 10 UG, prix net frais compris
const r0 = priceOrder(opI, [L1], { a: 60 }, { a: 60 }, { feePct: 2 }).rows[0];
const l60 = odooLine(r0.gross, 60 + 10, 60 * r0.unitWithFee);
eq("60 + 10 UG → 70 u., montant = 60 × net frais compris", Math.abs(l60.qty * l60.price_unit * (1 - l60.discount / 100) - 60 * r0.unitWithFee) < 0.05 && l60.qty === 70, true);

// ── Objectif (sur les unités facturées)
const g = { a: 100, b: 5 };
eq("objectif unités : 100 + 5×2 = 110", objectiveProgress({ ...opC, objective_type: "unites", objective_value: 200 }, [L1, L2], g).value, 110);
eq("objectif brut : 100×10 + 5×20", objectiveProgress({ ...opC, objective_type: "montant_brut", objective_value: 5000 }, [L1, L2], g).value, 1100);
eq("objectif net collectif : facturé après remise facture", objectiveProgress({ ...opC, objective_type: "montant_net", objective_value: 5000 }, [L1, L2], g).value, 100 * 9 + 5 * 19.4);

// ── Colisage (par livraison, sur la quantité saisie)
const PM = { id: "m", pack_size: 12, pack_rule: "multiple" }, PN = { id: "n", pack_size: 12, pack_rule: "minimum" }, PI = { id: "i", pack_size: 12, pack_rule: "aucune" };
eq("multiple : 24 accepté", packCheck(PM, 24), null);
eq("multiple : 18 refusé → 24", [packCheck(PM, 18).text, packCheck(PM, 18).suggestion], ["par 12", 24]);
eq("multiple : 6 refusé → 12", packCheck(PM, 6).suggestion, 12);
eq("0 toujours permis", [packCheck(PM, 0), packCheck(PN, 0)], [null, null]);
eq("minimum : 13 accepté, 11 refusé → 12", [packCheck(PN, 13), packCheck(PN, 11).suggestion], [null, 12]);
eq("indicatif : jamais bloquant", packCheck(PI, 5), null);
eq("sans colisage ou colis de 1 : jamais bloquant", [packCheck({ pack_rule: "multiple" }, 5), packCheck({ pack_size: 1, pack_rule: "multiple" }, 5)], [null, null]);
eq("chaque livraison vérifiée séparément", packIssues([PM, PN], { m: { s1: 12, s2: 6 }, n: { s1: 5, s2: 0 } }).map(x => `${x.line.id}:${x.slot_id}:${x.suggestion}`), ["m:s2:12", "n:s1:12"]);
eq("libellés", [packLabel(PM), packLabel(PN), packLabel(PI), packLabel({})], ["Colis de 12 · commande par 12", "Colis de 12 · minimum 12", "Colis de 12", ""]);
// ── Remise sur le total, toutes références et livraisons confondues
const TT = [[36, 10], [100, 11], [300, 14], [1200, 20]].map(([min_qty, pct]) => ({ min_qty, pct }));
const TC = { ...opC, total_tiers: TT, rfa_pct: 0 }, TI = { ...TC, tier_mode: "individuel" };
const TL = [{ ...L1, discount_mode: "unitaire", discount_pct: 5, weight: 20 }, { ...L2, discount_mode: "aucune" }];
for (const [units, pct] of [[35, 0], ...TT.map(t => [t.min_qty, t.pct]), [1199, 14], [1200, 20]]) eq(`total ${units}`, totalTierFor(TC, units).pct, pct);
eq("prochain total à 100 : encore 200", totalTierFor(TC, 100).next, { min_qty: 300, pct: 14, missing: 200 });
eq("dernier palier sans suivant", totalTierFor(TC, 1200).next, null);
eq("paliers valides et triés", totalTierFor({ total_tiers: [TT[1], { min_qty: 0, pct: 10 }, { min_qty: 1.5, pct: 10 }, { min_qty: 1, pct: 100 }, TT[0]] }, 0).tiers, TT.slice(0, 2));
const QA = sumSlots({ a: { immediat: 8, suite: 2 }, b: { suite: 8 } }), QB = { a: 10, b: 8 }, QG = { a: 20, b: 16 };
const PA = priceOrder(TC, TL, QA, QG), PB = priceOrder(TC, TL, QB, QG);
eq("deux références sous 36 : palier sur 36", PA.rows.map(r => r.totalPct), [10, 10]);
eq("même taux pour les deux pharmacies", PB.rows.map(r => r.totalPct), PA.rows.map(r => r.totalPct));
eq("cascade produit 5 puis total 10", PA.rows[0].invoicePct, 14.5);
eq("total avant RFA", priceLine({ ...TC, rfa_pct: 10 }, TL[0], 10, 20, 36).unitAfterRfa, 7.695);
eq("appel collectif par ligne garde tout le groupe", priceOrder(TC, TL, { a: 10 }, QG).rows[0].totalPct, 10);
eq("collectif inclut ma quantité absente du groupe", priceOrder(TC, TL, { a: 20, b: 16 }, {}).rows[0].totalPct, 10);
eq("individuel ignore le groupe", priceOrder(TI, TL, QA, QG).rows.map(r => r.totalPct), [0, 0]);
eq("individuel additionne ses références", priceOrder(TI, TL, QG, { a: 1000 }).rows.map(r => r.totalPct), [10, 10]);
const obj = { ...TI, objective_type: "montant_net", objective_value: 1000 };
eq("objectif individuel additif", objectiveIsAdditive(obj), true);
eq("contributions individuelles", objectiveProgress(obj, TL, QG, { A: QA, B: QB }).value, objectiveContribution(obj, TL, QA) + objectiveContribution(obj, TL, QB));
eq("objectif collectif remisé", objectiveProgress({ ...obj, tier_mode: "collectif" }, TL, QG).value, PA.totals.net + PB.totals.net);
const po = TL.reduce((a, l) => a + QG[l.id] * priceLine(TC, l, QG[l.id], QG[l.id], 36).unitAfterInvoice, 0);
eq("bon labo = somme pharmacies hors frais", po, PA.totals.net + PB.totals.net);
let delivered = 0;
for (const qs of [QA, QB]) for (const l of TL) for (const q of [qs[l.id] / 2, qs[l.id] / 2]) delivered += q * priceLine(TI, l, qs[l.id], QG[l.id], Object.values(qs).reduce((a, n) => a + n, 0)).unitAfterInvoice;
eq("bon individuel toutes livraisons = somme pharmacies", delivered, priceOrder(TI, TL, QA, QG).totals.net + priceOrder(TI, TL, QB, QG).totals.net);
const od = odooLine(PA.rows[0].gross, PA.rows[0].received, PA.rows[0].totalNet);
eq("Odoo conserve le montant remisé", od.qty * od.price_unit * (1 - od.discount / 100), PA.rows[0].totalNet);
eq("paliers vides strictement sans effet", priceOrder({ ...opC, total_tiers: [] }, TL, QA, QG), priceOrder(opC, TL, QA, QG));
let missingTotal = false;
try { priceLine(TC, TL[0], 10, 20); } catch (e) { missingTotal = /totalBilled/.test(e.message); }
eq("total manquant : erreur claire", missingTotal, true);

// Le récapitulatif compte Elixir, mais ignore les brouillons et les lignes retirées.
const data = { op: { ...TC, delivery_slots: [{ id: "suite" }] }, lines: TL,
  participants: ["A", "B", "elixir", "draft"].map(pharmacy_id => ({ pharmacy_id })),
  orders: ["A", "B", "elixir"].map(pharmacy_id => ({ pharmacy_id, status: "confirmee" })),
  qty: [{ pharmacy_id: "A", line_id: "a", slot_id: "immediat", qty: 10 },
    { pharmacy_id: "B", line_id: "b", slot_id: "suite", qty: 16 },
    { pharmacy_id: "elixir", line_id: "a", slot_id: "suite", qty: 10 },
    { pharmacy_id: "draft", line_id: "a", slot_id: "immediat", qty: 100 },
    { pharmacy_id: "A", line_id: "retiree", slot_id: "immediat", qty: 100 }] };
const recap = summarize(data);
eq("récapitulatif total confirmé avec Elixir", [recap.total_tier.units, recap.total_tier.pct], [36, 10]);
eq("récapitulatif individuel sans palier collectif", summarize({ ...data, op: TI }).total_tier, null);
eq("récapitulatif historique sans palier collectif", summarize({ ...data, op: opC }).total_tier, null);
const mail = (totalTier, operation = { ...TC, status: "ouverte" }) => confirmationEmail({ op: operation, summary: PA, bySlot: {}, stockByLine: {}, totalTier }).html;
eq("mail prochain palier et accents", mail(totalTierFor(TC, 100)).includes("Encore 200 unités pour que tout le groupe passe à −14 %"), true);
eq("mail unité au singulier", mail(totalTierFor(TC, 35)).includes("Encore 1 unité pour"), true);
eq("mail dernier palier", mail(totalTierFor(TC, 1200)).includes("Encore"), false);

eq("mail sans remise sous le premier palier", mail(totalTierFor(TC, 35)).includes("pas encore de remise"), true);
eq("mail milliers et décimale française", mail({ ...totalTierFor(TC, 1200), pct: 20.5 }).includes("1 200 unités facturées, remise sur le total atteinte : −20,5 %"), true);
// Affichage : l'objectif ne fait doublon que dans le même périmètre et avec les mêmes poids.
const duplicateOp = { ...TC, objective_type: "unites", objective_value: "1200", total_tiers: [...TT].reverse() };
const plainLines = TL.map(l => ({ ...l, weight: "1" }));
eq("objectif identique au dernier seuil trié", objectiveDuplicatesTotal(duplicateOp, plainLines), true);
eq("objectif distinct conservé", objectiveDuplicatesTotal({ ...duplicateOp, objective_value: 300 }, plainLines), false);
eq("objectif individuel conservé", objectiveDuplicatesTotal({ ...duplicateOp, tier_mode: "individuel" }, plainLines), false);
eq("objectif pondéré conservé", objectiveDuplicatesTotal(duplicateOp, TL), false);
eq("objectif monétaire conservé", objectiveDuplicatesTotal({ ...duplicateOp, objective_type: "montant_net" }, plainLines), false);
eq("objectif sans paliers conservé", objectiveDuplicatesTotal({ ...duplicateOp, total_tiers: [] }, plainLines), false);
for (const status of ["brouillon", "a_venir", "ouverte", "cloturee", "commandee", "terminee", "annulee"])
  eq(`phase ${status}`, operationClosed({ status }), ["cloturee", "commandee", "terminee", "annulee"].includes(status));
eq("phase admin après échéance", operationPhase({ status: "ouverte", end_date: "2027-01-01" }, "2027-01-02"), "cloturee");
eq("phase avant ouverture", operationPhase({ status: "ouverte", start_date: "2027-01-03" }, "2027-01-02"), "a_venir");
eq("date de fin incluse", operationPhase({ status: "ouverte", end_date: "2027-01-02" }, "2027-01-02"), "ouverte");
eq("mail précise la remise sur le total à zéro", mail(totalTierFor(TC, 35)).includes("pas encore de remise sur le total"), true);
eq("mail précise la remise sur le total atteinte", mail(totalTierFor(TC, 100)).includes("remise sur le total atteinte : −11 %"), true);
for (const operation of [{ ...TC, status: "cloturee" }, { ...TC, status: "ouverte", end_date: "2000-01-01" },
  { ...TC, status: "ouverte", start_date: "2999-01-01" }, { ...TC, status: "brouillon" }])
  eq(`mail sans incitation ${operation.status} ${operation.start_date || operation.end_date || ""}`, mail(totalTierFor(TC, 100), operation).includes("Encore"), false);

// Toute requête est interceptée : aucun accès à Supabase, Odoo ni aux e-mails.
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async () => { throw new Error("Réseau interdit dans les tests gp"); };
  const filtered = await view({ ...data, qty: [...data.qty,
    { pharmacy_id: "A", line_id: "a", slot_id: "retiree", qty: 1000 },
    { pharmacy_id: "A", line_id: "a", slot_id: "suite", qty: 2 }] }, { id: "A", name: "Exemple" });
  eq("vue : grille limitée aux produits et livraisons présents", filtered.my_order.bySlot, { a: { immediat: 10, suite: 2 } });
  eq("vue : total sans quantités orphelines", filtered.my_summary.totals.units, 12);
  eq("vue : remise sans quantités orphelines", filtered.my_summary.rows[0].totalPct, 10);
  const draft = await view({ ...data, orders: [], qty: [{ pharmacy_id: "A", line_id: "a", slot_id: "immediat", qty: 12 }] }, { id: "A" });
  eq("vue : saisie non confirmée conservée", draft.my_summary.totals.units, 12);

  const { saveOperation } = await import("../netlify/functions/gp-admin.js");
  let stored, triggers, writes;
  globalThis.fetch = async (url, opts = {}) => {
    const path = String(url).split("/rest/v1/")[1];
    if (!path) throw new Error("Requête inattendue dans le test gp");
    const table = path.split("?")[0], method = opts.method || "GET";
    if (method !== "GET") writes.push({ table, method });
    if (table === "gp_operations") return new Response(JSON.stringify([method === "GET" ? stored : { ...stored, ...JSON.parse(opts.body) }]));
    if (table === "gp_triggers") return new Response(JSON.stringify(triggers));
    if (["gp_lines", "gp_participants", "gp_orders", "gp_order_lines"].includes(table)) return new Response("[]");
    throw new Error(`Table inattendue : ${table}`);
  };
  const runSave = async (base, incoming, docs = []) => {
    stored = { id: "00000000-0000-4000-8000-000000000001", name: "Exemple", status: "ouverte", total_tiers: TT, updated_at: "2027-01-01", ...base };
    triggers = docs; writes = [];
    try { await saveOperation({ operation: { id: stored.id, name: stored.name, ...incoming }, lines: [] }, {}); return null; }
    catch (e) { return e; }
  };
  for (const [label, base, docs] of [["devis", {}, [{ slot_id: "immediat" }]], ["bon labo", { po_odoo_id: 123 }, []],
    ["date bon labo", { po_created_at: "2027-01-01" }, []], ["verrouillée", { status: "commandee", po_odoo_id: 123 }, []]]) {
    const refusal = await runSave(base, { total_tiers: [] }, docs);
    eq(`${label} : refus lisible`, refusal?.status === 400 && /Impossible de modifier les paliers/.test(refusal.message), true);
    eq(`${label} : aucune écriture avant refus`, writes.length, 0);
    const same = TT.slice().reverse().map(t => ({ min_qty: String(t.min_qty), pct: String(t.pct) }));
    eq(`${label} : paliers normalisés inchangés acceptés`, await runSave(base, { total_tiers: same }, docs), null);
    eq(`${label} : enregistrement effectué`, writes.some(w => w.table === "gp_operations" && w.method === "PATCH"), true);
    eq(`${label} : champ absent accepté`, await runSave(base, { notes: "Note modifiée" }, docs), null);
  }
  eq("sans documents : changement autorisé", await runSave({}, { total_tiers: [] }), null);
  eq("absent et vide équivalents même avec devis", await runSave({ total_tiers: undefined }, { total_tiers: [] }, [{ slot_id: "immediat" }]), null);
} finally { globalThis.fetch = originalFetch; }

// Jauge JSX chargée en mémoire : aucune sortie générée dans le dépôt.
const { build } = await import("esbuild");
const { createRequire } = await import("node:module");
const { pathToFileURL } = await import("node:url");
const require = createRequire(import.meta.url);
const bundled = await build({ entryPoints: [new URL("../src/components/JaugeGroupe.jsx", import.meta.url).pathname],
  bundle: true, write: false, platform: "node", format: "esm", jsx: "automatic",
  plugins: [{ name: "react-local", setup(b) { b.onResolve({ filter: /^react(\/.*)?$/ }, a => ({ path: pathToFileURL(require.resolve(a.path)).href, external: true })); } }] });
const { gainsPalier, default: JaugeGroupe } = await import("data:text/javascript;base64," + Buffer.from(bundled.outputFiles[0].text).toString("base64"));
const { createElement } = await import("react"), { renderToStaticMarkup } = await import("react-dom/server");
const displayOp = { tier_mode: "collectif", fee_pct: 2, total_tiers: [{ min_qty: 36, pct: 10 }, { min_qty: 72, pct: 15 }] };
const displayLines = [{ id: "a", price_gross: 10 }, { id: "b", price_gross: 20 }];
const displayMine = { a: 10, b: 5 }, displayGroup = { a: 20, b: 16 };
const displayCalc = { mine: displayMine, group: displayGroup, summary: priceOrder(displayOp, displayLines, displayMine, displayGroup) };
const gain = gainsPalier(displayOp, displayLines, displayCalc, { fee_pct: 2 });
eq("jauge : seul le gain acquis subsiste", Object.keys(gain), ["together"]);
eq("jauge : gain acquis frais compris inchangé", gain.together, 20.4);
eq("jauge : aucun gain collectif en individuel", gainsPalier({ ...displayOp, tier_mode: "individuel" }, displayLines, displayCalc, {}).together, 0);
const gaugeHtml = renderToStaticMarkup(createElement(JaugeGroupe, { op: displayOp, lines: displayLines, calc: displayCalc, view: { fee_pct: 2 } }));
eq("jauge : gain acquis visible", gaugeHtml.includes("Déjà économisé grâce au groupe"), true);
eq("jauge : gain futur retiré", gaugeHtml.includes("De moins sur votre commande"), false);
eq("jauge : palette claire explicite", gaugeHtml.includes('class="gp-jauge ex-clair"') && !gaugeHtml.includes("ex-on-dark"), true);

console.log(`${ok} OK, ${ko} échec(s)`);
process.exit(ko ? 1 : 0);
