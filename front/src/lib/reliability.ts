import type { PathBacktestBadge, PathReliability, ReliabilityVerdict } from '../types';

/**
 * How much a path's hit rate can be trusted, in reader words.
 * The API counts each trading day once and compares the hit rate with a
 * naive call that always takes the path's usual direction
 * (backend/api/_lib/datasets/backtest.js, docs/SIGNAL_RELIABILITY.md).
 */
export const VERDICT_LABEL: Record<ReliabilityVerdict, string> = {
  edge: '回測佔優',
  drift: '只跟趨勢',
  noise: '不顯著',
  inverted: '方向相反',
  insufficient: '樣本少',
};

export const RELIABILITY_FOOTNOTE = '命中率以交易日計，方向依目前規則回算，尚未前瞻驗證，不構成訊號。';

/** Footnote when the API served no reliability block (old payload or event_outcome unreadable). */
export const UNVERIFIED_FOOTNOTE = '命中率以事件計，同日事件未合併，尚未驗證，不構成訊號。';

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function usualWord(rel: PathReliability): string {
  return rel.usualDirection > 0 ? '一律看多' : rel.usualDirection < 0 ? '一律看空' : '固定猜同一邊';
}

/** One clause that tells the reader what the hit rate is worth. */
export function verdictSentence(rel: PathReliability): string {
  switch (rel.verdict) {
    case 'edge':
      return `勝過${usualWord(rel)}的 ${pct(rel.baselineHit)}，但仍是回測內結果，尚未前瞻驗證`;
    case 'drift':
      return `但${usualWord(rel)}也有 ${pct(rel.baselineHit)}，判斷本身沒有加分`;
    case 'inverted':
      return '實際走勢多與判斷相反，這條路徑的方向不可直接採用';
    case 'insufficient':
      return '樣本不足，只能參考';
    default:
      return `統計上不顯著（95% 區間 ${pct(rel.ciLow)}–${pct(rel.ciHigh)}）`;
  }
}

/** Short hit-rate cell text: day-based when the reliability block exists. */
export function hitCell(badge: PathBacktestBadge | null | undefined): { hit: string; tag: string | null; verdict: ReliabilityVerdict | null; title: string } {
  const rel = badge?.reliability;
  if (rel) {
    const shared = rel.sameOutcomeAs && rel.sameOutcomeAs.length > 0 ? `；與${rel.sameOutcomeAs.join('、')}用同一指數，不是獨立證據` : '';
    return {
      hit: pct(rel.hitRate),
      tag: VERDICT_LABEL[rel.verdict],
      verdict: rel.verdict,
      title: `${rel.days} 個交易日命中 ${rel.hits} 次，95% 區間 ${pct(rel.ciLow)}–${pct(rel.ciHigh)}；${usualWord(rel)}為 ${pct(rel.baselineHit)}${shared}`,
    };
  }
  if (badge && badge.hitRate !== null) {
    return { hit: pct(badge.hitRate), tag: '未驗證', verdict: null, title: `${badge.n} 則事件（同日事件未合併）` };
  }
  return { hit: '—', tag: null, verdict: null, title: '' };
}
