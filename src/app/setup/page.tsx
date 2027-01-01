'use client';

// ============================================================
// Setup awal: pembuatan 3 akun administrator (admin1-3) secara
// aman, dilindungi ADMIN_SETUP_TOKEN dan hanya bisa dilakukan
// satu kali dari browser.
// ============================================================

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiClientError, apiGet, apiSend } from '@/lib/client/api';
import { detailHintFor, guidanceFor, type SetupIssue } from '@/lib/setupGuidance';
import { Icon } from '@/components/Icon';
import { Alert, Field, Spinner } from '@/components/ui';

interface SetupStatus {
  configured: boolean;
  setupTokenSet: boolean;
  healthy?: boolean;
  firebase: {
    ok: boolean;
    projectId: boolean;
    clientEmail: boolean;
    privateKey: boolean;
  };
  issue: SetupIssue | null;
  done: boolean;
  adminCount: number;
}

interface AdminForm {
  email: string;
  password: string;
  fullName: string;
}

const EMPTY_ADMINS: AdminForm[] = [
  { email: '', password: '', fullName: '' },
  { email: '', password: '', fullName: '' },
  { email: '', password: '', fullName: '' }
];

function toIssue(err: unknown, fallbackCode = 'SERVER_ERROR'): SetupIssue {
  if (err instanceof ApiClientError) {
    return {
      code: err.code || fallbackCode,
      detail: typeof err.extra?.detail === 'string' ? err.extra.detail : '',
      message: err.message || 'Terjadi kesalahan pada server.'
    };
  }
  return {
    code: fallbackCode,
    message: err instanceof Error && err.message ? err.message : 'Terjadi kesalahan pada server.'
  };
}

function EnvRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <Icon name={ok ? 'check' : 'alert'} size={14} />
      <code>{label}</code>
      <span className="field-hint">{ok ? 'terisi' : 'belum diisi'}</span>
    </li>
  );
}

