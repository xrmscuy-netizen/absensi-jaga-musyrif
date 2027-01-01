// ============================================================
// POST /api/musyrif/check-out
// Syarat: sudah check-in, belum pernah check-out, GPS valid.
// Waktu check-out = waktu server; tidak boleh berulang.
// ============================================================

import { NextRequest } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adb } from '@/lib/server/firebaseAdmin';
import { ApiError, handle, ok, requireMusyrif, num } from '@/lib/server/api';
import { logActivity } from '@/lib/server/logs';
import { requireSettings } from '@/lib/server/settings';
import { haversineMeters, isValidCoord } from '@/lib/geo';
import { jakartaDateString, jakartaTimeString, addDaysStr, isScheduleActiveNow, evaluateCheckOut } from '@/lib/jam';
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
    if (accuracy > settings.gpsAccuracyMeters) {
      throw new ApiError(
        422,
        'LOW_ACCURACY',
        `Akurasi GPS terlalu rendah (±${Math.round(accuracy)} meter, maksimal ±${settings.gpsAccuracyMeters} meter).`,
        { accuracy, threshold: settings.gpsAccuracyMeters }
      );
    }

    const now = new Date();
    const today = jakartaDateString(now);
    const yesterday = addDaysStr(today, -1);

    // Cari catatan absensi aktif: sudah check-in, belum check-out
    const attSnap = await adb()
      .collection('attendance_records')
      .where('musyrifId', '==', musyrif.uid)
      .where('date', '>=', yesterday)
      .get();
    const records = attSnap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (Record<string, unknown> & { id: string })[];

    // Cari jadwal aktif saat ini untuk memprioritaskan catatan yang sesuai
    const schSnap = await adb()
      .collection('duty_schedules')
      .where('musyrifId', '==', musyrif.uid)
      .where('status', '==', 'aktif')
      .where('date', '>=', yesterday)
      .get();
    const schedules = schSnap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (DutySchedule & { id: string })[];
    const active = schedules.find((s) => isScheduleActiveNow(s, now)) || null;

    let record = records.find((r) => r.checkIn && !r.checkOut && r.deleted !== true && (!active || r.scheduleId === active.id));
    if (!record) {
      record = records.find((r) => r.checkIn && !r.checkOut && r.deleted !== true);
    }
    if (!record) {
      throw new ApiError(400, 'NO_CHECKIN', 'Tidak ada check-in yang sedang berjalan. Check-out hanya dapat dilakukan setelah check-in berhasil.');
    }

    // Validasi GPS terhadap radius
    const distance = haversineMeters(lat, lng, settings.latitude, settings.longitude);
    if (distance > settings.gpsRadiusMeters) {
      throw new ApiError(
        403,
        'OUT_OF_RADIUS',
        `Lokasi Anda ${distance} meter dari titik pesantren, melebihi radius yang diizinkan (${settings.gpsRadiusMeters} meter). Check-out ditolak.`,
        { distance, radius: settings.gpsRadiusMeters }
      );
    }

    // Perhitungan menit lebih awal terhadap jam selesai jadwal
    let earlyMinutes = 0;
    const schedule = schedules.find((s) => s.id === record!.scheduleId);
    if (schedule) {
      const ev = evaluateCheckOut(schedule, now);
      if (ev.ok) earlyMinutes = ev.earlyMinutes;
    }

    const checkOutData = {
      at: FieldValue.serverTimestamp(),
      timeStr: jakartaTimeString(now),
      dateStr: today,
      lat,
      lng,
      accuracy: Math.round(accuracy),
      distanceM: distance,
      earlyMinutes
    };

    await adb().collection('attendance_records').doc(record.id).update({
      checkOut: checkOutData,
      updatedAt: FieldValue.serverTimestamp()
    });

    await logActivity({
      type: 'absensi-musyrif',
      action: 'Check-out jaga',
      actor: musyrif,
      description: `Musyrif "${musyrif.name}" melakukan check-out pukul ${jakartaTimeString(now)}${
        earlyMinutes > 0 ? ` (${earlyMinutes} menit sebelum jadwal berakhir)` : ''
      }.`,
      targetId: record.id,
      detail: `Jarak dari titik pesantren: ${distance} m; akurasi: ±${Math.round(accuracy)} m`
    });

    return ok({ timeStr: jakartaTimeString(now), earlyMinutes, distanceM: distance });
  });
}
