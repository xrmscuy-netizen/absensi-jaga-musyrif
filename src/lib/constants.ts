// ============================================================
// Konstanta, label status, dan konfigurasi navigasi
// ============================================================

import type { PresenceStatus, UserStatus, ProposalStatus, ScheduleStatus, RoomStatus, StudentStatus } from './types';

export const DEFAULT_APP_NAME = 'Absensi Jaga Musyrif';

export const STATUS_LABEL: Record<string, string> = {
  // akun
  menunggu: 'Menunggu Persetujuan',
  aktif: 'Aktif',
  ditolak: 'Ditolak',
  nonaktif: 'Nonaktif',
  // absensi musyrif
  tepat_waktu: 'Tepat Waktu',
  terlambat: 'Terlambat',
  // jadwal
  dibatalkan: 'Dibatalkan',
  // kehadiran santri
  hadir: 'Hadir',
  izin: 'Izin',
  sakit: 'Sakit',
  tidak_hadir: 'Tidak Hadir',
  // usulan
  disetujui: 'Disetujui',
  // kamar & santri
  nonaktif_room: 'Nonaktif'
};

export const STATUS_VARIANT: Record<string, string> = {
  menunggu: 'amber',
  aktif: 'green',
  ditolak: 'red',
  nonaktif: 'gray',
  tepat_waktu: 'green',
  terlambat: 'orange',
  dibatalkan: 'gray',
  hadir: 'green',
  izin: 'blue',
  sakit: 'orange',
  tidak_hadir: 'red',
  disetujui: 'green'
};

export const USER_STATUSES: UserStatus[] = ['menunggu', 'aktif', 'ditolak', 'nonaktif'];
export const ROOM_STATUSES: RoomStatus[] = ['aktif', 'nonaktif'];
export const STUDENT_STATUSES: StudentStatus[] = ['aktif', 'nonaktif'];
export const SCHEDULE_STATUSES: ScheduleStatus[] = ['aktif', 'dibatalkan'];
export const PROPOSAL_STATUSES: ProposalStatus[] = ['menunggu', 'disetujui', 'ditolak'];

export const PRESENCE_OPTIONS: { value: PresenceStatus; label: string; needNote: boolean }[] = [
  { value: 'hadir', label: 'Hadir', needNote: false },
  { value: 'izin', label: 'Izin', needNote: true },
  { value: 'sakit', label: 'Sakit', needNote: true },
  { value: 'tidak_hadir', label: 'Tidak Hadir', needNote: true }
];

export const PRESENCE_LABEL: Record<PresenceStatus, string> = {
  hadir: 'Hadir',
  izin: 'Izin',
  sakit: 'Sakit',
  tidak_hadir: 'Tidak Hadir'
};

export interface NavItem {
  href: string;
  label: string;
  icon: string;
}

export const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: 'dashboard' },
  { href: '/admin/musyrif', label: 'Data Musyrif', icon: 'users' },
  { href: '/admin/persetujuan', label: 'Persetujuan Pendaftaran', icon: 'user-check' },
  { href: '/admin/kamar', label: 'Data Kamar', icon: 'door' },
  { href: '/admin/santri', label: 'Data Santri', icon: 'student' },
  { href: '/admin/jadwal', label: 'Jadwal Jaga', icon: 'calendar' },
  { href: '/admin/absensi-musyrif', label: 'Absensi Musyrif', icon: 'clock' },
  { href: '/admin/absensi-kamar', label: 'Absensi Kamar', icon: 'clipboard' },
  { href: '/admin/usulan', label: 'Usulan Santri', icon: 'file-plus' },
  { href: '/admin/laporan', label: 'Laporan', icon: 'report' },
  { href: '/admin/pengaturan', label: 'Pengaturan', icon: 'settings' }
];

/** Menu bawah (bottom nav) musyrif di HP */
export const MUSYRIF_BOTTOM_NAV: NavItem[] = [
  { href: '/musyrif', label: 'Beranda', icon: 'home' },
  { href: '/musyrif/jadwal', label: 'Jadwal', icon: 'calendar' },
  { href: '/musyrif/absensi-kamar', label: 'Absensi Kamar', icon: 'clipboard' },
  { href: '/musyrif/riwayat', label: 'Riwayat', icon: 'history' },
  { href: '/musyrif/profil', label: 'Profil', icon: 'user' }
];

/** Menu tambahan lewat drawer */
export const MUSYRIF_NAV: NavItem[] = [
  { href: '/musyrif', label: 'Beranda', icon: 'home' },
  { href: '/musyrif/jadwal', label: 'Jadwal Jaga', icon: 'calendar' },
  { href: '/musyrif/absensi-saya', label: 'Absensi Saya', icon: 'clock' },
  { href: '/musyrif/absensi-kamar', label: 'Absensi Kamar', icon: 'clipboard' },
  { href: '/musyrif/riwayat', label: 'Riwayat', icon: 'history' },
  { href: '/musyrif/usulan', label: 'Usulan Santri', icon: 'file-plus' },
  { href: '/musyrif/profil', label: 'Profil', icon: 'user' }
];

export const MAX_IMPORT_ROWS = 1000;
export const MAX_HISTORY_ENTRIES = 10;
export const MAX_CORRECTIONS = 20;
