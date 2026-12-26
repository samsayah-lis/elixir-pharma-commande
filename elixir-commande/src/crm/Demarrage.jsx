import { Aide, Pastille, Squelette, Vide } from './ui';
import './accueil.css';

export default function Demarrage({ etat, naviguer, bandeau }) {
  if (etat?.chargement) return <Squelette lignes={4} />;
  if (etat?.erreur) return <p role="alert">Impossible de vérifier les étapes du démarrage.</p>;
  if (!etat || etat.termine) return null;
  const calcul = () => naviguer('Réglages', null, 'calcul');
  if (etat.schema === false) return <section className="crm-demarrage">
    <h2>Démarrage du CRM <Aide ecran="demarrage" /></h2>
    {!bandeau && <p>Script SQL non joué : le CRM fonctionne comme avant.</p>}
    <ol>
      <li><button onClick={calcul}>Script SQL à jouer</button><Pastille>À faire</Pastille></li>
      {["Historique chargé", "Équipe et répartition réglées", "Textes relus", "Objectifs validés",
        "Politique de confidentialité publiée (nécessaire pour les offres par WhatsApp et l'e-mail)", "Premier plan démarré"]
        .map(texte => <li key={texte}><button disabled>{texte}</button></li>)}
    </ol>
  </section>;
  if (!etat.etapes?.length) return <Vide action={calcul} libelle="État du calcul">Aucune étape disponible.</Vide>;
  const faites = etat.etapes.filter(e => e.fait).length;
  return <section className="crm-demarrage">
    <h2>Démarrage du CRM <Aide ecran="demarrage" /></h2>
    <p>{faites} sur {etat.etapes.length} étapes réalisées. Vous choisissez quand démarrer votre premier plan.</p>
    <ol>{etat.etapes.map(e => <li key={e.code}>
      <button onClick={() => naviguer(e.rubrique, null, e.sous_vue)}>{e.texte}</button>
      <Pastille ton={e.fait ? 'ok' : e.code === 'politique' ? 'info' : 'neutre'}>
        {e.fait ? 'Fait' : e.code === 'politique' ? 'Pour information' : 'À faire'}
      </Pastille>
    </li>)}</ol>
  </section>;
}

export { Demarrage as Vue };
