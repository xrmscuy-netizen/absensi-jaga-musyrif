// ============================================================
// Rekapitulasi kehadiran santri (dipakai client & server)
// ============================================================

import type { RoomAttendanceEntry, RoomAttendanceSummary } from './types';

export function summarizeEntries(entries: RoomAttendanceEntry[]): RoomAttendanceSummary {
  const summary: RoomAttendanceSummary = { hadir: 0, izin: 0, sakit: 0, tidakHadir: 0, total: entries.length };
  for (const e of entries) {
    if (e.status === 'hadir') summary.hadir++;
    else if (e.status === 'izin') summary.izin++;
    else if (e.status === 'sakit') summary.sakit++;
    else summary.tidakHadir++;
  }
  return summary;
}
