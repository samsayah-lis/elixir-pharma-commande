import React, { useEffect, useRef, useState } from "react";
import { priceOrder, totalTierFor } from "../gp-pricing.js";
import { fmtEur } from "../theme.js";
import { Icone } from "../icons.jsx";

const n = v => Number(v).toLocaleString("fr-FR");
const pct = v => `−${n(v)}\u00a0%`;
const units = v => `${n(v)} unité${v > 1 ? "s" : ""}`;
const sum = qs => Object.values(qs || {}).reduce((a, q) => a + Number(q || 0), 0);

// Seule la remise sur le total change ; les produits et les UG gardent leur base actuelle.
export function gainsPalier(op, lines, calc, view) {
  const mine = calc.mine, group = calc.group, individual = op.tier_mode === "individuel";
  const at = rate => {
    const scenario = { ...op, total_tiers: rate ? [{ min_qty: 1, pct: rate }] : [] };
    const noCoop = qs => priceOrder({ ...scenario, coop_mode: "aucune" }, lines, qs, group).totals.net;
    const base = individual ? (view.others_net || 0) + noCoop(mine)
      : noCoop(Object.fromEntries(lines.map(l => [l.id, Math.max(0, (group[l.id] || 0) - (view.coop_excluded?.[l.id] || 0))])));
    return priceOrder(scenario, lines, mine, group, { feePct: view.fee_pct, groupNetAfterRfa: base,
      free: Object.fromEntries(calc.summary.rows.map(r => [r.line.id, r.free])) }).totals.totalHT;
  };
  const current = calc.summary.totals.totalHT;
  return { together: individual ? 0 : Math.max(0, at(totalTierFor(op, sum(mine)).pct) - current) };
}

