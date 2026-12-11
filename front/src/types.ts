export type PageType = 'index' | 'momentum' | 'flows' | 'watchlist' | 'stock' | 'sources';
export type DeviceType = 'desktop' | 'mobile';
export type LoadState = 'normal' | 'loading' | 'empty';
export type StockTab = 'fundamentals' | 'technical' | 'flows' | 'broker';
export type StockGroup = 'all' | 'direct' | 'supply';
export type FlowMetric = 'net' | 'ratio';
export type FlowDirection = 'up' | 'down';
export type FlowView = 'bars' | 'matrix' | 'table';

export interface InstrumentRef {
  instrument_id: string;
  symbol: string;
  exchange: string;
  name_zh: string;
  direct_event_count?: number;
  official_evidence_count?: number;
  company_rank_score?: number;
  latest_mentioned_at?: string | null;
  latest_official_at?: string | null;
}

export interface RepresentativeNews {
  id: string;
  cluster_id?: string;
  title_zh: string;
  summary: string;
  source: string;
  source_id?: string;
  published_at: string;
  canonical_url: string;
}

export interface ThemeRankingItem {
  rank: number;
  theme_id: string;
  name_zh: string;
  heat_score: number;
  summaries?: {
    event_count: number;
    source_count: number;
    tracking_candidate_count: number;
    taiwan_mapping_count: number;
  };
  direct_mentions: InstrumentRef[];
  supply_chain_candidates: InstrumentRef[];
  representative_news?: RepresentativeNews;
}

export interface ThemeRankingData {
  generated_at: string;
  themes: ThemeRankingItem[];
  [key: string]: unknown;
}

export interface MomentumTheme {
  rank: number;
  theme_id: string;
  name_zh: string;
  qualification_status: string;
  momentum_score: number;
  lifecycle_stage: string;
  heat_score: number;
  heat_change_24h: number | null;
  direct_symbols: InstrumentRef[];
  related_symbols: InstrumentRef[];
  [key: string]: unknown;
}

export interface MomentumLatestData {
  generated_at: string;
  observed_hour: string;
  themes: MomentumTheme[];
  [key: string]: unknown;
}

export interface MomentumHistoryTheme {
  theme_id: string;
  rank: number;
  momentum_score: number;
  lifecycle_stage: string;
  heat_score: number;
  qualification_status?: string;
  [key: string]: unknown;
}

export interface MomentumHistoryPoint {
  observed_hour: string;
  themes: MomentumHistoryTheme[];
}

export interface MomentumHistoryData {
  generated_at: string;
  observations: MomentumHistoryPoint[];
  [key: string]: unknown;
}

export interface ThemeEvent {
  id: string;
  title_zh: string;
  summary: string;
  source: string;
  source_id: string;
  published_at: string;
  url?: string;
  primary_theme_id?: string;
  matched_themes?: Array<{ theme_id: string; name_zh: string }>;
  direct_symbols?: InstrumentRef[];
  related_symbols?: InstrumentRef[];
  related_symbol_codes?: string[];
  [key: string]: unknown;
}

export interface NewsItem {
  id: string;
  title_zh: string;
  source: string;
  published_at: string;
  url?: string;
  theme_name_zh?: string;
  theme_id?: string;
  symbols: InstrumentRef[];
}

export interface InstitutionalRankingEntry {
  code: string;
  name: string;
  exchange: string;
  instrument_id: string;
  in_universe: boolean;
  is_etf: boolean;
  ratio_out_of_range?: boolean;
  three_inst_ratio?: number;
  change?: number;
  rank?: number;
  foreign?: number;
  trust?: number;
  dealer?: number;
  total?: number;
}

export interface InstitutionalRankingBoard {
  entries: InstitutionalRankingEntry[];
  unit?: string | null;
  updated?: string | null;
  date_range?: { start: string; end: string } | null;
  /** Set on boards built from official exchange data; absent on upstream boards. */
  source?: string;
}

export interface InstitutionalRankingsData {
  generated_at: string;
  source?: string;
  rankings: Record<string, InstitutionalRankingBoard>;
}

export interface InstitutionalFlowItem {
  date: string;
  foreign_net: number;
  trust_net: number;
  dealer_net: number;
  total_net: number;
}

export interface BrokerStat {
  name: string;
  buy: number;
  sell: number;
  dt: number | null;
  ov: number | null;
  top: Array<[string, string]>;
}

export type BrokerStatsData = BrokerStat[];

export interface BrokerMapBranch {
  id: string;
  name: string;
  net: number;
  ratio: number;
  stocks: Array<[string, string, number]>;
}

export interface BrokerMapData {
  schema_version: number;
  generated_at: string;
  source: string;
  unit: 'lots' | string;
  stock_code: string;
  stock_name: string;
  summary?: {
    buy: number;
    sell: number;
    net: number;
    broker_count: number;
  };
  brokers: BrokerMapBranch[];
}

