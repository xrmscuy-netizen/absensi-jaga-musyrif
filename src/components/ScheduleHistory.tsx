// ============================================================
// Penampil riwayat perubahan jadwal jaga (dipakai admin & musyrif)
// ============================================================

'use client';

import React from 'react';
import type { ScheduleHistoryEntry, DutyScheduleSnapshot } from '@/lib/types';
import { fmtDate } from '@/lib/jam';
import { Badge } from './ui';

function snapshotDiff(prev?: Partial<DutyScheduleSnapshot>, after?: Partial<DutyScheduleSnapshot>): string[] {
  const labels: Record<string, string> = {
    name: 'Nama',
    date: 'Tanggal',
    startTime: 'Jam mulai',
    endTime: 'Jam selesai',
    musyrifId: 'Musyrif',
    musyrifName: 'Musyrif',
    toleranceMinutes: 'Toleransi (menit)',
    status: 'Status',
    notes: 'Catatan'
  };
  const changes: string[] = [];
  for (const k of Object.keys(labels)) {
    const b = prev?.[k as keyof DutyScheduleSnapshot];
    const a = after?.[k as keyof DutyScheduleSnapshot];
    const bs = typeof b === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b) ? fmtDate(b) : String(b ?? '-');
    const as = typeof a === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a) ? fmtDate(a) : String(a ?? '-');
    if (k === 'musyrifId') continue;
    if (String(b ?? '') !== String(a ?? '')) {
      changes.push(`${labels[k]}: ${bs} → ${as}`);
    }
  }
  return changes;
}

export function ScheduleHistoryList({ history }: { history: ScheduleHistoryEntry[] }) {
  if (!history || history.length === 0) {
    return <p className="muted small">Belum ada riwayat perubahan.</p>;
  }
  return (
    <ul className="history-list">
      {history.map((h, i) => {
        const diffs = snapshotDiff(h.previous, h.after);
        return (
          <li key={i} className="history-item">
            <div className="history-head">
              <Badge status={h.action?.includes('Dibatalkan') ? 'dibatalkan' : 'aktif'} text={h.action || 'Perubahan'} />
              <span className="history-meta">
                {h.atStr || (h.at ? fmtDate(String(h.at.seconds ?? '')) : '')} • oleh {h.byName}
              </span>
            </div>
            {diffs.length > 0 ? (
              <ul className="history-diffs">
                {diffs.map((d, j) => (
                  <li key={j}>{d}</li>
                ))}
              </ul>
            ) : null}
            {h.reason ? <p className="history-reason">Keterangan: {h.reason}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}
