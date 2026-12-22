import { configDemo, magasinDe, codeJuste, signer, DUREE_S } from "./_demo-jeton.js";
import { estHoteSite, ipClient } from "./_api-http.js";
import { OFFICINE } from "../../src/demo/jeu.js";

// Compte de relecture : docs/compte-demonstration.md § 2.
const SUFFIXE_RELECTURE = "@relecture.elixirpharma.fr";
const essaisMemoire = new Map();
const FENETRE_MS = 15 * 60 * 1000, MAX_CLES = 2000, MAX_ESSAIS = 10;
const reponse = (corps, statusCode = 200) => ({ statusCode, corps: { success: false, demo: true, ...corps } });

// Même regroupement IPv4 / IPv6 /64 que cleIp, sans importer rate-limit et son accès à kv_store.
function cleConnexion(event) {
  const s = String(ipClient(event) || "unknown").toLowerCase().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const v4 = s.match(/^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4) return v4[1];
  if (!s.includes(":")) return s;
  const moities = s.split("::");
  if (moities.length > 2) return s;
  const groupes = x => (x ? x.split(":") : []).flatMap(g => g.includes(".") ? ["0", "0"] : [g]);
  const tete = groupes(moities[0]), queue = moities.length === 2 ? groupes(moities[1]) : [];
  const tous = moities.length === 2 ? [...tete, ...Array(Math.max(0, 8 - tete.length - queue.length)).fill("0"), ...queue] : tete;
  return tous.slice(0, 4).map(g => (parseInt(g, 16) || 0).toString(16)).join(":") + "::/64";
}

// essais : Map injectée ; maintenant : () => Date ; journal : (objet) => void.
export async function porteDemo(etape, { event, email, code }, deps = {}) {
  const config = configDemo(deps.env || process.env);
  // jamais la valeur des variables : seulement la règle attendue
  if (config.raison === "configuration") console.error("[relecture] porte mal configurée : DEMO_OUVERT doit valoir 1, les deux codes 6 chiffres, le secret 32 caractères tirés au hasard");
  if (!config.ouvert || !(deps.hoteAutorise || estHoteSite)(event)) {
    return reponse({ ferme: true, error: "Compte de relecture momentanément fermé. / Review account temporarily closed." });
  }
  const adresse = typeof email === "string" ? email.trim().toLowerCase() : "";
  const magasin = adresse.endsWith(SUFFIXE_RELECTURE) && magasinDe(adresse);
  if (!magasin) return reponse({ error: "Adresse de relecture inconnue. / Unknown review address." });
  if (etape === "envoi") return reponse({ etape: "code" });
  if (etape !== "verification") throw new Error("Étape de relecture inconnue");

  const date = (deps.maintenant || (() => new Date()))(), t = date.getTime();
  const essais = deps.essais || essaisMemoire, cle = cleConnexion(event);
  let essai = essais.get(cle);
  if (essai && t >= essai.fin) { essais.delete(cle); essai = null; }
  if (essai?.nombre >= MAX_ESSAIS) {
    const min = Math.max(1, Math.ceil((essai.fin - t) / 60000));
    return reponse({ error: `Trop de codes erronés : réessayez dans ${min} min. / Too many incorrect codes: try again in ${min} min.` }, 429);
  }
  if (!codeJuste(config, magasin, code)) {
    if (!essai) {
      // table pleine : d'abord les fenêtres échues, puis la plus ancienne clé NON bloquée ; une clé bloquée n'est jamais oubliée
      if (essais.size >= MAX_CLES) for (const [k, v] of essais) if (t >= v.fin) essais.delete(k);
      if (essais.size >= MAX_CLES) for (const [k, v] of essais) if (v.nombre < MAX_ESSAIS) { essais.delete(k); break; }
      if (essais.size >= MAX_CLES) return reponse({ error: "Trop de codes erronés : réessayez plus tard. / Too many incorrect codes: try again later." }, 429);
      essai = { nombre: 0, fin: t + FENETRE_MS };
      essais.set(cle, essai);
    }
    // une ligne par blocage (ni adresse, ni code) : le relevé quotidien voit qu'on a cherché le code
    if (++essai.nombre === MAX_ESSAIS) (deps.journal || (o => console.log(JSON.stringify(o))))({ demo: "refus", jour: date.toISOString().slice(0, 10) });
    return reponse({ error: "Code d'accès incorrect. / Incorrect access code." });
  }
  const jeton_demo = signer(config, { c: magasin }, () => date);
  (deps.journal || (o => console.log(JSON.stringify(o))))({ demo: "entree", magasin, jour: date.toISOString().slice(0, 10) });
  return reponse({ jeton_demo, expires_in: DUREE_S, pharmacy: { name: OFFICINE.name, cip: OFFICINE.cip } });
}
