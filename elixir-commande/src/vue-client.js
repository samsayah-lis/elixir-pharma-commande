import { cleLabo } from './labo-menu.js';

// 02/12/2026 — Zineb : seuls les PVC du détail alimentent la vue client.
const motifPVC = /\bPVC\s*:?\s*(\d+(?:[,.]\d{1,2})?)(?:\s*[-–]\s*(\d+(?:[,.]\d{1,2})?))?\s*€/i;
export function pvcDe(p) {
  const m = String(p?.detail || '').match(motifPVC);
  return m ? `${m[1].replace('.', ',')}${m[2] ? ` à ${m[2].replace('.', ',')}` : ''} €` : null;
}
export { avecVueClient } from './labo-menu.js';
export const typeDe = p => String(p?.detail || '').split(/\bPVC\b/i)[0].replace(/[\s·]+$/, '');
export function nomSansMarque(p) {
  const nom = p?.name || '', parts = nom.split(' – ');
  return parts.length > 1 && cleLabo(parts[0]) === cleLabo(p?.labo) ? parts.slice(1).join(' – ') : nom;
}
