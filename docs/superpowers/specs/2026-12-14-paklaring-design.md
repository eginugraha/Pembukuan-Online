# Paklaring Karyawan: Desain

Tanggal: 2026-12-14
Status: disetujui
Ukuran: sedang (satu tabel baru, satu isian baru di karyawan, satu form, satu PDF)

Penanda: **[U]** diminta atau dipilih pengguna, **[P]** usulan perancang yang dapat dikoreksi.

## Tujuan

- [U] Membuat surat paklaring dari Pembukuan, dengan isi dan tampilan seperti template `sabio/pdf/paklaring/paklaring.html` (di luar repo ini).
- [U] Dikelola dari menu Karyawan, hanya untuk karyawan Tidak aktif.
- Surat tersimpan, sehingga salinannya bisa diunduh lagi dengan nomor dan isi yang sama.

## Di luar cakupan

- [U] Divisi dan status kepegawaian.
- [U] Kalimat bahwa hak karyawan sudah dibayar, diselesaikan, atau diserahkan.
- Pengiriman lewat email, persetujuan bertingkat, dan naskah yang bisa diatur per perusahaan.
- Lebih dari satu paklaring per karyawan.

Yang harus dihindari: surat resmi yang menyatakan hal yang tidak diketahui kebenarannya oleh aplikasi.

## Pendekatan

| Pilihan | Kelebihan | Kekurangan |
|---|---|---|
| **A. Surat disimpan di data karyawan** | Nomor tetap, salinan bisa diunduh lagi, terlihat siapa yang sudah punya | Lebih banyak yang dibangun |
| B. Isi form, langsung unduh | Paling sederhana | Nomor dicatat sendiri, salinan bisa berbeda dari surat pertama |

[U] Dipilih: **A**. [P] PDF digambar dengan PDFKit seperti invoice. Mencetak HTML lewat Chrome seperti `render.sh` ditolak karena server harus memasang Chrome.

## Perubahan Data Karyawan

- [U] Isian baru **NIK** (Nomor Induk Karyawan), tampil di form dan detail.
- [P] Opsional, maks. 50 karakter, dan unik di antara karyawan yang belum dihapus dalam satu perusahaan. Karyawan lama tetap sah tanpa NIK, tetapi paklaring baru bisa dibuat setelah NIK diisi.
- [P] Karyawan yang punya paklaring tidak bisa dikembalikan ke Aktif sebelum paklaringnya dihapus. Pesannya: "Hapus paklaring karyawan ini sebelum mengaktifkannya kembali".

## Surat

Satu surat per karyawan. Isian:

| Isian | Aturan [P] |
|---|---|
| Jenis | Wajib, salah satu dari tujuh |
| Tanggal surat | Wajib, awalnya hari ini, tahun 4 digit |
| Kota | Wajib, terisi otomatis dari surat terakhir perusahaan |
| Alasan khusus | Opsional, maks. 300 karakter. Bila kosong memakai teks bawaan jenisnya |
| Checklist serah terima | 0–10 baris, teks maks. 100 karakter, status Selesai / Belum / Tidak Berlaku |
| Sebutan | Hanya jenis Meninggal: Almarhum / Almarhumah |
| Ahli waris: nama, hubungan, telepon | Hanya jenis Meninggal. Nama dan hubungan wajib, telepon opsional |

- [P] **Nomor** otomatis: `001/SET/HRD/SKK/XII/2026` (urut/kode perusahaan/HRD/SKK/bulan romawi/tahun). Urutan sendiri per perusahaan per tahun, mulai 001. Nomor tidak berubah saat surat diubah dan tidak dipakai ulang setelah dihapus.
- [P] **Salinan data.** Nama, NIK, jabatan, email, tanggal masuk, dan tanggal berhenti disalin ke surat saat disimpan, supaya salinan lama tidak berubah diam-diam. Menyimpan ulang lewat Ubah mengambil data karyawan terbaru. Logo, alamat, watermark, dan penandatangan mengikuti Pengaturan Perusahaan, sama seperti invoice.
- [P] Menghapus surat bersifat permanen, setelah konfirmasi. Surat karyawan yang sudah dihapus tidak bisa dibuka.
- Syarat membuat surat: karyawan Tidak aktif, punya NIK, perusahaan punya kode dan minimal satu penandatangan. Bila kurang, bagian Paklaring menyebut apa yang harus dilengkapi dan di mana.

