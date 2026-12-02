import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { T, R, ui } from '../theme.js';
import { Icone } from '../icons.jsx';
import { Lightbox } from './ProductMedia.jsx';
import { cleLabo, estBestSeller, labosDuMenu } from '../labo-menu.js';
import { nomSansMarque, pvcDe, typeDe } from '../vue-client.js';

// 02/12/2026 — Zineb : présentation au client, champs publics seulement, filtres indépendants.
export default function VueClient({ cat, onClose }) {
  const [recherche, setRecherche] = useState(''), [marque, setMarque] = useState('');
  const [best, setBest] = useState(false), [photo, setPhoto] = useState(null), [absentes, setAbsentes] = useState({});
  const cadre = useRef(null), quitter = useRef(null);
  const produits = cat.products || [];
  const [cles, marques] = useMemo(() => labosDuMenu(cat.products), [cat.products]);
  const affiches = produits.filter(p => (!marque || cles.get(p) === marque) && (!best || estBestSeller(p)) && cleLabo(`${p.name} ${p.labo}`).includes(cleLabo(recherche)));

  const illustres = affiches.filter(p => p.image_url && !absentes[p.image_url]);
  const photos = illustres.map(p => ({ src: p.image_url, full: p.image_url }));
  // légende lisible à distance (comptoir) : marque · nom, puis le PVC sur sa ligne
  const legendes = illustres.map(p => <span style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.4 }}>{p.labo} · {nomSansMarque(p)}{pvcDe(p) && <><br />Prix de vente conseillé <span className="num" style={{ fontSize: 20, fontWeight: 700 }}>{pvcDe(p)}</span></>}</span>);
  useEffect(() => {
    const avant = document.activeElement, corps = document.body, y = window.scrollY, x = window.scrollX;
    const styles = ['position', 'top', 'left', 'width', 'overflow'].map(k => [k, corps.style[k]]);
    Object.assign(corps.style, { position: 'fixed', top: `${-y}px`, left: `${-x}px`, width: '100%', overflow: 'hidden' });
    // Le portail sort du contexte de l'application ; le fond est inaccessible au clavier.
    const fond = [...corps.children].filter(e => e !== cadre.current).map(e => [e, e.inert]);
    fond.forEach(([e]) => { e.inert = true; });
    quitter.current?.focus({ preventScroll: true });
    return () => {
      styles.forEach(([k, v]) => { corps.style[k] = v; });
      fond.forEach(([e, v]) => { e.inert = v; });
      window.scrollTo(x, y);
      if (avant?.isConnected) avant.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const clavier = e => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (photo !== null) setPhoto(null); else onClose();
      } else if (e.key === 'Tab' && photo === null) {
        const boutons = [...cadre.current.querySelectorAll('button, input, select')];
        const i = boutons.indexOf(document.activeElement);
        if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === boutons.length - 1)) {
          e.preventDefault(); boutons[e.shiftKey ? boutons.length - 1 : 0]?.focus();
        }
      }
    };
    window.addEventListener('keydown', clavier, true);
    return () => window.removeEventListener('keydown', clavier, true);
  }, [photo, onClose]);
  const effacer = () => { setRecherche(''); setMarque(''); setBest(false); };
  const contenu = <div ref={cadre} role="dialog" aria-modal="true" aria-label={`Vue client — ${cat.label}`} style={{ position: 'fixed', inset: 0, zIndex: 3000, background: T.paper, color: T.ink, overflowY: 'auto', overscrollBehavior: 'contain', fontFamily: 'Inter, sans-serif' }}>
    <style>{`.vc-grille{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}@media(min-width:600px){.vc-grille{grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:20px}}`}</style>
    <header style={{ position: 'sticky', top: 0, zIndex: 1, background: T.paper, borderBottom: `1px solid ${T.line}`, padding: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <div><h1 style={{ margin: 0, fontSize: 24, color: T.petrol }}>{cat.label}</h1><div style={{ color: T.inkSoft }}>Prix de vente conseillés</div></div>
      <button ref={quitter} className="ex-btn-petrole" style={ui.btn('primaire', 'l')} onClick={onClose}><Icone nom="fermer" />Quitter la vue client</button>
    </header>
    <main style={{ padding: 16, maxWidth: 1500, margin: 'auto' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <input aria-label="Rechercher un produit ou une marque" placeholder="Rechercher un produit ou une marque" value={recherche} onChange={e => setRecherche(e.target.value)} style={{ ...ui.input, fontSize: 16, flex: '1 1 260px', minWidth: 0 }} />
        <select aria-label="Marque" value={marque} onChange={e => setMarque(e.target.value)} style={{ ...ui.input, fontSize: 16, flex: '1 1 200px', minWidth: 0 }}><option value="">Toutes les marques</option>{marques.map(m => <option key={m.cle} value={m.cle}>{m.nom} ({m.n})</option>)}</select>
        {produits.some(estBestSeller) && <button aria-pressed={best} style={ui.pill(best)} onClick={() => setBest(!best)}><Icone nom="flamme" taille={16} />Best-sellers</button>}
      </div>
      <p aria-live="polite" style={{ color: T.inkSoft, fontSize: 13 }}>{affiches.length} produit{affiches.length > 1 ? 's' : ''}</p>
      {!affiches.length && <div><p>Aucun produit ne correspond</p><button className="ex-btn-ligne" style={ui.btn('ligne')} onClick={effacer}>Effacer la recherche et les filtres</button></div>}
      <div className="vc-grille">{affiches.map((p, i) => {
        const nom = nomSansMarque(p), pvc = pvcDe(p), visible = p.image_url && !absentes[p.image_url];
        return <article key={p.id || i} style={{ background: T.surface, borderRadius: R.m, border: `1px solid ${T.line}`, overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {visible ? <button aria-label={`Agrandir la photo : ${p.name}`} onClick={() => setPhoto(illustres.indexOf(p))} style={{ padding: 0, border: 0, width: '100%', aspectRatio: '1', background: '#fff', position: 'relative', cursor: 'zoom-in' }}>
            <img src={p.image_url} alt={p.name} loading="lazy" decoding="async" draggable={false} onError={() => setAbsentes(a => ({ ...a, [p.image_url]: true }))} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            <Icone nom="agrandir" taille={22} style={{ position: 'absolute', right: 8, bottom: 8, color: T.teal, background: T.surface, borderRadius: R.pill }} />
          </button> : <div style={{ aspectRatio: '1', display: 'grid', placeContent: 'center', color: T.inkSoft }}><Icone nom="image" taille={40} /><span style={{ fontSize: 12 }}>Photo indisponible</span></div>}
          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, flex: 1, overflowWrap: 'anywhere' }}>
            <div style={{ color: T.teal, textTransform: 'uppercase', fontSize: 11, letterSpacing: '.08em', fontWeight: 700 }}>{p.labo}</div>
            <h2 style={{ margin: 0, fontSize: 16 }}>{nom}</h2>
            <div style={{ fontSize: 13, color: T.inkSoft }}>{typeDe(p)}</div>
            {estBestSeller(p) && <span style={{ ...ui.badge(), alignSelf: 'flex-start' }}>Best-seller</span>}
            {pvc && <div style={{ marginTop: 'auto', paddingTop: 12 }}><div style={{ fontSize: 11, color: T.inkSoft }}>Prix de vente conseillé</div><div className="num" style={{ fontSize: 24, fontWeight: 700, color: T.petrol }}>{pvc}</div></div>}
          </div>
        </article>;
      })}</div>
    </main>
    {photo !== null && <Lightbox photos={photos} legendes={legendes} grand index={photo} onIndex={setPhoto} onClose={() => setPhoto(null)} />}
  </div>;
  return typeof document === 'undefined' ? contenu : createPortal(contenu, document.body);
}
