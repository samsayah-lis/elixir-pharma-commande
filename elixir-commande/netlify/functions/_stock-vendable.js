// Lecture commune au panier, à l’envoi automatique et au retour en stock.
import { COMPANY_ID } from "./_odoo-rpc.js";

export async function stockVendableLots(lire, cips) {
  const xs = [...new Set(cips.map(String))].filter(c => /^\d{13}$/.test(c));
  const out = new Map(xs.map(c => [c, 0]));
  out.produits = new Map(xs.map(c => [c, []]));
  out.fiches = new Map(xs.map(c => [c, []]));
  if (!xs.length) return out;
  const context = { allowed_company_ids: [COMPANY_ID], company_id: COMPANY_ID };
  const [produits, quants] = await Promise.all([
    lire("product.product", "search_read", [["|", ["barcode", "in", xs], ["default_code", "in", xs]]],
      { fields: ["id", "barcode", "default_code", "sale_ok"], context }),
    lire("stock.quant", "read_group", [
      [["company_id", "=", COMPANY_ID], ["location_id.usage", "=", "internal"],
        ["location_id.do_not_export", "=", false], ["location_id.scrap_location", "=", false],
        "|", ["product_id.barcode", "in", xs], ["product_id.default_code", "in", xs]],
      ["quantity:sum", "reserved_quantity:sum"], ["product_id"]], { lazy: false, context }),
  ]);
  if (!Array.isArray(produits) || !Array.isArray(quants)) throw new Error("stock Odoo illisible");
  const stocks = new Map(quants.map(q => [q.product_id[0], Number(q.quantity) - Number(q.reserved_quantity)]));
  const vendables = produits.filter(p => p.sale_ok !== false);
  for (const c of xs) {
    out.fiches.set(c, produits.filter(p => p.default_code === c || p.barcode === c).map(p => p.id));
    const references = vendables.filter(p => p.default_code === c);
    const designes = references.length ? references : vendables.filter(p => p.barcode === c);
    out.produits.set(c, designes.map(p => p.id));
    out.set(c, designes.reduce((s, p) => s + (stocks.get(p.id) ?? 0), 0));
  }
  return out;
}
