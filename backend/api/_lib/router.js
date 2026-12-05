// Request handling for GET /api/v1/[dataset], independent of the DB driver so
// it can be contract-tested (tests/js/datasets-api.test.mjs).
import { createHash } from 'node:crypto';

import { BadRequest, NotFound } from './datasets/common.js';
import { DATASETS } from './datasets/index.js';

// max-age=0: the browser always revalidates (If-None-Match), so a 5-minute
// soft refresh costs a 304 instead of a full body (egress, see
// docs/MISTAKES.md M029). s-maxage lets the Vercel CDN share one copy.
export const CACHE_CONTROL_OK = 'public, max-age=0, s-maxage=60, stale-while-revalidate=300';
// A version-pinned URL (?v=<token> from /api/v1/versions) names one snapshot,
// so its body never changes: the CDN and the browser keep it for a day and
// the database is read about once per snapshot instead of once per refresh
// per cold function instance (M032).
export const CACHE_CONTROL_PINNED = 'public, max-age=86400, s-maxage=86400, immutable';
// The version map is one tiny query; a short CDN life bounds staleness.
export const CACHE_CONTROL_VERSIONS = 'public, max-age=0, s-maxage=30, stale-while-revalidate=30';
export const CACHE_CONTROL_ERROR = 'no-store';
const DATASET_NAME = /^[a-z][a-z0-9-]{1,40}$/;

function json(status, body, cacheControl, extra = {}) {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
    body: JSON.stringify(body),
  };
}

const VERSION_TABLE = /^[a-z_]+$/;
const BODY_CACHE_MAX = 32;
// Per-instance memo of the last body per (dataset, params), keyed by its ETag.
// A warm Vercel instance answers a CDN miss with one header-row query instead
// of re-reading every child table (the theme datasets are megabytes each).
const bodyCache = new Map();

export function clearBodyCache() {
  bodyCache.clear();
}

/**
 * Snapshot-backed datasets declare `versionTable` (their header table). The
 * newest header row identifies the body, so the ETag costs one tiny query.
 */
async function datasetVersion(spec, query) {
  const table = spec.versionTable;
  if (!table || !VERSION_TABLE.test(table)) return null;
  const { rows } = await query(
    `select snapshot_id, generated_at from radar.${table} order by generated_at desc, snapshot_id desc limit 1`,
  );
  return rows[0] ? `${rows[0].snapshot_id}|${rows[0].generated_at}` : null;
}

/** Short, URL-safe token for one snapshot version (the `v` query param). */
export function versionToken(version) {
  return createHash('sha256').update(String(version)).digest('base64url').slice(0, 16);
}

/**
 * GET /api/v1/versions -> { versions: { <dataset>: <token> } } for every
 * dataset with a versionTable, read in one query. The front appends the
 * token as `?v=` so each snapshot body is fetched once and then cached.
 */
export async function handleVersions({ query, log = (line) => console.warn(line) }) {
  if (!query) {
    log('dataset_api_unavailable dataset=versions reason=not_configured');
    return json(503, { error: 'unavailable', reason: 'not_configured' }, CACHE_CONTROL_ERROR);
  }
  const tables = [...new Set(Object.values(DATASETS).map((spec) => spec.versionTable).filter(Boolean))]
    .filter((table) => VERSION_TABLE.test(table))
    .sort();
  const sql = tables
    .map((table) => `(select '${table}'::text as version_table, snapshot_id, generated_at from radar.${table} order by generated_at desc, snapshot_id desc limit 1)`)
    .join(' union all ');
  let rows;
  try {
    ({ rows } = await query(sql));
  } catch (error) {
    log(`dataset_api_unavailable dataset=versions reason=db_error error=${redactError(error)}`);
    return json(503, { error: 'unavailable', reason: 'db_error' }, CACHE_CONTROL_ERROR);
  }
  const byTable = new Map(rows.map((r) => [r.version_table, `${r.snapshot_id}|${r.generated_at}`]));
  const versions = {};
  for (const [name, spec] of Object.entries(DATASETS)) {
    const version = spec.versionTable ? byTable.get(spec.versionTable) : undefined;
    if (version) versions[name] = versionToken(version);
  }
  return json(200, { versions }, CACHE_CONTROL_VERSIONS);
}

