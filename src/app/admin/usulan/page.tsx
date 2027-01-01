'use client';

// ============================================================
// Usulan Santri (admin): tinjau usulan dari musyrif.
// Setuju -> santri masuk data resmi; Tolak -> alasan wajib.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { PageHeader, Empty, Tabs, Badge, Modal, Field, Spinner, KeyVal } from '@/components/ui';
import { useToast } from '@/components/Toast';
import { listAll, sortByField } from '@/lib/client/fs';
import { apiSend } from '@/lib/client/api';
import { fmtDateOnly } from '@/lib/jam';
import type { StudentProposal } from '@/lib/types';

export default function UsulanPage() {
  const toast = useToast();
  const [proposals, setProposals] = useState<(StudentProposal & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('menunggu');
  const [detail, setDetail] = useState<(StudentProposal & { id: string }) | null>(null);
  const [rejectOpen, setRejectOpen] = useState<(StudentProposal & { id: string }) | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const p = await listAll<StudentProposal & { id: string }>('student_proposals', 500);
      setProposals(sortByField(p, 'fullName', 'asc'));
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

  const menunggu = proposals.filter((p) => p.status === 'menunggu');
  const disetujui = proposals.filter((p) => p.status === 'disetujui');
  const ditolak = proposals.filter((p) => p.status === 'ditolak');
  const shown = tab === 'menunggu' ? menunggu : tab === 'disetujui' ? disetujui : ditolak;

  async function approve(p: StudentProposal & { id: string }) {
    setBusy(true);
    try {
      await apiSend(`/api/admin/usulan/${p.id}/review`, { action: 'approve' });
      toast.success(`Usulan "${p.fullName}" disetujui dan dimasukkan ke data santri resmi.`);
      setDetail(null);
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
      await apiSend(`/api/admin/usulan/${rejectOpen.id}/review`, { action: 'reject', reason: reason.trim() });
      toast.success('Usulan ditolak dan tersimpan sebagai riwayat.');
      setRejectOpen(null);
      setReason('');
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Usulan Santri" desc="Usulan penambahan santri dari musyrif menunggu persetujuan Anda" />

      <Tabs
        tabs={[
          { id: 'menunggu', label: 'Menunggu', count: menunggu.length },
          { id: 'disetujui', label: 'Disetujui', count: disetujui.length },
          { id: 'ditolak', label: 'Ditolak', count: ditolak.length }
        ]}
        active={tab}
        onChange={setTab}
      />

      {loading ? (
        <div className="loading-page"><Spinner /></div>
      ) : shown.length === 0 ? (
        <Empty title="Belum ada data" desc="Tidak ada usulan pada status ini." icon="file-plus" />
      ) : (
        <div className="list">
          {shown.map((p) => (
            <div key={p.id} className="list-row">
              <div className="list-row-head">
                <div>
                  <span className="list-row-title">{p.fullName}</span>
                  <span className="list-row-sub">
                    Kamar tujuan: {p.targetRoomName} • Pengusul: {p.proposedByName}
                  </span>
                  <span className="list-row-sub">
                    {p.nis ? `NIS ${p.nis} • ` : ''}
                    {p.formalClass || 'kelas formal -'} • {p.madrasahClass || 'kelas MD -'}
                  </span>
                  <span className="list-row-sub">Diusulkan: {fmtDateOnly(p.createdAt as never) || '-'}</span>
                  {p.rejectionReason ? <span className="list-row-sub">Alasan penolakan: {p.rejectionReason}</span> : null}
                </div>
                <Badge status={p.status} />
              </div>
              <div className="list-row-actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setDetail(p)}>Detail</button>
                {p.status === 'menunggu' ? (
                  <>
                    <button type="button" className="btn btn-success btn-sm" disabled={busy} onClick={() => approve(p)}>Setujui</button>
                    <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => { setRejectOpen(p); setReason(''); }}>Tolak</button>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(detail)} title="Detail Usulan Santri" onClose={() => setDetail(null)}>
        {detail ? (
          <>
            <KeyVal
              items={[
                { label: 'Nama santri', value: detail.fullName },
                { label: 'NIS', value: detail.nis || 'belum ada' },
                { label: 'Kelas formal', value: detail.formalClass || '-' },
                { label: 'Kelas madrasah diniyah', value: detail.madrasahClass || '-' },
                { label: 'Kamar tujuan', value: detail.targetRoomName },
                { label: 'Keterangan tambahan', value: detail.notes || '-' },
                { label: 'Pengusul', value: detail.proposedByName },
                { label: 'Status', value: <Badge status={detail.status} /> },
                ...(detail.reviewedByName ? [{ label: 'Ditinjau oleh', value: `${detail.reviewedByName}` }] : []),
                ...(detail.rejectionReason ? [{ label: 'Alasan penolakan', value: detail.rejectionReason }] : [])
              ]}
            />
            {detail.status === 'menunggu' ? (
              <div className="modal-foot">
                <button type="button" className="btn btn-danger" onClick={() => { setRejectOpen(detail); setReason(''); }} disabled={busy}>Tolak</button>
                <button type="button" className="btn btn-success" onClick={() => approve(detail)} disabled={busy}>Setujui & Masukkan ke Data Santri</button>
              </div>
            ) : null}
          </>
        ) : null}
      </Modal>

      <Modal open={Boolean(rejectOpen)} title={`Tolak Usulan - ${rejectOpen?.fullName || ''}`} onClose={() => setRejectOpen(null)}>
        <form onSubmit={reject} className="stack">
          <Field label="Alasan Penolakan" required hint="Usulan tetap tersimpan sebagai riwayat dengan alasan ini">
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} required />
          </Field>
          <div className="modal-foot">
            <button type="button" className="btn btn-ghost" onClick={() => setRejectOpen(null)} disabled={busy}>Batal</button>
            <button type="submit" className="btn btn-danger" disabled={busy}>{busy ? 'Memproses...' : 'Tolak Usulan'}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
