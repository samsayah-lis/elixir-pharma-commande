// Règles d'affichage partagées, sans modifier le calcul des prix.
import { parisToday, totalTierFor } from "./gp-pricing.js";

export function objectiveDuplicatesTotal(op, lines) {
  const last = totalTierFor(op, 0).tiers.at(-1);
  return !!last && op.tier_mode !== "individuel" && op.objective_type === "unites"
    && Number(op.objective_value) === last.min_qty && lines.every(l => Number(l.weight ?? 1) === 1);
}
export function operationPhase(op, today = parisToday()) {
  if (op.status !== "ouverte") return op.status;
  if (op.start_date && today < op.start_date) return "a_venir";
  if (op.end_date && today > op.end_date) return "cloturee";
  return "ouverte";
}
export const operationClosed = op => !["brouillon", "a_venir", "ouverte"].includes(operationPhase(op));

// Aucun pluriel déduit d'un nom commercial : libellés explicitement renseignés, sinon ×.
export function giftLabel(gift, qty) {
  const n = Number(qty || 0).toLocaleString("fr-FR");
  const label = Number(qty) === 1 ? gift?.label : gift?.label_plural;
  return label ? `${n} ${label}` : `${n} × ${gift?.name || "cadeau"}`;
}
export const giftOffer = (gift, qty) => `${giftLabel(gift, qty)} offert${Number(qty) === 1 ? "" : "s"}`;

// Aperçu admin : les prix du formulaire sont des textes à virgule (« 13,07 »), convertis pour le moteur.
const nombre = v => v == null || String(v).trim() === "" ? null : Number(String(v).replace(/\s/g, "").replace(",", "."));
export const previewGiftLines = lines => lines.map((l, i) => ({ ...l, id: l.id || `preview-${i}`,
  price_gross: nombre(l.price_gross), discount_pct: nombre(l.discount_pct) || 0 }));
