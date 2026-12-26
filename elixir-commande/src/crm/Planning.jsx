import { useState } from 'react';
import { ajouterJours, jourParis, semaine } from './logique';
import { libelle } from './lexique';
import { Aide, Onglets, Pastille, Squelette, Vide, useLecture } from './ui';

const modes = { mois:'Mois', semaine:'Semaine', liste:'Liste' };
const couleurs = ['#197468','#8e5636','#4259a6','#925381','#47813b','#147899','#9b6b17','#704fa2'];
const dateCourte = jour => jour.slice(5).split('-').reverse().join('/');
const premier = (jour, mois) => new Date(Date.UTC(+jour.slice(0,4), mois, 1)).toISOString().slice(0,10);

export function periode(jour, mode) {
  if (mode === 'semaine') {
    const jours = semaine(jour);
    return { du:jours[0], au:jours[6], precedent:ajouterJours(jour,-7), suivant:ajouterJours(jour,7) };
  }
  const pas = mode === 'liste' ? 3 : 1;
  const mois = Math.floor((Number(jour.slice(5,7))-1)/pas)*pas;
  return { du:premier(jour,mois), au:ajouterJours(premier(jour,mois+pas),-1),
    precedent:premier(jour,mois-pas), suivant:premier(jour,mois+pas) };
}

export function celluleCsv(valeur) {
  const texte = String(valeur ?? '');
  return '"' + (/^\s*[=+@-]/.test(texte) ? "'" : '') + texte.replaceAll('"','""') + '"';
}

export function fichierCsv(lignes) {
  return '\uFEFF'+lignes.map(l => l.map(celluleCsv).join(';')).join('\r\n');
}

