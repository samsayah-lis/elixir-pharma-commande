// Historique privé des demandes : aucun identifiant ni fait brut ne sort de ce module.
import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { decalerJour, arrondir } from './_crm-indicateurs.js';

export function resumerService(faits, debut, fin) {
  const attendus = [];
  for (let j = debut; j <= fin; j = decalerJour(j, 1)) attendus.push(j);
  const couverts = attendus.filter(j => faits.jours[j]);
  if (!couverts.length) return null;
  let demandes = 0, servies = 0;
  const manques = new Map();
  for (const j of couverts) {
    const f = faits.jours[j]; demandes += f.demandes; servies += f.servies;
    for (const [pharmacie, produit, mq] of f.manques) {
      const cle = JSON.stringify([pharmacie, produit]);
      manques.set(cle, { produit, mq: Math.max(mq, manques.get(cle)?.mq || 0) });
    }
  }
  // Même ordre de calcul que l'instantané : quantité par produit, puis valorisation.
  const quantites = new Map();
  for (const { produit, mq } of manques.values()) quantites.set(produit, (quantites.get(produit) || 0) + mq);
  const nonServi = [...quantites].reduce((s, [p, q]) => s + q * (faits.prix[p] || 0), 0);
  return { du:couverts[0], au:couverts.at(-1), complet:couverts.length === attendus.length,
    demandes, servies, part_servie:demandes ? servies / demandes : 0, non_servi:arrondir(nonServi, 2) };
}

export function creerJoursCrm(deps = {}) {
  const prefixe = createHash('sha256').update(JSON.stringify(['crm-v2', deps.url ?? process.env.SUPABASE_URL ?? 'non-configure'])).digest('hex');
  const magasin = () => deps.joursMagasin === undefined ? getStore({ name:'crm-jours', consistency:'strong' }) : deps.joursMagasin;
  async function limite(appel) {
    let timer;
    try { return await Promise.race([Promise.resolve().then(appel), new Promise((_, rejeter) => { timer = setTimeout(() => rejeter(new Error('Historique indisponible')), 5000); })]); }
    finally { clearTimeout(timer); }
  }
  const lireMois = (store, mois, budget) => (budget ? appel => budget.executer(appel, 5000) : limite)(() => store.get(`${prefixe}/${mois}`, { type:'json', consistency:'strong' }));
  return {
    async enregistrer(faits) {
      const mois = [...new Set(Object.keys(faits.jours).map(j => j.slice(0, 7)))];
      await Promise.all(mois.map(async m => {
        try {
          const store = magasin(), ancien = await lireMois(store, m);
          // Une erreur de relecture ou un objet illisible interdit toute réécriture.
          if (ancien && (!ancien.jours || !ancien.prix)) return;
          const jours = Object.fromEntries(Object.entries(faits.jours).filter(([j]) => j.startsWith(m)));
          await limite(() => store.setJSON(`${prefixe}/${m}`, { jours:{...ancien?.jours, ...jours}, prix:{...ancien?.prix, ...faits.prix} }));
        } catch { /* historique facultatif ; ne pas compromettre la publication */ }
      }));
    },
    async lire(debut, fin, budget) {
      try {
        const mois = new Set();
        for (let j = debut; j <= fin; j = decalerJour(j, 1)) mois.add(j.slice(0, 7));
        const store = magasin(), objets = await Promise.all([...mois].sort().map(m => lireMois(store, m, budget)));
        const faits = { jours:{}, prix:{} };
        for (const objet of objets) {
          if (!objet) continue;
          if (!objet.jours || !objet.prix) return null;
          Object.assign(faits.jours, objet.jours); Object.assign(faits.prix, objet.prix);
        }
        return resumerService(faits, debut, fin);
      } catch { return null; }
    },
  };
}
