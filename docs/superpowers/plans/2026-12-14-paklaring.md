# Paklaring Karyawan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membuat, menyimpan, mengubah, menghapus, dan mengunduh PDF paklaring untuk karyawan Tidak aktif, dari halaman detail karyawan.

**Architecture:** Kolom `employee_no` baru di `employees` dan tabel `paklaring` (satu baris per karyawan, dengan salinan data karyawan). Naskah surat berupa fungsi murni yang diuji terpisah dari penggambar PDFKit. API dan halaman berada di bawah `/employees/[id]`.

**Tech Stack:** SvelteKit, Svelte 5, Drizzle, PostgreSQL, Zod 4, PDFKit, bun:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-paklaring-design.md`. Naskah, checklist bawaan, dan aturan isian ada di sana dan disalin persis dari sana.

## Global Constraints

- Semua path relatif ke `app/` dan perintah dijalankan dari sana. Postgres harus hidup (`docker compose up -d db`). Branch `feat/paklaring`.
- Teks dan pesan dalam Bahasa Indonesia. Tidak ada dependensi baru.
- Halaman, API, dan PDF: minimal `accountant`. Semua query dibatasi perusahaan aktif dan karyawan yang belum dihapus, selain itu 404.
- Surat tidak pernah memuat kalimat bahwa hak karyawan sudah dibayar, diselesaikan, atau diserahkan.
- Tampilan PDF invoice, PO, penawaran, dan receipt tidak berubah.
- Template acuan `sabio/pdf/paklaring/` tidak disalin ke repo ini, karena berisi gambar tanda tangan asli.

## Review Focus

1. Dua orang membuat paklaring bersamaan untuk karyawan yang sama: satu berhasil, satu mendapat 409, dan nomor tidak terlewat (Task 2).
2. Jenis Meninggal diubah ke jenis lain: data ahli waris dan sebutan ikut hilang dari surat (Task 2).
3. Penandatangan yang terakhir dipakai sudah dihapus: PDF memakai penandatangan pertama. Bila tidak ada sama sekali, muncul pesan jelas (Task 3).
4. Isi sangat panjang (10 baris checklist, alasan 300 karakter, jabatan 200 karakter): berlanjut ke halaman 2 tanpa halaman kosong, dan tanda tangan utuh (Task 3).
5. Tahun surat berganti: urutan nomor mulai lagi dari 001 tanpa memengaruhi nomor invoice (Task 2).

---

### Task 1: NIK di Data Karyawan

**Files:**
- Modify: `src/lib/schemas/employee.ts`, `src/lib/server/db/schema.ts`, `src/lib/server/employees/service.ts`, `src/lib/components/EmployeeForm.svelte`, `src/routes/(app)/employees/[id]/+page.svelte`
- Create (hasil generate): `drizzle/migrations/0021_*.sql`
- Test: `tests/unit/employee-schema.test.ts`, `tests/integration/employees.test.ts`, `tests/integration/employees-api.test.ts`

**Interfaces:**
- Produces: `EmployeeInput` dan `EmployeeRow` mendapat `employeeNo: string | null`. `employeeDate` (skema tanggal dengan tahun 4 digit) diekspor dari `schemas/employee`.

- [ ] **Step 1: Tulis test**

```ts
// unit
test('NIK opsional, kosong menjadi null, maksimal 50 karakter', () => {
	expect(EmployeeInput.parse(valid).employeeNo).toBeNull();
	expect(EmployeeInput.parse({ ...valid, employeeNo: ' SET-2023-014 ' }).employeeNo).toBe('SET-2023-014');
	expect(errors({ employeeNo: 'x'.repeat(51) })).toEqual({ employeeNo: 'NIK maksimal 50 karakter' });
});
// integrasi service
test('NIK unik per perusahaan di antara karyawan yang belum dihapus', async () => {
	const a = await makeCompany('PT A');
	const b = await makeCompany('PT B');
	const nik = { employeeNo: 'E-1' };
	const { id } = await createEmployee(a.companyId, input(nik));
	const duplicate = { status: 409, code: 'duplicate_employee_no', field: 'employeeNo' };
	await expect(createEmployee(a.companyId, input(nik))).rejects.toMatchObject(duplicate);
	const { id: other } = await createEmployee(a.companyId, input());
	await createEmployee(a.companyId, input()); // tanpa NIK boleh berulang
	await expect(updateEmployee(a.companyId, other, input(nik))).rejects.toMatchObject(duplicate);
	await updateEmployee(a.companyId, id, input(nik)); // menyimpan ulang NIK sendiri
	await createEmployee(b.companyId, input(nik));
	await deleteEmployee(a.companyId, id);
	await createEmployee(a.companyId, input(nik));
});
```

API: POST dengan NIK ganda menghasilkan 409 dan `error.fields.employeeNo === 'NIK ini sudah dipakai karyawan lain'`.

- [ ] **Step 2: Jalankan ketiga berkas test**. Run: `bun --env-file=../.env test tests/unit/employee-schema.test.ts tests/integration/employees.test.ts tests/integration/employees-api.test.ts`. Expected: FAIL pada test baru.
- [ ] **Step 3: Implementasikan**

  Kolom `employeeNo: varchar('employee_no', { length: 50 })` nullable. Indeks `uniqueIndex('employees_company_no_uq').on(companyId, employeeNo).where(deleted_at IS NULL)`. Service menerjemahkan `isUniqueViolation(e, 'employees_company_no_uq')` menjadi `ApiError` di atas, pada create dan update. `employeeNo` hanya ada di `EmployeeRow`, tidak di daftar.
  Form: label "NIK", hint "Nomor induk karyawan. Wajib untuk membuat paklaring.", setelah Nama. Detail: "NIK", `—` bila kosong.

- [ ] **Step 4: Run `bun run db:generate`**. Expected: hanya `ADD COLUMN "employee_no"` dan indeksnya.
- [ ] **Step 5: Jalankan ulang Step 2 dan `bun run check`**. Expected: PASS, 0 error.
- [ ] **Step 6: Commit** `feat(app): employee number (NIK)`

### Task 2: Data paklaring, nomor, dan API

**Files:**
- Create: `src/lib/paklaring.ts`, `src/lib/schemas/paklaring.ts`, `src/lib/server/employees/paklaring.ts`, `src/routes/api/employees/[id]/paklaring/+server.ts`
- Modify: `src/lib/server/db/schema.ts`, `src/lib/server/invoicing/numbering.ts`, `src/lib/document-number.ts`, `src/lib/server/employees/service.ts`
- Create (hasil generate): `drizzle/migrations/0022_*.sql`
- Test: `tests/unit/paklaring.test.ts`, `tests/unit/document-number.test.ts` (buat bila belum ada), `tests/integration/paklaring.test.ts`, `tests/integration/paklaring-api.test.ts`

**Interfaces:**
- Consumes: `employeeDate`, `EmployeeRow.employeeNo` (Task 1); `requireCompanyCode`, `documentNumberCounters`, `listSigners`, `isUniqueViolation`.
- Produces, `$lib/paklaring`:
  - `PAKLARING_KIND_LABELS`: `RESIGN` 'Pengunduran Diri', `CONTRACT_END` 'Kontrak Berakhir', `LAYOFF` 'PHK Efisiensi', `MISCONDUCT` 'PHK Pelanggaran', `RETIREMENT` 'Pensiun', `ILLNESS` 'Sakit Berkepanjangan', `DECEASED` 'Meninggal Dunia'. `type PaklaringKind = keyof typeof PAKLARING_KIND_LABELS`
  - `HANDOVER_STATUS_LABELS = { DONE: 'Selesai', PENDING: 'Belum', NA: 'Tidak Berlaku' }`, `interface HandoverItem { text: string; status: HandoverStatus }`
  - `defaultHandover(kind: PaklaringKind): HandoverItem[]` (tabel "Checklist bawaan" di spec; objek baru setiap panggilan)
  - `handoverAfterKindChange(current: HandoverItem[], from: PaklaringKind, to: PaklaringKind): HandoverItem[]` (bawaan `to` bila `current` sama dengan bawaan `from`, selain itu `current`)
- Produces, `$lib/schemas/paklaring`: `PaklaringInput` → `{ kind; issueDate: string; city: string; reason: string | null; handover: HandoverItem[]; honorific: 'ALM' | 'ALMH' | null; recipientName: string | null; recipientRelation: string | null; recipientPhone: string | null }`
- Produces, `document-number`: `formatPaklaringNumber(o: { seq: number; companyCode: string; issueDate: string }): string`
- Produces, `numbering`: `nextSequence(tx: Tx, companyId: string, prefix: string, year: string): Promise<number>`, diekstrak dari `nextDocumentNumber` yang kini memakainya
- Produces, `$lib/server/employees/paklaring`:
  - `interface PaklaringRow extends PaklaringInput { id: string; letterNo: string; lastSignerId: string | null; employeeName: string; employeeNo: string; employeePosition: string; employeeEmail: string; joinDate: string; endDate: string }`
  - `type PaklaringRequirement = 'INACTIVE' | 'NIK' | 'COMPANY_CODE' | 'SIGNER'`
  - `missingRequirements(companyId: string, employee: EmployeeRow): Promise<PaklaringRequirement[]>`
  - `findPaklaring(companyId: string, employeeId: string): Promise<PaklaringRow | null>`, `getPaklaring(...)` sama tetapi 404 "Paklaring tidak ditemukan"
  - `lastPaklaringCity(companyId: string): Promise<string>` (surat terbaru dibuat, atau `''`)
  - `createPaklaring(companyId: string, employeeId: string, input: PaklaringInput): Promise<{ id: string }>`
  - `updatePaklaring(companyId: string, employeeId: string, input: PaklaringInput): Promise<void>`
  - `deletePaklaring(companyId: string, employeeId: string): Promise<void>` (baris benar-benar dihapus)
- `EmployeeListItem` mendapat `hasPaklaring: boolean`.

- [ ] **Step 1: Tulis test unit**

```ts
const base = { kind: 'RESIGN', issueDate: '2026-12-14', city: 'Bandung', reason: '', handover: defaultHandover('RESIGN'), honorific: 'ALM', recipientName: 'Siti', recipientRelation: 'Istri', recipientPhone: '08' };
const errors = (o: object) => fieldErrors(PaklaringInput, { ...base, ...o });

