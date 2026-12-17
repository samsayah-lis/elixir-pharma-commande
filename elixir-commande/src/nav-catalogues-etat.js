// Les accès directs respectent les mêmes droits et masquages que le panneau Outils.
export function repartirOutils(groupes, catalogue) {
  const cles = (groupes.find(g => g.title === "OUTILS")?.keys || []).filter(k => catalogue[k]);
  const directs = ["saisie", "groupees"].filter(k => cles.includes(k));
  return { directs, outils: cles.filter(k => !directs.includes(k)) };
}

// catalogues épinglés, dans l'ordre de la liste : la rubrique « Mes raccourcis » (la liste, elle, ne change pas d'ordre)
export function raccourcis(cles, epingles) {
  const selection = new Set(epingles);
  return cles.filter(c => selection.has(c));
}

export function nouveaux(cles, vus) {
  return vus === null ? [] : cles.filter(c => !vus.includes(c));
}

export function creerEtat(stockage) {
  const lireCle = cle => { try { return stockage?.getItem(cle); } catch { return null; } };
  const tableau = (cle, defaut) => {
    try {
      const valeur = JSON.parse(lireCle(cle));
      return Array.isArray(valeur) && valeur.every(c => typeof c === "string") ? [...new Set(valeur)] : defaut;
    } catch { return defaut; }
  };
  let etat = { replie: lireCle("nav_cat") === "0", epingles: tableau("nav_cat_epingles", []), vus: tableau("nav_cat_vus", null) };
  const abonnes = new Set();
  const changer = suite => {
    if (JSON.stringify(suite) === JSON.stringify(etat)) return;
    const avant = etat;
    etat = suite;
    for (const [champ, cle] of [["replie", "nav_cat"], ["epingles", "nav_cat_epingles"], ["vus", "nav_cat_vus"]]) {
      if (JSON.stringify(avant[champ]) === JSON.stringify(etat[champ])) continue;
      try { stockage?.setItem(cle, champ === "replie" ? (etat.replie ? "0" : "1") : JSON.stringify(etat[champ])); } catch { /* L'état en mémoire reste utilisable. */ }
    }
    abonnes.forEach(fn => fn());
  };
  return {
    lire: () => etat,
    abonner: fn => { abonnes.add(fn); return () => abonnes.delete(fn); },
    basculer: () => changer({ ...etat, replie: !etat.replie }),
    epingler: cle => changer({ ...etat, epingles: etat.epingles.includes(cle) ? etat.epingles.filter(c => c !== cle) : [...etat.epingles, cle] }),
    voir: cle => changer({ ...etat, vus: [...new Set([...(etat.vus || []), cle])] }),
    initialiser: cles => changer({ ...etat, vus: etat.vus === null ? [...cles] : etat.vus.filter(c => cles.includes(c)), epingles: etat.epingles.filter(c => cles.includes(c)) }),
  };
}