function etagFor(dataset, params, version) {
  const digest = createHash('sha256').update(`${dataset}|${JSON.stringify(params)}|${version}`).digest('base64url');
  return `W/"${digest.slice(0, 27)}"`;
}

function matchesEtag(ifNoneMatch, etag) {
  if (!ifNoneMatch) return false;
  const bare = etag.replace(/^W\//, '');
  return ifNoneMatch.split(',').some((tag) => {
    const t = tag.trim();
    return t === '*' || t.replace(/^W\//, '') === bare;
  });
}

function remember(key, etag, body) {
  bodyCache.delete(key);
  bodyCache.set(key, { etag, body });
  while (bodyCache.size > BODY_CACHE_MAX) bodyCache.delete(bodyCache.keys().next().value);
}

/** Strip anything that could identify the database before logging. */
export function redactError(error) {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : 'Error';
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  return code ? `${name}(${code})` : name;
}

/**
 * @param {{ dataset: string, search: URLSearchParams,
 *           query: ((sql: string, values?: unknown[]) => Promise<{rows: any[]}>) | null,
 *           log?: (line: string) => void, ifNoneMatch?: string | null }} options
 */
export async function handleDataset({ dataset, search, query, log = (line) => console.warn(line), ifNoneMatch = null }) {
  if (dataset === 'versions') return handleVersions({ query, log });
  const spec = DATASET_NAME.test(dataset || '') && Object.hasOwn(DATASETS, dataset) ? DATASETS[dataset] : null;
  if (!spec) return json(404, { error: 'unknown_dataset' }, CACHE_CONTROL_ERROR);
  let params = {};
  try {
    params = spec.params ? spec.params(search) : {};
  } catch (error) {
    if (error instanceof BadRequest) return json(400, { error: 'bad_request', reason: error.reason }, CACHE_CONTROL_ERROR);
    throw error;
  }
  if (!query) {
    log(`dataset_api_unavailable dataset=${dataset} reason=not_configured`);
    return json(503, { error: 'unavailable', reason: 'not_configured' }, CACHE_CONTROL_ERROR);
  }
  let body;
  let etag = null;
  let version = null;
  let okCache = CACHE_CONTROL_OK;
  const pin = search.get('v');
  const cacheKey = `${dataset}|${JSON.stringify(params)}`;
  try {
    version = await datasetVersion(spec, query);
    if (version) {
      etag = etagFor(dataset, params, version);
      // Only a token that names the current snapshot earns the long cache; a
      // stale or forged token gets the normal short one, so it cannot pin
      // old or wrong data under a long-lived URL.
      if (pin && pin === versionToken(version)) okCache = CACHE_CONTROL_PINNED;
      if (matchesEtag(ifNoneMatch, etag)) {
        return { status: 304, headers: { 'Cache-Control': okCache, ETag: etag }, body: null };
      }
      const cached = bodyCache.get(cacheKey);
      if (cached && cached.etag === etag) {
        return {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': okCache,
            'X-Content-Type-Options': 'nosniff',
            'X-Radar-Source': 'db',
            ETag: etag,
          },
          body: cached.body,
        };
      }
    }
    body = await spec.load({ query, params });
    // load() re-reads the newest header, so a snapshot published in between
    // would land under the old token. Re-check before pinning it for a day.
    if (okCache === CACHE_CONTROL_PINNED && (await datasetVersion(spec, query)) !== version) {
      okCache = CACHE_CONTROL_OK;
      etag = null;
    }
  } catch (error) {
    if (error instanceof NotFound) return json(404, { error: 'not_found', reason: error.reason }, CACHE_CONTROL_OK);
    log(`dataset_api_unavailable dataset=${dataset} reason=db_error error=${redactError(error)}`);
    return json(503, { error: 'unavailable', reason: 'db_error' }, CACHE_CONTROL_ERROR);
  }
  if (body === null || body === undefined) {
    log(`dataset_api_unavailable dataset=${dataset} reason=no_snapshot`);
    return json(503, { error: 'unavailable', reason: 'no_snapshot' }, CACHE_CONTROL_ERROR);
  }
  const response = json(200, body, okCache, { 'X-Radar-Source': 'db', ...(etag ? { ETag: etag } : {}) });
  if (etag) remember(cacheKey, etag, response.body);
  return response;
}