test('data ahli waris hanya disimpan untuk jenis Meninggal', () => {
	expect(PaklaringInput.parse(base)).toMatchObject({ reason: null, honorific: null, recipientName: null, recipientRelation: null, recipientPhone: null });
	expect(PaklaringInput.parse({ ...base, kind: 'DECEASED' })).toMatchObject({ honorific: 'ALM', recipientName: 'Siti', recipientPhone: '08' });
});
test('jenis Meninggal mewajibkan sebutan, nama, dan hubungan, juga saat field lain salah', () => {
	expect(errors({ kind: 'DECEASED', city: '', honorific: '', recipientName: '', recipientRelation: '', recipientPhone: '' })).toEqual({
		city: 'Kota wajib diisi', honorific: 'Sebutan wajib dipilih', recipientName: 'Nama ahli waris wajib diisi', recipientRelation: 'Hubungan wajib diisi'
	});
});
test('batas checklist, alasan, dan tahun', () => {
	const row = { text: 'x', status: 'DONE' };
	expect(errors({ handover: [] })).toEqual({});
	expect(errors({ handover: Array(11).fill(row) })).toEqual({ handover: 'Serah terima maksimal 10 baris' });
	expect(errors({ handover: [{ ...row, text: ' ' }] })).toEqual({ handover: 'Keterangan serah terima wajib diisi' });
	expect(errors({ handover: [{ ...row, text: 'x'.repeat(101) }] })).toEqual({ handover: 'Keterangan serah terima maksimal 100 karakter' });
	expect(errors({ reason: 'x'.repeat(301) })).toEqual({ reason: 'Alasan maksimal 300 karakter' });
	expect(errors({ issueDate: '0026-12-14' })).toEqual({ issueDate: 'Tahun harus 4 digit, mis. 2024' });
});
test('checklist bawaan mengikuti jenis hanya bila belum diubah', () => {
	const d = defaultHandover('RESIGN');
	expect(d).toHaveLength(6);
	expect(defaultHandover('ILLNESS').map((h) => h.status)).toEqual(['DONE', 'DONE', 'DONE', 'NA', 'DONE', 'NA']);
	expect(handoverAfterKindChange(d, 'RESIGN', 'DECEASED')).toEqual(defaultHandover('DECEASED'));
	const edited = [{ ...d[0], status: 'PENDING' as const }, ...d.slice(1)];
	expect(handoverAfterKindChange(edited, 'RESIGN', 'DECEASED')).toEqual(edited);
});
test('nomor paklaring', () => {
	expect(formatPaklaringNumber({ seq: 1, companyCode: 'SET', issueDate: '2026-12-14' })).toBe('001/SET/HRD/SKK/XII/2026');
});
```

- [ ] **Step 2: Run `bun run test:unit`**. Expected: FAIL, modul belum ada.
- [ ] **Step 3: Buat `$lib/paklaring`, `$lib/schemas/paklaring`, dan `formatPaklaringNumber`**. Batas lain: kota 100, nama ahli waris 200, hubungan 100, telepon 30 karakter. Aturan antar-field memakai pola `when` dari `schemas/employee.ts`.
- [ ] **Step 4: Run `bun run test:unit`**. Expected: PASS.
- [ ] **Step 5: Tulis test integrasi service**

  `setup()`: `makeCompany` (kode `UJI`), `createSigner`, dan karyawan Tidak aktif dengan NIK. Setiap butir menjadi satu test:
  - Buat lalu baca: `letterNo` `001/UJI/HRD/SKK/XII/2026`, salinan data karyawan benar, checklist utuh berurutan, `hasPaklaring` true di daftar.
  - Syarat: `missingRequirements` mengembalikan masing-masing kode untuk karyawan aktif, tanpa NIK, perusahaan tanpa kode, dan tanpa penandatangan, serta `[]` bila lengkap. `createPaklaring` dalam keadaan kurang menolak dengan 422 `paklaring_not_ready`.
  - Satu per karyawan: pembuatan kedua 409 `paklaring_exists`. Dua `createPaklaring` lewat `Promise.allSettled` menghasilkan tepat satu sukses dan satu 409, lalu surat karyawan berikutnya bernomor 002.
  - Nomor: ubah `issueDate` ke 2027 tidak mengubah `letterNo`. Surat baru bertanggal 2027 bernomor `001/…/2027`. Setelah surat dihapus, surat baru tidak memakai nomor lama. `nextDocumentNumber` kind INV tetap mulai 001.
  - Salinan: mengubah nama karyawan tidak mengubah surat. `updatePaklaring` mengambil nama terbaru.
  - Meninggal → Resign lewat `updatePaklaring` mengosongkan sebutan dan ahli waris.
  - `updateEmployee` ke ACTIVE saat punya surat: 409 `has_paklaring`, field `status`, pesan "Hapus paklaring karyawan ini sebelum mengaktifkannya kembali". Setelah `deletePaklaring`, berhasil.
  - Karyawan terhapus dan perusahaan lain: get, create, update, delete semuanya 404.

- [ ] **Step 6: Jalankan test itu**. Expected: FAIL, modul service belum ada.
- [ ] **Step 7: Tambahkan tabel dan service**

  Tabel `paklaring`: `id`, `companyId` (cascade), `employeeId` (FK `employees`, cascade, unique `paklaring_employee_uq`), `letterNo` varchar 50, `kind` pgEnum `paklaring_kind`, `issueDate`, `city`, `reason`, `handover` jsonb `$type<HandoverItem[]>()`, `honorific` varchar 4, tiga kolom `recipient_*`, enam kolom salinan karyawan, `lastSignerId` (FK `company_signers`, set null), `createdAt`.
  Create, update, dan `updateEmployee` berjalan dalam transaksi yang mengunci baris karyawan (`.for('update')`) sebelum memeriksa, agar pembuatan surat dan pengaktifan kembali tidak saling mendahului. Penghitung memakai prefix `SKK` dan tahun dari `issueDate`. Pemeriksaan surat yang sudah ada dilakukan sebelum mengambil nomor.
  Pesan 422: "Paklaring belum bisa dibuat. Lengkapi dulu: {daftar}", dengan label `INACTIVE` "status karyawan Tidak aktif", `NIK` "NIK karyawan", `COMPANY_CODE` "kode perusahaan", `SIGNER` "penandatangan". Label ini diekspor dari `$lib/paklaring` sebagai `REQUIREMENT_LABELS` bersama tipe `PaklaringRequirement`.

- [ ] **Step 8: Run `bun run db:generate`**, lalu test Step 5. Expected: migrasi hanya membuat enum dan tabel `paklaring`; test PASS.
- [ ] **Step 9: Tulis test API, lihat gagal, lalu buat route**

  `POST` → 201 `{ id }`, `PUT` dan `DELETE` → `{ ok: true }`. Test: siklus penuh akuntan, viewer 403 di ketiga method, tanpa login 401, id karyawan `'abc'` 404, input salah 400 dengan `error.fields`.

- [ ] **Step 10: Jalankan semua test paklaring, employees, dan `invoicing-numbering.test.ts`, serta `bun run check`**. Expected: PASS.
- [ ] **Step 11: Commit** `feat(app): paklaring records, numbering and API`

### Task 3: Naskah dan PDF

**Files:**
- Create: `src/lib/server/employees/paklaring-text.ts`, `src/lib/server/employees/paklaring-pdf.ts`, `src/routes/api/employees/[id]/paklaring/pdf/+server.ts`
- Modify: `src/lib/server/company/signers.ts` (`SignedDocTable` menerima tabel `paklaring`), `src/lib/server/invoicing/invoice-pdf.ts` (hanya menambah `export` pada `openSafe`, `asSrc`, `telHref`)
- Test: `tests/unit/paklaring-text.test.ts`, `tests/integration/paklaring-pdf.test.ts`

**Interfaces:**
- Consumes: `PaklaringRow`, `getPaklaring` (Task 2); `getInvoiceCompanyData`, `InvoiceCompanyData`, `signerForDownload`, `createPdfDocument`, `finishPdf`, `pdfResponse`, `formatLongDate`.
- Produces:
  - `interface TextRun { text: string; bold?: boolean }`
  - `tenure(start: string, end: string): string`
  - `paklaringText(p: PaklaringRow, companyName: string): { subject: string; body: TextRun[]; reason: string; confidentiality: string; closing: string }`
  - `drawPaklaringPdf(doc: PDFKit.PDFDocument, d: { company: InvoiceCompanyData; paklaring: PaklaringRow }): void`
  - `GET /api/employees/[id]/paklaring/pdf?signer=`, nama berkas `paklaring-{nomor dengan / menjadi -}.pdf`

- [ ] **Step 1: Tulis test naskah**

```ts
test('lama kerja', () => {
	expect(tenure('2023-03-01', '2026-12-31')).toBe('3 tahun 9 bulan');
	expect(tenure('2024-02-05', '2026-12-12')).toBe('2 tahun 10 bulan');
	expect(tenure('2024-01-15', '2025-01-15')).toBe('1 tahun');
	expect(tenure('2026-12-01', '2026-12-20')).toBe('kurang dari 1 bulan');
});
```

  Ditambah, dengan `plain = body.map((r) => r.text).join('')`:
  - Untuk tiap jenis: `subject`, `plain`, `reason`, `closing` sama persis dengan naskah spec untuk satu karyawan contoh (nilai harapan ditulis lengkap di test), dan bagian tebal sesuai spec.
  - Untuk tiap jenis: gabungan seluruh teks tidak cocok dengan `/dibayar|pesangon|kompensasi|diselesaikan|diserahkan|hak-hak/i`. MISCONDUCT juga tidak memuat "pelanggaran".
  - `reason` memakai alasan khusus bila diisi.
  - DECEASED dengan `ALMH` memakai "Almarhumah" dan "almarhumah" di isi dan kerahasiaan.

- [ ] **Step 2: Lihat gagal, buat `paklaring-text.ts`, jalankan lagi**. Run: `bun --env-file=../.env test tests/unit/paklaring-text.test.ts`. Expected: FAIL lalu PASS. `tenure` dihitung dari bagian tanggal ISO, tanpa `Date`.
- [ ] **Step 3: Tulis test PDF** (pola `invoicing-quotation-pdf.test.ts`; spasi dinormalkan dengan `replace(/\s+/g, ' ')`):

  - Ketujuh jenis dengan checklist bawaan: status 200, `total` 1 halaman, memuat nomor, "14 Desember 2026", nama, NIK, perihal, nama penandatangan, dan "Verifikasi keabsahan".
  - Tidak memuat "Divisi" atau "Status Kepegawaian".
  - DECEASED `ALMH`: memuat "Nama Lengkap (Almh.)", nama ahli waris, dan "dari Almh.".
  - Checklist kosong: tidak memuat "SERAH TERIMA". Perusahaan tanpa email: tidak memuat "Verifikasi keabsahan".
  - Isi terpanjang (Review Focus 4): `total` tepat 2, dan halaman yang memuat "Hormat kami," juga memuat nama penandatangan.
  - `?signer=` diingat di `lastSignerId`. Penandatangan itu dihapus: unduhan berikutnya memakai penandatangan pertama. Semua dihapus: 422 `missing_signer`, "Tambahkan penandatangan di Pengaturan Perusahaan sebelum mengunduh paklaring".
  - Nama berkas `paklaring-001-UJI-HRD-SKK-XII-2026.pdf`. Viewer 403. Tanpa surat 404.

- [ ] **Step 4: Lihat gagal, lalu buat `drawPaklaringPdf` dan route**

  Ukuran, warna, dan susunan dari CSS template (`paklaring.html`): margin `INVOICE_MARGIN`, kolom kanan 205pt, isi 8,5pt, label 7pt, judul 14pt, kotak kerahasiaan 300pt, tanda tangan 40pt. Status: Selesai `#1a8a5a`, Belum `#c0392b`, Tidak Berlaku `#999999`. Watermark digambar seperti `drawDocumentPdf`, di setiap halaman.
  Paragraf isi rata kiri-kanan dengan kata tebal di tengah kalimat tidak didukung `continued` + `justify` PDFKit, jadi ditata sendiri: pecah run menjadi kata (kata yang menyambung antar-run, seperti "**Engineer**.", tetap satu), susun baris dengan mengukur lebar, lalu bagi sisa lebar rata ke spasi pada semua baris kecuali yang terakhir.
  Setiap bagian diukur dulu dan pindah halaman bila tidak muat. Penutup dan tanda tangan selalu satu halaman. Kaki surat digambar di halaman terakhir dengan margin bawah halaman sementara 0, agar PDFKit tidak menambah halaman kosong.

