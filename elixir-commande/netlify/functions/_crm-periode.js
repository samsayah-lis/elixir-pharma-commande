import { z } from 'zod';
import { odoo } from './_odoo-rpc.js';
import { erreurCrm } from './_crm-stock.js';
import { creerCacheCrm } from './_crm-cache.js';
import { creerJoursCrm } from './_crm-jours.js';
import { decalerJour } from './_crm-indicateurs.js';
const centimes = n => Math.round((n + Number.EPSILON) * 100) / 100;
export function validerPeriode(filtres, jour) {
  const schema = z.strictObject({ debut:z.iso.date(), fin:z.iso.date() }).refine(({debut, fin}) =>
    debut >= '2025-01-01' && debut <= fin && fin <= jour && (new Date(fin) - new Date(debut)) / 86400000 < 366);
  const r = schema.safeParse(filtres);
  if (!r.success) throw erreurCrm(400, 'Choisissez des dates valides du 1er janvier 2025 à aujourd’hui, dans l’ordre, sur 366 jours au maximum.');
  return r.data;
}
export function moyenneJoursOuvres(jours, aujourdHui) {
  const lignes = jours.filter(j => (jours.length === 1 || j.jour !== aujourdHui) && ![0, 6].includes(new Date(`${j.jour}T12:00:00Z`).getUTCDay()));
  const nombre = lignes.filter(j => j.ca > 0).length;
  return nombre ? lignes.reduce((s, j) => s + j.ca, 0) / nombre : null;
}
export function calculerCA(groupes, quotidiens, negatifs, { debut, fin, jour }) {
  const actifs = groupes.filter(g => g.amount_untaxed_signed > 0);
  const ca = centimes(actifs.reduce((s, g) => s + g.amount_untaxed_signed, 0));
  const valeurs = new Map();
  for (const [lignes, signe] of [[quotidiens, 1], [negatifs, -1]]) for (const g of lignes) {
    const date = g.__range?.['invoice_date:day']?.from?.slice(0, 10);
    if (!date || date < debut || date > fin) throw new Error('Agrégat quotidien invalide');
    valeurs.set(date, (valeurs.get(date) || 0) + signe * g.amount_untaxed_signed);
  }
  const jours = [];
  for (let date = debut; date <= fin; date = decalerJour(date, 1)) jours.push({ jour:date, ca:centimes(valeurs.get(date) || 0) });
  // Répartir l'éventuel centime d'arrondi sur le dernier jour facturé.
  const ecart = centimes(ca - jours.reduce((s, j) => s + j.ca, 0));
  const dernier = jours.findLast(j => j.ca !== 0) || jours.at(-1);
  if (dernier) dernier.ca = centimes(dernier.ca + ecart);
  return { ca, pharmacies_actives:actifs.length, ca_moyen:actifs.length ? ca / actifs.length : 0,
    ca_jour_ouvre:moyenneJoursOuvres(jours, jour), jours };
}
export function calculerMarge(factures, avoirs) {
  let marge = 0, ca = 0;
  for (const [lignes, signe] of [[factures, 1], [avoirs, -1]]) for (const l of lignes) {
    marge += signe * (l.price_subtotal - l.quantity * l.purchase_price); ca += signe * l.price_subtotal;
  }
  return { marge:centimes(marge), marge_ca:centimes(ca), marge_taux:ca ? marge / ca : null };
}
// Une échéance commune aux lectures, y compris les caches facultatifs.
export function creerBudgetPeriode({ horloge = () => performance.now(), budgetMs = 9000 } = {}) {
  const fin = horloge() + Math.min(9000, budgetMs);
  const restant = () => Math.max(0, fin - horloge());
  const expiration = () => Object.assign(new Error('Budget épuisé'), {name:'TimeoutError'});
  return { restant, async executer(appel, plafond = 8000) {
    const timeoutMs = Math.floor(Math.min(plafond, restant()));
    if (timeoutMs <= 0) throw expiration();
    let timer;
    try {
      const resultat = await Promise.race([Promise.resolve().then(() => appel(timeoutMs)),
        new Promise((_, rejeter) => { timer = setTimeout(() => rejeter(expiration()), timeoutMs); })]);
      if (restant() <= 0) throw expiration();
      return resultat;
    } finally { clearTimeout(timer); }
  }};
}
export function creerPeriodeCrm(deps = {}) {
  const faits = creerJoursCrm(deps);
  const maintenant = deps.maintenant || (() => new Date());
  async function lire(budget, modele, methode, args, kwargs = {}) {
    const r = await budget.executer(timeoutMs => (deps.odoo || odoo)(modele, methode, args,
      { ...kwargs, context:{ lang:'fr_FR', allowed_company_ids:[2], ...kwargs.context } }, { timeoutMs }));
    if (!Array.isArray(r)) throw new Error('Réponse illisible');
    return r;
  }
  const officines = (jour, budget) => creerCacheCrm({...deps, budget}).lire('officines', {jour}, async () => {
    const lignes = await lire(budget, 'res.partner', 'search_read', [['|', ['cip', '=like', '2______'], ['ref', '=like', '2______']]],
      { fields:['cip', 'ref'], context:{active_test:false} });
    return lignes.filter(p => [p.cip, p.ref].some(v => /^2\d{6}$/.test(String(v || '').trim()))).map(p => p.id);
  });
  return {
    async periode({ debut, fin, jour }, objectif_mensuel) {
      const budget = deps.budget || creerBudgetPeriode(deps);
      try {
        const ids = await officines(jour, budget);
        const domaine = [['company_id', '=', 2], ['state', '=', 'posted'], ['move_type', 'in', ['out_invoice', 'out_refund']],
          ['invoice_date', '>=', debut], ['invoice_date', '<=', fin], ['partner_id', 'in', ids]];
        const groupe = (par, supplement = []) => lire(budget, 'account.move', 'read_group', [[...domaine, ...supplement], ['amount_untaxed_signed:sum'], [par]], {lazy:false});
        const [partenaires, quotidiens] = await Promise.all([groupe('commercial_partner_id'), groupe('invoice_date:day')]);
        const negatifs = partenaires.filter(g => g.amount_untaxed_signed < 0).map(g => g.commercial_partner_id[0]);
        const corrections = negatifs.length ? await groupe('invoice_date:day', [['commercial_partner_id', 'in', negatifs]]) : [];
        const ca = calculerCA(partenaires, quotidiens, corrections, {debut, fin, jour});
        const service = await faits.lire(debut, fin < jour ? fin : decalerJour(jour, -1), budget);
        return { debut, fin, jour, objectif_mensuel, ...ca, service, lu_le:maintenant().toISOString() };
      } catch { throw erreurCrm(503, 'Odoo ne répond pas : réessayez dans quelques minutes.'); }
    },
    async marge({ debut, fin, jour }) {
      const budget = deps.budget || creerBudgetPeriode(deps);
      try {
        const ids = await officines(jour, budget);
        const domaine = [['company_id', '=', 2], ['parent_state', '=', 'posted'], ['display_type', '=', 'product'],
          ['date', '>=', debut], ['date', '<=', fin], ['partner_id', 'in', ids], ['purchase_price', '!=', 0]];
        const lireType = type => lire(budget, 'account.move.line', 'read_group', [[...domaine, ['move_type', '=', type]],
          ['price_subtotal:sum', 'quantity:sum'], ['purchase_price']], {lazy:false});
        return calculerMarge(...await Promise.all([lireType('out_invoice'), lireType('out_refund')]));
      } catch (e) {
        const delai = ['TimeoutError', 'AbortError'].includes(e?.name) || e?.code === 'ETIMEDOUT';
        throw erreurCrm(503, delai ? 'Marge indisponible pour une période aussi longue : réduisez les dates.' : 'Odoo ne répond pas : réessayez dans quelques minutes.');
      }
    },
  };
}
