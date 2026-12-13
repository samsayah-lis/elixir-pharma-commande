export function pharmaciesARelancer(segments, max = 8) {
  return segments
    .filter(p => p.total_orders >= 3 && p.avg_interval_days > 0
      && p.days_since_last > Math.max(1.5 * p.avg_interval_days, 7) && p.days_since_last <= 120)
    .sort((a, b) => b.total_ca - a.total_ca)
    .slice(0, max)
    .map(({ pharmacy_name, pharmacy_cip, days_since_last, avg_interval_days }) => ({
      pharmacy_name, pharmacy_cip, days_since_last, avg_interval_days,
      retard: days_since_last - avg_interval_days,
    }));
}

export function rupturesAPrevoir(predictions, max = 8) {
  return predictions.filter(p => p.level !== "rupture" && p.days_before_rupture > 0)
    .sort((a, b) => a.days_before_rupture - b.days_before_rupture || b.velocity - a.velocity)
    .slice(0, max);
}

export function dejaEnRupture(predictions, max = 8) {
  return predictions.filter(p => p.level === "rupture" || p.days_before_rupture <= 0)
    .sort((a, b) => b.velocity - a.velocity)
    .slice(0, max);
}

export function dernierCalcul(segments, predictions) {
  return [...segments, ...predictions].reduce((date, item) => {
    const instant = Date.parse(item.updated_at);
    return Number.isFinite(instant) && (date === null || instant > Date.parse(date)) ? item.updated_at : date;
  }, null);
}

export async function suivreCalcul({ lire, depuis, pauseMs = 3000, maxMs = 180000,
  attendre = ms => new Promise(resolve => setTimeout(resolve, ms)), maintenant = Date.now }) {
  const debut = Number(maintenant());
  while (Number(maintenant()) - debut < maxMs) {
    try {
      const calcul = await lire();
      if (Date.parse(calcul?.fin) >= Date.parse(depuis)) {
        if (calcul.etat === "termine") return { etat: "termine", resultat: calcul.resultat };
        if (calcul.etat === "erreur") return { etat: "erreur", message: calcul.message };
      }
    } catch (e) { if (e.name === "AbortError") throw e; }
    await attendre(Math.min(pauseMs, Math.max(0, maxMs - (Number(maintenant()) - debut))));
  }
  return { etat: "attente" };
}
