-- ═══════════════════════════════════════════════════════════════════
--  Commandes groupées — migration 4 (17/12/2026)
--  Remise sur le total facturé, toutes références et livraisons confondues.
--  Idempotent : peut être relancé sans risque.
-- ═══════════════════════════════════════════════════════════════════
alter table gp_operations add column if not exists total_tiers jsonb not null default '[]'::jsonb;

notify pgrst, 'reload schema';