// Aucun accès réseau : utilisable dans une commande, le suivi admin ou le banc.
export default function JaugeGroupe({ op, tier, calc, lines = [], view = {}, closed = false }) {
  const individual = op.tier_mode === "individuel", mine = calc ? sum(calc.mine) : null;
  const j = tier || totalTierFor(op, individual ? mine : sum(calc?.group));
  const previous = useRef({ id: op.id, pct: j.pct, mine });
  const [unlocked, setUnlocked] = useState(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = { id: op.id, pct: j.pct, mine };
    setUnlocked(null);
    if (closed || before.id !== op.id || mine == null || mine <= before.mine || j.pct <= before.pct) return;
    setUnlocked(j.pct);
    const timer = setTimeout(() => setUnlocked(null), 3000);
    return () => clearTimeout(timer);
  }, [op.id, j.pct, mine, closed]);
  if (!j.tiers.length) return null;
  const next = j.next, last = j.tiers.at(-1), gains = calc && mine > 0 ? gainsPalier(op, lines, calc, view) : null;
  const label = individual ? "Votre remise" : "Remise du groupe";
  const upcoming = op.phase === "a_venir";
  const invitation = upcoming ? (op.start_date ? `Ouverture le ${new Date(op.start_date + "T00:00:00").toLocaleDateString("fr-FR")}` : "Les commandes ouvriront prochainement") : null;
  const message = closed && !j.pct ? "Aucune remise atteinte" : closed ? `${individual ? "Remise obtenue" : "Remise obtenue par le groupe"} : ${pct(j.pct)}`
    : next ? `Plus que ${units(next.missing)} pour passer ${individual ? "à" : "tout le groupe à"} ${pct(next.pct)}`
      : `Remise maximale atteinte : ${pct(j.pct)}${individual ? "" : " pour tout le groupe"}`;
  const reached = j.tier?.min_qty;
  // Position visuelle : chaque intervalle garde la même largeur, quel que soit son seuil.
  const position = j.tiers.reduce((a, t, i) => a + Math.max(0, Math.min(1, (j.units - (i ? j.tiers[i - 1].min_qty : 0)) / (t.min_qty - (i ? j.tiers[i - 1].min_qty : 0)))), 0) / j.tiers.length * 100;
  const saved = gains?.together > 0.004;
  return <section className="gp-jauge ex-clair" aria-label={label}>
    <style>{styles}</style>
    <div className="gp-jauge__head">
      <div className="gp-jauge__result">
        <div className="gp-jauge__label">{closed ? individual ? "Remise obtenue" : "Remise obtenue par le groupe" : label}</div>
        <strong className="gp-jauge__rate" data-first={!j.pct}>{j.pct ? pct(j.pct) : closed ? "Aucune remise atteinte" : <>Première remise<br />à {units(j.tiers[0].min_qty)}</>}</strong>
        {!individual && view.ordered_count > 0 && <div className="gp-jauge__count"><Icone nom="groupe" taille={18} />{n(view.ordered_count)} pharmacie{view.ordered_count > 1 ? "s ont" : " a"} déjà commandé</div>}
      </div>
      {!closed && <div className="gp-jauge__message" aria-live="polite">
        <strong>{next ? `Plus que ${units(next.missing)}` : "Remise maximale atteinte"}</strong>
        <span>{next ? `pour passer ${individual ? "à" : "tout le groupe à"} ${pct(next.pct)}` : `${pct(j.pct)}${individual ? "" : " pour tout le groupe"}`}</span>
      </div>}
    </div>
    <div className="gp-jauge__progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={last.min_qty} aria-valuenow={Math.min(j.units, last.min_qty)}
      aria-valuetext={`${units(j.units)}, ${j.pct ? pct(j.pct) : closed ? "Aucune remise atteinte" : "pas encore de remise"}. ${message}`}>
      <div className="gp-jauge__cursor" aria-hidden="true" style={{ left: `clamp(38px, ${position}%, calc(100% - 38px))` }}>{n(j.units)} u.</div>
      <div className="gp-jauge__track" aria-hidden="true">{j.tiers.map((t, i) => {
        const start = i ? j.tiers[i - 1].min_qty : 0, span = t.min_qty - start;
        const fill = Math.max(0, Math.min(1, (j.units - start) / span)) * 100;
        const other = Math.max(0, Math.min(1, (j.units - (mine || 0) - start) / span)) * 100;
        return <div key={t.min_qty} className="gp-jauge__rail"><i style={{ width: `${fill}%` }} /><b style={{ left: `${other}%`, width: `${fill - other}%` }} /></div>;
      })}</div>
    </div>
    <div className="gp-jauge__marks" aria-hidden="true">{j.tiers.map((t, i) => {
      const show = i === 0 || t.min_qty === reached || t.min_qty === next?.min_qty || t === last;
      return <div key={t.min_qty} className="gp-jauge__mark" data-mobile={show} data-next={!closed && t.min_qty === next?.min_qty} data-max={t === last} data-hit={j.units >= t.min_qty} data-flash={unlocked === t.pct}>
        <span className="gp-jauge__symbol">{t === last ? <><Icone nom="favori" taille={14} /> Max</> : j.units >= t.min_qty ? <Icone nom="coche" taille={16} epaisseur={3} /> : null}{t === last && j.units >= t.min_qty && <Icone nom="coche" taille={14} />}</span>
        <b>{pct(t.pct)}</b><small>{n(t.min_qty)} u.</small>
      </div>;
    })}</div>
    {mine != null && mine > 0 && <div className="gp-jauge__meta" data-notice={unlocked != null && !closed}>
      <div className="gp-jauge__mine">dont vos {units(mine)}</div>
      {!closed && <div className="gp-jauge__notice" role="status">
        <span className="gp-jauge__notice-space" aria-hidden="true">Palier −100,00 % débloqué{individual ? "" : " pour tout le groupe"} !</span>
        <span className="gp-jauge__notice-text" style={{ visibility: unlocked == null ? "hidden" : "visible" }}>Palier {pct(unlocked ?? j.pct)} débloqué{individual ? "" : " pour tout le groupe"} !</span>
      </div>}
    </div>}
    {(saved || (!closed && next && calc && !mine)) && <div className="gp-jauge__gains">
      {saved && <div className="gp-jauge__tile"><span>Déjà économisé grâce au groupe</span><strong>{fmtEur(gains.together)} <small>HT</small></strong></div>}
      {!closed && next && calc && !mine && <div className="gp-jauge__tile gp-jauge__invite"><Icone nom="groupe" taille={22} /><span>{invitation || <>Ajoutez vos quantités : chaque unité rapproche {individual ? "votre commande" : "tout le groupe"} de <b>{pct(next.pct)}</b></>}</span></div>}
    </div>}
  </section>;
}

