// GET /api/v1/path-backtest -> path backtest results (issue #12), read from
// radar.path_backtest (written by job/scripts/backtest_path.py, weekdays 17:50).
//
// Before this reader the page only saw a path's hit rate through the copy the
// next pre-market run carried on each event (pathBacktest). Serving the table
// directly makes the numbers current as soon as the backtest finishes and
// exposes every sector of a path, not only its primary one.
//
// Body:
//   { rule_version, computed_at, min_sample,
//     paths: { [path_id]: { [sector]: PathBacktestBadge } } }
// PathBacktestBadge matches the pre-market event field (front/src/types.ts):
//   { target, hitRate|null, n, avgSignedExcessT1, foreignHitRateT1|null,
//     avgForeignT1|null, window: [start, end] }
// hitRate is null below MIN_SAMPLE, as backtest_path.MIN_SAMPLE does.
//
// Each badge may also carry `reliability` (additive, read from
// radar.event_outcome): the same T+1 test counted once per trading day.
// Events published on the same day share one market outcome, so the event
// count overstates the evidence (116 Fed headlines were 43 trading days).
// It also compares the hit rate with a naive call that always takes the
// path's usual direction, which is what a drifting market rewards anyway.
// See docs/SIGNAL_RELIABILITY.md.

export const MIN_SAMPLE = 5;
// Below this many independent trading days no verdict other than
// 'insufficient' is given.
export const RELIABILITY_MIN_DAYS = 15;
// The hit rate has to beat the naive always-the-usual-direction call by this
// much (on top of a 95% interval above 50%) to be called an edge.
export const RELIABILITY_EDGE_MARGIN = 0.05;

