// ============================================================
// POST /api/musyrif/check-in
// Validasi: jadwal aktif, akurasi GPS, radius lokasi (waktu SERVER).
// Wajib satu catatan per jadwal; keterlambatan dihitung otomatis.
// ============================================================

import { NextRequest } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adb } from '@/lib/server/firebaseAdmin';
import { ApiError, handle, ok, requireMusyrif, num } from '@/lib/server/api';
import { logActivity } from '@/lib/server/logs';
import { requireSettings } from '@/lib/server/settings';
import { haversineMeters, isValidCoord } from '@/lib/geo';
import { jakartaDateString, jakartaTimeString, addDaysStr, isScheduleActiveNow } from '@/lib/jam';
import { evaluateCheckIn } from '@/lib/jam';
import type { DutySchedule } from '@/lib/types';

export async function POST(req: NextRequest) {
  return handle(async () => {
    const musyrif = await requireMusyrif(req);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const lat = num(body.lat);
    const lng = num(body.lng);
    const accuracy = num(body.accuracy);
    if (lat === undefined || lng === undefined || accuracy === undefined || !isValidCoord(lat, lng)) {
      throw new ApiError(400, 'GPS_MISSING', 'Gagal mendapatkan lokasi. Aktifkan GPS dan izin lokasi, lalu coba lagi.');
    }

    const settings = await requireSettings();
    if (typeof settings.latitude !== 'number' || typeof settings.longitude !== 'number') {
      throw new ApiError(400, 'GPS_NOT_SET', 'Titik lokasi pesantren belum diatur oleh administrator. Hubungi administrator.');
    }

    // 1) Akurasi lokasi perangkat
    if (accuracy > settings.gpsAccuracyMeters) {
      throw new ApiError(
        422,
        'LOW_ACCURACY',
        `Akurasi GPS terlalu rendah (±${Math.round(accuracy)} meter, maksimal ±${settings.gpsAccuracyMeters} meter). Cobalah di tempat terbuka dengan sinyal lebih baik.`,
        { accuracy, threshold: settings.gpsAccuracyMeters }
      );
    }

    // 2) Jadwal aktif (mendukung jadwal melewati tengah malam)
    const now = new Date();
    const today = jakartaDateString(now);
    const yesterday = addDaysStr(today, -1);
    const schSnap = await adb()
      .collection('duty_schedules')
      .where('musyrifId', '==', musyrif.uid)
      .where('status', '==', 'aktif')
      .where('date', '>=', yesterday)
      .get();
    const schedules = schSnap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (DutySchedule & { id: string })[];
    const active = schedules.find((s) => isScheduleActiveNow(s, now));
    if (!active) {
      throw new ApiError(
        400,
        'NO_SCHEDULE',
        'Tidak ada jadwal jaga yang sedang berlangsung saat ini. Check-in hanya dapat dilakukan sesuai jadwal yang ditetapkan administrator.'
      );
    }

    // 3) Cegah absensi ganda
    const dup = await adb().collection('attendance_records').where('scheduleId', '==', active.id).limit(1).get();
    if (!dup.empty) {
      const d = dup.docs[0].data() as Record<string, unknown>;
      throw new ApiError(409, 'DUPLICATE', 'Anda sudah melakukan check-in untuk jadwal ini.', {
        checkedInAt: d.checkIn ? (d.checkIn as Record<string, unknown>).timeStr : null
      });
    }

    // 4) Radius lokasi
    const distance = haversineMeters(lat, lng, settings.latitude, settings.longitude);
    if (distance > settings.gpsRadiusMeters) {
      throw new ApiError(
        403,
        'OUT_OF_RADIUS',
        `Lokasi Anda ${distance} meter dari titik pesantren, melebihi radius yang diizinkan (${settings.gpsRadiusMeters} meter). Check-in ditolak karena lokasi tidak sesuai.`,
        { distance, radius: settings.gpsRadiusMeters }
      );
    }

    // 5) Keterlambatan berdasarkan waktu server + toleransi jadwal
    const ev = evaluateCheckIn(active, now, active.toleranceMinutes ?? 0);
    if (!ev.ok) {
      throw new ApiError(400, ev.code, ev.message);
    }

    const checkInData = {
      at: FieldValue.serverTimestamp(),
      timeStr: jakartaTimeString(now),
      dateStr: today,
      lat,
      lng,
      accuracy: Math.round(accuracy),
      distanceM: distance,
      lateMinutes: ev.lateMinutes
    };

    const ref = adb().collection('attendance_records').doc();
    await ref.set({
      scheduleId: active.id,
      scheduleName: active.name,
      date: active.date,
      musyrifId: musyrif.uid,
      musyrifName: musyrif.name,
      scheduledStart: active.startTime,
      toleranceMinutes: active.toleranceMinutes ?? 0,
      checkIn: checkInData,
      checkOut: null,
      status: ev.status,
      lateMinutes: ev.lateMinutes,
      corrections: [],
      createdAt: FieldValue.serverTimestamp()
    });

    await logActivity({
      type: 'absensi-musyrif',
      action: 'Check-in jaga',
      actor: musyrif,
      description:
        ev.status === 'terlambat'
          ? `Musyrif "${musyrif.name}" check-in TERLAMBAT ${ev.lateMinutes} menit (toleransi ${active.toleranceMinutes} menit) untuk jadwal "${active.name}".`
          : `Musyrif "${musyrif.name}" check-in tepat waktu untuk jadwal "${active.name}".`,
      targetId: ref.id,
      detail: `Jarak dari titik pesantren: ${distance} m; akurasi: ±${Math.round(accuracy)} m`
    });

    return ok({
      status: ev.status,
      lateMinutes: ev.lateMinutes,
      timeStr: jakartaTimeString(now),
      distanceM: distance,
      scheduleName: active.name
    });
  });
}
