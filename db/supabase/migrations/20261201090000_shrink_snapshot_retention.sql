-- Keep the database under the Supabase 500 MB plan limit (M030).
--
-- Every reader (backend /api/v1, /api/pre-market, /api/v1/tracking-candidates)
-- serves only the newest snapshot; no job reads radar history (the Mac keeps
-- its own job/data state). Retention was sized before the theme feed grew to
-- ~14k symbol rows per hourly snapshot, so theme_event_* alone reached 180 MB,
-- and the two legacy jsonb mirrors (tracking_candidates_snapshot,
-- pre_market_snapshot) had no retention at all (47 MB + 10 MB).
--
-- Re-runnable. Space is only returned to the plan after the one-time
-- `vacuum full` listed in docs/MISTAKES.md M030 (run by the owner).

update radar.snapshot_retention set keep_count = 24
 where header_table in (
   'theme_event_snapshot', 'theme_ranking_snapshot', 'theme_momentum_snapshot',
   'theme_focus_snapshot', 'source_status_snapshot', 'watchlist_snapshot',
   'moat_screen_snapshot', 'pm_snapshot'
 ) and keep_count > 24;

-- Same body as 20261119170000 plus the legacy jsonb mirrors, which are keyed by
-- generated_at (no snapshot_id). The list is fixed here, never from the caller.
create or replace function radar.purge_snapshots(flow_keep_days integer default 120)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, radar
as $$
declare
  spec record;
  removed integer := 0;
  n integer;
  legacy text;
begin
  for spec in select header_table, keep_count from radar.snapshot_retention loop
    if to_regclass(format('radar.%I', spec.header_table)) is null then
      continue;
    end if;
    execute format(
      'delete from radar.%I where snapshot_id in (
         select snapshot_id from radar.%I
         order by generated_at desc, snapshot_id desc offset %s)',
      spec.header_table, spec.header_table, spec.keep_count);
    get diagnostics n = row_count;
    removed := removed + n;
  end loop;
  for spec in select series_table, time_column, keep_days from radar.series_retention loop
    if to_regclass(format('radar.%I', spec.series_table)) is null then
      continue;
    end if;
    execute format('delete from radar.%I where %I < date_trunc(''day'', now()) - make_interval(days => %s)',
      spec.series_table, spec.time_column, spec.keep_days);
    get diagnostics n = row_count;
    removed := removed + n;
  end loop;
  for spec in select child_table, header_table from radar.versioned_child loop
    if to_regclass(format('radar.%I', spec.child_table)) is null then
      continue;
    end if;
    execute format(
      'delete from radar.%I c using radar.%I h
        where c.instrument_id = h.instrument_id and c.fetched_at <> h.fetched_at',
      spec.child_table, spec.header_table);
    get diagnostics n = row_count;
    removed := removed + n;
  end loop;
  foreach legacy in array array['tracking_candidates_snapshot', 'pre_market_snapshot'] loop
    if to_regclass(format('radar.%I', legacy)) is null then
      continue;
    end if;
    execute format(
      'delete from radar.%I where generated_at in (
         select generated_at from radar.%I order by generated_at desc offset 24)',
      legacy, legacy);
    get diagnostics n = row_count;
    removed := removed + n;
  end loop;
  return removed;
end
$$;

alter function radar.purge_snapshots(integer) owner to postgres;
revoke all on function radar.purge_snapshots(integer) from public;
grant execute on function radar.purge_snapshots(integer) to radar_writer;