export interface BrokerCoverageData {
  schema_version: number;
  generated_at: string;
  source_updated: string | null;
  source: string;
  source_scope: string;
  requested_symbols: number;
  attempted_symbols: number;
  failed_symbols: number;
  successful_symbols: number;
  symbols_with_data: number;
  attempt_coverage: number;
  data_coverage: number;
  data_coverage_denominator: 'requested_symbols' | string;
  failed_symbol_codes: string[];
  no_data_symbol_codes: string[];
  not_attempted_symbol_codes: string[];
  status: 'complete' | 'incomplete' | string;
}

export interface FinancialQuarter {
  period: string;
  revenue: number;
  gross_margin: number;
  operating_margin: number;
  net_margin: number;
  eps: number;
}

export interface FinancialStatementRow {
  [key: string]: number | string | null | undefined;
}

export interface StockStatements {
  income: Record<string, FinancialStatementRow>;
  balance: Record<string, FinancialStatementRow>;
  cash_flow: Record<string, FinancialStatementRow>;
}

export interface StockFundamentals {
  quarters: FinancialQuarter[];
  health: {
    cash: number;
    current_ratio: number;
    debt_ratio: number;
    net_income_2026Q2?: number;
    net_income_2026Q1?: number;
    operating_cash_flow_2026Q2?: number;
    operating_cash_flow_2026Q1?: number;
  };
  valuation: { ttm_eps: number };
  statements: StockStatements;
  basis: string;
  currency: string;
  source: string;
  fetched_at: string;
  fiscal_quarter: string;
  missing: string[];
}

export interface SourceSite {
  source_id: string;
  name: string;
  source_class?: string;
  adapter?: string;
  fetch_method?: string;
  status: 'ok' | 'delayed' | 'failed' | string;
  items?: number;
  error?: string | null;
  trial?: boolean;
  not_modified?: boolean;
  runs_7d?: number;
  success_rate_7d?: number;
}

export interface SourceStatusData {
  generated_at: string;
  successful_sites: number;
  failed_count: number;
  sites: SourceSite[];
}

/** One row of /api/source-health (radar.source_run, high-frequency ingest). */
export interface SourceHealthItem {
  source_id: string;
  name: string;
  last_status: string | null;
  last_started_at: string | null;
  last_item_count: number | null;
  last_elapsed_ms: number | null;
  last_error: string | null;
  last_ok_at: string | null;
  runs_24h: number;
  ok_24h: number;
}

export interface SourceHealthData {
  generated_at: string;
  sources: SourceHealthItem[];
}

export interface RadarData {
  themeRanking: ThemeRankingData;
  momentumLatest: MomentumLatestData;
  momentumHistory: MomentumHistoryData;
  events: ThemeEvent[];
  sourceStatus: SourceStatusData;
}

export type WatchlistExchange = 'TWSE' | 'TPEX';
export type WatchlistRelation = 'direct' | 'related';
export type WatchlistDirection = 'up' | 'flat' | 'down' | 'unknown';
export type InstitutionalDirection = 'positive' | 'negative' | 'flat' | 'insufficient';
export type StockFlagKey =
  | 'heat_rising'
  | 'multi_theme'
  | 'institutional_positive'
  | 'fundamentals_improving'
  | 'high_daytrade'
  | 'overnight_risk'
  | 'cashflow_weak'
  | 'high_leverage'
  | 'data_sparse';

export interface WatchlistInstrument {
  instrument_id: string;
  symbol: string;
  exchange: WatchlistExchange;
  name_zh: string;
}

export interface WatchlistTheme {
  theme_id: string;
  name_zh: string;
  relation: WatchlistRelation;
  heat_score: number | null;
  heat_change_24h: number | null;
  momentum_score: number | null;
}

export interface StockFlag {
  key: StockFlagKey;
  type: 'risk' | 'positive' | 'info';
}

export interface ScoreComponent {
  raw: number | null;
  normalized: number | null;
  base_weight: number;
  effective_weight: number;
  available: boolean;
}

export interface ScoreSummary {
  // null only for long: a short-only name outside the moat_v1 long list.
  rank: number | null;
  score: number;
  components: Record<string, ScoreComponent>;
  risk_adjustment?: Record<string, {
    value: number | null;
    applied: number;
    missing_reason?: string | null;
  }>;
}

export interface WatchlistInstitutional {
  direction: InstitutionalDirection;
  as_of: string | null;
  observation_count: number;
  five_day_net: number | null;
}

export interface WatchlistTradingActivity {
  as_of: string | null;
  day_trading_volume: number | null;
  total_volume: number | null;
  day_trading_volume_ratio: number | null;
  overnight_risk: number | null;
  overnight_missing_reason: string | null;
}

