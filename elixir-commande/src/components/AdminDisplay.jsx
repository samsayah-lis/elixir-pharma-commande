import React, { useRef, useState } from "react";
import { T, ui } from "../theme.js";
import AdminAccueil from "./AdminAccueil.jsx";
import { adresseLien } from "../liens-outils.js";

import { MAX_CARTES, LONGUEURS, normaliserCartes, sansEmoji } from "../labo-cartes.js";
import { ACCEPT, AIDE, controlerFichier, preparerPhoto, envoyerEtVerifier } from "./photo-manuelle.js";

function CartesLaboratoires({ displayConfig, saveDisplayConfig, orderedKeys, allMeta, hiddenTabs, adminFetch, flash }) {
  const [cartes, setCartes] = useState(() => normaliserCartes(displayConfig.laboCartes, import.meta.env?.DEV));
  const [envoi, setEnvoi] = useState(null);
  const [message, setMessage] = useState(null);
  const fichier = useRef(null);
  const cible = useRef(null);
  const verrou = useRef(false);
  const options = orderedKeys.filter(cle => allMeta[cle]);
  // carte neuve : d'abord une offre promo (l'usage attendu), sinon le premier menu affiché
  const affiches = options.filter(cle => !hiddenTabs.has(cle));
  const premier = affiches.find(cle => cle.startsWith("promo_")) || affiches[0];
  const modifier = (i, valeurs) => setCartes(liste => liste.map((c, j) => j === i ? { ...c, ...valeurs } : c));
  const deplacer = (i, delta) => {
    setCartes(liste => { const copie = [...liste]; [copie[i], copie[i + delta]] = [copie[i + delta], copie[i]]; return copie; });
    setMessage(null);
  };
  const choisirPhoto = async e => {
    const photo = e.target.files?.[0], i = cible.current;
    e.target.value = "";
    if (!photo || i == null || verrou.current) return;
    const refus = controlerFichier(photo);
    if (refus) { setMessage({ i, texte: refus, erreur: true }); return; }
    verrou.current = true;
    setEnvoi(i);
    setMessage({ i, texte: "Préparation de l’image…" });
    try {
      const prete = await preparerPhoto(photo);
      const t = Date.now();
      const resultat = await envoyerEtVerifier({ adminFetch, cle: `accueil-carte-labo-${t.toString(36)}`, prete, t,
        etape: texte => setMessage({ i, texte }) });
      if (resultat.url) {
        modifier(i, { image: resultat.url });
        setMessage({ i, texte: "Image prête. Enregistrez pour la publier." });
      } else setMessage({ i, texte: resultat.message, erreur: true });
    } catch (erreur) {
      setMessage({ i, texte: erreur.message, erreur: true });
    } finally { verrou.current = false; setEnvoi(null); }
  };
  const modifie = JSON.stringify(cartes) !== JSON.stringify(normaliserCartes(displayConfig.laboCartes, import.meta.env?.DEV));
  const bouton = { ...ui.pill(false), minHeight: 44, height: "auto", whiteSpace: "normal" };
  return <section style={{ background: T.surface, borderRadius: 14, padding: "20px 24px", marginBottom: 20, border: "1px solid var(--line)" }}>
    <h2 style={{ fontWeight: 700, fontSize: 14, color: T.petrol, margin: "0 0 4px" }}>Cartes de la page Laboratoires</h2>
    <p style={{ fontSize: 12, color: T.inkMute }}>Ces cartes s'affichent en haut de la page Laboratoires des pharmacies, dans cet ordre. Une carte dont le menu est masqué ou n'existe plus n'est pas affichée.</p>
    <input ref={fichier} type="file" accept={ACCEPT} hidden aria-label="Image de la carte" onChange={choisirPhoto} />
    {cartes.map((carte, i) => {
      const nom = carte.titre || sansEmoji(allMeta[carte.menu]?.label) || carte.menu;
      return <fieldset key={i} disabled={envoi !== null} style={{ margin: "12px 0", padding: 14, minWidth: 0, border: "1px solid var(--line)", borderRadius: 10 }}>
        <legend style={{ fontSize: 13, fontWeight: 600, overflowWrap: "anywhere" }}>Carte {i + 1} — {nom}</legend>
        <label style={{ display: "block", fontSize: 12 }}>Menu ou offre
          <select value={carte.menu} onChange={e => modifier(i, { menu: e.target.value })} style={{ ...ui.input, display: "block", width: "100%" }}>
            {!options.includes(carte.menu) && <option value={carte.menu}>{carte.menu} (supprimé)</option>}
            {options.map(cle => <option key={cle} value={cle}>{allMeta[cle].label}{hiddenTabs.has(cle) ? " (masqué)" : ""}</option>)}
          </select>
        </label>
        <div style={{ margin: "12px 0", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {carte.image && <img src={carte.image} alt={`Aperçu de ${nom}`} width={120} height={68} style={{ objectFit: carte.remplir ? "cover" : "contain", background: T.paper, borderRadius: 6 }} />}
          <button type="button" style={bouton} onClick={() => { cible.current = i; fichier.current.click(); }}>{carte.image ? "Remplacer l’image" : "Ajouter une image"}</button>
          {carte.image && <button type="button" style={bouton} onClick={() => modifier(i, { image: "" })}>Retirer l’image</button>}
        </div>
        <label style={{ fontSize: 12 }}><input type="checkbox" checked={carte.remplir} onChange={e => modifier(i, { remplir: e.target.checked })} /> L’image remplit le haut de la carte (recadrée)</label>
        <p style={{ fontSize: 12, color: T.inkMute }}>{AIDE}. Format conseillé : paysage 16:9.</p>
        {message?.i === i && <p role={message.erreur ? "alert" : "status"} style={{ fontSize: 12, color: message.erreur ? T.danger : T.teal }}>{message.texte}</p>}
        {Object.entries({ titre: "Titre", texte: "Texte", badge: "Badge" }).map(([champ, libelle]) => <label key={champ} style={{ display: "block", fontSize: 12, marginTop: 8 }}>{libelle} (facultatif)
          <input value={carte[champ]} maxLength={LONGUEURS[champ]} placeholder={champ === "titre" ? sansEmoji(allMeta[carte.menu]?.label) : ""} onChange={e => modifier(i, { [champ]: e.target.value })} style={{ ...ui.input, display: "block", width: "100%" }} />
        </label>)}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
          <button type="button" style={bouton} disabled={i === 0} aria-label={`Monter la carte ${nom}`} onClick={() => deplacer(i, -1)}>Monter</button>
          <button type="button" style={bouton} disabled={i === cartes.length - 1} aria-label={`Descendre la carte ${nom}`} onClick={() => deplacer(i, 1)}>Descendre</button>
          <button type="button" style={bouton} aria-label={`Retirer la carte ${nom}`} onClick={() => { setCartes(liste => liste.filter((_, j) => j !== i)); setMessage(null); }}>Retirer</button>
        </div>
        {(!allMeta[carte.menu] || hiddenTabs.has(carte.menu)) && <p style={{ color: T.danger, fontSize: 12 }}>Non affichée : menu {!allMeta[carte.menu] ? "supprimé" : "masqué"}</p>}
      </fieldset>;
    })}
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      <button type="button" style={bouton} disabled={cartes.length >= MAX_CARTES || !premier || envoi !== null} onClick={() => setCartes(liste => [...liste, { menu: premier, titre: "", texte: "", badge: "", image: "", remplir: false }])}>Ajouter une carte</button>
      <button type="button" style={{ ...bouton, background: T.teal, color: T.paper }} disabled={envoi !== null} onClick={async () => {
        await saveDisplayConfig({ laboCartes: normaliserCartes(cartes, import.meta.env?.DEV) });
        setCartes(normaliserCartes(cartes, import.meta.env?.DEV));
        setMessage(null);
        flash("Cartes de la page Laboratoires enregistrées");
      }}>Enregistrer</button>
    </div>
    {modifie && <p role="status" style={{ fontSize: 12, color: T.warn }}>Modifications non enregistrées</p>}
  </section>;
}

export default function AdminDisplay({ displayConfig, saveDisplayConfig, orderedKeys, allMeta, allSectionKeys, hiddenTabs, defaultTab, syncConfigToSupabase, flash, setTab, adminFetch, promos, onVedettesDirty, majAccueil }) {
  // Local state
  const [dragIdx, setDragIdx] = useState(null);
  const [editingSubtitle, setEditingSubtitle] = useState(null);
  const [subtitleInput, setSubtitleInput] = useState("");
  const [editingIcon, setEditingIcon] = useState(null);
  const [iconInput, setIconInput] = useState("");
  const [editingLabel, setEditingLabel] = useState(null);
  const [labelInput, setLabelInput] = useState("");
  const [showNewSection, setShowNewSection] = useState(false);
  const [lienPdf, setLienPdf] = useState(displayConfig.liens?.cataloguePdf || "");
  const lienPdfNet = adresseLien(lienPdf);
  const [newSection, setNewSection] = useState({ key: "", label: "", subtitle: "", icon: "📁", color: "#333333", accent: "#666666" });

  const saveSubtitle = (key) => {
    saveDisplayConfig({ subtitles: { ...(displayConfig.subtitles || {}), [key]: subtitleInput } });
    setEditingSubtitle(null);
  };
  const saveIcon = (key) => {
    saveDisplayConfig({ icons: { ...(displayConfig.icons || {}), [key]: iconInput } });
    setEditingIcon(null);
  };
  const saveLabel = (key) => {
    saveDisplayConfig({ labels: { ...(displayConfig.labels || {}), [key]: labelInput } });
    setEditingLabel(null);
  };
  const addCustomSection = () => {
    if (!newSection.key.trim() || !newSection.label.trim()) return alert("Clé et nom requis");
    const key = newSection.key.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
    const existing = displayConfig.customSections || [];
    if (existing.some(s => s.key === key) || allSectionKeys.includes(key)) return alert("Cette clé existe déjà");
    const cs = { ...newSection, key };
    saveDisplayConfig({ tabOrder: [...orderedKeys, key], customSections: [...existing, cs] });
    setNewSection({ key: "", label: "", subtitle: "", icon: "📁", color: "#333333", accent: "#666666" });
    setShowNewSection(false);
  };
  const removeCustomSection = (key) => {
    if (!window.confirm(`Supprimer la section "${key}" ?`)) return;
    const existing = (displayConfig.customSections || []).filter(s => s.key !== key);
    saveDisplayConfig({ customSections: existing, tabOrder: orderedKeys.filter(k => k !== key) });
  };
  const moveTab = (from, to) => {
    if (from === to) return;
    const order = [...orderedKeys];
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    saveDisplayConfig({ tabOrder: order });
  };
  const toggleTabVisibility = (key) => {
    const current = new Set(displayConfig.hiddenTabs || []);
    if (current.has(key)) current.delete(key); else current.add(key);
    saveDisplayConfig({ hiddenTabs: [...current] });
  };
  const setDefaultTabFn = (key) => saveDisplayConfig({ defaultTab: key });

  return (
          <div>
            <div style={{fontWeight:700,fontSize:18,color:T.petrol,marginBottom:8}}>Affichage global</div>
            <div style={{fontSize:12,color:T.inkMute,marginBottom:16}}>Personnalisez l'ordre, la visibilité et le comportement des onglets du catalogue. Les modifications sont appliquées instantanément.</div>

            {/* Sync config button */}
            <div style={{background:T.mint,borderRadius:12,padding:"12px 16px",marginBottom:20,border:"1px solid var(--mint-2)",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
              <div>
                <div style={{fontSize:12,fontWeight:700,color:T.teal}}>📡 Synchronisation config → clients</div>
                <div style={{fontSize:11,color:T.teal,marginTop:2}}>Compare votre config (onglets, promos, sections) à celle que voient les pharmacies ; en cas d'écart, un bandeau en haut permet de publier la vôtre.</div>
              </div>
              <button onClick={() => syncConfigToSupabase()}
                style={{background:T.teal,color:T.paper,border:"none",borderRadius:8,padding:"8px 16px",fontSize:12,fontWeight:700,cursor:"pointer",whiteSpace:"nowrap"}}>
                Synchroniser maintenant
              </button>
            </div>

            {/* Page d'accueil (docs/accueil.md) : réglages et aperçu du classement */}
            <AdminAccueil displayConfig={displayConfig} majAccueil={majAccueil} adminFetch={adminFetch} promos={promos} setTab={setTab} onVedettesDirty={onVedettesDirty}
              accents={Object.fromEntries(Object.entries(allMeta || {}).map(([k, m]) => [k, m?.accent]))} />

            {/* Liens du menu « Outils » des pharmacies : le logiciel d'étiquettes y est toujours ; le catalogue PDF dès qu'une adresse est donnée */}
            <div style={{background:T.surface,borderRadius:14,padding:"20px 24px",marginBottom:20,border:"1px solid var(--line)"}}>
              <div style={{fontWeight:700,fontSize:14,color:T.petrol,marginBottom:4}}>Liens du menu « Outils »</div>
              <div style={{fontSize:12,color:T.inkMute,marginBottom:12}}>Le lien « Étiquettes promo » est toujours affiché. Le lien « Catalogue PDF » apparaît dès qu'une adresse est enregistrée ici (lien de partage du PDF, en https) ; champ vide = pas de lien.</div>
              <label htmlFor="adm-lien-pdf" style={{display:"block",fontSize:12,fontWeight:600,color:T.inkSoft,marginBottom:4}}>Adresse du catalogue PDF</label>
              <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                <input id="adm-lien-pdf" type="url" value={lienPdf} onChange={e => setLienPdf(e.target.value)} placeholder="https://…" autoComplete="off"
                  style={{flex:"1 1 320px",minWidth:0,padding:"8px 12px",border:"1px solid var(--line)",borderRadius:8,fontSize:13,fontFamily:"inherit",background:T.paper,color:T.ink}} />
                <button type="button" disabled={!!lienPdf.trim() && !lienPdfNet}
                  onClick={() => { saveDisplayConfig({ liens: { ...(displayConfig.liens || {}), cataloguePdf: lienPdfNet || "" } }); flash(lienPdfNet ? "Lien du catalogue PDF enregistré" : "Lien du catalogue PDF retiré"); }}
                  style={{background:T.teal,color:T.paper,border:"none",borderRadius:8,padding:"8px 16px",fontSize:12,fontWeight:700,cursor:"pointer",opacity:(lienPdf.trim() && !lienPdfNet) ? 0.5 : 1}}>
                  Enregistrer
                </button>
              </div>
              {!!lienPdf.trim() && !lienPdfNet && <div role="alert" style={{fontSize:12,color:T.danger || "#b42318",marginTop:6}}>L'adresse doit commencer par https:// et ne contenir aucun espace.</div>}
            </div>

            <CartesLaboratoires displayConfig={displayConfig} saveDisplayConfig={saveDisplayConfig} orderedKeys={orderedKeys} allMeta={allMeta} hiddenTabs={hiddenTabs} adminFetch={adminFetch} flash={flash} />

            {/* Ordre + visibilité des onglets */}
            <div style={{background:T.surface,borderRadius:14,padding:"20px 24px",marginBottom:20,border:"1px solid var(--line)"}}>
              <div style={{fontWeight:700,fontSize:15,color:T.petrol,marginBottom:4}}>Ordre et visibilité des onglets</div>
              <div style={{fontSize:11,color:T.inkMute,marginBottom:16}}>Glissez-déposez pour réorganiser · Cliquez sur l'œil pour masquer/afficher · L'étoile définit l'onglet par défaut</div>

              <div style={{display:"flex",flexDirection:"column",gap:4}}>
                {orderedKeys.map((key, idx) => {
                  const baseMeta = allMeta[key];
                  if (!baseMeta) return null;
                  // Apply overrides for display
                  const meta = {
                    ...baseMeta,
                    icon: displayConfig.icons?.[key] || baseMeta.icon,
                    label: displayConfig.labels?.[key] || baseMeta.label,
                    subtitle: displayConfig.subtitles?.[key] ?? baseMeta.subtitle,
                  };
                  const isHidden = hiddenTabs.has(key);
                  const isDefault = defaultTab === key;
                  const isDragging = dragIdx === idx;
                  const isCustom = baseMeta.isCustom;
                  const isPromo = baseMeta.isPromo;

                  return (
                    <div key={key}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => { e.preventDefault(); }}
                      onDrop={() => { if (dragIdx !== null) moveTab(dragIdx, idx); setDragIdx(null); }}
                      onDragEnd={() => setDragIdx(null)}
                      style={{
                        display:"flex", alignItems:"center", gap:12,
                        padding:"10px 14px", borderRadius:10,
                        background: isDragging ? T.mint : isHidden ? T.paper : T.surface,
                        border: isDragging ? "2px dashed var(--teal)" : isHidden ? "1px solid var(--line-soft)" : "1px solid var(--line)",
                        opacity: isHidden ? 0.5 : 1,
                        cursor:"grab", transition:"all 0.15s",
                      }}
                    >
                      {/* Drag handle */}
                      <span style={{fontSize:14,color:T.inkFaint,cursor:"grab",userSelect:"none"}}>⣿</span>

                      {/* Position */}
                      <span style={{fontSize:11,color:T.inkFaint,fontWeight:700,minWidth:18,textAlign:"center"}}>{idx+1}</span>

                      {/* Editable Icon */}
                      {editingIcon === key ? (
                        <div style={{display:"flex",gap:2,alignItems:"center"}} onClick={e=>e.stopPropagation()}>
                          <input value={iconInput} onChange={e=>setIconInput(e.target.value)}
                            onKeyDown={e=>{ if(e.key==="Enter") saveIcon(key); if(e.key==="Escape") setEditingIcon(null); }}
                            autoFocus style={{width:36,textAlign:"center",border:"1.5px solid var(--teal)",borderRadius:6,padding:"2px",fontSize:16,outline:"none"}} />
                          <button onClick={e=>{e.stopPropagation();saveIcon(key);}} style={{background:T.ok,color:T.paper,border:"none",borderRadius:4,padding:"2px 5px",fontSize:11,cursor:"pointer"}}>✓</button>
                        </div>
                      ) : (
                        <span style={{fontSize:18,width:28,textAlign:"center",cursor:"pointer"}} title="Cliquer pour changer l'icône"
                          onClick={e=>{e.stopPropagation();setEditingIcon(key);setIconInput(meta.icon||"");}}>
                          {meta.icon}
                        </span>
                      )}

                      <div style={{width:6,height:28,borderRadius:3,background:meta.accent,flexShrink:0}} />

                      {/* Editable Label + subtitle */}
                      <div style={{flex:1,minWidth:0}}>
                        {editingLabel === key ? (
                          <div style={{display:"flex",gap:4,alignItems:"center"}} onClick={e=>e.stopPropagation()}>
                            <input value={labelInput} onChange={e=>setLabelInput(e.target.value)}
                              onKeyDown={e=>{ if(e.key==="Enter") saveLabel(key); if(e.key==="Escape") setEditingLabel(null); }}
                              autoFocus style={{flex:1,border:"1.5px solid var(--teal)",borderRadius:6,padding:"3px 8px",fontSize:13,fontWeight:600,outline:"none",fontFamily:"inherit"}} />
                            <button onClick={e=>{e.stopPropagation();saveLabel(key);}} style={{background:T.ok,color:T.paper,border:"none",borderRadius:4,padding:"3px 8px",fontSize:11,cursor:"pointer",fontWeight:700}}>✓</button>
                            <button onClick={e=>{e.stopPropagation();setEditingLabel(null);}} style={{background:"none",border:"none",cursor:"pointer",color:T.inkMute,fontSize:12}}>✕</button>
                          </div>
                        ) : (
                          <div style={{fontWeight:600,fontSize:13,color:isHidden?T.inkFaint:T.petrol,cursor:"pointer",display:"flex",alignItems:"center",gap:4}}
                            onClick={e=>{e.stopPropagation();setEditingLabel(key);setLabelInput(meta.label||"");}}>
                            <span>{meta.label}</span>
                            <span style={{fontSize:11,opacity:0.4}}>✏️</span>
                            {isCustom && <span style={{fontSize:11,background:T.okBg,color:T.ok,borderRadius:4,padding:"1px 5px",fontWeight:700}}>CUSTOM</span>}
                            {isPromo && <span style={{fontSize:11,background:"#faf5ff",color:"#7c3aed",borderRadius:4,padding:"1px 5px",fontWeight:700}}>PROMO</span>}
                          </div>
                        )}
                        {editingSubtitle === key ? (
                          <div style={{display:"flex",gap:4,alignItems:"center",marginTop:2}} onClick={e=>e.stopPropagation()}>
                            <input value={subtitleInput} onChange={e=>setSubtitleInput(e.target.value)}
                              onKeyDown={e=>{ if(e.key==="Enter") saveSubtitle(key); if(e.key==="Escape") setEditingSubtitle(null); }}
                              autoFocus placeholder="Sous-titre de la section..."
                              style={{flex:1,border:"1.5px solid var(--teal)",borderRadius:6,padding:"3px 8px",fontSize:11,outline:"none",fontFamily:"inherit"}} />
                            <button onClick={(e)=>{e.stopPropagation();saveSubtitle(key);}}
                              style={{background:T.ok,color:T.paper,border:"none",borderRadius:4,padding:"3px 8px",fontSize:11,cursor:"pointer",fontWeight:700}}>✓</button>
                            <button onClick={(e)=>{e.stopPropagation();setEditingSubtitle(null);}}
                              style={{background:"none",border:"none",cursor:"pointer",color:T.inkMute,fontSize:12}}>✕</button>
                          </div>
                        ) : (
                          <div style={{fontSize:11,color: (displayConfig.subtitles?.[key] != null) ? T.teal : T.inkMute,marginTop:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",cursor:"pointer",display:"flex",alignItems:"center",gap:4}}
                            onClick={(e)=>{e.stopPropagation();setEditingSubtitle(key);setSubtitleInput(displayConfig.subtitles?.[key] ?? meta.subtitle ?? "");}}>
                            <span>{displayConfig.subtitles?.[key] ?? meta.subtitle ?? "Aucun sous-titre"}</span>
                            <span style={{fontSize:11,opacity:0.5}}>✏️</span>
                          </div>
                        )}
                      </div>

                      {/* Special badges */}
                      {meta.specialView && <span style={{fontSize:11,background:T.mint,color:T.teal,borderRadius:4,padding:"2px 6px",fontWeight:600}}>ODOO</span>}
                      {meta.restrictedTo && <span style={{fontSize:11,background:T.warnBg,color:T.warn,borderRadius:4,padding:"2px 6px",fontWeight:600}}>GROUPEMENT</span>}

                      {/* Default star */}
                      <button
                        onClick={(e) => { e.stopPropagation(); if (!isHidden) setDefaultTabFn(key); }}
                        title={isDefault ? "Onglet par défaut" : "Définir comme onglet par défaut"}
                        style={{background:"none",border:"none",cursor:isHidden?"default":"pointer",fontSize:18,padding:4,opacity:isHidden?0.2:1}}
                      >
                        {isDefault ? "⭐" : "☆"}
                      </button>

                      {/* Visibility toggle */}
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleTabVisibility(key); }}
                        title={isHidden ? "Afficher cet onglet" : "Masquer cet onglet"}
                        style={{background:isHidden?T.dangerBg:T.okBg,border:"none",cursor:"pointer",borderRadius:6,padding:"4px 8px",fontSize:13}}
                      >
                        {isHidden ? "👁️‍🗨️" : "👁️"}
                      </button>

                      {/* Move buttons */}
                      <div style={{display:"flex",flexDirection:"column",gap:1}}>
                        <button onClick={(e)=>{e.stopPropagation();if(idx>0)moveTab(idx,idx-1);}}
                          disabled={idx===0}
                          style={{background:T.surface2,border:"none",borderRadius:4,cursor:idx>0?"pointer":"default",padding:"1px 6px",fontSize:11,opacity:idx>0?1:0.3}}>▲</button>
                        <button onClick={(e)=>{e.stopPropagation();if(idx<orderedKeys.length-1)moveTab(idx,idx+1);}}
                          disabled={idx>=orderedKeys.length-1}
                          style={{background:T.surface2,border:"none",borderRadius:4,cursor:"pointer",padding:"1px 6px",fontSize:11,opacity:idx<orderedKeys.length-1?1:0.3}}>▼</button>
                      </div>

                      {/* Delete custom section */}
                      {isCustom && (
                        <button onClick={(e)=>{e.stopPropagation();removeCustomSection(key);}}
                          title="Supprimer cette section"
                          style={{background:T.dangerBg,border:"none",borderRadius:6,padding:"4px 8px",fontSize:11,cursor:"pointer",color:T.danger,fontWeight:700}}>🗑️</button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add new section button + form */}
              {!showNewSection ? (
                <button onClick={()=>setShowNewSection(true)}
                  style={{marginTop:12,width:"100%",padding:"12px",border:"2px dashed var(--ink-faint)",borderRadius:10,background:"transparent",
                    cursor:"pointer",fontSize:13,fontWeight:600,color:T.inkMute,display:"flex",alignItems:"center",justifyContent:"center",gap:8,transition:"all 0.15s"}}
                  onMouseEnter={e=>{e.currentTarget.style.borderColor=T.teal;e.currentTarget.style.color=T.teal}}
                  onMouseLeave={e=>{e.currentTarget.style.borderColor=T.inkFaint;e.currentTarget.style.color=T.inkMute}}>
                  ➕ Créer une nouvelle section
                </button>
              ) : (
                <div style={{marginTop:12,background:T.mint,border:"2px solid var(--teal)",borderRadius:12,padding:"16px 20px"}}>
                  <div style={{fontWeight:700,fontSize:13,color:T.teal,marginBottom:12}}>➕ Nouvelle section</div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
                    <div>
                      <label style={{fontSize:11,fontWeight:700,color:T.inkSoft,display:"block",marginBottom:4}}>Clé technique *</label>
                      <input value={newSection.key} onChange={e=>setNewSection(s=>({...s,key:e.target.value}))}
                        placeholder="ex: promo_ete" style={{width:"100%",border:"1px solid var(--line-field)",borderRadius:8,padding:"7px 10px",fontSize:12,outline:"none",boxSizing:"border-box"}} />
                    </div>
                    <div>
                      <label style={{fontSize:11,fontWeight:700,color:T.inkSoft,display:"block",marginBottom:4}}>Nom affiché *</label>
                      <input value={newSection.label} onChange={e=>setNewSection(s=>({...s,label:e.target.value}))}
                        placeholder="ex: Promo Été 2026" style={{width:"100%",border:"1px solid var(--line-field)",borderRadius:8,padding:"7px 10px",fontSize:12,outline:"none",boxSizing:"border-box"}} />
                    </div>
                    <div>
                      <label style={{fontSize:11,fontWeight:700,color:T.inkSoft,display:"block",marginBottom:4}}>Icône (emoji)</label>
                      <input value={newSection.icon} onChange={e=>setNewSection(s=>({...s,icon:e.target.value}))}
                        style={{width:"100%",border:"1px solid var(--line-field)",borderRadius:8,padding:"7px 10px",fontSize:16,outline:"none",boxSizing:"border-box",textAlign:"center"}} />
                    </div>
                    <div>
                      <label style={{fontSize:11,fontWeight:700,color:T.inkSoft,display:"block",marginBottom:4}}>Sous-titre</label>
                      <input value={newSection.subtitle} onChange={e=>setNewSection(s=>({...s,subtitle:e.target.value}))}
                        placeholder="Description courte..." style={{width:"100%",border:"1px solid var(--line-field)",borderRadius:8,padding:"7px 10px",fontSize:12,outline:"none",boxSizing:"border-box"}} />
                    </div>
                    <div>
                      <label style={{fontSize:11,fontWeight:700,color:T.inkSoft,display:"block",marginBottom:4}}>Couleur principale</label>
                      <div style={{display:"flex",gap:6,alignItems:"center"}}>
                        <input type="color" value={newSection.color} onChange={e=>setNewSection(s=>({...s,color:e.target.value}))} style={{width:32,height:32,border:"none",borderRadius:6,cursor:"pointer"}} />
                        <span style={{fontSize:11,color:T.inkMute,fontFamily:"monospace"}}>{newSection.color}</span>
                      </div>
                    </div>
                    <div>
                      <label style={{fontSize:11,fontWeight:700,color:T.inkSoft,display:"block",marginBottom:4}}>Couleur accent</label>
                      <div style={{display:"flex",gap:6,alignItems:"center"}}>
                        <input type="color" value={newSection.accent} onChange={e=>setNewSection(s=>({...s,accent:e.target.value}))} style={{width:32,height:32,border:"none",borderRadius:6,cursor:"pointer"}} />
                        <span style={{fontSize:11,color:T.inkMute,fontFamily:"monospace"}}>{newSection.accent}</span>
                      </div>
                    </div>
                  </div>
                  <div style={{display:"flex",gap:8,marginTop:14}}>
                    <button onClick={addCustomSection}
                      style={{background:T.petrol,color:T.paper,border:"none",borderRadius:8,padding:"8px 20px",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                      ✓ Créer la section
                    </button>
                    <button onClick={()=>setShowNewSection(false)}
                      style={{background:T.surface2,color:T.inkSoft,border:"none",borderRadius:8,padding:"8px 20px",fontSize:12,fontWeight:600,cursor:"pointer"}}>
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Onglet par défaut */}
            <div style={{background:T.surface,borderRadius:14,padding:"20px 24px",marginBottom:20,border:"1px solid var(--line)"}}>
              <div style={{fontWeight:700,fontSize:15,color:T.petrol,marginBottom:12}}>Onglet par défaut à l'ouverture</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
                {orderedKeys.filter(k => !hiddenTabs.has(k)).map(key => {
                  const meta = allMeta[key];
                  if (!meta) return null;
                  return (
                    <button key={key} onClick={() => setDefaultTabFn(key)}
                      style={{
                        display:"flex",alignItems:"center",gap:6,
                        padding:"8px 14px",borderRadius:8,fontSize:12,fontWeight:600,
                        cursor:"pointer",transition:"all 0.15s",
                        background: defaultTab===key ? meta.color : T.paper,
                        color: defaultTab===key ? "white" : T.inkSoft,
                        border: defaultTab===key ? `2px solid ${meta.accent}` : "1px solid var(--line)",
                      }}>
                      {meta.icon} {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Résumé */}
            <div style={{background:T.mint,borderRadius:14,padding:"16px 20px",border:"1px solid var(--mint-2)",fontSize:12,color:T.teal,lineHeight:1.6}}>
              <strong>Résumé :</strong> {(displayConfig.tabOrder||allSectionKeys).filter(k => !hiddenTabs.has(k)).length} onglets visibles sur {allSectionKeys.length} ·
              Onglet par défaut : <strong>{allMeta[defaultTab]?.icon} {allMeta[defaultTab]?.label}</strong> ·
              Les modifications sont sauvegardées automatiquement dans le navigateur.
            </div>
          </div>
  );
}
