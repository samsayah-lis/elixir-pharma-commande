export function cipsRupture(promos) {
  return new Set(promos.filter(p => p.active).flatMap(p => (p.products || []).filter(p => p.rupture && p.cip).map(p => String(p.cip))));
}

// Règles d'arrondi du bouton « Ramener à » (quantités entières).
export function maxCommandable(max, { step = 1, multiple = 1, min = 0 } = {}) {
  const pgcd = (a, b) => b ? pgcd(b, a % b) : a;
  const a = Math.max(1, step), b = Math.max(1, multiple), pas = a * b / pgcd(a, b);
  const q = Math.max(0, Math.floor(max / pas) * pas);
  return q < min ? 0 : q;
}
export function depassementsStock(items, stock, regle) {
  const totaux = {};
  for (const i of items) totaux[i.cip] = (totaux[i.cip] || 0) + Number(i.qty);
  const over = {};
  for (const i of items) if (stock[i.cip] && totaux[i.cip] > stock[i.cip].max) {
    const room = Math.max(0, stock[i.cip].max - (totaux[i.cip] - i.qty));
    over[i.key] = maxCommandable(room, { ...regle(i), step: i.step });
  }
  return over;
}
