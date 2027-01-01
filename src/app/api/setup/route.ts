// ============================================================
// POST /api/setup - Provisioning sekali-jalan 3 akun administrator
// Dilindungi ADMIN_SETUP_TOKEN (env) + terkunci setelah selesai.
// GET /api/setup - status ketersediaan setup.
// ============================================================

import { NextRequest } from 'next/server';
import { adb, aauth, adminConfigured } from '@/lib/server/firebaseAdmin';
import { fail, handle, ok, isEmail } from '@/lib/server/api';
import { getSettings, ensureSettingsBase } from '@/lib/server/settings';
import { logActivity } from '@/lib/server/logs';
import { FieldValue } from 'firebase-admin/firestore';

export async function GET() {
  return handle(async () => {
    const settings = await getSettings();
    const snap = await adb().collection('users').where('role', '==', 'admin').count().get();
    return ok({
      configured: Boolean(process.env.ADMIN_SETUP_TOKEN) && adminConfigured(),
      done: settings?.setupCompleted === true,
      adminCount: snap.data().count
    });
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const tokenEnv = process.env.ADMIN_SETUP_TOKEN || '';
    if (!tokenEnv) {
      return fail(400, 'SETUP_NOT_CONFIGURED', 'ADMIN_SETUP_TOKEN belum diatur di environment variables.');
    }
    const body = (await req.json().catch(() => ({}))) as { token?: string; admins?: { email?: string; password?: string; fullName?: string }[] };
    if (!body.token || body.token !== tokenEnv) {
      return fail(403, 'SETUP_TOKEN_INVALID', 'Token setup salah. Token harus sama dengan ADMIN_SETUP_TOKEN di Vercel.');
    }

    const settings = await ensureSettingsBase();
    if (settings.setupCompleted) {
      return fail(409, 'SETUP_DONE', 'Setup sudah pernah dilakukan. Halaman ini terkunci demi keamanan.');
    }

    const admins = body.admins || [];
    if (!Array.isArray(admins) || admins.length !== 3) {
      return fail(400, 'VALIDATION', 'Harus ada tepat 3 data administrator.');
    }
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const a = admins[i];
      const email = String(a.email || '').trim().toLowerCase();
      const password = String(a.password || '');
      const fullName = String(a.fullName || '').trim();
      if (!email || !isEmail(email)) return fail(400, 'VALIDATION', `Email Admin ${i + 1} tidak valid.`);
      if (!fullName) return fail(400, 'VALIDATION', `Nama lengkap Admin ${i + 1} wajib diisi.`);
      if (password.length < 8) return fail(400, 'VALIDATION', `Kata sandi Admin ${i + 1} minimal 8 karakter.`);
      if (seen.has(email)) return fail(400, 'VALIDATION', 'Email ketiga administrator harus berbeda.');
      seen.add(email);
    }

    const created: string[] = [];
    try {
      for (let i = 0; i < 3; i++) {
        const a = admins[i];
        const email = String(a.email).trim().toLowerCase();
        const user = await aauth().createUser({
          email,
          password: String(a.password),
          displayName: String(a.fullName).trim(),
          emailVerified: true
        });
        created.push(user.uid);
        await adb()
          .collection('users')
          .doc(user.uid)
          .set({
            email,
            displayName: String(a.fullName).trim(),
            role: 'admin',
            status: 'aktif',
            managedRoomIds: [],
            createdAt: FieldValue.serverTimestamp()
          });
      }
    } catch (e) {
      // Batalkan akun yang sempat dibuat agar setup bisa dicoba ulang bersih
      for (const uid of created) {
        await aauth().deleteUser(uid).catch(() => {});
        await adb().collection('users').doc(uid).delete().catch(() => {});
      }
      const code = (e as { code?: string })?.code || '';
      if (code === 'auth/email-already-exists') {
        return fail(409, 'EMAIL_EXISTS', 'Salah satu email sudah terdaftar di Firebase Authentication. Gunakan email lain.');
      }
      throw e;
    }

    await adb()
      .collection('app_settings')
      .doc('app')
      .set({ setupCompleted: true, updatedAt: FieldValue.serverTimestamp(), updatedByName: 'Sistem Setup' }, { merge: true });

    await logActivity({
      type: 'sistem',
      action: 'Inisialisasi sistem',
      actor: { uid: 'setup', name: 'Sistem Setup', role: 'sistem' },
      description: 'Provisioning 3 akun administrator (admin1, admin2, admin3) berhasil dilakukan.'
    });

    return ok({ created: 3 });
  });
}
