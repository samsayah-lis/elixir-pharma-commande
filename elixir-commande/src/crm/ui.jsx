import { AIDE } from './aide';
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
export function useLecture(appel, action, params, revision = 0) {
  const cle = JSON.stringify(params);
  const cache=()=>{const e=appel.memoire?.lire(action,params);return e?{donnees:e.valeur.donnees,maj:e.date}:null;};
  const [etat, setEtat] = useState(()=>cache() || { chargement: true });
  useEffect(() => {
    let actif = true;
    const e=appel.memoire?.lire(action,JSON.parse(cle));
    setEtat(v=>({...v,...(e?{donnees:e.valeur.donnees,maj:e.date}:{}),chargement:!e && !v.donnees,rafraichissement:true}));
    appel(action, JSON.parse(cle)).then(d => { if (actif) setEtat({ donnees: d.donnees,maj:Date.now() }); }, e => { if (actif) setEtat(v=>({...v,chargement:false,rafraichissement:false,erreur:e.message})); });
    return () => { actif = false; };
  }, [appel, action, cle, revision]);
  return etat;
}
export function Etat({ etat }) { return etat.chargement ? <Squelette lignes={3} /> : etat.erreur ? <p role="alert" className="crm-erreur">{etat.erreur}</p> : etat.maj ? <small role="status">Mis à jour à {new Date(etat.maj).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}{etat.rafraichissement?' · Actualisation…':''}</small> : null; }
export function Champ({ label, children, ...props }) { return <label className="crm-champ"><span>{label}</span>{children || <input {...props} />}</label>; }
export function Pagination({ page, total, limite, changer }) { return <div className="crm-actions"><button disabled={page <= 1} onClick={() => changer(page - 1)}>Précédent</button><span>Page {page} / {Math.max(1, Math.ceil(total / limite))} · {total} résultats</span><button disabled={page * limite >= total} onClick={() => changer(page + 1)}>Suivant</button></div>; }
export function Vide({ children = 'Aucun élément pour le moment.', action, libelle }) {
  return <p className="crm-vide">{children}{action && <> <button type="button" className="crm-btn-secondaire" onClick={action}>{libelle}</button></>}</p>;
}
export const euros = n => n == null ? '—' : Number(n).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export function Pastille({ ton = 'neutre', children, titre }) {
  return <span className={`crm-pastille crm-ton-${ton}`} title={titre}>{children}</span>;
}

function Dialogue({ titre, fermer, children, classe }) {
  const ref = useRef(null), id = useId();
  useEffect(() => {
    const ouvrant = document.activeElement, panneau = ref.current;
    panneau.showModal();
    return () => { panneau.close(); ouvrant?.focus(); };
  }, []);
  return <dialog ref={ref} className={classe} aria-labelledby={id} onCancel={e => { e.preventDefault(); fermer(); }}>
    <h2 id={id}>{titre}</h2>{children}
  </dialog>;
}
export function Tiroir({ titre, ouvert, fermer, children }) {
  return ouvert ? <Dialogue classe="crm-tiroir" titre={titre} fermer={fermer}>
    <button type="button" onClick={fermer}>Fermer</button>{children}
  </Dialogue> : null;
}
export function Confirmation({ titre, texte, action, danger, confirmer, annuler }) {
  return <Dialogue classe="crm-confirmation" titre={titre} fermer={annuler}>
    <p>{texte}</p><div className="crm-actions">
      <button type="button" className="crm-btn-secondaire" onClick={annuler}>Annuler</button>
      <button type="button" className={danger ? 'crm-btn-danger' : 'crm-btn-principal'} onClick={confirmer}>{action}</button>
    </div>
  </Dialogue>;
}
export function Ephemere({ message, ton = 'info' }) {
  const [visible, montrer] = useState(true);
  useEffect(() => {
    montrer(true);
    const minuterie = setTimeout(() => montrer(false), 5000);
    return () => clearTimeout(minuterie);
  }, [message, ton]);
  return visible && message ? <div role={ton === 'danger' ? 'alert' : 'status'} className={`crm-ephemere crm-ton-${ton}`}>{message}</div> : null;
}
export function Squelette({ lignes = 3 }) {
  return <div role="status" className="crm-squelette"><span className="crm-sr">Chargement…</span>
    {Array.from({ length:lignes }, (_, i) => <div key={i} />)}
  </div>;
}

const Equipe = createContext([]);
export function NomsEquipe({ appel, children }) {
  const etat = useLecture(appel, 'equipe.noms', {});
  const { membres = [], moi } = etat.donnees || {};
  const liste = moi?.email && !membres.some(m => m.email === moi.email) ? [...membres, moi] : membres;
  return <Equipe.Provider value={liste}>
    {etat.erreur && <p role="alert">Noms de l’équipe indisponibles.</p>}{children}
  </Equipe.Provider>;
}
export const useMembres = () => useContext(Equipe);
export function nomPersonne(email, membres) {
  if (!email) return 'Non attribué';
  if (!email.includes('@')) return email;
  const nom = membres.find(m => m.email === email)?.nom_affiche;
  return nom && !nom.includes('@') ? nom : 'Membre de l’équipe';
}
export function Personne({ email, membres }) {
  const equipe = useMembres();
  return nomPersonne(email, membres || equipe);
}
export function ChoixPersonne({ membres, value, onChange }) {
  const equipe = useMembres();
  const liste = (membres || equipe).filter(m => m.actif !== false || m.email === value);
  const choix = value ? liste.findIndex(m => m.email === value) : '';
  return <select value={choix} onChange={e => onChange(liste[e.target.value]?.email || '')}>
    <option value="">—</option>
    {choix === -1 && <option value="-1" disabled>Membre de l’équipe</option>}
    {liste.map((m,i) => <option key={m.email} value={i} disabled={m.actif === false}>{nomPersonne(m.email,[m])}</option>)}
  </select>;
}
export function Onglets({ onglets, actif, changer }) {
  const liste = Object.entries(onglets);
  function clavier(e, i) {
    const suivant = { ArrowRight:i+1, ArrowLeft:i-1, Home:0, End:liste.length-1 }[e.key];
    if (suivant == null) return;
    e.preventDefault();
    const index = (suivant + liste.length) % liste.length;
    e.currentTarget.parentElement.children[index].focus();
    changer(liste[index][0]);
  }
  return <div className="crm-onglets" role="tablist">{liste.map(([cle, texte], i) =>
    <button type="button" key={cle} role="tab" aria-selected={actif === cle} tabIndex={actif === cle ? 0 : -1}
      onKeyDown={e => clavier(e,i)} onClick={() => changer(cle)}>{texte}</button>)}</div>;
}
export function Aide({ ecran }) {
  const [ouvert, montrer] = useState(false), aide = AIDE[ecran];
  return aide ? <><button type="button" aria-label={`Aide : ${aide.titre}`} onClick={() => montrer(true)}>?</button>
    <Tiroir titre={aide.titre} ouvert={ouvert} fermer={() => montrer(false)}>{aide.texte}</Tiroir></> : null;
}
