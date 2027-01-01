// ============================================================
// Editor absensi santri per kamar (dipakai musyrif & koreksi admin)
// Status: Hadir / Izin / Sakit / Tidak Hadir + keterangan wajib
// untuk Izin, Sakit, dan Tidak Hadir.
// ============================================================

'use client';

import React from 'react';
import type { PresenceStatus, RoomAttendanceEntry } from '@/lib/types';
import { PRESENCE_OPTIONS, PRESENCE_LABEL } from '@/lib/constants';

export interface EntryStudent {
  id: string;
  nis: string;
  fullName: string;
  formalClass?: string;
}

export function summarize(entries: RoomAttendanceEntry[]) {
  const summary = { hadir: 0, izin: 0, sakit: 0, tidakHadir: 0, total: entries.length };
  for (const e of entries) {
    if (e.status === 'hadir') summary.hadir++;
    else if (e.status === 'izin') summary.izin++;
    else if (e.status === 'sakit') summary.sakit++;
    else summary.tidakHadir++;
  }
  return summary;
}

export function AttendanceEditor({
  students,
  entries,
  onChange,
  disabled,
  errors
}: {
  students: EntryStudent[];
  entries: Record<string, RoomAttendanceEntry>;
  onChange: (next: Record<string, RoomAttendanceEntry>) => void;
  disabled?: boolean;
  errors?: Record<string, string>;
}) {
  const setStatus = (s: EntryStudent, status: PresenceStatus) => {
    const cur = entries[s.id];
    onChange({
      ...entries,
      [s.id]: {
        studentId: s.id,
        nis: s.nis,
        name: s.fullName,
        status,
        note: status === 'hadir' ? '' : cur?.note || ''
      }
    });
  };

  const setNote = (s: EntryStudent, note: string) => {
    const cur = entries[s.id];
    onChange({ ...entries, [s.id]: { studentId: s.id, nis: s.nis, name: s.fullName, status: cur?.status || 'hadir', note } });
  };

  const markAllHadir = () => {
    const next: Record<string, RoomAttendanceEntry> = {};
    for (const s of students) {
      next[s.id] = { studentId: s.id, nis: s.nis, name: s.fullName, status: 'hadir', note: '' };
    }
    onChange(next);
  };

  return (
    <div className="att-editor">
      <div className="att-toolbar">
        <button type="button" className="btn btn-outline btn-sm" onClick={markAllHadir} disabled={disabled || students.length === 0}>
          Tandai semua Hadir
        </button>
        <span className="att-count">{students.length} santri</span>
      </div>
      {students.length === 0 ? (
        <div className="empty">
          <p className="empty-title">Belum ada data</p>
          <p className="empty-desc">Belum ada santri aktif di kamar ini.</p>
        </div>
      ) : (
        <ul className="att-list">
          {students.map((s) => {
            const e = entries[s.id];
            return (
              <li key={s.id} className={`att-row${e ? ` att-${e.status}` : ''}`}>
                <div className="att-row-head">
                  <div>
                    <span className="att-name">{s.fullName}</span>
                    <span className="att-sub">
                      {s.nis ? `NIS ${s.nis}` : 'NIS -'}
                      {s.formalClass ? ` • ${s.formalClass}` : ''}
                    </span>
                  </div>
                  <div className="att-seg" role="group" aria-label={`Status kehadiran ${s.fullName}`}>
                    {PRESENCE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={disabled}
                        className={`att-opt${e?.status === opt.value ? ` att-opt-${opt.value} att-opt-active` : ''}`}
                        onClick={() => setStatus(s, opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {e && e.status !== 'hadir' ? (
                  <div className="att-note">
                    <input
                      type="text"
                      placeholder="Keterangan wajib (alasan Izin/Sakit/Tidak Hadir)"
                      value={e.note || ''}
                      disabled={disabled}
                      onChange={(ev) => setNote(s, ev.target.value)}
                      maxLength={300}
                    />
                    {errors?.[s.id] ? <span className="field-error">{errors[s.id]}</span> : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <SummaryBar entries={Object.values(entries)} />
    </div>
  );
}

export function SummaryBar({ entries }: { entries: RoomAttendanceEntry[] }) {
  const s = summarize(entries);
  return (
    <div className="summary-bar">
      <span className="sum sum-hadir">Hadir {s.hadir}</span>
      <span className="sum sum-izin">Izin {s.izin}</span>
      <span className="sum sum-sakit">Sakit {s.sakit}</span>
      <span className="sum sum-alpa">Tidak Hadir {s.tidakHadir}</span>
      <span className="sum-total">Total {s.total}</span>
    </div>
  );
}

export { PRESENCE_LABEL };
