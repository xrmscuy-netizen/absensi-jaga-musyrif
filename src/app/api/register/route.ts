// ============================================================
// POST /api/register - Pendaftaran mandiri musyrif (status menunggu)
// Token ID diverifikasi server; akun Auth dibuat di klien sehingga
// kata sandi tidak pernah dikirim ke API ini.
// ============================================================

import { NextRequest } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adb, aauth } from '@/lib/server/firebaseAdmin';
import { fail, handle, ok, requireStr, str, getCaller } from '@/lib/server/api';
import { logActivity } from '@/lib/server/logs';

export async function POST(req: NextRequest) {
  return handle(async () => {
    const caller = await getCaller(req);
    if (!caller) return fail(401, 'UNAUTHENTICATED', 'Sesi tidak valid. Silakan coba daftar lagi.');

    const existing = await adb().collection('users').doc(caller.uid).get();
    if (existing.exists) {
      return fail(409, 'ALREADY_REGISTERED', 'Akun ini sudah memiliki data pendaftaran.');
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const fullName = requireStr(body.fullName, 'Nama lengkap', 120);
    const phone = requireStr(body.phone, 'Nomor telepon', 30);
    const gender = str(body.gender, 1);
    const address = str(body.address, 500);

    const profileData = {
      userId: caller.uid,
      email: caller.email,
      fullName,
      phone,
      gender: gender === 'L' || gender === 'P' ? gender : '',
      address,
      status: 'menunggu' as const,
      managedRoomIds: [],
      registeredAt: FieldValue.serverTimestamp()
    };

    const userData = {
      email: caller.email,
      displayName: fullName,
      role: 'musyrif' as const,
      status: 'menunggu' as const,
      managedRoomIds: [],
      createdAt: FieldValue.serverTimestamp()
    };

    const batch = adb().batch();
    batch.set(adb().collection('users').doc(caller.uid), userData);
    batch.set(adb().collection('musyrif_profiles').doc(caller.uid), profileData);
    await batch.commit();

    // Pastikan akun Auth aktif (bisa login untuk melihat status pendaftaran)
    await aauth().updateUser(caller.uid, { disabled: false, displayName: fullName }).catch(() => {});

    await logActivity({
      type: 'pendaftaran',
      action: 'Pendaftaran musyrif baru',
      actor: { uid: caller.uid, name: fullName, role: 'musyrif' },
      description: `${fullName} (${caller.email}) mendaftar sebagai musyrif dan menunggu persetujuan.`,
      targetId: caller.uid
    });

    return ok({ status: 'menunggu' });
  });
}
