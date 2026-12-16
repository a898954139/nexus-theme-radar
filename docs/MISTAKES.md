# Mistakes log

Every mistake this project has shipped or nearly shipped, why it happened, and
what now stops it from happening again. This file is the input to
`lint/repo_lint.py`: each lint rule cites an entry here, and
`lint:mistakes-log` fails if a rule cites a missing entry.

**When a new mistake happens:** follow `skills/mistake-to-lint/SKILL.md`
(add an entry here → add or extend a rule → add a failing sample to
`tests/test_repo_lint.py` → baseline any existing debt with a reason).

Enforcement levels:

- `lint:<rule>` blocks in pre-commit, pre-push, CI (`repo-lint.yml`) and the
  Claude Code hooks (`.claude/settings.json`).
- `test:<file>` is pinned by a pytest regression test.
- `process` cannot be checked from the repo; the rule lives in `CLAUDE.md`
  ("Verification rules") so every Claude session reads it.

---

### M000 Rules drift from the log

The log and the rules can disagree as either grows.
Enforced by: `lint:mistakes-log`.

### M001 `from scripts.x import` passes pytest, kills the scheduled run

pytest runs from the repo root, so `scripts.` resolves; the scheduler runs the
file by path, where it does not (`ModuleNotFoundError: No module named 'scripts'`).
Shipped to master twice (see `skills/pipeline-changes/SKILL.md`).
Enforced by: `lint:job-dual-import` (needs try/except ModuleNotFoundError or an
explicit `sys.path.insert`), `test:tests/test_fundamentals_pipeline.py`.

### M002 Published payload field added without updating exact-key validators

Front-end validators compared key counts exactly; a new field failed the whole
payload and the page silently rendered its fallback.
Enforced by: `test:tests/test_homepage_theme_momentum_entry.py` (historical;
the site now reads `/api/v1`).

### M003 Three migrations shared version 20261118090000 (#23)

Supabase records one row per version, so only one of the three would apply.
Enforced by: `lint:migration-unique-version`.

### M004 Up/down colours inconsistent (#24, #25, #46, #47)

The pre-market board used green for bullish while report cards used red; later
the TradingView embed could not be recoloured and kept 綠漲紅跌. Site rule:
red = up/bullish, green = down/bearish (Taiwan convention).
Enforced by: `lint:color-convention` (`--up` red / `--down` green, chart
`upColor`/`downColor`, up/bull selectors never painted green and vice versa, no
TradingView embed widget).

### M005 Euphemisms and mainland wording on the site (#42)

UI said 偏防守 instead of 偏空 and used mainland terms (信息, 芯片, 美聯儲 ...).
Enforced by: `lint:wording-euphemism` (front, backend, job text and prompts) and
`lint:wording-taiwan` (mainland terms + simplified-only characters in front and
backend). Term lists: `lint/wording.json`.

### M006 Data silently went stale (flows stuck at 10/30, pre-market sectors since August)

