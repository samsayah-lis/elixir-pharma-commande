// Normalisation seulement : aucune validation de clé ni consultation du catalogue.
export function codeProduit(texte) {
  if (typeof texte !== "string") return null;
  const code = texte.replace(/\s/g, "").replace(/^\x1d+/, "").replace(/^\][a-z]\d/i, "").replace(/^\x1d+/, "");
  if (/^(?:\d{13}|\d{12}|\d{7,8})$/.test(code)) return code;
  if (/^0\d{13}$/.test(code)) return code.slice(1);
  const gtin = /^01(\d{14})/.exec(code)?.[1];
  return gtin ? (gtin.startsWith("0") ? gtin.slice(1) : gtin) : null;
}
