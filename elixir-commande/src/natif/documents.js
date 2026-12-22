import { plugin } from "./detection.js";

function nomDocument(nom) {
  return (typeof nom === "string" ? nom.replace(/[/\\\x00-\x1f\x7f-\x9f]/g, "").replace(/\.\./g, "").trim().slice(0, 120) : "") || "document.pdf";
}

export async function ouvrirDocument(blob, nom) {
  try {
    if (blob.size > 15 * 1024 * 1024) return { ok: false, message: "Ce document dépasse la taille maximale de 15 Mo." };
    nom = nomDocument(nom);
    const data = await new Promise((resolve, reject) => {
      const lecteur = new FileReader();
      lecteur.onload = () => resolve(lecteur.result.split(",")[1]);
      lecteur.onerror = () => reject(new Error("Lecture impossible"));
      lecteur.onabort = () => reject(new Error("Lecture annulée"));
      lecteur.readAsDataURL(blob);
    });
    const { uri } = await plugin("Filesystem").writeFile({ path: "documents/" + nom, data, directory: "CACHE", recursive: true });
    try {
      await plugin("FileViewer").openDocumentFromLocalPath({ path: uri });
    } catch {
      // pas de visionneuse pour ce type : feuille de partage ; la refermer sans rien choisir n'est pas une erreur
      try { await plugin("Share").share({ title: nom, files: [uri], dialogTitle: "Ouvrir avec" }); }
      catch (e) { if (!/cancel|annul/i.test(`${e?.code || ""} ${e?.message || ""}`)) throw e; }
    }
    return { ok: true };
  } catch {
    return { ok: false, message: "Impossible d'ouvrir le document : réessayez." };
  }
}

export async function viderDocuments() {
  try { await plugin("Filesystem").rmdir({ path: "documents", directory: "CACHE", recursive: true }); } catch { /* cache absent ou pont indisponible */ }
}