function IssuePanel({ issue }: { issue: SetupIssue }) {
  const g = guidanceFor(issue.code);
  const dHint = detailHintFor(issue.code, issue.detail);
  if (!g && !issue.detail) return null;
  return (
    <div className="card" style={{ boxShadow: 'none', marginBottom: 0 }}>
      <h3 style={{ marginBottom: 6 }}>{g?.title || 'Detail kesalahan'}</h3>
      {g ? (
        <p className="page-desc" style={{ marginBottom: 10 }}>
          {g.summary}
        </p>
      ) : null}
      {dHint ? (
        <p className="page-desc" style={{ marginBottom: 10 }}>
          {dHint}
        </p>
      ) : null}
      {g ? (
        <ol style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.9rem' }}>
          {g.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      ) : null}
      <p className="field-hint" style={{ marginTop: 10, wordBreak: 'break-word' }}>
        Kode: <code>{issue.code}</code>
        {issue.detail ? (
          <>
            {' · '}Detail: <code>{issue.detail}</code>
          </>
        ) : null}
        {g?.ownerAction ? ' · Perlu koreksi konfigurasi oleh pemilik proyek (Vercel/Firebase).' : ''}
      </p>
    </div>
  );
}

export default function SetupPage() {
  const router = useRouter();
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [token, setToken] = useState('');
  const [admins, setAdmins] = useState<AdminForm[]>(EMPTY_ADMINS);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<SetupIssue | null>(null);
  const [done, setDone] = useState(false);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const s = await apiGet<SetupStatus>('/api/setup');
      setStatus(s);
      setIssue(null);
    } catch (err) {
      setIssue(toIssue(err));
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const set = (i: number, k: keyof AdminForm, v: string) =>
    setAdmins((arr) => arr.map((a, idx) => (idx === i ? { ...a, [k]: v } : a)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setIssue(null);
    if (!token.trim()) {
      return setIssue({
        code: 'SETUP_TOKEN_INVALID',
        message: 'Token setup wajib diisi (nilai ADMIN_SETUP_TOKEN di Vercel).'
      });
    }
    for (let i = 0; i < 3; i++) {
      const a = admins[i];
      if (!a.fullName.trim() || !a.email.trim() || a.password.length < 8) {
        return setIssue({
          code: 'VALIDATION',
          message: `Data Admin ${i + 1} belum lengkap (kata sandi minimal 8 karakter).`
        });
      }
    }
    const emails = admins.map((a) => a.email.trim().toLowerCase());
    if (new Set(emails).size !== 3) {
      return setIssue({ code: 'VALIDATION', message: 'Email ketiga akun administrator harus berbeda.' });
    }

    setBusy(true);
    try {
      await apiSend('/api/setup', {
        token: token.trim(),
        admins: admins.map((a) => ({ email: a.email.trim(), password: a.password, fullName: a.fullName.trim() }))
      });
      setDone(true);
    } catch (err) {
      setIssue(toIssue(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-brand">
            <div className="auth-logo" style={{ background: 'linear-gradient(150deg,#16A34A,#15803D)' }}>
              <Icon name="check" size={30} />
            </div>
            <h1>Setup Berhasil</h1>
            <p>Tiga akun administrator telah dibuat dan siap digunakan.</p>
          </div>
          <Alert tone="success" title="Penting">
            Halaman setup sekarang terkunci dan tidak dapat dipakai lagi. Simpan kredensial administrator di tempat aman.
          </Alert>
          <button type="button" className="btn btn-primary btn-block" onClick={() => router.replace('/login')}>
            Lanjut ke Halaman Masuk
          </button>
        </div>
      </div>
    );
  }

  const activeIssue: SetupIssue | null = issue || status?.issue || null;

  return (
    <div className="auth-screen">
      <div className="auth-card" style={{ maxWidth: 520 }}>
        <div className="auth-brand">
          <div className="auth-logo">
            <Icon name="lock" size={30} />
          </div>
          <h1>Pengaturan Awal Administrator</h1>
          <p>Provisioning satu kali untuk 3 akun administrator</p>
        </div>

        {statusLoading && !status ? (
          <div className="stack" style={{ alignItems: 'center' }}>
            <Spinner size={24} />
            <p className="field-hint">Memeriksa konfigurasi server...</p>
          </div>
        ) : null}

        {activeIssue ? (
          <div className="stack">
            <Alert tone="error" title="Setup belum dapat dijalankan">
              {activeIssue.message || 'Terjadi kesalahan pada server.'}
            </Alert>
            <IssuePanel issue={activeIssue} />
            {status && !status.firebase.ok ? (
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.85rem' }}>
                <EnvRow label="FIREBASE_PROJECT_ID" ok={status.firebase.projectId} />
                <EnvRow label="FIREBASE_CLIENT_EMAIL" ok={status.firebase.clientEmail} />
                <EnvRow label="FIREBASE_PRIVATE_KEY" ok={status.firebase.privateKey} />
                <EnvRow label="ADMIN_SETUP_TOKEN" ok={status.setupTokenSet} />
              </ul>
            ) : null}
            <button type="button" className="btn btn-outline btn-block" onClick={() => void loadStatus()} disabled={statusLoading}>
              {statusLoading ? <Spinner size={16} /> : <Icon name="refresh" size={16} />} Muat Ulang Status
            </button>
          </div>
        ) : null}

        {!activeIssue && status && !status.setupTokenSet ? (
          <Alert tone="warn" title="ADMIN_SETUP_TOKEN belum diatur">
            Atur variabel <strong>ADMIN_SETUP_TOKEN</strong> di Vercel (Project Settings &gt; Environment Variables) dengan
            string acak yang panjang, lalu deploy ulang sebelum menjalankan setup.
          </Alert>
        ) : null}

        {!activeIssue && status?.configured && status.healthy && !status.done ? (
          <Alert tone="success" title="Server siap">
            Kredensial Firebase Admin valid dan database Firestore dapat diakses.
          </Alert>
        ) : null}

        {status?.done ? (
          <>
            <Alert tone="info" title="Setup sudah dilakukan">
              Akun administrator telah dibuat sebelumnya ({status.adminCount} akun). Halaman ini terkunci demi keamanan.
            </Alert>
            <Link href="/login" className="btn btn-primary btn-block">
              Lanjut ke Halaman Masuk
            </Link>
          </>
        ) : (
          <form onSubmit={submit} className="stack">
            <Field label="Token Setup (ADMIN_SETUP_TOKEN)" required>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Token rahasia dari environment variables"
                autoComplete="off"
              />
            </Field>
            {admins.map((a, i) => (
              <div key={i} className="card" style={{ boxShadow: 'none', marginBottom: 0 }}>
                <h3 style={{ marginBottom: 10 }}>Admin {i + 1}</h3>
                <div className="stack">
                  <Field label="Nama Lengkap" required>
                    <input
                      type="text"
                      value={a.fullName}
                      onChange={(e) => set(i, 'fullName', e.target.value)}
                      placeholder={`Nama admin ${i + 1}`}
                    />
                  </Field>
                  <Field label="Email" required>
                    <input
                      type="email"
                      inputMode="email"
                      value={a.email}
                      onChange={(e) => set(i, 'email', e.target.value)}
                      placeholder={`admin${i + 1}@pesantren.sch.id`}
                    />
                  </Field>
                  <Field label="Kata Sandi" required hint="Minimal 8 karakter - catat dengan aman">
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={a.password}
                      onChange={(e) => set(i, 'password', e.target.value)}
                    />
                  </Field>
                </div>
              </div>
            ))}
            <button
              type="submit"
              className="btn btn-primary btn-block btn-lg"
              disabled={busy || statusLoading || !status || !status.configured}
            >
              {busy ? <Spinner size={18} /> : <Icon name="lock" size={18} />} Buat Akun Administrator
            </button>
          </form>
        )}

        <div className="auth-links">
          <Link href="/login">Kembali ke Halaman Masuk</Link>
        </div>
      </div>
    </div>
  );
}
