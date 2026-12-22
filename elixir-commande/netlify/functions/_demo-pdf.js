import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";
import { OFFICINE } from "../../src/demo/jeu.js";
// Standard Helvetica : ponctuation typographique conservée quand WinAnsi la connaît.
const net = s => String(s ?? "").replace(/[\u202f\u2009]/g, " ").replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
  .replace(/[^\u0020-\u00ff€’“”–—…]/g, "?");
const montant = n => n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export async function pdfSpecimen(commande, maintenant = new Date()) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("SPECIMEN"); pdf.setSubject("Document d'exemple — compte de relecture");
  pdf.setCreationDate(new Date(maintenant)); pdf.setModificationDate(new Date(maintenant));
  const font = await pdf.embedFont(StandardFonts.Helvetica), gras = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595.28, 841.89]);
  const texte = (s, x, y, size = 10, bold = false) => page.drawText(net(s), { x, y, size, font: bold ? gras : font });
  page.drawText("SPÉCIMEN", { x: 85, y: 480, size: 74, font: gras, rotate: degrees(40), color: rgb(0.75, 0.75, 0.75), opacity: 0.6 });
  texte("Document d'exemple — compte de relecture", 36, 796, 17, true);
  texte(OFFICINE.name, 36, 765); texte(`${OFFICINE.cip} — ${OFFICINE.ville}`, 36, 749);
  texte(commande.reference, 36, 721, 12, true);
  texte(`Date : ${String(commande.date).slice(0, 10)}`, 350, 721);
  texte("Désignation", 36, 692, 9, true); texte("Quantité", 385, 692, 9, true); texte("Prix", 453, 692, 9, true); texte("Total", 518, 692, 9, true);
  let y = 674, somme = 0;
  for (const l of (commande.items || []).slice(0, 40)) {
    let nom = net(l.name);
    while (font.widthOfTextAtSize(nom, 8) > 335) nom = nom.slice(0, -2) + "…";
    texte(nom, 36, y, 8); texte(l.qty, 395, y, 8); texte(`${montant(l.pn)} €`, 447, y, 8); texte(`${montant(l.total)} €`, 510, y, 8);
    somme += l.total; y -= 13;
  }
  texte(`Total d'exemple : ${montant(somme)} €`, 345, y - 18, 10, true);
  texte("Aucune commande n'a été transmise.", 36, 67, 12, true);
  return pdf.save({ useObjectStreams: false });
}
