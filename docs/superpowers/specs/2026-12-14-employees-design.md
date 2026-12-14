# Data Karyawan: Desain

Tanggal: 2026-12-14
Status: disetujui
Ukuran: perubahan kecil

Penanda: **[U]** diminta atau dipilih pengguna, **[P]** usulan perancang yang dapat dikoreksi.

## Tujuan

- [U] Menu untuk menambah, melihat, mengubah, dan menghapus data karyawan.
- [U] Hanya daftar sederhana. Tidak terkait laporan keuangan.

## Di luar cakupan

- Jurnal, laporan, dashboard, dan penghubungan ke akun 5-2001.
- Penggajian, slip gaji, rincian tunjangan, dan riwayat perubahan gaji.
- Impor/ekspor, dokumen karyawan, dan tautan ke akun pengguna aplikasi.
- Pemeriksaan karyawan ganda.

## Pendekatan

| Pilihan | Kelebihan | Kekurangan |
|---|---|---|
| A. Satu halaman dengan dialog (pola Kontak) | Paling cepat dipakai, paling sedikit kode | Sesak bila isian bertambah |
| **B. Halaman terpisah (pola Piutang & Hutang)** | Lapang untuk tambahan di kemudian hari | Lebih banyak halaman dan klik |

[U] Dipilih: **B**. Menumpang di tabel Kontak ditolak karena mencampur karyawan dengan pelanggan/vendor dan membuka gaji ke Viewer.

## Data

Tabel baru `employees`, satu baris per karyawan per perusahaan.

| Isian [U] | Kolom | Aturan [P] |
|---|---|---|
| Nama | `name` | Wajib, maks. 200 karakter |
| Email | `email` | Wajib, format email valid |
| Jabatan | `position` | Wajib, maks. 200 karakter |
| Tanggal masuk | `join_date` | Wajib |
| Status | tidak disimpan, diturunkan dari `end_date` | Aktif bila `end_date` kosong |
| Tanggal berhenti | `end_date` | Wajib bila Tidak aktif, kosong bila Aktif, tidak boleh sebelum tanggal masuk |
| Gaji pokok | `base_salary` | Wajib, rupiah, minimal 0 |
| Tunjangan | `allowance` | Satu angka total, rupiah, kosong dianggap 0 |

- Kolom teknis: `id`, `company_id` (cascade saat perusahaan dihapus), `deleted_at`, `created_at`.
- [P] Status diturunkan dari `end_date` supaya keduanya tidak pernah bertentangan. Form dan API tetap menerima status secara eksplisit.
- [P] Status diubah manual. Tanggal berhenti hanya diisi saat karyawan ditandai Tidak aktif, tidak ada perubahan terjadwal.
- Database juga menjaga `end_date >= join_date` serta gaji dan tunjangan tidak negatif.

## Akses

- [P] Akuntan dan Admin: semua tindakan. Viewer: menu tidak tampil, halaman dan API ditolak (403), karena berisi gaji.
- Semua pembacaan dan perubahan dibatasi ke perusahaan aktif. Karyawan perusahaan lain menghasilkan 404.

## Halaman

[P] Grup menu baru "Karyawan" setelah Invoicing, berisi "Data Karyawan".

| Alamat | Isi |
|---|---|
| `/employees` | Daftar |
| `/employees/new` | Form tambah |
| `/employees/[id]` | Detail, tombol Ubah dan Hapus |
| `/employees/[id]/edit` | Form ubah |

```
Data Karyawan                                    [Tambah karyawan]
Cari nama, email, atau jabatan…                  Status [Semua v]
Nama      Jabatan     Tanggal masuk   Status        Aksi
Budi S.   Developer   01/03/2024      Aktif         Detail Ubah Hapus
Siti A.   Admin       10/01/2023      Tidak aktif   Detail Ubah Hapus
```

```
Budi S.                                              [Ubah] [Hapus]
Developer
Email            budi@contoh.co.id     Status            Aktif
Tanggal masuk    01/03/2024            Tanggal berhenti  —
Gaji pokok       Rp 8.000.000,00       Tunjangan         Rp 1.500.000,00
```

- [P] Gaji dan tunjangan hanya tampil di detail dan form, tidak di daftar.
- Filter status: Semua (awal), Aktif, Tidak aktif. Daftar diurutkan menurut nama.
- Di form, tanggal berhenti hanya muncul saat status Tidak aktif. Mengembalikan status ke Aktif mengosongkannya.
- Setelah menyimpan, pengguna dibawa ke halaman detail. Setelah menghapus dari detail, kembali ke daftar.
- Daftar kosong menampilkan "Belum ada karyawan."

## Hapus

[P] Memakai konfirmasi dan hapus lunak (`deleted_at`) seperti Kontak: data hilang dari aplikasi tetapi barisnya tetap ada di database. Dialog menjelaskan bahwa karyawan yang berhenti sebaiknya diubah statusnya, bukan dihapus.

## API dan kesalahan

- `GET`/`POST /api/employees`, `GET`/`PUT`/`DELETE /api/employees/[id]`.
- `PUT` mengirim seluruh isian. Bila dua orang mengubah data yang sama, simpanan terakhir yang berlaku.
- Skema validasi dipakai bersama oleh form dan server. Kesalahan tampil di isian terkait, dalam Bahasa Indonesia.

## Pengujian

- Unit: aturan status dan tanggal berhenti, urutan tanggal, format nominal, tunjangan kosong.
- Integrasi: tambah/lihat/ubah/hapus, pemisahan antarperusahaan, penolakan Viewer di halaman dan API, karyawan terhapus tidak bisa dibuka.
- E2E: tambah karyawan, ubah menjadi Tidak aktif, saring, lalu hapus.

## Diserahkan ke pelaksana

Ikon menu, susunan kolom form, dan pembagian berkas, selama mengikuti komponen dan pola Piutang & Hutang yang sudah ada.
