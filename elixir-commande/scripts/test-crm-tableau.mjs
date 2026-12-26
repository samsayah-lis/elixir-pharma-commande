// Toutes les données et sommes de ce fichier sont inventées. Aucun réseau.
import assert from 'node:assert/strict';
import { creerBancCrm, creerBlobsMemoire } from './banc/crm-banc.mjs';
import { creerHandlerCrm } from '../netlify/functions/crm.js';
import { creerBudgetPeriode, creerPeriodeCrm, validerPeriode, moyenneJoursOuvres } from '../netlify/functions/_crm-periode.js';
import { creerJoursCrm, resumerService } from '../netlify/functions/_crm-jours.js';
import { calculerIndicateurs, decalerJour } from '../netlify/functions/_crm-indicateurs.js';
import { creerHandlerIndicateurs } from '../netlify/functions/crm-indicateurs-background.js';
import { peut, droits } from '../netlify/functions/_crm-regles.js';
import { estLectureCrm } from '../src/crm/client.js';
import { periodePrecedente, alignerPrecedent, joursCalendaires, dateLongueCA, eurosSignes, pointsEspaces, positionBulleCA, joursOuvres, objectifPeriode, attenduCeSoir, projectionMois, quotidienRestant, graduationsAxe, montantCourt, caCumule, erreurPeriode, libellePeriode } from '../src/crm/logique.js';
globalThis.fetch = () => { throw new Error('Réseau interdit'); };
let ok = 0, ko = 0;
async function test(nom, fn) { try { await fn(); ok++; } catch (e) { ko++; console.error('✗', nom, e); } }
const jour = '2026-12-08', params = {debut:'2026-12-01', fin:jour, jour};
const maintenant = () => new Date(`${jour}T13:32:00Z`);
const quotidien = (jour, ca) => ({__range:{'invoice_date:day':{from:jour}}, amount_untaxed_signed:ca});
function odooFictif() {
  const appels = [];
  return {appels, odoo:async (modele, methode, args, kwargs, opts) => {
    appels.push({modele,methode,args,kwargs,opts});
    assert.ok(['search_read','read_group'].includes(methode));
    assert.deepEqual(kwargs.context.allowed_company_ids, [2]); assert.equal(kwargs.context.lang, 'fr_FR'); assert.equal(opts.timeoutMs, 8000);
    if (modele === 'res.partner') {
      assert.deepEqual(args[0], ['|',['cip','=like','2______'],['ref','=like','2______']]);
      assert.equal(kwargs.context.active_test, false);
      return [{id:1,cip:' 2000001 '}, {id:2,ref:'2000002'}, {id:3,cip:'200000x'}, {id:4,cip:'20000040'}, {id:5,cip:'2000005'}];
    }
    assert.equal(kwargs.lazy, false);
    assert.deepEqual(args[0].find(x => x[0] === 'partner_id'), ['partner_id','in',[1,2,5]]);
    if (modele === 'account.move.line') {
      const avoir = args[0].some(x => x[0] === 'move_type' && x[2] === 'out_refund');
      assert.ok(args[0].some(x => x[0] === 'purchase_price' && x[1] === '!=' && x[2] === 0));
      return avoir ? [{price_subtotal:30,quantity:2,purchase_price:10}] : [{price_subtotal:200,quantity:10,purchase_price:10},{price_subtotal:80,quantity:2,purchase_price:20}];
    }
    if (args[2][0] === 'commercial_partner_id') return [{commercial_partner_id:[1],amount_untaxed_signed:150},{commercial_partner_id:[2],amount_untaxed_signed:-20},{commercial_partner_id:[5],amount_untaxed_signed:0}];
    if (args[0].some(x => x[0] === 'commercial_partner_id')) return [quotidien('2026-12-01',-30),quotidien(jour,10)];
    return [quotidien('2026-12-01',70),quotidien('2026-12-02',-10),quotidien(jour,70)];
  }};
}
await test('validation stricte, vraies dates, Paris et 366 jours inclusifs', () => {
  for (const f of [{debut:'2026-02-30',fin:jour},{debut:'2024-12-31',fin:jour},{debut:jour,fin:'2026-12-09'},{debut:jour,fin:'2026-12-01'}, {debut:'2025-01-01',fin:'2026-01-02'}, {...params}, {debut:'01/12/2026',fin:jour}, {}]) {
    assert.throws(() => validerPeriode(f, jour), e => e.status === 400 && /dates valides/.test(e.message));
  }
  assert.deepEqual(validerPeriode({debut:'2025-01-01',fin:'2026-01-01'},jour), {debut:'2025-01-01',fin:'2026-01-01'});
  assert.equal(erreurPeriode('2026-02-30',jour,jour).length > 0, true);
  assert.equal(erreurPeriode('2025-01-01','2026-01-01',jour), '');
});
await test('comparaison : mois entier, fins de mois, plafonnement et année bissextile', () => {
  for (const [debut, fin, mois, attendu] of [
    ['2026-12-01','2026-12-09',true,{debut:'2026-11-01',fin:'2026-11-30'}],
    ['2026-11-01','2026-11-30',false,{debut:'2026-10-01',fin:'2026-10-31'}],
    ['2026-03-31','2026-03-31',false,{debut:'2026-02-28',fin:'2026-02-28'}],
    ['2028-03-30','2028-03-30',false,{debut:'2028-02-29',fin:'2028-02-29'}],
    ['2026-02-28','2026-02-28',false,{debut:'2026-01-31',fin:'2026-01-31'}],
    ['2026-03-15','2026-03-30',false,{debut:'2026-02-15',fin:'2026-02-28'}],
    ['2026-01-01','2026-01-09',true,{debut:'2025-12-01',fin:'2025-12-31'}],
  ]) assert.deepEqual(periodePrecedente(debut,fin,{mois}), attendu);
});
await test('comparaison : borne 2025 et limite inclusive de 366 jours après décalage', () => {
  assert.equal(periodePrecedente('2025-01-01','2025-01-09',{mois:true}),null);
  assert.equal(periodePrecedente('2025-01-31','2025-02-02',{mois:false}),null);
  const p = periodePrecedente('2026-02-01','2027-02-01',{mois:false});
  assert.deepEqual(p,{debut:'2026-01-01',fin:'2027-01-01'});
  assert.deepEqual(validerPeriode(p,'2027-02-01'),p);
  // 366 jours à l’origine, 367 après le décalage vers l’année bissextile.
  assert.equal(periodePrecedente('2028-03-01','2029-03-01',{mois:false}),null);
});
await test('alignement : 31 jours contre 30, dernier jour plat', () => {
  const p = alignerPrecedent(joursCalendaires('2026-12-01','2026-12-31'), joursCalendaires('2026-11-01','2026-11-30').map(jour => ({jour,ca:10})));
  assert.equal(p.length,31); assert.equal(p[29].cumul,300);
  assert.deepEqual(p[30],{jour:'2026-12-31',cumul:300,jourPrecedent:'2026-11-30'});
});
await test('alignement : 28 jours contre 31, total complet au dernier jour', () => {
  const p = alignerPrecedent(joursCalendaires('2026-02-01','2026-02-28'), joursCalendaires('2026-01-01','2026-01-31').map(jour => ({jour,ca:10})));
  assert.equal(p[26].cumul,270);
  assert.deepEqual(p[27],{jour:'2026-02-28',cumul:310,jourPrecedent:'2026-01-31'});
});
await test('alignement : période libre, jours sans facture et centimes', () => {
  const axe = joursCalendaires('2026-11-10','2026-11-20');
  const p = alignerPrecedent(axe,[{jour:'2026-10-10',ca:.1},{jour:'2026-10-11',ca:.2},{jour:'2026-10-20',ca:0}]);
  assert.equal(p.length,11); assert.equal(p[1].cumul,.3);
  assert.deepEqual(p[2],{jour:'2026-11-12',cumul:.3,jourPrecedent:'2026-10-12'});
  assert.deepEqual(p.at(-1),{jour:'2026-11-20',cumul:.3,jourPrecedent:'2026-10-20'});
  assert.deepEqual(alignerPrecedent([],[]),[]);
});
await test('CA net positif, correction par jour, zéro inclus, moyenne sans aujourd’hui et cache des officines', async () => {
  const od = odooFictif(), deps = {...od, maintenant, cacheMagasin:creerBlobsMemoire(), joursMagasin:creerBlobsMemoire()};
  const lecteur = creerPeriodeCrm(deps), r = await lecteur.periode(params, 12345678);
  assert.equal(r.ca,150); assert.equal(r.pharmacies_actives,1); assert.equal(r.ca_moyen,150);
  assert.equal(r.jours.length,8); assert.equal(r.jours.reduce((s,j) => s+j.ca,0),r.ca);
  assert.equal(r.jours[0].ca,100); assert.equal(r.jours[1].ca,-10); assert.equal(r.jours[2].ca,0);
  assert.equal(r.ca_jour_ouvre,90); assert.equal(r.objectif_mensuel,12345678); assert.equal(r.service,null);
  assert.equal(r.lu_le,'2026-12-08T13:32:00.000Z');
  await lecteur.marge(params);
  assert.equal(od.appels.filter(a => a.modele === 'res.partner').length,1);
  assert.equal(od.appels.filter(a => a.modele === 'account.move').length,3);
  assert.equal(moyenneJoursOuvres([{jour,ca:12}],jour),12);
  assert.equal(moyenneJoursOuvres([{jour:'2026-12-06',ca:12}],jour),null);
  assert.equal(moyenneJoursOuvres([{jour:'2026-12-07',ca:0},{jour,ca:12}],jour),null);
});
await test('marge : deux groupes indépendants, avoirs déduits, ratio des lignes à coût connu', async () => {
  const od = odooFictif(), lecteur = creerPeriodeCrm({...od,cacheMagasin:creerBlobsMemoire()});
  assert.deepEqual(await lecteur.marge(params), {marge:130,marge_ca:250,marge_taux:.52});
});
await test('pannes Odoo et délais : 503 sans texte brut', async () => {
  for (const name of ['Error','TimeoutError','AbortError']) {
    const lecteur = creerPeriodeCrm({cacheMagasin:creerBlobsMemoire(),odoo:async () => { throw Object.assign(new Error('TEXTE_BRUT_INTERDIT'), {name}); }});
    for (const action of ['periode','marge']) await assert.rejects(lecteur[action](params), e => e.status === 503 && !e.message.includes('TEXTE_BRUT') &&
      e.message === (action === 'marge' && name !== 'Error' ? 'Marge indisponible pour une période aussi longue : réduisez les dates.' : 'Odoo ne répond pas : réessayez dans quelques minutes.'));
  }
});
const banc = await creerBancCrm({date:maintenant()});
const requete = (h, action, filtres, role = 'admin') => h({httpMethod:'POST',headers:{authorization:`Bearer crm-banc-${role}`},body:JSON.stringify({action,filtres})});
await test('API : droits, 403 aux trois autres rôles, validation et lectures navigateur', async () => {
  const od = odooFictif(), h = creerHandlerCrm({...banc.deps,odoo:od.odoo});
  for (const role of ['admin','commercial','service','lecture']) {
    const u = {role:role === 'service' ? 'service_client' : role};
    assert.equal(peut(u,'periode','tableau'),true); assert.equal(peut(u,'marge','tableau'),role === 'admin');
    assert.equal(droits(u).tableau.marge,role === 'admin'); assert.equal(peut(u,'periode','accueil'),false);
    assert.equal((await requete(h,'tableau.periode',{debut:params.debut,fin:jour},role)).statusCode,200);
    assert.equal((await requete(h,'tableau.marge',{debut:params.debut,fin:jour},role)).statusCode,role === 'admin' ? 200 : 403);
  }
  assert.equal((await requete(h,'tableau.periode',{debut:'2026-02-30',fin:jour})).statusCode,400);
  assert.ok(estLectureCrm('tableau.periode')); assert.ok(estLectureCrm('tableau.marge'));
  assert.equal(od.appels.filter(a => a.modele === 'account.move').length,3); // cache de période partagé entre rôles
  const minuit = creerHandlerCrm({...banc.deps,maintenant:() => new Date('2026-12-07T23:30:00Z'),odoo:async () => []});
  assert.equal((await requete(minuit,'tableau.periode',{debut:jour,fin:jour})).statusCode,200);
});
const cibles = {fond_de_rayon:10,specialites_cheres:20,glp1:30,seuil_demande_isolee:40,origine:'Test fictif'};
const donnees = {partners:[{id:1,cip:'2000001',commercial_partner_id:[1]},{id:2,ref:'2000002',commercial_partner_id:[2]}],
  produits:[{id:1,list_price:10,taxes_id:[]},{id:2,list_price:20,taxes_id:[]}],taxes:[],mois:[],lignes:[],meta:{},
  so:[[1,'2026-11-09 12:00:00',1],[2,'2026-12-01 12:00:00',1],[3,'2026-12-08 12:00:00',2]],
  sol:[[1,1,'Produit fictif',2,5,2,10,0,20,1],[1,1,'Produit fictif',2,7,2,10,0,20,1],
    [1,1,'Produit fictif',1,5,1,10,0,10,2],[2,2,'Produit fictif',3,3,3,20,0,60,3]]};
