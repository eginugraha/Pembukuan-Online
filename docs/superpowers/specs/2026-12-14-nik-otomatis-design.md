# NIK Otomatis

Status: disetujui

**Tujuan:** NIK karyawan terisi sendiri dengan format tahun masuk + 3 digit nomor urut, mis. `2023014`.

- **Nomor urut** berlanjut lintas tahun (tidak mulai dari 001 tiap tahun): nomor terbesar yang sudah ada + 1, per perusahaan, termasuk karyawan yang sudah dihapus. Hanya NIK berformat ini (tahun 19xx/20xx + tepat 3 digit) yang dihitung; NIK lain diabaikan. Setelah 999 NIK diisi manual.
- **Tambah karyawan:** NIK terisi setelah tanggal masuk diisi dan mengikuti tahunnya. NIK yang diketik atau dikosongkan sendiri tidak ditimpa.
- **Ubah karyawan:** NIK yang sudah ada tidak berubah. Bila kosong, tombol "Isi otomatis" mengisinya.
- **Bentrok:** indeks unik yang sudah ada menolak penyimpanan kedua (409 di field NIK); nomor terbaru lalu tersedia lewat "Isi otomatis".

**Pendekatan:** saran nomor dihitung server dan diisikan di form (dipilih: terlihat dan bisa diubah sebelum disimpan). Alternatifnya, nomor diberikan server saat menyimpan: tidak pernah bentrok, tetapi pengguna tidak melihatnya dulu.

**Pilihan sebelumnya yang tidak dipakai:** tanggal lahir (data pribadi, bisa kembar) dan awalan kode perusahaan (`SET-`).
