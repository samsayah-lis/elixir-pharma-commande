import { couper, texteNet, lienValide } from "../../src/notifications/regles.js";

// Limite de débit par instance (comme limiteDebit de chat.js) : cle → [max, fenêtre en s]
export function creerLimiteur() {
  const compteurs = new Map();
  return (cle, max, fenetreS, t = Date.now()) => {
    let e = compteurs.get(cle);
    if (!e || t > e.fin) {
      if (compteurs.size > 5000) for (const [k, v] of compteurs) if (t > v.fin) compteurs.delete(k);
      e = { n: 0, fin: t + fenetreS * 1000 };
      compteurs.set(cle, e);
    }
    return ++e.n <= max ? 0 : Math.max(1, Math.ceil((e.fin - t) / 1000));   // 0 : admis ; sinon secondes à attendre
  };
}

// ── Charge utile (lue par public/sw.js) ──
// { v, categorie, titre, corps, url (chemin du site), tag, id, ts } ; ≤ 3 000 octets (limite des services push : 4 Ko chiffrés)
// Option serveur réservée aux alertes admin : seul le chemin exact /admin est ajouté.
export function charge({ categorie = null, titre, corps, url, tag, id } = {}, ts = Date.now(), { admin = false } = {}) {
  const c = { v: 1, categorie: categorie || null, titre: couper(texteNet(titre), 80) || "Elixir Pharma", corps: couper(texteNet(corps), 240),
    url: admin === true && url === "/admin" ? "/admin" : lienValide(url) || "/" };
  const t = etiquette(tag, 64);
  if (t) c.tag = t;
  if (id) c.id = String(id).slice(0, 64);
  c.ts = ts;
  const texte = JSON.stringify(c);
  if (Buffer.byteLength(texte) > 3000) throw new Error("notification trop longue");
  return texte;
}
export const etiquette = (v, n) => String(v ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, n) || null;
