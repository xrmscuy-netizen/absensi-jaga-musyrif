// ============================================================
// Panduan perbaikan error setup (aman untuk klien: hanya kode
// dan langkah perbaikan, tanpa nilai rahasia).
// ============================================================

export interface SetupIssue {
  code: string;
  detail?: string;
  message?: string;
}

export interface SetupGuidance {
  title: string;
  summary: string;
  steps: string[];
  ownerAction: boolean;
}

export const SETUP_GUIDANCE: Record<string, SetupGuidance> = {
  ENV_ADMIN_MISSING: {
    title: 'Variabel Firebase Admin belum lengkap',
    summary: 'Ada variabel environment yang belum terisi di Vercel sehingga Firebase Admin tidak bisa diinisialisasi.',
    steps: [
      'Buka Vercel > Project Settings > Environment Variables.',
      'Isi variabel yang tertulis pada baris "Detail" di bawah dari file JSON service account Firebase (project settings > Service accounts > Generate new private key).',
      'Centang environment Production dan Preview, lalu Redeploy.',
      'Muat ulang halaman ini setelah deployment selesai.'
    ],
    ownerAction: true
  },
  FIREBASE_PRIVATE_KEY_INVALID: {
    title: 'FIREBASE_PRIVATE_KEY tidak bisa dibaca',
    summary:
      'Server sudah membersihkan tanda kutip dan mengubah \\n menjadi baris baru, tetapi nilainya tetap bukan kunci privat RSA yang valid.',
    steps: [
      'Buka Firebase Console > Project settings > Service accounts > Generate new private key. Simpan file JSON-nya.',
      'Di Vercel > Settings > Environment Variables, edit FIREBASE_PRIVATE_KEY dan tempel nilai "private_key" dari file JSON apa adanya.',
      'Jangan menambahkan tanda kutip di awal/akhir nilai. Biarkan penanda -----BEGIN PRIVATE KEY----- dan -----END PRIVATE KEY----- ikut tersalin (boleh satu baris dengan \\n, kode akan menormalkannya).',
      'Pastikan environment Production (dan Preview) tercentang, lalu Redeploy.'
    ],
    ownerAction: true
  },
  FIREBASE_CREDENTIAL_MISMATCH: {
    title: 'Kredensial tidak saling cocok',
    summary: 'FIREBASE_CLIENT_EMAIL tidak sesuai dengan FIREBASE_PROJECT_ID atau bukan email service account Firebase.',
    steps: [
      'Ambil FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, dan FIREBASE_PRIVATE_KEY dari satu file JSON service account yang sama.',
      'Pastikan FIREBASE_CLIENT_EMAIL berakhiran gserviceaccount.com dan bagian domainnya sama dengan FIREBASE_PROJECT_ID.',
      'Simpan ketiga variabel di Vercel, lalu Redeploy.'
    ],
    ownerAction: true
  },
  FIREBASE_CREDENTIAL_REJECTED: {
    title: 'Kunci service account ditolak (invalid_grant)',
    summary:
      'Kunci privat berhasil diurai, tetapi Google menolaknya. Biasanya kunci sudah dicabut/dihapus atau tidak cocok dengan email service account.',
    steps: [
      'Buka Firebase Console > Project settings > Service accounts, lalu Generate new private key.',
      'Di Google Cloud Console > IAM & Admin > Service accounts, pastikan service account yang dipakai masih aktif.',
      'Perbarui FIREBASE_CLIENT_EMAIL dan FIREBASE_PRIVATE_KEY sekaligus dari file JSON yang baru, lalu Redeploy.',
      'Jika kunci lama sudah dihapus dan tidak ada masalah lain, cukup ulangi halaman ini.'
    ],
    ownerAction: true
  },
  FIREBASE_CONFIG_INVALID: {
    title: 'Format konfigurasi Firebase Admin tidak valid',
    summary: 'FIREBASE_PROJECT_ID atau FIREBASE_CLIENT_EMAIL memiliki format yang tidak dikenali.',
    steps: [
      'Periksa kembali FIREBASE_PROJECT_ID (huruf kecil, angka, tanda hubung) dan FIREBASE_CLIENT_EMAIL di Vercel.',
      'Salin ulang keduanya dari file JSON service account, lalu Redeploy.'
    ],
    ownerAction: true
  },
  FIREBASE_INIT_FAILED: {
    title: 'Firebase Admin gagal diinisialisasi',
    summary: 'Kredensial terbaca, tetapi inisialisasi Firebase Admin SDK gagal.',
    steps: [
      'Buat kunci service account baru dari Firebase Console > Project settings > Service accounts.',
      'Perbarui FIREBASE_CLIENT_EMAIL dan FIREBASE_PRIVATE_KEY di Vercel, lalu Redeploy.'
    ],
    ownerAction: true
  },
  FIRESTORE_NOT_FOUND: {
    title: 'Database Firestore belum dibuat (NOT_FOUND)',
    summary: 'Kredensial diterima Google, tetapi project Firebase ini belum memiliki database Firestore (default).',
    steps: [
      'Buka Firebase Console > Build > Firestore Database > Create database.',
      'Pilih mode Production dan lokasi server (mis. asia-southeast2 / Jakarta).',
      'Tunggu 1-2 menit sampai database aktif, lalu tekan "Muat Ulang Status".'
    ],
    ownerAction: true
  },
  FIRESTORE_PERMISSION_DENIED: {
    title: 'Service account tidak punya izin Firestore (PERMISSION_DENIED)',
    summary: 'Database Firestore ada, tetapi service account ditolak saat membaca/menulis data.',
    steps: [
      'Buka Google Cloud Console untuk project yang sama > IAM & Admin > IAM.',
      'Cari email pada FIREBASE_CLIENT_EMAIL, lalu pastikan memiliki peran Cloud Datastore User atau Firebase Admin SDK Administrator Service Agent (tambahkan bila belum ada).',
      'Buka APIs & Services > Enabled APIs & services, pastikan Cloud Firestore API aktif.',
      'Tunggu 1-2 menit agar izin menyebar, lalu tekan "Muat Ulang Status".'
    ],
    ownerAction: true
  },
  FIRESTORE_API_DISABLED: {
    title: 'Cloud Firestore API belum diaktifkan',
    summary: 'API Firestore masih nonaktif untuk project ini.',
    steps: [
      'Buka Google Cloud Console (project yang sama) > APIs & Services > Library.',
      'Aktifkan "Cloud Firestore API" (dan "Firebase Management API" bila diminta).',
      'Tunggu beberapa menit, lalu tekan "Muat Ulang Status".'
    ],
    ownerAction: true
  },
  FIREBASE_AUTH_FAILED: {
    title: 'Autentikasi service account gagal',
    summary: 'Google API menolak token yang dibuat dari service account.',
    steps: [
      'Buat kunci service account baru di Firebase Console > Project settings > Service accounts.',
      'Perbarui FIREBASE_CLIENT_EMAIL dan FIREBASE_PRIVATE_KEY di Vercel, lalu Redeploy.'
    ],
    ownerAction: true
  },
  FIREBASE_UNREACHABLE: {
    title: 'Tidak dapat menjangkau Firebase/Google API',
    summary: 'Server gagal terhubung ke layanan Google. Biasanya gangguan jaringan sementara.',
    steps: [
      'Tunggu beberapa saat lalu tekan "Muat Ulang Status".',
      'Jika masih gagal, periksa status layanan Google Cloud dan log deployment di Vercel.'
    ],
    ownerAction: false
  },
  FIREBASE_TIMEOUT: {
    title: 'Permintaan ke Firebase melewati batas waktu',
    summary: 'Google API tidak merespons tepat waktu.',
    steps: ['Tekan "Muat Ulang Status" untuk mencoba lagi.', 'Jika berulang, periksa status layanan Google Cloud.'],
    ownerAction: false
  },
  FIREBASE_QUOTA_EXCEEDED: {
    title: 'Kuota Firebase/Firestore terlampaui',
    summary: 'Batas penggunaan project Firebase sedang tercapai.',
    steps: [
      'Buka Firebase Console > Usage and billing dan periksa kuota Firestore/Authentication.',
      'Tunggu kuota direset atau tingkatkan paket, lalu coba lagi.'
    ],
    ownerAction: true
  },
  FIREBASE_UNKNOWN: {
    title: 'Kesalahan Firebase belum dikenali',
    summary: 'Kode Firebase yang dikembalikan belum memiliki panduan khusus.',
    steps: [
      'Periksa log fungsi di Vercel (Deployments > Functions > Logs) dan cari baris "[API] admin error" untuk kode lengkapnya.',
      'Pastikan database Firestore sudah dibuat dan kunci service account masih aktif.'
    ],
    ownerAction: true
  },
  SETUP_NOT_CONFIGURED: {
    title: 'ADMIN_SETUP_TOKEN belum diatur',
    summary: 'Token proteksi halaman setup belum ada di environment Vercel.',
    steps: [
      'Buat string acak panjang (mis. hasil openssl rand -hex 32).',
      'Tambahkan sebagai ADMIN_SETUP_TOKEN di Vercel > Settings > Environment Variables untuk Production dan Preview.',
      'Redeploy, lalu muat ulang halaman ini.'
    ],
    ownerAction: true
  },
  SETUP_TOKEN_INVALID: {
    title: 'Token setup salah',
    summary: 'Token yang dimasukkan tidak sama dengan ADMIN_SETUP_TOKEN di Vercel.',
    steps: [
      'Salin ulang nilai ADMIN_SETUP_TOKEN dari Vercel > Settings > Environment Variables.',
      'Pastikan tidak ada spasi tambahan di awal/akhir token.',
      'Jika baru mengubah nilainya, redeploy dulu sebelum mencoba lagi.'
    ],
    ownerAction: true
  },
  EMAIL_EXISTS: {
    title: 'Email sudah terdaftar di Firebase Authentication',
    summary: 'Salah satu email admin sudah digunakan oleh akun lain.',
    steps: [
      'Gunakan alamat email lain untuk admin tersebut, atau',
      'Hapus akun tersebut di Firebase Console > Authentication > Users, lalu coba lagi.'
    ],
    ownerAction: true
  },
  SETUP_DONE: {
    title: 'Setup sudah pernah dijalankan',
    summary: 'Halaman setup terkunci karena akun administrator sudah dibuat.',
    steps: ['Silakan langsung masuk melalui halaman /login dengan akun administrator yang sudah dibuat.'],
    ownerAction: false
  },
  SERVER_ERROR: {
    title: 'Kesalahan server belum dikenali',
    summary: 'Server mengembalikan kesalahan umum.',
    steps: [
      'Tekan "Muat Ulang Status" untuk mencoba lagi.',
      'Jika berulang, periksa log fungsi di Vercel (Deployments > Functions > Logs).'
    ],
    ownerAction: false
  }
};