## Layar

Detail karyawan Tidak aktif mendapat bagian Paklaring. Karyawan Aktif tidak menampilkannya.

```
Paklaring
Belum ada paklaring.                                  [Buat paklaring]

Paklaring
001/SET/HRD/SKK/XII/2026 · Pengunduran Diri · 14/12/2026
                                        [Unduh PDF] [Ubah] [Hapus]
```

Form di `/employees/[id]/paklaring`, dipakai untuk membuat dan mengubah:

```
Buat Paklaring — Siti Aminah
Jenis [Pengunduran Diri v]   Tanggal surat [14/12/2026]   Kota [Bandung]
Alasan khusus (opsional) [                                              ]
Serah terima
[Pengembalian laptop & perangkat kerja kantor   ] [Selesai v]  [hapus]
[+ Tambah baris]
[Simpan]
```

- Mengganti jenis mengisi checklist dengan bawaan jenis itu hanya bila checklist belum diubah pengguna.
- "Unduh PDF" memakai dialog pilih penandatangan yang sama dengan invoice, dan pilihan terakhir diingat.
- [P] Daftar karyawan menampilkan label "Paklaring" di samping status untuk karyawan yang sudah punya surat.

## Isi PDF

Satu halaman A4 mengikuti susunan template: logo, alamat, dan kontak; judul "SURAT KETERANGAN KERJA / Paklaring / Certificate of Employment"; nomor dan tanggal; perihal; diberikan kepada; keterangan; tabel data; paragraf isi; alasan; serah terima; kerahasiaan; penutup; tanda tangan; kaki surat; watermark.

- Tabel data: Nama Lengkap, Nomor Induk Karyawan, Jabatan Terakhir, Periode Bekerja beserta lamanya (hari terakhir ikut dihitung; mis. 1 Maret 2023 – 31 Desember 2026 = "3 tahun 10 bulan", atau "kurang dari 1 bulan").
- [P] "IT Handover Checklist" menjadi "Handover Checklist". Bagian serah terima tidak dicetak bila checklist kosong.
- Penandatangan tanpa gambar menyisakan ruang untuk tanda tangan basah. Kontak perusahaan yang kosong tidak dicetak, dan kalimat verifikasi di kaki surat hanya ada bila email perusahaan terisi.
- Bila isi tidak muat, surat berlanjut ke halaman berikutnya dan blok tanda tangan tidak terpotong.
- Jenis Meninggal: "Nama Lengkap (Alm.)" atau "(Almh.)", dan surat ditujukan ke ahli waris beserta hubungan, "dari Alm./Almh. {nama} · NIK {nik}", dan teleponnya.

### Naskah

Isi diawali "Nama tersebut di atas adalah benar telah bekerja di {perusahaan} dengan jabatan terakhir sebagai **{jabatan}**", disingkat **[awal]**. Teks tebal dicetak tebal.

Penutup umum, disingkat **[demikian]**: "Demikian surat keterangan ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya."

**1. Pengunduran Diri** (perihal "Surat Keterangan Kerja — Pengunduran Diri")
- Isi: [awal]. Yang bersangkutan telah **mengundurkan diri atas permintaan sendiri** dan hubungan kerja berakhir terhitung sejak tanggal **{berhenti}**. Selama bekerja, yang bersangkutan telah menunjukkan dedikasi, tanggung jawab, dan kinerja yang baik.
- Alasan: Pengunduran diri atas permintaan sendiri (resign) dengan pemberitahuan sesuai ketentuan perusahaan.
- Penutup: Kami mengucapkan terima kasih atas kontribusi yang telah diberikan selama ini dan mendoakan kesuksesan dalam perjalanan karier selanjutnya. [demikian]