- [ ] **Step 5: Jalankan test PDF dan `tests/integration/invoicing-*pdf*.test.ts`**. Expected: PASS.
- [ ] **Step 6: Periksa visual.** Tulis PDF RESIGN dan DECEASED ke folder scratch dengan logo, watermark, dan tanda tangan dari folder template, lalu bandingkan dengan `output/paklaring-1-resign.pdf` dan `paklaring-7-meninggal.pdf`. Expected: susunan sama, tanpa tumpang tindih. Perbaiki bila tidak.
- [ ] **Step 7: Run `bun run check`, lalu commit** `feat(app): paklaring PDF`

### Task 4: Halaman

**Files:**
- Create: `src/lib/components/PaklaringForm.svelte`, `src/lib/components/PaklaringSection.svelte`, `src/routes/(app)/employees/[id]/paklaring/+page.server.ts` dan `+page.svelte`
- Modify: `src/routes/(app)/employees/[id]/+page.server.ts` dan `+page.svelte`, `src/routes/(app)/employees/+page.svelte`
- Test: `tests/integration/employees-pages.test.ts`, `tests/e2e/paklaring.spec.ts`

**Interfaces:**
- Consumes: semua Produces Task 2 dan 3; `SignerPdfButton`, `DeleteDocumentDialog`, `FormState`, `DateField`, `SimpleSelect`.
- Produces: load detail → `{ employee, paklaring: PaklaringRow | null, missing: PaklaringRequirement[], signers }`. Load form → `{ employee, paklaring, city: string }`.

