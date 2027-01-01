// ============================================================
// GET  /api/musyrif/absensi-kamar?roomId=... - daftar santri + catatan malam ini
// POST /api/musyrif/absensi-kamar - kirim/putar catatan absensi kamar
// Syarat: musyrif penanggung jawab kamar & SUDAH CHECK-IN hari ini.
// Satu catatan utama per kamar per tanggal; koreksi menyimpan revisi.
// ============================================================

import { NextRequest } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adb } from '@/lib/server/firebaseAdmin';
import { ApiError, handle, ok, requireMusyrif, str } from '@/lib/server/api';
import { logActivity, capList } from '@/lib/server/logs';
import { jakartaDateString, jakartaTimeString, addDaysStr } from '@/lib/jam';
import { summarizeEntries } from '@/lib/presence';
import type { RoomAttendance, RoomAttendanceEntry, PresenceStatus, DutySchedule, AttendanceRecord } from '@/lib/types';

const VALID: PresenceStatus[] = ['hadir', 'izin', 'sakit', 'tidak_hadir'];

async function managedRoom(uid: string, roomId: string) {
  const userSnap = await adb().collection('users').doc(uid).get();
  const roomIds = ((userSnap.data()?.managedRoomIds as string[]) || []).slice();
  if (!roomIds.includes(roomId)) {
    throw new ApiError(403, 'NOT_OWNER', 'Anda bukan penanggung jawab kamar ini.');
  }
  const roomSnap = await adb().collection('rooms').doc(roomId).get();
  if (!roomSnap.exists) throw new ApiError(404, 'NOT_FOUND', 'Kamar tidak ditemukan.');
  const room = roomSnap.data() as Record<string, unknown>;
  if (room.status !== 'aktif') throw new ApiError(400, 'VALIDATION', 'Kamar tidak aktif.');
  return { roomIds, room, roomId };
}

async function hasCheckinToday(uid: string): Promise<{ ok: boolean; recordId?: string }> {
  const now = new Date();
  const today = jakartaDateString(now);
  const yesterday = addDaysStr(today, -1);
  const attSnap = await adb()
    .collection('attendance_records')
    .where('musyrifId', '==', uid)
    .where('date', '>=', yesterday)
    .get();
  const records = attSnap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as (AttendanceRecord & { id: string })[];
  const valid = records.filter((r) => r.checkIn && r.deleted !== true);
  const todayRec = valid.find((r) => r.date === today);
  if (todayRec) return { ok: true, recordId: todayRec.id };
  // Jadwal lewat tengah malam: check-in kemarin masih berlaku malam ini
  const overnightRec = valid.find((r) => r.date === yesterday && r.checkOut === null);
  if (overnightRec) {
    const schSnap = await adb().collection('duty_schedules').doc(overnightRec.scheduleId).get();
    if (schSnap.exists) {
      const sch = schSnap.data() as DutySchedule;
      if (sch.crossesMidnight) return { ok: true, recordId: overnightRec.id };
    }
  }
  return { ok: false };
}