**2. Kontrak Berakhir** ("… — Berakhirnya Kontrak Kerja")
- Isi: [awal] berdasarkan Perjanjian Kerja Waktu Tertentu (PKWT). Hubungan kerja dengan yang bersangkutan **berakhir sesuai jangka waktu perjanjian kerja** terhitung sejak tanggal **{berhenti}**. Selama masa kerjanya, yang bersangkutan telah melaksanakan tugas dan tanggung jawab yang diberikan dengan baik.
- Alasan: Berakhirnya jangka waktu Perjanjian Kerja Waktu Tertentu (PKWT) dan tidak dilakukan perpanjangan.
- Penutup: Kami mengucapkan terima kasih atas kerja sama dan kontribusi yang telah diberikan. [demikian]

**3. PHK Efisiensi** ("… — PHK Efisiensi")
- Isi: [awal]. Hubungan kerja dengan yang bersangkutan berakhir melalui **Pemutusan Hubungan Kerja (PHK) dalam rangka efisiensi dan restrukturisasi organisasi perusahaan** terhitung sejak tanggal **{berhenti}**. Pemutusan hubungan kerja ini **tidak disebabkan oleh kesalahan maupun kinerja** yang bersangkutan. Selama bekerja, yang bersangkutan telah menunjukkan kinerja dan sikap kerja yang baik.
- Alasan: Efisiensi dan restrukturisasi organisasi perusahaan sesuai PP No. 35 Tahun 2021.
- Penutup: Kami sangat menghargai kontribusi yang telah diberikan dan dengan senang hati merekomendasikan yang bersangkutan kepada calon pemberi kerja. [demikian]

**4. PHK Pelanggaran** ("… — Pemutusan Hubungan Kerja"). Kata "pelanggaran" hanya tampil di aplikasi, tidak di surat.
- Isi: [awal]. Hubungan kerja antara perusahaan dan yang bersangkutan telah berakhir melalui **Pemutusan Hubungan Kerja (PHK)** terhitung sejak tanggal **{berhenti}**, sesuai dengan Peraturan Perusahaan serta ketentuan peraturan perundang-undangan ketenagakerjaan yang berlaku.
- Alasan: Pemutusan Hubungan Kerja sesuai ketentuan Peraturan Perusahaan dan peraturan perundang-undangan yang berlaku.
- Penutup: [demikian]

**5. Pensiun** ("… — Pensiun")
- Isi: [awal]. Hubungan kerja dengan yang bersangkutan berakhir karena **telah memasuki usia pensiun** terhitung sejak tanggal **{berhenti}**. Selama {lama kerja} pengabdiannya, yang bersangkutan telah memberikan kontribusi besar bagi perusahaan.
- Alasan: Memasuki usia pensiun sesuai Peraturan Perusahaan dan ketentuan perundang-undangan yang berlaku.
- Penutup: Kami menyampaikan terima kasih dan penghargaan setinggi-tingginya atas dedikasi dan pengabdian yang telah diberikan, serta mendoakan kesehatan dan kebahagiaan di masa purnabakti. [demikian]

**6. Sakit Berkepanjangan** ("… — Sakit Berkepanjangan")
- Isi: [awal]. Hubungan kerja dengan yang bersangkutan berakhir terhitung sejak tanggal **{berhenti}** karena **kondisi kesehatan yang tidak memungkinkan untuk melanjutkan pekerjaan** setelah melampaui batas 12 (dua belas) bulan, berdasarkan keterangan dokter dan atas kesepakatan bersama. Selama bekerja, yang bersangkutan telah menunjukkan dedikasi dan kinerja yang baik.
- Alasan: Sakit berkepanjangan melebihi 12 bulan sehingga tidak dapat melakukan pekerjaan, sesuai PP No. 35 Tahun 2021.
- Penutup: Kami mendoakan kesembuhan dan kesehatan bagi yang bersangkutan. [demikian]

