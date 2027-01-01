// ============================================================
// PATCH /api/musyrif/profil - Musyrif memperbarui kontak pribadi
// (nomor telepon & alamat). Data lain diubah oleh administrator.
// ============================================================

import { NextRequest } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adb } from '@/lib/server/firebaseAdmin';
import { handle, ok, requireMusyrif, str } from '@/lib/server/api';
import { logActivity } from '@/lib/server/logs';

export async function PATCH(req: NextRequest) {
  return handle(async () => {
    const musyrif = await requireMusyrif(req);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const phone = str(body.phone, 30);
    const address = str(body.address, 500);
    if (!phone) {
      return Response.json({ ok: false, code: 'VALIDATION', message: 'Nomor telepon wajib diisi.' }, { status: 400 });
    }
    await adb().collection('musyrif_profiles').doc(musyrif.uid).update({
      phone,
      address,
      updatedAt: FieldValue.serverTimestamp()
    });
    await logActivity({
      type: 'musyrif',
      action: 'Perubahan profil musyrif',
      actor: musyrif,
      description: `Musyrif "${musyrif.name}" memperbarui kontak pribadi.`,
      targetId: musyrif.uid
    });
    return ok();
  });
}
