import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { euros } from './ui';
import { dateFr } from './client';
import { ajouterJours, dateLongueCA, eurosSignes, graduationsAxe, montantCourt, pointsEspaces, positionBulleCA } from './logique';

const pourcentage = n => `${n.toLocaleString('fr-FR', {maximumFractionDigits:1})} %`;
const temps = j => new Date(`${j}T12:00:00Z`).getTime();

// lignes : valeurs réellement lues ; trajectoire : objectif, éventuellement jusqu'à la fin du mois.
export function CourbeCA({ lignes, trajectoire = [], cumul = false, objectif = null, precedent = [], libellePrecedent = 'Mois précédent', legendePrecedent = '', axe = [] }) {
  const cadre = useRef(null), bulle = useRef(null), id = useId();
  const [hauteurBulle, setHauteurBulle] = useState(110);
  const [largeur, setLargeur] = useState(650), [actif, setActif] = useState(null);
  useEffect(() => {
    const element = cadre.current;
    const mesurer = () => setLargeur(element.getBoundingClientRect().width || 650);
    mesurer();
    const observer = new ResizeObserver(mesurer); observer.observe(element);
    const fermer = e => { if (!element.contains(e.target)) setActif(null); };
    document.addEventListener('pointerdown', fermer);
    return () => { observer.disconnect(); document.removeEventListener('pointerdown', fermer); };
  }, []);
  useLayoutEffect(() => {
    if (!bulle.current) return;
    const element = bulle.current;
    const mesurer = () => setHauteurBulle(element.getBoundingClientRect().height);
    mesurer();
    const observer = new ResizeObserver(mesurer); observer.observe(element);
    return () => observer.disconnect();
  }, [actif]);
  const hauteur = largeur < 476 ? Math.max(260, 2 * (hauteurBulle + 18)) : 260;
  const bas = hauteur - 40;
  const valeur = l => cumul ? l.cumul : l.ca;
  const valeurs = [...lignes.map(valeur), ...trajectoire.map(l => l.attendu), ...precedent.map(l => l.cumul), objectif || 0];
  const graduations = graduationsAxe(Math.min(0, ...valeurs), Math.max(0, ...valeurs));
  const min = graduations[0], max = graduations.at(-1), gauche = 64, droite = Math.max(gauche + 1, largeur - 16);
  const dates = [...new Set([...lignes, ...trajectoire, ...precedent, ...axe.map(jour => ({jour}))].map(l => l.jour))].sort();
  const debut = temps(dates[0]), fin = temps(dates.at(-1));
  const x = jour => gauche + (fin === debut ? .5 : (temps(jour) - debut) / (fin - debut)) * (droite - gauche);
  const y = v => bas - (v - min) / (max - min) * (bas - 34);
  const donneesParJour = new Map(lignes.map(l => [l.jour, l]));
  const attendusParJour = new Map(trajectoire.map(l => [l.jour, l.attendu]));
  const precedentsParJour = new Map(precedent.map(l => [l.jour, l]));
  const selectionnables = cumul ? dates.map(jour => ({jour, attendu:attendusParJour.get(jour), ...donneesParJour.get(jour)})) : lignes;
  const selection = selectionnables[actif], abscisses = lignes.map(l => x(l.jour));
  const infos = l => {
    if (!l) return [];
    if (cumul) {
      const p = precedentsParJour.get(l.jour), enMois = libellePrecedent !== 'Mois précédent';
      return [...(l.cumul != null ? [['CA du jour', euros(l.ca)],
        ...(l.attendu != null ? [['Attendu', euros(l.attendu)], ['Écart', eurosSignes(l.cumul - l.attendu)]] : [])] : []),
        ...(p ? [[`${libellePrecedent} au ${enMois ? Number(p.jourPrecedent.slice(8)) : dateFr(p.jourPrecedent).slice(0,5)}`, euros(p.cumul)],
          ...(l.cumul != null ? [[`Écart avec ${enMois ? libellePrecedent.toLocaleLowerCase('fr-FR') : 'le mois précédent'}`, eurosSignes(l.cumul - p.cumul)]] : [])] : [])];
    }
    const precedent = lignes[lignes.indexOf(l) - 1];
    return [...(objectif > 0 ? [['De l’objectif', pourcentage(l.ca / objectif * 100)]] : []),
      ...(precedent ? [[precedent.jour === ajouterJours(l.jour, -1) ? 'Par rapport à la veille' : `Depuis le ${dateFr(precedent.jour).slice(0,5)}`, eurosSignes(l.ca - precedent.ca)]] : [])];
  };
  const futur = cumul && selection?.cumul == null;
  const principal = cumul ? futur ? 'Attendu' : 'CA cumulé' : 'CA 30 jours';
  const montantSelection = selection && (futur ? selection.attendu : valeur(selection));
  const comparaisonSelection = selection && precedentsParJour.get(selection.jour);
  const sommet = selection && Math.max(...[valeur(selection), selection.attendu, comparaisonSelection?.cumul].filter(v => v != null));
  const position = selection && positionBulleCA({centre:x(selection.jour), sommet:y(Number.isFinite(sommet) ? sommet : 0), largeur, hauteur, hauteurBulle});
  function pointer(e) {
    if (!selectionnables.length) return;
    const px = e.clientX - cadre.current.getBoundingClientRect().left;
    let proche = 0;
    selectionnables.forEach((l, n) => { if (Math.abs(x(l.jour) - px) < Math.abs(x(selectionnables[proche].jour) - px)) proche = n; });
    setActif(proche);
  }
  function clavier(e) {
    if (!selectionnables.length) return;
    const touches = { ArrowLeft:Math.max(0, (actif ?? 1) - 1), ArrowRight:Math.min(selectionnables.length - 1, (actif ?? -1) + 1), Home:0, End:selectionnables.length - 1, Escape:null };
    if (Object.hasOwn(touches, e.key)) { e.preventDefault(); setActif(touches[e.key]); }
  }
  const espacement = Math.max(1, Math.ceil(dates.length / Math.max(2, Math.floor((droite - gauche) / 85))));
  const etiquettes = dates.filter((_, n) => n % espacement === 0 && n < dates.length - espacement / 2 || n === dates.length - 1);
  const etiquetteObjectif = trajectoire.length ? y(trajectoire.at(-1).attendu) - 8 : null;
  let etiquettePrecedent = precedent.length ? y(precedent.at(-1).cumul) - 8 : null;
  if (etiquetteObjectif != null && etiquettePrecedent != null && Math.abs(etiquetteObjectif - etiquettePrecedent) < 14)
    etiquettePrecedent = etiquetteObjectif + 14;
  return <>
    <h2>{cumul ? 'CA cumulé de la période' : 'CA sur 30 jours glissants'}</h2>
    <div className="crm-ca-graphique" ref={cadre} style={{height:hauteur}} tabIndex={0} role="group" aria-label="Graphique du chiffre d’affaires. Flèches gauche et droite, Début et Fin pour lire les points ; Échap pour fermer."
      aria-describedby={selection ? id : undefined} onKeyDown={clavier} onFocus={() => { if (selectionnables.length) setActif(n => n ?? 0); }} onBlur={() => setActif(null)}
      onPointerMove={e => { if (e.pointerType === 'mouse') pointer(e); }} onPointerDown={pointer}
      onPointerLeave={e => { if (e.pointerType === 'mouse') setActif(null); }}>
      <svg style={{height:hauteur}} viewBox={`0 0 ${largeur} ${hauteur}`} aria-hidden="true">
        {graduations.map(v => <g key={v}><line className="crm-ca-grille" x1={gauche} x2={droite} y1={y(v)} y2={y(v)} /><text x={gauche - 8} y={y(v) + 4} textAnchor="end">{montantCourt(v)}</text></g>)}
        {etiquettes.map(j => <text key={j} x={x(j)} y={hauteur - 12} textAnchor={j === dates[0] ? 'start' : j === dates.at(-1) ? 'end' : 'middle'}>{dateFr(j).slice(0,5)}</text>)}
        {objectif > 0 && !cumul && <><line className="crm-ca-objectif" x1={gauche} x2={droite} y1={y(objectif)} y2={y(objectif)} /><text x={droite} y={y(objectif) - 8} textAnchor="end">Objectif mensuel</text></>}
        {!!trajectoire.length && <><polyline className="crm-ca-objectif" points={trajectoire.map(l => `${x(l.jour)},${y(l.attendu)}`).join(' ')} /><text x={droite} y={etiquetteObjectif} textAnchor="end">Objectif</text></>}
        {!!precedent.length && <><polyline className="crm-ca-precedent" points={precedent.map(l => `${x(l.jour)},${y(l.cumul)}`).join(' ')} /><text x={droite} y={etiquettePrecedent} textAnchor="end">{libellePrecedent}</text></>}
        <polyline className="crm-ca-trace" points={lignes.map(l => `${x(l.jour)},${y(valeur(l))}`).join(' ')} />
        {lignes.map((l, n) => pointsEspaces(abscisses.slice(Math.max(0, n - 1), n + 2)) && <circle key={l.jour} cx={x(l.jour)} cy={y(valeur(l))} r="4" />)}
        {selection && <><line className="crm-ca-repere" x1={x(selection.jour)} x2={x(selection.jour)} y1="30" y2={bas} />{!futur && <circle cx={x(selection.jour)} cy={y(valeur(selection))} r="6" />}{futur && comparaisonSelection && <circle className="crm-ca-point-precedent" cx={x(selection.jour)} cy={y(comparaisonSelection.cumul)} r="4" />}</>}
      </svg>
      {selection && <div ref={bulle} id={id} role="tooltip" className="crm-ca-bulle" style={{left:position.gauche, top:position.haut, width:position.largeur}}>
        <small>{dateLongueCA(selection.jour)}</small><div className="crm-ca-bulle-principal"><span>{principal}</span><strong>{euros(montantSelection)}</strong></div>
        {infos(selection).map(([label, montant]) => <div className="crm-ca-bulle-ligne" key={label}><span>{label}</span><span>{montant}</span></div>)}
      </div>}
      <span className="crm-sr" aria-live="polite">{selection ? `${dateLongueCA(selection.jour)}. ${principal} : ${euros(montantSelection)}. ${infos(selection).map(l => l.join(' : ')).join('. ')}` : ''}</span>
      {!lignes.length && <p className="crm-ca-vide">Aucune valeur disponible.</p>}
    </div>
    <p>Courbe : {cumul ? 'CA cumulé' : 'CA sur 30 jours'}.{(objectif > 0 || trajectoire.length > 0) ? ` Pointillés : ${cumul ? 'trajectoire de l’objectif' : 'objectif mensuel'}.` : ''}{legendePrecedent && ` ${legendePrecedent}`}</p>
    <details><summary>Valeurs du graphique</summary><div className="crm-table"><table><thead><tr><th>Date</th><th>{cumul ? 'CA du jour' : 'CA 30 jours'}</th>{cumul && <th>CA cumulé</th>}<th>Objectif</th>{!!precedent.length && <th>Mois précédent</th>}</tr></thead><tbody>{lignes.map(l => <tr key={l.jour}><td>{dateFr(l.jour)}</td><td>{euros(l.ca)}</td>{cumul && <td>{euros(l.cumul)}</td>}<td>{euros(cumul ? l.attendu : objectif)}</td>{!!precedent.length && <td>{euros(precedentsParJour.get(l.jour)?.cumul)}</td>}</tr>)}</tbody></table></div></details>
  </>;
}
