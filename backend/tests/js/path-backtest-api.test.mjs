// GET /api/v1/path-backtest: radar.path_backtest rows -> per-path, per-sector badges.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { handleDataset } from '../../api/_lib/router.js';
import { buildPathBacktest, MIN_SAMPLE } from '../../api/_lib/datasets/backtest.js';

const row = (path, target, metric, horizon, n, hit, avg, signed) => ({
  path_id: path, target_id: target, metric, horizon_days: horizon, sample_size: n,
  hit_rate: String(hit), avg_value: String(avg), avg_signed_value: String(signed),
  window_start: '2026-08-04', window_end: '2026-11-20',
});

const ROWS = [
  row('fed_rates', '大盤全體', 'excess_return', 1, 100, 0.68, 0.21, 0.35),
  row('fed_rates', '大盤全體', 'excess_return', 5, 98, 0.6, 0.5, 0.7),
  row('fed_rates', '大盤全體', 'foreign_net', 1, 90, 0.55, -1200.5, 300),
  row('fed_rates', '金融', 'excess_return', 1, 3, 1, 0.4, 0.4),
  row('fed_rates', '金融', 'foreign_net', 1, 3, 1, 50, 50),
  row('chip_export', '半導體', 'foreign_net', 1, 20, 0.5, 10, 5), // no T+1 excess row
];

test('rows map to the PathBacktestBadge shape, hit rates null below the minimum sample', () => {
  const body = buildPathBacktest({ rule_version: 'direction-v2', computed_at: '2026-11-21T09:50:00Z' }, ROWS);
  assert.equal(body.min_sample, MIN_SAMPLE);
  assert.equal(body.rule_version, 'direction-v2');
  assert.deepEqual(body.paths.fed_rates['大盤全體'], {
    target: '大盤全體', hitRate: 0.68, n: 100, avgSignedExcessT1: 0.35,
    foreignHitRateT1: 0.55, avgForeignT1: -1200.5, window: ['2026-08-04', '2026-11-20'],
  });
  assert.deepEqual(body.paths.fed_rates['金融'], {
    target: '金融', hitRate: null, n: 3, avgSignedExcessT1: 0.4,
    foreignHitRateT1: null, avgForeignT1: 50, window: ['2026-08-04', '2026-11-20'],
  });
  assert.equal(body.paths.chip_export, undefined);
});

test('serves the newest rule version and 503s when the table is empty', async () => {
  const calls = [];
  const query = async (sql, values) => {
    calls.push({ sql, values });
    if (/group by rule_version/.test(sql)) return { rows: [{ rule_version: 'direction-v2', computed_at: '2026-11-21T09:50:00Z' }] };
    return { rows: ROWS };
  };
  const res = await handleDataset({ dataset: 'path-backtest', search: new URLSearchParams(), query, log: () => {} });
  assert.equal(res.status, 200);
  assert.deepEqual(calls[1].values, ['direction-v2']);
  assert.equal(JSON.parse(res.body).paths.fed_rates['大盤全體'].hitRate, 0.68);

  const empty = await handleDataset({ dataset: 'path-backtest', search: new URLSearchParams(), query: async () => ({ rows: [] }), log: () => {} });
  assert.equal(empty.status, 503);
});

// ---- day-clustered reliability (docs/SIGNAL_RELIABILITY.md) ----
import { buildReliability, reliabilityOf, wilson, RELIABILITY_MIN_DAYS, clearReliabilityMemo } from '../../api/_lib/datasets/backtest.js';
import { clearBodyCache } from '../../api/_lib/router.js';

const days = (spec) => spec.map(([dir, x1]) => ({ dir, x1 }));

test('wilson interval matches the textbook values', () => {
  const [lo, hi] = wilson(27, 43);
  assert.ok(Math.abs(lo - 0.479) < 0.002 && Math.abs(hi - 0.756) < 0.002);
  assert.deepEqual(wilson(0, 0), [null, null]);
});

test('below the minimum number of days the verdict is insufficient', () => {
  const rel = reliabilityOf(days(Array.from({ length: RELIABILITY_MIN_DAYS - 1 }, () => [1, 1])));
  assert.equal(rel.verdict, 'insufficient');
  assert.equal(rel.hitRate, 1);
});

test('a call that only rides the drift is not an edge', () => {
  // Always bullish, market up 30 of 40 days: 75% hit, but the naive call does the same.
  const rel = reliabilityOf(days([...Array(30).fill([1, 0.5]), ...Array(10).fill([1, -0.5])]));
  assert.equal(rel.hitRate, 0.75);
  assert.equal(rel.baselineHit, 0.75);
  assert.equal(rel.verdict, 'drift');
});

