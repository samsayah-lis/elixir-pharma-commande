import { plugin } from "./detection.js";
import { codeProduit } from "./code-lu.js";

// Android : l'autorisation est demandée par la coquille avant d'ouvrir le lecteur, dont la fenêtre de refus est en
// anglais (texte figé dans la bibliothèque). Coquille absente ou en erreur : le lecteur fait sa propre demande.
async function cameraRefusee() {
  try {
    const coquille = plugin("Coquille");
    if (!coquille?.camera) return false;
    return (await coquille.camera())?.camera !== "granted";
  } catch { return false; }
}

export async function scanner() {
  try {
    if (await cameraRefusee()) return { refuse: true };
    const resultat = await plugin("CapacitorBarcodeScanner").scanBarcode({
      hint: 17,
      scanInstructions: "Visez le code-barres ou le Datamatrix de la boîte",
      scanButton: false,
      scanText: " ",
      cameraDirection: 1,
      scanOrientation: 3,
      android: { scanningLibrary: "mlkit" },
    });
    const code = codeProduit(resultat?.ScanResult);
    if (!code) return { inconnu: true };
    try { await plugin("Haptics")?.notification({ type: "SUCCESS" }); } catch { /* facultatif */ }
    return { code };
  } catch (e) {
    const message = `${e?.code || ""} ${e?.message || ""}`;
    if (message.includes("OS-PLUG-BARC-0006")) return { annule: true };
    if (message.includes("OS-PLUG-BARC-0007")) return { refuse: true };
    return { erreur: true };
  }
}
