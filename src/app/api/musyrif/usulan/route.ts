// ============================================================
// POST /api/musyrif/usulan - Usulan penambahan santri baru
// Status awal: menunggu; hanya admin yang dapat menyetujui.
// ============================================================

import { NextRequest } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adb } from '@/lib/server/firebaseAdmin';
import { ApiError, handle, ok, requireMusyrif, requireStr, str } from '@/lib/server/api';
import { logActivity } from '@/lib/server/logs';

export async function POST(req: NextRequest) {
  return handle(async () => {
    const musyrif = await requireMusyrif(req);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const fullName = requireStr(body.fullName, 'Nama santri', 120);
    const nis = str(body.nis, 30);
    const formalClass = str(body.formalClass, 60);
    const madrasahClass = str(body.madrasahClass, 60);
    const targetRoomId = requireStr(body.targetRoomId, 'Kamar tujuan', 60);
    const notes = str(body.notes, 300);

    // Kamar tujuan harus kamar yang menjadi tanggung jawab musyrif
    const userSnap = await adb().collection('users').doc(musyrif.uid).get();
    const roomIds = ((userSnap.data()?.managedRoomIds as string[]) || []).slice();
    if (!roomIds.includes(targetRoomId)) {
      throw new ApiError(403, 'NOT_OWNER', 'Kamar tujuan harus kamar yang menjadi tanggung jawab Anda.');
    }
    const roomSnap = await adb().collection('rooms').doc(targetRoomId).get();
    if (!roomSnap.exists || (roomSnap.data() as Record<string, unknown>).status !== 'aktif') {
      throw new ApiError(400, 'VALIDATION', 'Kamar tujuan tidak ditemukan / tidak aktif.');
    }
    const roomName = String((roomSnap.data() as Record<string, unknown>).name);

    const ref = await adb().collection('student_proposals').add({
      proposedBy: musyrif.uid,
      proposedByName: musyrif.name,
      fullName,
      nis,
      formalClass,
      madrasahClass,
      targetRoomId,
      targetRoomName: roomName,
      notes,
      status: 'menunggu',
      createdAt: FieldValue.serverTimestamp()
    });

    await logActivity({
      type: 'usulan',
      action: 'Usulan penambahan santri',
      actor: musyrif,
      description: `Musyrif "${musyrif.name}" mengusulkan santri baru "${fullName}" untuk kamar "${roomName}".`,
      targetId: ref.id
    });

    return ok({ id: ref.id });
  });
}
