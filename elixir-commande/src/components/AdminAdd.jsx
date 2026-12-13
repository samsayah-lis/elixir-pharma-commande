import React, { useState, useRef, useEffect } from "react";
import * as XLSX from "xlsx";
import { T, adm } from "../theme.js";

// atomes communs de l'admin (lot 10, src/theme.js) : libellé, champ, bouton principal pétrole
const LS=adm.label, IS=adm.input, PB=adm.btn;

const EMPTY_FORM = { name:"", cip:"", pv:"", pct:"", remise_eur:"", pn:"", section:"otc", hasPalier:false, palier:"", note:"" };

const fmt = (n) => n != null ? parseFloat(n).toFixed(2).replace(".", ",") + " €" : "—";

// Affiche un CIP avec bouton « copier » (identique à AdminPanel/AdminEdit)
function CipCopy({ cip }) {
  const [copied, setCopied] = useState(false);
  if (!cip) return <span style={{ fontFamily:"monospace", fontSize:11, color:T.inkMute }}>—</span>;
  const copy = () => { navigator.clipboard.writeText(cip).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); };
  return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:4 }}>
      <span style={{ fontFamily:"monospace", fontSize:11, color:T.inkMute }}>{cip}</span>
      <button onClick={copy} title="Copier CIP" style={{
        background: copied ? T.okBg : T.surface2, border:"none", borderRadius:4,
        padding:"1px 5px", cursor:"pointer", fontSize:11, color: copied ? T.ok : T.inkMute,
        fontWeight:700, lineHeight:"14px", transition:"all 0.2s"
      }}>{copied ? "✓" : "⎘"}</button>
    </span>
  );
}

// Bouton « copier le lien » : lien profond vers la fiche produit (?cip=…),
// collé au domaine courant (netlify ou expepharma).
function LinkCopy({ cip }) {
  const [copied, setCopied] = useState(false);
  if (!cip) return null;
  const link = `${window.location.origin}/?cip=${encodeURIComponent(cip)}`;
  const copy = () => { navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }); };
  return (
    <button onClick={copy} title={`Copier le lien produit :\n${link}`} style={{
      background: copied ? T.okBg : T.mint, border:"none", borderRadius:4,
      padding:"1px 6px", cursor:"pointer", fontSize:11, color: copied ? T.ok : T.teal,
      fontWeight:700, lineHeight:"14px", whiteSpace:"nowrap"
    }}>{copied ? "✓ Lien copié" : "🔗 Lien"}</button>
  );
}