The flows job fetched only "today", so any missed run left a permanent gap
(#26); pre-market sector sources had died months earlier and nobody noticed.
Enforced by: `test:tests/test_institutional_flows.py` (catch-up). Freshness
alerts are `process` until healthchecks (`NTR_HC_PING_KEY`) is configured.

### M007 Theme membership misclassified ("2027 年" parsed as a stock code, TSMC under PCB) (#34, #35)

Enforced by: `test:tests/test_theme_membership.py`.

### M008 Code kept pointing at the retired Supabase project (c15e054)

The visitor counter, and the pg_cron setup script, still targeted the old
project `abtdxucfppnjdqkwqiqh` after the radar moved to `xdixmdglgzaiugvfxmuw`.
Enforced by: `lint:supabase-project-ref` (only the ref in `db/roles.json`;
retired refs fail).

### M009 User told to use the Direct connection host (2026-11-21)

`db.<ref>.supabase.co` is IPv6-only and does not resolve from the Mac; the
cutover failed until the Session pooler host was used.
Enforced by: `lint:supabase-direct-host`; canonical host/format in
`db/roles.json` → `connection`.

### M010 Wrong DB role names in instructions and prompts (2026-11-21)

Threads alternated between `radar_writer` (a NOLOGIN group role), `theme_radar_app`
(the actual login) and `radar_api`, including inside `cutover.sh`'s prompt,
which asked for a "radar_writer 連線字串".
Enforced by: `lint:db-role-registry` (every role in SQL/docs/scripts must be in
`db/roles.json`; a group role can never be a connection-string user or the
subject of a "連線字串/login" prompt). `process`: quote roles only from
`db/roles.json`.

### M011 Backend API runs on a writable login

During the cut-over `RADAR_API_DATABASE_URL` was set to the writer login
`theme_radar_app` instead of read-only `radar_api`; the Mac runner uses the
`postgres` superuser.
Enforced by: `process` (Vercel/Mac env values are not in the repo).
`db/roles.json` records the required login per env var; `lint:db-role-registry`
rejects `postgres` as a connection-string user in the repo.
Status 2026-12-04: backend fixed. It had drifted to the `postgres` superuser;
`RADAR_API_DATABASE_URL` now uses `radar_api` via the Session pooler (production
only, preview entry removed), confirmed in `pg_stat_statements`. Open: the Mac
runner (`runner.env`) still uses `postgres`.

### M012 Vercel CLI deploy uploaded 656 MB and hit the free upload limit (2026-11-19)

Pipeline data was not excluded from the deploy.
Enforced by: `lint:vercelignore`.

### M013 Schedules scattered across GitHub Actions, pg_cron and cloud tasks

Three schedulers, and pg_cron was never recreated on the new project.
Enforced by: `lint:no-github-schedule`, `lint:no-pg-cron`, `lint:jobs-conf`
(parses, every script exists, @nolock jobs do not write `data/`),
`test:tests/test_mac_scheduler.py`.

### M014 Data-flow breakpoints (2026-11-22)

Ingest wrote `radar.article` every 5 minutes but theme-radar re-fetched RSS;
backtest results were written to `radar.path_backtest` but the page read JSON;
APIs existed that no page called.
Enforced by: `lint:table-has-reader` (every written table needs a reader),
`lint:dataset-has-caller` (every endpoint needs a caller in `front/src`),
`lint:front-api-only` (front never fetches static JSON). Current breakpoints
are listed with reasons in `lint/baseline.json` and drop out as they are fixed.

### M015 Reported counts without checking ("13 Mac jobs" when there were 11)

Enforced by: `process` + `python3 lint/repo_lint.py facts`, which prints the
real counts (jobs, LaunchAgents, tables, endpoints, workflows). Quote those.

### M016 Screenshots used fake price data without saying so up front

The cloud could not reach Yahoo, so the K-line screenshot showed made-up prices.
Enforced by: `process` (CLAUDE.md: label mock data in the image and the first
line of the message, or do not send it).

### M017 Front-end read static JSON instead of the API

Pages kept `fetch('./data/*.json')` after the relational cut-over was planned.
Enforced by: `lint:front-api-only`.

### M018 Basic-score percentile computed over a changing candidate list

The candidate set changes every hour, so percentiles (and scores) jumped hourly
even when the stock did not change. Fixed 2026-11-22: percentiles run over the
fixed fundamentals universe (`job/data/fundamentals`, scripts/moat_screen.py).
Enforced by: `test:tests/test_moat_screen.py` (`test_fundamental_score_uses_the_fixed_universe_not_the_candidate_list`).

### M019 Sentiment skew: radar mostly negative while TAIEX was bullish

Enforced by: `process` (needs a runtime metric: bullish share of directional
events vs. TAIEX direction). Not lintable from source.

### M020 Remote Control runs blocked by Mac auto mode; scripts needed secrets only the user had

Enforced by: `process` (CLAUDE.md: scripts read secrets from
`~/.config/nexus-theme-radar/*.env`, never prompt mid-run; check permissions
before starting an RC run).

### M021 Confusing instructions to the user

Users were asked to do things Claude could do (create a repo), given role and
connection-string jargon, and sent long multi-option replies.
Enforced by: `process` (CLAUDE.md: give the exact command or click path, one
option, values copied from `db/roles.json`).

### M022 Secrets in the repo (preventive)

Enforced by: `lint:secrets` (database URLs with real passwords, API keys,
tokens, private keys, `.env`/`runner.env`/private OPML files).

### M023 Units mislabelled: 三大法人 shares shown as 張 (#46)

Enforced by: `process`; add a test when the flows view is next touched.

### M024 A layer imported another layer's code

Enforced by: `test:tests/test_layer_boundaries.py`.

### M025 Wide grid overflowed under the right rail (護城河篩選, 題材 × 法人)

PR #52 shipped the moat rule table with ~800px of fixed grid columns
(`minmax(130px, …) 70px 44px … minmax(220px, …)`). The main column sits next to
the 280-320px rail, so on a 1280-1440px laptop it is ~600-670px wide; the table
spilled under the rail and the 「為什麼這樣設」 column was clipped. The 題材 × 法人
table on 題材動能 had the same problem. Root cause: responsiveness was done only
with viewport `@media (max-width: 719px)`, which never fires at laptop width
even though the column is narrow; nobody checked the sum of the fixed tracks.
Fixed 2026-11-23: `.fd-main` is a named container (`fdmain`), wide rows collapse
in `@container fdmain (max-width: …)`, moat block replaced by a ? popover.
Enforced by: `lint:responsive-grid` (a `grid-template-columns` whose fixed
minimum tracks + gaps exceed 600px must use `minmax(0, …)`, be collapsed by an
`@container` rule in the same file, or declare `min-width` as an explicit
horizontal-scroll table).

### M026 Market-moving news dropped before its impact was judged (2026-11-23)

黃仁勳 left and then returned as NVIDIA CEO; it drove the US open and a 1,200+
point TAIEX swing. Ingest stored about 120 such headlines in two days, and the
theme radar discarded every one: an item with no theme keyword was dropped at
score 0 *before* TW relevance, uncounted, and a price-reaction headline
("輝達盤前飆逾7%") was excluded as `price_performance` even when it was the
news. The pre-market board dropped any headline with no transmission-path
keyword the same way. Adding a 輝達 theme (PR #58) only patched one name.

Fix: `job/scripts/market_impact.py` keeps news by market impact first and maps
it to Taiwan stocks second. Impact = market mover named
(`job/config/market_movers.json`) + market reaction (暴漲/重挫/+7%) +
high-impact event (CEO 下台/回鍋, 調查, 制裁) + a data-driven coverage burst
(catches stories nobody configured). Kept items map through the mover's
`tw_theme_ids` (status `market_mover`) or stay market-wide (`market_wide`).
Every run now reports `kept_by_impact_items`, `dropped_items`,
`top_dropped_items` and `burst_terms` in theme-events.json.
Enforced by: `test:tests/test_market_impact.py` (real headlines in
`tests/fixtures/market_impact/`), `test:tests/test_theme_membership.py`,
`test:tests/test_pre_market.py`.

### M027 Theme radar crashed every hour after M026 shipped (2026-11-24)

PR #59 let a headline in on market impact alone. A macro mover with no TW
chain (聯準會, 川普) plus a stock name ("聯準會意外升息 台積電暴跌") produced an
item with `matched_themes == []`, `related_symbols` set and `theme_score`
≥ 0.5, so the candidate builder in `build_theme_projection` read
`matched_themes[0]` and raised `IndexError`. theme-radar exited 1 every hour
from 00:17 to 13:17 (14 runs); theme-events / ranking / focus froze at the
11-23 23:17 run while ingest and pre-market stayed green. Root cause: the new
path created a shape (kept, stock-mapped, themeless) that an old `[0]` assumed
impossible, and the tests only fed headlines whose mover had a TW chain.
Same day, stock-audit failed on TAIFEX `'▼-5.25'` (number() turned it into
`--5.25`).
Fix: candidates require a theme (themeless items stay in the event feed);
`number()` negates ▼ only when the value is not already negative.
Enforced by: `test:tests/test_market_impact.py`
(`test_impact_kept_stock_headline_with_no_theme_does_not_crash_candidates`),
`test:tests/test_stock_audit_daily_build.py`.

### M028 Weekend run straddled laptop sleep and held the data lock 15 hours (2026-11-29)

The Mac (a laptop) slept from about 18:30 on 11-28 to 12:30 on 11-29, with only
short dark wakes that had no network (DNS failures in theme-radar, pre-market
and sync). The 22:25 theme-radar run started in one of those wakes, lost its
Supabase connection when the Mac slept again, and was only killed at 13:27 on
11-29 (`exit=124 6700s`, "killed after 2400s"): its 40-minute timeout was a
`threading.Timer`, which waits on the monotonic clock, and macOS stops that
clock during sleep. The run held `data.lock` the whole time, so pre-market
(`data lock busy for 3600s`) and sync also failed after the Mac woke, and every
theme dataset stayed at the 11-28 23:28 build. The user saw "no 11/29 data".
Fix: `ntr._watchdog` checks a wall-clock (`time.time()`) deadline every 15 s
and kills the job's whole process group (`start_new_session=True`); the data
lock wait and the logged duration use wall time too.
Enforced by: `lint:wall-clock-timeout`, `test:tests/test_mac_scheduler.py`
(`test_watchdog_uses_wall_clock_and_kills_the_process_group`).

### M029 Soft refresh bypassed every cache and blew the Supabase egress quota (2026-12-01)

The new Supabase project (created 11-20) went over its egress quota within 11
days. `pg_stat_statements` showed almost all outbound rows came from the
`/api/v1` readers, not the Mac jobs: the theme-events symbol query alone ran
~2,450 times and returned 18.3M rows (one call ≈ 14k rows, ~1.2 MB; a full
home refresh ≈ 3-4 MB). Root cause: the 5-minute soft refresh in `App.tsx`
called `readApi(..., cacheBust=true)`, which appended `?refresh=<Date.now()>`
and used `cache: 'no-store'`. Every refresh of every open tab got a fresh
Vercel CDN cache key, so `s-maxage=60` never hit and each one re-read every
child table, although the data only changes hourly.
Fix: no cache-busting query string; refreshes use `cache: 'no-cache'`
(If-None-Match). `/api/v1` snapshot datasets declare `versionTable`; the router
reads only the newest header row, answers 304 when the ETag matches, and a
warm instance serves its memoized body for an unchanged snapshot.
Enforced by: `lint:api-cache-bust`, `test:backend/tests/js/datasets-api.test.mjs`
(`snapshot datasets answer 304 ...`).

### M030 Snapshot retention outgrew the 500 MB plan limit (2026-12-01)

The database reached 544 MB (radar 528 MB) on a 500 MB plan 11 days after the
project was created. `radar.purge_snapshots()` was working, but its keep counts
(48 theme-event and 72 hourly snapshots of every other set) were sized before
the theme feed grew to ~14k symbol rows per hourly snapshot: theme_event_*
alone held ~180 MB. The legacy jsonb mirrors `tracking_candidates_snapshot`
(47 MB) and `pre_market_snapshot` (10 MB) were never registered for retention,
and DELETE alone never shrinks the files the plan meters.
Fix: migration 20261201090000 keeps 24 snapshots (one day) of each hourly set
and of both jsonb mirrors; the owner runs once:
`select radar.purge_snapshots(); vacuum full radar.theme_event_symbol, radar.theme_event_item, radar.theme_event_source, radar.theme_event_theme, radar.tracking_candidates_snapshot, radar.pre_market_snapshot, radar.broker_branch_stock, radar.broker_symbol_branch;`
Enforced by: `process` (CLAUDE.md verification rules: a new snapshot table is
registered in `radar.snapshot_retention` in the same migration; check
`pg_database_size` against the plan limit after a schema or feed-size change).

### M032 ETag/304 still left Supabase egress ~3x over the free pace (2026-12-05)

After M029 (PR #63) egress was still 300-600 MB/day against a 5 GB/month
(~165 MB/day) plan. `pg_stat_statements` since 12-01: theme-events got ~160
version checks/day but still ~88 full reloads/day (data changes hourly, so
~24 would do), and one full read was ~2 MB because the related-symbol query
returned ~14.4k rows per snapshot, each re-joining `radar.instrument` and
carrying `evidence`/`reason` text the page never shows. Root cause: the
CDN (`s-maxage=60`) expired before every 5-minute refresh and revalidated
without the browser's ETag on a cold function instance (empty per-instance
memo), so a 304 path that only works with a warm instance or a browser
validator was not enough. Mac jobs were not the cause (their reads are a few
MB/day; COPY/INSERT is ingress).
Fix: `GET /api/v1/versions` (one query) gives a token per snapshot dataset;
`readApi` appends it as `?v=`; the router answers a token that names the
current snapshot with `public, max-age=86400, s-maxage=86400, immutable`
(re-checked after the load so a snapshot published mid-read is never pinned).
theme-events reads related symbols as keys only and instrument names once.
Enforced by: `lint:api-version-pin`, `test:backend/tests/js/datasets-api.test.mjs`
