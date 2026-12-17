// Validation et projection publique des cadeaux. Aucune écriture ni appel externe.
import { fail } from "./_gp.js";

export function cleanGifts(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw fail("Cadeaux : configuration invalide.");
  if (!Object.keys(input).length) return {};
  const integer = (v, min) => (typeof v === "number" || typeof v === "string" && v.trim() !== "") && Number.isSafeInteger(Number(v)) && Number(v) >= min;
  if (!integer(input.min_refs ?? 0, 0)) throw fail("Cadeaux : min_refs doit être un entier positif ou nul.");
  if (input.repeat !== undefined && typeof input.repeat !== "boolean") throw fail("Cadeaux : repeat doit être un booléen.");
  if (!Array.isArray(input.products) || !Array.isArray(input.tiers)) throw fail("Cadeaux : listes de produits et de paliers requises.");
  const ids = new Set();
  const products = input.products.map(p => {
    const id = String(p?.id ?? "").trim(), cip = String(p?.cip ?? "").replace(/\s/g, ""), name = String(p?.name ?? "").trim();
    if (!id || ids.has(id) || !cip || !name) throw fail("Cadeaux : identifiant unique, CIP et désignation requis pour chaque article.");
    ids.add(id);
    const price = (v) => (typeof v === "number" || typeof v === "string" && v.trim() !== "") && Number.isFinite(Number(v)) && Number(v) >= 0;
    if (!price(p.value) || !price(p.pvp_ttc)) throw fail("Cadeaux : valeur et prix public doivent être positifs ou nuls.");
    if (p.vat_rate != null && p.vat_rate !== "" && !price(p.vat_rate)) throw fail("Cadeaux : TVA invalide.");
    const image_url = String(p.image_url || "").trim();
    if (image_url) {
      let url; try { url = new URL(image_url); } catch { /* rejet ci-dessous */ }
      if (url?.protocol !== "https:" || !url.hostname) throw fail("Cadeaux : l'image doit être vide ou une URL https://.");
    }
    if (p.odoo_product_id != null && !integer(p.odoo_product_id, 1)) throw fail("Cadeaux : fiche Odoo invalide.");
    const labels = {};
    for (const key of ["label", "label_plural"]) if (p[key] != null && String(p[key]).trim()) {
      if (typeof p[key] !== "string" || p[key].trim().length > 80) throw fail("Cadeaux : libellé court limité à 80 caractères.");
      labels[key] = p[key].trim();
    }
    return { id, cip, name, ...labels, value: Number(p.value), pvp_ttc: Number(p.pvp_ttc),
      vat_rate: p.vat_rate == null || p.vat_rate === "" ? null : Number(p.vat_rate),
      odoo_product_id: p.odoo_product_id == null ? null : Number(p.odoo_product_id), image_url };
  });
  let previous = 0;
  const tiers = input.tiers.map(t => {
    if (!integer(t?.min_qty, 1) || Number(t.min_qty) <= previous) throw fail("Cadeaux : seuils entiers positifs strictement croissants requis.");
    if (!integer(t.qty, 1)) throw fail("Cadeaux : quantité entière strictement positive requise.");
    if (!ids.has(String(t.gift_id))) throw fail("Cadeaux : article du palier inconnu.");
    previous = Number(t.min_qty);
    return { min_qty: previous, gift_id: String(t.gift_id), qty: Number(t.qty) };
  });
  if (!products.length && !tiers.length && !Number(input.min_refs ?? 0) && !input.repeat) return {};
  return { min_refs: Number(input.min_refs ?? 0), repeat: input.repeat === true, products, tiers };
}

// Les liens entre paliers et produits restent exploitables, avec des clés locales à la réponse.
export function publicGifts(config) {
  if (!config || !Object.keys(config).length) return {};
  const ids = new Map((config.products || []).map((p, i) => [p.id, `gift-${i + 1}`]));
  return { min_refs: config.min_refs, repeat: config.repeat,
    products: (config.products || []).map(p => ({ id: ids.get(p.id), cip: p.cip, name: p.name, value: p.value,
      pvp_ttc: p.pvp_ttc, vat_rate: p.vat_rate, image_url: p.image_url, ...(p.label ? { label: p.label } : {}), ...(p.label_plural ? { label_plural: p.label_plural } : {}) })),
    tiers: (config.tiers || []).map(t => ({ min_qty: t.min_qty, gift_id: ids.get(t.gift_id), qty: t.qty })) };
}

export const usedGiftProducts = op => (op.gifts?.products || []).filter(p => op.gifts.tiers?.some(t => t.gift_id === p.id));