**7. Meninggal Dunia** ("… — Karyawan Meninggal Dunia"). {alm} adalah almarhum atau almarhumah.
- Isi: **{Alm} {nama}** adalah benar telah bekerja di {perusahaan} dengan jabatan terakhir sebagai **{jabatan}**. Hubungan kerja berakhir karena yang bersangkutan **meninggal dunia** pada tanggal **{berhenti}**. Semasa hidupnya, {alm} dikenal sebagai rekan kerja yang berdedikasi, bertanggung jawab, dan memberikan kontribusi berarti bagi perusahaan. Keluarga besar {perusahaan} turut berduka cita yang sedalam-dalamnya.
- Alasan: Karyawan meninggal dunia.
- Penutup: Surat keterangan ini diberikan kepada ahli waris untuk keperluan administrasi, termasuk pengurusan klaim BPJS Ketenagakerjaan. [demikian]

**Kerahasiaan** (jenis 1–6): Sesuai perjanjian kerja, yang bersangkutan tetap terikat kewajiban menjaga kerahasiaan atas source code, data pelanggan, kredensial sistem, dan informasi bisnis perusahaan meskipun hubungan kerja telah berakhir.

**Kerahasiaan** (jenis 7): Seluruh akses sistem, kredensial, dan aset digital yang dikelola {alm} telah diamankan dan dialihkan kepada tim terkait untuk menjaga kerahasiaan source code dan data pelanggan perusahaan.

Perubahan dari template [P]: kalimat khusus IT di isi jenis 1 ("pengembangan serta pemeliharaan sistem") dan 5 ("infrastruktur teknologi") dibuat umum, karena tidak semua karyawan bekerja di bidang itu. Penutup jenis 3, 5, dan 6 memakai kalimat [demikian] yang sama.

### Checklist bawaan

Semua awalnya Selesai seperti template, kecuali yang diberi tanda TB (Tidak Berlaku).

| Jenis 1, 2, 3, 5 | Jenis 4 | Jenis 6 | Jenis 7 |
|---|---|---|---|
| Pengembalian laptop & perangkat kerja kantor | sama | … (melalui keluarga) | … (melalui keluarga) |
| Penonaktifan akun email, SSO & aplikasi internal | sama | sama | sama |
| Pencabutan akses repository kode (GitHub/GitLab) | sama | Pencabutan akses repository desain & kode (Figma/GitHub) | sama |
| Pencabutan akses server, cloud console & database | sama | sama, TB | sama |
| Serah terima kredensial, API key & secret yang dikelola | Rotasi kredensial, API key & secret yang pernah diakses | Serah terima file desain & aset yang dikelola | Rotasi kredensial, API key & secret yang dikelola |
| Dokumentasi teknis & knowledge transfer ke tim | sama | Knowledge transfer langsung ke tim, TB | Knowledge transfer (diambil alih oleh tim), TB |

## Akses

Sama dengan Data Karyawan: Akuntan dan Admin saja, dibatasi ke perusahaan aktif. Viewer ditolak di halaman, API, dan PDF.

## Pengujian

- Unit: naskah tiap jenis (termasuk tidak adanya kalimat pembayaran hak), lama kerja, format nomor, aturan isian jenis Meninggal.
- Integrasi: syarat pembuatan, satu surat per karyawan, nomor berurutan dan tetap setelah diubah, salinan data tidak ikut berubah, larangan mengaktifkan kembali, NIK ganda, pemisahan perusahaan, penolakan Viewer, PDF ketujuh jenis muat satu halaman dengan checklist bawaan.
- E2E: lengkapi NIK, buat paklaring, unduh, ubah, hapus.
- Hasil PDF dibandingkan secara visual dengan contoh di folder template.

## Diserahkan ke pelaksana

Nama tabel dan berkas, susunan kolom form, serta cara berbagi kode gambar dengan PDF invoice, selama tampilan invoice tidak berubah.