// Chargés avec la jauge pour préserver le budget du bundle initial.
const styles = `
.gp-jauge{min-width:0;box-sizing:border-box;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:24px 24px 12px;font-variant-numeric:tabular-nums}
.gp-jauge__head{display:grid;grid-template-columns:1fr 1.15fr;gap:24px;align-items:center}.gp-jauge__result{min-width:0}
.gp-jauge__label{font-size:15px;font-weight:600;color:var(--ink-soft)}
.gp-jauge__rate{display:block;color:var(--petrol);font-size:52px;line-height:1.15;letter-spacing:-.03em;margin:4px 0 8px}.gp-jauge__rate[data-first=true]{font-size:30px;letter-spacing:-.02em}
.gp-jauge__count{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink-soft)}.gp-jauge__count svg{flex-shrink:0}
.gp-jauge__message{background:var(--surface);color:var(--ink);border:2px solid var(--or-fonce);border-radius:14px;padding:18px 20px;line-height:1.4}
.gp-jauge__message strong{display:block;color:var(--petrol);font-size:28px;line-height:1.2;margin-bottom:6px;letter-spacing:-.02em}.gp-jauge__message span{font-size:16px}
.gp-jauge__progress{position:relative;padding-top:42px;margin-top:18px}
.gp-jauge__cursor{position:absolute;top:0;transform:translateX(-50%);border-radius:99px;background:var(--surface);color:var(--petrol);border:1px solid var(--line-field);padding:6px 12px;font-size:13px;font-weight:700;white-space:nowrap;box-shadow:var(--shadow-1)}
.gp-jauge__cursor:after{content:'';position:absolute;left:calc(50% - 4px);bottom:-4px;width:8px;height:8px;background:var(--surface);border-right:1px solid var(--line-field);border-bottom:1px solid var(--line-field);transform:rotate(45deg)}
.gp-jauge__track{display:flex;gap:3px;border-radius:99px;overflow:hidden;background:var(--sand)}
.gp-jauge__rail{flex:1;min-width:0;height:20px;position:relative;background:var(--sand);overflow:hidden}
.gp-jauge__rail i,.gp-jauge__rail b{position:absolute;height:100%;left:0;top:0;background:var(--ok)}.gp-jauge__rail b{background:var(--or);box-shadow:inset 1px 0 var(--ink),inset -1px 0 var(--ink)}
.gp-jauge__marks{display:flex;gap:3px;margin-top:8px}.gp-jauge__mark{flex:1;min-width:0;text-align:center;padding:5px 0;border-radius:10px;font-size:14px;border:1px solid transparent;background:var(--surface);color:var(--ink-soft)}
.gp-jauge__mark b{display:block;white-space:nowrap}.gp-jauge__mark small{display:block;font-size:12px;margin-top:3px;white-space:nowrap}
.gp-jauge__symbol{height:20px;display:flex;align-items:center;justify-content:center;gap:3px;font-size:11px}
.gp-jauge__mark[data-hit=true]{color:var(--ok)}.gp-jauge__mark[data-next=true]{background:var(--surface);border:2px solid var(--or-fonce);padding:4px 0;color:var(--ink)}
.gp-jauge__mark[data-max=true]{border-color:var(--petrol);color:var(--petrol)}.gp-jauge__mark[data-max=true][data-hit=true]{color:var(--ok)}.gp-jauge__mark[data-max=true][data-next=true]{border-color:var(--or-fonce);color:var(--ink)}
.gp-jauge__meta{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);align-items:center;gap:8px;margin-top:8px}.gp-jauge__mine{display:flex;align-items:center;gap:7px;font-size:12px;color:var(--ink-soft)}.gp-jauge__mine:before{content:'';width:10px;height:10px;border-radius:50%;background:var(--or);flex-shrink:0}
.gp-jauge__gains{display:flex;gap:12px;margin-top:16px;flex-wrap:wrap}.gp-jauge__tile{flex:0 1 calc(50% - 6px);min-width:0;border:1px solid var(--line-field);background:var(--surface);border-radius:12px;padding:14px 16px;line-height:1.4}
.gp-jauge__tile>span{font-size:13px;color:var(--ink-soft)}.gp-jauge__tile strong{display:block;font-size:30px;color:var(--petrol);margin-top:4px;line-height:1.25}.gp-jauge__tile strong small{font-size:13px;color:var(--ink-soft);font-weight:500}
.gp-jauge__invite{display:flex;gap:12px;align-items:center}.gp-jauge__invite svg{flex-shrink:0;color:var(--petrol)}.gp-jauge__invite>span{font-size:15px;color:var(--ink)}
.gp-jauge__notice{display:grid;min-width:0;max-width:100%;justify-self:end;font-size:13px;text-align:center;line-height:20px}.gp-jauge__notice span{grid-area:1/1;border:1px solid var(--or-fonce);background:var(--surface);color:var(--ink);border-radius:8px;padding:3px 10px;font-weight:700}.gp-jauge__notice-space{visibility:hidden}
@keyframes gp-palier{50%{transform:translateY(-3px);box-shadow:0 0 0 2px var(--or-clair)}}
@media(prefers-reduced-motion:no-preference){.gp-jauge__mark[data-flash=true]{animation:gp-palier .6s ease 2}}
@media(max-width:600px){.gp-jauge{padding:16px 16px 10px;border-radius:16px}.gp-jauge__head{grid-template-columns:minmax(0,1fr);gap:14px}.gp-jauge__rate{font-size:44px}.gp-jauge__rate[data-first=true]{font-size:26px}.gp-jauge__message{padding:14px 16px}.gp-jauge__message strong{font-size:25px}.gp-jauge__message span{font-size:14px}.gp-jauge__mark[data-mobile=false]{display:none}.gp-jauge__mark{font-size:13px}.gp-jauge__mark small{font-size:11px}.gp-jauge__gains{gap:8px}.gp-jauge__tile{padding:12px;flex-basis:100%}.gp-jauge__meta{grid-template-columns:minmax(0,1fr);gap:0}.gp-jauge__meta .gp-jauge__mine,.gp-jauge__meta .gp-jauge__notice{grid-area:1/1}.gp-jauge__meta .gp-jauge__notice{justify-self:stretch}.gp-jauge__meta[data-notice=true] .gp-jauge__mine{visibility:hidden}.gp-jauge__tile strong{font-size:28px}}
`;
