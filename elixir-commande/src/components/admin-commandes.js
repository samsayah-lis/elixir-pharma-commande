export function statutCommande(o) {
  if (o.processed) return "traitee";
  return (o.items || []).some(it => it?.synced_at || it?.handled_at) ? "partielle" : "attente";
}

export function alerteCommande(o) {
  return !o.processed && (["recommande", "double"].includes(o.avisAuto?.code) || o.source === "a_verifier");
}

const normaliser = valeur => String(valeur ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function filtrerCommandes(orders, { vue = "a_traiter", periode = "tout", origine = "", recherche = "" }, maintenant = Date.now()) {
  const mots = normaliser(recherche).split(/\s+/).filter(Boolean);
  const jour = new Date(maintenant).toDateString();
  return orders.filter(o => {
    if (vue === "a_traiter" && o.processed) return false;
    if (vue === "alertes" && !alerteCommande(o)) return false;
    if (vue === "partielles" && statutCommande(o) !== "partielle") return false;
    if (vue === "traitees" && !o.processed) return false;
    if (origine && (origine === "saisie" ? !o.enteredBy : o.source !== origine)) return false;
    if (periode !== "tout") {
      const date = new Date(o.date);
      if (!Number.isFinite(date.getTime())) return false;
      if (periode === "jour" && date.toDateString() !== jour) return false;
      // Fenêtres glissantes, bornes incluses ; « jour » suit le calendrier local.
      if (["7j", "30j"].includes(periode) && (date.getTime() < Number(maintenant) - parseInt(periode) * 86400000 || date.getTime() > Number(maintenant))) return false;
    }
    if (!mots.length) return true;
    const texte = normaliser([o.pharmacyName, o.pharmacyEmail, o.pharmacyCip, o.id,
      ...(o.items || []).flatMap(it => [it?.cip, it?.name, it?.synced_ref])].join(" "));
    return mots.every(mot => texte.includes(mot));
  });
}

export function compterVues(orders) {
  const compteurs = { a_traiter: 0, alertes: 0, partielles: 0, traitees: 0, toutes: orders.length };
  for (const o of orders) {
    compteurs[o.processed ? "traitees" : "a_traiter"]++;
    if (alerteCommande(o)) compteurs.alertes++;
    if (statutCommande(o) === "partielle") compteurs.partielles++;
  }
  return compteurs;
}

export function originesPresentes(orders, campagnes = []) {
  const libelles = new Map([["catalogue", "Site"], ["api", "API"], ["justificatif", "Justificatif labo"], ["a_verifier", "À vérifier"], ["saisie", "Saisie Elixir"]]);
  const nombres = new Map();
  for (const o of orders) {
    if (o.source) nombres.set(o.source, (nombres.get(o.source) || 0) + 1);
    if (o.enteredBy && o.source !== "saisie") nombres.set("saisie", (nombres.get("saisie") || 0) + 1);
  }
  const valeurs = [...libelles.keys(), ...nombres.keys()].filter((v, i, tous) => nombres.has(v) && tous.indexOf(v) === i);
  return valeurs.map(valeur => ({ valeur, libelle: libelles.get(valeur) || campagnes.find(c => c.id === valeur)?.name || valeur, n: nombres.get(valeur) }));
}
