// ============================================================
// Tipe data bersama (client + server) - ABSENSI JAGA MUSYRIF
// ============================================================

/** Representasi struktural Firestore Timestamp (cocok untuk SDK client maupun admin). */
export interface FSTimestamp {
  seconds: number;
  nanoseconds?: number;
  toDate(): Date;
}

export type Role = 'admin' | 'musyrif';

export type UserStatus = 'menunggu' | 'aktif' | 'ditolak' | 'nonaktif';

/** Dokumen koleksi `users/{uid}` */
export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  status: UserStatus;
  managedRoomIds: string[];
  createdAt?: FSTimestamp | null;
  approvedAt?: FSTimestamp | null;
  approvedByName?: string;
  rejectionReason?: string;
  registeredByName?: string;
}

/** Dokumen koleksi `musyrif_profiles` (id = uid) */
export interface MusyrifProfile {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  phone?: string;
  gender?: 'L' | 'P' | '';
  address?: string;
  status: UserStatus;
  managedRoomIds: string[];
  registeredAt?: FSTimestamp | null;
  approvedAt?: FSTimestamp | null;
  approvedByName?: string;
  rejectionReason?: string;
  createdByName?: string;
}

export type RoomStatus = 'aktif' | 'nonaktif';

/** Dokumen koleksi `rooms` */
export interface Room {
  id: string;
  name: string;
  location?: string;
  notes?: string;
  roomManagerId: string | null;
  roomManagerName: string | null;
  status: RoomStatus;
  studentCount: number;
  createdAt?: FSTimestamp | null;
  updatedAt?: FSTimestamp | null;
  createdByName?: string;
}

export type StudentStatus = 'aktif' | 'nonaktif';

/** Dokumen koleksi `students` */
export interface Student {
  id: string;
  nis: string;
  fullName: string;
  gender?: 'L' | 'P' | '';
  roomId: string;
  roomName: string;
  formalClass?: string;
  madrasahClass?: string;
  status: StudentStatus;
  notes?: string;
  source: 'admin' | 'usulan';
  createdAt?: FSTimestamp | null;
  updatedAt?: FSTimestamp | null;
  createdByName?: string;
}

export type ScheduleStatus = 'aktif' | 'dibatalkan';

export interface ScheduleHistoryEntry {
  at?: FSTimestamp | null;
  atStr?: string;
  byUid: string;
  byName: string;
  action: string;
  reason?: string;
  previous?: Partial<DutyScheduleSnapshot>;
  after?: Partial<DutyScheduleSnapshot>;
}

export interface DutyScheduleSnapshot {
  name: string;
  date: string;
  startTime: string;
  endTime: string;
  musyrifId: string;
  musyrifName: string;
  toleranceMinutes: number;
  status: ScheduleStatus;
  notes?: string;
}

/** Dokumen koleksi `duty_schedules` */
export interface DutySchedule extends DutyScheduleSnapshot {
  id: string;
  crossesMidnight: boolean;
  createdByUid: string;
  createdByName: string;
  createdAt?: FSTimestamp | null;
  updatedAt?: FSTimestamp | null;
  history: ScheduleHistoryEntry[];
  deleted?: boolean;
}

export type CheckInStatus = 'tepat_waktu' | 'terlambat';

export interface CheckData {
  at?: FSTimestamp | null;
  timeStr: string; // "HH:mm" zona Asia/Jakarta
  dateStr: string; // "YYYY-MM-DD" zona Asia/Jakarta
  lat: number;
  lng: number;
  accuracy: number;
  distanceM: number;
  lateMinutes?: number;
  earlyMinutes?: number;
}

export interface CorrectionEntry {
  at?: FSTimestamp | null;
  atStr?: string;
  byUid: string;
  byName: string;
  reason: string;
  summary: string;
}

/** Dokumen koleksi `attendance_records` (check-in / check-out musyrif) */
export interface AttendanceRecord {
  id: string;
  scheduleId: string;
  scheduleName: string;
  date: string;
  musyrifId: string;
  musyrifName: string;
  scheduledStart: string;
  toleranceMinutes: number;
  checkIn?: CheckData | null;
  checkOut?: CheckData | null;
  status: CheckInStatus;
  lateMinutes: number;
  corrections: CorrectionEntry[];
  deleted?: boolean;
  createdAt?: FSTimestamp | null;
}

export type PresenceStatus = 'hadir' | 'izin' | 'sakit' | 'tidak_hadir';

export interface RoomAttendanceEntry {
  studentId: string;
  nis: string;
  name: string;
  status: PresenceStatus;
  note?: string;
}

export interface RoomAttendanceRevision {
  at?: FSTimestamp | null;
  atStr?: string;
  byUid: string;
  byName: string;
  reason: string;
  before: { entries: RoomAttendanceEntry[]; summary: RoomAttendanceSummary };
}

export interface RoomAttendanceSummary {
  hadir: number;
  izin: number;
  sakit: number;
  tidakHadir: number;
  total: number;
}

/** Dokumen koleksi `room_attendance` (id = `${roomId}_${date}`) */
export interface RoomAttendance {
  id: string;
  roomId: string;
  roomName: string;
  date: string;
  musyrifId: string;
  musyrifName: string;
  checkInRecordId?: string;
  entries: RoomAttendanceEntry[];
  summary: RoomAttendanceSummary;
  revisions: RoomAttendanceRevision[];
  createdAt?: FSTimestamp | null;
  updatedAt?: FSTimestamp | null;
  updatedByName?: string;
}

export type ProposalStatus = 'menunggu' | 'disetujui' | 'ditolak';

/** Dokumen koleksi `student_proposals` */
export interface StudentProposal {
  id: string;
  proposedBy: string;
  proposedByName: string;
  fullName: string;
  nis?: string;
  formalClass?: string;
  madrasahClass?: string;
  targetRoomId: string;
  targetRoomName: string;
  notes?: string;
  status: ProposalStatus;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: FSTimestamp | null;
  rejectionReason?: string;
  createdStudentId?: string;
  createdAt?: FSTimestamp | null;
}

export interface SettingsHistoryEntry {
  at?: FSTimestamp | null;
  atStr?: string;
  byUid: string;
  byName: string;
  note?: string;
  changes: Record<string, { before: unknown; after: unknown }>;
}

/** Dokumen `app_settings/app` */
export interface AppSettings {
  appName: string;
  pesantrenName: string;
  pesantrenAddress: string;
  timezone: 'Asia/Jakarta';
  latitude?: number;
  longitude?: number;
  gpsRadiusMeters: number;
  gpsAccuracyMeters: number;
  defaultToleranceMinutes: number;
  scheduleChangeNotices: boolean;
  defaultTheme: 'light' | 'dark' | 'system';
  setupCompleted: boolean;
  updatedAt?: FSTimestamp | null;
  updatedByName?: string;
  history: SettingsHistoryEntry[];
}

/** Dokumen koleksi `activity_logs` */
export interface ActivityLog {
  id: string;
  type: string;
  action: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  description: string;
  targetId?: string;
  detail?: string;
  createdAt?: FSTimestamp | null;
}

/** Tipe bantuan untuk bentuk dokumen yang masih mengandung FieldValue (server). */
export type WithFieldValue<T> = {
  [K in keyof T]: T[K] | import('firebase-admin/firestore').FieldValue | null;
};
