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