export interface WatchlistFundamentals {
  score: number | null;
  fiscal_quarter: string | null;
  comparison_basis: 'YoY' | 'QoQ' | null;
  revenue_growth: number | null;
  revenue_direction: WatchlistDirection;
  eps_growth: number | null;
  eps_direction: WatchlistDirection;
  gross_margin: number | null;
  operating_margin: number | null;
  operating_cash_flow: number | null;
  operating_cash_flow_margin: number | null;
  debt_ratio: number | null;
}

export interface WatchlistCoverage {
  short_ratio: number;
  long_ratio: number;
  missing: string[];
}

export interface WatchlistStock {
  instrument: WatchlistInstrument;
  themes: WatchlistTheme[];
  short: ScoreSummary;
  long: ScoreSummary;
  institutional: WatchlistInstitutional;
  trading_activity: WatchlistTradingActivity;
  fundamentals: WatchlistFundamentals;
  flags: StockFlag[];
  coverage: WatchlistCoverage;
}

export interface SearchableStock {
  instrument: WatchlistInstrument;
  themes: WatchlistTheme[];
  selected_top50: boolean;
  short_rank: number | null;
  long_rank: number | null;
  flags: StockFlag[];
}

export interface StockWatchlistData {
  schema_version: 'nexus_stock_watchlist.v1';
  methodology_version: string;
  generated_at: string;
  candidate_as_of: string;
  sources: Record<string, unknown>;
  methodology: Record<string, unknown>;
  coverage: {
    eligible_count: number;
    selected_count: number;
    metrics: string[];
    missing_reasons: string[];
  };
  short: { count: number; items: WatchlistStock[] };
  long: { count: number; items: WatchlistStock[] };
  searchable: SearchableStock[];
}

export interface StockRoute {
  code: string;
  exchange?: string;
  tab: StockTab;
}

export type FocusTier = 'critical' | 'watch' | 'normal';

/** +1 bullish, -1 bearish, 0 no defensible call, for the path's primary sector. */
export type FocusDirection = -1 | 0 | 1;

export interface FocusImpact {
  sector: string;
  direction: FocusDirection;
}

export interface FocusEvent {
  id: string;
  tier: FocusTier;
  score: number;
  actLabel: string;
  speaker: string;
  publishedAt: string;
  titleZh: string;
  titleEn: string;
  /** "A → B → C" transmission chain; split on the arrow to render pills. */
  channel: string;
  pathLabel: string;
  sectors: string[];
  url: string;
  related: Array<{ title: string; url: string }>;
  /** Optional: rows written before the direction model read as neutral. */
  pathId?: string | null;
  direction?: FocusDirection;
  /** The rule id and matched text behind `direction`, for traceability. */
  directionReason?: string;
  horizon?: 'short' | 'long';
  impacts?: FocusImpact[];
  /** #12: this path's backtest on its primary sector (absent before the first run). */
  pathBacktest?: PathBacktestBadge;
  /** #12: what foreign investors did in that sector on T+1, once measured. */
  flowAfter?: { target: string; baseDate: string; foreignT1: number; excessT1: number | null };
}

/** Day-clustered reliability of a path call (GET /api/v1/path-backtest). */
export type ReliabilityVerdict = 'edge' | 'drift' | 'noise' | 'inverted' | 'insufficient';

export interface PathReliability {
  /** Independent trading days (events of one day share one outcome). */
  days: number;
  hits: number;
  hitRate: number;
  ciLow: number;
  ciHigh: number;
  /** Hit rate of always calling the path's usual direction. */
  baselineHit: number;
  usualDirection: -1 | 0 | 1;
  meanSignedExcessT1: number | null;
  t: number | null;
  verdict: ReliabilityVerdict;
  /** Sectors of the same path measured on the same index: not separate evidence. */
  sameOutcomeAs?: string[];
}

export interface PathBacktestBadge {
  target: string;
  /** T+1 excess-return hit rate; null below the minimum sample. */
  hitRate: number | null;
  n: number;
  avgSignedExcessT1: number;
  foreignHitRateT1: number | null;
  avgForeignT1: number | null;
  window: [string, string];
  reliability?: PathReliability;
}

/** GET /api/v1/path-backtest: radar.path_backtest, per path and sector. */
export interface PathBacktestTable {
  rule_version: string;
  computed_at: string;
  min_sample: number;
  paths: Record<string, Record<string, PathBacktestBadge>>;
  reliability_min_days?: number;
  reliability_note?: string;
}

export interface SectorChange {
  name: string;
  chg: number;
}

export interface FlowRankRow {
  rank: number;
  name: string;
  value: number;
}

export interface FlowPanel {
  id: string;
  title: string;
  unit: string;
  buy: FlowRankRow[];
  sell: FlowRankRow[];
}

