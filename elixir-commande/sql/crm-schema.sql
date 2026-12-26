-- À exécuter par l'administratrice dans l'éditeur SQL de Supabase.
-- Lot 1, docs/crm-conception.md. Rejouable. Aucune donnée métier préchargée.
-- RLS sans politique ; accès exclusivement par SUPABASE_SERVICE_ROLE_KEY.
-- L'audit par déclencheur appartient à la transaction de l'écriture PostgREST.
begin;
create table if not exists public.crm_comptes (
  id uuid primary key default gen_random_uuid(),
  odoo_id bigint check (odoo_id > 0), finess text check (finess ~ '^\d{9}$'),
  siret text check (siret ~ '^\d{14}$'), cip text check (cip ~ '^\d{7,13}$'),
  nom text not null check (length(trim(nom)) > 0), adresse text, code_postal text check (code_postal ~ '^\d{5}$'),
  ville text, departement text, telephone text, email text,
  statut text not null default 'prospect' check (statut in ('prospect', 'client', 'ancien_client', 'hors_cible')),
  source text not null default 'saisie' check (source in ('odoo', 'annuaire', 'saisie')),
  commercial_email text, groupement text, logiciel text, etiquettes text[] not null default '{}', notes text,
  archive boolean not null default false,
  -- Lot S1 : colonnes redites par alter dans le bloc du lot, où vivent leurs contraintes nommées.
  mobile text, inscrit_le date, tournee text, commercial_odoo_email text, fusion_vers uuid, sans_cip_depuis date,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists crm_comptes_odoo on public.crm_comptes (odoo_id) where odoo_id is not null;
create unique index if not exists crm_comptes_finess on public.crm_comptes (finess) where finess is not null;
create index if not exists crm_comptes_commercial on public.crm_comptes (commercial_email);
create index if not exists crm_comptes_statut on public.crm_comptes (archive, statut, departement);
create index if not exists crm_comptes_nom on public.crm_comptes (nom, id);
create index if not exists crm_comptes_updated on public.crm_comptes (updated_at, id);

create table if not exists public.crm_contacts (
  id uuid primary key default gen_random_uuid(), compte_id uuid not null references public.crm_comptes(id),
  nom text not null check (length(trim(nom)) > 0), prenom text,
  fonction text not null default 'autre' check (fonction in ('titulaire', 'cotitulaire', 'adjoint', 'preparateur', 'acheteur', 'comptable', 'autre')),
  telephone text, mobile text, email text, canal_prefere text check (canal_prefere in ('telephone', 'email', 'visite', 'whatsapp')),
  principal boolean not null default false, actif boolean not null default true, notes text,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, compte_id)
);
create index if not exists crm_contacts_compte on public.crm_contacts (compte_id);

create table if not exists public.crm_opportunites (
  id uuid primary key default gen_random_uuid(), compte_id uuid not null references public.crm_comptes(id),
  titre text not null check (length(trim(titre)) > 0),
  etape text not null default 'a_qualifier' check (etape in ('a_qualifier', 'premier_contact', 'rdv', 'proposition', 'ouverture_compte', 'gagnee', 'perdue')),
  montant_mensuel_estime numeric check (montant_mensuel_estime between 0 and 999999999999),
  probabilite numeric check (probabilite between 0 and 100), date_visee date, motif_perte text,
  proprietaire_email text not null, notes text,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, compte_id)
);
create index if not exists crm_opportunites_compte on public.crm_opportunites (compte_id);
create index if not exists crm_opportunites_proprietaire on public.crm_opportunites (proprietaire_email);
create index if not exists crm_opportunites_etape on public.crm_opportunites (etape, date_visee);

