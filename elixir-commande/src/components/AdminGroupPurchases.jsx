import { giftOffer, objectiveDuplicatesTotal, operationClosed, operationPhase } from "../gp-display.js";
import { lazy, Suspense, useState, useEffect, useCallback, useMemo, useRef } from "react";
import * as XLSX from "xlsx";
import { priceLine, ugLabel, packIssues, isElixir, ELIXIR_ID, ELIXIR_NAME, IMMEDIATE_SLOT, round2 } from "../gp-pricing.js";
import GroupOrders from "./GroupOrders.jsx";
import { analyzeFile } from "../gp-files.js";
import { CadeauxOperation, JaugeOperation, Objective } from "./GroupOrders.jsx";
import { T, R, tone, adm } from "../theme.js";

const GiftsEditor = lazy(() => import("./AdminGifts.jsx"));
const API = "/.netlify/functions/gp-admin";
// atomes communs de l'admin (lot 10, src/theme.js)
const LS = adm.label, IS = adm.input;
const CI = { ...IS, padding: "6px 8px", borderRadius: 8, fontSize: 12 };
const card = { background: T.surface, borderRadius: 14, padding: "18px 20px", border: "1px solid var(--line)", marginBottom: 16 };
const h3 = { fontSize: 13, fontWeight: 700, color: T.petrol, textTransform: "uppercase", letterSpacing: 0.3, margin: "0 0 12px" };
// boutons en pastille (lot 10) : principal pétrole à plat, « ok » vert foncé (7,7:1), danger en teinte, secondaire neutre
const btn = (kind = "sec") => ({ border: "none", borderRadius: R.pill, padding: "9px 16px", fontWeight: 700, fontSize: 13, cursor: "pointer", whiteSpace: "nowrap",
  ...(kind === "pri" ? { background: T.petrol, color: T.paper }
    : kind === "ok" ? { background: T.ok, color: T.paper } : kind === "danger" ? { background: T.dangerBg, color: T.danger } : { background: T.surface2, color: T.petrol }) });
const grid = (cols) => ({ display: "grid", gridTemplateColumns: cols, gap: 12, alignItems: "end" });

const eur = (n) => (Math.round((n || 0) * 100) / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const dfr = (d) => d ? new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—";
// statut → [libellé, ton] (lot 10 : tone(), mêmes tons que la liste des opérations côté pharmacie)
const STATUS = { brouillon: ["Brouillon", "neutral"], ouverte: ["Ouverte", "ok"], cloturee: ["Clôturée", "warn"], commandee: ["Commandée labo", "labo"], terminee: ["Terminée", "neutral"], annulee: ["Annulée", "danger"] };
const pastilleStatut = (ton) => { const t = tone(ton); return { fontSize: 11, fontWeight: 700, color: t.fg, background: t.bg, border: `1px solid ${t.border}`, borderRadius: 99, padding: "3px 10px" }; };
const LOCKED = ["commandee", "terminee", "annulee"];
const EMPTY_OP = { name: "", supplier_name: "", supplier_odoo_id: null, status: "brouillon", start_date: "", end_date: "", tier_mode: "collectif", _totalTiers: "", total_tiers: [], fee_pct: 2,
  centralizer_type: "elixir", centralizer_id: null, centralizer_name: null, objective_type: "aucun", objective_value: "", delivery_slots: [],
  rfa_pct: 0, coop_mode: "aucune", coop_amount: 0, coop_label: "", conditions_text: "", notes: "" };

// Nombres saisis à la française : « 1 234,50 € », « 7,5 % »
// Espaces admis seulement comme séparateurs de milliers (« 1 234,50 ») ; « 12 24 » est illisible
const toNum = (s) => {
  let t = String(s ?? "").trim().replace(/[€%]/g, "").trim();
  if (/^\d{1,3}([\s\u00a0\u202f]\d{3})+([.,]\d+)?$/.test(t)) t = t.replace(/[\s\u00a0\u202f]/g, "");
  if (!/^-?\d+([.,]\d+)?$/.test(t)) return NaN;
  return parseFloat(t.replace(",", "."));
};
const fr = (n) => String(n).replace(".", ",");
// Paliers de remise : « 10:5 ; 50:7,5 ». Séparateur « ; » ou retour à la ligne ; une virgule
// sépare aussi deux paliers quand elle est suivie d'un seuil (« 10:5, 50:8 »), sinon c'est une décimale.
const tierParts = (s) => String(s || "").split(/\s*(?:;|\n|,(?=\s*\d+\s*[:=→]))\s*/).map(p => p.trim()).filter(Boolean);
const parseTiers = (s) => tierParts(s).map(p => { const parts = p.split(/[:=→]/); return parts.length === 2 ? { min_qty: toNum(parts[0]), pct: toNum(parts[1]) } : { min_qty: NaN, pct: NaN }; })
  .filter(t => t.min_qty > 0 && t.pct > 0 && t.pct < 100).sort((a, b) => a.min_qty - b.min_qty);
const ugParts = (s) => String(s || "").split(/\s*[;,\n]\s*/).map(p => p.trim()).filter(Boolean);
const parseUg = (s) => ugParts(s).map(p => { const parts = p.split("+"); return parts.length === 2 ? { min_qty: toNum(parts[0]), free_qty: toNum(parts[1]) } : { min_qty: NaN, free_qty: NaN }; })
  .filter(t => t.min_qty > 0 && t.free_qty > 0).sort((a, b) => a.min_qty - b.min_qty);
const tiersToText = (t) => (t || []).map(x => `${x.min_qty}:${fr(x.pct)}`).join(" ; ");
const ugToText = (t) => (t || []).map(x => `${x.min_qty}+${x.free_qty}`).join(", ");
const withText = (l) => ({ ...l, price_gross: l.price_gross === "" || l.price_gross == null ? "" : fr(l.price_gross), _tiers: tiersToText(l.discount_tiers), _ug: ugToText(l.ug_tiers),
  pack_size: l.pack_size == null ? "" : String(l.pack_size), pack_rule: l.pack_rule || "aucune",
  _extra: (Array.isArray(l.extra_discounts) ? l.extra_discounts : []).slice(0, 2).map(d => ({ mode: d.mode || "aucune", pct: d.pct ?? "", combine: d.combine === "additionnelle" ? "additionnelle" : "cascade", _tiers: tiersToText(d.tiers) })) });
// remises 2 et 3 : texte d'édition → valeurs enregistrées
const extraToSave = (x) => (x || []).filter(d => d.mode !== "aucune").map(d => ({ mode: d.mode, pct: d.mode === "unitaire" ? (toNum(d.pct) || 0) : 0,
  tiers: d.mode === "paliers" ? parseTiers(d._tiers) : [], combine: d.combine === "additionnelle" ? "additionnelle" : "cascade" }));
// remise totale pour une quantité donnée (aperçu)
const previewDiscount = (l, q, totalTiers) => priceLine({ total_tiers: totalTiers }, { discount_mode: l.discount_mode, discount_pct: toNum(l.discount_pct) || 0, discount_tiers: parseTiers(l._tiers), extra_discounts: extraToSave(l._extra) }, q, q, q).invoicePct;
// Colisage saisi : entier ≥ 1, ou vide
const packNum = (v) => { const t = String(v ?? "").trim(); return t === "" ? null : /^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= 100000 ? Number(t) : NaN; };
const packBad = (l) => { const n = packNum(l.pack_size); return Number.isNaN(n) ? "colisage illisible (nombre entier d'unités, 100 000 au plus)" : l.pack_rule !== "aucune" && !(n >= 2) ? "colisage de 2 unités ou plus requis pour cette règle" : ""; };
const okPack = (n) => n >= 1 && n <= 100000;   // colisage relevé par l'IA dans une offre
const okDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d ?? "")) && !isNaN(Date.parse(d + "T00:00:00Z"));
const newSlotId = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 8);

