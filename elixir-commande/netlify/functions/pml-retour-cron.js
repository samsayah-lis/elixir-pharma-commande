// Retour en stock toutes les 10 min ; budget de 22 s, réglage désactivé par défaut.
import { passageRetour } from "./_retour-stock.js";
export const handler = async () => {
  try { return { statusCode: 200, body: JSON.stringify(await passageRetour({ finAvant: Date.now() + 22000 })) }; }
  catch { return { statusCode: 500, body: JSON.stringify({ error: "Passage retour en stock indisponible" }) }; }
};
