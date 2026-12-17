# Cadeaux par paliers — moteur, serveur et interface

Les lots 9 et 10 ajoutent le calcul, le stockage, les documents serveur, la jauge pharmacie et l'éditeur admin. La migration `sql/gp-migration-5-cadeaux.sql` est idempotente et recharge le schéma PostgREST. Elle n'a pas été exécutée sur une base réelle. Sans cadeau et sans exclusion, aucun nouveau champ n'est envoyé à la base : les opérations existantes restent enregistrables avant migration.

## Enregistrement admin

L'action `save` accepte `operation.gifts` et `lines[].counts_total`. Champ omis : valeur existante conservée. `gifts: {}` retire la configuration ; `counts_total: true` rétablit l'éligibilité. Les champs sont gelés dès qu'un bon est réservé/créé ou qu'un devis est réservé/créé. Les écritures demandant une colonne absente échouent avant toute écriture avec le nom de la migration 5.

```json
{
  "gifts": {
    "min_refs": 5,
    "repeat": false,
    "products": [
      {
        "id": "coffret-a",
        "cip": "0000000000001",
        "name": "Coffret fictif",
        "label": "coffret",
        "label_plural": "coffrets",
        "value": 12,
        "pvp_ttc": 15,
        "vat_rate": 20,
        "odoo_product_id": 501,
        "image_url": ""
      }
    ],
    "tiers": [
      { "min_qty": 50, "gift_id": "coffret-a", "qty": 1 },
      { "min_qty": 100, "gift_id": "coffret-a", "qty": 2 },
      { "min_qty": 200, "gift_id": "coffret-a", "qty": 3 },
      { "min_qty": 400, "gift_id": "coffret-a", "qty": 5 }
    ]
  },
  "counts_total": true
}
```

`value` est la valeur brute HT utilisée dans Odoo, avec une remise de 100 % (valeur nulle : prix nul). `pvp_ttc` est informatif. La fiche Odoo et la TVA sont résolues par CIP quand elles manquent. Un changement de CIP invalide l'ancienne liaison. Un cadeau utilisé par un palier doit avoir sa fiche et sa TVA pour ouvrir l'opération. Les cadeaux ne sont jamais des `gp_lines`.

## Vue pharmacie (`view` / `participant_view`)

Les champs supplémentaires ont exactement ces formes (notation de types) :

```ts
type Gift = {
  id: string; // "gift-1", "gift-2", etc. : alias public local, pas l'identifiant stocké
  cip: string;
  name: string;
  label?: string; // facultatif, 80 caractères maximum
  label_plural?: string; // pluriel fourni, jamais déduit du nom
  value: number;
  pvp_ttc: number;
  vat_rate: number | null;
  image_url: string;
};
type Tier = { min_qty: number; gift_id: string; qty: number };
type GiftState = {
  units: number;
  refs: number;
  tier: Tier | null;
  gift: Gift | null;
  qty: number;
  next: Tier | null;
  missing: number;
  missingRefs: number;
  tiers: Tier[];
};
type Share = { gift: Gift | null; qty: number };

operation.gifts: {} | {
  min_refs: number;
  repeat: boolean;
  products: Gift[];
  tiers: Tier[];
};
lines[].counts_total: boolean;
my_key: string; // même clé HMAC que pour les UG
// Quantités éligibles confirmées des autres, cumulées par ligne et par clé anonyme.
gift_others: Record<string, Record<string, number>>;
gift_group: GiftState | null; // null en mode individuel
my_gift: Share;
```

Aucun `odoo_product_id` ni identifiant interne de cadeau dans ces champs. `gift_others` ne contient ni nom ni identifiant de pharmacie ; il est vide en individuel. Les identifiants de lignes sont ceux de la grille publique. Les lignes exclues et les quantités nulles sont omises. Les quantités d'Elixir utilisent le même mécanisme anonyme.

Pour le calcul en direct, utiliser **la même fonction** exportée par `src/gp-pricing.js` :

```js
const mine = sumSlots(bySlot); // { lineId: unités facturées toutes livraisons }
const allocation = allocateGifts(operation, lines, {
  ...gift_others,
  [my_key]: mine,
});
const share = allocation.byPharmacy[my_key];
const state = operation.tier_mode === "individuel"
  ? giftFor(operation, lines, mine)
  : allocation.group;
```

La vue inclut la saisie propre en cours, comme pour les UG, même avant confirmation. Les autres participantes doivent avoir confirmé. Pour une commande confirmée inchangée, `share.qty` est strictement identique au suivi serveur, y compris les égalités de reste.

