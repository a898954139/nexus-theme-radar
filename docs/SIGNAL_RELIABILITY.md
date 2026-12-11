# Signal reliability (path backtest)

The pre-market board shows, for each macro "path" (fed_rates, hormuz_energy,
shipping_lane, ...), how often the radar's direction call for a TW sector was
right the next trading day. Until this change the hit rate counted **events**.
Several FinancialJuice headlines on the same day share one T+1 outcome, so a
busy day was counted 5-20 times and the rate looked far more certain than it is.

`/api/v1/path-backtest` now adds a `reliability` object to each badge. The old
fields (`hitRate`, `n`, ...) are unchanged, so older clients keep working.

## How it is computed

Source: `radar.event_outcome` for the current `rule_version`, rows with
`direction <> 0`, grouped by (path, target, base_date):

- `dir` = sum of the day's directions; a day whose calls cancel out (0) is dropped.
- `x1` = that day's T+1 excess return of the target vs the market; null or 0 dropped.
- **days**: independent trading days left. This is the sample size.
- **hitRate**: share of days where sign(dir) == sign(x1).
- **ciLow / ciHigh**: Wilson 95% interval on hitRate.
- **baselineHit**: hit rate of a naive call that always predicts the path's usual
  direction (sign of the summed day directions). If the radar is no better than
  this, it is only following the usual drift, not reading the news.
- **meanSignedExcess / t**: mean of sign(dir)·x1 and its t statistic.
- **sameOutcomeAs**: other targets on the same path with an identical day series
  (several sectors map to the same price index, so they are not separate evidence).

## Verdicts

| verdict | label | rule |
|---|---|---|
| `insufficient` | 樣本少 | days < 15 |
| `inverted` | 方向相反 | ciHigh < 50% |
| `edge` | 回測佔優 | ciLow > 50% and hitRate − baselineHit ≥ 5 pts |
| `drift` | 只跟趨勢 | ciLow > 50% but not ≥ 5 pts above baseline |
| `noise` | 不顯著 | anything else |

The UI shows the day count and the verdict tag next to each hit rate, and a
footnote that the numbers are in-sample and not a signal.

## Result on live data (2026-12-11, direction-v2)

No path/sector combination reaches `edge`.

- fed_rates → 科技股全體: 43 days, 62.8% [47.9–75.6], baseline 60.5% → noise.
- shipping_lane → 貨櫃/散裝/航空貨運: identical series (one 航運 index), 37 days,
  67.6% vs baseline 73.0% → drift.
- hormuz_energy → 航運: 66 days, 34.9% [24.5–46.9] → inverted.
- hormuz_energy → 大盤全體: 66 days, 60.6% [48.6–71.5] → noise.
- Most other combinations have fewer than 15 days → insufficient.

## Caveats (why even `edge` would not mean "tradeable")

1. **In-sample.** Directions are recomputed with today's rule over old events.
   The rule was written after seeing some of these outcomes.
2. **Multiple comparisons.** About 38 path/sector combinations are tested; at 95%
   about two would look significant by chance.
3. **Shared indices.** Sectors priced off the same index are one test, not three.
4. **No costs, no timing.** T+1 close-to-close excess return; no slippage, no
   check that the headline was known before the open.

A real validation needs point-in-time logging of each call as it is made, then
scoring only calls logged before their outcome. That is a proposal, not built.

## Failure mode

If `radar.event_outcome` cannot be read, the API logs a warning and serves the
badges without `reliability`; the UI then labels every hit rate 未驗證 and the
footnote says the rate is counted per event.

## Cost

One grouped read of `radar.event_outcome` (~750 rows, ~80 ms). It is memoized
per backtest run (`rule_version` + `computed_at`) on a warm API instance, so it
is re-read only after the nightly backtest writes a new run.