function num(value) {
  if (value === null || value === undefined) return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function day(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function iso(value) {
  return value instanceof Date ? value.toISOString() : String(value);
}

function round(value, digits = 4) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

/** Wilson score interval for h hits out of n (95% by default). */
export function wilson(h, n, z = 1.96) {
  if (!n) return [null, null];
  const p = h / n;
  const z2 = z * z;
  const centre = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  const denom = 1 + z2 / n;
  return [Math.max(0, (centre - margin) / denom), Math.min(1, (centre + margin) / denom)];
}

/**
 * Day-clustered reliability of one path x sector call (unit-tested).
 * days: [{ dir, x1 }] one row per base trading day, dir = summed signed calls
 * of that day's events, x1 = the measured T+1 excess return (%).
 */
export function reliabilityOf(days) {
  const usable = days
    .map((d) => ({ dir: Math.sign(Number(d.dir)), x: num(d.x1) }))
    .filter((d) => d.dir !== 0 && d.x !== null && d.x !== 0);
  const n = usable.length;
  if (n === 0) return null;
  const hits = usable.filter((d) => Math.sign(d.x) === d.dir).length;
  const usual = Math.sign(usable.reduce((sum, d) => sum + d.dir, 0));
  const up = usable.filter((d) => d.x > 0).length / n;
  const baselineHit = usual > 0 ? up : usual < 0 ? 1 - up : Math.max(up, 1 - up);
  const signed = usable.map((d) => d.dir * d.x);
  const mean = signed.reduce((a, b) => a + b, 0) / n;
  const variance = n > 1 ? signed.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
  const t = n > 1 && variance > 0 ? mean / Math.sqrt(variance / n) : null;
  const hitRate = hits / n;
  const [lo, hi] = wilson(hits, n);
  let verdict;
  if (n < RELIABILITY_MIN_DAYS) verdict = 'insufficient';
  else if (hi < 0.5) verdict = 'inverted';
  else if (lo > 0.5 && hitRate - baselineHit >= RELIABILITY_EDGE_MARGIN) verdict = 'edge';
  else if (lo > 0.5) verdict = 'drift';
  else verdict = 'noise';
  return {
    days: n,
    hits,
    hitRate: round(hitRate),
    ciLow: round(lo),
    ciHigh: round(hi),
    baselineHit: round(baselineHit),
    usualDirection: usual,
    meanSignedExcessT1: round(mean),
    t: round(t, 2),
    verdict,
  };
}

/**
 * rows: [{ path_id, target_id, base_date, dir, x1 }] (one per day) ->
 * { [path]: { [target]: reliability } }. Targets of one path whose day series
 * are identical (several sector names mapped to one index) are cross-listed
 * in `sameOutcomeAs`, so the page does not read them as separate evidence.
 */
export function buildReliability(rows) {
  const grouped = new Map();
  for (const row of rows) {
    if (!row || !row.path_id || !row.target_id || row.base_date === undefined) continue;
    const key = `${row.path_id}\u0000${row.target_id}`;
    if (!grouped.has(key)) grouped.set(key, { path: row.path_id, target: row.target_id, days: [], sig: [] });
    const g = grouped.get(key);
    g.days.push({ dir: row.dir, x1: row.x1 });
    g.sig.push(`${day(row.base_date)}:${Math.sign(Number(row.dir))}:${num(row.x1)}`);
  }
  const out = {};
  const signatures = new Map();
  for (const g of grouped.values()) {
    const rel = reliabilityOf(g.days);
    if (!rel) continue;
    (out[g.path] ??= {})[g.target] = rel;
    const sigKey = `${g.path}\u0000${g.sig.sort().join('|')}`;
    if (!signatures.has(sigKey)) signatures.set(sigKey, []);
    signatures.get(sigKey).push(g.target);
  }
  for (const [sigKey, targets] of signatures) {
    if (targets.length < 2) continue;
    const path = sigKey.split('\u0000')[0];
    for (const target of targets) {
      out[path][target].sameOutcomeAs = targets.filter((other) => other !== target).sort();
    }
  }
  return out;
}

export const RELIABILITY_NOTE = 'Day-clustered T+1 test; directions are recomputed with the current rule '
  + '(in-sample), so even an edge is not validated forward.';

/** Pure mapping from table rows to the response body (unit-tested). */
export function buildPathBacktest(header, rows, reliability = null) {
  const byKey = new Map();
  for (const row of rows) {
    const key = `${row.path_id}\u0000${row.target_id}`;
    if (!byKey.has(key)) byKey.set(key, { path: row.path_id, target: row.target_id, metrics: {} });
    byKey.get(key).metrics[`${row.metric}:${row.horizon_days}`] = row;
  }
  const paths = {};
  for (const { path, target, metrics } of byKey.values()) {
    const ret = metrics['excess_return:1'];
    if (!ret) continue; // the page's badge is the T+1 excess-return row
    const flow = metrics['foreign_net:1'];
    const n = Number(ret.sample_size);
    const flowN = flow ? Number(flow.sample_size) : 0;
    (paths[path] ??= {})[target] = {
      target,
      hitRate: n >= MIN_SAMPLE ? num(ret.hit_rate) : null,
      n,
      avgSignedExcessT1: num(ret.avg_signed_value),
      foreignHitRateT1: flow && flowN >= MIN_SAMPLE ? num(flow.hit_rate) : null,
      avgForeignT1: flow ? num(flow.avg_value) : null,
      window: [day(ret.window_start), day(ret.window_end)],
    };
    const rel = reliability?.[path]?.[target];
    if (rel) paths[path][target].reliability = rel;
  }
  const body = {
    rule_version: header.rule_version,
    computed_at: iso(header.computed_at),
    min_sample: MIN_SAMPLE,
    paths,
  };
  if (reliability) {
    body.reliability_min_days = RELIABILITY_MIN_DAYS;
    body.reliability_note = RELIABILITY_NOTE;
  }
  return body;
}

// One row per (path, sector, base trading day). Events of one day share the
// day's outcome, so their signed calls are summed into one day call.
const RELIABILITY_SQL = 'select path_id, target_id, base_date, sum(direction) as dir, max(excess_t1) as x1 '
  + 'from radar.event_outcome where rule_version = $1 and direction <> 0 '
  + 'group by path_id, target_id, base_date';

const reliabilityMemo = { key: null, value: null };

/** Test hook: forget the memoized reliability. */
export function clearReliabilityMemo() {
  reliabilityMemo.key = null;
  reliabilityMemo.value = null;
}

export const pathBacktest = {
  async load({ query }) {
    // Latest backtest run = the rule version with the newest computed_at;
    // rows of older rule versions stay in the table but are not served.
    const head = await query(
      'select rule_version, max(computed_at) as computed_at from radar.path_backtest '
      + 'group by rule_version order by max(computed_at) desc limit 1',
    );
    const header = head.rows[0];
    if (!header) return null;
    const { rows } = await query(
      'select path_id, target_id, metric, horizon_days, sample_size, hit_rate, avg_value, '
      + 'avg_signed_value, window_start, window_end from radar.path_backtest '
      + 'where rule_version = $1 order by path_id, target_id, metric, horizon_days',
      [header.rule_version],
    );
    // Reliability is an extra: if event_outcome cannot be read, serve the
    // badges without it rather than failing the dataset.
    // event_outcome is written by the same backtest run as path_backtest, so
    // the run's (rule_version, computed_at) keys it; a warm instance re-reads
    // only after a new run (keeps Supabase egress flat, see M032).
    const computedAt = header.computed_at instanceof Date ? header.computed_at.toISOString() : String(header.computed_at);
    const runKey = `${header.rule_version}|${computedAt}`;
    let reliability = reliabilityMemo.key === runKey ? reliabilityMemo.value : null;
    try {
      if (!reliability) {
        const outcome = await query(RELIABILITY_SQL, [header.rule_version]);
        reliability = buildReliability(outcome.rows);
        reliabilityMemo.key = runKey;
        reliabilityMemo.value = reliability;
      }
    } catch (error) {
      console.warn(`path_backtest_reliability_unavailable error=${error && error.name ? error.name : 'Error'}`);
    }
    return buildPathBacktest(header, rows, reliability);
  },
};