export default function AdminAdd({ allSectionsList, adminFetch, flash, fetchProducts, products, medipimLookup, setMedipimLookup }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [catSearch, setCatSearch] = useState("");
  const [catResults, setCatResults] = useState([]);
  const [catSearching, setCatSearching] = useState(false);
  const catSearchRef = useRef(null);
  const [catPendingProduct, setCatPendingProduct] = useState(null);
  const [importSection, setImportSection] = useState("otc");
  const [importPreview, setImportPreview] = useState(null);
  const [importError, setImportError] = useState("");
  const [importCount, setImportCount] = useState(0);
  const fileInputRef = useRef(null);

  // Met à jour un champ du formulaire de saisie manuelle
  const handleField = (k, v) => setForm(f => ({ ...f, [k]: v }));

  // Désactive (soft-delete) un produit ajouté
  const handleDelete = async (cip) => {
    if (!window.confirm("Désactiver ce produit ?")) return;
    try {
      await adminFetch("/.netlify/functions/products-upsert", {
        method: "POST",
        body: JSON.stringify({ product: { cip, active: false }, action: "delete", author: "admin" }),
      });
      await fetchProducts();
      flash("🗑️ Produit désactivé");
    } catch (e) { alert("Erreur : " + e.message); }
  };

  // Auto-calcul prix remisé ↔ remise % ↔ remise € (identique au formulaire d'édition)
  useEffect(() => {
    const pv = parseFloat(form.pv);
    if (isNaN(pv) || pv === 0) return;
    const pct = parseFloat(form.pct);
    const eur = parseFloat(form.remise_eur);
    if (!isNaN(pct) && form._lastEdited !== "eur") {
      setForm(f => ({ ...f, remise_eur: (pv * pct / 100).toFixed(2), pn: (pv - pv * pct / 100).toFixed(2) }));
    } else if (!isNaN(eur) && form._lastEdited === "eur") {
      setForm(f => ({ ...f, pct: (eur / pv * 100).toFixed(2), pn: (pv - eur).toFixed(2) }));
    }
  }, [form.pv, form.pct, form.remise_eur]);

  const lookupMedipim = async (cip) => {
    if (!cip || cip.length < 7 || medipimLookup[cip]) return;
    setMedipimLookup(prev => ({ ...prev, [cip]: { loading: true } }));
    try {
      const res = await adminFetch(`/.netlify/functions/medipim-lookup?cip=${cip}`);
      if (res.ok) {
        const data = await res.json();
        setMedipimLookup(prev => ({ ...prev, [cip]: { ...data, loading: false } }));
        if (data.image_url && !form._medipim_image) {
          setForm(f => ({ ...f, _medipim_image: data.image_url }));
        }
      } else {
        setMedipimLookup(prev => ({ ...prev, [cip]: { loading: false, error: "Non trouvé" } }));
      }
    } catch (e) {
      setMedipimLookup(prev => ({ ...prev, [cip]: { loading: false, error: e.message } }));
    }
  };

  const searchCatalog = (q) => {
    setCatSearch(q);
    if (catSearchRef.current) clearTimeout(catSearchRef.current);
    if (q.length < 2) { setCatResults([]); return; }
    catSearchRef.current = setTimeout(async () => {
      setCatSearching(true);
      try {
        const res = await fetch(`/.netlify/functions/odoo-catalog?q=${encodeURIComponent(q)}&limit=8&sans_prix=1`);
        if (res.ok) { const data = await res.json(); setCatResults(data.products || []); }
      } catch {}
      setCatSearching(false);
    }, 300);
  };

  const selectFromCatalog = (p) => setCatPendingProduct(p);

  const confirmCatalogSection = (section) => {
    const p = catPendingProduct;
    if (!p) return;
    setForm(f => ({
      ...f, name: p.name || f.name, cip: p.cip || f.cip,
      pv: p.list_price ? String(p.list_price) : f.pv,
      pn: p.discounted_price ? String(p.discounted_price) : "",
      pct: p.discount_pct ? String(p.discount_pct) : "",
      remise_eur: p.list_price && p.discounted_price ? String(Math.round((p.list_price - p.discounted_price) * 100) / 100) : "",
      section,
    }));
    setCatSearch(""); setCatResults([]); setCatPendingProduct(null);
  };

  const handleAdd = async () => {
    if (!form.name.trim()) return alert("Le nom du produit est requis.");
    if (!form.pn) return alert("Le prix remisé est requis.");
    const product = {
      cip: form.cip.trim() || `admin_${Date.now()}`, name: form.name.trim(), section: form.section,
      pv: parseFloat(form.pv) || null, pct: parseFloat(form.pct) || null, pn: parseFloat(form.pn),
      colis: form.hasPalier ? parseInt(form.palier) || null : null,
      note: form.note.trim() || null, source: "admin", active: true,
    };
    try {
      const res = await adminFetch("/.netlify/functions/products-upsert", {
        method: "POST", body: JSON.stringify({ product, action: "create", author: "admin" }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      await fetchProducts();
      setForm(EMPTY_FORM);
      flash("✅ Produit ajouté !");
      if (form._medipim_image && product.cip) {
        try {
          await adminFetch("/.netlify/functions/product-upload-image", {
            method: "POST", body: JSON.stringify({ cip: product.cip, image_url: form._medipim_image }),
          });
        } catch {}
      }
    } catch (e) { alert("Erreur : " + e.message); }
  };

  const handleImportFile = (file) => {
    if (!file) return;
    setImportError(""); setImportPreview(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target.result, { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { defval: "" });
        const mapped = rows.map((r, i) => {
          const get = (...keys) => {
            for (const k of keys) {
              const found = Object.keys(r).find(rk => rk.toLowerCase().replace(/[^a-z0-9]/g,"").includes(k.toLowerCase().replace(/[^a-z0-9]/g,"")));
              if (found && r[found] !== "") return r[found];
            }
            return "";
          };
          const pv = parseFloat(String(get("prix","pv","catalogue","brut")).replace(",",".")) || null;
          const pctRaw = String(get("remise","pct","reduction","rabais")).replace(",",".").replace("%","").trim();
          const pct = parseFloat(pctRaw) || null;
          const pn = (pv != null && pct != null) ? parseFloat((pv * (1 - pct/100)).toFixed(2)) : null;
          const palier = parseInt(get("palier","colis","qte","min")) || null;
          return {
            _row: i+2, cip: String(get("cip","code","reference","ref")).trim() || null,
            name: String(get("nom","designation","name","produit","libelle")).trim(),
            pv, pct: pct ?? null, pn, palier,
            _valid: !!String(get("nom","designation","name","produit","libelle")).trim() && pn != null,
          };
        }).filter(r => r.name);
        if (mapped.length === 0) { setImportError("Aucun produit détecté."); return; }
        setImportPreview(mapped);
      } catch(err) { setImportError("Erreur de lecture : " + err.message); }
    };
    reader.readAsArrayBuffer(file);
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    const valid = importPreview.filter(r => r._valid);
    const newProducts = valid.map(r => ({
      id: Date.now() + Math.random(), section: importSection, name: r.name, cip: r.cip,
      pv: r.pv, pct: r.pct, pn: r.pn, palier: r.palier, colis: r.palier, note: null,
      addedAt: new Date().toLocaleDateString("fr-FR"),
    }));
    try {
      await Promise.all(newProducts.map(p =>
        adminFetch("/.netlify/functions/products-upsert", {
          method: "POST", body: JSON.stringify({ product: p, action: "create", author: "import" }),
        })
      ));
      await fetchProducts();
      setImportCount(valid.length);
      setImportPreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      flash(`✅ ${valid.length} produit(s) importé(s) dans ${allSectionsList.find(s=>s.key===importSection)?.label} !`);
    } catch(e) { alert("Erreur import : " + e.message); }
  };

  return (
          <>
            {/* ── EXCEL IMPORT ── */}
            <div style={{background:T.paper,border:"1px solid var(--line)",borderRadius:14,padding:"16px",marginBottom:24}}>
              <div style={{fontWeight:700,fontSize:13,color:T.petrol,marginBottom:14,display:"flex",alignItems:"center",gap:8}}>
                📥 Import depuis Excel
                <span style={{fontSize:11,fontWeight:400,color:T.inkMute,background:T.surface2,borderRadius:6,padding:"2px 8px"}}>CIP · Nom · Prix catalogue · Remise · Palier</span>
              </div>
              <div style={{display:"flex",gap:10,marginBottom:12}}>
                <div style={{flex:1}}>
                  <label style={{...LS,fontSize:11}}>Section de destination</label>
                  <select value={importSection} onChange={e=>setImportSection(e.target.value)} style={{...IS,fontSize:12,padding:"7px 10px"}}>
                    {allSectionsList.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </div>
                <div style={{flex:1}}>
                  <label style={{...LS,fontSize:11}}>Fichier Excel (.xlsx, .xls, .csv)</label>
                  <label style={{display:"flex",alignItems:"center",gap:8,background:T.surface,border:"1.5px dashed var(--line)",borderRadius:10,padding:"7px 12px",cursor:"pointer"}}>
                    <span style={{fontSize:16}}>📂</span>
                    <span style={{fontSize:12,color:T.inkSoft}}>Choisir un fichier</span>
                    <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={e=>handleImportFile(e.target.files[0])} style={{display:"none"}}/>
                  </label>
                </div>
              </div>

              {importError&&<div style={{background:T.dangerBg,border:"1px solid rgba(185,28,28,.28)",borderRadius:8,padding:"8px 12px",fontSize:12,color:T.danger,marginBottom:10}}>⚠️ {importError}</div>}

              {importPreview&&(
                <div>
                  <div style={{fontSize:12,color:T.inkSoft,marginBottom:8,fontWeight:600}}>
                    Aperçu : {importPreview.filter(r=>r._valid).length} valide(s) / {importPreview.length} ligne(s)
                    {importPreview.some(r=>!r._valid)&&<span style={{color:T.warn,marginLeft:6}}>— {importPreview.filter(r=>!r._valid).length} ignorée(s) (nom ou prix manquant)</span>}
                  </div>
                  <div style={{maxHeight:200,overflowY:"auto",border:"1px solid var(--line)",borderRadius:10,marginBottom:12}}>
                    <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
                      <thead>
                        <tr style={{background:T.paper,position:"sticky",top:0}}>
                          {["CIP","Désignation","Prix cat.","Remise","Prix net","Palier",""].map(h=>(
                            <th key={h} style={{padding:"6px 8px",textAlign:"left",fontWeight:700,color:T.inkSoft,borderBottom:"1px solid var(--line)"}}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {importPreview.map((r,i)=>(
                          <tr key={i} style={{background:r._valid?T.surface:T.dangerBg,borderBottom:"1px solid var(--line-soft)"}}>
                            <td style={{padding:"5px 8px"}}><CipCopy cip={r.cip||""}/></td>
                            <td style={{padding:"5px 8px",fontWeight:600,color:r._valid?T.petrol:T.danger}}>{r.name||<em>manquant</em>}</td>
                            <td style={{padding:"5px 8px",textAlign:"right"}}>{r.pv!=null?r.pv.toFixed(2)+" €":"—"}</td>
                            <td style={{padding:"5px 8px",textAlign:"right",color:T.violet}}>{r.pct||"—"}</td>
                            <td style={{padding:"5px 8px",textAlign:"right",fontWeight:700,color:r.pn!=null?T.ok:T.danger}}>{r.pn!=null?r.pn.toFixed(2)+" €":"—"}</td>
                            <td style={{padding:"5px 8px",textAlign:"right",color:T.inkMute}}>{r.palier||"—"}</td>
                            <td style={{padding:"5px 8px"}}>{r._valid?"✅":"⚠️"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div style={{display:"flex",gap:8}}>
                    <button onClick={confirmImport} style={{...PB,flex:2,padding:"9px",fontSize:13}}>
                      ✅ Importer {importPreview.filter(r=>r._valid).length} produit(s) → {allSectionsList.find(s=>s.key===importSection)?.label}
                    </button>
                    <button onClick={()=>{setImportPreview(null);if(fileInputRef.current)fileInputRef.current.value="";}} style={{flex:1,background:T.sand,border:"none",borderRadius:10,padding:"9px",cursor:"pointer",fontSize:12,fontWeight:700,color:T.inkSoft}}>
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ── Recherche dans le stock Odoo ── */}
            <div style={{background:T.surface,border:"1px solid var(--line)",borderRadius:14,padding:"16px 20px",marginBottom:24}}>
              <div style={{fontWeight:700,fontSize:13,color:T.petrol,marginBottom:10,display:"flex",alignItems:"center",gap:8}}>
                🔍 Rechercher dans le stock Odoo
                <span style={{fontSize:11,fontWeight:400,color:T.inkMute,background:T.surface2,borderRadius:6,padding:"2px 8px"}}>Pré-remplit le formulaire</span>
              </div>
              <div style={{position:"relative"}}>
                <input value={catSearch} onChange={e=>searchCatalog(e.target.value)}
                  placeholder="Tapez un nom ou un CIP (ex: DOLIPRANE, 3400930...)..."
                  style={{...IS,paddingLeft:36,fontSize:14}} />
                <span style={{position:"absolute",left:12,top:"50%",transform:"translateY(-50%)",fontSize:14,opacity:0.4}}>🔍</span>
                {catSearch && <button onClick={()=>{setCatSearch("");setCatResults([]);}}
                  style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",fontSize:16,color:T.inkFaint}}>✕</button>}
              </div>

              {catSearching && <div style={{fontSize:11,color:T.teal,marginTop:8}}>Recherche en cours...</div>}

              {catResults.length > 0 && !catPendingProduct && (
                <div style={{marginTop:10,border:"1px solid var(--line)",borderRadius:10,overflow:"hidden",maxHeight:320,overflowY:"auto"}}>
                  {catResults.map(p => (
                    <button key={p.cip} onClick={()=>selectFromCatalog(p)}
                      style={{display:"flex",alignItems:"center",gap:12,width:"100%",padding:"10px 14px",border:"none",borderBottom:"1px solid var(--line-soft)",
                        background:T.surface,cursor:"pointer",textAlign:"left",transition:"background 0.1s"}}
                      onMouseEnter={e=>e.currentTarget.style.background=T.surface2}
                      onMouseLeave={e=>e.currentTarget.style.background=T.surface}>
                      {/* Stock badge */}
                      <span style={{fontSize:11,fontWeight:700,borderRadius:4,padding:"2px 6px",
                        background:p.in_stock?T.okBg:T.dangerBg,color:p.in_stock?T.ok:T.danger}}>
                        {p.in_stock?"EN STOCK":"RUPTURE"}
                      </span>
                      {/* Info */}
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontWeight:600,fontSize:12,color:T.petrol,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{p.name}</div>
                        <div style={{fontSize:11,color:T.inkMute,fontFamily:"monospace"}}>CIP {p.cip}</div>
                      </div>
                      {/* Prix */}
                      <div style={{textAlign:"right",flexShrink:0}}>
                        {p.discounted_price && p.discount_pct > 0 ? (<>
                          <div style={{fontSize:11,color:T.inkMute,textDecoration:"line-through"}}>{parseFloat(p.list_price).toFixed(2)} €</div>
                          <div style={{fontSize:13,fontWeight:700,color:T.ok}}>{parseFloat(p.discounted_price).toFixed(2)} €</div>
                          <div style={{fontSize:11,color:T.ok,fontWeight:600}}>-{p.discount_pct}%</div>
                        </>) : (
                          <div style={{fontSize:13,fontWeight:700,color:T.petrol}}>{parseFloat(p.list_price).toFixed(2)} €</div>
                        )}
                      </div>
                      {/* Arrow */}
                      <span style={{color:T.inkFaint,fontSize:16}}>→</span>
                    </button>
                  ))}
                </div>
              )}

              {catSearch.length >= 2 && !catSearching && catResults.length === 0 && !catPendingProduct && (
                <div style={{fontSize:11,color:T.inkMute,marginTop:8}}>Aucun résultat. Vous pouvez saisir manuellement ci-dessous.</div>
              )}

              {/* Section picker after product selection */}
              {catPendingProduct && (
                <div style={{marginTop:12,background:T.mint,border:"2px solid var(--teal)",borderRadius:12,padding:"16px 20px",animation:"fadeIn 0.2s"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
                    <div>
                      <div style={{fontSize:11,color:T.teal,fontWeight:700,textTransform:"uppercase",letterSpacing:0.5}}>📌 Choisissez la section de destination</div>
                      <div style={{fontSize:14,fontWeight:700,color:T.petrol,marginTop:4}}>{catPendingProduct.name}</div>
                      <div style={{fontSize:11,color:T.inkMute,fontFamily:"monospace"}}>CIP {catPendingProduct.cip} · {catPendingProduct.list_price ? parseFloat(catPendingProduct.list_price).toFixed(2) + " €" : ""}</div>
                    </div>
                    <button onClick={()=>setCatPendingProduct(null)}
                      style={{background:T.surface2,border:"none",borderRadius:8,width:32,height:32,cursor:"pointer",fontSize:16,color:T.inkMute}}>✕</button>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill, minmax(180px, 1fr))",gap:8}}>
                    {allSectionsList.map(s => (
                      <button key={s.key} onClick={()=>confirmCatalogSection(s.key)}
                        style={{
                          display:"flex",alignItems:"center",gap:8,
                          padding:"10px 14px",borderRadius:10,fontSize:12,fontWeight:600,
                          cursor:"pointer",transition:"all 0.15s",textAlign:"left",
                          background: form.section === s.key ? T.mint : T.surface,
                          border: form.section === s.key ? "2px solid var(--teal)" : "1px solid var(--line)",
                          color:T.petrol,
                        }}
                        onMouseEnter={e=>{e.currentTarget.style.background=T.surface2;e.currentTarget.style.borderColor=T.mint2}}
                        onMouseLeave={e=>{e.currentTarget.style.background=form.section===s.key?T.mint:T.surface;e.currentTarget.style.borderColor=form.section===s.key?T.teal:T.line}}>
                        <span style={{fontSize:16}}>{s.label.split(" ")[0]}</span>
                        <span>{s.label.replace(/^[^\s]+\s/,"")}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* ── Séparateur ── */}
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:20}}>
              <div style={{flex:1,height:1,background:T.line}}/>
              <span style={{fontSize:11,color:T.inkMute,fontWeight:600}}>SAISIE MANUELLE</span>
              <div style={{flex:1,height:1,background:T.line}}/>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
              <div style={{gridColumn:"1 / -1"}}>
                <label style={LS}>Nom du produit *</label>
                <input value={form.name} onChange={e=>handleField("name",e.target.value)} placeholder="DOLIPRANE 500MG BTE 16" style={IS}/>
              </div>
              <div>
                <label style={LS}>Code CIP</label>
                <input value={form.cip}
                  onChange={e=>handleField("cip",e.target.value)}
                  onBlur={e=>{ if(e.target.value.length>=7) lookupMedipim(e.target.value); }}
                  placeholder="3400930000000" style={IS}/>
                {form.cip && medipimLookup[form.cip] && (() => {
                  const m = medipimLookup[form.cip];
                  if (m.loading) return <div style={{fontSize:11,color:T.teal,marginTop:4}}>🔍 Recherche Medipim...</div>;
                  if (m.error) return <div style={{fontSize:11,color:T.danger,marginTop:4}}>⚠️ Medipim : {m.error}</div>;
                  return (
                    <div style={{marginTop:8,padding:"10px 12px",background:T.mint,border:"1px solid var(--mint-2)",borderRadius:8,display:"flex",gap:10,alignItems:"center"}}>
                      {m.image_url && <img src={m.image_url} alt="" style={{width:48,height:48,objectFit:"contain",borderRadius:6,background:T.surface,border:"1px solid var(--line)"}}/>}
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontSize:11,fontWeight:700,color:T.teal}}>✅ Trouvé dans Medipim</div>
                        {m.brand && <div style={{fontSize:11,color:T.inkSoft}}>{m.brand}</div>}
                        {m.name && <div style={{fontSize:12,fontWeight:600,color:T.ink,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{m.name}</div>}
                      </div>
                      <button onClick={()=>{
                        if(m.name && !form.name) setForm(f=>({...f, name: m.name}));
                        if(m.image_url) setForm(f=>({...f, _medipim_image: m.image_url}));
                      }} style={{fontSize:11,background:T.teal,color:T.paper,border:"none",borderRadius:6,padding:"4px 10px",cursor:"pointer",whiteSpace:"nowrap",fontWeight:700}}>
                        ⬇️ Importer
                      </button>
                    </div>
                  );
                })()}
                {form._medipim_image && (
                  <div style={{marginTop:6,fontSize:11,color:T.ok}}>📸 Photo Medipim prête à être enregistrée</div>
                )}
              </div>
              <div>
                <label style={{...LS, color: T.teal, fontWeight: 700}}>📌 Section de destination *</label>
                <select value={form.section} onChange={e=>handleField("section",e.target.value)}
                  style={{...IS, borderColor: T.teal, borderWidth: 2, background: T.mint, fontWeight: 700}}>
                  {allSectionsList.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </div>
              <div>
                <label style={LS}>Prix de base (€)</label>
                <input type="number" step="0.01" value={form.pv} onChange={e=>handleField("pv",e.target.value)} placeholder="5.90" style={IS}/>
              </div>
              <div>
                <label style={LS}>Remise %</label>
                <input type="number" step="0.01" value={form.pct}
                  onChange={e=>setForm(f=>({...f, pct:e.target.value, _lastEdited:"pct"}))}
                  placeholder="20.00" style={IS}/>
              </div>
              <div>
                <label style={LS}>Remise €</label>
                <input type="number" step="0.01" value={form.remise_eur}
                  onChange={e=>setForm(f=>({...f, remise_eur:e.target.value, _lastEdited:"eur"}))}
                  placeholder="1.18" style={IS}/>
              </div>
              <div style={{gridColumn:"1 / -1"}}>
                <label style={LS}>Prix remisé (€) – calculé auto *</label>
                <div style={{display:"flex",gap:10,alignItems:"center"}}>
                  <input type="number" step="0.01" value={form.pn} onChange={e=>handleField("pn",e.target.value)} placeholder="4.72"
                    style={{...IS,flex:1,background:form.pv&&form.pct?T.okBg:T.surface,fontWeight:700,color:T.ok}}/>
                  {form.pv&&form.pct&&<span style={{fontSize:12,color:T.ok,fontWeight:600,whiteSpace:"nowrap"}}>= {form.pv} × {(1-parseFloat(form.pct)/100).toFixed(3)}</span>}
                </div>
              </div>
              <div style={{gridColumn:"1 / -1"}}>
                <label style={LS}>Palier / Colis minimum ?</label>
                <div style={{display:"flex",gap:10}}>
                  {[{v:false,l:"Non"},{v:true,l:"Oui"}].map(opt=>(
                    <button key={opt.l} onClick={()=>handleField("hasPalier",opt.v)} style={{
                      flex:1,padding:"9px",borderRadius:10,fontWeight:700,fontSize:13,cursor:"pointer",
                      border:form.hasPalier===opt.v?"2px solid var(--petrol)":"2px solid var(--line)",
                      background:form.hasPalier===opt.v?T.petrol:T.surface,
                      color:form.hasPalier===opt.v?T.paper:T.inkSoft,
                    }}>{opt.l}</button>
                  ))}
                </div>
              </div>
              {form.hasPalier&&<div style={{gridColumn:"1 / -1"}}>
                <label style={LS}>Quantité minimum</label>
                <input type="number" value={form.palier} onChange={e=>handleField("palier",e.target.value)} placeholder="ex: 24" style={IS}/>
              </div>}
              <div style={{gridColumn:"1 / -1"}}>
                <label style={LS}>Note (optionnel)</label>
                <input value={form.note} onChange={e=>handleField("note",e.target.value)} placeholder="Stock limité..." style={IS}/>
              </div>
            </div>
            <button onClick={handleAdd} style={{...PB,marginTop:20}}>➕ Ajouter ce produit</button>
            {products.length>0&&(
              <div style={{marginTop:24,borderTop:"1px solid var(--line-soft)",paddingTop:20}}>
                <div style={{fontWeight:700,fontSize:13,color:T.petrol,marginBottom:10}}>Produits ajoutés ({products.length})</div>
                {products.map(p=>(
                  <div key={p.id} style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",background:T.paper,borderRadius:10,padding:"10px 14px",marginBottom:8,border:"1px solid var(--line-soft)"}}>
                    <div>
                      <div style={{fontWeight:700,fontSize:13,color:T.petrol}}>{p.name}</div>
                      <div style={{fontSize:11,color:T.inkMute,marginTop:2}}>{allSectionsList.find(s=>s.key===p.section)?.label} · {fmt(p.pn)}{p.palier?` · ×${p.palier}`:""}{p.cip && <> · <CipCopy cip={p.cip}/> <LinkCopy cip={p.cip}/></>}</div>
                    </div>
                    <button onClick={()=>handleDelete(p.cip||p._key)} style={{background:"none",border:"none",cursor:"pointer",color:T.danger,fontSize:16}}>🗑</button>
                  </div>
                ))}
              </div>
            )}
          </>
  );
}
