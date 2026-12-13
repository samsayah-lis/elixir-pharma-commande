-- ═══════════════════════════════════════════════════════════════════
-- Favoris des pharmacies, conservés d'un poste à l'autre (netlify/functions/favoris.js)
-- À exécuter UNE fois dans l'éditeur SQL de Supabase (projet du site de commande). Rejouable sans effet (IF NOT EXISTS).
--
-- Sécurité : RLS ACTIVÉ et AUCUNE policy, comme sql/chat-schema.sql et sql/push-schema.sql (plan de fermeture de
-- Supabase respecté) : la table est illisible et non modifiable avec la clé publique du site ; seule la fonction
-- « favoris » y accède, avec la clé serveur SUPABASE_SERVICE_ROLE_KEY déjà en place. Ne jamais ajouter de policy ni
-- désactiver le RLS ici.
--
-- Avant ce fichier : le site garde les favoris sur chaque poste, comme aujourd'hui (la fonction répond « indisponible »).
-- Après : au premier passage sur un poste, les favoris du poste sont ajoutés à ceux de la pharmacie, puis suivis partout.
-- ═══════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS ec_favoris (
  odoo_id     BIGINT      NOT NULL,                                   -- fiche Odoo de la pharmacie
  cip         TEXT        NOT NULL CHECK (cip ~ '^[A-Za-z0-9_-]{1,32}$'),  -- code du produit sur le site
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (odoo_id, cip)
);

ALTER TABLE ec_favoris ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE ec_favoris FROM anon, authenticated;

-- PostgREST relit le schéma (la fonction voit la table tout de suite)
NOTIFY pgrst, 'reload schema';

-- Vérification : la table existe, RLS activé (true), aucune policy (0)
SELECT c.relname AS table, c.relrowsecurity AS rls_active,
       (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policies
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'ec_favoris';