export default function AdminGroupPurchases({ adminFetch, flash, onDirtyChange }) {
  const [view, setView] = useState("list");       // list | edit | access
  const [ops, setOps] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [form, setForm] = useState(EMPTY_OP);
  const [lines, setLines] = useState([]);
  const [parts, setParts] = useState([]);
  const [detail, setDetail] = useState(null);     // réponse « get » : suivi, stock, déclenchements
  const [snapshot, setSnapshot] = useState("");   // état chargé, pour détecter les modifications non enregistrées
  const [access, setAccess] = useState([]);
  const [busy, setBusy] = useState("");
  const [giftUploading, setGiftUploading] = useState(false);
  const [notice, setNotice] = useState(null);     // fiches produits créées / à compléter
  const [prodJob, setProdJob] = useState(null);   // création des fiches Odoo en arrière-plan { id, status, done, total }

  const call = useCallback(async (qs, body) => {
    const r = await adminFetch(body ? API : `${API}?${qs}`, body ? { method: "POST", body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || `Erreur ${r.status}`), { data: j, status: r.status });
    return j;
  }, [adminFetch]);

  const state = JSON.stringify({ form, lines, parts });
  const [entryDirty, setEntryDirty] = useState(false);   // quantités saisies dans « Saisir une commande », pas encore enregistrées
  const [entryFor, setEntryFor] = useState(null);        // { id, n } : participante à ouvrir dans « Saisir une commande »
  const dirty = giftUploading || view === "edit" && ((snapshot !== "" && state !== snapshot) || entryDirty);
  const discard = () => !dirty || window.confirm("Des modifications ne sont pas enregistrées. Les abandonner ?");
  useEffect(() => {
    onDirtyChange?.(dirty);
    if (!dirty) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const loadList = useCallback(async () => {
    setLoading(true); setErr("");
    try { setOps((await call("action=list")).operations || []); }
    catch (e) { setErr(/gp_operations|pharmacy_id/.test(e.message) ? "Les tables des commandes groupées ne sont pas à jour : exécutez les scripts SQL du dossier sql/ dans Supabase." : e.message); }
    setLoading(false);
  }, [call]);
  const loadAccess = useCallback(async () => { try { setAccess((await call("action=access")).access || []); } catch (e) { setErr(e.message); } }, [call]);
  useEffect(() => { loadList(); loadAccess(); }, [loadList, loadAccess]);

  const open = async (id) => {
    setBusy("load"); setErr("");
    try {
      const d = await call(`action=get&id=${id}`);
      const f = { ...EMPTY_OP, ...d.op, _totalTiers: tiersToText(d.op.total_tiers) }, ls = d.lines.map(withText), ps = d.participants;
      setDetail(d); setForm(f); setLines(ls); setParts(ps); setSnapshot(JSON.stringify({ form: f, lines: ls, parts: ps })); setView("edit");
      call(`action=products_status&id=${id}`).then(j => { if (j.status === "en_cours") setProdJob(x => x?.id === id ? x : { ...j, id }); }).catch(() => {});
    } catch (e) { setErr(e.message); }
    setBusy("");
  };
  const create = () => { setDetail(null); setForm({ ...EMPTY_OP }); setLines([]); setParts([]); setSnapshot(JSON.stringify({ form: EMPTY_OP, lines: [], parts: [] })); setView("edit"); };
  const reload = () => form.id && open(form.id);
  // Suivi rafraîchi sans toucher à la saisie en cours (statut et bon labo seulement)
  const formIdRef = useRef(form.id);
  formIdRef.current = form.id;
  const refreshDetail = useCallback(async (id) => {
    try {
      const d = await call(`action=get&id=${id}`);
      if (formIdRef.current !== id) return;
      const meta = { status: d.op.status, po_odoo_id: d.op.po_odoo_id, po_created_at: d.op.po_created_at, updated_at: d.op.updated_at };
      setDetail(d); setForm(f => ({ ...f, ...meta }));
      setSnapshot(s => { try { const o = JSON.parse(s); o.form = { ...o.form, ...meta }; return JSON.stringify(o); } catch { return s; } });
    } catch { /* l'écran garde l'état précédent */ }
  }, [call]);
  // Fiches créées en arrière-plan : on relie les produits sans toucher au reste de la saisie
  const mergeProducts = useCallback(async (id) => {
    try {
      const d = await call(`action=get&id=${id}`);
      if (formIdRef.current !== id) return;
      const byId = Object.fromEntries(d.lines.filter(l => l.odoo_product_id).map(l => [l.id, l]));
      const fix = (ls) => ls.map(l => !l.odoo_product_id && byId[l.id]?.cip === l.cip ? { ...l, odoo_product_id: byId[l.id].odoo_product_id } : l);
      setDetail(d); setLines(fix);
      setSnapshot(s => { try { const o = JSON.parse(s); o.lines = fix(o.lines); return JSON.stringify(o); } catch { return s; } });
    } catch { /* bouton « Recharger » en secours */ }
  }, [call]);
  const jobId = prodJob?.status === "en_cours" ? prodJob.id : null;
  useEffect(() => {
    if (!jobId) return;
    let stop = false, timer = null, fails = 0;
    const tick = async () => {
      if (stop) return;
      try {
        const j = await call(`action=products_status&id=${jobId}`);
        fails = 0;
        if (stop) return;
        if (j.status === "en_cours") { setProdJob({ ...j, id: jobId }); timer = setTimeout(tick, 3000); return; }
        setProdJob(null);
        if (j.status === "termine" || j.status === "erreur") {
          await mergeProducts(jobId);
          const msgs = [...(j.created || []).map(x => `✅ Fiche Odoo créée : ${x.name} (${x.cip})`),
            ...(j.linked || []).map(x => `🔗 Fiche Odoo existante reliée : ${x.name} (${x.cip})`), ...(j.warnings || []).map(w => `⚠️ ${w}`),
            ...(j.status === "erreur" ? [`❌ ${j.error || "Création des fiches interrompue"}`] : [])];
          if (msgs.length) setNotice(n => [...(n || []), ...msgs]);
        }
      } catch { if (++fails < 10 && !stop) timer = setTimeout(tick, 5000); else setProdJob(null); }
    };
    timer = setTimeout(tick, 2000);
    return () => { stop = true; clearTimeout(timer); };
  }, [jobId, call, mergeProducts]);

  const save = async (force = false, confirmedDetails = null) => {
    if (giftUploading) { setErr("Patientez pendant l’envoi de la photo du cadeau."); return; }
    setErr("");
    // Contrôles avant envoi : aucune saisie illisible ne doit devenir 0 en silence
    const problems = [];
    const totalTiers = parseTiers(form._totalTiers);
    if (totalTiers.length !== tierParts(form._totalTiers).length || totalTiers.some(t => !Number.isInteger(t.min_qty))) problems.push("paliers sur le total illisibles (seuil entier positif, remise entre 0 et 100 %, format 50:5 ; 100:8)");
    if (totalTiers.some((t, i) => i && t.min_qty === totalTiers[i - 1].min_qty)) problems.push("paliers sur le total : seuil en double");
    if (totalTiers.some((t, i) => i && t.pct < totalTiers[i - 1].pct)) problems.push("paliers sur le total : la remise ne peut pas baisser");
    const numField = (v, label, max) => { if (String(v ?? "").trim() === "") return; const n = toNum(v); if (!(n >= 0) || (max && n >= max)) problems.push(`${label} illisible (« ${v} »)`); };
    numField(form.fee_pct, "frais de traitement", 100); numField(form.rfa_pct, "remise de fin d'année", 100);
    numField(form.coop_amount, "montant de coopération"); numField(form.objective_value, "objectif");
    for (const [v, label] of [[form.coop_amount, "montant de coopération"], [form.objective_value, "objectif"], ...tierParts(form._totalTiers).map(t => [t.split(/[:=→]/)[0].trim(), "seuil du palier sur le total"])])
      if (/^\d{1,3}(\.\d{3})+$/.test(String(v ?? "").trim())) problems.push(`${label} « ${v} » : écrivez ${String(v).replace(/\./g, "")} (le point n'est pas un séparateur de milliers)`);
    for (const l of lines) {
      const label = l.name || l.cip || "produit";
      if (String(l.price_gross ?? "").trim() !== "" && !(toNum(l.price_gross) >= 0)) problems.push(`prix illisible pour « ${label} »`);
      if (l.discount_mode === "paliers" && parseTiers(l._tiers).length !== tierParts(l._tiers).length) problems.push(`palier de remise illisible pour « ${label} » (format 10:5 ; 50:7,5)`);
      if (l.discount_mode === "unitaire" && !(toNum(l.discount_pct) >= 0 && toNum(l.discount_pct) < 100)) problems.push(`remise illisible pour « ${label} »`);
      if (parseUg(l._ug).length !== ugParts(l._ug).length) problems.push(`UG illisibles pour « ${label} » (format 12+2)`);
      if (packBad(l)) problems.push(`${packBad(l)} pour « ${label} »`);
      (l._extra || []).forEach((d, k) => {
        if (d.mode === "unitaire" && !(toNum(d.pct) >= 0 && toNum(d.pct) < 100)) problems.push(`remise ${k + 2} illisible pour « ${label} »`);
        if (d.mode === "paliers" && (!tierParts(d._tiers).length || parseTiers(d._tiers).length !== tierParts(d._tiers).length)) problems.push(`paliers de la remise ${k + 2} illisibles pour « ${label} »`);
      });
    }
    if (problems.length) { setErr(`À corriger avant d'enregistrer : ${problems.join(" ; ")}`); return; }
    setBusy("save");
    try {
      const r = await call(null, { action: "save", force, confirmed_details: confirmedDetails,
        operation: { ...form, total_tiers: totalTiers, objective_value: form.objective_value === "" ? null : toNum(form.objective_value), fee_pct: toNum(form.fee_pct), rfa_pct: toNum(form.rfa_pct) || 0, coop_amount: toNum(form.coop_amount) || 0 },
        lines: lines.map(l => ({ ...l, price_gross: String(l.price_gross ?? "").trim() === "" ? 0 : toNum(l.price_gross), discount_pct: toNum(l.discount_pct) || 0,
          weight: toNum(l.weight) || 1, vat_rate: String(l.vat_rate ?? "").trim() === "" ? null : toNum(l.vat_rate),
          discount_tiers: parseTiers(l._tiers), ug_tiers: parseUg(l._ug), extra_discounts: extraToSave(l._extra), pack_size: packNum(l.pack_size), pack_rule: l.pack_rule || "aucune" })),
        participants: parts.map(p => ({ id: p.pharmacy_id, name: p.pharmacy_name, email: p.email, cip: p.pharmacy_cip, fee_pct: p.fee_pct === "" || p.fee_pct == null ? null : toNum(p.fee_pct) })),
        loaded_updated_at: form.updated_at || null, loaded_line_ids: (detail?.lines || []).map(l => l.id) });
      setForm(x => ({ ...x, id: r.id || r.operation?.id, updated_at: r.operation?.updated_at || x.updated_at }));   // pas de doublon si le rechargement échoue
      const opId = r.id || r.operation?.id;
      flash?.(r.locked ? "✅ Notes enregistrées" : `✅ Opération enregistrée${r.products_pending ? ` — création de ${r.products_pending} fiche(s) produit dans Odoo en cours` : ""}`);
      const notes = [...(r.product_warnings || []).map(w => `⚠️ ${w}`), ...(r.products_job?.error ? [`❌ ${r.products_job.error}`] : []),
        ...(r.pack_warnings?.length ? ["📦 Commandes déjà passées hors colisage (la pharmacie devra les corriger avant de modifier sa commande) :", ...r.pack_warnings.map(w => `• ${w}`)] : [])];
      setNotice(notes.length ? notes : null);
      if (r.products_pending && !r.products_job?.error) setProdJob({ id: opId, status: "en_cours", done: 0, total: r.products_pending });
      setBusy("");
      await open(opId); loadList(); loadAccess();
      return;
    } catch (e) {
      setBusy("");
      if (e.data?.code === "confirm") {
        if (window.confirm(`${e.message} :\n\n• ${(e.data.details || []).join("\n• ")}\n\nCes quantités seront supprimées (les pharmacies concernées ne sont pas prévenues automatiquement). Confirmer ?`)) return save(true, JSON.stringify(e.data.details || []));
        return;
      }
      setErr(e.data?.code === "stale" ? `${e.message} (vos modifications ne sont pas enregistrées : notez-les, puis cliquez sur « Recharger »)` : e.message);
    }
  };

  const setStatus = async (status, confirmText) => {
    if (dirty) { setErr("Enregistrez d'abord vos modifications (ou rechargez l'opération)."); return; }
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy("status"); setErr("");
    try { await call(null, { action: "status", id: form.id, status }); await open(form.id); loadList(); }
    catch (e) { setErr(e.message); }
    setBusy("");
  };

  const remove = async () => {
    if (!window.confirm(`Supprimer définitivement l'opération « ${form.name} » ?`)) return;
    try { await call(null, { action: "delete", id: form.id }); setView("list"); setSnapshot(""); loadList(); } catch (e) { setErr(e.message); }
  };

  if (view === "access") return <AccessView access={access} setAccess={setAccess} call={call} back={() => setView("list")} err={err} setErr={setErr} />;

  if (view === "list") return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, color: T.petrol }}>🤝 Commandes groupées</div>
          <div style={{ fontSize: 13, color: T.inkMute }}>{access.length} pharmacie(s) autorisée(s) à voir l'onglet</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={btn()} onClick={() => setView("access")}>🏥 Pharmacies autorisées</button>
          <button style={btn("pri")} onClick={create}>＋ Nouvelle opération</button>
        </div>
      </div>
      {err && <Err text={err} />}
      {loading && <div style={card}>Chargement…</div>}
      {!loading && !ops.length && !err && <div style={card}>Aucune opération pour le moment.</div>}
      {ops.map(o => {
        const [label, ton] = STATUS[o.status] || [o.status, "neutral"];
        return (
          <div key={o.id} role="button" tabIndex={0} onClick={() => open(o.id)} onKeyDown={e => e.key === "Enter" && open(o.id)} style={{ ...card, cursor: "pointer", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", marginBottom: 10 }}>
            <div>
              <div style={{ fontWeight: 700, color: T.petrol }}>{o.name}</div>
              <div style={{ fontSize: 12, color: T.inkMute }}>{o.supplier_name || "Fournisseur ?"} · du {dfr(o.start_date)} au {dfr(o.end_date)} · {o.participants_count} participant(s) · {o.orders_count} commande(s)</div>
              {o.pending_slots?.length > 0 && <div style={{ fontSize: 12, color: T.warn, fontWeight: 700, marginTop: 2 }}>⏰ {o.pending_slots.length} livraison(s) avec des devis à créer</div>}
            </div>
            <span style={pastilleStatut(ton)}>{label}</span>
          </div>
        );
      })}
      {busy === "load" && <div style={card}>Ouverture…</div>}
    </div>
  );

  // ── Édition d'une opération ──
  const locked = LOCKED.includes(form.status);
  const f = (k) => (e) => setForm(x => ({ ...x, [k]: e.target.value }));
  const [stLabel, stTon] = STATUS[form.status] || [form.status, "neutral"];
  const hasTriggers = (detail?.triggers || []).length > 0;
  const giftsFrozen = locked || !!form.po_odoo_id || !!form.po_created_at || hasTriggers;
  const giftsAllocated = giftsFrozen && !!detail?.op.gifts?.tiers?.length;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button style={btn()} onClick={() => { if (discard()) { setView("list"); setSnapshot(""); loadList(); } }}>← Opérations</button>
          <div style={{ fontSize: 20, fontWeight: 700, color: T.petrol }}>{form.name || "Nouvelle opération"}</div>
          <span style={pastilleStatut(stTon)}>{stLabel}</span>
          {dirty && <span style={{ fontSize: 12, fontWeight: 700, color: T.warn }}>● modifications non enregistrées</span>}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {form.id && <button style={btn()} disabled={!!busy} onClick={() => discard() && reload()}>↻ Recharger</button>}
          {form.id && form.status === "brouillon" && <button style={btn("ok")} disabled={!!busy} onClick={() => setStatus("ouverte", "Ouvrir l'opération aux pharmacies participantes ?")}>▶ Ouvrir aux commandes</button>}
          {form.status === "ouverte" && <button style={btn()} disabled={!!busy} onClick={() => setStatus("cloturee", "Clôturer l'opération ? Les pharmacies ne pourront plus modifier leur commande.")}>⏹ Clôturer</button>}
          {form.status === "cloturee" && !form.po_odoo_id && !form.po_created_at && !hasTriggers && <button style={btn()} disabled={!!busy} onClick={() => setStatus("ouverte", "Rouvrir l'opération aux commandes ?")}>↺ Rouvrir</button>}
          {form.status === "commandee" && <button style={btn()} disabled={!!busy} onClick={() => setStatus("terminee", "Marquer l'opération comme terminée ?")}>✓ Terminée</button>}
          <button style={btn("pri")} disabled={!!busy} onClick={() => save(false)}>{busy === "save" ? "Enregistrement…" : "💾 Enregistrer"}</button>
        </div>
      </div>
      {err && <Err text={err} />}
      {prodJob && prodJob.id === form.id && <div style={{ ...card, background: T.mint, borderColor: T.mint2, fontSize: 13 }}>
        ⏳ Création des fiches produits dans Odoo : <b>{prodJob.done || 0} / {prodJob.total || "…"}</b> (environ 10 secondes par fiche). Vous pouvez continuer à travailler ; l'opération ne pourra être ouverte aux commandes qu'une fois toutes les fiches créées.
      </div>}
      {notice && <div style={{ ...card, background: T.okBg, borderColor: tone("ok").border, fontSize: 13 }}>{notice.map((t, i) => <div key={i}>{t}</div>)}<button type="button" style={{ ...btn(), marginTop: 8, padding: "5px 10px" }} onClick={() => setNotice(null)}>OK</button></div>}
      {locked && <div style={{ ...card, background: T.paper, fontSize: 13, color: T.inkSoft }}>Opération {stLabel.toLowerCase()} : seules les notes et les conditions affichées restent modifiables.</div>}

      {!locked && <OfferImport adminFetch={adminFetch} form={form} setForm={setForm} setLines={setLines} lines={lines} />}

      <fieldset disabled={locked} style={{ border: "none", padding: 0, margin: 0, minWidth: 0 }}>
        <div style={card}>
          <div style={h3}>Opération</div>
          <div style={grid("2fr 2fr 1fr 1fr")}>
            <div><label style={LS}>Nom *</label><input style={IS} aria-label="Nom de l'opération" value={form.name} onChange={f("name")} placeholder="ex. Opération hiver Pfizer" /></div>
            <SupplierPicker call={call} form={form} setForm={setForm} />
            <div><label style={LS}>Début</label><input type="date" style={IS} aria-label="Date de début" value={form.start_date || ""} onChange={f("start_date")} /></div>
            <div><label style={LS}>Fin (clôture) *</label><input type="date" style={IS} aria-label="Date de fin (clôture)" value={form.end_date || ""} onChange={f("end_date")} /></div>
          </div>
          <div style={{ marginTop: 12 }}>
            <label style={LS} htmlFor="gp-total-tiers">Remise sur le total, toutes références confondues</label>
            <input id="gp-total-tiers" style={IS} value={form._totalTiers} onChange={f("_totalTiers")} placeholder="50:5 ; 100:8 ; 200:10" aria-describedby="gp-total-help" />
            <div id="gp-total-help" style={{ fontSize: 12, color: T.inkSoft, marginTop: 5 }}>S'ajoute aux remises par produit. Laisser vide si les paliers se comptent par produit.</div>
            <div style={{ fontSize: 12, marginTop: 5 }}>{parseTiers(form._totalTiers).map(t => `Dès ${t.min_qty.toLocaleString("fr-FR")} unités : −${fr(t.pct)} %`).join(" · ")}</div>
          </div>
          <Suspense fallback={<p>Chargement des cadeaux…</p>}><GiftsEditor key={form.id || "new"} op={form} lines={lines} setForm={setForm} call={call} adminFetch={adminFetch} disabled={giftsFrozen} onUploading={setGiftUploading} /></Suspense>
          <div style={{ ...grid("1fr 1fr 1fr 1fr"), marginTop: 12 }}>
            <div><label style={LS}>Paliers calculés sur</label>
              <select style={IS} aria-label="Paliers calculés sur" disabled={giftsAllocated} value={form.tier_mode} onChange={f("tier_mode")}><option value="collectif">le total du groupe</option><option value="individuel">chaque pharmacie</option></select></div>
            <div><label style={LS}>Frais de traitement (%)</label><input inputMode="decimal" style={IS} aria-label="Frais de traitement en pourcentage" value={form.fee_pct} onChange={f("fee_pct")} /></div>
            <div><label style={LS}>Centralisation des achats</label>
              <select style={IS} aria-label="Centralisation des achats" value={form.centralizer_type} onChange={f("centralizer_type")}><option value="elixir">Elixir Pharma</option><option value="pharmacie">Une pharmacie</option></select></div>
            {form.centralizer_type === "pharmacie" ? (
              <div><label style={LS}>Pharmacie centralisatrice</label>
                <select style={IS} value={form.centralizer_id || ""} onChange={e => { const p = parts.find(x => x.pharmacy_id === e.target.value); setForm(x => ({ ...x, centralizer_id: e.target.value || null, centralizer_name: p?.pharmacy_name || null })); }}>
                  <option value="">— choisir parmi les participantes —</option>
                  {parts.filter(p => !isElixir(p.pharmacy_id)).map(p => <option key={p.pharmacy_id} value={p.pharmacy_id}>{p.pharmacy_name}</option>)}
                </select></div>
            ) : <div />}
          </div>
          <div style={{ ...grid("1fr 1fr 1fr 1fr"), marginTop: 12 }}>
            <div><label style={LS}>Objectif</label>
              <select style={IS} aria-label="Type d'objectif" value={form.objective_type} onChange={f("objective_type")}>
                <option value="aucun">Aucun</option><option value="unites">Unités (produits ×2 comptés double)</option><option value="montant_brut">Montant brut HT</option><option value="montant_net">Montant remisé HT</option>
              </select></div>
            <div><label style={LS}>{form.objective_type === "unites" ? "Unités à atteindre" : "Montant à atteindre (€)"}</label><input inputMode="decimal" style={IS} disabled={form.objective_type === "aucun"} aria-label="Valeur de l'objectif" value={form.objective_value ?? ""} onChange={f("objective_value")} /></div>
            <div><label style={LS}>Remise de fin d'année (%)</label><input inputMode="decimal" style={IS} aria-label="Remise de fin d'année en pourcentage" value={form.rfa_pct} onChange={f("rfa_pct")} /></div>
            <div />
          </div>
          <div style={{ ...grid("1fr 1fr 2fr"), marginTop: 12 }}>
            <div><label style={LS}>Coopération commerciale</label>
              <select style={IS} aria-label="Coopération commerciale" value={form.coop_mode} onChange={f("coop_mode")}><option value="aucune">Aucune</option><option value="par_pharmacie">Montant par pharmacie</option><option value="total">Montant global (prorata)</option></select></div>
            <div><label style={LS}>Montant (€)</label><input inputMode="decimal" style={IS} disabled={form.coop_mode === "aucune"} aria-label="Montant de la coopération" value={form.coop_amount} onChange={f("coop_amount")} /></div>
            <div><label style={LS}>Contrepartie</label><input style={IS} disabled={form.coop_mode === "aucune"} aria-label="Contrepartie de la coopération" value={form.coop_label || ""} onChange={f("coop_label")} placeholder="ex. mise en avant du produit en vitrine" /></div>
          </div>
        </div>
      </fieldset>
      <div style={{ ...card, ...grid("1fr 1fr") }}>
        <div><label style={LS}>Conditions affichées aux pharmacies</label><textarea style={{ ...IS, minHeight: 64 }} aria-label="Conditions affichées aux pharmacies" value={form.conditions_text || ""} onChange={f("conditions_text")} /></div>
        <div><label style={LS}>Notes internes</label><textarea style={{ ...IS, minHeight: 64 }} aria-label="Notes internes" value={form.notes || ""} onChange={f("notes")} /></div>
      </div>

      <fieldset disabled={locked} style={{ border: "none", padding: 0, margin: 0, minWidth: 0 }}>
        <Slots form={form} setForm={setForm} triggers={detail?.triggers || []} />
        <LinesEditor giftsFrozen={giftsFrozen} protectedLines={giftsAllocated ? new Set((detail?.qty || []).filter(r => r.qty > 0).map(r => r.line_id)) : new Set()} totalTiers={parseTiers(form._totalTiers)} lines={lines} setLines={setLines} call={call} products={detail?.products || {}} locked={locked} />
        <Participants protectedParts={giftsAllocated ? new Set((detail?.qty || []).filter(r => r.qty > 0).map(r => r.pharmacy_id)) : new Set()} parts={parts} setParts={setParts} access={access} call={call} opFee={form.fee_pct} locked={locked}
          opId={form.id} savedIds={new Set((detail?.participants || []).map(p => p.pharmacy_id))}
          onElixirAdded={(row) => { setSnapshot(sn => { try { const o = JSON.parse(sn); if (!o.parts.some(p => p.pharmacy_id === ELIXIR_ID)) o.parts = [...o.parts, row]; return JSON.stringify(o); } catch { return sn; } }); refreshDetail(form.id); setEntryFor({ id: ELIXIR_ID, n: Date.now() }); }}
          onEnterOrder={(id) => setEntryFor({ id, n: Date.now() })} />
      </fieldset>

      {form.id && (() => {
        // pourquoi la saisie est fermée (sinon le bloc s'ouvre)
        const why = !detail ? "chargement…"
          : !["brouillon", "ouverte", "cloturee"].includes(detail.op.status) ? "l'opération est commandée, terminée ou annulée"
          : detail.op.po_odoo_id || detail.op.po_created_at ? "le bon de commande au laboratoire est créé"
          : (detail.triggers || []).length ? "des devis ont déjà été créés dans Odoo"
          : !(detail.participants || []).length ? "aucune participante enregistrée : ajoutez Elixir (bouton « ＋ Elixir commande pour son stock ») ou une pharmacie, puis enregistrez"
          : null;
        return why
          ? <div style={{ ...card, fontSize: 13, color: T.inkMute }}><div style={{ ...h3, marginBottom: 6 }}>🛒 Saisir une commande</div>Saisie impossible : {why}.</div>
          : <OrderEntry key={`saisie-${form.id}`} detail={detail} call={call} refresh={() => refreshDetail(form.id)} onDirtyChange={setEntryDirty} focus={entryFor} />;
      })()}
      {detail && form.id && <Dashboard detail={detail} />}
      {detail && form.id && ["cloturee", "commandee", "terminee"].includes(form.status) && <Fulfilment key={`livraisons-${form.id}`} detail={detail} call={call} refresh={() => refreshDetail(form.id)} dirty={dirty} />}

      {form.id && (
        <div style={{ textAlign: "right" }}>
          {form.status === "brouillon" && <button style={btn("danger")} onClick={remove}>Supprimer l'opération</button>}
          {["ouverte", "cloturee", "commandee"].includes(form.status) && <button style={btn("danger")} onClick={() => setStatus("annulee",
            form.po_odoo_id ? "Annuler l'opération ? Pensez à annuler aussi le bon de commande labo et les devis dans Odoo." : "Annuler l'opération ? Elle ne sera plus visible des pharmacies.")}>Annuler l'opération</button>}
        </div>
      )}
    </div>
  );
}

function Err({ text }) { return <div role="alert" style={{ background: T.dangerBg, color: T.danger, borderRadius: 10, padding: "10px 14px", fontSize: 13, fontWeight: 600, marginBottom: 14 }}>{text}</div>; }

// ── Fournisseur Odoo ──
function SupplierPicker({ call, form, setForm }) {
  const [res, setRes] = useState(null);
  const search = async () => { try { setRes((await call(`action=suppliers&q=${encodeURIComponent(form.supplier_name || "")}`)).suppliers || []); } catch { setRes([]); } };
  return (
    <div style={{ position: "relative" }}>
      <label style={LS}>Fournisseur {form.supplier_odoo_id ? <span style={{ color: T.ok }}>· Odoo #{form.supplier_odoo_id}</span> : <span style={{ color: T.warn }}>· non relié à Odoo</span>}</label>
      <div style={{ display: "flex", gap: 6 }}>
        <input style={IS} value={form.supplier_name || ""} onChange={e => setForm(x => ({ ...x, supplier_name: e.target.value, supplier_odoo_id: null }))} onKeyDown={e => e.key === "Enter" && search()} placeholder="Nom du laboratoire" />
        <button type="button" style={btn()} onClick={search} title="Chercher dans les fournisseurs Odoo">🔎</button>
      </div>
      {res && (
        <div style={{ position: "absolute", zIndex: 5, background: T.surface, border: "1px solid var(--line)", borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,.12)", marginTop: 4, width: "100%", maxHeight: 240, overflowY: "auto" }}>
          {!res.length && <div style={{ padding: 10, fontSize: 12, color: T.inkMute }}>Aucun fournisseur trouvé</div>}
          {res.map(s => <button type="button" key={s.id} onClick={() => { setForm(x => ({ ...x, supplier_name: s.name, supplier_odoo_id: s.id })); setRes(null); }} style={{ display: "block", width: "100%", textAlign: "left", border: "none", background: T.surface, padding: "8px 12px", cursor: "pointer", fontSize: 13, fontFamily: "inherit" }}>{s.name} <span style={{ color: T.inkMute }}>#{s.id}</span></button>)}
          <button type="button" onClick={() => setRes(null)} style={{ display: "block", width: "100%", textAlign: "left", border: "none", borderTop: "1px solid var(--line-soft)", background: T.surface, padding: "6px 12px", fontSize: 12, color: T.inkMute, cursor: "pointer", fontFamily: "inherit" }}>Fermer</button>
        </div>
      )}
    </div>
  );
}

// ── Cadencement des livraisons ──
function Slots({ form, setForm, triggers }) {
  const slots = form.delivery_slots || [];
  const set = (i, k, v) => setForm(x => ({ ...x, delivery_slots: x.delivery_slots.map((s, j) => j === i ? { ...s, [k]: v } : s) }));
  const triggered = new Set(triggers.map(t => t.slot_id));
  return (
    <div style={card}>
      <div style={h3}>Livraisons (cadencement)</div>
      <div style={{ fontSize: 12, color: T.inkMute, marginBottom: 10 }}>Chaque date devient une colonne de saisie pour les pharmacies. Les produits en stock ont en plus une colonne « Immédiat ». Sans date, une seule colonne « Quantité » (livraison à réception).</div>
      {slots.map((s, i) => (
        <div key={s.id} style={{ ...grid("180px 1fr 40px"), marginBottom: 8 }}>
          <input type="date" style={IS} value={s.date || ""} disabled={triggered.has(s.id)} onChange={e => set(i, "date", e.target.value)} aria-label={`Date de la livraison ${i + 1}`} />
          <input style={IS} value={s.label || ""} onChange={e => set(i, "label", e.target.value)} placeholder={`Libellé (ex. Livraison ${i + 1})`} />
          <button type="button" style={btn("danger")} disabled={triggered.has(s.id)} title={triggered.has(s.id) ? "Livraison déjà déclenchée" : "Supprimer"} onClick={() => setForm(x => ({ ...x, delivery_slots: x.delivery_slots.filter((_, j) => j !== i) }))}>✕</button>
        </div>
      ))}
      <button type="button" style={btn()} onClick={() => setForm(x => ({ ...x, delivery_slots: [...(x.delivery_slots || []), { id: newSlotId(), date: "", label: "" }] }))}>＋ Ajouter une date de livraison</button>
    </div>
  );
}

// ── Produits de l'opération ──
function LinesEditor({ giftsFrozen, protectedLines = new Set(), totalTiers, lines, setLines, call, products, locked }) {
  const [cip, setCip] = useState("");
  const [info, setInfo] = useState(products);
  const [msg, setMsg] = useState("");
  useEffect(() => setInfo(i => ({ ...i, ...products })), [products]);
  const set = (i, k, v) => setLines(ls => ls.map((l, j) => j === i ? { ...l, [k]: v } : l));
  // Un CIP modifié désigne un autre produit : on oublie la fiche Odoo et la TVA de l'ancien
  const setCipAt = (i, v) => setLines(ls => ls.map((l, j) => j === i ? { ...l, cip: v.replace(/\D/g, ""), odoo_product_id: null, vat_rate: null } : l));
  const add = async () => {
    const c = cip.replace(/\D/g, "");
    if (!c) return;
    if (lines.some(l => l.cip === c)) { setMsg(`Le CIP ${c} est déjà dans la liste.`); return; }
    let p = {};
    try { p = (await call(null, { action: "lookup", cips: [c] })).products?.[c] || {}; setInfo(i => ({ ...i, [c]: p })); } catch {}
    setMsg(p.odoo_product_id ? "" : p.medipim ? `CIP ${c} absent d'Odoo : désignation et TVA reprises de Medipim ; la fiche Odoo sera créée à l'enregistrement (saisissez le prix brut).`
      : `CIP ${c} introuvable dans Odoo et Medipim : saisissez la désignation et la TVA ; la fiche Odoo sera créée à l'enregistrement.`);
    setLines(ls => [...ls, withText({ cip: p.medipim?.cip13 && c.length === 7 ? p.medipim.cip13 : c, name: p.odoo_name || p.medipim?.name || "", odoo_product_id: p.odoo_product_id || null, price_gross: "", discount_mode: "aucune", discount_pct: 0, discount_tiers: [], ug_tiers: [], weight: 1, vat_rate: p.vat_rate ?? p.medipim?.vat ?? null, notes: "", pack_size: null, pack_rule: "aucune" })]);
    setCip("");
  };
  const refresh = async () => {
    try { const p = (await call(null, { action: "lookup", cips: lines.map(l => l.cip) })).products || {}; setInfo(p);
      setLines(ls => ls.map(l => ({ ...l, odoo_product_id: l.odoo_product_id || p[l.cip]?.odoo_product_id || null, vat_rate: l.vat_rate ?? p[l.cip]?.vat_rate ?? p[l.cip]?.medipim?.vat ?? null, name: l.name || p[l.cip]?.odoo_name || p[l.cip]?.medipim?.name || "" }))); } catch {}
  };
  const th = { textAlign: "left", padding: "6px 6px", fontSize: 11, color: T.inkMute, fontWeight: 700 };
  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={{ ...h3, margin: 0 }}>Produits ({lines.length})</div>
        {!locked && <button type="button" style={btn()} onClick={refresh}>↻ Stock et fiches Odoo</button>}
      </div>
      <div style={{ fontSize: 12, color: T.inkMute, marginBottom: 10 }}>Paliers de remise : <code>10:5 ; 50:7,5</code> = −5 % dès 10 unités, −7,5 % dès 50. UG : <code>12+2, 24+5</code> = 2 offertes par tranche de 12 facturées, 5 par tranche de 24 (la pharmacie saisit 12, le site ajoute les 2 gratuites). « ×obj. » = poids dans l'objectif en unités (2 = compte double). Colisage : « Minimum 1 colis » ou « Colis entiers » s'imposent aux pharmacies à chaque livraison, sur les unités facturées saisies.</div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 1180 }}>
          <thead><tr><th style={th}>CIP</th><th style={th}>Désignation</th><th style={th}>Prix brut HT</th><th style={th}>Remise sur facture</th><th style={th}>UG</th><th style={th}>Colisage</th><th style={th}>Cadeaux</th><th style={th}>×obj.</th><th style={th}>TVA %</th><th style={th}>Odoo</th><th /></tr></thead>
          <tbody>
            {lines.map((l, i) => {
              const p = info[l.cip] || {};
              const tiers = parseTiers(l._tiers), ugs = parseUg(l._ug);
              const badTiers = l.discount_mode === "paliers" && tiers.length !== tierParts(l._tiers).length;
              const badUg = ugs.length !== ugParts(l._ug).length;
              const badPrice = String(l.price_gross ?? "").trim() !== "" && !(toNum(l.price_gross) >= 0);
              return (
                <tr key={l.id || `new-${i}`} style={{ borderTop: "1px solid var(--line-soft)", verticalAlign: "top" }}>
                  <td style={{ padding: 4, width: 130 }}><input style={CI} value={l.cip} onChange={e => setCipAt(i, e.target.value)} aria-label="CIP" /></td>
                  <td style={{ padding: 4 }}><input style={{ ...CI, borderColor: l.name ? T.lineField : T.warn }} value={l.name} onChange={e => set(i, "name", e.target.value)} placeholder="Désignation" aria-label="Désignation" />
                    <input style={{ ...CI, marginTop: 4, fontSize: 11 }} value={l.notes || ""} onChange={e => set(i, "notes", e.target.value)} placeholder="note visible des pharmacies" /></td>
                  <td style={{ padding: 4, width: 96 }}><input inputMode="decimal" style={{ ...CI, borderColor: badPrice ? T.danger : T.lineField }} value={l.price_gross ?? ""} onChange={e => set(i, "price_gross", e.target.value)} placeholder="0,00" aria-label="Prix brut" /></td>
                  <td style={{ padding: 4, width: 250 }}>
                    <div style={{ fontSize: 11, color: T.inkMute, fontWeight: 700 }}>Remise 1</div>
                    <select style={CI} value={l.discount_mode} onChange={e => set(i, "discount_mode", e.target.value)} aria-label="Remise 1"><option value="aucune">Aucune</option><option value="unitaire">Taux unique</option><option value="paliers">Paliers</option></select>
                    {l.discount_mode === "unitaire" && <input inputMode="decimal" style={{ ...CI, marginTop: 4 }} value={l.discount_pct} onChange={e => set(i, "discount_pct", e.target.value)} placeholder="%" aria-label="Taux de la remise 1" />}
                    {l.discount_mode === "paliers" && <>
                      <input style={{ ...CI, marginTop: 4, borderColor: badTiers ? T.danger : T.lineField }} value={l._tiers} onChange={e => set(i, "_tiers", e.target.value)} placeholder="10:5 ; 50:7,5" aria-label="Paliers de la remise 1" />
                      <div style={{ fontSize: 11, color: badTiers ? T.danger : T.inkMute }}>{badTiers ? "Palier illisible" : tiers.map(t => `dès ${t.min_qty} : −${fr(t.pct)} %`).join(" · ")}</div>
                    </>}
                    {(l._extra || []).map((d, k) => {
                      const setX = (key, v) => set(i, "_extra", (l._extra || []).map((x, j) => j === k ? { ...x, [key]: v } : x));
                      return (
                        <div key={k} style={{ marginTop: 6, paddingTop: 6, borderTop: "1px dashed var(--line)" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: T.inkMute, fontWeight: 700 }}>
                            <span>Remise {k + 2}</span>
                            <button type="button" onClick={() => set(i, "_extra", (l._extra || []).filter((_, j) => j !== k))} style={{ border: "none", background: "none", color: T.danger, cursor: "pointer", fontSize: 11 }} aria-label={`Retirer la remise ${k + 2}`}>retirer</button>
                          </div>
                          <div style={{ display: "flex", gap: 4 }}>
                            <select style={CI} value={d.combine} onChange={e => setX("combine", e.target.value)} aria-label={`Combinaison de la remise ${k + 2}`}><option value="cascade">En cascade</option><option value="additionnelle">Additionnelle</option></select>
                            <select style={CI} value={d.mode} onChange={e => setX("mode", e.target.value)} aria-label={`Type de la remise ${k + 2}`}><option value="unitaire">Taux</option><option value="paliers">Paliers</option></select>
                          </div>
                          {d.mode === "unitaire" && <input inputMode="decimal" style={{ ...CI, marginTop: 4 }} value={d.pct} onChange={e => setX("pct", e.target.value)} placeholder="%" aria-label={`Taux de la remise ${k + 2}`} />}
                          {d.mode === "paliers" && <input style={{ ...CI, marginTop: 4 }} value={d._tiers} onChange={e => setX("_tiers", e.target.value)} placeholder="50:5 ; 100:8" aria-label={`Paliers de la remise ${k + 2}`} />}
                        </div>
                      );
                    })}
                    <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap", alignItems: "center" }}>
                      {(l._extra || []).length < 2 && <button type="button" style={{ ...btn(), padding: "3px 8px", fontSize: 11 }} onClick={() => set(i, "_extra", [...(l._extra || []), { mode: "unitaire", pct: "", combine: "cascade", _tiers: "" }])}>＋ Remise {(l._extra || []).length + 2}</button>}
                      {lines.length > 1 && <button type="button" style={{ ...btn(), padding: "3px 8px", fontSize: 11 }} onClick={() => window.confirm("Appliquer les remises de ce produit à tous les produits de l'opération ?") && setLines(ls => ls.map(x => ({ ...x, discount_mode: l.discount_mode, discount_pct: l.discount_pct, _tiers: l._tiers, _extra: (l._extra || []).map(e => ({ ...e })) })))}>Appliquer à tous</button>}
                      {(totalTiers.length > 0 || l.discount_mode !== "aucune" || (l._extra || []).length > 0) && <span style={{ fontSize: 11, color: T.petrol, fontWeight: 700 }}>Total : −{fr(round2(previewDiscount(l, 1e9, totalTiers)))} %{(totalTiers.length > 0 || l.discount_mode === "paliers" || (l._extra || []).some(d => d.mode === "paliers")) ? " (paliers max.)" : ""}</span>}
                    </div>
                  </td>
                  <td style={{ padding: 4, width: 140 }}><input style={{ ...CI, borderColor: badUg ? T.danger : T.lineField }} value={l._ug} onChange={e => set(i, "_ug", e.target.value)} placeholder="12+2" />
                    {badUg ? <div style={{ fontSize: 11, color: T.danger }}>UG illisibles</div> : ugs.map((t, k) => <div key={k} style={{ fontSize: 11, color: T.inkMute }}>{ugLabel(t)}</div>)}</td>
                  <td style={{ padding: 4, width: 128 }}>
                    <input inputMode="numeric" style={{ ...CI, borderColor: packBad(l) ? T.danger : T.lineField }} value={l.pack_size ?? ""} onChange={e => set(i, "pack_size", e.target.value)} placeholder="u. / colis" aria-label="Colisage (unités par colis)" />
                    <select style={{ ...CI, marginTop: 4 }} value={l.pack_rule || "aucune"} onChange={e => set(i, "pack_rule", e.target.value)} aria-label="Règle de colisage">
                      <option value="aucune">Indicatif</option><option value="minimum">Minimum 1 colis</option><option value="multiple">Colis entiers</option>
                    </select>
                    {packBad(l) ? <div style={{ fontSize: 11, color: T.danger }}>{packBad(l)}</div>
                      : packNum(l.pack_size) >= 2 && l.pack_rule !== "aucune" && <div style={{ fontSize: 11, color: T.inkMute }}>{l.pack_rule === "multiple" ? `par ${packNum(l.pack_size)} à chaque livraison` : `au moins ${packNum(l.pack_size)} par livraison`}</div>}
                  </td>
                  <td style={{ padding: 4 }}><label><input type="checkbox" checked={l.counts_total !== false} disabled={giftsFrozen} onChange={e => set(i, "counts_total", e.target.checked)} /> Compte pour les cadeaux</label></td>
                  <td style={{ padding: 4, width: 56 }}><input inputMode="decimal" style={CI} value={l.weight} onChange={e => set(i, "weight", e.target.value)} aria-label="Poids dans l'objectif" /></td>
                  <td style={{ padding: 4, width: 64 }}><input inputMode="decimal" style={CI} value={l.vat_rate ?? ""} onChange={e => set(i, "vat_rate", e.target.value)} placeholder="auto" aria-label="TVA" /></td>
                  <td style={{ padding: "8px 4px", fontSize: 11, width: 120 }}>
                    {l.odoo_product_id || p.odoo_product_id ? <span style={{ color: T.ok, fontWeight: 700 }}>✓ fiche</span>
                      : <span style={{ color: T.warn, fontWeight: 700 }} title="La fiche sera créée dans Odoo après l'enregistrement, en arrière-plan (prix de vente = prix brut, TVA, tarif fournisseur)">➕ à créer{p.medipim ? " (Medipim)" : ""}</span>}
                    {!(l.odoo_product_id || p.odoo_product_id) && p.medipim?.public_price != null && <div style={{ color: T.inkMute }}>PPTTC {eur(p.medipim.public_price)}</div>}
                    {p.in_stock != null && <div style={{ color: p.in_stock ? T.ok : T.warn }}>{p.in_stock ? `stock ${p.available}` : "précommande"}</div>}
                    {p.elixir_price != null && <div style={{ color: T.inkMute }}>Elixir {eur(p.elixir_price)}</div>}
                  </td>
                  <td style={{ padding: 4 }}><button type="button" style={{ ...btn("danger"), padding: "6px 10px" }} onClick={() => setLines(ls => ls.filter((_, j) => j !== i))} aria-label="Retirer le produit" disabled={protectedLines.has(l.id)}>✕</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {msg && <div style={{ fontSize: 12, color: T.warn, marginTop: 8 }}>{msg}</div>}
      {!locked && (
        <div style={{ display: "flex", gap: 8, marginTop: 10, maxWidth: 420 }}>
          <input style={IS} value={cip} onChange={e => setCip(e.target.value)} onKeyDown={e => e.key === "Enter" && add()} placeholder="CIP du produit à ajouter" aria-label="CIP du produit à ajouter" />
          <button type="button" style={btn()} onClick={add}>＋ Ajouter</button>
        </div>
      )}
    </div>
  );
}

// ── Import IA d'une offre ──
function OfferImport({ adminFetch, form, setForm, lines, setLines }) {
  const [state, setState] = useState(null);    // { busy, secs, result, products, error }
  const [mode, setMode] = useState(lines.length ? "ajouter" : "remplacer");
  const [applyOp, setApplyOp] = useState(true);
  const ref = useRef(null);
  useEffect(() => { if (!state) setMode(lines.length ? "ajouter" : "remplacer"); }, [lines.length, state]);
  const post = async (body) => {
    const r = await adminFetch("/.netlify/functions/gp-upload", { method: "POST", body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Erreur ${r.status}`);
    return j;
  };
  const run = async (file) => {
    if (ref.current) ref.current.value = "";
    if (!file) return;
    setState({ busy: true, secs: 0 });
    try {
      const r = await analyzeFile({ file, kind: "offre", opId: form.id, post, onProgress: (s) => setState({ busy: true, secs: s }) });
      setState({ result: r.result, products: r.products || {}, file_name: r.file_name });
    } catch (e) { setState({ error: e.message }); }
  };
  const apply = () => {
    const { result, products } = state;
    // Un produit déjà présent garde son identifiant : ses quantités commandées restent attachées
    const byCip = new Map(lines.map(l => [l.cip, l]));
    const imported = result.lines.map(l => {
      const prev = byCip.get(l.cip), p = products[l.cip] || {};
      return withText({ id: prev?.id, cip: l.cip, name: p.odoo_name || l.name || prev?.name || p.medipim?.name || "", odoo_product_id: p.odoo_product_id || prev?.odoo_product_id || null,
        price_gross: l.price_gross ?? prev?.price_gross ?? "", discount_mode: l.discount_mode, discount_pct: l.discount_pct || 0, discount_tiers: l.discount_tiers || [],
        extra_discounts: l.extra_discounts || [], ug_tiers: l.ug_tiers || [],
        // colisage de l'offre s'il est indiqué, sinon celui déjà saisi
        pack_size: okPack(l.pack_size) ? Math.round(l.pack_size) : prev?.pack_size ?? null, pack_rule: okPack(l.pack_size) ? (Math.round(l.pack_size) >= 2 ? l.pack_rule || "aucune" : "aucune") : prev?.pack_rule || "aucune",
        weight: prev?.weight ?? 1, vat_rate: p.vat_rate ?? prev?.vat_rate ?? p.medipim?.vat ?? null, notes: l.notes || prev?.notes || "" });
    });
    if (mode === "remplacer") {
      const kept = lines.filter(l => !imported.some(x => x.cip === l.cip));
      if (kept.length && !window.confirm(`${kept.length} produit(s) actuel(s) absent(s) de l'offre seront retirés à l'enregistrement. Continuer ?`)) return;
      setLines(imported);
    } else {
      const have = new Set(lines.map(l => l.cip));
      setLines([...lines, ...imported.filter(l => !have.has(l.cip))]);
    }
    if (applyOp) setForm(x => {
      // Une date déjà prévue garde son identifiant (et donc les quantités saisies pour elle)
      const byDate = new Map((x.delivery_slots || []).map(s => [s.date, s]));
      const dates = [...new Set((result.delivery_dates || []).filter(okDate))].sort();
      const slots = dates.length
        ? dates.map(d => byDate.get(d) || { id: newSlotId(), date: d, label: "" })   // libellé vide : la date sert de libellé
        : x.delivery_slots;
      const dropped = (x.delivery_slots || []).filter(s => !slots.some(n => n.id === s.id));
      return { ...x,
        name: x.name || result.operation_name || "", supplier_name: x.supplier_name || result.supplier_name || "",
        start_date: okDate(result.start_date) ? result.start_date : x.start_date, end_date: okDate(result.end_date) ? result.end_date : x.end_date,
        rfa_pct: result.rfa_pct ?? x.rfa_pct, coop_mode: result.coop_mode && result.coop_mode !== "aucune" ? result.coop_mode : x.coop_mode,
        coop_amount: result.coop_amount ?? x.coop_amount, coop_label: result.coop_label || x.coop_label,
        objective_type: result.objective_type && result.objective_type !== "aucun" ? result.objective_type : x.objective_type, objective_value: result.objective_value ?? x.objective_value,
        conditions_text: result.conditions_text || x.conditions_text,
        delivery_slots: dropped.length ? [...slots, ...dropped] : slots };   // aucune date existante n'est retirée par l'import
    });
    setState(null);
  };
  const r = state?.result;
  return (
    <div style={{ ...card, background: T.mint, borderColor: T.mint2 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ ...h3, margin: 0 }}>📄 Importer l'offre du laboratoire</div>
          <div style={{ fontSize: 12, color: T.inkMute }}>Excel, CSV, PDF ou photo : l'IA relève les CIP, désignations, prix, remises, paliers, UG, RFA et coopération. Vous relisez avant d'appliquer, puis vous enregistrez.</div>
        </div>
        <input ref={ref} type="file" accept=".pdf,.csv,.txt,.xls,.xlsx,.ods,image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={e => run(e.target.files?.[0])} />
        <button type="button" style={btn("pri")} disabled={state?.busy} onClick={() => ref.current?.click()}>{state?.busy ? `Analyse… ${state.secs || 0} s` : "Choisir un fichier"}</button>
      </div>
      {state?.error && <div style={{ marginTop: 10 }}><Err text={state.error} /></div>}
      {r && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 13, color: T.petrol, marginBottom: 8 }}>
            <b>{r.lines.length} produit(s)</b> trouvé(s) dans « {state.file_name} »
            {r.supplier_name && <> · {r.supplier_name}</>}{r.start_date && <> · du {dfr(r.start_date)}</>}{r.end_date && <> au {dfr(r.end_date)}</>}
            {r.rfa_pct ? <> · RFA {fr(r.rfa_pct)} %</> : null}{r.coop_amount ? <> · coopération {eur(r.coop_amount)}</> : null}
            {r.objective_type && r.objective_type !== "aucun" && r.objective_value ? <> · objectif {r.objective_value} ({r.objective_type})</> : null}
          </div>
          <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 10, background: T.surface }}>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12 }}>
              <tbody>
                {r.lines.map((l, i) => {
                  const p = state.products[l.cip] || {};
                  return (
                    <tr key={i} style={{ borderTop: i ? "1px solid var(--line-soft)" : "none" }}>
                      <td style={{ padding: "5px 8px", fontFamily: "monospace" }}>{l.cip}</td>
                      <td style={{ padding: "5px 8px" }}>{l.name}</td>
                      <td style={{ padding: "5px 8px", textAlign: "right" }}>{l.price_gross != null ? eur(l.price_gross) : "prix ?"}</td>
                      <td style={{ padding: "5px 8px" }}>{l.discount_mode === "unitaire" ? `−${fr(l.discount_pct)} %` : l.discount_mode === "paliers" ? tiersToText(l.discount_tiers) : ""}{(l.extra_discounts || []).map((d, k) => ` ${d.combine === "additionnelle" ? "+" : "puis"} ${d.mode === "paliers" ? tiersToText(d.tiers) : `−${fr(d.pct || 0)} %`}`).join("")} {ugToText(l.ug_tiers) && `UG ${ugToText(l.ug_tiers)}`}{okPack(l.pack_size) ? ` · colis de ${Math.round(l.pack_size)}${Math.round(l.pack_size) < 2 ? "" : l.pack_rule === "multiple" ? " (colis entiers)" : l.pack_rule === "minimum" ? " (minimum 1 colis)" : ""}` : ""}</td>
                      <td style={{ padding: "5px 8px", color: p.odoo_product_id ? T.ok : T.warn, fontWeight: 700 }}>{p.odoo_product_id ? (p.in_stock ? "✓ en stock" : "✓ précommande") : p.medipim ? "➕ fiche à créer (Medipim)" : "➕ fiche à créer"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {r.warnings?.map((w, i) => <div key={i} style={{ fontSize: 12, color: T.warn, marginTop: 6 }}>⚠️ {w}</div>)}
          <div style={{ display: "flex", gap: 16, alignItems: "center", marginTop: 12, flexWrap: "wrap", fontSize: 13 }}>
            <label><input type="radio" checked={mode === "ajouter"} onChange={() => setMode("ajouter")} /> Ajouter les nouveaux produits</label>
            <label><input type="radio" checked={mode === "remplacer"} onChange={() => setMode("remplacer")} /> Remplacer la liste (conditions mises à jour)</label>
            <label><input type="checkbox" checked={applyOp} onChange={e => setApplyOp(e.target.checked)} /> Reprendre dates et conditions</label>
            <button type="button" style={btn("ok")} onClick={apply}>Appliquer</button>
            <button type="button" style={btn()} onClick={() => setState(null)}>Ignorer</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Pharmacies participantes ──
function Participants({ protectedParts = new Set(), parts, setParts, access, call, opFee, locked, opId, savedIds, onElixirAdded, onEnterOrder }) {
  const [elixirBusy, setElixirBusy] = useState(false);
  const [elixirErr, setElixirErr] = useState("");
  const addElixir = async () => {
    const row = { pharmacy_id: ELIXIR_ID, pharmacy_name: ELIXIR_NAME, email: null, pharmacy_cip: null, fee_pct: 0 };
    if (!opId) { setParts(ps => [...ps, row]); return; }   // nouvelle opération : inscrite à l'enregistrement
    setElixirBusy(true); setElixirErr("");
    try { await call(null, { action: "add_elixir", id: opId }); setParts(ps => ps.some(p => p.pharmacy_id === ELIXIR_ID) ? ps : [...ps, row]); onElixirAdded?.(row); }
    catch (e) { setElixirErr(e.message); }
    setElixirBusy(false);
  };
  const [q, setQ] = useState("");
  const [res, setRes] = useState([]);
  const inOp = new Set(parts.map(p => p.pharmacy_id));
  const addP = (p) => { if (!inOp.has(p.id)) setParts(ps => [...ps, { pharmacy_id: p.id, pharmacy_name: p.name, email: p.email, pharmacy_cip: p.cip || null, fee_pct: null }]); };
  const search = async () => { try { setRes((await call(`action=pharmacies&q=${encodeURIComponent(q)}`)).pharmacies || []); } catch { setRes([]); } };
  const candidates = access.filter(a => !inOp.has(a.pharmacy_id));
  const allowed = new Set(access.map(a => a.pharmacy_id));
  const nPh = parts.filter(p => !isElixir(p.pharmacy_id)).length;
  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={{ ...h3, margin: 0 }}>Participantes ({nPh} pharmacie{nPh > 1 ? "s" : ""}{inOp.has(ELIXIR_ID) ? " + Elixir" : ""})</div>
        {!locked && !inOp.has(ELIXIR_ID) && <button type="button" disabled={elixirBusy} style={{ ...btn(), padding: "5px 10px", fontSize: 12 }} title="Elixir commande aussi pour son stock : ses quantités comptent pour les paliers et l'objectif"
          onClick={addElixir}>{elixirBusy ? "…" : "＋ Elixir commande pour son stock"}</button>}
      </div>
      {elixirErr && <div style={{ color: T.danger, fontSize: 12, marginTop: 6 }}>{elixirErr}</div>}
      <div style={{ height: 8 }} />
      {parts.filter(p => isElixir(p.pharmacy_id)).map(p => (
        <div key={p.pharmacy_id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "6px 10px", background: T.mint, borderRadius: 8, marginBottom: 6, fontSize: 13, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 200 }}><b>🏢 {ELIXIR_NAME}</b> <span style={{ color: T.inkMute }}>· ses quantités comptent pour les paliers, l'objectif et les UG · sans frais ni coopération · dans le bon labo, sans devis client</span>
            {!savedIds?.has(ELIXIR_ID) && <div style={{ color: T.warn, fontSize: 12, marginTop: 2 }}>Enregistrez l'opération pour saisir la commande d'Elixir.</div>}</div>
          {savedIds?.has(ELIXIR_ID) && <button type="button" style={{ ...btn("pri"), padding: "5px 10px", fontSize: 12 }} onClick={() => onEnterOrder?.(ELIXIR_ID)}>🛒 Saisir sa commande</button>}
          <button type="button" style={{ ...btn("danger"), padding: "5px 10px" }} onClick={() => setParts(ps => ps.filter(x => !isElixir(x.pharmacy_id)))} aria-label="Retirer Elixir" disabled={protectedParts.has(ELIXIR_ID)}>✕</button>
        </div>
      ))}
      {parts.filter(p => !isElixir(p.pharmacy_id)).map((p, i) => (
        <div key={p.pharmacy_id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "6px 0", borderTop: i ? "1px solid var(--line-soft)" : "none", fontSize: 13, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 200 }}><b>{p.pharmacy_name}</b> <span style={{ color: T.inkMute }}>{p.pharmacy_cip ? `CIP ${p.pharmacy_cip} · ` : ""}{p.email} · fiche Odoo {p.pharmacy_id}</span>
            {!allowed.has(p.pharmacy_id) && <span style={{ color: T.warn }}> · onglet débloqué à l'enregistrement</span>}</div>
          <span style={{ fontSize: 11, color: T.inkMute }}>frais</span>
          <input inputMode="decimal" style={{ ...CI, width: 70 }} value={p.fee_pct ?? ""} placeholder={String(opFee)} onChange={e => setParts(ps => ps.map(x => x.pharmacy_id === p.pharmacy_id ? { ...x, fee_pct: e.target.value === "" ? null : e.target.value } : x))} aria-label={`Frais de ${p.pharmacy_name}`} />
          <span style={{ fontSize: 11, color: T.inkMute }}>%</span>
          <button type="button" style={{ ...btn("danger"), padding: "5px 10px" }} onClick={() => setParts(ps => ps.filter(x => x.pharmacy_id !== p.pharmacy_id))} aria-label={`Retirer ${p.pharmacy_name}`} disabled={protectedParts.has(p.pharmacy_id)}>✕</button>
        </div>
      ))}
      {!locked && candidates.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: T.inkSoft, marginBottom: 6 }}>Pharmacies autorisées non inscrites</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {candidates.map(a => <button type="button" key={a.pharmacy_id} style={{ ...btn(), padding: "5px 10px", fontSize: 12 }} onClick={() => addP({ id: a.pharmacy_id, name: a.pharmacy_name, email: a.email, cip: a.pharmacy_cip })}>＋ {a.pharmacy_name || a.pharmacy_id}</button>)}
            <button type="button" style={{ ...btn("pri"), padding: "5px 10px", fontSize: 12 }} onClick={() => candidates.forEach(a => addP({ id: a.pharmacy_id, name: a.pharmacy_name, email: a.email, cip: a.pharmacy_cip }))}>Tout ajouter</button>
          </div>
        </div>
      )}
      {!locked && <>
        <div style={{ display: "flex", gap: 8, marginTop: 12, maxWidth: 520 }}>
          <input style={IS} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Enter" && search()} placeholder="Chercher une autre pharmacie Elixir (nom, ville, CIP, e-mail)" aria-label="Chercher une pharmacie" />
          <button type="button" style={btn()} onClick={search}>🔎</button>
        </div>
        {res.map(p => (
          <div key={p.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "5px 0", gap: 8 }}>
            <span>{p.name} <span style={{ color: T.inkMute }}>{p.ville}{p.cip ? ` · CIP ${p.cip}` : ""} · {p.emails.join(", ")}</span></span>
            <button type="button" style={{ ...btn(), padding: "4px 10px" }} disabled={inOp.has(p.id)} onClick={() => addP(p)}>{inOp.has(p.id) ? "inscrite" : "＋ Ajouter"}</button>
          </div>
        ))}
        <div style={{ fontSize: 11, color: T.inkMute, marginTop: 8 }}>Seules les pharmacies clientes d'Elixir apparaissent. Une pharmacie nouvellement inscrite reçoit l'accès à l'onglet à l'enregistrement.</div>
      </>}
    </div>
  );
}

// ── Saisie d'une commande par Elixir : pour son stock, ou pour une pharmacie (téléphone, mail…) ──
// Même écran que la pharmacie (paliers, UG, colisage en direct), enregistré sans e-mail.
function OrderEntry({ detail, call, refresh, onDirtyChange, focus }) {
  const parts = [...(detail.participants || [])].sort((a, b) => (isElixir(b.pharmacy_id) ? 1 : 0) - (isElixir(a.pharmacy_id) ? 1 : 0));
  const [pid, setPid] = useState(parts[0]?.pharmacy_id || "");
  const [entryDirty, setEntryDirtyLocal] = useState(false);
  const setEntryDirty = useCallback((d) => { setEntryDirtyLocal(d); onDirtyChange?.(d); }, [onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
  const adminCall = useCallback((body) => call(null, body), [call]);
  const admin = useMemo(() => ({ call: adminCall, opId: detail.op.id, participantId: pid, onSaved: refresh }), [adminCall, detail.op.id, pid, refresh]);
  const boxRef = useRef(null);
  const partIds = parts.map(p => p.pharmacy_id).join(",");
  useEffect(() => {
    if (!focus || !partIds.split(",").includes(focus.id)) return;
    if (focus.id !== pid && entryDirty && !window.confirm("Quantités non enregistrées pour cette participante. Changer quand même ?")) return;
    setPid(focus.id);
    boxRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focus, partIds]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!parts.length) return null;
  const choose = (v) => { if (entryDirty && !window.confirm("Quantités non enregistrées pour cette participante. Changer quand même ?")) return; setPid(v); };
  return (
    <div style={card} ref={boxRef}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
        <div style={{ ...h3, margin: 0 }}>🛒 Saisir une commande</div>
        <select style={{ ...IS, maxWidth: 360 }} value={pid} onChange={e => choose(e.target.value)} aria-label="Participante">
          {parts.map(p => <option key={p.pharmacy_id} value={p.pharmacy_id}>{isElixir(p.pharmacy_id) ? `🏢 ${ELIXIR_NAME}` : p.pharmacy_name}</option>)}
        </select>
      </div>
      <div style={{ fontSize: 12, color: T.inkMute, marginBottom: 10 }}>{isElixir(pid)
        ? "Commande d'Elixir pour son stock : quantités facturées par livraison ; elles entrent dans les paliers, l'objectif et le bon de commande au laboratoire (aucun devis client)."
        : "Commande saisie par Elixir pour le compte de cette pharmacie (aucun e-mail envoyé)."}</div>
      {pid && <GroupOrders key={pid} admin={admin} onDirtyChange={setEntryDirty} />}
    </div>
  );
}

// ── Suivi de l'opération ──
export function Dashboard({ detail }) {
  const s = detail.summary;
  const op = detail.op;
  const slots = [{ id: IMMEDIATE_SLOT, label: (op.delivery_slots || []).length ? "Immédiat" : "Quantité" }, ...(op.delivery_slots || []).map(x => ({ id: x.id, label: x.label ? `${x.label} (${dfr(x.date)})` : dfr(x.date) }))];
  const usedSlots = slots.filter(sl => detail.lines.some(l => (s.groupBySlot[l.id]?.[sl.id] || 0) > 0));
  const confirmed = s.pharmacies.filter(p => p.totals);
  // commandes hors colisage (règle ajoutée ou modifiée après la commande)
  const slotName = (id) => slots.find(x => x.id === id)?.label || id;
  const packAlerts = confirmed.map(p => ({ p, iss: packIssues(detail.lines, p.bySlot) })).filter(x => x.iss.length);
  const tot = confirmed.reduce((a, p) => { for (const k of ["gross", "net", "fee", "totalHT", "rfaValue", "coop", "units"]) a[k] = (a[k] || 0) + (p.totals?.[k] || 0); return a; }, {});
  const exportXlsx = () => {
    const rows = [];
    for (const p of confirmed) for (const l of detail.lines) for (const sl of slots) {
      const q = p.bySlot[l.id]?.[sl.id] || 0;
      const f = p.freeBySlot?.[l.id]?.[sl.id] || 0;
      if (q) rows.push({ Pharmacie: p.name, Fiche_Odoo: p.id, CIP_pharmacie: p.cip || "", Livraison: sl.label, CIP: l.cip, Produit: l.name, Facturees: q, UG: f, Recues: q + f, Prix_brut_HT: Number(l.price_gross) });
    }
    const perPh = confirmed.map(p => ({ ...(op.gifts?.tiers?.length ? { Cadeau: p.gift?.gift?.name || "", Cadeaux_offerts: p.gift?.qty || 0, Cadeaux_HT: 0, Equivalent_cadeaux_pct: p.gift_equivalent ?? null } : {}), Pharmacie: p.name, Fiche_Odoo: p.id, Unites_facturees: p.totals.units, UG: p.totals.freeUnits, Unites_recues: p.totals.receivedUnits, Brut_HT: round2(p.totals.gross), Net_HT: round2(p.totals.net), RFA: round2(p.totals.rfaValue), Cooperation: round2(p.totals.coop), Frais: round2(p.totals.fee), Total_HT: round2(p.totals.totalHT), Confirmee_le: p.order?.confirmed_at?.slice(0, 10) }));
    const perLine = detail.lines.map(l => {
      const q = s.group[l.id] || 0, f = s.groupFree?.[l.id] || 0, gross = Number(l.price_gross) || 0;
      // montant labo = unités facturées × prix après remise sur facture (palier du groupe, ou de chaque pharmacie)
      const noRfa = { ...op, rfa_pct: 0 };
      const amount = op.tier_mode === "individuel"
        ? Object.values(s.perPharmacyTotal).reduce((a, qs) => a + (qs[l.id] || 0) * priceLine(noRfa, l, qs[l.id] || 0, qs[l.id] || 0, Object.values(qs).reduce((a, q) => a + q, 0)).unitAfterInvoice, 0)
        : q * priceLine(noRfa, l, q, q, Object.values(s.group).reduce((a, q) => a + q, 0)).unitAfterInvoice;
      return { CIP: l.cip, Produit: l.name, Colisage: l.pack_size || "", Facturees_groupe: q, UG_groupe: f, Recues_groupe: q + f,
        ...Object.fromEntries(slots.flatMap(sl => [[sl.label, s.groupBySlot[l.id]?.[sl.id] || 0], ...(Object.keys(s.groupFree || {}).length ? [[`${sl.label} UG`, s.groupFreeBySlot?.[l.id]?.[sl.id] || 0]] : [])])),
        Prix_brut_HT: gross, Remise_facture_labo_pct: q > 0 && gross > 0 ? round2((1 - amount / (q * gross)) * 100) : 0, Montant_labo_HT: round2(amount) };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(perLine), "Par produit");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(perPh), "Par pharmacie");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Détail");
    if (op.gifts?.tiers?.length) {
      const cadeaux = confirmed.filter(p => p.gift?.qty > 0).map(p => ({ Pharmacie: p.name, CIP: p.gift.gift.cip, Cadeau: p.gift.gift.name, Quantite: p.gift.qty, Equivalent_cadeaux_pct: p.gift_equivalent ?? null, Montant_HT: 0, Livraison: slotName(p.gift_slot) }));
      const totaux = (s.gifts?.products || []).map(p => ({ Cadeau: p.gift.name, CIP: p.gift.cip, Quantite: p.qty, Montant_HT: 0 }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cadeaux), "Cadeaux par pharmacie");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(totaux), "Total cadeaux");
    }
    XLSX.writeFile(wb, `Commande groupee - ${op.name}.xlsx`);
  };
  const th = { textAlign: "left", padding: "6px 8px", fontSize: 11, color: T.inkMute, fontWeight: 700, whiteSpace: "nowrap" };
  const td = { padding: "6px 8px", fontSize: 12, borderTop: "1px solid var(--line-soft)" };
  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
        <div style={{ ...h3, margin: 0 }}>Suivi — {confirmed.length}/{s.pharmacies.length} commande(s) · {tot.units || 0} unités · {eur(tot.totalHT)} HT</div>
        <button type="button" style={btn()} onClick={exportXlsx}>⬇ Excel</button>
      </div>
      {packAlerts.length > 0 && <div style={{ fontSize: 12, color: T.danger, background: T.dangerBg, border: "1px solid #fecaca", borderRadius: 8, padding: "8px 12px", marginBottom: 10 }}>
        <b>📦 {packAlerts.length} commande(s) hors colisage</b> — {op.status === "ouverte" ? "la pharmacie devra corriger avant de pouvoir modifier sa commande" : "opération fermée aux pharmacies : rouvrez-la pour qu'elles corrigent, ou voyez avec elles"} :
        {packAlerts.map(({ p, iss }) => <div key={p.id}>• {p.name} : {iss.map(x => `${x.line.name} — ${slotName(x.slot_id)} : ${x.qty} u. (${x.text})`).join(" ; ")}</div>)}
      </div>}
      {s.orphans > 0 && <div style={{ fontSize: 12, color: T.warn, marginBottom: 10 }}>⚠️ {s.orphans} quantité(s) enregistrée(s) ne comptent plus (produit, date ou pharmacie retirés).</div>}
      {s.total_tier && <JaugeOperation op={{ ...op, phase: operationPhase(op) }} tier={s.total_tier} closed={operationClosed(op)} />}
      {s.gifts?.group?.tiers?.length > 0 && <CadeauxOperation op={op} state={s.gifts.group} basis={s.gifts.basis} closed={operationClosed(op)} frozen={!!op.po_odoo_id || !!op.po_created_at || !!detail.triggers?.length} />}
      {!!op.gifts?.tiers?.length && <p style={{ color: T.inkSoft }}>Total cadeaux : {s.gifts?.total_qty || 0} — {(s.gifts?.products || []).map(p => giftOffer(p.gift, p.qty)).join(" · ") || "aucun cadeau gagné"}</p>}
      {s.objective && !objectiveDuplicatesTotal(op, detail.lines) && <div style={{ marginBottom: 14 }}><Objective o={s.objective} /></div>}
      <div style={{ overflowX: "auto", marginBottom: 16 }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead><tr><th style={th}>Produit</th>{usedSlots.map(sl => <th key={sl.id} style={{ ...th, textAlign: "right" }}>{sl.label}</th>)}<th style={{ ...th, textAlign: "right" }}>Facturées</th><th style={{ ...th, textAlign: "right" }}>UG</th><th style={th}>Palier atteint</th><th style={th}>Prochain palier</th></tr></thead>
          <tbody>
            {detail.lines.map(l => {
              const q = s.group[l.id] || 0;
              const p = op.tier_mode === "individuel" ? null : priceLine(op, l, q, q, Object.values(s.group).reduce((a, q) => a + q, 0));
              return (
                <tr key={l.id}>
                  <td style={td}>{l.name}</td>
                  {usedSlots.map(sl => <td key={sl.id} style={{ ...td, textAlign: "right" }}>{s.groupBySlot[l.id]?.[sl.id] || ""}{s.groupFreeBySlot?.[l.id]?.[sl.id] ? <span style={{ color: T.ok }}> +{s.groupFreeBySlot[l.id][sl.id]}</span> : null}</td>)}
                  <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{q}</td>
                  <td style={{ ...td, textAlign: "right", color: T.ok, fontWeight: 700 }}>{s.groupFree?.[l.id] ? `+${s.groupFree[l.id]}` : ""}</td>
                  <td style={td}>{op.tier_mode === "individuel" ? "par pharmacie" : [p.invoicePct ? `−${fr(round2(p.invoicePct))} %` : "", p.ug.free ? `${p.ug.free} UG` : ""].filter(Boolean).join(" · ") || "—"}</td>
                  <td style={{ ...td, color: T.teal }}>{op.tier_mode === "individuel" ? "" : p.nextInvoiceTier ? `encore ${p.nextInvoiceTier.missing} → ${op.total_tiers?.length ? "remises produit" : "remise totale"} −${fr(round2(p.nextInvoiceTier.totalPct ?? p.nextInvoiceTier.pct))} %` : p.ug.next ? `encore ${p.ug.next.missing} → +${p.ug.next.gain} UG` : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead><tr><th style={th}>Pharmacie</th><th style={th}>Statut</th><th style={{ ...th, textAlign: "right" }}>Unités</th><th style={{ ...th, textAlign: "right" }}>Brut HT</th><th style={{ ...th, textAlign: "right" }}>RFA</th><th style={{ ...th, textAlign: "right" }}>Coop.</th><th style={{ ...th, textAlign: "right" }}>Net HT</th><th style={{ ...th, textAlign: "right" }}>Frais</th><th style={{ ...th, textAlign: "right" }}>Total HT</th>{!!op.gifts?.tiers?.length && <th style={th}>Cadeau</th>}<th style={th}>Source</th></tr></thead>
          <tbody>
            {s.pharmacies.map(p => (
              <tr key={p.id}>
                <td style={td}><b>{p.name}</b>{isElixir(p.id) && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, background: T.mint, color: T.teal, borderRadius: 99, padding: "1px 7px" }}>STOCK · BON LABO, SANS DEVIS</span>}</td>
                <td style={td}>{p.totals ? <span style={{ color: T.ok, fontWeight: 700 }}>✓ {dfr(p.order.confirmed_at)}{p.order.email_sent_at ? " ✉️" : ""}</span> : <span style={{ color: T.inkMute }}>pas encore</span>}</td>
                {p.totals ? (<>
                  <td style={{ ...td, textAlign: "right" }}>{p.totals.units}{p.totals.freeUnits ? <span style={{ color: T.ok }}> +{p.totals.freeUnits} UG</span> : null}</td><td style={{ ...td, textAlign: "right" }}>{eur(p.totals.gross)}</td>
                  <td style={{ ...td, textAlign: "right" }}>{p.totals.rfaValue ? eur(p.totals.rfaValue) : ""}</td><td style={{ ...td, textAlign: "right" }}>{p.totals.coop ? eur(p.totals.coop) : ""}</td>
                  <td style={{ ...td, textAlign: "right" }}>{eur(p.totals.net)}</td><td style={{ ...td, textAlign: "right" }}>{eur(p.totals.fee)}</td>
                  <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{eur(p.totals.totalHT)}</td>
                </>) : <td style={td} colSpan={7} />}
                {!!op.gifts?.tiers?.length && <td style={td}>{p.gift?.qty > 0 ? `${giftOffer(p.gift.gift, p.gift.qty)} (0 €)${p.gift_equivalent != null ? ` · ≈ ${p.gift_equivalent} % de remise` : ""}` : "—"}</td>}
                <td style={td}>{!p.totals ? "" : p.order.source === "fichier" ? `📄 ${p.order.file_name || "fichier"}` : "formulaire"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Bon de commande labo et commandes clients ──
function Fulfilment({ detail, call, refresh, dirty }) {
  const [busy, setBusy] = useState("");
  const [out, setOut] = useState(null);
  const [jobs, setJobs] = useState({});          // slotId → état du déclenchement en arrière-plan
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const op = detail.op;
  const s = detail.summary;
  const slots = [{ id: IMMEDIATE_SLOT, label: (op.delivery_slots || []).length ? "Livraison immédiate (produits en stock)" : "Livraison à réception", date: null }, ...(op.delivery_slots || []).map(x => ({ id: x.id, label: x.label || "Livraison", date: x.date }))];
  const count = (sl) => {
    const need = s.pharmacies.filter(p => !isElixir(p.id) && p.totals && Object.values(p.bySlot).some(x => (x[sl.id] || 0) > 0)).map(p => p.id);
    const done = new Set((detail.triggers || []).filter(t => t.slot_id === sl.id && t.odoo_sale_order_id).map(t => t.pharmacy_id));
    return { n: need.length, done: need.filter(id => done.has(id)).length };
  };
  const poll = useCallback(async (slotId) => {
    let failures = 0;
    for (let i = 0; i < 600 && alive.current; i++) {
      const st = await call(`action=trigger_status&id=${op.id}&slot_id=${encodeURIComponent(slotId)}`).catch(() => null);
      if (!alive.current) return;
      if (!st) { if (++failures >= 5) { setJobs(j => ({ ...j, [slotId]: { status: "inconnu", error: "Suivi interrompu (réseau) : rechargez pour voir l'état." } })); return; } }
      else { failures = 0; setJobs(j => ({ ...j, [slotId]: st })); if (st.status !== "en_cours") { refresh(); return; } }
      await new Promise(r => setTimeout(r, 2000));
    }
  }, [call, op.id, refresh]);
  // Reprendre le suivi d'un déclenchement déjà en cours (page rechargée)
  useEffect(() => {
    slots.forEach(sl => call(`action=trigger_status&id=${op.id}&slot_id=${encodeURIComponent(sl.id)}`).then(st => {
      if (st?.status && st.status !== "aucun") setJobs(j => ({ ...j, [sl.id]: st }));
      if (st?.status === "en_cours") poll(sl.id);
    }).catch(() => {}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [op.id]);
  const po = async () => {
    if (dirty) { setOut({ error: "Enregistrez d'abord vos modifications." }); return; }
    if (!window.confirm("Créer le bon de commande (brouillon) chez le fournisseur dans Odoo ?")) return;
    setBusy("po"); setOut(null);
    try { const r = await call(null, { action: "po_create", id: op.id }); setOut({ type: "po", ...r }); } catch (e) { setOut({ error: e.message }); }
    refresh();
    setBusy("");
  };
  const trigger = async (sl) => {
    if (dirty) { setOut({ error: "Enregistrez d'abord vos modifications." }); return; }
    if (!window.confirm(`Créer dans Odoo les devis des pharmacies pour « ${sl.label} » ? (stock reçu)`)) return;
    setBusy(sl.id); setOut(null);
    try { await call(null, { action: "trigger", id: op.id, slot_id: sl.id }); setJobs(j => ({ ...j, [sl.id]: { status: "en_cours", created: [], errors: [] } })); await poll(sl.id); }
    catch (e) { setOut({ error: e.message }); }
    setBusy("");
  };
  return (
    <div style={card}>
      <div style={h3}>Commandes Odoo</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "8px 0", flexWrap: "wrap" }}>
        <div style={{ fontSize: 13 }}><b>Bon de commande au laboratoire</b> {op.po_odoo_id ? <span style={{ color: T.ok }}>· créé (Odoo #{op.po_odoo_id}, le {dfr(op.po_created_at)})</span>
          : op.po_created_at ? <span style={{ color: T.warn }}>· création {Date.now() - Date.parse(op.po_created_at) > 2 * 60e3 ? "interrompue : relancez (le bon déjà créé sera retrouvé, pas de doublon)" : "en cours…"}</span>
          : <span style={{ color: T.inkMute }}>· quantités totales, une ligne par produit et par date de livraison</span>}</div>
        {!op.po_odoo_id && op.status === "cloturee" && (!op.po_created_at || Date.now() - Date.parse(op.po_created_at) > 2 * 60e3) &&
          <button type="button" style={btn("pri")} disabled={!!busy} onClick={po}>{busy === "po" ? "Création…" : op.po_created_at ? "Reprendre la création du bon" : "Créer le bon de commande"}</button>}
      </div>
      {slots.map(sl => {
        const { n, done } = count(sl);
        const job = jobs[sl.id];
        if (!n && !job) return null;
        const running = job?.status === "en_cours";
        return (
          <div key={sl.id} style={{ padding: "8px 0", borderTop: "1px solid var(--line-soft)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13 }}><b>{sl.label}</b>{sl.date ? ` · ${dfr(sl.date)}` : ""} · {n} pharmacie(s) · <span style={{ color: done >= n ? T.ok : T.warn }}>{done} devis créé(s)</span></div>
              {done < n && <button type="button" style={btn("ok")} disabled={!!busy || running} onClick={() => trigger(sl)}>{running ? `Création… ${(job.created || []).length + (job.errors || []).length}/${job.total || "?"}` : `Créer les commandes (${n - done})`}</button>}
            </div>
            {job && job.status !== "en_cours" && (
              <div style={{ fontSize: 12, marginTop: 6 }}>
                {job.error && <div style={{ color: T.danger }}>✕ {job.error}</div>}
                {(job.created || []).map(c => <div key={c.id} style={{ color: T.ok }}>✓ {c.name} : devis {c.so_name} ({eur(c.amount_ht)} HT){c.recovered ? " — retrouvé après interruption" : ""}</div>)}
                {(job.errors || []).map(c => <div key={c.id} style={{ color: T.danger }}>✕ {c.name} : {c.error}</div>)}
              </div>
            )}
          </div>
        );
      })}
      <div style={{ fontSize: 11, color: T.inkMute, marginTop: 6 }}>Les devis sont créés en brouillon dans Odoo sur la fiche client Elixir de chaque pharmacie : prix brut de l'offre et une remise unique qui regroupe remise sur facture, UG, RFA et coopération, frais de traitement inclus (remise arrondie à 2 décimales, comme dans Odoo). Vérifiez-les puis confirmez-les dans Odoo.</div>
      {out?.error && <div style={{ marginTop: 10 }}><Err text={out.error} /></div>}
      {out?.type === "po" && <div style={{ marginTop: 10, fontSize: 13, color: T.ok }}>✓ Bon {out.po_name} {out.reused ? "retrouvé" : "créé"} : {out.lines} ligne(s), {eur(out.amount_ht)} HT.{out.skipped?.length ? ` Sans fiche Odoo (non repris) : ${out.skipped.join(", ")}` : ""}</div>}
    </div>
  );
}

// ── Pharmacies autorisées à voir l'onglet ──
function AccessView({ access, setAccess, call, back, err, setErr }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState([]);
  const have = new Set(access.map(a => a.pharmacy_id));
  const search = async () => { try { setRes((await call(`action=pharmacies&q=${encodeURIComponent(q)}`)).pharmacies || []); } catch (e) { setErr(e.message); } };
  const add = async (p) => { try { setAccess((await call(null, { action: "access_add", pharmacies: [{ id: p.id, name: p.name, email: p.email, cip: p.cip }] })).access); } catch (e) { setErr(e.message); } };
  const del = async (a) => {
    if (!window.confirm(`Retirer l'accès de ${a.pharmacy_name} ? L'onglet disparaîtra de son menu.`)) return;
    try { setAccess((await call(null, { action: "access_remove", id: a.pharmacy_id })).access); } catch (e) { setErr(e.message); }
  };
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <button type="button" style={btn()} onClick={back}>← Opérations</button>
        <div style={{ fontSize: 20, fontWeight: 700, color: T.petrol }}>Pharmacies autorisées ({access.length})</div>
      </div>
      {err && <Err text={err} />}
      <div style={card}>
        <div style={{ fontSize: 12, color: T.inkMute, marginBottom: 10 }}>Seules ces pharmacies voient l'onglet « Commandes groupées » dans leur menu. Vous choisissez ensuite, opération par opération, celles qui participent.</div>
        {access.map((a, i) => (
          <div key={a.pharmacy_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderTop: i ? "1px solid var(--line-soft)" : "none", fontSize: 13, gap: 8 }}>
            <span><b>{a.pharmacy_name}</b> <span style={{ color: T.inkMute }}>{a.pharmacy_cip ? `CIP ${a.pharmacy_cip} · ` : ""}{a.email} · fiche Odoo {a.pharmacy_id}</span></span>
            <button type="button" style={{ ...btn("danger"), padding: "5px 10px" }} onClick={() => del(a)}>Retirer</button>
          </div>
        ))}
      </div>
      <div style={card}>
        <div style={{ display: "flex", gap: 8, maxWidth: 520 }}>
          <input style={IS} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === "Enter" && search()} placeholder="Nom, ville, CIP ou e-mail" aria-label="Chercher une pharmacie" />
          <button type="button" style={btn("pri")} onClick={search}>Chercher</button>
        </div>
        {res.map(p => (
          <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, padding: "6px 0", gap: 8 }}>
            <span>{p.name} <span style={{ color: T.inkMute }}>{p.ville}{p.cip ? ` · CIP ${p.cip}` : ""} · {p.emails.join(", ")}</span></span>
            <button type="button" style={{ ...btn(), padding: "5px 10px" }} disabled={have.has(p.id)} onClick={() => add(p)}>{have.has(p.id) ? "autorisée" : "＋ Autoriser"}</button>
          </div>
        ))}
        <div style={{ fontSize: 11, color: T.inkMute, marginTop: 8 }}>Seules les pharmacies clientes d'Elixir (société 2) apparaissent.</div>
      </div>
    </div>
  );
}