Le palier atteint remplace le précédent. Si les références sont insuffisantes, `qty` vaut zéro mais `tier` et `gift` restent disponibles. `missingRefs` mesure le manque de références ; `missing` mesure les unités jusqu'au prochain seuil, ou zéro sans prochain seuil. En répétition, `tier` reste le dernier palier. Pour le reste, seul le plus haut palier atteint du même article est retenu. `next.min_qty` est le seuil absolu du prochain palier du même article (ou prochain cycle), `next.gift_id` est cet article et `next.qty` est la quantité TOTALE future, cycles compris. Exemple fictif : 48 coffrets au seuil 400, puis 6 coffrets au seuil 100 du cycle suivant donnent 54 à 500 ; le seuil 50 d'un autre article est ignoré.

## Liste des opérations

`operations[].gifts_earned: number` est le nombre total de cadeaux acquis sur les commandes confirmées, Elixir comprise. En individuel, c'est la somme des gains individuels, éventuellement sur plusieurs articles. Présent pour les opérations ayant des paliers cadeaux ; absent sans cadeaux ou si le chargement du total échoue (ne pas afficher un zéro certain dans ce dernier cas). Aucun chargement de détail n'est nécessaire côté interface.

## Suivi admin (`summary`)

```ts
summary.gifts: {
  group: GiftState | null;
  products: Share[]; // regroupés par id de cadeau, uniquement les quantités > 0
  total_qty: number;
};
summary.pharmacies[].gift: Share;
summary.pharmacies[].gift_tier: GiftState | null;
summary.pharmacies[].gift_slot: string | null;
```

Dans le suivi admin, les produits conservent leurs identifiants internes et `odoo_product_id`. En individuel, `group` est nul et `gift_tier` décrit les propres unités/références de la pharmacie. En collectif, il décrit celles du groupe.

Le bon laboratoire comporte les quantités offertes totales, Elixir comprise, à la première livraison ayant des unités facturées dans le groupe. Chaque devis porte le cadeau une seule fois, à la première livraison facturée de sa pharmacie : immédiat d'abord, puis dates croissantes. Les marqueurs et réservations existants protègent les rejeux, y compris après une interruption entre la création Odoo et l'enregistrement de son identifiant. Aucun devis pour Elixir.

Aucune duplication d'opération n'existe dans le serveur GP actuel. Un futur appel `save` de création peut reprendre la configuration et les exclusions, avec de nouveaux identifiants de lignes.

## Interface et gel

La jauge cadeaux est chargée à la demande après la jauge de remise. Les cartes des paliers deviennent des lignes sous 600 px ; les couleurs viennent des jetons du thème et le fond est `var(--surface)`. L'image principale est celle de l'article du dernier palier, avec icône de repli. Les noms commerciaux sans libellé court restent sous la forme « N × Nom ». Les cadeaux et leur valeur de revente ne modifient aucun total payé.

La vue indique « Cette part peut encore évoluer jusqu'à la commande au laboratoire », même après clôture, car Elixir peut encore saisir. L'encadré d'incitation est absent une fois l'opération close. Après commande au laboratoire, l'estimation n'est plus annoncée.

Dans l'admin : bloc après « Remise sur le total », articles, libellés, prix, TVA, photos, paliers, minimum de références, répétition et aperçu. Chaque produit porte une case « Compte pour les cadeaux ». Le suivi affiche les parts, le total et l'export Excel ajoute deux feuilles dédiées aux cadeaux, à 0 €.

Les champs cadeaux sont grisés dès qu'un bon ou un devis existe. Si l'opération comporte des cadeaux, le serveur interdit aussi, avant toute écriture, le changement de `tier_mode` et le retrait d'un produit ou d'une participante ayant des quantités, même avec confirmation de suppression. Les boutons de retrait correspondants sont désactivés dans l'admin. Sans cadeaux, le comportement précédent est conservé.

Les photos utilisent `controlerFichier`, `preparerPhoto`, `envoyerEtVerifier`. Chaque envoi utilise une nouvelle clé `gp-cadeau-<instant>-<suffixe>` : jamais le CIP. Le fichier est vérifié avant d'ajouter son URL au formulaire ; l'enregistrement de l'opération publie la configuration.

## Voir les états sur le banc

Depuis `elixir-commande/`, lancer `npm run dev`, puis ouvrir sur l'adresse locale affichée par Vite :

`/scripts/banc/cadeaux.html?etat=cours`

Cette page de développement ne fait pas partie du build de production. Elle donne accès à la vraie vue pharmacie, à la saisie Elixir via `pour`, et à l'éditeur/suivi admin. Cliquer sur l'opération dans la liste pour ouvrir la commande. Le sélecteur d'état réinitialise les quantités en mémoire. Les boutons de thème et de gel servent à la vérification visuelle.

| État | Situation fictive |
| --- | --- |
| `sans` | Aucun cadeau : écran pharmacie historique |
| `ouverture` | 0 unité, promesse du dernier palier et premier objectif |
| `cours` | 264 unités dont 44 pour la pharmacie, seuil 200 atteint |
| `references` | 100 unités, 2 références sur les 5 requises |
| `petite` | 1 unité dans un groupe de 400, part personnelle nulle |
| `maximum` | 400 unités, dernier palier atteint |
| `repeat` | 450 unités, prochain gain : 54 coffrets à 500 |
| `individuel` | 264 unités propres, références et palier individuels |
| `clos` | Même gain que `cours`, sans encadré « Plus que » |
| `sans-image` | Icônes de repli, aucune image |
| `sans-remise` | Cadeaux seuls, sans remise sur facture : équivalent chiffré et note explicite |