const calcul = calculerIndicateurs(donnees,{date:jour,cibles});
await test('faits quotidiens : 30 jours, parité exacte du service avec l’instantané, mois à cheval', async () => {
  assert.equal(Object.keys(calcul.faits_jours.jours).length,30);
  const store = creerBlobsMemoire(), lecteur = creerJoursCrm({joursMagasin:store});
  await lecteur.enregistrer(calcul.faits_jours);
  assert.equal(store.entrees.size,2);
  const r = await lecteur.lire('2026-11-09',jour);
  assert.equal(r.complet,true); assert.equal(r.demandes,3); assert.equal(r.servies,1);
  assert.equal(r.part_servie,calcul.indicateurs.part_servie); assert.equal(r.non_servi,calcul.indicateurs.non_servi);
  assert.deepEqual(r,resumerService(calcul.faits_jours,'2026-11-09',jour));
  assert.equal((await lecteur.lire('2026-11-01',jour)).complet,false);
  assert.equal(await lecteur.lire('2025-01-01','2025-01-31'),null);
  // Prix du mois le plus récent, et maximum du manque entre les jours (pas une somme).
  await lecteur.enregistrer({jours:{'2026-12-09':{demandes:0,servies:0,manques:[]}},prix:{1:12}});
  assert.equal((await lecteur.lire('2026-11-09',jour)).non_servi,60);
  assert.equal((await lecteur.lire('2026-11-09','2026-12-09')).demandes,3);
  // Réécrire un jour de fenêtre ne supprime pas les jours hors fenêtre.
  await lecteur.enregistrer({jours:{'2026-12-09':{demandes:1,servies:1,manques:[]}},prix:{1:13}});
  assert.equal((await lecteur.lire('2026-11-09','2026-12-09')).demandes,4);
});
await test('historique : relecture en échec interdit toute écriture du mois ; panne lecture facultative', async () => {
  let ecritures = 0;
  const lecteur = creerJoursCrm({joursMagasin:{get:async () => {throw new Error('Panne');},setJSON:async () => {ecritures++;}}});
  await lecteur.enregistrer(calcul.faits_jours); assert.equal(ecritures,0);
  assert.equal(await lecteur.lire('2026-11-09',jour),null);
  const store = creerBlobsMemoire(), get = store.get;
  store.get = k => k.endsWith('2026-11') ? Promise.reject(new Error('Panne')) : get(k);
  await creerJoursCrm({joursMagasin:store}).enregistrer(calcul.faits_jours);
  assert.equal(store.entrees.size,1); assert.ok([...store.entrees.keys()][0].endsWith('2026-12'));
});
await test('nuit : panne des faits après publication laisse le passage réussi, sans faits dans le global', async () => {
  let publie = false, lu = false;
  const cacheMagasin = creerBlobsMemoire();
  const h = creerHandlerIndicateurs({maintenant,autoriser:() => true,cacheMagasin,
    joursMagasin:{get:async () => {assert.ok(publie);lu = true;throw new Error('Panne');}},
    odoo:async () => [], stock:{commencerSynchro:async () => ({id:'fictif'}),lister:async () => ({lignes:[{cibles_indicateurs:cibles}]}),
      publierIndicateurs:async (_, lignes) => {assert.equal(Object.hasOwn(lignes.at(-1).donnees,'faits_jours'),false);publie = true;},
      echouerSynchro:async () => {assert.fail('Le passage ne doit pas échouer');}}});
  const r = await h({httpMethod:'POST'}); assert.equal(r.statusCode,200,r.body); assert.ok(lu);
  assert.ok([...cacheMagasin.entrees.keys()].some(k => k.endsWith('/generation')));
});
await test('service de période : aujourd’hui exclu, panne Blobs sans panne CA', async () => {
  const store = creerBlobsMemoire(), deps = {...odooFictif(),cacheMagasin:creerBlobsMemoire(),joursMagasin:store,maintenant};
  await creerJoursCrm(deps).enregistrer(calcul.faits_jours);
  const lecteur = creerPeriodeCrm(deps), r = await lecteur.periode(params,100);
  assert.equal(r.service.au,'2026-12-07');assert.equal(r.service.demandes,1);
  assert.equal((await creerPeriodeCrm({...deps,odoo:async () => []}).periode({debut:jour,fin:jour,jour},100)).service,null);
  store.etat.panne = true; assert.equal((await lecteur.periode(params,100)).service,null);
});
await test('jours ouvrés : jours fériés fixes et mobiles 2026 et 2027', () => {
  for (const j of ['2026-04-06','2026-05-14','2026-05-25','2027-03-29','2027-05-06','2027-05-17','2026-01-01','2026-05-01','2026-05-08','2026-07-14','2026-08-15','2026-11-01','2026-11-11','2026-12-25']) assert.equal(joursOuvres(j,j),0,j);
  assert.equal(joursOuvres('2026-05-01','2026-05-31'),17);
  assert.equal(joursOuvres('2027-05-01','2027-05-31'),19);
  assert.equal(joursOuvres('2026-12-01','2026-12-31'),22);
  assert.equal(joursOuvres('2026-12-08','2026-12-07'),0);
});
await test('objectifs au prorata, projection sans aujourd’hui, quotidien restant, cumul', () => {
  assert.equal(objectifPeriode(2200,'2026-12-01','2026-12-31'),2200);
  assert.equal(objectifPeriode(2200,'2026-11-01','2026-12-31'),4400);
  assert.equal(objectifPeriode(2200,'2026-12-01',jour),600);
  assert.equal(objectifPeriode(null,'2026-12-01',jour),null);
  assert.equal(attenduCeSoir(2200,jour),600);
  assert.equal(projectionMois([{jour:'2026-12-01',ca:100}], '2026-12-01'),null);
  assert.equal(projectionMois([{jour:'2026-12-01',ca:100},{jour:'2026-12-02',ca:99999}], '2026-12-02'),2200);
  assert.equal(quotidienRestant(2200,600,jour),100);
  assert.equal(quotidienRestant(2200,600,'2026-12-31'),null);
  assert.deepEqual(caCumule([{jour:'2026-12-01',ca:100},{jour,ca:-20}]).map(j => j.cumul),[100,80]);
  assert.equal(libellePeriode('2026-12-01',jour),'Du 1er au 8 décembre 2026');
});
await test('graduations et formats courts lisibles', () => {
  for (const [min,max] of [[0,0],[-.7,7],[-.9,9],[-17,170],[0,12345678],[-100,1234],[0,1],[0,500000]]) {
    const g = graduationsAxe(min,max); assert.ok(g.length >= 4 && g.length <= 5); assert.ok(g[0] <= min);assert.ok(g.at(-1) >= max);
    const pas = g[1] - g[0]; assert.ok(g.every((v,n) => !n || Math.abs(v - g[n-1] - pas) < .001));
  }
  assert.equal(montantCourt(2500000),'2,5\u00a0M€');assert.equal(montantCourt(500000),'500\u00a0k€');
});
await test('banc petit et grand : 17 instantanés, montants longs, lenteur et scénario 503', async () => {
  for (const volume of ['petit','grand']) {
    const b = volume === 'petit' ? banc : await creerBancCrm({date:maintenant(),volume});
    const appel = (action, filtres) => b.repondre({fn:'crm',corps:{action,filtres},entetes:{authorization:'Bearer crm-banc-admin'}});
    const g = JSON.parse((await appel('tableau.synthese',{})).texte).donnees.global;
    assert.equal(g.historique.length,17);assert.ok(g.dernier.donnees.indicateurs.ca >= 1e7);
    const debut = Date.now(), r = await appel('tableau.periode',{debut:'2026-12-02',fin:jour});
    assert.equal(r.statut,200,r.texte);assert.ok(Date.now()-debut >= 550);assert.ok(JSON.parse(r.texte).donnees.service);
    assert.equal((await appel('tableau.marge',{debut:'2026-12-02',fin:jour})).statut,200);
    const erreur = await appel('tableau.periode',{debut:'2025-01-13',fin:'2025-01-14'});
    assert.equal(erreur.statut,503);assert.ok(!erreur.texte.includes('fictive'));
  }
});
await test('bulle CA : côté droit puis gauche, écart de 14 px et bornes verticales', () => {
  for (const sommet of [10,130,250]) {
    const droite = positionBulleCA({centre:100,sommet,largeur:650,hauteurBulle:140});
    const gauche = positionBulleCA({centre:600,sommet,largeur:650,hauteurBulle:140});
    assert.equal(droite.gauche,114); assert.equal(gauche.gauche + gauche.largeur,586);
    for (const p of [droite,gauche]) {assert.ok(p.haut >= 4);assert.ok(p.haut + 140 <= 256);}
  }
});
await test('bulle CA mobile : moitié opposée, texte entier et point jamais recouvert', () => {
  for (const largeur of [190,288,320,400]) for (const hauteurBulle of [110,150,180]) {
    const hauteur = Math.max(260,2*(hauteurBulle+18));
    for (const sommet of [34,hauteur/2-1,hauteur/2,hauteur-40]) {
      const p = positionBulleCA({centre:largeur/2,sommet,largeur,hauteur,hauteurBulle});
      assert.ok(p.gauche >= 4);assert.ok(p.gauche+p.largeur <= largeur-4);
      assert.ok(p.haut >= 4);assert.ok(p.haut+hauteurBulle <= hauteur-4);
      assert.ok(p.haut >= sommet+14 || p.haut+hauteurBulle <= sommet-14);
      if(sommet < hauteur/2)assert.ok(p.haut >= hauteur/2);else assert.ok(p.haut+hauteurBulle <= hauteur/2);
    }
  }
});
await test('montants signés, premier du mois et espacement réel des points', () => {
  assert.equal(eurosSignes(111111),'+111 111 €'); assert.equal(eurosSignes(-443328),'−443 328 €');
  assert.equal(eurosSignes(0),'+0 €');assert.equal(eurosSignes(null),'—');
  assert.equal(dateLongueCA('2026-12-01'),'mardi 1er décembre 2026');
  assert.equal(pointsEspaces([10,24,38]),true);assert.equal(pointsEspaces([10,23,50]),false);
  assert.equal(pointsEspaces(Array.from({length:50},(_,n) => n*14)),true);
});
await test('budget commun : appels parallèles et correction partagent les 9 secondes', async () => {
  let t = 0;
  const delais = [];
  const lecteur = creerPeriodeCrm({horloge:() => t,cacheMagasin:creerBlobsMemoire(),joursMagasin:creerBlobsMemoire(),
    odoo:async (modele, _, args, __, {timeoutMs}) => {
      delais.push(timeoutMs);
      if(modele === 'res.partner'){t = 3000;return [{id:1,cip:'2000001'}];}
      if(args[2][0] === 'commercial_partner_id'){t = 7000;return [{commercial_partner_id:[1],amount_untaxed_signed:-10}];}
      if(args[0].some(x => x[0] === 'commercial_partner_id')){t = 9001;return [];}
      return [quotidien(params.debut,-10)];
    }});
  await assert.rejects(lecteur.periode(params,100), e => e.status === 503 && /Odoo ne répond pas/.test(e.message));
  assert.deepEqual(delais,[8000,6000,6000,2000]);
});
await test('budget épuisé : aucun appel supplémentaire, marge avec message dédié', async () => {
  for (const action of ['periode','marge']) {
    let t = 0, appels = 0;
    const lecteur = creerPeriodeCrm({horloge:() => t,cacheMagasin:creerBlobsMemoire(),odoo:async () => {appels++;t = 9000;return [];}});
    await assert.rejects(lecteur[action](params), e => e.status === 503 && (action === 'marge' ? /période aussi longue/.test(e.message) : /Odoo ne répond pas/.test(e.message)));
    assert.equal(appels,1);
  }
  const budget = creerBudgetPeriode({budgetMs:20});
  await assert.rejects(budget.executer(() => new Promise(() => {})), e => e.name === 'TimeoutError');
  await assert.rejects(budget.executer(() => assert.fail('Budget déjà épuisé')), e => e.name === 'TimeoutError');
});
await test('faits Blobs lents : service null dans le budget, CA conservé, cache sans attente supplémentaire', async () => {
  const lecteur = creerPeriodeCrm({budgetMs:40,cacheMagasin:creerBlobsMemoire(),
    joursMagasin:{get:() => new Promise(() => {})},odoo:async () => []});
  const debut = performance.now(), r = await lecteur.periode(params,100);
  assert.equal(r.ca,0); assert.equal(r.service,null);assert.ok(performance.now()-debut < 500);
  let t = 0;
  const cacheMagasin = creerBlobsMemoire(), get = cacheMagasin.get;
  cacheMagasin.get = async cle => {t += 2000;return get(cle);};
  const delais = [];
  await creerPeriodeCrm({horloge:() => t,cacheMagasin,joursMagasin:creerBlobsMemoire(),odoo:async (...args) => {delais.push(args[4].timeoutMs);return [];}}).periode(params,100);
  assert.deepEqual(delais,[7000,7000,7000]);
});
await test('budget API : le temps d’authentification est déjà déduit des lectures', async () => {
  let t = 0;
  const delais = [], h = creerHandlerCrm({...banc.deps,cacheMagasin:creerBlobsMemoire(),horloge:() => t,
    fetch:async (url, opts) => {if(url.endsWith('/auth/v1/user'))t += 3000;return banc.deps.fetch(url, opts);},
    odoo:async (...args) => {delais.push(args[4].timeoutMs);return [];}});
  assert.equal((await requete(h,'tableau.periode',{debut:params.debut,fin:jour})).statusCode,200);
  assert.deepEqual(delais,[6000,6000,6000]);
});
await test('Objectif validé commun aux trois lectures, sonde derrière le cache', async () => {
  const b = await creerBancCrm({date:maintenant()});
  b.tables.crm_objectifs.push({periode:'2026-12',indicateur:'ca_total',perimetre:'global',statut:'valide',cible:98765});
  const lire = async (action, filtres) => {
    const h = creerHandlerCrm({...b.deps,odoo:async () => []});
    const r = await requete(h,action,filtres);
    assert.equal(r.statusCode,200,r.body);
    return JSON.parse(r.body).donnees;
  };
  assert.equal((await lire('indicateurs.global')).objectif_mensuel_global,98765);
  const periode = {debut:params.debut,fin:jour};
  for (let i=0;i<2;i++) {
    b.appels.length=0;
    assert.equal((await lire('tableau.synthese')).global.objectif_mensuel_global,98765);
    assert.equal((await lire('tableau.periode',periode)).objectif_mensuel,98765);
    if (i===1) assert.equal(b.appels.filter(a=>a.url.includes('/rest/')).length,0);
  }
});
console.log(`CRM tableau : ${ok} ok, ${ko} ko`);
process.exit(ko ? 1 : 0);
