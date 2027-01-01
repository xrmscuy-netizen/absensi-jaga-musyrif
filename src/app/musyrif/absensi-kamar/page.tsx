'use client';

// ============================================================
// Absensi Kamar (musyrif): isi kehadiran santri kamar tanggung
// jawab. AKTIF hanya setelah check-in berhasil (dicek server).
// Satu catatan utama per kamar per tanggal; koreksi = revisi.
// ============================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Badge, Spinner, Alert, Modal, Field, Confirm } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { AttendanceEditor, summarize } from '@/components/AttendanceEditor';
import { apiGet, apiSend } from '@/lib/client/api';
import { useAuth } from '@/context/AuthContext';
import type { RoomAttendance, RoomAttendanceEntry, Student } from '@/lib/types';

interface RoomData {
  room: { id: string; name: string };
  students: (Student & { id: string })[];
  record: (RoomAttendance & { id: string }) | null;
  canSubmit: boolean;
  checkinRecordId: string | null;
}

interface StateLite {
  canCheckIn: boolean;
  attendance: { checkIn?: unknown } | null;
  rooms: { id: string; name: string; submitted: boolean }[];
}

export default function AbsensiKamarPage() {
  const toast = useToast();
  const { profile } = useAuth();
  const [state, setState] = useState<StateLite | null>(null);
  const [roomId, setRoomId] = useState('');
  const [data, setData] = useState<RoomData | null>(null);
  const [entries, setEntries] = useState<Record<string, RoomAttendanceEntry>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [koreksiOpen, setKoreksiOpen] = useState(false);
  const [koreksiReason, setKoreksiReason] = useState('');

  const rooms = profile?.managedRoomIds || [];

  const loadState = useCallback(async () => {
    try {
      const s = await apiGet<StateLite>('/api/musyrif/state');
      setState(s);
      if (!roomId && s.rooms.length > 0) setRoomId(s.rooms[0].id);
    } catch (e) {
      toast.error((e as Error).message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  const loadData = useCallback(async (rid: string) => {
    setLoading(true);
    try {
      const d = await apiGet<RoomData>(`/api/musyrif/absensi-kamar?roomId=${encodeURIComponent(rid)}`);
      setData(d);
      const map: Record<string, RoomAttendanceEntry> = {};
      for (const s of d.students) {
        const cur = d.record?.entries.find((e) => e.studentId === s.id);
        map[s.id] = cur ? { ...cur } : { studentId: s.id, nis: s.nis, name: s.fullName, status: 'hadir', note: '' };
      }
      setEntries(map);
    } catch (e) {
      setData(null);
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (roomId) void loadData(roomId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  const list = useMemo(() => Object.values(entries), [entries]);
  const summary = summarize(list);
  const alreadySubmitted = Boolean(data?.record);
  const checkedInNow = state?.attendance?.checkIn ? true : false;
  const canFill = Boolean(data?.canSubmit) && (checkedInNow || alreadySubmitted);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!data || !roomId) return;
    const needNote = list.filter((x) => x.status !== 'hadir' && !(x.note || '').trim());
    if (needNote.length) {
      toast.error(`Keterangan wajib diisi untuk: ${needNote.slice(0, 3).map((n) => n.name).join(', ')}${needNote.length > 3 ? ' dan lainnya' : ''}`);
      return;
    }
    setBusy(true);
    try {
      const res = await apiSend<{ summary: { hadir: number; izin: number; sakit: number; tidakHadir: number }; revised: boolean }>(
        '/api/musyrif/absensi-kamar',
        { roomId, entries: list, reason: koreksiReason.trim() || undefined }
      );
      toast.success(
        res.revised
          ? `Revisi absensi kamar tersimpan (${res.summary.hadir} hadir, ${res.summary.izin} izin, ${res.summary.sakit} sakit, ${res.summary.tidakHadir} tidak hadir).`
          : `Absensi kamar berhasil dikirim (${res.summary.hadir} hadir, ${res.summary.izin} izin, ${res.summary.sakit} sakit, ${res.summary.tidakHadir} tidak hadir).`
      );
      setKoreksiOpen(false);
      setKoreksiReason('');
      setConfirmOpen(false);
      await Promise.all([loadData(roomId), loadState()]);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (rooms.length === 0 && !loading) {
    return (
      <>
        <PageHeader title="Absensi Kamar" desc="Catat kehadiran santri kamar tanggung jawab Anda" />
        <Empty title="Belum ada kamar tanggung jawab" desc="Anda belum ditetapkan sebagai penanggung jawab kamar. Hubungi administrator." icon="door" />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Absensi Kamar"
        desc="Absensi malam santri - setiap kamar satu catatan per tanggal"
        actions={
          rooms.length > 1 ? (
            <select value={roomId} onChange={(e) => setRoomId(e.target.value)} style={{ minWidth: 160 }}>
              {rooms.map((rid) => (
                <option key={rid} value={rid}>
                  {(state?.rooms || []).find((r) => r.id === rid)?.name || rid}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      {!checkedInNow && !alreadySubmitted ? (
        <Alert tone="warn" title="Check-in diperlukan terlebih dahulu">
          Fitur absensi kamar hanya dapat digunakan setelah Anda berhasil melakukan check-in jaga. Menu ini tetap terlihat
          namun dinonaktifkan sampai check-in berhasil.
        </Alert>
      ) : null}

      {loading ? (
        <div className="loading-page"><Spinner /></div>
      ) : !data ? (
        <Empty title="Gagal memuat data" desc="Periksa koneksi lalu muat ulang halaman." />
      ) : (
        <div className="card">
          <div className="card-title">
            <h2>{data.room.name}</h2>
            <div className="row">
              {alreadySubmitted ? <Badge status="aktif" text="Terkirim - Bisa Direvisi" /> : <Badge status="menunggu" text="Belum Dikirim" />}
            </div>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); setConfirmOpen(true); }} className="stack">
            <fieldset disabled={!canFill || busy} style={{ border: 'none' }}>
              <AttendanceEditor students={data.students} entries={entries} onChange={setEntries} disabled={!canFill || busy} />
              {alreadySubmitted ? (
                <Field label="Alasan Revisi" hint="Wajib bila mengubah absensi yang sudah terkirim; revisi tersimpan dalam riwayat">
                  <input
                    type="text"
                    value={koreksiReason}
                    onChange={(e) => setKoreksiReason(e.target.value)}
                    placeholder="Contoh: santri X tadi izin pulang kampung"
                    disabled={!canFill || busy}
                  />
                </Field>
              ) : null}
              <div className="row mt-16">
                <button type="button" className="btn btn-outline" onClick={() => setKoreksiOpen(true)} disabled={!canFill || busy}>
                  Rekap Sementara
                </button>
                <button type="submit" className="btn btn-primary btn-lg" disabled={!canFill || busy}>
                  {busy ? <Spinner size={18} /> : <Icon name="check" size={18} />} {alreadySubmitted ? 'Kirim Revisi Absensi' : 'Kirim Absensi'}
                </button>
              </div>
            </fieldset>
            {!canFill && !alreadySubmitted ? <p className="muted small">Formulir aktif setelah check-in berhasil.</p> : null}
          </form>

          {data.record ? (
            <div className="mt-16">
              <p className="muted small">
                Terakhir dikirim: {data.record.musyrifName} • telah direvisi {data.record.revisions?.length || 0}x • rekap saat ini: {data.record.summary.hadir} hadir, {data.record.summary.izin} izin, {data.record.summary.sakit} sakit, {data.record.summary.tidakHadir} tidak hadir
              </p>
            </div>
          ) : null}
        </div>
      )}

      <Modal open={koreksiOpen} title="Rekap Sementara" onClose={() => setKoreksiOpen(false)}>
        <div className="summary-bar" style={{ marginTop: 0 }}>
          <span className="sum sum-hadir">Hadir {summary.hadir}</span>
          <span className="sum sum-izin">Izin {summary.izin}</span>
          <span className="sum sum-sakit">Sakit {summary.sakit}</span>
          <span className="sum sum-alpa">Tidak Hadir {summary.tidakHadir}</span>
          <span className="sum-total">Total {summary.total}</span>
        </div>
        <p className="muted small mt-8">Periksa kembali sebelum mengirim. Santri berstatus Izin/Sakit/Tidak Hadir wajib memiliki keterangan.</p>
        <div className="modal-foot">
          <button type="button" className="btn btn-primary" onClick={() => setKoreksiOpen(false)}>Lanjut Mengisi</button>
        </div>
      </Modal>

      <Confirm
        open={confirmOpen}
        title={alreadySubmitted ? 'Kirim Revisi Absensi?' : 'Kirim Absensi Kamar?'}
        message={`Rekap: ${summary.hadir} hadir, ${summary.izin} izin, ${summary.sakit} sakit, ${summary.tidakHadir} tidak hadir dari ${summary.total} santri.${
          alreadySubmitted ? ' Revisi akan menyimpan riwayat catatan sebelumnya.' : ' Setelah dikirim, perubahan tersimpan sebagai revisi dengan alasan.'
        }`}
        confirmLabel={alreadySubmitted ? 'Kirim Revisi' : 'Kirim Absensi'}
        busy={busy}
        onConfirm={() => void submit({ preventDefault: () => {} } as React.FormEvent)}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
