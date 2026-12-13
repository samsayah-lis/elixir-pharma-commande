export const MAX_CARTES = 8;
export const LONGUEURS = { titre: 60, texte: 120, badge: 24 };

export function imageValide(url, dev = false) {
  const propre = typeof url === "string" ? url.trim() : "";
  return /^https:\/\/[^\s"'()<>\\]+$/.test(propre) || (dev && /^\/banc-photos\/[^\s"'()<>\\]+$/.test(propre)) ? propre : "";
}

const texte = valeur => String(valeur ?? "").replace(/\s+/g, " ").trim();
export function normaliserCartes(liste, dev = false) {
  if (!Array.isArray(liste)) return [];
  return liste.filter(c => c && typeof c.menu === "string" && c.menu.trim()).slice(0, MAX_CARTES).map(c => ({
    menu: texte(c.menu),
    ...Object.fromEntries(Object.entries(LONGUEURS).map(([champ, max]) => [champ, texte(c[champ]).slice(0, max)])),
    image: imageValide(c.image, dev), remplir: !!c.remplir,
  }));
}

export function sansEmoji(label) {
  return (typeof label === "string" ? label : "")
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3]/gu, "").replace(/\s+/g, " ").trim();
}

export function cartesVisibles(liste, catalogue, menusVisibles, dev = false) {
  const menus = new Set(menusVisibles || []);
  return normaliserCartes(liste, dev).filter(c => Object.hasOwn(catalogue || {}, c.menu) && catalogue[c.menu] && menus.has(c.menu))
    .map(c => ({ ...c, titreAffiche: c.titre || sansEmoji(catalogue[c.menu].label), promo: !!catalogue[c.menu].isPromo }));
}
