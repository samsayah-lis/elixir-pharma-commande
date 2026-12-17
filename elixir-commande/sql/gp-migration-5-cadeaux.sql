-- Commandes groupées : cadeaux par paliers (idempotent).
alter table gp_operations add column if not exists gifts jsonb not null default '{}'::jsonb;
alter table gp_lines add column if not exists counts_total boolean not null default true;

notify pgrst, 'reload schema';