- [ ] **Step 1: Tulis test load**: detail mengembalikan `paklaring` dan `missing`; form mengisi `city` dari surat terakhir perusahaan; form menghasilkan 422 bila syarat kurang, 404 untuk id tidak dikenal, 403 untuk viewer.
- [ ] **Step 2: Lihat gagal, buat kedua load, jalankan lagi**. Expected: FAIL lalu PASS.
- [ ] **Step 3: Tulis E2E `paklaring.spec.ts`**

  Login dan kode perusahaan seperti `invoicing-smoke.spec.ts`. Penandatangan dibuat lewat halaman Pengaturan Perusahaan. Karyawan dibuat lewat `page.request.post('/api/employees')`, Tidak aktif, tanpa NIK.
  1. Detail menampilkan "NIK karyawan" sebagai syarat yang kurang, dan "Buat paklaring" belum ada. Isi NIK lewat Ubah.
  2. "Buat paklaring": pilih Meninggal Dunia → isian ahli waris muncul dan checklist berganti. Kembali ke Pengunduran Diri → isian hilang. Isi kota, simpan. Detail menampilkan nomor berpola `/HRD/SKK/`.
  3. "Unduh PDF" menghasilkan unduhan berawalan `paklaring-`.
  4. Ubah kota; nomor tetap. Daftar menampilkan label "Paklaring".
  5. Hapus paklaring lewat dialog; tombol "Buat paklaring" kembali.

