'use client';

// ============================================================
// Detail Musyrif: profil, kamar tanggung jawab, riwayat absensi
// ============================================================

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { getFirebase } from '@/lib/firebase';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { PageHeader, KeyVal, Badge, Empty, Spinner, LoadingPage } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { fetchOne, listAll } from '@/lib/client/fs';
import { fmtDateOnly, fmtFullOfTs } from '@/lib/jam';
import type { MusyrifProfile, Room, AttendanceRecord } from '@/lib/types';

export default function MusyrifDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [profile, setProfile] = useState<(MusyrifProfile & { id: string }) | null>(null);
  const [rooms, setRooms] = useState<(Room & { id: string })[]>([]);
  const [records, setRecords] = useState<(AttendanceRecord & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const p = await fetchOne<MusyrifProfile & { id: string }>('musyrif_profiles', id);
        setProfile(p);
        const [r, recs] = await Promise.all([
          listAll<Room & { id: string }>('rooms', 300),
          getDocs(query(collection(getFirebase().db, 'attendance_records'), where('musyrifId', '==', id), limit(50)))
        ]);
        setRooms(r);
        setRecords(
          recs.docs
            .map((d) => ({ id: d.id, ...(d.data() as object) }))
            .filter((x) => (x as AttendanceRecord).deleted !== true)
            .sort((a, b) => String((b as AttendanceRecord).date).localeCompare(String((a as AttendanceRecord).date))) as (AttendanceRecord & { id: string })[]
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) return <LoadingPage />;
  if (!profile) return <Empty title="Data tidak ditemukan" desc="Musyrif mungkin telah dihapus." icon="users" />;

  const roomName = (rid: string) => rooms.find((r) => r.id === rid)?.name || '?';

  return (
    <>
      <PageHeader
        title={profile.fullName}
        desc={`Detail akun dan aktivitas musyrif`}
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => router.push('/admin/musyrif')}>
            Kembali
          </button>
        }
      />

      <div className="grid-2">
        <div className="card">
          <div className="card-title"><h2><Icon name="user" size={18} /> Informasi Akun</h2><Badge status={profile.status} /></div>
          <KeyVal
            items={[
              { label: 'Nama lengkap', value: profile.fullName },
              { label: 'Email', value: profile.email },
              { label: 'Nomor telepon', value: profile.phone || '-' },
              { label: 'Jenis kelamin', value: profile.gender === 'L' ? 'Laki-laki' : profile.gender === 'P' ? 'Perempuan' : '-' },
              { label: 'Alamat / informasi tambahan', value: profile.address || '-' },
              { label: 'Status akun', value: <Badge status={profile.status} /> },
              { label: 'Tanggal pendaftaran', value: fmtDateOnly(profile.registeredAt as never) || '-' },
              { label: 'Disetujui', value: profile.approvedAt ? `${fmtFullOfTs(profile.approvedAt as never)} oleh ${profile.approvedByName || '-'}` : '-' },
              ...(profile.rejectionReason ? [{ label: 'Keterangan penolakan', value: profile.rejectionReason }] : [])
            ]}
          />
          <Link href={`/admin/musyrif`} className="btn btn-outline btn-sm mt-16">Kelola di Daftar Musyrif</Link>
        </div>

        <div className="card">
          <div className="card-title"><h2><Icon name="door" size={18} /> Kamar Tanggung Jawab</h2></div>
          {profile.managedRoomIds?.length ? (
            <div className="list">
              {profile.managedRoomIds.map((rid) => (
                <div key={rid} className="list-row">
                  <span className="list-row-title">{roomName(rid)}</span>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Belum ada kamar" desc="Musyrif ini belum menjadi penanggung jawab kamar." icon="door" />
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title"><h2><Icon name="clock" size={18} /> Riwayat Absensi Terbaru</h2></div>
        {records.length === 0 ? (
          <Empty title="Belum ada data" desc="Belum ada catatan check-in/check-out." icon="clock" />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Tanggal</th><th>Jadwal</th><th>Check-in</th><th>Status</th><th>Check-out</th></tr>
              </thead>
              <tbody>
                {records.slice(0, 15).map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDateOnly(r.date as never)}</td>
                    <td>{r.scheduleName}</td>
                    <td className="mono">{r.checkIn?.timeStr || '-'}</td>
                    <td>{r.checkIn ? <Badge status={r.status} /> : '-'}</td>
                    <td className="mono">{r.checkOut?.timeStr || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
