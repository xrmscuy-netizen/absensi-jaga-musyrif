'use client';

// ============================================================
// Pengaturan Aplikasi (khusus admin): identitas, GPS, toleransi,
// notifikasi, tampilan, keamanan. Riwayat perubahan tersimpan.
// ============================================================

import React, { useEffect, useState } from 'react';
import { PageHeader, Field, Spinner, Alert, KeyVal } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { apiSend } from '@/lib/client/api';
import { getLocation } from '@/lib/client/hooks';

export default function PengaturanPage() {
  const toast = useToast();
  const { settings, refresh } = useAuth();
  const [form, setForm] = useState({
    appName: '',
    pesantrenName: '',
    pesantrenAddress: '',
    latitude: '',
    longitude: '',
    gpsRadiusMeters: '',
    gpsAccuracyMeters: '',
    defaultToleranceMinutes: '',
    scheduleChangeNotices: true,
    defaultTheme: 'system' as 'light' | 'dark' | 'system'
  });
  const [changeNote, setChangeNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsInfo, setGpsInfo] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setForm({
        appName: settings.appName || 'Absensi Jaga Musyrif',
        pesantrenName: settings.pesantrenName || '',
        pesantrenAddress: settings.pesantrenAddress || '',
        latitude: settings.latitude !== undefined ? String(settings.latitude) : '',
        longitude: settings.longitude !== undefined ? String(settings.longitude) : '',
        gpsRadiusMeters: String(settings.gpsRadiusMeters ?? 150),
        gpsAccuracyMeters: String(settings.gpsAccuracyMeters ?? 50),
        defaultToleranceMinutes: String(settings.defaultToleranceMinutes ?? 5),
        scheduleChangeNotices: settings.scheduleChangeNotices !== false,
        defaultTheme: settings.defaultTheme || 'system'
      });
      setLoading(false);
    }
  }, [settings]);

  const locationSet = form.latitude !== '' && form.longitude !== '';

  async function useDeviceLocation() {
    setGpsBusy(true);
    setGpsInfo(null);
    try {
      const pos = await getLocation();
      setForm((f) => ({ ...f, latitude: pos.lat.toFixed(7), longitude: pos.lng.toFixed(7) }));
      setGpsInfo(`Koordinat diperoleh (akurasi ±${Math.round(pos.accuracy)} m). Pastikan perangkat berada di titik pusat pesantren saat mengambil lokasi.`);
    } catch (e) {
      setGpsInfo((e as Error).message);
    } finally {
      setGpsBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiSend('/api/admin/pengaturan', {
        appName: form.appName,
        pesantrenName: form.pesantrenName,
        pesantrenAddress: form.pesantrenAddress,
        latitude: locationSet ? Number(form.latitude) : undefined,
        longitude: locationSet ? Number(form.longitude) : undefined,
        gpsRadiusMeters: Number(form.gpsRadiusMeters),
        gpsAccuracyMeters: Number(form.gpsAccuracyMeters),
        defaultToleranceMinutes: Number(form.defaultToleranceMinutes),
        scheduleChangeNotices: form.scheduleChangeNotices,
        defaultTheme: form.defaultTheme,
        changeNote: changeNote.trim()
      }, 'PUT');
      toast.success('Pengaturan tersimpan. Riwayat perubahan dicatat.');
      setChangeNote('');
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="loading-page"><Spinner /></div>;

  return (
    <>
      <PageHeader title="Pengaturan" desc="Konfigurasi aplikasi - hanya dapat diubah administrator" />

      {!locationSet ? (
        <Alert tone="warn" title="Titik koordinat lokasi pesantren belum diatur">
          Absensi check-in/check-out musyrif membutuhkan titik ini. Berada di pusat pesantren lalu tekan
          &quot;Gunakan Lokasi Perangkat&quot;, atau isi manual dari Google Maps (klik kanan titik &gt; salin koordinat).
        </Alert>
      ) : null}

      <form onSubmit={save} className="stack">
        <div className="card">
          <div className="card-title"><h2><Icon name="settings" size={18} /> Identitas Aplikasi & Pesantren</h2></div>
          <div className="form-grid">
            <Field label="Nama Aplikasi" required>
              <input type="text" value={form.appName} onChange={(e) => setForm({ ...form, appName: e.target.value })} />
            </Field>
            <Field label="Nama Pesantren">
              <input type="text" value={form.pesantrenName} onChange={(e) => setForm({ ...form, pesantrenName: e.target.value })} />
            </Field>
          </div>
          <Field label="Alamat Pesantren" className="mt-8">
            <textarea value={form.pesantrenAddress} onChange={(e) => setForm({ ...form, pesantrenAddress: e.target.value })} />
          </Field>
          <div className="form-grid mt-8">
            <Field label="Zona Waktu">
              <input type="text" value="Asia/Jakarta (WIB, UTC+7)" disabled />
            </Field>
          </div>
        </div>

        <div className="card">
          <div className="card-title"><h2><Icon name="gps" size={18} /> Lokasi & Absensi GPS</h2></div>
          <div className="form-grid">
            <Field label="Garis Lintang (Latitude)" required>
              <input type="number" step="0.0000001" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="Contoh: -6.2000000" />
            </Field>
            <Field label="Garis Bujur (Longitude)" required>
              <input type="number" step="0.0000001" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="Contoh: 106.8166666" />
            </Field>
          </div>
          <button type="button" className="btn btn-outline mt-8" onClick={useDeviceLocation} disabled={gpsBusy}>
            {gpsBusy ? <Spinner size={16} /> : <Icon name="gps" size={17} />} Gunakan Lokasi Perangkat
          </button>
          {gpsInfo ? <p className="muted small mt-8">{gpsInfo}</p> : null}
          <div className="form-grid mt-16">
            <Field label="Radius GPS yang Diperbolehkan (meter)" required hint="Check-in ditolak bila jarak melebihi radius ini">
              <input type="number" min={10} max={5000} value={form.gpsRadiusMeters} onChange={(e) => setForm({ ...form, gpsRadiusMeters: e.target.value })} />
            </Field>
            <Field label="Batas Akurasi GPS (meter)" required hint="Check-in ditolak bila akurasi perangkat lebih rendah dari nilai ini">
              <input type="number" min={5} max={500} value={form.gpsAccuracyMeters} onChange={(e) => setForm({ ...form, gpsAccuracyMeters: e.target.value })} />
            </Field>
          </div>
          {locationSet ? (
            <p className="muted small mt-8">
              Titik aktif: {Number(form.latitude).toFixed(6)}, {Number(form.longitude).toFixed(6)} • radius {form.gpsRadiusMeters} m
            </p>
          ) : null}
        </div>

        <div className="card">
          <div className="card-title"><h2><Icon name="clock" size={18} /> Toleransi & Notifikasi</h2></div>
          <div className="form-grid">
            <Field label="Toleransi Keterlambatan Default (menit)" required hint="Jadwal tanpa toleransi khusus memakai nilai ini">
              <input type="number" min={0} max={180} value={form.defaultToleranceMinutes} onChange={(e) => setForm({ ...form, defaultToleranceMinutes: e.target.value })} />
            </Field>
            <Field label="Tema Tampilan Default">
              <select value={form.defaultTheme} onChange={(e) => setForm({ ...form, defaultTheme: e.target.value as 'light' | 'dark' | 'system' })}>
                <option value="system">Mengikuti Sistem</option>
                <option value="light">Terang (Light)</option>
                <option value="dark">Gelap (Dark)</option>
              </select>
            </Field>
          </div>
          <label className="field mt-8" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <input
              type="checkbox"
              checked={form.scheduleChangeNotices}
              onChange={(e) => setForm({ ...form, scheduleChangeNotices: e.target.checked })}
              style={{ width: 20, height: 20 }}
            />
            <span className="field-label" style={{ margin: 0 }}>Tampilkan pemberitahuan perubahan jadwal kepada musyrif</span>
          </label>
        </div>

        <div className="card">
          <div className="card-title"><h2><Icon name="lock" size={18} /> Keamanan</h2></div>
          <KeyVal
            items={[
              { label: 'Autentikasi', value: 'Firebase Authentication (email & kata sandi)' },
              { label: 'Kontrol akses', value: 'Role-based + validasi ulang di backend setiap operasi' },
              { label: 'Waktu absensi', value: 'Waktu server (zona Asia/Jakarta) - jam perangkat tidak dipakai' },
              { label: 'Pencegahan absensi ganda', value: 'Aktif (satu catatan check-in per jadwal)' },
              { label: 'Koreksi absensi', value: 'Wajib mencantumkan alasan (tercatat)' },
              { label: 'Catatan aktivitas', value: 'Aktif untuk operasi penting' },
              { label: 'Status setup', value: settings?.setupCompleted ? 'Selesai (terkunci)' : 'Belum dilakukan' }
            ]}
          />
          <p className="muted small mt-8">
            Catatan: GPS browser tidak dapat menjamin lokasi sepenuhnya bebas manipulasi. Oleh karena itu sistem mencatat
            koordinat, akurasi, dan jarak setiap absensi, serta menyediakan koreksi administrator ber-alasan sebagai
            validasi tambahan.
          </p>
        </div>

        <div className="card">
          <Field label="Catatan Perubahan (opsional)" hint="Tersimpan pada riwayat perubahan pengaturan">
            <input type="text" value={changeNote} onChange={(e) => setChangeNote(e.target.value)} placeholder="Contoh: radius diperbesar karena pemindahan pos jaga" />
          </Field>
          <div className="modal-foot">
            <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
              {busy ? <Spinner size={18} /> : <Icon name="check" size={18} />} Simpan Pengaturan
            </button>
          </div>
        </div>
      </form>

      {settings?.history?.length ? (
        <div className="card">
          <div className="card-title"><h2><Icon name="history" size={18} /> Riwayat Perubahan Pengaturan</h2></div>
          <ul className="history-list">
            {settings.history.map((h, i) => (
              <li key={i} className="history-item">
                <div className="history-head">
                  <strong style={{ fontSize: '0.85rem' }}>{h.byName}</strong>
                  <span className="history-meta">{h.atStr || '-'}</span>
                </div>
                {h.note ? <p className="small">Catatan: {h.note}</p> : null}
                {h.changes ? (
                  <ul className="history-diffs">
                    {Object.entries(h.changes).map(([k, v]) => (
                      <li key={k}>
                        <strong>{k}</strong>: {JSON.stringify(v.before)} → {JSON.stringify(v.after)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
