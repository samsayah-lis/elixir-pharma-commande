import React from "react";
import { CroixElixir } from "../../icons.jsx";

export default function PaysageLivraison() {
  return <svg className="acc-liv-paysage" viewBox="0 0 480 240" aria-hidden="true" focusable="false">
    {/* Ciel transparent et silhouettes lointaines. */}
    <circle cx="279" cy="49" r="32" fill="#f2e7c8" opacity="0.9" />
    <g fill="#fbfcfc" opacity="0.55">
      <rect x="69" y="38" width="54" height="10" rx="5" />
      <rect x="84" y="31" width="25" height="14" rx="7" />
      <rect x="376" y="25" width="49" height="9" rx="4.5" />
    </g>
    <g fill="#537f72" opacity="0.24">
      <path d="M0 188V111H24V83H60V102H79V66H109V188ZM113 188V90H153V55H176V43H192V55H202V188Z" />
      <path d="M208 188V71H237V91H259V64H296V188ZM399 188V79H427V52H452V92H480V188Z" />
    </g>
    {/* Façades : deux voisins et trois étages au-dessus de la pharmacie. */}
    <g fill="#a8c9b9">
      <rect x="128" y="105" width="72" height="92" rx="3" />
      <rect x="210" y="88" width="84" height="109" rx="3" />
    </g>
    <rect x="306" y="50" width="118" height="147" rx="4" fill="#d3e6df" />
    <g fill="#537f72">
      <rect x="125" y="101" width="78" height="5" rx="2" />
      <rect x="207" y="84" width="90" height="5" rx="2" />
      <rect x="302" y="46" width="126" height="6" rx="2" />
      {[118, 142, 166].map(y => <g key={y}>
        <rect x="140" y={y} width="15" height="14" rx="2" /><rect x="173" y={y} width="15" height="14" rx="2" />
      </g>)}
      {[101, 127, 153].map(y => <g key={y}>
        <rect x="224" y={y} width="17" height="17" rx="2" /><rect x="263" y={y} width="17" height="17" rx="2" />
      </g>)}
      {[64, 90, 116].map(y => <g key={y}>
        <rect x="319" y={y} width="19" height="17" rx="2" /><rect x="355" y={y} width="19" height="17" rx="2" />
        <rect x="391" y={y} width="19" height="17" rx="2" />
      </g>)}
    </g>
    {/* quelques fenêtres éclairées : seul accent chaud avec le logo et le soleil */}
    <g fill="#ecdcae">
      <rect x="173" y="142" width="15" height="14" rx="2" /><rect x="263" y="101" width="17" height="17" rx="2" />
      <rect x="355" y="90" width="19" height="17" rx="2" /><rect x="391" y="116" width="19" height="17" rx="2" />
    </g>
    <g fill="#285557">
      <rect x="311" y="148" width="108" height="49" rx="2" />
      <rect x="307" y="140" width="116" height="10" rx="2" />
      <path d="M424 113h18v4h-18Z" />
    </g>
    <g fill="#a8c9b9">
      <rect x="317" y="155" width="57" height="35" rx="2" /><rect x="381" y="155" width="31" height="42" rx="2" />
    </g>
    <path d="M322 159h26l-26 26ZM386 159h16l-16 17Z" fill="#d3e6df" />
    <path d="M349 155v35M405 174v9" stroke="#285557" strokeWidth="3" strokeLinecap="round" />
    <rect x="433" y="102" width="30" height="30" rx="5" fill="#d3e6df" />
    <path d="M443 106h10v6h6v10h-6v6h-10v-6h-6v-10h6Z" fill="#3c8869" />
    {/* Trottoir, chaussée et mobilier, derrière le véhicule. */}
    <rect y="195" width="480" height="45" rx="10" fill="#537f72" />
    <path d="M10 195h460a10 10 0 0 1 10 10v2H0v-2a10 10 0 0 1 10-10Z" fill="#a8c9b9" />
    <path d="M24 229h432" stroke="#d3e6df" strokeWidth="3" strokeDasharray="23 18" />
    <g fill="none" stroke="#285557" strokeWidth="3" strokeLinecap="round">
      <path d="M91 195V104q0-9 9-9h13M58 195v-48M449 195v-38" />
      <path d="M329 199v-10M430 199v-10" />
    </g>
    <rect x="101" y="94" width="18" height="5" rx="2.5" fill="#285557" />
    <g fill="#537f72">
      <rect x="39" y="126" width="38" height="48" rx="19" /><rect x="433" y="142" width="32" height="37" rx="16" />
    </g>
    <g fill="#a8c9b9">
      <rect x="42" y="126" width="20" height="37" rx="10" /><rect x="436" y="142" width="16" height="29" rx="8" />
    </g>
    <ellipse cx="197" cy="216" rx="103" ry="7" fill="#0f2d3d" opacity="0.16" />
    {/* Utilitaire orienté à droite : largeur 196, roues sur la chaussée à y=219. */}
    <rect x="99" y="139" width="132" height="66" rx="8" fill="#0f2d3d" />
    <path d="M231 152h30q7 0 11 7l19 27v19h-60Z" fill="#fbfcfc" />
    <path d="M239 159h21l17 24h-38Z" fill="#d3e6df" />
    <path d="M239 190h10" stroke="#537f72" strokeWidth="3" strokeLinecap="round" />
    <rect x="275" y="179" width="10" height="5" rx="2" fill="#285557" />
    <rect x="285" y="191" width="6" height="5" rx="2" fill="#d3e6df" />
    <rect x="97" y="201" width="196" height="8" rx="3" fill="#0f2d3d" />
    <CroixElixir x="111" y="158" taille={28} style={{ color: "#d7bb7f" }} />
    <text x="150" y="178" fill="#d7bb7f" fontSize="16" fontWeight="600" letterSpacing="2" style={{ fontFamily: "var(--sans)" }}>ELIXIR</text>
    <g fill="#0f2d3d">
      <circle cx="128" cy="207" r="12" /><circle cx="264" cy="207" r="12" />
    </g>
    <g fill="#a8c9b9">
      <circle cx="128" cy="207" r="6" /><circle cx="264" cy="207" r="6" />
    </g>
  </svg>;
}
