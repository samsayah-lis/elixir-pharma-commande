import React, { useEffect, useRef, useState } from "react";
import { giftFor, giftGroupBasis } from "../gp-pricing.js";
import { previewGiftLines } from "../gp-display.js";
import { CadeauxOperation } from "./GroupOrders.jsx";
import { adm, T, ui } from "../theme.js";

// Ce module et l'outil photo ne sont chargés qu'à l'ouverture de l'éditeur admin.
export default function AdminGifts({ op, lines, setForm, call, adminFetch, disabled = false, onUploading = () => {} }) {
  const config = op.gifts || {}, products = config.products || [], tiers = config.tiers || [];
  const [message, setMessage] = useState(null), [uploading, setUploading] = useState(false), [previewQty, setPreviewQty] = useState(0);
  const alive = useRef(true), lock = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const change = fn => setForm(f => ({ ...f, gifts: fn({ min_refs: 0, repeat: false, products: [], tiers: [], ...f.gifts }) }));
  const setProduct = (id, patch) => change(g => ({ ...g, products: g.products.map(p => p.id === id ? { ...p, ...patch } : p) }));
  const lookup = async p => {
    setMessage(null);
    try {
      const x = (await call(null, { action: "lookup", cips: [p.cip] })).products?.[p.cip];
      if (!alive.current) return;
      if (!x) { setMessage("Article introuvable : vérifiez le CIP et renseignez ses informations."); return; }
      // Une réponse tardive ne doit pas relier la fiche d'un CIP remplacé entre-temps.
      change(g => ({ ...g, products: g.products.map(cur => cur.id !== p.id || cur.cip !== p.cip ? cur : { ...cur,
        name: cur.name || x.odoo_name || x.medipim?.name || "", odoo_product_id: x.odoo_product_id || null,
        vat_rate: x.vat_rate ?? x.medipim?.vat ?? cur.vat_rate, pvp_ttc: cur.pvp_ttc || x.medipim?.public_price || 0 }) }));
      setMessage(x.odoo_product_id ? "Fiche Odoo reliée." : "Fiche Odoo manquante : l'ouverture restera bloquée.");
    } catch (e) { if (alive.current) setMessage(e.message); }
  };
  const photo = async (id, event) => {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file || lock.current || disabled) return;
    lock.current = true; setUploading(true); onUploading(true);
    try {
      const { controlerFichier, preparerPhoto, envoyerEtVerifier } = await import("./photo-manuelle.js");
      const error = controlerFichier(file); if (error) throw new Error(error);
      setMessage("Préparation de la photo…");
      const prete = await preparerPhoto(file), t = Date.now();
      const result = await envoyerEtVerifier({ adminFetch, cle: `gp-cadeau-${t}-${crypto.randomUUID().slice(0, 8)}`, prete, t,
        etape: text => { if (alive.current) setMessage(text); } });
      if (!alive.current) return;
      if (!result.url) throw new Error(result.message || "Photo non vérifiée.");
      setProduct(id, { image_url: result.url }); setMessage("Photo prête. Enregistrez l'opération pour la publier.");
    } catch (e) { if (alive.current) setMessage(e.message); }
    finally { lock.current = false; onUploading(false); if (alive.current) setUploading(false); }
  };
  const field = (label, value, onChange, type = "text") => <label style={{ ...adm.label, minWidth: 0 }}>{label}<input aria-label={label} style={{ ...adm.input, width: "100%", boxSizing: "border-box" }} type={type} {...(type === "number" ? { min: 0, step: "any" } : {})} value={value ?? ""} onChange={e => onChange(e.target.value)} /></label>;
  const simulatedLines = previewGiftLines(lines);
  const previewLines = simulatedLines.filter(l => l.counts_total !== false);
  const billed = Object.fromEntries(previewLines.map((l, i) => [l.id, Math.floor(previewQty / (previewLines.length || 1)) + (i < previewQty % previewLines.length ? 1 : 0)]));
  const preview = giftFor(op, simulatedLines, billed);
  return <section style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.line}` }} aria-label="Cadeaux par paliers">
    <h3 style={{ margin: "0 0 12px", color: T.petrol, fontSize: 15 }}>Cadeaux par paliers</h3>
    {disabled && <p style={{ color: T.inkSoft, fontSize: 12 }}>Cadeaux figés : un bon laboratoire ou des devis existent, ou l'opération est verrouillée.</p>}
    <fieldset disabled={disabled || uploading} style={{ border: 0, margin: 0, padding: 0, minWidth: 0, opacity: disabled ? .65 : 1 }}>
      {products.map((p, i) => <div key={p.id} style={{ padding: 12, marginBottom: 10, border: `1px solid ${T.line}`, borderRadius: 12 }}>
        <b>Article offert {i + 1}</b>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,160px),1fr))", gap: 10, marginTop: 10 }}>
          {field("CIP du cadeau", p.cip, cip => setProduct(p.id, { cip, odoo_product_id: null, vat_rate: null }))}
          {field("Nom du cadeau", p.name, name => setProduct(p.id, { name }))}
          {field("Libellé court singulier", p.label, label => setProduct(p.id, { label }))}
          {field("Libellé court pluriel", p.label_plural, label_plural => setProduct(p.id, { label_plural }))}
          {field("Valeur HT", p.value, value => setProduct(p.id, { value }), "number")}
          {field("Prix conseillé TTC", p.pvp_ttc, pvp_ttc => setProduct(p.id, { pvp_ttc }), "number")}
          {field("TVA du cadeau (%)", p.vat_rate, vat_rate => setProduct(p.id, { vat_rate }), "number")}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8, alignItems: "center" }}>
          <button type="button" style={ui.btn("ligne")} onClick={() => lookup(p)}>Rechercher la fiche Odoo</button>
          <label style={{ ...ui.btn("ligne"), position: "relative", overflow: "hidden", opacity: disabled ? .6 : 1 }}>Ajouter une photo
            <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Ajouter une photo de ${p.name || `l'article ${i + 1}`}`} onChange={e => photo(p.id, e)} style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", cursor: "pointer" }} />
          </label>
          {p.image_url && <button type="button" style={ui.btn("ligne")} onClick={() => setProduct(p.id, { image_url: "" })}>Retirer la photo</button>}
          <button type="button" style={ui.btn("ligne")} onClick={() => change(g => ({ ...g, products: g.products.filter(x => x.id !== p.id), tiers: g.tiers.filter(t => t.gift_id !== p.id) }))}>Retirer l'article et ses paliers</button>
          <small>{p.odoo_product_id ? "✓ Fiche Odoo reliée" : "Fiche Odoo à relier avant ouverture"}</small>
        </div>
      </div>)}
      <button type="button" style={ui.btn("ligne")} onClick={() => change(g => ({ ...g, products: [...g.products, { id: crypto.randomUUID(), cip: "", name: "", label: "", label_plural: "", value: 0, pvp_ttc: 0, vat_rate: null, image_url: "" }] }))}>Ajouter un article offert</button>
      {tiers.map((t, i) => <div key={i} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "end", marginTop: 12 }}>
        {field(`Seuil du palier cadeau ${i + 1}`, t.min_qty, min_qty => change(g => ({ ...g, tiers: g.tiers.map((x, j) => i === j ? { ...x, min_qty } : x) })), "number")}
        <label style={adm.label}>Article du palier {i + 1}<select style={adm.input} aria-label={`Article du palier cadeau ${i + 1}`} value={t.gift_id} onChange={e => change(g => ({ ...g, tiers: g.tiers.map((x, j) => i === j ? { ...x, gift_id: e.target.value } : x) }))}>
          <option value="">Choisir un article</option>{products.map(p => <option key={p.id} value={p.id}>{p.name || p.cip || "Article à renseigner"}</option>)}
        </select></label>
        {field(`Quantité offerte au palier ${i + 1}`, t.qty, qty => change(g => ({ ...g, tiers: g.tiers.map((x, j) => i === j ? { ...x, qty } : x) })), "number")}
        <button type="button" style={ui.btn("ligne")} onClick={() => change(g => ({ ...g, tiers: g.tiers.filter((_, j) => i !== j) }))} aria-label={`Retirer le palier cadeau ${i + 1}`}>Retirer</button>
      </div>)}
      {products.length > 0 && <div style={{ marginTop: 12 }}><button type="button" style={ui.btn("ligne")} onClick={() => change(g => ({ ...g, tiers: [...g.tiers, { min_qty: Number(g.tiers.at(-1)?.min_qty || 0) + 50, gift_id: g.products[0].id, qty: 1 }] }))}>Ajouter un palier cadeau</button></div>}
      {(products.length > 0 || tiers.length > 0) && <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
        {field("Nombre minimal de références", config.min_refs ?? 0, min_refs => change(g => ({ ...g, min_refs })), "number")}
        <label><input type="checkbox" checked={!!config.repeat} onChange={e => change(g => ({ ...g, repeat: e.target.checked }))} /> Recommencer au-delà du dernier palier</label>
        <button type="button" style={ui.btn("ligne")} onClick={() => setForm(f => ({ ...f, gifts: {} }))}>Retirer les cadeaux</button>
      </div>}
    </fieldset>
    {message && <p role="status" style={{ color: T.inkSoft, fontSize: 13 }}>{message}</p>}
    {tiers.length > 0 && <div style={{ marginTop: 16 }}>
      <label style={adm.label}>Aperçu : unités éligibles<input type="number" min="0" step="1" value={previewQty} style={{ ...adm.input, maxWidth: 180 }} onChange={e => setPreviewQty(Math.max(0, Math.floor(Number(e.target.value) || 0)))} /></label>
      {!previewLines.length && <p>Ajoutez un produit éligible pour simuler les quantités.</p>}
      <CadeauxOperation op={op} state={preview} basis={giftGroupBasis(op, simulatedLines, billed)} ownBasis={giftGroupBasis(op, simulatedLines, billed)} share={{ gift: preview.gift, qty: preview.qty }} mine={preview.units} frozen={disabled} />
    </div>}
  </section>;
}
