// ============================================================
// GET /api/musyrif/state - Ringkasan status musyrif berdasarkan
// waktu SERVER: jadwal aktif, status check-in/out, absensi kamar.
// ============================================================

import { NextRequest } from 'next/server';
import { adb } from '@/lib/server/firebaseAdmin';
import { handle, ok, requireMusyrif } from '@/lib/server/api';
import { getSettings } from '@/lib/server/settings';
import {
  jakartaDateString,
  jakartaTimeString,
  addDaysStr,
  isScheduleActiveNow,
  minutesRelativeTo,
  scheduleWindow,
  minutesOfDayJakarta
} from '@/lib/jam';
import type { DutySchedule, AttendanceRecord, RoomAttendance } from '@/lib/types';

export async function GET(req: NextRequest) {
  return handle(async () => {
    const musyrif = await requireMusyrif(req);
    const now = new Date();
    const today = jakartaDateString(now);
    const yesterday = addDaysStr(today, -1);
    const settings = await getSettings();

    // Jadwal aktif milik musyrif untuk kemarin & hari ini (mencakup jadwal lewat tengah malam)
    const schSnap = await adb()
      .collection('duty_schedules')
      .where('musyrifId', '==', musyrif.uid)
      .where('status', '==', 'aktif')
      .where('date', '>=', yesterday)
      .get();
    const schedules = schSnap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (DutySchedule & { id: string })[];
    schedules.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

    const activeSchedule = schedules.find((s) => isScheduleActiveNow(s, now)) || null;

    // Jadwal berikutnya: yang belum mulai hari ini, atau tanggal mendatang terdekat
    const todayUpcoming = schedules
      .filter((s) => s.date === today && minutesRelativeTo(s.date, now) < scheduleWindow(s).startAbs)
      .sort((a, b) => scheduleWindow(a).startAbs - scheduleWindow(b).startAbs);
    const future = schedules.filter((s) => s.date > today);
    const nextSchedule = activeSchedule || todayUpcoming[0] || future[0] || null;

    // Catatan absensi terkait jadwal kemarin/hari ini
    const attSnap = await adb()
      .collection('attendance_records')
      .where('musyrifId', '==', musyrif.uid)
      .where('date', '>=', yesterday)
      .get();
    const records = attSnap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (AttendanceRecord & { id: string })[];
    const currentRecord = activeSchedule
      ? records.find((r) => r.scheduleId === activeSchedule.id) || null
      : records.find((r) => r.date === today) || null;

    const lateMinutesNow = activeSchedule
      ? Math.max(0, minutesRelativeTo(activeSchedule.date, now) - scheduleWindow(activeSchedule).startAbs)
      : null;

    // Kamar tanggung jawab + status absensi kamar malam ini
    const userSnap = await adb().collection('users').doc(musyrif.uid).get();
    const roomIds = ((userSnap.data()?.managedRoomIds as string[]) || []).slice();
    const rooms: { id: string; name: string; submitted: boolean; summary: RoomAttendance['summary'] | null }[] = [];
    for (const rid of roomIds) {
      const rs = await adb().collection('rooms').doc(rid).get();
      if (!rs.exists) continue;
      const rd = rs.data() as Record<string, unknown>;
      if (rd.status !== 'aktif') continue;
      const raSnap = await adb().collection('room_attendance').doc(`${rid}_${today}`).get();
      if (raSnap.exists) {
        const ra = raSnap.data() as RoomAttendance;
        rooms.push({ id: rid, name: String(rd.name), submitted: true, summary: ra.summary });
      } else {
        rooms.push({ id: rid, name: String(rd.name), submitted: false, summary: null });
      }
    }
    rooms.sort((a, b) => a.name.localeCompare(b.name));

    const canCheckIn = Boolean(activeSchedule) && activeSchedule?.status === 'aktif' && !currentRecord?.checkIn;
    const canCheckOut = Boolean(activeSchedule) && Boolean(currentRecord?.checkIn) && !currentRecord?.checkOut;

    let checkinBlockReason: string | null = null;
    if (!activeSchedule) checkinBlockReason = 'Tidak ada jadwal jaga yang sedang berlangsung saat ini.';
    else if (currentRecord?.checkIn) checkinBlockReason = 'Anda sudah melakukan check-in untuk jadwal ini.';

    return ok({
      serverTime: now.toISOString(),
      jakarta: { date: today, time: jakartaTimeString(now) },
      settings: {
        locationSet: typeof settings?.latitude === 'number' && typeof settings?.longitude === 'number',
        radius: settings?.gpsRadiusMeters ?? 150,
        accuracyThreshold: settings?.gpsAccuracyMeters ?? 50,
        pesantrenName: settings?.pesantrenName ?? ''
      },
      activeSchedule,
      nextSchedule,
      attendance: currentRecord,
      lateMinutesNow,
      rooms,
      canCheckIn,
      canCheckOut,
      checkinBlockReason,
      serverDate: today,
      minutesNow: minutesOfDayJakarta(now)
    });
  });
}
