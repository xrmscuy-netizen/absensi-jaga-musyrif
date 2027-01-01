// ============================================================
// POST /api/admin/absensi/[id]/koreksi
// Koreksi absensi check-in/check-out musyrif. ALASAN WAJIB.
// action: edit-waktu | hapus-catatan
// ============================================================

import { NextRequest } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adb } from '@/lib/server/firebaseAdmin';
import { ApiError, handle, ok, requireAdmin, requireStr, str } from '@/lib/server/api';
import { logActivity, capCorrections } from '@/lib/server/logs';
import { evaluateCheckIn, jakartaDateTimeString } from '@/lib/jam';

function parseJakartaDateTime(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s)) return null;
  // Konversi wall-time Jakarta (UTC+7) ke epoch
  const [dPart, tPart] = s.split(' ');
  const [y, m, d] = dPart.split('-').map((x) => parseInt(x, 10));
  const [hh, mm] = tPart.split(':').map((x) => parseInt(x, 10));
  const epoch = Date.UTC(y, m - 1, d, hh, mm) - 7 * 3600000;
  return new Date(epoch);
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  return handle(async () => {
    const admin = await requireAdmin(req);
    const { id } = params;
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = str(body.action, 30);
    const reason = requireStr(body.reason, 'Alasan koreksi', 400);

    const ref = adb().collection('attendance_records').doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw new ApiError(404, 'NOT_FOUND', 'Catatan absensi tidak ditemukan.');
    const rec = snap.data() as Record<string, unknown>;
    const musyrifName = String(rec.musyrifName || '');

    if (rec.deleted === true) {
      throw new ApiError(400, 'VALIDATION', 'Catatan ini sudah dihapus sebelumnya.');
    }

    // Muat jadwal terkait untuk perhitungan ulang status/keterlambatan
    let schedule: Record<string, unknown> | null = null;
    const schSnap = await adb().collection('duty_schedules').doc(String(rec.scheduleId || '')).get();
    if (schSnap.exists) schedule = schSnap.data() as Record<string, unknown>;

    if (action === 'hapus-catatan') {
      const corrections = capCorrections([
        {
          at: FieldValue.serverTimestamp(),
          atStr: jakartaDateTimeString(),
          byUid: admin.uid,
          byName: admin.name,
          reason,
          summary: 'Catatan absensi dihapus oleh administrator (diproses sebagai koreksi; data disimpan sebagai riwayat).'
        },
        ...((rec.corrections as unknown[]) || [])
      ]);
      await ref.update({ deleted: true, corrections, updatedAt: FieldValue.serverTimestamp() });
      await logActivity({
        type: 'absensi-musyrif',
        action: 'Penghapusan catatan absensi',
        actor: admin,
        description: `Catatan absensi musyrif "${musyrifName}" tanggal ${String(rec.date)} dihapus dengan alasan: ${reason}`,
        targetId: id
      });
      return ok();
    }

    if (action === 'edit-waktu') {
      const checkInStr = str(body.checkInTime, 20); // "YYYY-MM-DD HH:mm"
      const checkOutStr = str(body.checkOutTime, 20);
      const clearCheckOut = body.clearCheckOut === true;
      if (!checkInStr && !checkOutStr && !clearCheckOut) {
        throw new ApiError(400, 'VALIDATION', 'Isi minimal satu waktu yang dikoreksi.');
      }

      const changes: string[] = [];
      const update: Record<string, unknown> = { corrections: [] as unknown[], updatedAt: FieldValue.serverTimestamp() };

      if (checkInStr) {
        const dt = parseJakartaDateTime(checkInStr);
        if (!dt) throw new ApiError(400, 'VALIDATION', 'Format waktu check-in tidak valid.');
        let lateMinutes = 0;
        let status = rec.status;
        if (schedule) {
          const tol = Number(schedule.toleranceMinutes ?? 5);
          const ev = evaluateCheckIn(schedule as { date: string; startTime: string; endTime: string }, dt, tol);
          if (ev.ok) {
            lateMinutes = ev.lateMinutes;
            status = ev.status;
          }
        }
        const prevCheckIn = rec.checkIn as Record<string, unknown> | null | undefined;
        update.checkIn = {
          ...(prevCheckIn || {}),
          at: Timestamp.fromDate(dt),
          timeStr: checkInStr.split(' ')[1],
          dateStr: checkInStr.split(' ')[0],
          lat: prevCheckIn?.lat ?? null,
          lng: prevCheckIn?.lng ?? null,
          accuracy: prevCheckIn?.accuracy ?? null,
          distanceM: prevCheckIn?.distanceM ?? null,
          lateMinutes,
          manual: true
        };
        update.status = status;
        update.lateMinutes = lateMinutes;
        changes.push(`Check-in diubah menjadi ${jakartaDateTimeString(dt)} (sebelumnya ${prevCheckIn ? String(prevCheckIn.timeStr || '-') : 'kosong'}; status: ${String(status)})`);
      }

      if (clearCheckOut) {
        const prevCheckOut = rec.checkOut as Record<string, unknown> | null | undefined;
        changes.push(`Check-out dikosongkan (sebelumnya ${prevCheckOut ? String(prevCheckOut.timeStr || '-') : 'sudah kosong'})`);
        update.checkOut = null;
      } else if (checkOutStr) {
        const dtOut = parseJakartaDateTime(checkOutStr);
        if (!dtOut) throw new ApiError(400, 'VALIDATION', 'Format waktu check-out tidak valid.');
        const prevCheckOut = rec.checkOut as Record<string, unknown> | null | undefined;
        update.checkOut = {
          ...(prevCheckOut || {}),
          at: Timestamp.fromDate(dtOut),
          timeStr: checkOutStr.split(' ')[1],
          dateStr: checkOutStr.split(' ')[0],
          lat: prevCheckOut?.lat ?? null,
          lng: prevCheckOut?.lng ?? null,
          accuracy: prevCheckOut?.accuracy ?? null,
          distanceM: prevCheckOut?.distanceM ?? null,
          manual: true
        };
        changes.push(`Check-out diubah menjadi ${jakartaDateTimeString(dtOut)} (sebelumnya ${prevCheckOut ? String(prevCheckOut.timeStr || '-') : 'kosong'})`);
      }

      const corrections = capCorrections([
        {
          at: FieldValue.serverTimestamp(),
          atStr: jakartaDateTimeString(),
          byUid: admin.uid,
          byName: admin.name,
          reason,
          summary: changes.join(' | ')
        },
        ...((rec.corrections as unknown[]) || [])
      ]);
      update.corrections = corrections;

      await ref.update(update);
      await logActivity({
        type: 'absensi-musyrif',
        action: 'Koreksi absensi musyrif',
        actor: admin,
        description: `Absensi musyrif "${musyrifName}" tanggal ${String(rec.date)} dikoreksi. ${changes.join('; ')}. Alasan: ${reason}`,
        targetId: id
      });
      return ok();
    }

    throw new ApiError(400, 'VALIDATION', 'Aksi tidak dikenal.');
  });
}