test('a call that beats the naive direction with a tight interval is an edge', () => {
  // Calls flip with the market: 32 of 40 right, market up half the days.
  const right = Array.from({ length: 32 }, (_, i) => (i % 2 ? [1, 1] : [-1, -1]));
  const wrong = Array.from({ length: 8 }, (_, i) => (i % 2 ? [1, -1] : [-1, 1]));
  const rel = reliabilityOf(days([...right, ...wrong]));
  assert.equal(rel.verdict, 'edge');
  assert.ok(rel.ciLow > 0.5);
});

test('a call whose interval sits below 50% is inverted; zero moves and neutral days are dropped', () => {
  const rel = reliabilityOf(days([...Array(8).fill([1, 1]), ...Array(22).fill([1, -1]), [0, 1], [1, 0], [1, null]]));
  assert.equal(rel.days, 30);
  assert.equal(rel.verdict, 'inverted');
});

test('targets with identical day series are cross-listed, rows without a day are ignored', () => {
  const rows = [];
  for (let i = 1; i <= 20; i += 1) {
    const base_date = `2026-09-${String(i).padStart(2, '0')}`;
    for (const target of ['貨櫃航運', '散裝航運']) rows.push({ path_id: 'shipping_lane', target_id: target, base_date, dir: '2', x1: i % 3 ? '0.4' : '-0.2' });
    rows.push({ path_id: 'shipping_lane', target_id: '電子代工', base_date, dir: '-1', x1: '0.1' });
  }
  rows.push({ path_id: 'x', target_id: 'y' });
  const out = buildReliability(rows);
  assert.deepEqual(out.shipping_lane['貨櫃航運'].sameOutcomeAs, ['散裝航運']);
  assert.deepEqual(out.shipping_lane['散裝航運'].sameOutcomeAs, ['貨櫃航運']);
  assert.equal(out.shipping_lane['電子代工'].sameOutcomeAs, undefined);
  assert.equal(out.x, undefined);
});

test('the dataset attaches reliability to badges and survives an unreadable event_outcome', async () => {
  const outcomeRows = Array.from({ length: 20 }, (_, i) => ({
    path_id: 'fed_rates', target_id: '大盤全體', base_date: `2026-10-${String(i + 1).padStart(2, '0')}`, dir: '-1', x1: i < 12 ? '-0.3' : '0.2',
  }));
  const make = (failOutcome) => async (sql) => {
    if (/group by rule_version/.test(sql)) return { rows: [{ rule_version: 'direction-v2', computed_at: '2026-11-21T09:50:00Z' }] };
    if (/event_outcome/.test(sql)) {
      if (failOutcome) throw new Error('permission denied');
      return { rows: outcomeRows };
    }
    return { rows: ROWS };
  };
  clearReliabilityMemo();
  clearBodyCache();
  const ok = JSON.parse((await handleDataset({ dataset: 'path-backtest', search: new URLSearchParams(), query: make(false), log: () => {} })).body);
  const rel = ok.paths.fed_rates['大盤全體'].reliability;
  assert.equal(rel.days, 20);
  assert.equal(rel.hits, 12);
  assert.equal(rel.verdict, 'noise');
  assert.equal(ok.reliability_min_days, RELIABILITY_MIN_DAYS);
  assert.equal(ok.paths.fed_rates['金融'].reliability, undefined);

  const original = console.warn;
  console.warn = () => {};
  try {
    clearReliabilityMemo();
    clearBodyCache();
    const res = await handleDataset({ dataset: 'path-backtest', search: new URLSearchParams(), query: make(true), log: () => {} });
    assert.equal(res.status, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.paths.fed_rates['大盤全體'].reliability, undefined);
    assert.equal(body.reliability_note, undefined);
  } finally {
    console.warn = original;
  }
});

test('reliability is read once per backtest run on a warm instance', async () => {
  let outcomeReads = 0;
  let computedAt = '2026-11-21T09:50:00Z';
  const query = async (sql) => {
    if (/group by rule_version/.test(sql)) return { rows: [{ rule_version: 'direction-v2', computed_at: computedAt }] };
    if (/event_outcome/.test(sql)) {
      outcomeReads += 1;
      return { rows: [{ path_id: 'fed_rates', target_id: '大盤全體', base_date: '2026-10-01', dir: '-1', x1: '-0.3' }] };
    }
    return { rows: ROWS };
  };
  clearReliabilityMemo();
  const run = async () => {
    clearBodyCache();
    return JSON.parse((await handleDataset({ dataset: 'path-backtest', search: new URLSearchParams(), query, log: () => {} })).body);
  };
  await run();
  const second = await run();
  assert.equal(outcomeReads, 1);
  assert.equal(second.paths.fed_rates['大盤全體'].reliability.days, 1);
  computedAt = '2026-11-22T09:50:00Z';
  await run();
  assert.equal(outcomeReads, 2);
});
