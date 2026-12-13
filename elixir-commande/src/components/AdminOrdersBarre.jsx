import React from "react";
import { T, R } from "../theme.js";

export default function AdminOrdersBarre({ compteurs, filtres, onChange, origines, nombreAffiche, nombreFiltre }) {
  const actif = filtres.periode !== "tout" || filtres.origine || filtres.recherche;
  const champ = { padding:"8px 10px", border:`1px solid ${T.line}`, borderRadius:R.s, background:T.paper, color:T.ink, fontSize:13 };
  return (
    <div style={{marginBottom:14}}>
      <div role="group" aria-label="Vue des commandes" style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}>
        {[["a_traiter", "À traiter"], ["alertes", "Alertes"], ["partielles", "Partielles"], ["traitees", "Traitées"], ["toutes", "Toutes"]].map(([vue, libelle]) =>
          (["alertes", "partielles"].includes(vue) && !compteurs[vue]) ? null : (
            <button key={vue} className="ex-filtre" aria-pressed={filtres.vue === vue} onClick={() => onChange({vue})}
              style={{border:"none",borderRadius:20,padding:"7px 12px",cursor:"pointer",fontSize:12,fontWeight:700}}>{libelle} ({compteurs[vue]})</button>
          ))}
      </div>
      <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
        <input type="search" aria-label="Rechercher une commande" placeholder="Pharmacie, n° de commande, CIP, produit…" value={filtres.recherche}
          onChange={e => onChange({recherche:e.target.value})} style={{...champ,flex:"1 1 300px",minWidth:0}} />
        <label style={{fontSize:12,color:T.inkSoft}}>Période <select value={filtres.periode} onChange={e => onChange({periode:e.target.value})} style={champ}>
          <option value="tout">Tout</option><option value="jour">Aujourd’hui</option><option value="7j">7 derniers jours</option><option value="30j">30 derniers jours</option>
        </select></label>
        <label style={{fontSize:12,color:T.inkSoft}}>Origine <select value={filtres.origine} onChange={e => onChange({origine:e.target.value})} style={champ}>
          <option value="">Toutes</option>{origines.map(o => <option key={o.valeur} value={o.valeur}>{o.libelle} ({o.n})</option>)}
        </select></label>
        {actif && <button onClick={() => onChange({periode:"tout",origine:"",recherche:""})} style={{background:"none",border:"none",color:T.teal,textDecoration:"underline",cursor:"pointer",fontSize:12}}>Effacer les filtres</button>}
      </div>
      <div aria-live="polite" className="num" style={{fontSize:12,color:T.inkMute,marginTop:10}}>{nombreFiltre} commande(s) · {nombreAffiche} affichée(s)</div>
    </div>
  );
}