create table if not exists public.crm_activites (
  id uuid primary key default gen_random_uuid(), compte_id uuid not null references public.crm_comptes(id),
  titre text not null check (length(trim(titre)) > 0),
  type text not null check (type in ('appel', 'visite', 'email', 'rendez_vous', 'note', 'tache')),
  echeance timestamptz, realise_at timestamptz,
  statut text not null default 'a_faire' check (statut in ('a_faire', 'fait', 'annule')),
  resultat text, auteur_email text not null, assigne_email text, notes text,
  contact_id uuid, opportunite_id uuid,
  -- Lot S1 : colonnes redites par alter dans le bloc du lot, où vivent leurs clés étrangères et leurs contrôles nommés.
  origine text not null default 'saisie', canal text, inscription_id uuid, rang_plan integer, tentative integer,
  script text, message text, objet text, resultat_code text, frein text, message_id uuid,
  foreign key (contact_id, compte_id) references public.crm_contacts(id, compte_id),
  foreign key (opportunite_id, compte_id) references public.crm_opportunites(id, compte_id),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists crm_activites_compte on public.crm_activites (compte_id);
create index if not exists crm_activites_echeance on public.crm_activites (statut, echeance);
create index if not exists crm_activites_assigne on public.crm_activites (assigne_email, echeance);
create index if not exists crm_activites_auteur on public.crm_activites (auteur_email);
create index if not exists crm_activites_contact on public.crm_activites (contact_id);
create index if not exists crm_activites_opportunite on public.crm_activites (opportunite_id);

create table if not exists public.crm_equipe (
  id uuid primary key default gen_random_uuid(), utilisateur_id uuid not null unique references auth.users(id),
  email text not null unique, nom_affiche text not null check (length(trim(nom_affiche)) > 0),
  role text not null check (role in ('admin', 'commercial', 'service_client', 'lecture')),
  territoires text[] not null default '{}', objectif_mensuel numeric check (objectif_mensuel between 0 and 999999999999),
  actif boolean not null default true,
  capacite_jour integer, -- Lot S1 : redite par alter dans le bloc du lot.
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.crm_reglages (
  id uuid primary key default gen_random_uuid(), unique_ligne boolean not null default true unique check (unique_ligne),
  cibles_indicateurs jsonb, territoire_indicateurs text[],
  objectif_mensuel_global numeric check (objectif_mensuel_global between 0 and 999999999999),
  jalons jsonb not null default '{}' check (jsonb_typeof(jalons) = 'object'),
  cibles_par_pharmacie jsonb not null default '{}' check (jsonb_typeof(cibles_par_pharmacie) = 'object'),
  seuils jsonb not null default '{}' check (jsonb_typeof(seuils) = 'object'),
  moteur jsonb not null default '{}', -- Lot S1 : redite par alter dans le bloc du lot.
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- La liste des objets du journal vit à DEUX endroits, tenus identiques : ici et, plus bas, dans
-- la contrainte nommée crm_journal_objet_check (celle qui vaut sur une base déjà créée).
create table if not exists public.crm_journal (
  id uuid primary key default gen_random_uuid(), acteur_id uuid, acteur_email text,
  action text not null, objet text not null check (objet in ('comptes','contacts','activites','opportunites','equipe','reglages',
    'rapprochements','plans','plan_inscriptions','promotions','messages','oppositions','objectifs','canaux')),
  objet_id uuid not null, avant jsonb, apres jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists crm_journal_objet on public.crm_journal (objet, objet_id, created_at);
create index if not exists crm_journal_date on public.crm_journal (created_at, id);

create or replace function public.crm_auditer() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  entetes jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
begin
  insert into public.crm_journal (acteur_id, acteur_email, action, objet, objet_id, avant, apres)
  values (nullif(entetes->>'x-crm-acteur', '')::uuid, entetes->>'x-crm-email',
    coalesce(entetes->>'x-crm-action', lower(TG_OP)), substr(TG_TABLE_NAME, 5),
    coalesce(NEW.id, OLD.id), case when TG_OP <> 'INSERT' then to_jsonb(OLD) end,
    case when TG_OP <> 'DELETE' then to_jsonb(NEW) end);
  return null;
end;
$$;
revoke all on function public.crm_auditer() from public, anon, authenticated;

create or replace function public.crm_journal_immuable() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  raise exception 'Le journal CRM est en ajout seul';
end;
$$;
revoke all on function public.crm_journal_immuable() from public, anon, authenticated;
drop trigger if exists crm_journal_immuable on public.crm_journal;
create trigger crm_journal_immuable before update or delete or truncate on public.crm_journal
for each statement execute function public.crm_journal_immuable();

-- UUID uniquement : aucune séquence créée. La boucle retire aussi les droits d'une
-- éventuelle séquence appartenant aux tables CRM, sans toucher aux autres tables.
do $$
declare t text; s record;
begin
  foreach t in array array['comptes','contacts','activites','opportunites','equipe','reglages','journal'] loop
    execute format('alter table public.%I enable row level security', 'crm_' || t);
    execute format('revoke all on table public.%I from anon, authenticated', 'crm_' || t);
    if t <> 'journal' then
      execute format('grant select, insert, update on table public.%I to service_role', 'crm_' || t);
      execute format('drop trigger if exists crm_audit on public.%I', 'crm_' || t);
      execute format('create trigger crm_audit after insert or update or delete on public.%I for each row execute function public.crm_auditer()', 'crm_' || t);
    end if;
  end loop;
  for s in select distinct ns.nspname, c.relname from pg_class c
    join pg_namespace ns on ns.oid = c.relnamespace
    join pg_depend d on d.objid = c.oid
    join pg_class tab on tab.oid = d.refobjid
    where c.relkind = 'S' and ns.nspname = 'public'
      and tab.relname in ('crm_comptes','crm_contacts','crm_activites','crm_opportunites','crm_equipe','crm_reglages','crm_journal')
  loop
    execute format('revoke all on sequence %I.%I from anon, authenticated', s.nspname, s.relname);
  end loop;
end;
$$;
revoke all on table public.crm_journal from service_role;
grant select on table public.crm_journal to service_role;
-- Lot 2 : instantanés privés, passages et publication atomique.
alter table public.crm_reglages add column if not exists cibles_indicateurs jsonb;
alter table public.crm_reglages add column if not exists territoire_indicateurs text[];
create table if not exists public.crm_indicateurs (
  odoo_id bigint not null check (odoo_id >= 0), periode_fin date not null,
  calcule_le timestamptz not null default now(), donnees jsonb not null check (jsonb_typeof(donnees) = 'object'),
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (odoo_id, periode_fin)
);
create table if not exists public.crm_synchros (
  id uuid primary key default gen_random_uuid(), periode_fin date not null,
  debut timestamptz not null default now(), fin timestamptz,
  statut text not null default 'en_cours' check (statut in ('en_cours', 'termine', 'erreur', 'abandonne')),
  compteurs jsonb not null default '{}', erreur text,
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists crm_synchros_debut on public.crm_synchros (debut desc);
create unique index if not exists crm_synchros_un_actif on public.crm_synchros ((true)) where statut = 'en_cours';
alter table public.crm_indicateurs enable row level security;
alter table public.crm_synchros enable row level security;
revoke all on table public.crm_indicateurs, public.crm_synchros from anon, authenticated;
grant select, insert, update, delete on public.crm_indicateurs to service_role;
grant select, insert, update on public.crm_synchros to service_role;
-- Ces deux tables ont uniquement des clés UUID ou composites : aucune séquence.

-- La prise du verrou est une seule transaction, y compris l'expiration de l'ancien passage.
create or replace function public.crm_commencer_synchro(p_date date) returns setof public.crm_synchros
language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  perform pg_advisory_xact_lock(20261122, 2);
  if exists (select 1 from public.crm_synchros where statut = 'en_cours' and debut > clock_timestamp() - interval '20 minutes') then return; end if;
  update public.crm_synchros set statut = 'abandonne', fin = clock_timestamp(), updated_at = clock_timestamp(),
    version = version + 1, erreur = 'Passage interrompu, délai dépassé' where statut = 'en_cours';
  return query insert into public.crm_synchros (periode_fin) values (p_date) returning *;
end;
$$;

-- Aucun instantané partiel visible : tous les comptes, le global, la rétention et la fin
-- du passage sont publiés dans la même transaction. Un ancien détenteur ne peut publier.
create or replace function public.crm_publier_indicateurs(p_id uuid, p_instantanes jsonb, p_compteurs jsonb)
returns setof public.crm_synchros language plpgsql security invoker set search_path = pg_catalog, public as $$
declare passage public.crm_synchros;
begin
  select * into passage from public.crm_synchros where id = p_id and statut = 'en_cours' for update;
  if passage.id is null or passage.debut <= clock_timestamp() - interval '20 minutes' then
    raise exception 'Passage expiré' using errcode = '40001';
  end if;
  if jsonb_typeof(p_instantanes) <> 'array' or not exists (
    select 1 from jsonb_to_recordset(p_instantanes) as x(odoo_id bigint, donnees jsonb) where x.odoo_id = 0
  ) then raise exception 'Instantané global absent' using errcode = '23514'; end if;
  insert into public.crm_indicateurs (odoo_id, periode_fin, calcule_le, donnees)
    select x.odoo_id, passage.periode_fin, clock_timestamp(), x.donnees
    from jsonb_to_recordset(p_instantanes) as x(odoo_id bigint, donnees jsonb)
    on conflict (odoo_id, periode_fin) do update set donnees = excluded.donnees,
      calcule_le = excluded.calcule_le, updated_at = clock_timestamp(), version = crm_indicateurs.version + 1;
  delete from public.crm_indicateurs i using (
    select odoo_id, periode_fin, row_number() over (partition by odoo_id order by periode_fin desc) as rang
    from public.crm_indicateurs
  ) anciens where i.odoo_id = anciens.odoo_id and i.periode_fin = anciens.periode_fin and anciens.rang > 26;
  return query update public.crm_synchros set statut = 'termine', fin = clock_timestamp(), updated_at = clock_timestamp(),
    compteurs = p_compteurs, version = version + 1 where id = p_id returning *;
end;
$$;
revoke all on function public.crm_commencer_synchro(date), public.crm_publier_indicateurs(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.crm_commencer_synchro(date), public.crm_publier_indicateurs(uuid, jsonb, jsonb) to service_role;

-- Lot 4 : provenance et stockage durable de la collecte (aucune donnée préchargée).
alter table public.crm_comptes add column if not exists annuaire_maj timestamptz;
alter table public.crm_comptes add column if not exists annuaire_site text;
alter table public.crm_contacts add column if not exists rpps text check (rpps ~ '^\d{11}$');
alter table public.crm_contacts add column if not exists source text not null default 'saisie' check (source in ('saisie','annuaire'));
alter table public.crm_contacts add column if not exists annuaire_maj timestamptz;
create unique index if not exists crm_contacts_rpps on public.crm_contacts(rpps) where rpps is not null;
create index if not exists crm_comptes_siret on public.crm_comptes(siret) where siret is not null;
create table if not exists public.crm_rapprochements (
  id uuid primary key default gen_random_uuid(), cle_site text not null,
  finess text check (finess ~ '^\d{9}$'), siret text check (siret ~ '^\d{14}$'),
  compte_propose uuid not null references public.crm_comptes(id), site jsonb not null,
  motif text not null, statut text not null default 'a_valider' check (statut in ('a_valider','valide','rejete')),
  auteur uuid, auteur_email text, date_decision timestamptz,
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(cle_site,compte_propose)
);
create index if not exists crm_rapprochements_statut on public.crm_rapprochements(statut,created_at);
create table if not exists public.crm_annuaire_etat (
  id uuid primary key default gen_random_uuid(), unique_ligne boolean not null default true unique check(unique_ligne),
  passage uuid not null default gen_random_uuid(), debut timestamptz not null default now(), fin timestamptz,
  date_extraction date, statut text not null default 'en_cours' check(statut in ('en_cours','pause','termine','erreur')),
  phase text not null default 'collecte' check(phase in ('collecte','ecriture','fin','termine')),
  compteurs jsonb not null default '{}', territoire text[] not null default '{}',
  source_url text, etag text, octets bigint not null default 0, reste text not null default '', entete boolean not null default true,
  sites jsonb not null default '{}', curseur text not null default '',
  version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- Auteur textuel : UUID de l'admin, ou « automatique » pour un rapprochement calculé.
alter table public.crm_rapprochements alter column auteur type text using auteur::text;
alter table public.crm_annuaire_etat add column if not exists plan jsonb;
alter table public.crm_activites add column if not exists import_empreinte text;
create unique index if not exists crm_activites_import_empreinte on public.crm_activites(import_empreinte) where import_empreinte is not null;
-- sites est un tampon privé par identifiant de site/RPPS, jamais renvoyé par annuaire.etat.
-- Les octets et le fragment non terminé permettent Range + reprise sans couper un caractère UTF-8.
alter table public.crm_rapprochements enable row level security;
alter table public.crm_annuaire_etat enable row level security;
revoke all on public.crm_rapprochements,public.crm_annuaire_etat from public,anon,authenticated;
grant select,insert,update on public.crm_rapprochements,public.crm_annuaire_etat to service_role;
-- Clés UUID : aucune séquence pour ces nouvelles tables.
-- Seconde liste des objets du journal (la première est dans le bloc de crm_journal) : jamais de troisième.
alter table public.crm_journal drop constraint if exists crm_journal_objet_check;
alter table public.crm_journal add constraint crm_journal_objet_check check(objet in ('comptes','contacts','activites','opportunites','equipe','reglages',
  'rapprochements','plans','plan_inscriptions','promotions','messages','oppositions','objectifs','canaux'));
drop trigger if exists crm_audit on public.crm_rapprochements;
create trigger crm_audit after insert or update or delete on public.crm_rapprochements for each row execute function public.crm_auditer();

-- Vue privée : filtrage et pagination SQL sur le dernier instantané de chaque compte.
-- Propriétaire de la vue = administratrice SQL ; aucun droit public ou navigateur.
create or replace view public.crm_comptes_indicateurs as
select c.id,c.odoo_id,c.finess,c.siret,c.cip,c.nom,c.adresse,c.code_postal,c.ville,c.departement,c.telephone,c.email,
  c.statut,c.source,c.commercial_email,c.groupement,c.logiciel,c.etiquettes,c.notes,c.archive,c.version,c.created_at,c.updated_at,
  i.donnees as indicateurs, i.periode_fin,
  (i.donnees->>'ca')::numeric as ca,
  case when (i.donnees->>'prev')::numeric > 0 then
    ((i.donnees->>'ca')::numeric / (i.donnees->>'prev')::numeric - 1) * 100 end as evolution,
  i.donnees->>'profil' as profil, i.donnees->>'action' as action_proposee,
  (i.donnees->>'ns_fond')::numeric + (i.donnees->>'ns_cher')::numeric + (i.donnees->>'ns_glp')::numeric as non_servi, c.annuaire_maj,c.annuaire_site
from public.crm_comptes c left join lateral (
  select donnees, periode_fin from public.crm_indicateurs where odoo_id = c.odoo_id order by periode_fin desc limit 1
) i on true;
revoke all on public.crm_comptes_indicateurs from public, anon, authenticated;
grant select on public.crm_comptes_indicateurs to service_role;

-- Verrou durable et clôture conditionnelle : un ancien détenteur ne peut plus écrire.
create or replace function public.crm_annuaire_verrou(p_passage uuid) returns public.crm_annuaire_etat
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare e public.crm_annuaire_etat;
begin
  select * into e from public.crm_annuaire_etat where passage=p_passage for update;
  if e.id is null or e.statut <> 'en_cours' or e.debut <= clock_timestamp()-interval '20 minutes' then
    raise exception 'Passage annuaire expiré' using errcode='40001';
  end if;
  return e;
end; $$;
create or replace function public.crm_annuaire_commencer(p_territoire text[]) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare e public.crm_annuaire_etat;
begin
  perform pg_advisory_xact_lock(20261122,4);
  select * into e from public.crm_annuaire_etat where unique_ligne for update;
  if e.statut='en_cours' and e.debut>clock_timestamp()-interval '20 minutes' then return null; end if;
  if e.id is null then
    insert into public.crm_annuaire_etat(territoire) values(p_territoire) returning * into e;
  else
    if e.statut='termine' or e.territoire is distinct from p_territoire then
      update public.crm_annuaire_etat set plan=null,sites='{}',curseur='',octets=0,reste='',entete=true,phase='collecte',source_url=null,etag=null,date_extraction=null,compteurs='{}' where id=e.id;
    end if;
    update public.crm_annuaire_etat set passage=gen_random_uuid(),debut=clock_timestamp(),fin=null,statut='en_cours',territoire=p_territoire,
      updated_at=clock_timestamp(),version=version+1 where id=e.id returning * into e;
  end if;
  return to_jsonb(e)-'sites'-'plan';
end; $$;
create or replace function public.crm_annuaire_checkpoint(p_passage uuid,p_meta jsonb,p_lot jsonb default '[]') returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare e public.crm_annuaire_etat; l jsonb; tampon jsonb; cle text;
begin
  e:=public.crm_annuaire_verrou(p_passage);tampon:=case when (p_meta->>'reset')::boolean is true then '{}'::jsonb else e.sites end;
  for l in select value from jsonb_array_elements(p_lot) loop
    cle:=l->>'cle';
    tampon:=jsonb_set(tampon,array[cle],coalesce(tampon->cle,'{}'::jsonb)||jsonb_build_object((l->>'rpps')||':'||(l->>'section'),l),true);
  end loop;
  update public.crm_annuaire_etat set sites=tampon,plan=case when (p_meta->>'reset')::boolean is true then null when p_meta?'plan' then p_meta->'plan' else plan end,
    source_url=coalesce(p_meta->>'source_url',source_url),date_extraction=coalesce((p_meta->>'date_extraction')::date,date_extraction),
    etag=case when p_meta?'etag' then p_meta->>'etag' else etag end,
    octets=coalesce((p_meta->>'octets')::bigint,octets),reste=coalesce(p_meta->>'reste',reste),entete=coalesce((p_meta->>'entete')::boolean,entete),
    phase=coalesce(p_meta->>'phase',phase),curseur=case when (p_meta->>'reset')::boolean is true then '' else curseur end,
    compteurs=case when (p_meta->>'reset')::boolean is true then coalesce(p_meta->'compteurs','{}') else compteurs||coalesce(p_meta->'compteurs','{}') end,
    version=version+1,updated_at=clock_timestamp() where id=e.id returning * into e;
  return to_jsonb(e)-'sites'-'plan';
end; $$;
create or replace function public.crm_annuaire_arreter(p_passage uuid,p_statut text) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare e public.crm_annuaire_etat;
begin
  e:=public.crm_annuaire_verrou(p_passage);
  if p_statut not in ('pause','erreur') then raise exception 'Statut invalide' using errcode='23514'; end if;
  update public.crm_annuaire_etat set statut=p_statut,fin=clock_timestamp(),updated_at=clock_timestamp(),version=version+1 where id=e.id returning * into e;
  return to_jsonb(e)-'sites'-'plan';
end; $$;

-- Fusion minimale, atomique avec les contacts et le journal. Les champs CRM restent intacts.
create or replace function public.crm_annuaire_appliquer(p_site jsonb,p_cible uuid,p_mode text) returns uuid
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare c public.crm_comptes; doublon public.crm_comptes; contact public.crm_contacts; personne jsonb;
  f text:=nullif(p_site->>'finess',''); s text:=nullif(p_site->>'siret','');
begin
  -- Ordre stable des verrous pour les rapprochements concurrents.
  perform id from public.crm_comptes where id=p_cible or (f is not null and finess=f) or (s is not null and siret=s) order by id for update;
  if exists(select 1 from public.crm_comptes where statut='hors_cible' and (id=p_cible or finess=f or siret=s)) then return null; end if;
  if p_cible is not null then
    select * into c from public.crm_comptes where id=p_cible;
    if c.odoo_id is null or (p_mode='automatique' and c.finess is not null and c.finess is distinct from f) or (p_mode='sur' and c.siret is distinct from s) or (p_mode='lie' and c.finess is distinct from f) then
      raise exception 'Compte proposé modifié' using errcode='40001';
    end if;
    if exists(select 1 from public.crm_comptes where id<>c.id and odoo_id is not null and finess=f) then raise exception 'FINESS déjà rattaché' using errcode='40001'; end if;
    for doublon in select * from public.crm_comptes where id<>c.id and odoo_id is null and (finess=f or siret=s) loop
      if not doublon.archive or doublon.finess is not null then
        update public.crm_comptes set archive=true,finess=null,annuaire_site=null,version=version+1,updated_at=clock_timestamp() where id=doublon.id;
      end if;
    end loop;
    update public.crm_comptes set finess=coalesce(f,finess),siret=coalesce(s,siret),annuaire_site=p_site->>'cle',annuaire_maj=clock_timestamp(),
      etiquettes=array_remove(etiquettes,'absente de l''annuaire'),version=version+1,updated_at=clock_timestamp() where id=c.id returning * into c;
  else
    -- Une ancienne liaison rejetée ne doit pas empêcher la recréation du prospect.
    update public.crm_comptes a set finess=case when a.finess=f then null else a.finess end,
      siret=case when a.siret=s then null else a.siret end,annuaire_site=null,version=a.version+1,updated_at=clock_timestamp()
      where a.odoo_id is not null and a.statut<>'hors_cible' and (a.finess=f or a.siret=s)
      and exists(select 1 from public.crm_rapprochements r where r.cle_site=p_site->>'cle' and r.compte_propose=a.id and r.statut='rejete');
    select * into c from public.crm_comptes where odoo_id is null and ((f is not null and finess=f) or (s is not null and siret=s and not archive and (f is null or finess is null)))
      order by (finess=f) desc nulls last,archive,id limit 1;
    if c.odoo_id is not null then raise exception 'Client à rapprocher' using errcode='40001'; end if;
    if c.id is null then
      insert into public.crm_comptes(nom,source,statut,finess,siret) values(p_site->>'nom','annuaire','prospect',f,s) returning * into c;
      if (p_site->>'doublon_possible')::boolean is true then update public.crm_comptes set etiquettes=array_append(etiquettes,'doublon possible') where id=c.id; end if;
    end if;
    update public.crm_comptes set nom=p_site->>'nom',adresse=p_site->>'adresse',code_postal=p_site->>'code_postal',ville=p_site->>'ville',
      departement=p_site->>'departement',telephone=p_site->>'telephone',email=p_site->>'email',finess=coalesce(f,finess),siret=coalesce(s,siret),
      annuaire_site=p_site->>'cle',annuaire_maj=clock_timestamp(),etiquettes=array_remove(etiquettes,'absente de l''annuaire'),
      version=version+1,updated_at=clock_timestamp() where id=c.id returning * into c;
  end if;
  for personne in select value from jsonb_array_elements(p_site->'contacts') loop
    select * into contact from public.crm_contacts where rpps=personne->>'rpps' for update;
    if contact.id is not null and (contact.source='saisie' or exists(select 1 from public.crm_comptes where id=contact.compte_id and statut='hors_cible')) then continue; end if;
    -- Ne pas casser la référence composite d'une activité existante en déplaçant un contact.
    if contact.id is not null and contact.compte_id<>c.id and exists(select 1 from public.crm_activites where contact_id=contact.id) then
      continue; -- Son historique reste attaché à son ancien compte.
    end if;
    if contact.id is null then
      insert into public.crm_contacts(compte_id,rpps,source,nom,prenom,fonction,annuaire_maj)
        values(c.id,personne->>'rpps','annuaire',personne->>'nom',personne->>'prenom',personne->>'fonction',clock_timestamp());
    else
      update public.crm_contacts set compte_id=c.id,nom=personne->>'nom',prenom=personne->>'prenom',fonction=personne->>'fonction',actif=true,
        annuaire_maj=clock_timestamp(),updated_at=clock_timestamp(),version=version+1 where id=contact.id;
    end if;
  end loop;
  return c.id;
end; $$;

create or replace function public.crm_annuaire_lot(p_passage uuid,p_lot jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare e public.crm_annuaire_etat; item jsonb; site_import jsonb; decision jsonb; cible text; resultat uuid; n integer:=0; proposes integer:=0; ignores integer:=0; automatiques integer:=0; doublons integer:=0;
begin
  perform pg_advisory_xact_lock(20261122,4);
  e:=public.crm_annuaire_verrou(p_passage);
  if e.phase<>'ecriture' then raise exception 'Collecte non terminée' using errcode='23514'; end if;
  for item in select value from jsonb_array_elements(p_lot) loop
    site_import:=item->'site';decision:=item->'decision';
    if (site_import->>'cle')<=e.curseur then continue; end if;
    if exists(select 1 from public.crm_rapprochements where cle_site=site_import->>'cle' and statut='rejete')
      and not exists(select 1 from public.crm_rapprochements where cle_site=site_import->>'cle' and statut='valide')
      and decision->>'type'<>'ignore' then decision:=jsonb_build_object('type','nouveau','comptes','[]'::jsonb); end if;
    if decision->>'type'='ignore' then ignores:=ignores+1;
    elsif decision->>'type'='a_valider' then
      for cible in select jsonb_array_elements_text(decision->'comptes') loop
        insert into public.crm_rapprochements(cle_site,finess,siret,compte_propose,site,motif)
          values(site_import->>'cle',site_import->>'finess',site_import->>'siret',cible::uuid,site_import,decision->>'motif')
          on conflict(cle_site,compte_propose) do update set site=excluded.site,finess=excluded.finess,siret=excluded.siret,
            motif=excluded.motif,updated_at=clock_timestamp(),version=crm_rapprochements.version+1 where crm_rapprochements.statut='a_valider';
        proposes:=proposes+1;
      end loop;
    else
      resultat:=public.crm_annuaire_appliquer(site_import,(decision->'comptes'->>0)::uuid,decision->>'type');
      if resultat is null then ignores:=ignores+1;else
        n:=n+1;
        if (site_import->>'doublon_possible')::boolean is true then doublons:=doublons+1;end if;
        if decision->>'type' in ('automatique','sur') then
          insert into public.crm_rapprochements(cle_site,finess,siret,compte_propose,site,motif,statut,auteur,date_decision)
            values(site_import->>'cle',site_import->>'finess',site_import->>'siret',resultat,site_import,decision->>'motif','valide','automatique',clock_timestamp())
            on conflict(cle_site,compte_propose) do update set statut='valide',auteur='automatique',date_decision=clock_timestamp(),
              finess=excluded.finess,siret=excluded.siret,site=excluded.site,motif=excluded.motif,version=crm_rapprochements.version+1,updated_at=clock_timestamp()
              where crm_rapprochements.statut='a_valider';
          automatiques:=automatiques+1;
        end if;
      end if;
    end if;
    e.curseur:=site_import->>'cle';
  end loop;
  update public.crm_annuaire_etat set curseur=e.curseur,compteurs=compteurs||jsonb_build_object(
    'automatiques',coalesce((compteurs->>'automatiques')::integer,0)+automatiques,
    'doublons_possibles',coalesce((compteurs->>'doublons_possibles')::integer,0)+doublons,
    'sites_traites',coalesce((compteurs->>'sites_traites')::integer,0)+n,
    'rapprochements',coalesce((compteurs->>'rapprochements')::integer,0)+proposes,
    'ignores',coalesce((compteurs->>'ignores')::integer,0)+ignores),version=version+1,updated_at=clock_timestamp() where id=e.id returning * into e;
  return to_jsonb(e)-'sites'-'plan';
end; $$;

create or replace function public.crm_annuaire_fin(p_passage uuid,p_sites jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare e public.crm_annuaire_etat; n integer; m integer;
begin
  e:=public.crm_annuaire_verrou(p_passage);
  if e.phase<>'fin' or (jsonb_array_length(p_sites)=0 and cardinality(e.territoire)>0) then raise exception 'Extraction incomplète' using errcode='23514'; end if;
  with vus as (select distinct c->>'rpps' rpps from jsonb_array_elements(p_sites) s cross join lateral jsonb_array_elements(s->'contacts') c)
    update public.crm_contacts c set actif=false,version=c.version+1,updated_at=clock_timestamp()
    from public.crm_comptes a where c.compte_id=a.id and c.source='annuaire' and c.actif and a.statut<>'hors_cible'
      and a.departement=any(e.territoire) and not exists(select 1 from vus where vus.rpps=c.rpps);
  get diagnostics n=row_count;
  update public.crm_comptes a set etiquettes=array_append(a.etiquettes,'absente de l''annuaire'),version=a.version+1,updated_at=clock_timestamp()
    where a.annuaire_site is not null and a.statut<>'hors_cible' and not a.archive and a.departement=any(e.territoire)
      and not ('absente de l''annuaire'=any(a.etiquettes))
      and not exists(select 1 from jsonb_array_elements(p_sites) s where s->>'cle'=a.annuaire_site or s->>'finess'=a.finess or s->>'siret'=a.siret);
  get diagnostics m=row_count;
  update public.crm_annuaire_etat set statut='termine',phase='termine',fin=clock_timestamp(),updated_at=clock_timestamp(),version=version+1,
    compteurs=compteurs||jsonb_build_object('contacts_desactives',n,'officines_absentes',m),sites='{}',plan=null,reste='' where id=e.id returning * into e;
  return to_jsonb(e)-'sites'-'plan';
end; $$;

create or replace function public.crm_annuaire_decider(p_id uuid,p_version integer,p_action text,p_version_compte integer default null) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare r public.crm_rapprochements; c public.crm_comptes; cible uuid; h jsonb:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
begin
  perform pg_advisory_xact_lock(20261122,4);
  select * into r from public.crm_rapprochements where id=p_id for update;
  if r.id is null or r.version<>p_version or r.statut<>(case when p_action='defaire' then 'valide' else 'a_valider' end) then raise exception 'Rapprochement modifié' using errcode='40001'; end if;
  if p_action='defaire' then
    select * into c from public.crm_comptes where id=r.compte_propose for update;
    if c.version is distinct from p_version_compte or c.statut='hors_cible' or (c.finess is not null and c.finess is distinct from r.finess) then raise exception 'Compte proposé modifié' using errcode='40001';end if;
    update public.crm_comptes set finess=null,siret=null,annuaire_site=null,annuaire_maj=null,
      version=version+1,updated_at=clock_timestamp() where id=c.id;
  elsif p_action='valider' then
    select * into c from public.crm_comptes where id=r.compte_propose for update;
    if c.version is distinct from p_version_compte or c.statut='hors_cible' or c.odoo_id is null then raise exception 'Compte proposé modifié' using errcode='40001'; end if;
    cible:=public.crm_annuaire_appliquer(r.site,r.compte_propose,'valide');
    if cible is null then raise exception 'Compte hors cible' using errcode='40001'; end if;
    update public.crm_rapprochements set statut='rejete',version=version+1,updated_at=clock_timestamp(),date_decision=clock_timestamp(),
      auteur=nullif(h->>'x-crm-acteur',''),auteur_email=h->>'x-crm-email' where cle_site=r.cle_site and id<>r.id and statut='a_valider';
  elsif p_action<>'rejeter' then raise exception 'Action invalide' using errcode='23514'; end if;
  update public.crm_rapprochements set statut=case when p_action='valider' then 'valide' else 'rejete' end,
    auteur=nullif(h->>'x-crm-acteur',''),auteur_email=h->>'x-crm-email',date_decision=clock_timestamp(),updated_at=clock_timestamp(),version=version+1
    where id=r.id returning * into r;
  return to_jsonb(r);
end; $$;
-- Aucun RPC n'est exécutable avec une clé navigateur. Pas de GRANT implicite PUBLIC.
revoke all on function public.crm_annuaire_verrou(uuid),public.crm_annuaire_commencer(text[]),public.crm_annuaire_checkpoint(uuid,jsonb,jsonb),
  public.crm_annuaire_arreter(uuid,text),public.crm_annuaire_appliquer(jsonb,uuid,text),public.crm_annuaire_lot(uuid,jsonb),
  public.crm_annuaire_fin(uuid,jsonb),public.crm_annuaire_decider(uuid,integer,text,integer) from public,anon,authenticated;
grant execute on function public.crm_annuaire_verrou(uuid),public.crm_annuaire_commencer(text[]),public.crm_annuaire_checkpoint(uuid,jsonb,jsonb),
  public.crm_annuaire_arreter(uuid,text),public.crm_annuaire_appliquer(jsonb,uuid,text),public.crm_annuaire_lot(uuid,jsonb),
  public.crm_annuaire_fin(uuid,jsonb),public.crm_annuaire_decider(uuid,integer,text,integer) to service_role;
-- Une transaction pour l'ensemble du classeur ; la contrainte unique arbitre les imports concurrents.
create or replace function public.crm_importer_suivi(p_lignes jsonb) returns table(creees integer)
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare l jsonb; c uuid; n integer; total integer:=0;
begin
  for l in select value from jsonb_array_elements(p_lignes) loop
    perform id from public.crm_comptes where cip=l->>'cip' order by id for share;
    select count(*),min(id::text)::uuid into n,c from public.crm_comptes where cip=l->>'cip';
    if n<>1 or c is distinct from (l->>'compte_id')::uuid then raise exception 'CIP modifié' using errcode='40001';end if;
    insert into public.crm_activites(compte_id,type,titre,statut,echeance,realise_at,notes,auteur_email,import_empreinte)
      values(c,l->>'type',l->>'titre',l->>'statut',(l->>'echeance')::timestamptz,(l->>'realise_at')::timestamptz,
        l->>'notes',l->>'auteur_email',l->>'import_empreinte')
      on conflict(import_empreinte) where import_empreinte is not null do nothing;
    get diagnostics n=row_count;total:=total+n;
  end loop;
  return query select total;
end; $$;
revoke all on function public.crm_importer_suivi(jsonb) from public,anon,authenticated;
grant execute on function public.crm_importer_suivi(jsonb) to service_role;

-- Lot S1 : plans d'action, communication multi-canal, pilotage.
-- Ordre du bloc : tables nouvelles, colonnes ajoutées, contraintes et index, droits et RLS,
-- déclencheurs du journal, vue, fonctions, rechargement du schéma. Rejouable ; le bloc ne fait
-- qu'ajouter : aucune colonne existante n'est retirée ni renommée, aucune contrainte existante
-- n'est resserrée. Aucune donnée métier préchargée.
-- Sept tables sont journalisées (plans, plan_inscriptions, promotions, canaux, messages,
-- oppositions, objectifs) : elles ne reçoivent que des changements d'état et ne se suppriment pas.
-- Les valeurs recalculées chaque nuit vivent dans les sept autres, non journalisées.

-- Passages du moteur (nuit, reprise de l'historique, envoi) : un seul actif par mode.
create table if not exists public.crm_moteur_passages (
  id uuid primary key default gen_random_uuid(),
  mode text not null check (mode in ('nuit','reprise','envoi')),
  statut text not null default 'en_cours' check (statut in ('en_cours','termine','echec','abandonne')),
  date_calcul date not null,
  debut timestamptz not null default now(), fin timestamptz,
  bilan jsonb not null default '{}' check (jsonb_typeof(bilan) = 'object'),
  erreur_code text check (erreur_code in ('odoo_indisponible','odoo_douteux','series_incompletes','series_illisibles',
    'base_indisponible','blobs_indisponible','delai_depasse','schema_absent','modele','envoi','inconnu')),
  check ((statut = 'en_cours') = (fin is null)),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists crm_moteur_passages_un_actif on public.crm_moteur_passages (mode) where statut = 'en_cours';
create index if not exists crm_moteur_passages_recent on public.crm_moteur_passages (mode, debut desc);

-- Scores du dernier calcul, une ligne par compte, sans historique. Pas de colonne id : la table
-- ne s'écrit que par crm_publier_scores et se lit avec order=compte_id.asc.
create table if not exists public.crm_scores (
  compte_id uuid primary key references public.crm_comptes(id),
  passage_id uuid not null,                         -- sans clé étrangère (les passages sont purgés)
  date_calcul date not null,
  exclusion text check (exclusion in ('bloquee','disparue','hors_territoire','opposition')),
  etape_vie text check (etape_vie in ('inscrite','demarrage','a_consolider','reguliere','occasionnelle','perdue','essai_sans_suite')),
  alerte text check (alerte in ('silence','decrochage','baisse','gamme')),
  gammes text[] not null default '{}' check (gammes <@ array['chers','glp','fond']),
  recence integer check (recence >= 0),             -- jours depuis la dernière facture positive
  anciennete integer check (anciennete >= 0),       -- jours depuis la première facture
  ca_30 numeric, courant_30 numeric,                -- pas de borne basse (avoirs)
  base_mensuelle numeric, indice numeric,
  risque numeric check (risque between 0 and 1),
  risque_niveau text check (risque_niveau in ('fort','moyen','faible')),
  risque_frequence numeric check (risque_frequence between 0 and 1),
  risque_nuits_fort integer not null default 0 check (risque_nuits_fort >= 0),
  baisse numeric check (baisse between 0 and 1),
  croissance numeric check (croissance between 0 and 1),
  demarrage numeric check (demarrage between 0 and 1),
  activation numeric check (activation between 0 and 1),
  ecart_semblables numeric,
  ecart_detail jsonb not null default '[]' check (jsonb_typeof(ecart_detail) = 'array'),
  enjeu numeric,                                    -- euros par mois
  plan_conseille text check (plan_conseille ~ '^[a-z][a-z0-9_]{1,29}$'),
  motif_conseille text check (motif_conseille ~ '^[a-z][a-z0-9_]{1,29}$'),
  raisons jsonb not null default '[]' check (jsonb_typeof(raisons) = 'array'),
  produits jsonb not null default '[]' check (jsonb_typeof(produits) = 'array'),
  modeles jsonb not null default '{}' check (jsonb_typeof(modeles) = 'object'),
  joignable jsonb not null default '{}' check (jsonb_typeof(joignable) = 'object'),
  updated_at timestamptz not null default now()
);
create index if not exists crm_scores_plan on public.crm_scores (plan_conseille, motif_conseille) where plan_conseille is not null;

-- Modèles appris : un seul actif par nom, 26 numéros gardés.
create table if not exists public.crm_modeles (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (nom ~ '^[a-z][a-z0-9_]{1,29}$'),
  numero integer not null check (numero > 0),
  entraine_le date not null,
  observations integer not null default 0 check (observations >= 0),
  mesures jsonb not null default '{}' check (jsonb_typeof(mesures) = 'object'),
  fiable boolean not null default false, actif boolean not null default false,
  fige boolean not null default false,              -- table figée à la mise en service (retours, activation)
  empreinte text check (empreinte ~ '^[0-9a-f]{64}$'),
  unique (nom, numero),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists crm_modeles_un_actif on public.crm_modeles (nom) where actif;

-- Plans d'action. Une ligne absente vaut « en préparation » avec les valeurs par défaut du code.
create table if not exists public.crm_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_]{1,29}$'),
  modele text not null check (modele in ('reconquete','lancement','developpement','libre')),
  nom text not null check (length(btrim(nom)) between 1 and 80),
  etat text not null default 'preparation' check (etat in ('preparation','actif','en_pause')),
  responsable_email text,
  etapes jsonb not null default '{}' check (jsonb_typeof(etapes) = 'object'),      -- { motif: [étape…] }
  reglages jsonb not null default '{}' check (jsonb_typeof(reglages) = 'object'),
  textes_relus_le timestamptz, textes_relus_par text,
  demarre_le timestamptz, demarre_par text,
  check (etat = 'preparation' or (responsable_email is not null and textes_relus_le is not null)),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Inscriptions : une seule active par compte, tous plans confondus.
create table if not exists public.crm_plan_inscriptions (
  id uuid primary key default gen_random_uuid(),
  plan text not null references public.crm_plans(code),
  compte_id uuid not null references public.crm_comptes(id),
  motif text not null check (motif ~ '^[a-z][a-z0-9_]{1,29}$'),
  statut text not null default 'en_attente' check (statut in ('en_attente','en_cours','en_pause','reussi','sans_effet','sorti')),
  temoin boolean not null default false,
  rang integer not null default 0 check (rang >= 0),      -- indice dans « sequence » de la prochaine étape ou de l'étape ouverte
  sequence jsonb not null check (jsonb_typeof(sequence) = 'array'),   -- copie des étapes à l'entrée
  assigne_email text not null,
  reference numeric, enjeu numeric,                       -- figés à l'entrée
  score numeric check (score between 0 and 1),            -- figé à l'entrée
  attendu numeric check (attendu between 0 and 1),        -- probabilité de réussite SANS action, figée à l'entrée
  entree date not null, sortie date,
  motif_sortie text check (motif_sortie ~ '^[a-z][a-z0-9_]{1,29}$'),
  resultat jsonb not null default '{}' check (jsonb_typeof(resultat) = 'object'),
  controle jsonb not null default '{}' check (jsonb_typeof(controle) = 'object'),  -- liste « Prête à commander ? » cochée à la main
  source text not null default 'moteur' check (source in ('moteur','manuel')),
  unique (id, compte_id),
  check ((statut in ('reussi','sans_effet','sorti')) = (sortie is not null)),
  check (sortie is null or sortie >= entree),
  check (not (temoin and motif = 'perdue')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists crm_plan_inscriptions_active on public.crm_plan_inscriptions (compte_id)
  where statut in ('en_attente','en_cours','en_pause');
create index if not exists crm_plan_inscriptions_plan on public.crm_plan_inscriptions (plan, statut, entree, id);
create index if not exists crm_plan_inscriptions_compte on public.crm_plan_inscriptions (compte_id, sortie);

create table if not exists public.crm_promotions (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(btrim(nom)) between 1 and 120),
  type text not null check (type in ('offre_prix','mise_en_avant')),
  menu_cle text check (menu_cle ~ '^promo_[0-9]{1,16}$'),
  accroche text, conditions text, objectif text,
  statut text not null default 'brouillon' check (statut in ('brouillon','planifiee','en_cours','terminee','archivee')),
  debut date not null, fin date not null,
  produits jsonb not null default '[]' check (jsonb_typeof(produits) = 'array'),   -- [{ id, cip, nom, classe }]
  classe_contenu text not null default 'medicament' check (classe_contenu in ('hors_medicament','medicament')),
  canaux text[] not null default '{}',
  audience jsonb not null default '{}' check (jsonb_typeof(audience) = 'object'),
  temoin_pct integer not null default 0 check (temoin_pct between 0 and 30),
  audience_figee_le timestamptz,
  responsable_email text, notes text,
  check (fin >= debut),
  check (type = 'offre_prix' or menu_cle is null),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists crm_promotions_periode on public.crm_promotions (statut, debut, fin);

-- Liste arrêtée des destinataires d'une promotion. Pas de colonne id : lecture avec
-- order=rang.asc,compte_id.asc.
create table if not exists public.crm_promotion_cibles (
  promotion_id uuid not null references public.crm_promotions(id),
  compte_id uuid not null references public.crm_comptes(id),
  score numeric, rang integer not null check (rang > 0),
  temoin boolean not null default false,
  statut text not null default 'ciblee' check (statut in ('ciblee','exclue')),
  exclusion text check (exclusion ~ '^[a-z][a-z0-9_]{1,29}$'),             -- raison de l'écart
  ca_avant numeric, ca_pendant numeric, ca_apres numeric, acheteuse boolean,   -- ca_apres : null avant la mesure définitive
  created_at timestamptz not null default now(),
  primary key (promotion_id, compte_id),
  check ((statut = 'exclue') = (exclusion is not null)),
  check (not (temoin and statut = 'exclue'))
);
create index if not exists crm_promotion_cibles_compte on public.crm_promotion_cibles (compte_id);

-- Mesure d'une promotion. Pas de colonne id : lecture avec order=promotion_id.asc.
create table if not exists public.crm_promotion_mesures (
  promotion_id uuid primary key references public.crm_promotions(id),
  etat text not null check (etat in ('en_cours','provisoire','definitive')),
  mesure jsonb not null default '{}' check (jsonb_typeof(mesure) = 'object'),
  calcule_le timestamptz not null default now()
);

create table if not exists public.crm_canaux (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_]{1,29}$'),
  libelle text not null check (length(btrim(libelle)) between 1 and 40),
  mode text not null default 'manuel' check (mode in ('automatique','assiste','manuel')),
  couleur text check (couleur ~ '^#[0-9a-f]{6}$'),
  actif boolean not null default true, ordre integer not null default 100,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.crm_messages (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid references public.crm_promotions(id),
  canal text not null check (canal ~ '^[a-z][a-z0-9_]{1,29}$'),
  date_prevue date not null,
  heure_prevue text not null default '10:00' check (heure_prevue ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  titre text, corps text not null default '', lien text,
  audience text not null default 'cibles' check (audience in ('cibles','toutes','groupe')),
  taille integer check (taille > 0),                   -- N meilleures cibles ; null = toutes les cibles
  statut text not null default 'brouillon' check (statut in ('brouillon','valide','programme','en_cours','envoye','annule','echec')),
  valide_par text, valide_le timestamptz, valide_empreinte text check (valide_empreinte ~ '^[0-9a-f]{64}$'),
  attestation_nom text, attestation_le timestamptz,    -- pharmacien responsable (contenu « médicament »)
  envoye_par text, envoye_le timestamptz, pris_le timestamptz,
  bilan jsonb not null default '{}' check (jsonb_typeof(bilan) = 'object'),   -- nombres, dates, codes seulement
  reference_externe text,                              -- notification : identifiant de l'annonce
  erreur_code text check (erreur_code in ('annonce_erreur','aucun_envoi')),   -- message « echec » seulement
  notes text,
  check (statut in ('brouillon','annule') or (valide_par is not null and valide_le is not null)),
  check (promotion_id is not null or audience <> 'cibles'),
  check (canal <> 'push' or audience = 'cibles'),
  check ((attestation_nom is null) = (attestation_le is null)),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists crm_messages_date on public.crm_messages (date_prevue, id);
create index if not exists crm_messages_promotion on public.crm_messages (promotion_id);

-- Lignes d'envoi : aucune adresse en clair, seulement son empreinte (vide pour WhatsApp).
create table if not exists public.crm_message_envois (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.crm_messages(id),
  compte_id uuid not null references public.crm_comptes(id),
  empreinte text not null default '' check (empreinte = '' or empreinte ~ '^[0-9a-f]{64}$'),  -- e-mail : une ligne par adresse
  statut text not null default 'a_faire' check (statut in ('a_faire','en_cours','envoye','echec','oppose','sans_coordonnee','bloque')),
  fait_le timestamptz, fait_par text,
  detail text check (detail ~ '^[a-z][a-z0-9_]{1,29}$'),                   -- code fermé, jamais un message brut
  unique (message_id, compte_id, empreinte),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists crm_message_envois_compte on public.crm_message_envois (compte_id);
create index if not exists crm_message_envois_date on public.crm_message_envois (created_at);

-- Refus de contact : jamais effacés, levés par un admin avec un motif.
create table if not exists public.crm_oppositions (
  id uuid primary key default gen_random_uuid(),
  compte_id uuid references public.crm_comptes(id),
  canal text not null check (canal in ('tous','email','whatsapp','telephone','push','visite')),
  empreinte text check (empreinte ~ '^[0-9a-f]{64}$'),
  source text not null check (source in ('lien','manuel')),
  motif text, auteur_email text,
  leve_le timestamptz, leve_par text, leve_motif text,
  check (compte_id is not null or empreinte is not null),
  check (canal <> 'tous' or (compte_id is not null and empreinte is null)),
  check ((leve_le is null) = (leve_par is null)),
  check (leve_le is null or length(btrim(coalesce(leve_motif, ''))) > 0),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists crm_oppositions_active on public.crm_oppositions
  (coalesce(compte_id, '00000000-0000-0000-0000-000000000000'::uuid), canal, coalesce(empreinte, '')) where leve_le is null;
create index if not exists crm_oppositions_empreinte on public.crm_oppositions (empreinte) where leve_le is null;

create table if not exists public.crm_objectifs (
  id uuid primary key default gen_random_uuid(),
  periode text not null check (periode ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  indicateur text not null check (indicateur ~ '^[a-z][a-z0-9_]{1,29}$'),
  perimetre text not null check (perimetre ~ '^(global|plan:[a-z][a-z0-9_]{1,29}|personne:[^\s]{3,200})$'),
  libelle text, unite text,
  proposition numeric,                                 -- écrite par le système seulement
  cible numeric,                                       -- écrite par l'admin seulement ; null tant que non validée
  statut text not null default 'propose' check (statut in ('propose','valide')),
  source text not null default 'systeme' check (source in ('systeme','manuel')),
  realise_saisi numeric,                               -- objectif libre : réalisé saisi à la main
  detail jsonb not null default '{}' check (jsonb_typeof(detail) = 'object'),      -- hypothèses de la proposition
  valide_par text, valide_le timestamptz,
  unique (periode, indicateur, perimetre),
  check (statut <> 'valide' or cible is not null),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Réalisé des objectifs, recalculé chaque nuit. Pas de colonne id : lecture avec order=objectif_id.asc.
create table if not exists public.crm_objectifs_realises (
  objectif_id uuid primary key references public.crm_objectifs(id),
  realise numeric, attendu numeric, projection numeric,
  points jsonb not null default '[]' check (jsonb_typeof(points) = 'array'),       -- [{ jour, realise }]
  detail jsonb not null default '{}' check (jsonb_typeof(detail) = 'object'),
  calcule_le timestamptz not null default now()
);
-- Clés UUID ou composites : aucune séquence pour ces quatorze tables.

-- Colonnes ajoutées aux tables existantes (écrites aussi dans leur bloc d'origine, sans contrôle).
alter table public.crm_comptes add column if not exists mobile text;                 -- mobile de la fiche Odoo, normalisé (+33…), écrit par le moteur
alter table public.crm_comptes add column if not exists inscrit_le date;             -- date de création de la fiche Odoo
alter table public.crm_comptes add column if not exists tournee text;                -- x_studio_tourne tel quel ('0' = aucune tournée)
alter table public.crm_comptes add column if not exists commercial_odoo_email text;  -- adresse du commercial Odoo (user_id → res.users)
alter table public.crm_comptes add column if not exists fusion_vers uuid;            -- compte principal ; admin seulement
alter table public.crm_comptes add column if not exists sans_cip_depuis date;        -- premier constat de fiche sans CIP ; null sinon
-- crm_activites.type n'est pas touché : le canal d'une action de plan ou de promotion vit dans « canal ».
-- script, message et objet sont figés à la création de l'activité (objet : e-mail d'une étape seulement).
alter table public.crm_activites add column if not exists origine text not null default 'saisie';
alter table public.crm_activites add column if not exists canal text;
alter table public.crm_activites add column if not exists inscription_id uuid;
alter table public.crm_activites add column if not exists rang_plan integer;
alter table public.crm_activites add column if not exists tentative integer;
alter table public.crm_activites add column if not exists script text;
alter table public.crm_activites add column if not exists message text;
alter table public.crm_activites add column if not exists objet text;
alter table public.crm_activites add column if not exists resultat_code text;
alter table public.crm_activites add column if not exists frein text;
alter table public.crm_activites add column if not exists message_id uuid;
alter table public.crm_equipe add column if not exists capacite_jour integer;        -- null = non réglée : ni action de plan ni appel de promotion
alter table public.crm_reglages add column if not exists moteur jsonb not null default '{}';

-- Contraintes nommées, refaites à chaque passage (drop puis add), et index.
alter table public.crm_comptes drop constraint if exists crm_comptes_fusion_fk;
alter table public.crm_comptes add constraint crm_comptes_fusion_fk foreign key (fusion_vers) references public.crm_comptes(id);
alter table public.crm_comptes drop constraint if exists crm_comptes_fusion_check;
alter table public.crm_comptes add constraint crm_comptes_fusion_check check (fusion_vers is null or fusion_vers <> id);
create index if not exists crm_comptes_cip on public.crm_comptes (cip) where cip is not null;

-- canal_prefere accepte « whatsapp ». Le nom de l'ancien contrôle n'est pas garanti sur une base
-- déjà créée : tout contrôle portant sur la colonne est retiré, puis le contrôle nommé est posé.
do $$
declare k record;
begin
  for k in select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.crm_contacts'::regclass and c.contype = 'c' and a.attname = 'canal_prefere'
  loop
    execute format('alter table public.crm_contacts drop constraint %I', k.conname);
  end loop;
end;
$$;
alter table public.crm_contacts add constraint crm_contacts_canal_prefere_check check (canal_prefere in ('telephone','email','visite','whatsapp'));

alter table public.crm_activites drop constraint if exists crm_activites_origine_check;
alter table public.crm_activites add constraint crm_activites_origine_check check (origine in ('saisie','plan','promotion'));
alter table public.crm_activites drop constraint if exists crm_activites_canal_check;
alter table public.crm_activites add constraint crm_activites_canal_check check (canal in ('telephone','whatsapp','email','visite'));
alter table public.crm_activites drop constraint if exists crm_activites_rang_check;
alter table public.crm_activites add constraint crm_activites_rang_check check (rang_plan is null or rang_plan >= 0);
alter table public.crm_activites drop constraint if exists crm_activites_tentative_check;
alter table public.crm_activites add constraint crm_activites_tentative_check check (tentative is null or tentative between 0 and 9);
alter table public.crm_activites drop constraint if exists crm_activites_resultat_check;
alter table public.crm_activites add constraint crm_activites_resultat_check
  check (resultat_code in ('joint','non_joint','interesse','commande','refus','rappeler','sans_suite','envoye'));
alter table public.crm_activites drop constraint if exists crm_activites_frein_check;
alter table public.crm_activites add constraint crm_activites_frein_check
  check (frein in ('prix','rupture','concurrent','logiciel','tresorerie','livraison','fermeture','autre'));
alter table public.crm_activites drop constraint if exists crm_activites_plan_check;
alter table public.crm_activites add constraint crm_activites_plan_check check ((inscription_id is not null) = (origine = 'plan'));
alter table public.crm_activites drop constraint if exists crm_activites_promo_check;
alter table public.crm_activites add constraint crm_activites_promo_check check ((message_id is not null) = (origine = 'promotion'));
-- L'inscription et l'activité portent le même compte : clé composite sur unique (id, compte_id).
alter table public.crm_activites drop constraint if exists crm_activites_inscription_fk;
alter table public.crm_activites add constraint crm_activites_inscription_fk
  foreign key (inscription_id, compte_id) references public.crm_plan_inscriptions(id, compte_id);
alter table public.crm_activites drop constraint if exists crm_activites_message_fk;
alter table public.crm_activites add constraint crm_activites_message_fk foreign key (message_id) references public.crm_messages(id);
-- Une seule activité par étape d'une inscription, une seule ouverte à la fois, une seule par
-- message et par compte : rejouer le calcul de la nuit ne crée rien deux fois.
create unique index if not exists crm_activites_etape_plan on public.crm_activites (inscription_id, rang_plan)
  where inscription_id is not null and statut <> 'annule';
create unique index if not exists crm_activites_plan_ouverte on public.crm_activites (inscription_id)
  where inscription_id is not null and statut = 'a_faire';
create unique index if not exists crm_activites_message_cible on public.crm_activites (message_id, compte_id)
  where message_id is not null;
create index if not exists crm_activites_origine on public.crm_activites (origine, statut, echeance) where origine <> 'saisie';

alter table public.crm_equipe drop constraint if exists crm_equipe_capacite_check;
alter table public.crm_equipe add constraint crm_equipe_capacite_check check (capacite_jour is null or capacite_jour between 0 and 99);
alter table public.crm_reglages drop constraint if exists crm_reglages_moteur_check;
alter table public.crm_reglages add constraint crm_reglages_moteur_check check (jsonb_typeof(moteur) = 'object');

-- Droits et RLS : aucune politique, aucun droit public ou navigateur ; service_role seul.
-- Les droits donnés d'office par la plate-forme sont retirés avant d'accorder le strict nécessaire.
alter table public.crm_moteur_passages enable row level security;
alter table public.crm_scores enable row level security;
alter table public.crm_modeles enable row level security;
alter table public.crm_plans enable row level security;
alter table public.crm_plan_inscriptions enable row level security;
alter table public.crm_promotions enable row level security;
alter table public.crm_promotion_cibles enable row level security;
alter table public.crm_promotion_mesures enable row level security;
alter table public.crm_canaux enable row level security;
alter table public.crm_messages enable row level security;
alter table public.crm_message_envois enable row level security;
alter table public.crm_oppositions enable row level security;
alter table public.crm_objectifs enable row level security;
alter table public.crm_objectifs_realises enable row level security;
revoke all on table public.crm_moteur_passages, public.crm_scores, public.crm_modeles, public.crm_plans,
  public.crm_plan_inscriptions, public.crm_promotions, public.crm_promotion_cibles, public.crm_promotion_mesures,
  public.crm_canaux, public.crm_messages, public.crm_message_envois, public.crm_oppositions, public.crm_objectifs,
  public.crm_objectifs_realises from public, anon, authenticated, service_role;
-- Tables recalculées : suppression permise (purges, remplacement d'une liste).
grant select, insert, update, delete on table public.crm_scores, public.crm_modeles, public.crm_moteur_passages,
  public.crm_promotion_cibles, public.crm_promotion_mesures, public.crm_message_envois, public.crm_objectifs_realises to service_role;
-- Tables journalisées : jamais de suppression.
grant select, insert, update on table public.crm_plans, public.crm_plan_inscriptions, public.crm_promotions,
  public.crm_canaux, public.crm_messages, public.crm_oppositions, public.crm_objectifs to service_role;
-- Tables journalisées d'avant ce lot : même règle. Supabase donne d'office tous les droits à service_role ;
-- aucune fonction du site ne supprime dans ces tables (les fonctions « security definer » ne sont pas concernées).
revoke delete, truncate on table public.crm_comptes, public.crm_contacts, public.crm_activites, public.crm_opportunites,
  public.crm_equipe, public.crm_reglages, public.crm_rapprochements from service_role;

-- Déclencheurs du journal : crm_auditer lit NEW.id et nomme l'objet d'après la table (sans « crm_ »).
drop trigger if exists crm_audit on public.crm_plans;
create trigger crm_audit after insert or update or delete on public.crm_plans for each row execute function public.crm_auditer();
drop trigger if exists crm_audit on public.crm_plan_inscriptions;
create trigger crm_audit after insert or update or delete on public.crm_plan_inscriptions for each row execute function public.crm_auditer();
drop trigger if exists crm_audit on public.crm_promotions;
create trigger crm_audit after insert or update or delete on public.crm_promotions for each row execute function public.crm_auditer();
drop trigger if exists crm_audit on public.crm_canaux;
create trigger crm_audit after insert or update or delete on public.crm_canaux for each row execute function public.crm_auditer();
drop trigger if exists crm_audit on public.crm_messages;
create trigger crm_audit after insert or update or delete on public.crm_messages for each row execute function public.crm_auditer();
drop trigger if exists crm_audit on public.crm_oppositions;
create trigger crm_audit after insert or update or delete on public.crm_oppositions for each row execute function public.crm_auditer();
drop trigger if exists crm_audit on public.crm_objectifs;
create trigger crm_audit after insert or update or delete on public.crm_objectifs for each row execute function public.crm_auditer();

-- Vue privée des comptes avec leur suivi : les colonnes de crm_comptes_indicateurs, nommées une
-- à une dans leur ordre (jamais v.* : le rejeu doit rester possible quand l'ancienne vue grandit),
-- puis celles des scores. Toute colonne ajoutée plus tard l'est à la fin.
create or replace view public.crm_comptes_suivi as
select v.id,v.odoo_id,v.finess,v.siret,v.cip,v.nom,v.adresse,v.code_postal,v.ville,v.departement,v.telephone,v.email,
  v.statut,v.source,v.commercial_email,v.groupement,v.logiciel,v.etiquettes,v.notes,v.archive,v.version,v.created_at,v.updated_at,
  v.indicateurs,v.periode_fin,v.ca,v.evolution,v.profil,v.action_proposee,v.non_servi,v.annuaire_maj,v.annuaire_site,
  s.etape_vie,s.alerte,s.plan_conseille,s.motif_conseille,s.exclusion,s.enjeu,s.risque_niveau,s.date_calcul as scores_du
from public.crm_comptes_indicateurs v left join public.crm_scores s on s.compte_id = v.id;
revoke all on public.crm_comptes_suivi from public, anon, authenticated;
grant select on public.crm_comptes_suivi to service_role;

-- Fonctions du lot. Toutes rendent un ENSEMBLE (le stock exige un tableau), s'exécutent avec les
-- droits de l'appelant et ne sont ouvertes qu'à service_role. Tout update et tout delete porte un
-- where. Codes d'erreur, et seulement ceux-ci : 23514 argument invalide, 23503 référence
-- inexistante, 23505 doublon, 40001 état périmé ou version différente. Les arguments sont
-- contrôlés avant toute lecture de l'état. Verrous consultatifs du lot : (20261122, 5) et (20261122, 6).

-- Ouvre un passage du moteur, en une transaction : expiration des passages de plus de 20 minutes
-- (tous modes), zéro ligne si le mode tourne déjà (nuit et reprise s'excluent : elles écrivent les
-- mêmes séries), 200 passages gardés par mode.
create or replace function public.crm_commencer_moteur(p_mode text, p_date date) returns setof public.crm_moteur_passages
language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if p_mode is null or p_mode not in ('nuit','reprise','envoi') or p_date is null then
    raise exception 'Mode ou date du passage invalide' using errcode = '23514';
  end if;
  perform pg_advisory_xact_lock(20261122, 5);
  update public.crm_moteur_passages set statut = 'abandonne', erreur_code = 'delai_depasse', fin = clock_timestamp(),
    updated_at = clock_timestamp(), version = version + 1
    where statut = 'en_cours' and debut <= clock_timestamp() - interval '20 minutes';
  if exists (select 1 from public.crm_moteur_passages where statut = 'en_cours'
      and (mode = p_mode or (p_mode in ('nuit','reprise') and mode in ('nuit','reprise')))) then
    return;
  end if;
  delete from public.crm_moteur_passages where mode = p_mode and id in (
    select id from public.crm_moteur_passages where mode = p_mode order by debut desc, id desc offset 199);
  return query insert into public.crm_moteur_passages (mode, date_calcul) values (p_mode, p_date) returning *;
end;
$$;

-- Publie les scores d'un passage de nuit encore valide : tous les comptes du lot sont écrits et
-- ceux qui n'y sont plus sont retirés, dans la même transaction. Pas d'historique en base.
create or replace function public.crm_publier_scores(p_passage uuid, p_date date, p_scores jsonb)
returns table(ecrits integer, retires integer)
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_passage public.crm_moteur_passages; v_ecrits integer; v_retires integer;
begin
  if p_date is null or p_scores is null or jsonb_typeof(p_scores) <> 'array' then
    raise exception 'Scores : date et tableau non vide attendus' using errcode = '23514';
  end if;
  if jsonb_array_length(p_scores) = 0 or exists (select 1 from jsonb_array_elements(p_scores) e
      where jsonb_typeof(e) <> 'object' or nullif(e->>'compte_id', '') is null) then
    raise exception 'Scores : date et tableau non vide attendus' using errcode = '23514';
  end if;
  select * into v_passage from public.crm_moteur_passages
    where id = p_passage and mode = 'nuit' and statut = 'en_cours' for update;
  if v_passage.id is null or v_passage.debut <= clock_timestamp() - interval '20 minutes' then
    raise exception 'Passage de nuit expiré' using errcode = '40001';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_scores) as x(compte_id uuid) group by x.compte_id having count(*) > 1) then
    raise exception 'Compte en double dans le lot de scores' using errcode = '23505';
  end if;
  insert into public.crm_scores (compte_id, passage_id, date_calcul, exclusion, etape_vie, alerte, gammes, recence, anciennete,
      ca_30, courant_30, base_mensuelle, indice, risque, risque_niveau, risque_frequence, risque_nuits_fort, baisse, croissance,
      demarrage, activation, ecart_semblables, ecart_detail, enjeu, plan_conseille, motif_conseille, raisons, produits, modeles,
      joignable, updated_at)
    select x.compte_id, p_passage, p_date, x.exclusion, x.etape_vie, x.alerte, coalesce(x.gammes, '{}'), x.recence, x.anciennete,
      x.ca_30, x.courant_30, x.base_mensuelle, x.indice, x.risque, x.risque_niveau, x.risque_frequence,
      coalesce(x.risque_nuits_fort, 0), x.baisse, x.croissance, x.demarrage, x.activation, x.ecart_semblables,
      coalesce(x.ecart_detail, '[]'), x.enjeu, x.plan_conseille, x.motif_conseille, coalesce(x.raisons, '[]'),
      coalesce(x.produits, '[]'), coalesce(x.modeles, '{}'), coalesce(x.joignable, '{}'), clock_timestamp()
    from jsonb_to_recordset(p_scores) as x(compte_id uuid, exclusion text, etape_vie text, alerte text, gammes text[],
      recence integer, anciennete integer, ca_30 numeric, courant_30 numeric, base_mensuelle numeric, indice numeric,
      risque numeric, risque_niveau text, risque_frequence numeric, risque_nuits_fort integer, baisse numeric,
      croissance numeric, demarrage numeric, activation numeric, ecart_semblables numeric, ecart_detail jsonb,
      enjeu numeric, plan_conseille text, motif_conseille text, raisons jsonb, produits jsonb, modeles jsonb, joignable jsonb)
    on conflict (compte_id) do update set passage_id = excluded.passage_id, date_calcul = excluded.date_calcul,
      exclusion = excluded.exclusion, etape_vie = excluded.etape_vie, alerte = excluded.alerte, gammes = excluded.gammes,
      recence = excluded.recence, anciennete = excluded.anciennete, ca_30 = excluded.ca_30, courant_30 = excluded.courant_30,
      base_mensuelle = excluded.base_mensuelle, indice = excluded.indice, risque = excluded.risque,
      risque_niveau = excluded.risque_niveau, risque_frequence = excluded.risque_frequence,
      risque_nuits_fort = excluded.risque_nuits_fort, baisse = excluded.baisse, croissance = excluded.croissance,
      demarrage = excluded.demarrage, activation = excluded.activation, ecart_semblables = excluded.ecart_semblables,
      ecart_detail = excluded.ecart_detail, enjeu = excluded.enjeu, plan_conseille = excluded.plan_conseille,
      motif_conseille = excluded.motif_conseille, raisons = excluded.raisons, produits = excluded.produits,
      modeles = excluded.modeles, joignable = excluded.joignable, updated_at = excluded.updated_at;
  get diagnostics v_ecrits = row_count;
  delete from public.crm_scores s where not exists (
    select 1 from jsonb_array_elements(p_scores) e where (e->>'compte_id')::uuid = s.compte_id);
  get diagnostics v_retires = row_count;
  return query select v_ecrits, v_retires;
end;
$$;

-- Active un modèle appris : numéro suivant du nom, l'ancien actif est désactivé dans la même
-- transaction, 26 numéros gardés. Une table figée à la mise en service ne se remplace pas.
create or replace function public.crm_activer_modele(p_modele jsonb) returns setof public.crm_modeles
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_nom text; v_numero integer;
begin
  if p_modele is null or jsonb_typeof(p_modele) <> 'object' then
    raise exception 'Modèle : nom et date d''entraînement attendus' using errcode = '23514';
  end if;
  v_nom := nullif(p_modele->>'nom', '');
  if v_nom is null or nullif(p_modele->>'entraine_le', '') is null then
    raise exception 'Modèle : nom et date d''entraînement attendus' using errcode = '23514';
  end if;
  perform pg_advisory_xact_lock(20261122, 6);
  if exists (select 1 from public.crm_modeles where nom = v_nom and actif and fige) then
    raise exception 'Modèle figé : il ne se remplace pas' using errcode = '40001';
  end if;
  select coalesce(max(numero), 0) + 1 into v_numero from public.crm_modeles where nom = v_nom;
  update public.crm_modeles set actif = false, updated_at = clock_timestamp(), version = version + 1
    where nom = v_nom and actif;
  return query insert into public.crm_modeles (nom, numero, entraine_le, observations, mesures, fiable, actif, fige, empreinte)
    select v_nom, v_numero, x.entraine_le, coalesce(x.observations, 0), coalesce(x.mesures, '{}'), coalesce(x.fiable, false),
      true, coalesce(x.fige, false), x.empreinte
    from jsonb_to_record(p_modele) as x(entraine_le date, observations integer, mesures jsonb, fiable boolean, fige boolean, empreinte text)
    returning *;
  delete from public.crm_modeles where nom = v_nom and not actif and numero not in (
    select numero from public.crm_modeles where nom = v_nom order by numero desc limit 26);
end;
$$;

-- Inscrit des pharmacies dans des plans. Les lignes d'un plan qui n'est pas actif sont ignorées,
-- comme celles d'une pharmacie déjà inscrite (index unique partiel) : seules les inscriptions
-- créées sont rendues. Un témoin naît « en_cours », les autres « en_attente ».
create or replace function public.crm_entrer_en_plan(p_lignes jsonb) returns setof public.crm_plan_inscriptions
language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if p_lignes is null or jsonb_typeof(p_lignes) <> 'array' then
    raise exception 'Inscriptions : tableau attendu' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lignes) e where jsonb_typeof(e) <> 'object'
      or nullif(e->>'plan', '') is null or nullif(e->>'compte_id', '') is null or nullif(e->>'motif', '') is null
      or (e->'sequence') is null or jsonb_typeof(e->'sequence') = 'null'
      or nullif(e->>'assigne_email', '') is null or nullif(e->>'entree', '') is null) then
    raise exception 'Inscription incomplète' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_lignes) as x(plan text)
      where not exists (select 1 from public.crm_plans p where p.code = x.plan)) then
    raise exception 'Plan inconnu' using errcode = '23503';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_lignes) as x(compte_id uuid)
      where not exists (select 1 from public.crm_comptes c where c.id = x.compte_id)) then
    raise exception 'Compte inconnu' using errcode = '23503';
  end if;
  return query insert into public.crm_plan_inscriptions (plan, compte_id, motif, statut, temoin, rang, sequence,
      assigne_email, reference, enjeu, score, attendu, entree, source)
    select x.plan, x.compte_id, x.motif, case when coalesce(x.temoin, false) then 'en_cours' else 'en_attente' end,
      coalesce(x.temoin, false), 0, x.sequence, x.assigne_email, x.reference, x.enjeu, x.score, x.attendu, x.entree,
      coalesce(x.source, 'moteur')
    from jsonb_to_recordset(p_lignes) as x(plan text, compte_id uuid, motif text, temoin boolean, sequence jsonb,
      assigne_email text, reference numeric, enjeu numeric, score numeric, attendu numeric, entree date, source text)
    join public.crm_plans p on p.code = x.plan and p.etat = 'actif'
    on conflict (compte_id) where statut in ('en_attente','en_cours','en_pause') do nothing
    returning *;
end;
$$;

-- SEULE écriture qui fait progresser, suspend, reprend ou clôt une inscription (moteur et API).
-- Sur la ligne verrouillée : contrôle du rang attendu, annulation de l'activité ouverte à la pause
-- ou à la clôture, création de l'étape suivante, mise à jour de l'inscription. « en_cours » ne se
-- demande que pour reprendre une pause ; le passage d'« en_attente » à « en_cours » se fait seul,
-- à la création de la première activité.
create or replace function public.crm_avancer_inscription(p_inscription uuid, p_rang_attendu integer,
  p_activite jsonb default null, p_changement jsonb default '{}')
returns setof public.crm_plan_inscriptions
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_ins public.crm_plan_inscriptions;
  v_act jsonb := nullif(p_activite, 'null'::jsonb);
  v_chg jsonb := coalesce(nullif(p_changement, 'null'::jsonb), '{}'::jsonb);
  v_statut text;
  v_resultat jsonb;
  v_creee boolean := false;
begin
  if jsonb_typeof(v_chg) <> 'object' or (v_act is not null and jsonb_typeof(v_act) <> 'object') then
    raise exception 'Activité ou changement : objet attendu' using errcode = '23514';
  end if;
  v_statut := v_chg->>'statut';
  v_resultat := nullif(v_chg->'resultat', 'null'::jsonb);
  if (v_statut is not null and v_statut not in ('en_cours','en_pause','reussi','sans_effet','sorti'))
    or (v_statut in ('reussi','sans_effet','sorti') and nullif(v_chg->>'sortie', '') is null)
    or (v_resultat is not null and jsonb_typeof(v_resultat) <> 'object')
    or (v_act is not null and v_statut in ('en_pause','reussi','sans_effet','sorti'))
    or (v_act is not null and (nullif(v_act->>'type', '') is null or nullif(v_act->>'titre', '') is null
      or nullif(v_act->>'assigne_email', '') is null or nullif(v_act->>'auteur_email', '') is null
      or nullif(v_act->>'rang_plan', '') is null)) then
    raise exception 'Avancement d''inscription invalide' using errcode = '23514';
  end if;
  select * into v_ins from public.crm_plan_inscriptions where id = p_inscription for update;
  if v_ins.id is null then
    raise exception 'Inscription inconnue' using errcode = '23503';
  end if;
  if v_ins.rang is distinct from p_rang_attendu or v_ins.statut in ('reussi','sans_effet','sorti')
    or (v_statut = 'en_cours' and v_ins.statut <> 'en_pause') then
    raise exception 'Inscription déjà avancée ou close' using errcode = '40001';
  end if;
  if v_statut in ('en_pause','reussi','sans_effet','sorti') then
    update public.crm_activites set statut = 'annule', updated_at = clock_timestamp(), version = version + 1
      where inscription_id = p_inscription and statut = 'a_faire';
  end if;
  if nullif(v_chg->>'assigne_email', '') is not null then
    update public.crm_activites set assigne_email = v_chg->>'assigne_email', updated_at = clock_timestamp(), version = version + 1
      where inscription_id = p_inscription and statut = 'a_faire';
  end if;
  if v_act is not null then
    if exists (select 1 from public.crm_activites where inscription_id = p_inscription and statut = 'a_faire')
      or (v_ins.statut = 'en_pause' and v_statut is distinct from 'en_cours') then
      raise exception 'Une activité est déjà ouverte, ou l''inscription est en pause' using errcode = '40001';
    end if;
    insert into public.crm_activites (compte_id, inscription_id, origine, statut, tentative, type, canal, titre, echeance,
        assigne_email, auteur_email, script, message, objet, rang_plan)
      select v_ins.compte_id, v_ins.id, 'plan', 'a_faire', 0, x.type, x.canal, x.titre, x.echeance,
        x.assigne_email, x.auteur_email, x.script, x.message,
        case when coalesce(x.canal, x.type) = 'email' then x.objet end, x.rang_plan   -- objet : étape e-mail seulement
      from jsonb_to_record(v_act) as x(type text, canal text, titre text, echeance timestamptz, assigne_email text,
        auteur_email text, script text, message text, objet text, rang_plan integer);
    v_creee := true;
  end if;
  return query update public.crm_plan_inscriptions set
      rang = coalesce((v_chg->>'rang')::integer, (v_act->>'rang_plan')::integer, rang),
      statut = coalesce(v_statut, case when v_ins.statut = 'en_attente' and v_creee then 'en_cours' end, statut),
      sortie = coalesce((v_chg->>'sortie')::date, sortie),
      motif_sortie = coalesce(v_chg->>'motif_sortie', motif_sortie),
      assigne_email = coalesce(nullif(v_chg->>'assigne_email', ''), assigne_email),
      resultat = resultat || coalesce(v_resultat, '{}'::jsonb),
      updated_at = clock_timestamp(), version = version + 1
    where id = p_inscription returning *;
end;
$$;

-- Arrête la liste des destinataires d'une promotion : les cibles sont remplacées d'un bloc.
-- Refusé dès qu'un message de la promotion est validé ou parti.
create or replace function public.crm_figer_audience(p_promotion uuid, p_version integer, p_cibles jsonb)
returns setof public.crm_promotions
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_promo public.crm_promotions;
begin
  if p_cibles is null or jsonb_typeof(p_cibles) <> 'array' then
    raise exception 'Cibles : tableau non vide attendu' using errcode = '23514';
  end if;
  if jsonb_array_length(p_cibles) = 0 or exists (select 1 from jsonb_array_elements(p_cibles) e
      where jsonb_typeof(e) <> 'object' or nullif(e->>'compte_id', '') is null or nullif(e->>'rang', '') is null) then
    raise exception 'Cibles : tableau non vide attendu' using errcode = '23514';
  end if;
  select * into v_promo from public.crm_promotions where id = p_promotion for update;
  if v_promo.id is null then
    raise exception 'Promotion inconnue' using errcode = '23503';
  end if;
  -- Les messages de la promotion sont tenus le temps du contrôle : une validation simultanée attend.
  perform 1 from public.crm_messages where promotion_id = p_promotion for share;
  if v_promo.version is distinct from p_version or v_promo.statut in ('terminee','archivee') or exists (
      -- Seuls les canaux INDIVIDUELS figent la liste : un canal de groupe (menu du site, groupe WhatsApp, dépliant) touche
      -- tout le monde, témoins compris, et passe seul à « envoye » dès que le menu est en ligne (9.6).
      select 1 from public.crm_messages where promotion_id = p_promotion and statut in ('valide','programme','en_cours','envoye')
        and canal in ('email','whatsapp','push','telephone')) then
    raise exception 'Promotion modifiée, close, ou message individuel déjà validé' using errcode = '40001';
  end if;
  delete from public.crm_promotion_cibles where promotion_id = p_promotion;
  insert into public.crm_promotion_cibles (promotion_id, compte_id, score, rang, temoin, statut, exclusion)
    select p_promotion, x.compte_id, x.score, x.rang, coalesce(x.temoin, false), coalesce(x.statut, 'ciblee'), x.exclusion
    from jsonb_to_recordset(p_cibles) as x(compte_id uuid, score numeric, rang integer, temoin boolean, statut text, exclusion text);
  return query update public.crm_promotions set audience_figee_le = clock_timestamp(), updated_at = clock_timestamp(),
    version = version + 1 where id = p_promotion returning *;
end;
$$;

-- Écrit la mesure d'une promotion et les chiffres de ses cibles. Une mesure définitive ne se
-- récrit pas ; ca_apres reste nul tant que l'état n'est pas « definitive ».
create or replace function public.crm_mesurer_promotion(p_promotion uuid, p_cibles jsonb, p_mesure jsonb, p_etat text)
returns table(cibles integer)
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_ecrite integer; v_cibles integer;
begin
  if p_etat is null or p_etat not in ('en_cours','provisoire','definitive')
    or p_cibles is null or jsonb_typeof(p_cibles) <> 'array' or p_mesure is null or jsonb_typeof(p_mesure) <> 'object' then
    raise exception 'Mesure : état, tableau de cibles et objet de mesure attendus' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_array_elements(p_cibles) e
      where jsonb_typeof(e) <> 'object' or nullif(e->>'compte_id', '') is null) then
    raise exception 'Mesure : état, tableau de cibles et objet de mesure attendus' using errcode = '23514';
  end if;
  if not exists (select 1 from public.crm_promotions where id = p_promotion) then
    raise exception 'Promotion inconnue' using errcode = '23503';
  end if;
  insert into public.crm_promotion_mesures (promotion_id, etat, mesure, calcule_le)
    values (p_promotion, p_etat, p_mesure, clock_timestamp())
    on conflict (promotion_id) do update set etat = excluded.etat, mesure = excluded.mesure, calcule_le = excluded.calcule_le
      where crm_promotion_mesures.etat <> 'definitive';
  get diagnostics v_ecrite = row_count;
  if v_ecrite = 0 then
    raise exception 'Mesure définitive déjà écrite' using errcode = '40001';
  end if;
  update public.crm_promotion_cibles k set ca_avant = x.ca_avant, ca_pendant = x.ca_pendant,
      ca_apres = case when p_etat = 'definitive' then x.ca_apres end, acheteuse = x.acheteuse
    from jsonb_to_recordset(p_cibles) as x(compte_id uuid, ca_avant numeric, ca_pendant numeric, ca_apres numeric, acheteuse boolean)
    where k.promotion_id = p_promotion and k.compte_id = x.compte_id;
  get diagnostics v_cibles = row_count;
  return query select v_cibles;
end;
$$;

-- Ouvre les lignes d'envoi d'un message validé (e-mail : une ligne par adresse ; WhatsApp :
-- empreinte vide) et le passe « en_cours ». Écartés sans erreur : compte archivé ou hors cible,
-- compte porteur d'une exclusion dans les scores et, pour l'audience « cibles », tout compte qui
-- n'est pas une cible retenue non témoin. Une opposition active ouvre la ligne « oppose ».
create or replace function public.crm_ouvrir_envois(p_message uuid, p_version integer, p_lignes jsonb)
returns setof public.crm_messages
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_msg public.crm_messages;
begin
  if p_lignes is null or jsonb_typeof(p_lignes) <> 'array' then
    raise exception 'Lignes d''envoi : tableau attendu' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lignes) e
      where jsonb_typeof(e) <> 'object' or nullif(e->>'compte_id', '') is null) then
    raise exception 'Ligne d''envoi sans compte' using errcode = '23514';
  end if;
  select * into v_msg from public.crm_messages where id = p_message for update;
  if v_msg.id is null then
    raise exception 'Message inconnu' using errcode = '23503';
  end if;
  if v_msg.version is distinct from p_version or v_msg.statut not in ('valide','programme') then
    raise exception 'Message modifié ou déjà parti' using errcode = '40001';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_lignes) as x(compte_id uuid)
      where not exists (select 1 from public.crm_comptes c where c.id = x.compte_id)) then
    raise exception 'Compte inconnu' using errcode = '23503';
  end if;
  insert into public.crm_message_envois (message_id, compte_id, empreinte, statut)
    select p_message, x.compte_id, coalesce(x.empreinte, ''),
      case when exists (select 1 from public.crm_oppositions o where o.leve_le is null and (
          (o.compte_id = x.compte_id and o.empreinte is null and o.canal in (v_msg.canal, 'tous'))
          or (coalesce(x.empreinte, '') <> '' and o.empreinte = x.empreinte and o.canal = v_msg.canal)))
        then 'oppose' else 'a_faire' end
    from jsonb_to_recordset(p_lignes) as x(compte_id uuid, empreinte text)
    join public.crm_comptes c on c.id = x.compte_id and not c.archive and c.statut <> 'hors_cible'
    where not exists (select 1 from public.crm_scores s where s.compte_id = x.compte_id and s.exclusion is not null)
      and (v_msg.audience <> 'cibles' or exists (select 1 from public.crm_promotion_cibles k
        where k.promotion_id = v_msg.promotion_id and k.compte_id = x.compte_id and k.statut = 'ciblee' and not k.temoin))
    on conflict (message_id, compte_id, empreinte) do nothing;
  return query update public.crm_messages set statut = 'en_cours', pris_le = clock_timestamp(),
    updated_at = clock_timestamp(), version = version + 1 where id = p_message returning *;
end;
$$;

-- Crée les activités d'appel ou de visite d'un message validé (canal « telephone » ou « visite »
-- seulement) et le passe « en_cours ». Mêmes contrôles et mêmes écarts que crm_ouvrir_envois ;
-- un compte opposé n'a pas d'activité.
create or replace function public.crm_ouvrir_activites(p_message uuid, p_version integer, p_activites jsonb)
returns setof public.crm_messages
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_msg public.crm_messages;
begin
  if p_activites is null or jsonb_typeof(p_activites) <> 'array' then
    raise exception 'Activités : tableau attendu' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_array_elements(p_activites) e where jsonb_typeof(e) <> 'object'
      or nullif(e->>'compte_id', '') is null or nullif(e->>'type', '') is null or nullif(e->>'titre', '') is null
      or nullif(e->>'auteur_email', '') is null) then
    raise exception 'Activité de promotion incomplète' using errcode = '23514';
  end if;
  select * into v_msg from public.crm_messages where id = p_message for update;
  if v_msg.id is null then
    raise exception 'Message inconnu' using errcode = '23503';
  end if;
  if v_msg.version is distinct from p_version or v_msg.statut not in ('valide','programme') then
    raise exception 'Message modifié ou déjà parti' using errcode = '40001';
  end if;
  if v_msg.canal not in ('telephone','visite') then
    raise exception 'Activités : message par téléphone ou en visite attendu' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_activites) as x(compte_id uuid)
      where not exists (select 1 from public.crm_comptes c where c.id = x.compte_id)) then
    raise exception 'Compte inconnu' using errcode = '23503';
  end if;
  insert into public.crm_activites (compte_id, message_id, origine, statut, tentative, type, canal, titre, echeance,
      assigne_email, auteur_email, script, message)
    select x.compte_id, p_message, 'promotion', 'a_faire', 0, x.type, x.canal, x.titre, x.echeance,
      x.assigne_email, x.auteur_email, x.script, x.message
    from jsonb_to_recordset(p_activites) as x(compte_id uuid, type text, canal text, titre text, echeance timestamptz,
      assigne_email text, auteur_email text, script text, message text)
    join public.crm_comptes c on c.id = x.compte_id and not c.archive and c.statut <> 'hors_cible'
    where not exists (select 1 from public.crm_scores s where s.compte_id = x.compte_id and s.exclusion is not null)
      and (v_msg.audience <> 'cibles' or exists (select 1 from public.crm_promotion_cibles k
        where k.promotion_id = v_msg.promotion_id and k.compte_id = x.compte_id and k.statut = 'ciblee' and not k.temoin))
      and not exists (select 1 from public.crm_oppositions o where o.leve_le is null
        and o.compte_id = x.compte_id and o.empreinte is null and o.canal in (v_msg.canal, 'tous'))
    on conflict (message_id, compte_id) where message_id is not null do nothing;
  return query update public.crm_messages set statut = 'en_cours', pris_le = clock_timestamp(),
    updated_at = clock_timestamp(), version = version + 1 where id = p_message returning *;
end;
$$;

-- Enregistre un refus de contact. Un rejeu rend « creee = false », jamais une erreur ; aucun autre
-- effet. Tous les paramètres ont une valeur par défaut parce que compte, empreinte, motif et auteur
-- sont facultatifs : un canal ou une source absents sont refusés comme les autres valeurs invalides.
create or replace function public.crm_enregistrer_opposition(p_compte uuid default null, p_canal text default null,
  p_empreinte text default null, p_source text default null, p_motif text default null, p_auteur text default null)
returns table(creee boolean)
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_creees integer;
begin
  if p_canal is null or p_canal not in ('tous','email','whatsapp','telephone','push','visite')
    or p_source is null or p_source not in ('lien','manuel')
    or (p_compte is null and p_empreinte is null) or (p_canal = 'tous' and p_empreinte is not null) then
    raise exception 'Opposition invalide' using errcode = '23514';
  end if;
  if p_compte is not null and not exists (select 1 from public.crm_comptes where id = p_compte) then
    raise exception 'Compte inconnu' using errcode = '23503';
  end if;
  insert into public.crm_oppositions (compte_id, canal, empreinte, source, motif, auteur_email)
    values (p_compte, p_canal, p_empreinte, p_source, p_motif, p_auteur)
    on conflict (coalesce(compte_id, '00000000-0000-0000-0000-000000000000'::uuid), canal, coalesce(empreinte, ''))
      where leve_le is null do nothing;
  get diagnostics v_creees = row_count;
  return query select v_creees > 0;
end;
$$;

-- Propose des objectifs. En conflit sur (periode, indicateur, perimetre) : rien si p_remplacer est
-- faux ; sinon seules la proposition et ses hypothèses changent, jamais la cible ni sa validation.
create or replace function public.crm_proposer_objectifs(p_lignes jsonb, p_remplacer boolean default false)
returns table(ecrits integer)
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_ecrits integer;
begin
  if p_lignes is null or jsonb_typeof(p_lignes) <> 'array' then
    raise exception 'Objectifs : tableau attendu' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lignes) e where jsonb_typeof(e) <> 'object'
      or nullif(e->>'periode', '') is null or nullif(e->>'indicateur', '') is null or nullif(e->>'perimetre', '') is null) then
    raise exception 'Objectif incomplet' using errcode = '23514';
  end if;
  if coalesce(p_remplacer, false) then
    if exists (select 1 from jsonb_to_recordset(p_lignes) as x(periode text, indicateur text, perimetre text)
        group by x.periode, x.indicateur, x.perimetre having count(*) > 1) then
      raise exception 'Objectif en double dans le lot' using errcode = '23505';
    end if;
    insert into public.crm_objectifs (periode, indicateur, perimetre, libelle, unite, proposition, detail, source, statut)
      select x.periode, x.indicateur, x.perimetre, x.libelle, x.unite, x.proposition, coalesce(x.detail, '{}'), 'systeme', 'propose'
      from jsonb_to_recordset(p_lignes) as x(periode text, indicateur text, perimetre text, libelle text, unite text,
        proposition numeric, detail jsonb)
      on conflict (periode, indicateur, perimetre) do update set proposition = excluded.proposition, detail = excluded.detail,
        updated_at = clock_timestamp(), version = crm_objectifs.version + 1;
  else
    insert into public.crm_objectifs (periode, indicateur, perimetre, libelle, unite, proposition, detail, source, statut)
      select x.periode, x.indicateur, x.perimetre, x.libelle, x.unite, x.proposition, coalesce(x.detail, '{}'), 'systeme', 'propose'
      from jsonb_to_recordset(p_lignes) as x(periode text, indicateur text, perimetre text, libelle text, unite text,
        proposition numeric, detail jsonb)
      on conflict (periode, indicateur, perimetre) do nothing;
  end if;
  get diagnostics v_ecrits = row_count;
  return query select v_ecrits;
end;
$$;

-- Publie le réalisé des objectifs ; les lignes dont l'objectif n'existe pas sont ignorées.
create or replace function public.crm_publier_realises(p_lignes jsonb) returns table(ecrits integer)
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_ecrits integer;
begin
  if p_lignes is null or jsonb_typeof(p_lignes) <> 'array' then
    raise exception 'Réalisés : tableau attendu' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lignes) e where jsonb_typeof(e) <> 'object') then
    raise exception 'Réalisés : tableau attendu' using errcode = '23514';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_lignes) as x(objectif_id uuid)
      where x.objectif_id is not null group by x.objectif_id having count(*) > 1) then
    raise exception 'Objectif en double dans le lot' using errcode = '23505';
  end if;
  insert into public.crm_objectifs_realises (objectif_id, realise, attendu, projection, points, detail, calcule_le)
    select o.id, x.realise, x.attendu, x.projection, coalesce(x.points, '[]'), coalesce(x.detail, '{}'), clock_timestamp()
    from jsonb_to_recordset(p_lignes) as x(objectif_id uuid, realise numeric, attendu numeric, projection numeric,
      points jsonb, detail jsonb)
    join public.crm_objectifs o on o.id = x.objectif_id
    on conflict (objectif_id) do update set realise = excluded.realise, attendu = excluded.attendu,
      projection = excluded.projection, points = excluded.points, detail = excluded.detail, calcule_le = excluded.calcule_le;
  get diagnostics v_ecrits = row_count;
  return query select v_ecrits;