function Liste({ lignes, ouvrir, nom }) {
  const [tri, trier] = useState({ colonne:0, sens:1 });
  const titres = ['Date','Heure','Canal','Message','Statut','Alerte'];
  const champ = m => [m.date_prevue, m.heure_prevue?.slice(0,5) || '', nom(m), m.titre || m.promotion_nom || 'Voir',
    libelle('statut_message',m.statut), m.alerte ? libelle('alerte_message',m.alerte) : ''];
  const ordre = [...lignes].sort((a,b) => tri.sens * champ(a)[tri.colonne].localeCompare(champ(b)[tri.colonne],'fr'));
  function exporter() {
    const csv = fichierCsv([titres,...ordre.map(champ)]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download = 'planning.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),1000);
  }
  return <>
    <div className="crm-actions"><button onClick={exporter}>Exporter en CSV</button><button onClick={() => window.print()}>Imprimer</button></div>
    <div className="crm-table"><table><thead><tr>{titres.map((t,i) =>
      <th key={t} aria-sort={tri.colonne === i ? (tri.sens === 1 ? 'ascending':'descending') : undefined}>
        <button onClick={() => trier({colonne:i,sens:tri.colonne === i ? -tri.sens : 1})}>{t}</button>
      </th>)}</tr></thead><tbody>{ordre.map(m => <tr key={m.id}>{champ(m).map((v,i) =>
        <td key={i}>{i === 3 ? <button onClick={() => ouvrir(m)}>{v}</button> : i === 0 ? dateCourte(v) : v}</td>)}</tr>)}</tbody></table></div>
  </>;
}

export function Vue({ etat, mode='mois', changer, jour, aujourdHui=jour, aller, canaux=[], peut, ouvrir, recharger }) {
  const { du, au, precedent, suivant } = periode(jour,mode);
  const lignes = [...(etat.donnees?.lignes || [])].sort((a,b) =>
    (a.date_prevue+(a.heure_prevue || '')).localeCompare(b.date_prevue+(b.heure_prevue || '')));
  const jours = [];
  for (let d=du; d<=au; d=ajouterJours(d,1)) jours.push(d);
  const nom = m => canaux.find(c => c.code === m.canal)?.libelle || libelle('canal',m.canal);
  const creer = peut('messages','creer');
  const finSemaine = mode === 'semaine' && lignes.some(m => m.date_prevue === jours[5] || m.date_prevue === jours[6]);
  const colonnes = mode === 'semaine' ? jours.slice(0,5) : jours;
  if (finSemaine) colonnes.push('weekend');
  const fin = mode === 'semaine' && !finSemaine ? jours[4] : au;
  const titre = mode === 'mois' ? new Date(du).toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'})
    : dateCourte(du)+(du.slice(0,4) === fin.slice(0,4) ? '' : ' '+du.slice(0,4))+' – '+dateCourte(fin)+' '+fin.slice(0,4);
  return <section className="crm-planning">
    <Onglets onglets={modes} actif={mode} changer={changer}/>
    <div className="crm-actions">
      <button onClick={() => aller(precedent)}>Précédent</button><h2>{titre}</h2><Aide ecran="planning" /><button onClick={() => aller(suivant)}>Suivant</button>
      <button onClick={() => aller(aujourdHui)}>Aujourd’hui</button>
      {creer && <button className="crm-btn-principal" onClick={() => ouvrir({date_prevue:du > aujourdHui ? du : aujourdHui})}>Nouveau message</button>}
    </div>
    {etat.chargement ? <Squelette/> : etat.erreur ? <Vide action={recharger} libelle="Réessayer">{etat.erreur}</Vide>
      : etat.donnees?.schema === false ? <Vide>Script SQL non joué : le CRM fonctionne comme avant.</Vide> : <>
        {!lignes.length && <Vide action={() => aller(suivant)} libelle="Période suivante">Aucun message prévu sur cette période.</Vide>}
        {mode === 'liste' ? <Liste lignes={lignes} ouvrir={ouvrir} nom={nom}/> :
          <div className={finSemaine ? 'crm-jours crm-six' : mode === 'semaine' ? 'crm-jours crm-cinq' : 'crm-jours'}>
            {colonnes.map((d,i) => {
              const weekend = d === 'weekend';
              const label = weekend ? 'Week-end' : new Date(d).toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',timeZone:'UTC'});
              return <article key={d} aria-current={d === aujourdHui ? 'date':undefined} style={!i ? {gridColumn:semaine(d).indexOf(d)+1}:undefined}>
                {creer && !weekend ? <button className="crm-creneau" aria-label={'Créer un message le '+dateCourte(d)} onClick={() => ouvrir({date_prevue:d})}>{label} +</button> : <strong>{label}</strong>}
                {lignes.filter(m => weekend ? [jours[5],jours[6]].includes(m.date_prevue) : m.date_prevue === d).map(m => {
                  const index = canaux.findIndex(c => c.code === m.canal);
                  return <button key={m.id} className="crm-etiquette" style={{borderLeftColor:canaux[index]?.couleur || couleurs[Math.max(0,index)%couleurs.length]}} onClick={() => ouvrir(m)}>
                    {weekend && dateCourte(m.date_prevue)+' · '}<strong>{nom(m)}</strong> {m.heure_prevue?.slice(0,5)}<br/>{m.titre || m.promotion_nom}
                    <Pastille ton={m.statut === 'echec' ? 'danger' : m.statut === 'envoye' ? 'ok':'info'}>{libelle('statut_message',m.statut)}</Pastille>
                    {m.alerte && <Pastille ton="attention">{libelle('alerte_message',m.alerte)}</Pastille>}
                  </button>;
                })}
              </article>;
            })}
          </div>}
      </>}
  </section>;
}

function Periode({ appel, revision, du, au, ...props }) {
  const etat = useLecture(appel,'messages.lister',{filtres:{du,au}},revision);
  return <Vue {...props} etat={etat}/>;
}

export default function Planning(props) {
  const aujourdHui = jourParis(new Date());
  const [jour,aller] = useState(aujourdHui);
  const [mode,changer] = useState('mois');
  const { du, au } = periode(jour,mode);
  return <Periode key={du+au} {...props} {...{du,au,jour,aller,mode,changer,aujourdHui}}/>;
}
