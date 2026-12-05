-- Rollback for 20261205090000_enable_rls_everywhere.sql (M031).
-- Run as postgres only if a login lost access after the migration.
-- Returns the three schemas to "RLS off, no policies"; grants are untouched,
-- so anon/authenticated still cannot reach them.

do $$
declare
  t record;
  p record;
begin
  for p in
    select schemaname, tablename, policyname from pg_policies
     where schemaname in ('radar', 'theme_radar', 'site_metrics')
       and policyname like 'rls\_%'
  loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
  for t in
    select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('radar', 'theme_radar', 'site_metrics') and c.relkind in ('r', 'p')
  loop
    execute format('alter table %I.%I disable row level security', t.nspname, t.relname);
  end loop;
end $$;

drop function if exists radar.enforce_rls();

-- Restore Supabase's stock defaults for public (only if you want them back).
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated;