end;
$$;

-- Conservation : retire les lignes d'envoi créées avant p_envois_avant et les cibles des promotions
-- finies avant p_cibles_avant. Garde-fou : aucune des deux dates à moins de 90 jours.
create or replace function public.crm_purger_promotions(p_envois_avant date, p_cibles_avant date)
returns table(envois integer, cibles integer)
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_envois integer; v_cibles integer;
begin
  if p_envois_avant is null or p_cibles_avant is null
    or p_envois_avant > current_date - 90 or p_cibles_avant > current_date - 90 then
    raise exception 'Dates de purge invalides' using errcode = '23514';
  end if;
  delete from public.crm_message_envois where created_at < p_envois_avant;
  get diagnostics v_envois = row_count;
  delete from public.crm_promotion_cibles k using public.crm_promotions p
    where p.id = k.promotion_id and p.fin < p_cibles_avant;
  get diagnostics v_cibles = row_count;
  return query select v_envois, v_cibles;
end;
$$;

-- Effacement à la demande d'une pharmacie : ses lignes d'envoi, ses cibles et ses scores.
-- Ni les refus de contact ni les tables journalisées ne sont touchés.
create or replace function public.crm_effacer_communications(p_compte uuid)
returns table(envois integer, cibles integer, scores integer)
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare v_envois integer; v_cibles integer; v_scores integer;
begin
  if not exists (select 1 from public.crm_comptes where id = p_compte) then
    raise exception 'Compte inconnu' using errcode = '23503';
  end if;
  delete from public.crm_message_envois where compte_id = p_compte;
  get diagnostics v_envois = row_count;
  delete from public.crm_promotion_cibles where compte_id = p_compte;
  get diagnostics v_cibles = row_count;
  delete from public.crm_scores where compte_id = p_compte;
  get diagnostics v_scores = row_count;
  return query select v_envois, v_cibles, v_scores;
