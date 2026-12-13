import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const lignesValides = lignes => (Array.isArray(lignes) ? lignes : []).filter(l => typeof l?.cip === "string" && l.cip.trim());
export function trierAlertes(lignes) {
  const valides = lignesValides(lignes);
  const attente = valides.filter(l => !l.notified && !l.retour);
  return { actives: Object.fromEntries(attente.map(l => [l.cip, true])), retours: valides.filter(l => l.retour), attente };
}

const URL = "/.netlify/functions/restock-alert";
const ECHEC = "Alerte non enregistrée, réessayez";
export function useAlertesRetour({ appel, cip, email, identite }) {
  const pret = !!(identite && cip && String(cip) !== "0");
  // Un contexte neuf isole aussi les appels encore en vol de l'ancienne pharmacie.
  const contexte = useMemo(() => ({ lignes: [], enCours: {}, erreurs: {}, version: 0, modifications: {} }), [identite, cip]);
  const courant = useRef(contexte), appelRef = useRef(appel);
  courant.current = contexte; appelRef.current = appel;
  const [, actualiser] = useState(0);
  const publier = () => { if (courant.current === contexte) actualiser(n => n + 1); };
  const relire = useCallback(() => {
    if (!pret || contexte.lecture) return contexte.lecture;
    const version = contexte.version;
    // Les deux effets (identification et arrivée sur l'accueil) partagent cette lecture.
    contexte.lecture = Promise.resolve().then(async () => {
      try {
        if (courant.current !== contexte) return;
        const res = await appelRef.current(`${URL}?pharmacy_cip=${encodeURIComponent(cip)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (courant.current === contexte) {
          // Une lecture lente ne doit pas annuler un POST/DELETE accepté entre-temps.
          const modifies = l => contexte.modifications[l.cip] > version;
          contexte.lignes = [...lignesValides(data).filter(l => !modifies(l)), ...contexte.lignes.filter(modifies)];
          actualiser(n => n + 1);
        }
      } catch { /* La prochaine arrivée sur l'accueil permettra une nouvelle lecture. */ }
      finally { contexte.lecture = null; }
    });
    return contexte.lecture;
  }, [contexte, cip, pret]);
  useEffect(() => {
    courant.current = contexte;
    relire();
    return () => { courant.current = null; };
  }, [contexte, relire]);
  const enregistrer = async (produit, activer) => {
    const id = produit.cip;
    if (!pret || courant.current !== contexte || !id || contexte.enCours[id]) return false;
    contexte.enCours[id] = true; delete contexte.erreurs[id]; publier();
    try {
      const res = await appelRef.current(activer ? URL : `${URL}?pharmacy_cip=${encodeURIComponent(cip)}&cip=${encodeURIComponent(id)}`, activer ? {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pharmacy_cip: cip, pharmacy_email: email, cip: id, product_name: produit.name }),
      } : { method: "DELETE" });
      if (courant.current !== contexte) return false;
      if (!res.ok) {
        contexte.erreurs[id] = res.status === 401 ? "Reconnectez-vous pour gérer vos alertes" : ECHEC;
        return false;
      }
      contexte.modifications[id] = ++contexte.version;
      contexte.lignes = contexte.lignes.filter(l => l.cip !== id);
      if (activer) contexte.lignes.push({ cip: id, product_name: produit.name, notified: false, retour: false });
      return true;
    } catch { if (courant.current === contexte) contexte.erreurs[id] = ECHEC; return false; }
    finally { contexte.enCours[id] = false; publier(); }
  };
  const { actives } = trierAlertes(contexte.lignes);
  return { ...contexte, actives, pret, relire, basculer: produit => enregistrer(produit, !actives[produit.cip]), retirer: id => enregistrer({ cip: id }, false) };
}
