// ============================================================
// Utilitas waktu zona Asia/Jakarta (UTC+7, tanpa DST) - aman untuk
// client maupun server. Waktu resmi absensi SELALU dari server.
// ============================================================

export const TZ_OFFSET_HOURS = 7; // Asia/Jakarta = UTC+7 (tetap, tanpa waktu musim panas)

export interface JakartaParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function jakartaParts(d: Date | number = new Date()): JakartaParts {
  const t = (typeof d === 'number' ? d : d.getTime()) + TZ_OFFSET_HOURS * 3600000;
  const j = new Date(t);
  return {
    year: j.getUTCFullYear(),
    month: j.getUTCMonth() + 1,
    day: j.getUTCDate(),
    hour: j.getUTCHours(),
    minute: j.getUTCMinutes(),
    second: j.getUTCSeconds()
  };
}

/** "YYYY-MM-DD" menurut waktu Jakarta */
export function jakartaDateString(d?: Date | number): string {
  const p = jakartaParts(d);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/** "HH:mm" menurut waktu Jakarta */
export function jakartaTimeString(d?: Date | number): string {
  const p = jakartaParts(d);
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** "YYYY-MM-DD HH:mm" menurut waktu Jakarta */
export function jakartaDateTimeString(d?: Date | number): string {
  return `${jakartaDateString(d)} ${jakartaTimeString(d)}`;
}

/** Menit sejak tengah malam menurut waktu Jakarta */
export function minutesOfDayJakarta(d?: Date | number): number {
  const p = jakartaParts(d);
  return p.hour * 60 + p.minute;
}

export function hhmmToMinutes(s: string): number {
  if (!/^\d{1,2}:\d{2}$/.test(s.trim())) return NaN;
  const [h, m] = s.trim().split(':').map((x) => parseInt(x, 10));
  if (h > 23 || m > 59) return NaN;
  return h * 60 + m;
}

export function minutesToHHMM(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

function parseDateStr(s: string): number {
  const [y, m, d] = s.split('-').map((x) => parseInt(x, 10));
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function addDaysStr(dateStr: string, delta: number): string {
  const dt = new Date(parseDateStr(dateStr) + delta * 86400000);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function isValidDateStr(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map((x) => parseInt(x, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// ---------------- Jendela jadwal jaga ----------------

export interface ScheduleWindow {
  /** menit sejak tengah malam TANGGAL JADWAL */
  startAbs: number;
  /** menit sejak tengah malam TANGGAL JADWAL (bisa > 1440 bila melewati tengah malam) */
  endAbs: number;
  crossesMidnight: boolean;
}

export function scheduleWindow(sch: { date: string; startTime: string; endTime: string }): ScheduleWindow {
  const start = hhmmToMinutes(sch.startTime);
  const end = hhmmToMinutes(sch.endTime);
  const crosses = end <= start;
  return { startAbs: start, endAbs: end + (crosses ? 1440 : 0), crossesMidnight: crosses };
}

/** Menit sejak tengah malam tanggal jadwal untuk suatu instan waktu (diperhitungkan lewat tengah malam). */
export function minutesRelativeTo(scheduleDate: string, d: Date | number): number {
  const nowStr = jakartaDateString(d);
  const diffDays = Math.round((parseDateStr(nowStr) - parseDateStr(scheduleDate)) / 86400000);
  return minutesOfDayJakarta(d) + diffDays * 1440;
}

export type CheckEvaluation =
  | { ok: false; code: 'TOO_EARLY' | 'ENDED'; message: string }
  | { ok: true; code: 'OK'; lateMinutes: number; status: 'tepat_waktu' | 'terlambat' };

/** Evaluasi kelayakan check-in berdasarkan waktu server. */
export function evaluateCheckIn(
  sch: { date: string; startTime: string; endTime: string },
  now: Date,
  toleranceMinutes: number,
  earlyGraceMinutes = 60
): CheckEvaluation {
  const w = scheduleWindow(sch);
  const nowAbs = minutesRelativeTo(sch.date, now);
  if (nowAbs < w.startAbs - earlyGraceMinutes) {
    return {
      ok: false,
      code: 'TOO_EARLY',
      message: `Jadwal jaga belum dimulai. Check-in dapat dilakukan maksimal ${earlyGraceMinutes} menit sebelum jam ${sch.startTime}.`
    };
  }
  if (nowAbs >= w.endAbs) {
    return { ok: false, code: 'ENDED', message: `Jadwal jaga sudah berakhir (selesai pukul ${sch.endTime}).` };
  }
  const lateMinutes = Math.max(0, nowAbs - w.startAbs);
  const status = lateMinutes > toleranceMinutes ? 'terlambat' : 'tepat_waktu';
  return { ok: true, code: 'OK', lateMinutes, status };
}

export type CheckOutEvaluation =
  | { ok: false; code: 'NOT_STARTED' | 'ENDED'; message: string }
  | { ok: true; code: 'OK'; earlyMinutes: number };

export function evaluateCheckOut(
  sch: { date: string; startTime: string; endTime: string },
  now: Date
): CheckOutEvaluation {
  const w = scheduleWindow(sch);
  const nowAbs = minutesRelativeTo(sch.date, now);
  if (nowAbs < w.startAbs) {
    return { ok: false, code: 'NOT_STARTED', message: 'Jadwal jaga belum dimulai.' };
  }
  if (nowAbs >= w.endAbs + 720) {
    return { ok: false, code: 'ENDED', message: 'Jadwal jaga sudah berakhir terlalu lama. Hubungi administrator.' };
  }
  const earlyMinutes = Math.max(0, w.endAbs - nowAbs);
  return { ok: true, code: 'OK', earlyMinutes };
}

/** Apakah instan waktu berada di dalam jendela jadwal (dengan batas bawah toleransi muncul lebih awal). */
export function isScheduleActiveNow(sch: { date: string; startTime: string; endTime: string }, now: Date, earlyGraceMinutes = 60): boolean {
  const w = scheduleWindow(sch);
  const nowAbs = minutesRelativeTo(sch.date, now);
  return nowAbs >= w.startAbs - earlyGraceMinutes && nowAbs < w.endAbs;
}

// ---------------- Format tampilan ----------------

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function fmtDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
  const [y, m, d] = dateStr.split('-').map((x) => parseInt(x, 10));
  return `${d} ${BULAN[m - 1]} ${y}`;
}

export function fmtDateTime(ts: FSTimestampLike | Date | null | undefined): string {
  if (!ts) return '-';
  const d = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!d) return '-';
  return `${fmtDate(jakartaDateString(d))} ${jakartaTimeString(d)}`;
}

export function fmtDateOnly(ts: FSTimestampLike | Date | null | undefined): string {
  if (!ts) return '';
  const d = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!d) return '';
  return fmtDate(jakartaDateString(d));
}

export interface FSTimestampLike {
  toDate(): Date;
}

/** Durasi antara check-in dan check-out dalam jam & menit */
export function fmtDuration(from: Date, to: Date): string {
  let mins = Math.round((to.getTime() - from.getTime()) / 60000);
  if (mins < 0) mins = 0;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} jam ${m} menit` : `${m} menit`;
}

/** Format timestamp Firestore → "DD Mon HH:mm" Jakarta */
export function fmtTimeOfTs(ts: { toDate(): Date } | Date | null | undefined): string {
  if (!ts) return '';
  const d = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!d) return '';
  const p = jakartaParts(d);
  return `${p.day} ${BULAN[p.month - 1]} ${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** Format timestamp Firestore → "DD Mon YYYY HH:mm" Jakarta */
export function fmtFullOfTs(ts: { toDate(): Date } | Date | null | undefined): string {
  if (!ts) return '';
  const d = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!d) return '';
  const p = jakartaParts(d);
  return `${p.day} ${BULAN[p.month - 1]} ${p.year} ${pad2(p.hour)}:${pad2(p.minute)}`;
}