end;
$$;

-- Aucune de ces fonctions n'est exécutable avec une clé navigateur. Pas de GRANT implicite PUBLIC.
revoke all on function public.crm_commencer_moteur(text, date), public.crm_publier_scores(uuid, date, jsonb),
  public.crm_activer_modele(jsonb), public.crm_entrer_en_plan(jsonb),
  public.crm_avancer_inscription(uuid, integer, jsonb, jsonb), public.crm_figer_audience(uuid, integer, jsonb),
  public.crm_mesurer_promotion(uuid, jsonb, jsonb, text), public.crm_ouvrir_envois(uuid, integer, jsonb),
  public.crm_ouvrir_activites(uuid, integer, jsonb), public.crm_enregistrer_opposition(uuid, text, text, text, text, text),
  public.crm_proposer_objectifs(jsonb, boolean), public.crm_publier_realises(jsonb),
  public.crm_purger_promotions(date, date), public.crm_effacer_communications(uuid) from public, anon, authenticated;
grant execute on function public.crm_commencer_moteur(text, date), public.crm_publier_scores(uuid, date, jsonb),
  public.crm_activer_modele(jsonb), public.crm_entrer_en_plan(jsonb),
  public.crm_avancer_inscription(uuid, integer, jsonb, jsonb), public.crm_figer_audience(uuid, integer, jsonb),
  public.crm_mesurer_promotion(uuid, jsonb, jsonb, text), public.crm_ouvrir_envois(uuid, integer, jsonb),
  public.crm_ouvrir_activites(uuid, integer, jsonb), public.crm_enregistrer_opposition(uuid, text, text, text, text, text),
  public.crm_proposer_objectifs(jsonb, boolean), public.crm_publier_realises(jsonb),
  public.crm_purger_promotions(date, date), public.crm_effacer_communications(uuid) to service_role;

notify pgrst, 'reload schema';
commit;
