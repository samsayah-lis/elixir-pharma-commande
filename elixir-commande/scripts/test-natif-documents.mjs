import assert from "node:assert/strict";
import { scanner } from "../src/natif/scanner.js";
import { ouvrirDocument, viderDocuments } from "../src/natif/documents.js";

const ancienWindow = globalThis.window, ancienReader = globalThis.FileReader;
const plugins = {};
globalThis.window = { Capacitor: { Plugins: plugins } };
// FileReader de test : conversion réelle des octets du Blob, sans disque ni réseau.
globalThis.FileReader = class {
  readAsDataURL(blob) {
    blob.arrayBuffer().then(buffer => {
      this.result = "data:application/pdf;base64," + Buffer.from(buffer).toString("base64");
      this.onload();
    }).catch(() => this.onerror());
  }
};
try {
  let options, haptique = 0;
  plugins.CapacitorBarcodeScanner = { async scanBarcode(o) { options = o; return { ScanResult: "]d2010340099999991717291231", format: 1 }; } };
  plugins.Haptics = { async notification(o) { assert.deepEqual(o, { type: "SUCCESS" }); haptique++; } };
  assert.deepEqual(await scanner(), { code: "3400999999917" });
  assert.equal(haptique, 1);
  assert.deepEqual(options, { hint: 17, scanInstructions: "Visez le code-barres ou le Datamatrix de la boîte", scanButton: false, scanText: " ", cameraDirection: 1, scanOrientation: 3, android: { scanningLibrary: "mlkit" } });
  plugins.Haptics.notification = async () => { throw new Error("indisponible"); };
  assert.deepEqual(await scanner(), { code: "3400999999917" });
  delete plugins.Haptics;
  assert.deepEqual(await scanner(), { code: "3400999999917" });
  for (const [code, resultat] of [["OS-PLUG-BARC-0006", { annule: true }], ["OS-PLUG-BARC-0007", { refuse: true }], ["autre", { erreur: true }]]) {
    for (const e of [{ code }, new Error("Pont : " + code)]) {
      plugins.CapacitorBarcodeScanner.scanBarcode = async () => { throw e; };
      assert.deepEqual(await scanner(), resultat);
    }
  }
  plugins.CapacitorBarcodeScanner.scanBarcode = async () => ({ ScanResult: "https://exemple.invalid" });
  assert.deepEqual(await scanner(), { inconnu: true });
  delete plugins.CapacitorBarcodeScanner;
  assert.deepEqual(await scanner(), { erreur: true });

  const blob = new Blob(["PDF fictif é"], { type: "application/pdf" });
  const uri = "file:///cache/documents/document.pdf";
  let ecriture, ouverture, partage, suppression;
  plugins.Filesystem = {
    async writeFile(o) { ecriture = o; return { uri }; },
    async rmdir(o) { suppression = o; },
  };
  plugins.FileViewer = { async openDocumentFromLocalPath(o) { ouverture = o; } };
  plugins.Share = { async share(o) { partage = o; } };
  assert.deepEqual(await ouvrirDocument(blob, "../facture\\..\u0000.pdf"), { ok: true });
  assert.deepEqual(ecriture, { path: "documents/facture.pdf", data: Buffer.from("PDF fictif é").toString("base64"), directory: "CACHE", recursive: true });
  assert.deepEqual(ouverture, { path: uri });
  assert.equal(partage, undefined);
  for (const nom of [null, undefined, "", "../\\\u0000"]) {
    assert.deepEqual(await ouvrirDocument(blob, nom), { ok: true });
    assert.equal(ecriture.path, "documents/document.pdf");
  }
  await ouvrirDocument(blob, "a".repeat(150) + ".pdf");
  assert.equal(ecriture.path.slice("documents/".length).length, 120);
  plugins.FileViewer.openDocumentFromLocalPath = async () => { throw new Error("Aucune application"); };
  assert.deepEqual(await ouvrirDocument(blob, "bon.pdf"), { ok: true });
  assert.deepEqual(partage, { title: "bon.pdf", files: [uri], dialogTitle: "Ouvrir avec" });
  delete plugins.FileViewer;
  assert.deepEqual(await ouvrirDocument(blob, "bon.pdf"), { ok: true });
  delete plugins.Share;
  assert.equal((await ouvrirDocument(blob, "bon.pdf")).ok, false);
  plugins.FileViewer = { async openDocumentFromLocalPath() {} };
  const limite = 15 * 1024 * 1024;
  assert.deepEqual(await ouvrirDocument(new Blob([new Uint8Array(limite)]), "limite.pdf"), { ok: true });
  ecriture = null;
  const tropGros = await ouvrirDocument(new Blob([new Uint8Array(limite + 1)]), "gros.pdf");
  assert.equal(tropGros.ok, false);
  assert.match(tropGros.message, /15 Mo/);
  assert.equal(ecriture, null);
  await viderDocuments();
  assert.deepEqual(suppression, { path: "documents", directory: "CACHE", recursive: true });
  plugins.Filesystem.rmdir = async () => { throw new Error("absent"); };
  await viderDocuments();
  delete plugins.Filesystem;
  assert.equal((await ouvrirDocument(blob, "bon.pdf")).ok, false);
  await viderDocuments();
  delete globalThis.window;
  assert.deepEqual(await scanner(), { erreur: true });
  assert.equal((await ouvrirDocument(blob)).ok, false);
  console.log("scanner et documents : tous les cas réussis (pont en mémoire)");
} finally {
  if (ancienWindow === undefined) delete globalThis.window; else globalThis.window = ancienWindow;
  if (ancienReader === undefined) delete globalThis.FileReader; else globalThis.FileReader = ancienReader;
}
