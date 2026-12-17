import React, { useState } from "react";
import { giftEquivalentDisabled, giftEquivalentPercent } from "../gp-pricing.js";
import { fmtEur } from "../theme.js";
import { Icone } from "../icons.jsx";
import { giftLabel, giftOffer } from "../gp-display.js";

const n = v => Number(v || 0).toLocaleString("fr-FR");
const units = v => `${n(v)} unité${v === 1 ? "" : "s"}`;
export function PhotoCadeau({ gift, className = "" }) {
  const [failed, setFailed] = useState(null);
  const url = gift?.image_url;
  return <span className={`gp-gift-photo ${className}`} aria-hidden="true">{url && failed !== url
    ? <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} />
    : <Icone nom="carton" taille={44} />}</span>;
}

// Calcul fourni par allocateGifts/giftFor : aucune estimation locale par arrondi.
export default function JaugeCadeaux({ op, state, share = null, basis = null, ownBasis = null, mine = 0, closed = false, frozen = false }) {
  if (!state?.tiers?.length) return null;
  const individual = op.tier_mode === "individuel", last = state.tiers.at(-1), next = state.next;
  const product = id => op.gifts?.products?.find(p => p.id === id);
  const highest = product(last.gift_id), current = state.qty > 0 ? state.gift : highest;
  const future = next && product(next.gift_id);
  const heading = state.qty > 0 ? giftOffer(current, state.qty) : closed ? "Aucun cadeau gagné" : `Jusqu'à ${giftOffer(highest, last.qty)}`;
  const pendingRefs = state.tier && state.missingRefs > 0;
  const message = pendingRefs ? `Plus que ${n(state.missingRefs)} référence${state.missingRefs === 1 ? "" : "s"} différente${state.missingRefs === 1 ? "" : "s"} pour débloquer les cadeaux`
    : next ? `Plus que ${units(state.missing)}` : "Tous les cadeaux sont gagnés";
  const detail = pendingRefs || !next ? "" : `pour que ${individual ? "vous gagniez" : "le groupe gagne"} ${giftOffer(future, next.qty)}`;
  const tiers = next && next.min_qty > last.min_qty ? [...state.tiers, next] : state.tiers;
  const position = tiers.reduce((a, t, i) => a + Math.max(0, Math.min(1, (state.units - (i ? tiers[i - 1].min_qty : 0)) / (t.min_qty - (i ? tiers[i - 1].min_qty : 0)))), 0) / tiers.length * 100;
  const disabled = giftEquivalentDisabled(op);
  const atTier = t => disabled ? null : giftEquivalentPercent(product(t?.gift_id)?.value, t?.qty, basis?.average == null ? null : basis.average * t.min_qty);
  const bestTier = state.tiers.reduce((best, t) => (atTier(t) ?? -1) > (atTier(best) ?? -1) ? t : best, last);
  const headerPercent = disabled ? null : state.qty > 0 ? giftEquivalentPercent(current?.value, state.qty, individual ? basis?.orderAmount : basis?.amount) : closed ? null : atTier(bestTier);
  const ownPercent = disabled ? null : giftEquivalentPercent(share?.gift?.value, share?.qty, ownBasis?.orderAmount);
  const nextPercent = next ? atTier(next) : null;
  const showNote = headerPercent !== null || (mine > 0 && ownPercent !== null) || (!closed && !!detail && nextPercent !== null) || tiers.some(t => atTier(t) !== null);
  const noteGift = state.qty > 0 ? current : product(bestTier.gift_id);
  const provisional = !frozen && !["commandee", "terminee", "annulee"].includes(op.status);
  return <section className="gp-gifts" aria-label={individual ? "Vos cadeaux" : "Cadeaux du groupe"}>
    <style>{styles}</style>
    <div className="gp-gifts__head">
      <PhotoCadeau gift={highest} className="gp-gifts__hero" />
      <div><div className="gp-gifts__label">{state.qty > 0 ? individual ? "Déjà gagné par vous" : "Déjà gagné par le groupe" : "Cadeaux offerts"}</div>
        <strong className="gp-gifts__headline" aria-live="polite" aria-atomic="true">{heading}</strong>
        {headerPercent !== null && <p><b>{state.qty > 0 ? `Soit l'équivalent d'environ ${headerPercent} % de remise` : `Soit l'équivalent d'une remise allant jusqu'à environ ${headerPercent} %`}</b></p>}
        {Number(current?.pvp_ttc) > 0 && <p>À revendre au prix conseillé de <b>{fmtEur(current.pvp_ttc)} TTC</b>.</p>}
      </div>
    </div>
    {!closed && <div className="gp-gifts__message" role="status" aria-atomic="true"><strong>{message}</strong>{detail && <span>{detail}{nextPercent !== null && `, soit l’équivalent d’environ ${nextPercent} % de remise`}</span>}</div>}
    <div className="gp-gifts__progress" role="progressbar" aria-label={individual ? "Progression de vos cadeaux" : "Progression des cadeaux du groupe"}
      aria-valuemin={0} aria-valuemax={tiers.at(-1).min_qty} aria-valuenow={Math.min(state.units, tiers.at(-1).min_qty)}
      aria-valuetext={`${units(state.units)}. ${heading}.${closed ? "" : ` ${message} ${detail}`}`}>
      <span className="gp-gifts__cursor" aria-hidden="true" style={{ left: `clamp(38px, ${position}%, calc(100% - 38px))` }}>{n(state.units)} u.</span>
      <div className="gp-gifts__track" aria-hidden="true">{tiers.map((t, i) => {
        const start = i ? tiers[i - 1].min_qty : 0;
        return <span key={t.min_qty}><i style={{ width: `${Math.max(0, Math.min(1, (state.units - start) / (t.min_qty - start))) * 100}%` }} /></span>;
      })}</div>
    </div>
    <ol className="gp-gifts__tiers">{tiers.map(t => {
      const percent = atTier(t);
      const hit = t.min_qty === state.tier?.min_qty, past = state.tier && t.min_qty < state.tier.min_qty;
      return <li key={t.min_qty} className="gp-gifts__tier" data-hit={hit && !pendingRefs} data-past={!!past} data-next={!closed && t.min_qty === next?.min_qty} aria-current={hit ? "step" : undefined}>
        <PhotoCadeau gift={product(t.gift_id)} />
        <div><b>{giftLabel(product(t.gift_id), t.qty)}</b><small>{units(t.min_qty)}</small>{percent !== null && <span className="gp-gifts__badge" aria-label={`équivalent à environ ${percent} % de remise`}>≈ −{percent} %</span>}</div>
        {hit && !pendingRefs && <span className="gp-gifts__check" aria-label="Palier actuel"><Icone nom="coche" taille={16} /></span>}
      </li>;
    })}</ol>
    {share && mine > 0 && <div className="gp-gifts__share" aria-live="polite" aria-atomic="true">
      {share.qty > 0 ? <><PhotoCadeau gift={share.gift} /><div><span>Votre part pour vos {units(mine)} :</span><strong>{giftOffer(share.gift, share.qty)}</strong>{ownPercent !== null && <strong className="gp-gifts__equivalent" aria-label={`équivalent à environ ${ownPercent} % de remise sur votre commande`}>Équivaut à environ {ownPercent} % de remise</strong>}</div>
        {Number(share.gift?.pvp_ttc) > 0 && <div className="gp-gifts__resale"><span>À la revente</span><strong>{fmtEur(share.qty * share.gift.pvp_ttc)} <small>TTC</small></strong></div>}</>
        : <p>{closed ? `Aucun cadeau pour vos ${units(mine)}.` : <>Pas encore de cadeau pour vos {units(mine)} : {individual ? "augmentez vos quantités." : "augmentez vos quantités ou attendez que le groupe progresse."}</>}</p>}
    </div>}
    {showNote && basis && <p className="gp-gifts__note">Équivalent remise : valeur des cadeaux au tarif HT ({fmtEur(noteGift.value)}), rapportée à la valeur totale des produits reçus.{basis.hasExcluded && " Les paliers portent sur les produits qui comptent pour les cadeaux."}{basis.noDiscount && " Aucune remise n'est déduite de la facture."}</p>}
    {provisional && <p className="gp-gifts__estimate">Estimation : les cadeaux gagnés et votre part peuvent encore évoluer jusqu'à la commande au laboratoire.</p>}
  </section>;
}
const styles = `
.gp-gifts{min-width:0;box-sizing:border-box;color:var(--ink);background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:24px;font-variant-numeric:tabular-nums}
.gp-gifts *{box-sizing:border-box}.gp-gifts p{margin:0;font-size:15px;line-height:1.45;color:var(--ink-soft)}
.gp-gifts__head{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:28px;align-items:center}
.gp-gift-photo{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:78px;height:56px;color:var(--ink-soft)}.gp-gift-photo img{display:block;max-width:100%;max-height:100%;object-fit:contain}
.gp-gifts__hero{width:100%;height:176px}.gp-gifts__hero svg{width:84px;height:84px}.gp-gifts__label{font-size:15px;font-weight:600;color:var(--ink-soft)}
.gp-gifts__headline{display:block;font-size:38px;line-height:1.12;letter-spacing:-.025em;color:var(--petrol);margin:4px 0 8px;overflow-wrap:anywhere}
.gp-gifts__message{border:2px solid var(--or-fonce);border-radius:14px;padding:14px 18px;margin-top:20px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;background:var(--surface)}
.gp-gifts__message strong{font-size:25px;color:var(--petrol);letter-spacing:-.02em}.gp-gifts__message span{font-size:16px}
.gp-gifts__progress{position:relative;padding-top:40px;margin-top:14px}.gp-gifts__cursor{position:absolute;top:0;transform:translateX(-50%);border:1px solid var(--line-field);background:var(--surface);border-radius:99px;padding:5px 12px;font-size:13px;font-weight:700;color:var(--petrol);white-space:nowrap;max-width:100%}
.gp-gifts__track{display:flex;gap:3px;border-radius:99px;overflow:hidden}.gp-gifts__track>span{flex:1;height:18px;background:var(--sand)}.gp-gifts__track i{display:block;height:100%;background:var(--ok)}
.gp-gifts__tiers{display:flex;gap:8px;margin:10px 0 0;padding:0;list-style:none}.gp-gifts__tier{flex:1;min-width:0;position:relative;text-align:center;border:1px solid var(--line);border-radius:12px;padding:12px 6px 10px;color:var(--ink-soft);overflow-wrap:anywhere}
.gp-gifts__tier .gp-gift-photo{margin:auto;max-width:100%}.gp-gifts__tier b{display:block;font-size:15px;margin-top:9px}.gp-gifts__tier small{font-size:12px}
.gp-gifts__tier[data-hit=true]{color:var(--ok);border-color:var(--ok)}.gp-gifts__tier[data-next=true]{border:2px solid var(--or-fonce);padding:11px 5px 9px;color:var(--ink)}
.gp-gifts__tier[data-past=true]{border-style:dashed;color:var(--ink-soft)}.gp-gifts__tier[data-past=true] .gp-gift-photo{opacity:.5}.gp-gifts__check{position:absolute;top:6px;right:6px;color:var(--ok)}
.gp-gifts__share{display:flex;align-items:center;gap:16px;border:1px solid var(--line-field);border-radius:14px;padding:12px 18px;margin-top:16px;flex-wrap:wrap;overflow-wrap:anywhere}
.gp-gifts__share>div{min-width:0}.gp-gifts__share span{font-size:13px;color:var(--ink-soft)}.gp-gifts__share strong{display:block;font-size:24px;color:var(--petrol);letter-spacing:-.01em}.gp-gifts__share small{font-size:13px;font-weight:500;color:var(--ink-soft)}.gp-gifts__resale{margin-left:auto;text-align:right}
.gp-gifts__badge{display:table;margin:6px auto 0;padding:3px 8px;border:1px solid var(--line-field);border-radius:99px;background:var(--surface);color:var(--petrol);font-size:13px;font-weight:700;white-space:nowrap}
.gp-gifts__share .gp-gifts__equivalent{margin-top:8px;font-size:22px;line-height:1.3}.gp-gifts .gp-gifts__note{margin-top:14px;font-size:12px}
.gp-gifts .gp-gifts__estimate{margin-top:12px;font-size:12px}
@media(max-width:600px){.gp-gifts{padding:16px;border-radius:16px}.gp-gifts__head{grid-template-columns:minmax(0,1fr);gap:12px}.gp-gifts__hero{height:150px}.gp-gifts__headline{font-size:29px}.gp-gifts__message{display:block;padding:12px 14px}.gp-gifts__message strong{display:block;font-size:23px}.gp-gifts__message span{font-size:14px}.gp-gifts__tiers{flex-direction:column;gap:6px}.gp-gifts__tier{display:flex;align-items:center;gap:12px;text-align:left;padding:6px 12px!important}.gp-gifts__tier .gp-gift-photo{margin:0;width:64px;height:44px}.gp-gifts__badge{margin-left:0}.gp-gifts__tier b{margin:0;padding-right:14px}.gp-gifts__check{top:17px}.gp-gifts__share{padding:12px;gap:10px}.gp-gifts__share>.gp-gift-photo{width:56px;height:40px}.gp-gifts__share>.gp-gift-photo+div{flex:1}.gp-gifts__share strong{font-size:20px}.gp-gifts__share .gp-gifts__equivalent{font-size:17px;margin-top:4px}.gp-gifts__resale{margin:0;text-align:left;width:100%}}
`;
