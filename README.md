# ABSENSI JAGA MUSYRIF

Sistem administrasi digital untuk pesantren: **jadwal jaga musyrif, absensi check-in/check-out berbasis GPS (waktu server), absensi santri setiap kamar, persetujuan akun, usulan santri, laporan, dan pengaturan aplikasi.**

- Framework: **Next.js (App Router) + TypeScript**
- Database: **Firebase Firestore** (tanpa MySQL / database lokal)
- Autentikasi: **Firebase Authentication**
- Operasi hak akses khusus: **Next.js API Routes + Firebase Admin SDK** (divalidasi ulang di server)
- Hosting: **Vercel**, repository: **GitHub**
- **PWA** — dapat dipasang di layar utama HP Android
- Light mode & dark mode, tampilan mobile-first
- **Tanpa data contoh/fiktif** — semua data berasal dari input pengguna yang berwenang

---

## DAFTAR ISI

1. [Ringkasan Hak Akses](#1-ringkasan-hak-akses)
2. [Persiapan Firebase](#2-persiapan-firebase)
3. [Unggah Kode ke GitHub](#3-unggah-kode-ke-github)
4. [Deploy ke Vercel + Environment Variables](#4-deploy-ke-vercel--environment-variables)
5. [Terapkan Firestore Security Rules](#5-terapkan-firestore-security-rules)
6. [Setup Awal: 3 Akun Administrator](#6-setup-awal-3-akun-administrator)
7. [Konfigurasi Wajib Setelah Login](#7-konfigurasi-wajib-setelah-login)
8. [Pasang di HP Android (PWA)](#8-pasang-di-hp-android-pwa)
9. [Struktur Database Firestore](#9-struktur-database-firestore)
10. [Alur Kerja Utama](#10-alur-kerja-utama)
11. [Keamanan](#11-keamanan)
12. [Menjalankan Lokal (Opsional)](#12-menjalankan-lokal-opsional)
13. [Pertanyaan Umum](#13-pertanyaan-umum)

---

## 1. RINGKASAN HAK AKSES

**Administrator (admin1, admin2, admin3 — dibuat lewat halaman `/setup`):**

Mengelola data musyrif, menyetujui/menolak pendaftaran, mengelola kamar & santri, menetapkan penanggung jawab kamar, membuat/mengubah/membatalkan jadwal jaga & jam jaga, mengatur toleransi keterlambatan, mengatur lokasi & radius GPS, memantau absensi musyrif & kamar, mengelola usulan santri, mengoreksi absensi dengan alasan tercatat, melihat & mengunduh laporan (Excel/PDF), mengatur konfigurasi aplikasi.

**Musyrif (daftar mandiri, disetujui admin):**

Melihat dashboard pribadi & jadwal jaga (hanya miliknya), check-in/check-out berbasis GPS, melihat riwayat absensi, mengisi absensi santri kamar tanggung jawabnya (hanya setelah check-in), mengajukan usulan santri, melihat profil.

> Jadwal dan jam jaga **hanya** dapat diatur administrator. Musyrif tidak memiliki tombol ubah jadwal; ia hanya melihat jadwal terbaru beserta pemberitahuan perubahan.

---

## 2. PERSIAPAN FIREBASE

Semua langkah dapat dilakukan dari browser HP.

1. Buka [console.firebase.google.com](https://console.firebase.google.com) → **Add project** → beri nama (mis. `absensi-jaga-musyrif`) → Create.
2. **Aktifkan Authentication**
   - Menu **Build → Authentication → Get started**.
   - Tab **Sign-in method** → aktifkan **Email/Password**.
3. **Buat Firestore Database**
   - Menu **Build → Firestore Database → Create database**.
   - Pilih lokasi (mis. `asia-southeast2`), mulai dengan **Production mode** (terkunci). Rules akan dipasang di langkah 5.
4. **Ambil konfigurasi Web App (klien)**
   - Ikoni ⚙️ **Project settings → General → Your apps → Web (`</>`)**.
   - Nama bebas (mis. `absensi-app`) → Register app.
   - Salin nilai `firebaseConfig`: `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId` → ini untuk variabel `NEXT_PUBLIC_FIREBASE_*`.
5. **Ambil kredensial Admin SDK (server — RAHASIA)**
   - **Project settings → Service accounts → Generate new private key** → file JSON terunduh.
   - Dari file JSON salin: `project_id`, `client_email`, `private_key` → ini untuk variabel `FIREBASE_*` di Vercel.
   - **Jangan pernah meng-commit file JSON ini ke GitHub.**

---

## 3. UNGGAH KODE KE GITHUB

1. Buat akun [github.com](https://github.com) → **New repository** → nama mis. `absensi-jaga-musyrif` → Private/Public → Create.
2. Ekstrak ZIP proyek ini di HP/PC (aplikasi pengelola file HP dapat mengekstrak ZIP).
3. Di halaman repository GitHub: **Add file → Upload files** → seret seluruh isi folder proyek (pastikan struktur folder terbawa: `src/`, `public/`, `package.json`, dsb.).
4. **Commit changes**.
5. Pastikan file rahasia **tidak** ikut terunggah: `.env`, `*.pem`, `serviceAccount*.json` sudah diabaikan otomatis oleh `.gitignore`.

> Alternatif: gunakan [github.dev](https://github.dev) (editor web GitHub) untuk membuat/mengubah file satu per satu langsung dari browser HP.

---

## 4. DEPLOY KE VERCEL + ENVIRONMENT VARIABLES

1. Buka [vercel.com](https://vercel.com) → daftar/login dengan akun GitHub.
2. **Add New → Project → Import** repository `absensi-jaga-musyrif`.
3. Sebelum menekan Deploy, buka **Environment Variables** dan isi SEMUA variabel berikut:

| Nama Variabel | Nilai | Sumber |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | AIza... | Firebase config (web app) |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | xxx.firebaseapp.com | Firebase config |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | xxx | Firebase config |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | xxx.appspot.com | Firebase config |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | 1234567890 | Firebase config |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | 1:123... | Firebase config |
| `FIREBASE_PROJECT_ID` | xxx | Service account JSON → `project_id` |
| `FIREBASE_CLIENT_EMAIL` | firebase-adminsdk-...@xxx.iam.gserviceaccount.com | Service account JSON → `client_email` |
| `FIREBASE_PRIVATE_KEY` | `-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n` | Service account JSON → `private_key` |
| `ADMIN_SETUP_TOKEN` | string acak panjang, mis. `f7a3c9...` (buat sendiri) | Rahasia Anda sendiri |

> **Catatan `FIREBASE_PRIVATE_KEY`**: salin persis termasuk `-----BEGIN PRIVATE KEY-----` dan `\n`. Di Vercel, tempel multiliner langsung — Vercel menanganinya dengan benar.

4. **Deploy**. Setelah selesai Anda mendapat alamat seperti `https://absensi-jaga-musyrif.vercel.app`.
5. Setiap kali mengubah variabel: **Settings → Environment Variables → lalu Deployments → Redeploy**.

---

## 5. TERAPKAN FIRESTORE SECURITY RULES

1. Firebase Console → **Firestore Database → Rules**.
2. Hapus isi bawaan, salin seluruh isi file [`firestore.rules`](./firestore.rules) dari proyek ini → **Publish**.

Ringkasan aturan: klien hanya bisa **membaca** data sesuai perannya (admin semua data; musyrif hanya data miliknya/kamarnya). **Semua penulisan diblokir dari klien** — hanya lewat API server (Admin SDK) yang memvalidasi hak akses, kepemilikan kamar, kepemilikan jadwal, dan waktu server.

---

## 6. SETUP AWAL: 3 AKUN ADMINISTRATOR

1. Buka `https://alamat-app.vercel.app/setup`.
2. Masukkan **ADMIN_SETUP_TOKEN** (nilai dari Vercel).
3. Isi nama, email, dan kata sandi (min. 8 karakter) untuk **Admin 1, Admin 2, Admin 3**.
4. Tekan **Buat Akun Administrator**.

- Setelah berhasil, halaman `/setup` **terkunci permanen** (tercatat di database) — token tidak dapat dipakai lagi.
- Ketiga akun berstatus aktif dengan peran administrator.

---

## 7. KONFIGURASI WAJIB SETELAH LOGIN

Login sebagai admin → menu **Pengaturan**:

1. **Titik koordinat lokasi pesantren** (WAJIB sebelum absensi GPS bisa dipakai). Berada di pusat pesantren → tekan **Gunakan Lokasi Perangkat**, atau isi manual dari Google Maps.
2. **Radius GPS** (default 150 m) — check-in ditolak di luar radius.
3. **Batas akurasi GPS** (default 50 m) — check-in ditolak bila akurasi perangkat lebih rendah.
4. **Toleransi keterlambatan default** (default 5 menit) — dapat dioverride per jadwal.
5. Nama aplikasi & identitas pesantren, notifikasi perubahan jadwal, tema default.

Lanjutkan dengan mengisi **Data Kamar → Data Santri → Data Musyrif → Jadwal Jaga** sesuai urutan. Aplikasi dimulai **kosong** — tidak ada data contoh.

---

## 8. PASANG DI HP ANDROID (PWA)

1. Buka alamat aplikasi di **Chrome Android**.
2. Menu ⋮ → **Tambahkan ke layar utama / Install app**.
3. Aplikasi terpasang dengan ikon sendiri, berjalan layar penuh seperti aplikasi native.
4. Izinkan **lokasi** saat diminta (wajib untuk check-in/check-out).

---

## 9. STRUKTUR DATABASE FIRESTORE

| Koleksi | Isi | Hubungan |
|---|---|---|
| `users` | Akun & peran (`role`: admin/musyrif, `status`: menunggu/aktif/ditolak/nonaktif, `managedRoomIds`) | id = uid Auth |
| `musyrif_profiles` | Data musyrif lengkap + status + kamar tanggung jawab | id = uid; terhubung `users` |
| `rooms` | Kamar + penanggung jawab aktif + jumlah santri | `roomManagerId` → musyrif |
| `students` | Santri (NIS, kelas formal, MD, kamar, status) | `roomId` → rooms |
| `duty_schedules` | Jadwal jaga (tanggal, jam mulai/selesai, melewati tengah malam, toleransi, status, pembuat, **riwayat perubahan**) | `musyrifId` → musyrif |
| `attendance_records` | Check-in/out (waktu server, koordinat, akurasi, jarak, telat, **riwayat koreksi**) | `scheduleId` → jadwal; `musyrifId` |
| `room_attendance` | Absensi santri per kamar per tanggal (id = `roomId_tanggal`) + **revisi** | `roomId`, `musyrifId` |
| `student_proposals` | Usulan santri dari musyrif + hasil tinjauan | `proposedBy` → musyrif |
| `app_settings` | Konfigurasi aplikasi + **riwayat perubahan** | dokumen tunggal `app` |
| `activity_logs` | Catatan aktivitas penting siapa-apa-kapan | — |

Tidak perlu membuat composite index manual — semua query dirancang memakai indeks otomatis.

---

## 10. ALUR KERJA UTAMA

**Pendaftaran musyrif:** daftar di `/register` → status *menunggu* → admin menu **Persetujuan Pendaftaran** → setujui/tolak (dengan keterangan).

**Jadwal:** admin membuat jadwal (tanggal, jam mulai/selesai, musyrif, toleransi). Jam selesai ≤ jam mulai otomatis dianggap **melewati tengah malam** (mis. 20:00–05:00). Setiap ubah/batal menyimpan salinan sebelumnya + siapa/kapan; musyrif melihat pemberitahuan.

**Absensi jaga:** musyrif menekan Check-in saat jadwal berlangsung (boleh 60 menit sebelum mulai) → aplikasi ambil GPS → **server** memeriksa akurasi, jarak ke radius, jadwal aktif, duplikasi, dan **waktu server** untuk hitung keterlambatan vs toleransi. Check-out syaratnya sudah check-in dan hanya sekali.

**Absensi kamar:** setelah check-in berhasil, musyrif mengisi status santri (Hadir/Izin/Sakit/Tidak Hadir) + keterangan wajib untuk non-hadir → rekap sementara → kirim. Satu catatan utama per kamar per tanggal; perubahan berikutnya = revisi dengan alasan.

**Koreksi admin:** menu Absensi Musyrif / Absensi Kamar → Detail → Koreksi → **alasan wajib**, tersimpan di riwayat koreksi/revisi.

**Laporan:** 8 jenis laporan + filter tanggal/bulan/tahun/musyrif/kamar/status → tampilkan → **Excel / PDF / Cetak**.

---

## 11. KEAMANAN

- Firebase Authentication + **role-based access control** di klien **dan** divalidasi ulang di setiap API (server).
- **Firestore Security Rules**: tulis (write) dinol-kan dari klien; baca dibatasi per peran/kepemilikan.
- Validasi kepemilikan kamar & jadwal di server; musyrif tidak dapat menulis ke kamar/jadwal milik orang lain.
- Waktu absensi = **waktu server** (Asia/Jakarta, UTC+7); jam perangkat tidak dipercaya.
- Pencegahan absensi ganda (satu check-in per jadwal; satu catatan kamar per tanggal).
- Pencatatan koordinat + akurasi + jarak setiap absensi; **koreksi wajib alasan**.
- `activity_logs` mencatat operasi penting (siapa, kapan, apa).
- Kredensial hanya di environment variables Vercel; `.gitignore` mencegah file rahasia masuk repo.
- Keterbatasan (jujur): GPS browser tidak dapat menjamin bebas manipulasi 100% — karena itu sistem memakai validasi berlapis (radius, akurasi, waktu server, duplikasi, log, koreksi ber-alasan).

---

## 12. MENJALANKAN LOKAL (OPSIONAL)

Butuh Node.js ≥ 18.17 di komputer:

```bash
npm install
cp .env.example .env.local   # isi semua nilai
npm run dev
```

Buka http://localhost:3000. (Opsional — pengembangan penuh tetap bisa lewat GitHub Web Editor + Vercel.)

---

## 13. PERTANYAAN UMUM

**Check-in gagal "Lokasi di luar radius"?** Pastikan titik lokasi di Pengaturan benar, radius cukup (mis. 150–300 m), dan ambil lokasi di tempat terbuka. Jarak & akurasi ditampilkan di beranda musyrif.

**Check-in gagal "Akurasi terlalu rendah"?** Sinyal GPS lemah. Dekati jendela/area terbuka atau naikkan batas akurasi di Pengaturan (mis. 100 m).

**"Tidak ada jadwal jaga aktif"?** Check-in hanya bisa saat jendela jadwal berlangsung (60 menit sebelum jam mulai s.d. jam selesai). Pastikan tanggal/jam jadwal benar.

**Lupa kata sandi admin?** Admin lain dapat me-reset via menu Data Musyrif (untuk musyrif). Untuk akun admin, reset dari Firebase Console → Authentication → Users → Reset password.

**Menu Absensi Kamar terkunci?** Wajar — terbuka otomatis setelah check-in berhasil.

**Menambah baris data besar?** Data Santri mendukung **Impor Excel/CSV** (unduh template CSV dulu). Maksimal 1000 baris per impor.

---

Dibangun sesuai spesifikasi alur kerja pesantren: kewenangan penuh administrator atas jadwal & jam jaga, kewajiban musyrif check-in sebelum absensi kamar, dan seluruh data hanya dari input yang berwenang.
