-- Turn on Row Level Security for every table in radar, theme_radar and
-- site_metrics (M031).
--
-- Exposure on 2026-12-05 (checked before this migration): anon, authenticated
-- and service_role had no USAGE on these schemas and no table grants, public
-- held no tables, so the anon key could not read or write anything through
-- PostgREST / GraphQL. RLS off was a missing second layer, not an open door:
-- one future `grant usage on schema radar to anon`, or a table created in
-- public (whose default privileges give anon full rights), would have exposed
-- rows with nothing behind it.
--
-- What this does, without changing what any login can do today:
--   1. radar.enforce_rls(): for every table in the three schemas, enable RLS
--      and give each role that already holds a table grant one permissive
--      policy (rls_<role>). GRANTs keep deciding which verbs a role may use;
--      the policy only says "all rows". Roles with no grant (anon,
--      authenticated) get no policy, so RLS denies them every row.
--      Table owner `postgres` (Mac jobs, purge_snapshots SECURITY DEFINER)
--      has BYPASSRLS and is unaffected.
--   2. Belt and braces: revoke anon/authenticated on the three schemas and
--      stop new tables in public from auto-granting anon/authenticated.
--
-- Every later migration that creates or grants a table ends with
-- `select radar.enforce_rls();` (lint: rls-enabled).
-- Re-runnable. Rollback: db/supabase/rollback/20261205090000_enable_rls_everywhere.down.sql

create or replace function radar.enforce_rls()
returns integer
language plpgsql
set search_path = pg_catalog
as $$
declare
  t record;
  g record;
  created integer := 0;
begin
  for t in
    select c.oid, n.nspname, c.relname, c.relowner
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('radar', 'theme_radar', 'site_metrics')
       and c.relkind in ('r', 'p')
  loop
    execute format('alter table %I.%I enable row level security', t.nspname, t.relname);
    for g in
      select distinct r.rolname
        from pg_class c, aclexplode(c.relacl) a
        join pg_roles r on r.oid = a.grantee
       where c.oid = t.oid
         and a.grantee <> t.relowner
         and r.rolname not in ('anon', 'authenticated', 'public')
    loop
      if not exists (
        select 1 from pg_policies
         where schemaname = t.nspname and tablename = t.relname
           and policyname = 'rls_' || g.rolname
      ) then
        execute format(
          'create policy %I on %I.%I as permissive for all to %I using (true) with check (true)',
          'rls_' || g.rolname, t.nspname, t.relname, g.rolname);
        created := created + 1;
      end if;
    end loop;
  end loop;
  return created;
end;
$$;

revoke all on function radar.enforce_rls() from public;

select radar.enforce_rls();

-- No API role reaches these schemas (they already had none; make it explicit).
revoke all on schema radar, theme_radar, site_metrics from anon, authenticated;
revoke all on all tables in schema radar, theme_radar, site_metrics from anon, authenticated;

-- A table created by postgres in public must not be readable by the anon key
-- by default. Nothing in this project uses public.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
