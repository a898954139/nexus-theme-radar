import React from 'react';
import { DeviceType } from '../../types';

interface StatusBarProps {
  device: DeviceType;
  generatedAt?: string;
  sourceStatusOk: boolean;
  onGoSources: () => void;
  counts?: { total: number; online: number } | null;
}

function formatDate(value?: string) {
  const date = value ? new Date(value) : new Date(0);
  if (!value || Number.isNaN(date.getTime())) return { date: '—', time: '—', next: '—' };
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  const next = new Date(date.getTime());
  next.setHours(next.getHours() + 1, 0, 0, 0);
  return {
    date: `${year}-${month}-${day}`,
    time: `${hour}:${minute}`,
    next: `${String(next.getHours()).padStart(2, '0')}:00`
  };
}

/** Theme radar rebuilds hourly at :17; older than this means the Mac job is behind, not a weekend. */
const NEWS_STALE_HOURS = 2;

/** Sat/Sun in Taipei: TWSE/TPEX are closed, so prices and 法人 data stay at Friday's close. */
export function isTaipeiWeekend(now: Date = new Date()): boolean {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', weekday: 'short' }).format(now);
  return day === 'Sat' || day === 'Sun';
}

export function staleHours(value: string | undefined, now: number = Date.now()): number | null {
  const at = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(at)) return null;
  const hours = Math.floor((now - at) / 3_600_000);
  return hours >= NEWS_STALE_HOURS ? hours : null;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  device,
  generatedAt,
  sourceStatusOk,
  onGoSources,
  counts
}) => {
  const formatted = formatDate(generatedAt);
  const lagHours = staleHours(generatedAt);
  const weekend = isTaipeiWeekend();
  return (
    <div className={`status-bar ${device === 'mobile' ? 'status-bar-mobile' : ''}`}>
      <span>更新時間 <strong className={lagHours !== null ? 'status-down' : undefined}>{formatted.date} {formatted.time}</strong>
        {lagHours !== null ? <span className="status-detail"> 新聞已延遲 {lagHours} 小時</span> : null}</span>
      {weekend ? <span title="台股週末休市：股價、三大法人、當沖資料停在週五收盤；新聞與題材照常每小時更新">週末休市 <span className="status-detail">台股資料停在週五</span></span> : null}
      <button type="button" onClick={onGoSources}>
        來源狀態 <strong className={sourceStatusOk ? 'status-up' : 'status-down'}>{sourceStatusOk ? '正常' : '異常'}</strong>
        <span className="status-detail">詳情 →</span>
      </button>
      {/* Sits before the last child so the existing margin-left:auto rule keeps
          pushing the update time to the right edge. */}
      {counts ? (
        <span className="status-visitors">
          線上 <strong>{counts.online.toLocaleString()}</strong>
          <span className="status-visitors-total">總瀏覽 <strong>{counts.total.toLocaleString()}</strong></span>
        </span>
      ) : null}
      <span>預計下次更新 <strong>{formatted.next}</strong></span>
    </div>
  );
};
