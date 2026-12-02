// 02/12/2026 — Zineb : reconnaître les best-sellers dans la note libre du menu.
export const estBestSeller = (p) => /best[- ]?seller/i.test(p?.note || "");

export const cleLabo = (l) => String(l || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

export function labosDuMenu(products = []) {
  const cles = new Map(), parCle = new Map();
  for (const p of products) {
    const k = cleLabo(p.labo);
    cles.set(p, k);
    if (!k) continue;
    const e = parCle.get(k) || { cle: k, noms: {}, n: 0 };
    const nom = String(p.labo).replace(/\s+/g, " ").trim();
    e.n++; e.noms[nom] = (e.noms[nom] || 0) + 1;
    parCle.set(k, e);
  }
  const liste = [...parCle.values()].map(e => ({ cle: e.cle, n: e.n, nom: Object.keys(e.noms).sort((a, b) => e.noms[b] - e.noms[a])[0] }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
  return [cles, liste, new Map(liste.map(l => [l.cle, l.nom]))];
}

export function commandesLabo(isPromo, nombre) {
  return nombre >= (isPromo ? 2 : 1);
}

export function libellesLabo(isPromo) {
  return isPromo
    ? { nom: "Marque", tous: "Toutes les marques", absent: "Marque non renseignée", ordre: "Ordre du menu", pluriel: "Marques" }
    : { nom: "Laboratoire", tous: "Tous les laboratoires", absent: "Laboratoire non renseigné", ordre: "A–Z", pluriel: "Laboratoires" };
}

export function trierLabos(products, labos, cles, isPromo) {
  const rangs = new Map(labos.map((l, i) => [l.cle, i]));
  const rang = p => rangs.get(cles.get(p)) ?? labos.length;
  return [...products].sort((a, b) => rang(a) - rang(b) || (isPromo ? 0 : a.name.localeCompare(b.name, "fr")));
}

// 02/12/2026 — Zineb : détection légère, présentation chargée à la demande.
export const avecVueClient = cat => !!cat?.isPromo && (cat.products || []).some(p => /\bPVC\s*:?\s*\d[\d,.\s–-]*€/i.test(p.detail || ""));