export interface PreMarketData {
  schema_version: number;
  generated_at: string;
  window_hours: number;
  sources: string[];
  events: FocusEvent[];
  pulse: PulseIndex[];
  sectors: SectorChange[];
  flows: { as_of: string | null; panels: FlowPanel[] };
  /** #10 market temperature; absent in payloads written before it. */
  market?: MarketTemperature;
}

export interface MarketIndicator {
  id: 'taiex' | 'tx_night' | 'sox' | 'tsm_adr' | 'foreign_net' | string;
  label: string;
  missing: boolean;
  reason?: string;
  value?: number;
  change?: number | null;
  change_pct?: number | null;
  unit?: string;
  as_of?: string;
  session?: string;
  source?: string;
}

export interface MarketTemperature {
  generated_at: string;
  indicators: MarketIndicator[];
  news: { net: number; bull: number; bear: number; lean: string; window_hours: number } | null;
  market: { lean: string | null; avg_pct: number | null; basis: string | null };
  divergence: { message: string; news_lean: string; market_lean: string } | null;
  sectors_as_of?: string | null;
}

export interface PulseIndex {
  id: string;
  label: string;
  value: string;
  delta: string;
  up: boolean;
  /** Recent closes, accumulated across runs. Directional hint, not a chart. */
  series: number[];
}

/** /api/v1/theme-focus (scripts/build_theme_focus.py → radar.theme_focus_*). Optional: pages hide
 * the focus board when it is missing. Flow values are in lots. */
export interface ThemeFocusFlowSummary {
  as_of: string;
  days: number;
  total_5d: number;
  foreign_5d: number;
  trust_5d: number;
  total_1d: number;
  streak: number;
}

export interface ThemeFocusStock {
  instrument_id: string;
  symbol: string;
  exchange: string;
  name_zh: string;
  relation: 'direct' | 'related';
  flow: ThemeFocusFlowSummary | null;
  short_rank?: number;
  short_score?: number;
  long_rank?: number;
  long_score?: number;
}

export type ThemeFocusStance = 'focus' | 'money_first' | 'news_only' | 'outflow' | 'watch';

export interface ThemeFocusTheme {
  theme_id: string;
  name_zh: string;
  rank: number | null;
  focus_rank: number;
  heat_score: number;
  momentum_score: number | null;
  lifecycle_stage: string | null;
  event_count: number | null;
  stance: ThemeFocusStance;
  stance_label: string;
  focus_score: number;
  flow: {
    member_count: number;
    covered_count: number;
    positive_count: number;
    breadth: number | null;
    total_5d: number;
    foreign_5d: number;
    trust_5d: number;
    total_1d: number;
  };
  leaders: ThemeFocusStock[];
  outflows: ThemeFocusStock[];
  headline: { title: string | null; source: string | null; published_at: string | null; url: string | null } | null;
}

export interface ThemeFocusData {
  schema_version: 'nexus_theme_focus.v1';
  generated_at: string;
  theme_generated_at: string | null;
  flow_as_of: string | null;
  flow_window_days: number;
  unit: 'lots';
  flow_source: string;
  method: { focus_score: string; hot_heat: number; broad_breadth: number; weak_breadth: number };
  themes: ThemeFocusTheme[];
}

// GET /api/v1/moat-screen (rule moat_v1, job/scripts/moat_screen.py). Shown on
// the stock radar page; the page renders without it.
export type MoatRule = 'roe_ttm' | 'gross_margin_4q' | 'debt_ratio' | 'operating_cash_flow_ttm';
export type MoatFailure = MoatRule | `${MoatRule}_missing` | 'no_fundamentals';

export interface MoatScreenRuleStat {
  rule: MoatRule;
  in_short: boolean;
  in_long: boolean;
  universe_p25: number | null;
  universe_p50: number | null;
  universe_p75: number | null;
  universe_failed: number;
  universe_missing: number;
}

export interface MoatScreenItem {
  instrument: WatchlistInstrument;
  themes: Array<{ theme_id: string; name_zh: string; relation: 'direct' | 'related' }>;
  has_fundamentals: boolean;
  metrics: Record<MoatRule, number | null>;
  failed: MoatFailure[];
  short_pass: boolean;
  long_pass: boolean;
  selected_top50: boolean;
  short_rank: number | null;
  long_rank: number | null;
}

export interface MoatScreenData {
  rule_version: string;
  generated_at: string;
  thresholds: {
    roe_ttm_min: number;
    gross_margin_4q_min: number;
    debt_ratio_max: number;
    operating_cash_flow_ttm_min_exclusive: number;
  };
  universe: { evaluated: number; short_pass: number; long_pass: number };
  candidates: { count: number; evaluated: number; short_pass: number; long_pass: number; no_fundamentals: number };
  rules: MoatScreenRuleStat[];
  items: MoatScreenItem[];
}
