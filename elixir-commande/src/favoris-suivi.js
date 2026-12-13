const valide = code => typeof code === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(code);
const codes = liste => new Set([...liste].filter(valide));
const identiques = (a, b) => a.size === b.size && [...a].every(code => b.has(code));

export function ecart(avant, apres) {
  const a = codes(avant), b = codes(apres);
  return { plus: [...b].filter(code => !a.has(code)), moins: [...a].filter(code => !b.has(code)) };
}

export function composer(ancien, nouveau) {
  const plus = codes(nouveau.plus), moins = codes(nouveau.moins);
  return {
    plus: [...new Set([...codes(ancien.plus)].filter(code => !moins.has(code)).concat([...plus]))],
    moins: [...new Set([...codes(ancien.moins)].filter(code => !plus.has(code)).concat([...moins]))],
  };
}

export function appliquer(liste, { plus = [], moins = [] }) {
  const cible = new Set(liste);
  for (const code of plus) if (valide(code)) cible.add(code);
  for (const code of moins) if (valide(code)) cible.delete(code);
  return cible;
}

export function creerSuivi({ appel, stockage, maintenant }) {
  let actif;
  // Un stockage bloqué ne doit jamais interrompre les favoris en mémoire.
  const stock = (methode, ...args) => { try { return stockage[methode](...args); } catch { return undefined; } };
  const courant = s => actif === s && !s.arrete;
  const attente = s => stock("setItem", s.cle + "_attente", JSON.stringify(ecart(s.connu, s.favoris)));
  const memoriser = s => {
    if (s.arrete) return;
    let d;
    if (s.pret) d = ecart(s.connu, s.favoris);
    else if (stock("getItem", s.cle + "_sync") === "1") d = composer(s.attenteDepart, ecart(s.depart, s.favoris));
    else return;
    if (d.plus.length || d.moins.length) stock("setItem", s.cle + "_attente", JSON.stringify(d));
    else stock("removeItem", s.cle + "_attente");
  };
  const termine = s => {
    stock("setItem", s.cle + "_sync", "1");
    stock("removeItem", s.cle + "_attente");
  };
  const adopter = (s, cible) => {
    // Les anciens codes non synchronisables restent strictement locaux.
    for (const code of s.favoris) if (!valide(code)) cible.add(code);
    if (identiques(cible, s.favoris)) return;
    s.favoris = cible;
    stock("setItem", s.cle, JSON.stringify([...cible]));
    try { s.ecrire(new Set(cible)); } catch { /* Le consommateur ne bloque pas le suivi. */ }
  };
  const reponse = (s, r) => {
    if (r?.status === 401 || r?.status === 403 || r?.json?.disponible === false) s.arrete = true;
    return courant(s) && r?.status === 200 && r.json?.disponible === true && Array.isArray(r.json.cips);
  };

  async function pousser(s) {
    if (!courant(s) || !s.pret || s.lecture || s.envoi) return;
    s.envoi = true;
    try {
      while (courant(s)) {
        const envoye = new Set(s.favoris), d = ecart(s.connu, envoye);
        if (!d.plus.length && !d.moins.length) { termine(s); break; }
        attente(s);
        let connu;
        for (const [action, liste] of [["ajouter", d.plus], ["retirer", d.moins]]) {
          for (let i = 0; i < liste.length; i += 200) {
            const r = await appel({ action, cips: liste.slice(i, i + 200) });
            if (!courant(s)) return;
            if (!reponse(s, r)) { attente(s); return; }
            connu = codes(r.json.cips);
          }
        }
        s.connu = connu;
        adopter(s, appliquer(connu, ecart(envoye, s.favoris)));
        termine(s);
      }
    } catch { if (courant(s)) attente(s); }
    finally { s.envoi = false; }
  }

  async function lire(s, retour = false) {
    if (!courant(s) || s.lecture || s.envoi) return;
    s.lecture = true;
    s.relecture = retour;
    try {
      s.derniereLecture = maintenant();
      const r = await appel(null);
      if (!courant(s)) return;
      if (!reponse(s, r)) { s.echecLecture = maintenant(); return; }
      const serveur = codes(r.json.cips);
      let cible;
      if (retour) cible = appliquer(serveur, ecart(s.connu, s.favoris));
      else {
        cible = new Set(serveur);
        if (stock("getItem", s.cle + "_sync") !== "1") {
          for (const code of codes(s.depart)) cible.add(code);
        } else {
          cible = appliquer(cible, s.attenteDepart);
        }
        cible = appliquer(cible, ecart(s.depart, s.favoris));
      }
      s.connu = serveur;
      s.pret = true;
      s.echecLecture = null;
      adopter(s, cible);
    } catch { if (courant(s)) { try { s.echecLecture = maintenant(); } catch {} } }
    finally { s.lecture = false; }
    if (courant(s) && s.echecLecture === null) await pousser(s);
  }

  function suivre(cle, favoris, ecrire) {
    try {
      if (!actif || actif.cle !== cle) {
        let attenteDepart = { plus: [], moins: [] };
        try {
          const d = JSON.parse(stock("getItem", cle + "_attente") || "null");
          if (d && Array.isArray(d.plus) && Array.isArray(d.moins)) attenteDepart = d;
        } catch { /* Une attente illisible équivaut à une attente vide. */ }
        actif = { cle, depart: new Set(favoris), favoris: new Set(favoris), ecrire, attenteDepart,
          connu: new Set(), pret: false, lecture: false, envoi: false, arrete: false, echecLecture: null };
        memoriser(actif);
        void lire(actif);
        return;
      }
      const s = actif;
      s.favoris = new Set(favoris);
      s.ecrire = ecrire;
      memoriser(s);
      if (!courant(s) || s.lecture || s.envoi) return;
      if (s.echecLecture !== null) {
        if (maintenant() - s.echecLecture >= 60000) void lire(s, s.relecture);
      } else if (s.pret) void pousser(s);
    } catch { /* suivre est appelé depuis un effet : aucune exception sortante. */ }
  }

  function auRetour() {
    try {
      const s = actif;
      if (s && courant(s) && s.pret && !s.lecture && !s.envoi
        && maintenant() - s.derniereLecture > 300000
        && (s.echecLecture === null || maintenant() - s.echecLecture >= 60000)) void lire(s, true);
    } catch {}
  }
  return { suivre, auRetour };
}
