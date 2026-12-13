// Liens externes du groupe « Outils » : hors ligne.
import assert from "node:assert/strict";
import { adresseLien, liensOutils } from "../src/liens-outils.js";

let n = 0;
const ok = (nom, fn) => { fn(); n++; };

ok("sans réglage : le logiciel d'étiquettes seul", () => {
  for (const dc of [undefined, null, {}, { liens: {} }, { liens: { cataloguePdf: "" } }]) {
    assert.deepEqual(liensOutils(dc).map(l => l[0]), ["Étiquettes promo"]);
  }
  assert.equal(liensOutils({})[0][1], "https://etiquettes.expepharma.com");
});
ok("adresse https : le catalogue PDF s'ajoute, espaces rognés", () => {
  const l = liensOutils({ liens: { cataloguePdf: "  https://exemple.test/catalogue.pdf  " } });
  assert.deepEqual(l.map(x => x[0]), ["Étiquettes promo", "Catalogue PDF"]);
  assert.equal(l[1][1], "https://exemple.test/catalogue.pdf");
});
ok("adresses refusées : autre protocole, script, espace, guillemet, non-chaîne", () => {
  for (const u of ["http://exemple.test/a.pdf", "javascript:alert(1)", "https://a b", 'https://a"onclick=', "exemple.test/a.pdf", 12, null, {}]) {
    assert.equal(adresseLien(u), null);
    assert.equal(liensOutils({ liens: { cataloguePdf: u } }).length, 1);
  }
});
ok("chaque lien : libellé, adresse https, icône", () => {
  for (const l of liensOutils({ liens: { cataloguePdf: "https://exemple.test/c.pdf" } })) {
    assert.equal(l.length, 3);
    assert.match(l[1], /^https:\/\//);
  }
});
console.log(`Liens du menu Outils : ${n} contrôles réussis.`);
process.exit(0);
