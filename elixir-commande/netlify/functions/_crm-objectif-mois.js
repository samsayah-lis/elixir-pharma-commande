export async function objectifDuMois(periode, { stock }) {
  if (await stock.schemaLot()) {
    const { lignes } = await stock.requete("objectifs", {
      periode: `eq.${periode}`, indicateur: "eq.ca_total", perimetre: "eq.global", statut: "eq.valide", select: "cible", limit: 1,
    });
    if (lignes[0]?.cible != null) return { valeur: lignes[0].cible, source: "objectif" };
  }
  const reglages = (await stock.lister("reglages", { limite: 1 })).lignes[0];
  const jalons = reglages?.jalons || {};
  const dernier = Object.keys(jalons).filter(j => j.startsWith(periode + "-")).sort().pop();
  if (dernier) return { valeur: jalons[dernier], source: "jalons" };
  const valeur = reglages?.objectif_mensuel_global ?? null;
  return { valeur, source: valeur === null ? null : "defaut" };
}