export function guidanceFor(code: string | undefined | null): SetupGuidance | null {
  if (!code) return null;
  return SETUP_GUIDANCE[code] || null;
}

const DETAIL_HINTS: Record<string, Record<string, string>> = {
  ENV_ADMIN_MISSING: {},
  FIREBASE_PRIVATE_KEY_INVALID: {
    pem_markers_missing: 'Nilai tidak mengandung penanda -----BEGIN PRIVATE KEY----- dan -----END PRIVATE KEY-----.',
    pem_body_not_base64: 'Isi kunci di antara penanda PEM bukan base64 yang valid (mungkin terpotong saat menyalin).',
    pem_parse_failed: 'Data base64 terbaca, tetapi bukan kunci privat RSA yang utuh.',
    cert_parse_failed: 'Firebase Admin SDK menolak format kunci saat inisialisasi.'
  },
  FIREBASE_CREDENTIAL_MISMATCH: {
    project_id_mismatch: 'Domain FIREBASE_CLIENT_EMAIL tidak sama dengan FIREBASE_PROJECT_ID.',
    client_email_not_service_account: 'FIREBASE_CLIENT_EMAIL bukan email service account (harus berakhiran gserviceaccount.com).'
  },
  FIREBASE_CONFIG_INVALID: {
    project_id_format: 'FIREBASE_PROJECT_ID mengandung karakter yang tidak valid.',
    client_email_format: 'FIREBASE_CLIENT_EMAIL bukan format email yang valid.'
  }
};

export function detailHintFor(code: string | undefined | null, detail: string | undefined | null): string {
  if (!code || !detail) return '';
  return DETAIL_HINTS[code]?.[detail] || '';
}
