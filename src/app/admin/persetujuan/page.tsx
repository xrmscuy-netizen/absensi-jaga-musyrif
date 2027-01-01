'use client';

// ============================================================
// Persetujuan Pendaftaran Musyrif
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Tabs, Badge, Modal, Field, Alert, Spinner, KeyVal } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { listAll, sortByField } from '@/lib/client/fs';
import { apiSend } from '@/lib/client/api';
import { fmtDateOnly } from '@/lib/jam';
import type { MusyrifProfile } from '@/lib/types';

export default function PersetujuanPage() {
  const toast = useToast();
  const [profiles, setProfiles] = useState<(MusyrifProfile & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('menunggu');
  const [rejectOpen, setRejectOpen] = useState<(MusyrifProfile & { id: string }) | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<(MusyrifProfile & { id: string }) | null>(null);

  async function load() {
    setLoading(true);
    try {
      const p = await listAll<MusyrifProfile & { id: string }>('musyrif_profiles', 500);
      setProfiles(sortByField(p, 'fullName', 'asc'));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const menunggu = profiles.filter((p) => p.status === 'menunggu');
  const ditolak = profiles.filter((p) => p.status === 'ditolak');
  const riwayat = profiles.filter((p) => p.status === 'aktif');
  const shown = tab === 'menunggu' ? menunggu : tab === 'ditolak' ? ditolak : riwayat;

  async function approve(p: MusyrifProfile & { id: string }) {
    setBusy(true);
    try {
      await apiSend(`/api/admin/persetujuan/${p.id}`, { action: 'approve' });
      toast.success(`Pendaftaran "${p.fullName}" disetujui.`);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reject(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectOpen) return;
    setBusy(true);
    try {
      await apiSend(`/api/admin/persetujuan/${rejectOpen.id}`, { action: 'reject', reason: rejectReason.trim() });
      toast.success('Pendaftaran ditolak.');
      setRejectOpen(null);
      setRejectReason('');
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Persetujuan Pendaftaran" desc="Periksa dan setujui pendaftaran akun musyrif" />

      <Tabs
        tabs={[
          { id: 'menunggu', label: 'Menunggu', count: menunggu.length },
          { id: 'ditolak', label: 'Ditolak', count: ditolak.length },
          { id: 'riwayat', label: 'Disetujui', count: riwayat.length }
        ]}
        active={tab}
        onChange={setTab}
      />

      {loading ? (
        <div className="loading-page"><Spinner /></div>
      ) : shown.length === 0 ? (
        <Empty
          title="Belum ada data"
          desc={tab === 'menunggu' ? 'Tidak ada pendaftaran yang menunggu persetujuan.' : tab === 'ditolak' ? 'Tidak ada pendaftaran yang ditolak.' : 'Belum ada pendaftaran yang disetujui.'}
          icon="user-check"
        />
      ) : (
        <div className="list">
          {shown.map((p) => (
            <div key={p.id} className="list-row">
              <div className="list-row-head">
                <div>
                  <span className="list-row-title">{p.fullName}</span>
                  <span className="list-row-sub">{p.email} • {p.phone || 'telepon -'}</span>
                  <span className="list-row-sub">Terdaftar: {fmtDateOnly(p.registeredAt as never) || '-'}</span>
                  {p.rejectionReason ? <span className="list-row-sub">Keterangan penolakan: {p.rejectionReason}</span> : null}
                </div>
                <Badge status={p.status} />
              </div>
              <div className="list-row-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(p)}>Lihat Detail</button>
                {p.status === 'menunggu' || p.status === 'ditolak' ? (
                  <>
                    <button type="button" className="btn btn-success btn-sm" disabled={busy} onClick={() => approve(p)}>Setujui</button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busy}
                      onClick={() => {
                        setRejectOpen(p);
                        setRejectReason(p.rejectionReason || '');
                      }}
                    >
                      Tolak
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(rejectOpen)} title={`Tolak Pendaftaran - ${rejectOpen?.fullName || ''}`} onClose={() => setRejectOpen(null)}>
        <form onSubmit={reject} className="stack">
          <Alert tone="info" title="Keterangan administrator">
            Keterangan ini akan ditampilkan kepada pendaftar bersama status penolakan (jika diisi).
          </Alert>
          <Field label="Keterangan" hint="Opsional, namun sangat disarankan">
            <textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Contoh: data belum lengkap, silakan daftar ulang dengan foto identitas" />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setRejectOpen(null)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-danger" disabled={busy}>{busy ? 'Memproses...' : 'Tolak Pendaftaran'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} title="Detail Pendaftar" onClose={() => setDetail(null)}>
        {detail ? (
          <KeyVal
            items={[
              { label: 'Nama lengkap', value: detail.fullName },
              { label: 'Email', value: detail.email },
              { label: 'Nomor telepon', value: detail.phone || '-' },
              { label: 'Jenis kelamin', value: detail.gender === 'L' ? 'Laki-laki' : detail.gender === 'P' ? 'Perempuan' : '-' },
              { label: 'Alamat / keterangan', value: detail.address || '-' },
              { label: 'Status', value: <Badge status={detail.status} /> },
              { label: 'Tanggal pendaftaran', value: fmtDateOnly(detail.registeredAt as never) || '-' }
            ]}
          />
        ) : null}
      </Modal>
    </>
  );
}