export async function GET(req: NextRequest) {
  return handle(async () => {
    const musyrif = await requireMusyrif(req);
    const roomId = new URL(req.url).searchParams.get('roomId') || '';
    if (!roomId) throw new ApiError(400, 'VALIDATION', 'Kamar belum dipilih.');
    const { room } = await managedRoom(musyrif.uid, roomId);

    const studentsSnap = await adb()
      .collection('students')
      .where('roomId', '==', roomId)
      .where('status', '==', 'aktif')
      .get();
    const students = studentsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as object) }))
      .sort((a, b) => String((a as Record<string, unknown>).fullName).localeCompare(String((b as Record<string, unknown>).fullName)));

    const today = jakartaDateString();
    const raSnap = await adb().collection('room_attendance').doc(`${roomId}_${today}`).get();
    const record = raSnap.exists ? ({ id: raSnap.id, ...(raSnap.data() as object) } as RoomAttendance) : null;
    const checkin = await hasCheckinToday(musyrif.uid);

    return ok({
      room: { id: roomId, name: room.name },
      students,
      record,
      canSubmit: checkin.ok,
      checkinRecordId: checkin.recordId || null
    });
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const musyrif = await requireMusyrif(req);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const roomId = str(body.roomId, 60);
    if (!roomId) throw new ApiError(400, 'VALIDATION', 'Kamar belum dipilih.');
    const { room } = await managedRoom(musyrif.uid, roomId);
    const roomName = String(room.name);

    // Wajib check-in terlebih dahulu
    const checkin = await hasCheckinToday(musyrif.uid);
    if (!checkin.ok) {
      throw new ApiError(
        403,
        'CHECKIN_REQUIRED',
        'Absensi kamar hanya dapat dikirim setelah Anda berhasil melakukan check-in jaga.'
      );
    }

    const entriesIn = body.entries;
    if (!Array.isArray(entriesIn) || entriesIn.length === 0) {
      throw new ApiError(400, 'VALIDATION', 'Data absensi santri belum diisi.');
    }

    // Validasi santri milik kamar ini & status & keterangan wajib utk Izin/Sakit/Tidak Hadir
    const studentsSnap = await adb().collection('students').where('roomId', '==', roomId).where('status', '==', 'aktif').get();
    const roomStudents = new Map(studentsSnap.docs.map((d) => [d.id, d.data() as Record<string, unknown>]));
    const seen = new Set<string>();
    const entries: RoomAttendanceEntry[] = [];
    for (const e of entriesIn as Record<string, unknown>[]) {
      const sid = String(e.studentId || '');
      const st = String(e.status || '');
      if (!roomStudents.has(sid)) {
        throw new ApiError(400, 'VALIDATION', 'Terdapat santri yang tidak terdaftar di kamar ini.');
      }
      if (seen.has(sid)) continue;
      seen.add(sid);
      if (!VALID.includes(st as PresenceStatus)) {
        throw new ApiError(400, 'VALIDATION', 'Status kehadiran tidak valid.');
      }
      const note = str(e.note, 300);
      const stu = roomStudents.get(sid)!;
      if (st !== 'hadir' && !note) {
        throw new ApiError(400, 'VALIDATION', `Keterangan wajib diisi untuk "${String(stu.fullName)}" (status ${st === 'izin' ? 'Izin' : st === 'sakit' ? 'Sakit' : 'Tidak Hadir'}).`);
      }
      entries.push({
        studentId: sid,
        nis: String(stu.nis || ''),
        name: String(stu.fullName),
        status: st as PresenceStatus,
        note: st === 'hadir' ? '' : note
      });
    }

    const now = new Date();
    const today = jakartaDateString(now);
    const docId = `${roomId}_${today}`;
    const ref = adb().collection('room_attendance').doc(docId);
    const existingSnap = await ref.get();
    const summary = summarizeEntries(entries);

    if (existingSnap.exists) {
      // Koreksi musyrif: perbarui catatan utama + simpan revisi
      const prev = existingSnap.data() as RoomAttendance;
      const revision = {
        at: FieldValue.serverTimestamp(),
        atStr: jakartaDateTimeStr(),
        byUid: musyrif.uid,
        byName: musyrif.name,
        reason: str(body.reason, 300) || 'Koreksi oleh musyrif penanggung jawab',
        before: { entries: prev.entries, summary: prev.summary }
      };
      await ref.update({
        entries,
        summary,
        revisions: capList([revision, ...((prev.revisions as unknown[]) || [])], 10),
        updatedAt: FieldValue.serverTimestamp(),
        updatedByName: musyrif.name
      });
      await logActivity({
        type: 'absensi-kamar',
        action: 'Revisi absensi kamar oleh musyrif',
        actor: musyrif,
        description: `Absensi kamar "${roomName}" tanggal ${today} diperbarui oleh musyrif penanggung jawab.`,
        targetId: docId
      });
      return ok({ summary, revised: true, date: today });
    }

    await ref.set({
      roomId,
      roomName,
      date: today,
      musyrifId: musyrif.uid,
      musyrifName: musyrif.name,
      checkInRecordId: checkin.recordId || '',
      entries,
      summary,
      revisions: [],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      updatedByName: musyrif.name,
      submittedTimeStr: jakartaTimeString(now)
    });

    await logActivity({
      type: 'absensi-kamar',
      action: 'Pengiriman absensi kamar',
      actor: musyrif,
      description: `Absensi kamar "${roomName}" tanggal ${today} dikirim: ${summary.hadir} hadir, ${summary.izin} izin, ${summary.sakit} sakit, ${summary.tidakHadir} tidak hadir.`,
      targetId: docId
    });

    return ok({ summary, revised: false, date: today });
  });
}

function jakartaDateTimeStr(): string {
  const d = new Date();
  return `${jakartaDateString(d)} ${jakartaTimeString(d)}`;
}