Le banc utilise un SVG `data:` fictif ; le serveur de production continue d'exiger une URL HTTPS pour les images enregistrées. Les seuils fictifs du banc sont 50/100/200/300/400 ; le dernier produit de la grille est exclu des cadeaux. Changer les quantités met à jour la jauge et le récapitulatif en direct.

Pour le banc habituel, ouvrir `/banc-gp?cadeaux=<état>` puis recharger « Commandes groupées ». Les paramètres existants `unites` et `phase` restent disponibles. Les commandes sont en mémoire, aucun e-mail n'est envoyé. La page dédiée expose l'éditeur et son aperçu sans sauvegarde réelle ; la recherche de fiche y est simulée et l'envoi au stockage est bloqué explicitement. Les outils photo partagés sont testés séparément avec des simulations.

## Vérification locale

`node scripts/test-gp-gifts.mjs` simule tous les appels Supabase/Odoo ; il couvre notamment 300 tirages à graine fixe, le calcul direct, le gel, la compatibilité avant migration, les refus d'ouverture et les documents gratuits/rejeux. `node scripts/test-gp-gifts-render.mjs` vérifie les onze états, les rendus React, le suivi, la liste et le budget initial de 515 000 octets après build. Les suites GP existantes, `npm run lint` et `npm run build` restent requises.

Non vérifié sur services réels : migration PostgreSQL, fiscalité/arrondis d'une instance Odoo et envoi d'e-mail. Les appels externes des tests sont interceptés ; aucun déploiement n'est effectué.

Limite de vérification du lot 10 : Chrome ne démarre pas dans le sandbox de cette session ; les captures et mesures réelles de débordement à 360 px restent à vérifier dans le navigateur. Les tests de rendu React et les règles responsive sont vérifiés localement.

## Équivalent remise des cadeaux

`giftEquivalent(value, qty, amount)` est l'unique formule : `100 × (qty × value) / (amount + qty × value)`. Une donnée absente, non finie ou non positive donne `null`. `giftEquivalentPercent` fournit l'entier inférieur, avec une tolérance de 1e-9 sur le plancher et le seuil de 1 % ; en dessous, rien n'est affiché. La valeur du cadeau est son tarif HT `value`, jamais son prix conseillé TTC. Aucun prix ni total facturé ne change.

`giftBasis(op, lines, rows, billed)` fournit `{ amount, orderAmount, units, average, noDiscount, hasExcluded }` depuis les lignes chiffrées par `priceOrder` :

- `amount` : net hors frais des lignes éligibles, augmenté de leur `ugValue` (UG valorisées au prix après remise sur facture, comme dans le moteur).
- `orderAmount` : même calcul sur TOUTES les lignes de la commande, exclusions comprises. C'est la base personnelle dans la jauge, le récapitulatif, l'e-mail, le suivi et l'export. En individuel, l'en-tête acquis utilise aussi cette base complète.
- `average` : valeur reçue éligible divisée par les unités facturées éligibles. À vide : moyenne simple des prix nets unitaires éligibles. Les cartes et le prochain palier utilisent `average × min_qty`, avec la quantité totale future en répétition.
- `noDiscount` : aucune remise configurée sur aucune ligne (remises supplémentaires et paliers non atteints compris), ni remise totale, RFA ou coopération.
- `hasExcluded` : présence d'au moins une ligne exclue des cadeaux.

En collectif, `giftGroupBasis` chiffre directement les quantités du groupe déjà disponibles. Aucun panier anonyme supplémentaire n'est transmis. Si une coopération « total » ou « par_pharmacie » de montant positif est configurée, toutes les bases d'équivalent sont `null` et aucun pourcentage ni note ne s'affiche. Pour la saisie Elixir, dont les prix restent exempts de coopération, la vue ajoute uniquement `operation.gift_equivalent_disabled: true` lorsque cette règle s'applique à l'opération.

Avant le premier palier, l'en-tête annonce le maximum des équivalents de tous les paliers. La note est affichée uniquement si un pourcentage est visible ; en présence d'exclusions, elle précise « Les paliers portent sur les produits qui comptent pour les cadeaux. » La phrase sur l'absence de remise sur facture dépend de `noDiscount`.

Le suivi admin expose `summary.gifts.basis` en collectif et, pour chaque pharmacie, `gift_basis` et `gift_equivalent` (entier d'affichage ou `null`). L'export inclut `Equivalent_cadeaux_pct` dans les feuilles par pharmacie. Aucun ajout dans la liste des opérations.