- [ ] **Step 4: Buat komponen dan halaman** sesuai bagian Layar di spec

  - `PaklaringSection` tampil hanya untuk karyawan Tidak aktif. Syarat yang kurang ditulis dengan `REQUIREMENT_LABELS`: `NIK` bertaut ke halaman ubah karyawan, `COMPANY_CODE` dan `SIGNER` ke `/settings/company` (hanya Admin yang bisa membukanya, jadi Akuntan melihat "minta Admin melengkapi").
  - Form: judul "Buat Paklaring" / "Ubah Paklaring", `POST` atau `PUT`, lalu kembali ke detail. Ganti jenis memakai `handoverAfterKindChange`. Kesalahan `handover` tampil di bawah daftar. Baris punya `aria-label` "Serah terima {n}", "Status serah terima {n}", dan "Hapus baris {n}". Tombol tambah nonaktif pada 10 baris.
  - Dialog hapus: judul "Hapus paklaring", note "Nomor surat ini tidak akan dipakai lagi."
  - Daftar: `Badge variant="outline"` "Paklaring" di samping status bila `hasPaklaring`.

- [ ] **Step 5: Verifikasi.** Run: `bun run check && bun run test && bunx playwright test tests/e2e/employees.spec.ts tests/e2e/paklaring.spec.ts`. Expected: semua PASS. Lihat tangkapan layar detail dan form.
- [ ] **Step 6: Commit** `feat(app): paklaring pages`
