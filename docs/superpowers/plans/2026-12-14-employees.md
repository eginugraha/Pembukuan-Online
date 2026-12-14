# Data Karyawan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menu Data Karyawan: daftar, tambah, detail, ubah, dan hapus, terpisah per perusahaan dan tidak terkait laporan keuangan.

**Architecture:** Satu tabel `employees`, satu skema Zod yang dipakai form dan API, satu service, lalu route API dan halaman tipis di atasnya. Halaman mengikuti pola Piutang & Hutang (`invoicing/ar-ap`). Status tidak disimpan, melainkan diturunkan dari `end_date`.

**Tech Stack:** SvelteKit, Svelte 5, Drizzle, PostgreSQL, Zod 4, bun:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-employees-design.md`

## Global Constraints

- Semua path relatif ke `app/`, dan semua perintah dijalankan dari sana. Postgres harus hidup (`docker compose up -d db`).
- Teks antarmuka dan pesan kesalahan dalam Bahasa Indonesia. Tidak ada dependensi baru.
- Semua halaman dan API: minimal role `accountant`. Viewer mendapat 403.
- Setiap query dibatasi `companyId` dan `deleted_at IS NULL`. Selain itu 404 "Karyawan tidak ditemukan".
- Nominal berupa string desimal (`moneyString`), tanggal `YYYY-MM-DD`.
- Kerjakan di branch `feat/employees`, bukan `main`.

## Review Focus

1. Status Tidak aktif tanpa tanggal berhenti, sementara isian lain juga salah: semua pesan tampil bersamaan. Refine objek Zod biasanya dilewati bila ada field gagal (Task 1).
2. Status dikembalikan ke Aktif padahal tanggal berhenti masih terkirim: tersimpan kosong (Task 1).
3. Karyawan yang sudah dihapus dibuka, diubah, atau dihapus lagi lewat alamat lama: 404 (Task 1, 3).
4. Gaji diketik dengan titik ribuan (`8.000.000`): ditolak dengan pesan, bukan tersimpan sebagai angka lain (Task 1).
5. ID bukan UUID di alamat: 404, bukan 500 (Task 2, 3).

---

### Task 1: Skema, tabel, dan service

**Files:**
- Create: `src/lib/schemas/employee.ts`, `src/lib/server/employees/service.ts`
- Modify: `src/lib/server/db/schema.ts` (setelah `contacts`)
- Create (hasil generate): `drizzle/migrations/0020_*.sql` beserta meta
- Test: `tests/unit/employee-schema.test.ts`, `tests/integration/employees.test.ts`

**Interfaces:**
- Consumes: `requiredText`, `emailField`, `isoDate`, `moneyString` dari `schemas/common`; `notFound` dari `server/api`.
- Produces, `$lib/schemas/employee`:
  - `EmployeeInput` (skema Zod) dan tipe hasil parse `EmployeeInput = { name: string; email: string; position: string; joinDate: string; status: EmployeeStatus; endDate: string | null; baseSalary: string; allowance: string }`
  - `type EmployeeStatus = 'ACTIVE' | 'INACTIVE'`
  - `EMPLOYEE_STATUS_LABELS = { ACTIVE: 'Aktif', INACTIVE: 'Tidak aktif' }`
- Produces, `$lib/server/employees/service`:
  - `interface EmployeeListItem { id: string; name: string; email: string; position: string; joinDate: string; endDate: string | null; status: EmployeeStatus }`
  - `interface EmployeeRow extends EmployeeListItem { baseSalary: string; allowance: string }`
  - `listEmployees(companyId: string): Promise<EmployeeListItem[]>` (urut nama, tanpa gaji)
  - `getEmployee(companyId: string, id: string): Promise<EmployeeRow>`
  - `createEmployee(companyId: string, input: EmployeeInput): Promise<{ id: string }>`
  - `updateEmployee(companyId: string, id: string, input: EmployeeInput): Promise<void>`
  - `deleteEmployee(companyId: string, id: string): Promise<void>` (mengisi `deletedAt`)

- [ ] **Step 1: Tulis test unit skema**

```ts
import { expect, test } from 'bun:test';
import { EmployeeInput } from '../../src/lib/schemas/employee';
import { fieldErrors } from '../../src/lib/forms/validation';

const valid = { name: 'Budi', email: 'budi@contoh.co.id', position: 'Developer', joinDate: '2024-03-01', status: 'ACTIVE', endDate: '', baseSalary: '8000000', allowance: '' };
const errors = (o: object) => fieldErrors(EmployeeInput, { ...valid, ...o });

test('karyawan aktif valid, tunjangan kosong menjadi 0', () => {
	expect(EmployeeInput.parse(valid)).toMatchObject({ endDate: null, allowance: '0' });
});
test('tidak aktif wajib punya tanggal berhenti, juga saat field lain salah', () => {
	expect(errors({ status: 'INACTIVE' })).toEqual({ endDate: 'Tanggal berhenti wajib diisi' });
	expect(errors({ status: 'INACTIVE', name: '' })).toEqual({ name: 'Nama wajib diisi', endDate: 'Tanggal berhenti wajib diisi' });
});
test('tanggal berhenti tidak boleh sebelum tanggal masuk, hari yang sama boleh', () => {
	expect(errors({ status: 'INACTIVE', endDate: '2024-02-29' })).toEqual({ endDate: 'Tanggal berhenti tidak boleh sebelum tanggal masuk' });
	expect(errors({ status: 'INACTIVE', endDate: '2024-03-01' })).toEqual({});
});
test('kembali aktif mengosongkan tanggal berhenti', () => {
	expect(EmployeeInput.parse({ ...valid, endDate: '2025-01-01' }).endDate).toBeNull();
});
test('isian wajib dan format nominal', () => {
	expect(errors({ name: ' ', email: '', position: '', joinDate: '', baseSalary: '' })).toEqual({
		name: 'Nama wajib diisi', email: 'Email wajib diisi', position: 'Jabatan wajib diisi',
		joinDate: 'Tanggal masuk wajib diisi', baseSalary: 'Gaji pokok wajib diisi'
	});
	expect(errors({ email: 'budi' })).toEqual({ email: 'Format email tidak valid' });
	for (const v of ['8.000.000', '-1']) {
		expect(Object.keys(errors({ baseSalary: v, allowance: v })).sort()).toEqual(['allowance', 'baseSalary']);
	}
	expect(errors({ baseSalary: '0' })).toEqual({});
});
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `bun run test:unit`
Expected: FAIL, modul `schemas/employee` tidak ditemukan.

- [ ] **Step 3: Buat `src/lib/schemas/employee.ts`**

Nama dan jabatan maks. 200 karakter. Aturan tanggal berhenti memakai refinement objek dengan `path: ['endDate']` dan opsi `when` Zod 4, agar tetap berjalan ketika field lain gagal. Perbandingan urutan tanggal hanya dilakukan bila kedua tanggal berformat valid. `transform` terakhir menjadikan `endDate` null bila `ACTIVE`.

- [ ] **Step 4: Jalankan `bun run test:unit`**

Expected: PASS.

- [ ] **Step 5: Tulis test integrasi service**

Awali dengan `beforeEach(resetDb)` dan `makeCompany` dari `factory.ts`. Helper `input(over = {})` mengembalikan `EmployeeInput.parse({ ...valid, ...over })` dengan `valid` yang sama seperti Step 1.

```ts
test('tambah, daftar urut nama tanpa gaji, baca, ubah', async () => {
	const { companyId } = await makeCompany();
	const { id } = await createEmployee(companyId, input({ allowance: '1500000' }));
	await createEmployee(companyId, input({ name: 'Andi' }));
	const list = await listEmployees(companyId);
	expect(list.map((e) => e.name)).toEqual(['Andi', 'Budi']);
	expect(list[0]).not.toHaveProperty('baseSalary');
	expect(list[0]).not.toHaveProperty('allowance');
	expect(await getEmployee(companyId, id)).toMatchObject({ status: 'ACTIVE', endDate: null, baseSalary: '8000000.00', allowance: '1500000.00' });

	await updateEmployee(companyId, id, input({ status: 'INACTIVE', endDate: '2026-09-30' }));
	expect(await getEmployee(companyId, id)).toMatchObject({ status: 'INACTIVE', endDate: '2026-09-30', allowance: '0.00' });
	await updateEmployee(companyId, id, input({ endDate: '2026-09-30' }));
	expect(await getEmployee(companyId, id)).toMatchObject({ status: 'ACTIVE', endDate: null });
});

test('karyawan terhapus hilang dari aplikasi tetapi barisnya tetap ada', async () => {
	const { companyId } = await makeCompany();
	const { id } = await createEmployee(companyId, input());
	await deleteEmployee(companyId, id);
	expect(await listEmployees(companyId)).toEqual([]);
	await expect(getEmployee(companyId, id)).rejects.toMatchObject({ status: 404 });
	await expect(updateEmployee(companyId, id, input())).rejects.toMatchObject({ status: 404 });
	await expect(deleteEmployee(companyId, id)).rejects.toMatchObject({ status: 404 });
	expect(await db.select().from(employees)).toHaveLength(1);
});

test('terpisah per perusahaan', async () => {
	const a = await makeCompany('PT A');
	const b = await makeCompany('PT B');
	const { id } = await createEmployee(a.companyId, input());
	expect(await listEmployees(b.companyId)).toEqual([]);
	await expect(getEmployee(b.companyId, id)).rejects.toMatchObject({ status: 404 });
	await expect(updateEmployee(b.companyId, id, input())).rejects.toMatchObject({ status: 404 });
	await expect(deleteEmployee(b.companyId, id)).rejects.toMatchObject({ status: 404 });
});

test('database menolak tanggal terbalik dan nominal negatif', async () => {
	const { companyId } = await makeCompany();
	const row = { companyId, name: 'X', email: 'x@y.id', position: 'P', joinDate: '2024-03-01', baseSalary: '1' };
	for (const bad of [{ endDate: '2024-02-01' }, { baseSalary: '-1' }, { allowance: '-1' }]) {
		await expect(db.insert(employees).values({ ...row, ...bad }).execute()).rejects.toThrow();
	}
});
```

- [ ] **Step 6: Tambahkan tabel `employees` dan buat migrasi**

Kolom memakai helper `money`, `day`, dan `createdAt` yang ada: `id`, `companyId` (FK cascade), `name` text, `email` text, `position` text, `joinDate` day, `endDate` day nullable, `baseSalary` money, `allowance` money default `'0'`, `deletedAt`, `createdAt`. Semua `notNull` kecuali `endDate` dan `deletedAt`.
Check: `employees_end_after_join_ck` (`end_date IS NULL OR end_date >= join_date`) dan `employees_amounts_ck` (`base_salary >= 0 AND allowance >= 0`). Index pada `company_id`.

Run: `bun run db:generate`
Expected: satu berkas `0020_*.sql` yang hanya berisi pembuatan `employees`, FK, dan index-nya. Bila ada perubahan tabel lain, berhenti dan laporkan.

- [ ] **Step 7: Implementasikan service sesuai Interfaces**

`listEmployees` memilih kolom secara eksplisit. `status` dihitung dari `endDate === null`.

- [ ] **Step 8: Jalankan `bun run test` dan `bun run check`**

Expected: PASS tanpa kesalahan tipe baru.

- [ ] **Step 9: Commit**

```bash
git add src/lib/schemas/employee.ts src/lib/server/employees src/lib/server/db/schema.ts drizzle tests
git commit -m "feat(app): employee table, schema and service"
```

### Task 2: API

**Files:**
- Create: `src/routes/api/employees/+server.ts`, `src/routes/api/employees/[id]/+server.ts`
- Test: `tests/integration/employees-api.test.ts`

**Interfaces:**
- Consumes: service dan `EmployeeInput` dari Task 1; `apiHandler`, `parseJson`, `requireRole`, `parseId(id, 'Karyawan')`.
- Produces: `GET /api/employees` → `{ employees: EmployeeListItem[] }`; `POST` → 201 `{ id }`; `GET /api/employees/[id]` → `{ employee: EmployeeRow }`; `PUT` dan `DELETE` → `{ ok: true }`.

- [ ] **Step 1: Tulis test** memakai `fakeEvent`, `call`, `addMember`, dan `contextFor`:

  - `akuntan dapat menjalankan seluruh siklus`: POST 201, GET daftar berisi 1, GET id `employee.baseSalary === '8000000.00'`, PUT dengan `position: 'Lead'` 200 dan terbaca kembali, DELETE 200, GET id 404.
  - `viewer ditolak di semua method`: kelima handler menghasilkan 403. Tanpa login (`ctx: null`) 401.
  - `input salah`: POST dengan `status: 'INACTIVE'` tanpa `endDate` menghasilkan 400 dan `error.fields.endDate === 'Tanggal berhenti wajib diisi'`.
  - `id tidak dikenal`: GET, PUT, dan DELETE dengan id `'abc'` serta id milik perusahaan lain menghasilkan 404.

- [ ] **Step 2: Jalankan `bun run test`**. Expected: FAIL, modul route tidak ditemukan.
- [ ] **Step 3: Implementasikan kedua route** dengan pola `src/routes/api/invoicing/contacts`, semua method `requireRole(event, 'accountant')`.
- [ ] **Step 4: Jalankan `bun run test`**. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/routes/api/employees tests/integration/employees-api.test.ts
git commit -m "feat(app): employee API routes"
```

### Task 3: Menu dan halaman

**Files:**
- Modify: `src/lib/nav.ts`, `src/lib/components/AppSidebar.svelte` (peta ikon)
- Create: `src/lib/components/EmployeeForm.svelte`
- Create: `+page.server.ts` dan `+page.svelte` di `src/routes/(app)/employees/`, `employees/new/`, `employees/[id]/`, `employees/[id]/edit/`
- Test: `tests/unit/nav.test.ts`, `tests/unit/breadcrumb.test.ts`, `tests/integration/employees-pages.test.ts`, `tests/e2e/employees.spec.ts`

**Interfaces:**
- Consumes: service (Task 1) dan API (Task 2).
- Produces: load daftar → `{ employees }`; detail dan ubah → `{ employee }`; tambah → `{}`. `EmployeeForm` menerima prop `employee?: EmployeeRow`.

- [ ] **Step 1: Tulis test menu dan load**

  - nav: `visibleNav('viewer')` tidak memuat `/employees`, `visibleNav('accountant')` memuatnya, `minRoleForPath('/employees/new')` adalah `'accountant'`.
  - breadcrumb: `labels('/employees')` adalah `['Dashboard', 'Karyawan', 'Data Karyawan']`.
  - load: akuntan mendapat data di daftar, detail, dan ubah. Viewer mendapat 403 di keempat halaman. Detail dan ubah menghasilkan 404 untuk id `'abc'`, karyawan terhapus, dan karyawan perusahaan lain.

- [ ] **Step 2: Jalankan `bun run test`**. Expected: FAIL pada test baru.
- [ ] **Step 3: Tambahkan menu dan empat load**

  Grup `{ label: 'Karyawan', icon: 'employeesGroup' }` setelah Invoicing, berisi `{ label: 'Data Karyawan', href: '/employees', min: 'accountant', icon: 'employees' }`. Petakan ke ikon lucide `briefcase-business` (grup) dan `id-card` (item). Load memakai `requirePageRole(event, 'accountant')` dan `withPageErrors` seperti detail AR/AP.

- [ ] **Step 4: Jalankan `bun run test`**. Expected: PASS.

- [ ] **Step 5: Tulis E2E `tests/e2e/employees.spec.ts`**

  Login seperti `invoicing-smoke.spec.ts`. Isi DateField seperti `datefield.spec.ts:37-39` (klik spinbutton pertama, ketik `DDMMYYYY`). Pakai nama unik `Karyawan E2E`.
  1. `/employees` → "Tambah karyawan". Simpan kosong menampilkan "Nama wajib diisi". Isi semua (masuk `01032024`, gaji `8000000`, tunjangan `1500000`) dan simpan. URL menjadi detail dan tampil `Rp 8.000.000,00`, `Rp 1.500.000,00`, `Aktif`.
  2. "Ubah": "Tanggal berhenti" belum tampil. Pilih status Tidak aktif, isi `30092026`, simpan. Detail menampilkan `Tidak aktif` dan `30/09/2026`.
  3. Di daftar, kolom gaji tidak ada. Filter Aktif menyembunyikan baris, filter Tidak aktif menampilkannya.
  4. Hapus dari detail lewat dialog. URL kembali ke `/employees` dan barisnya hilang.

- [ ] **Step 6: Buat `EmployeeForm.svelte`**

  `FormState` dengan `EmployeeInput`, `FormField`, `Input`, `DateField`, `SimpleSelect`; kerangka Card, Alert, dan tombol Simpan seperti `ArApForm`. Label: Nama, Email, Jabatan, Tanggal masuk, Status, Tanggal berhenti, Gaji pokok (Rp), Tunjangan (Rp). Status awal `ACTIVE`. Tanggal berhenti hanya dirender saat `INACTIVE`, dan nilainya dikosongkan saat status kembali `ACTIVE`. Nominal tersimpan dibuka lewat `D(v).toString()`. POST atau PUT, lalu `goto('/employees/{id}')`.

- [ ] **Step 7: Buat empat halaman**

  - Daftar: judul "Data Karyawan", tombol "Tambah karyawan", `DataTable` dengan kolom Nama, Jabatan, Tanggal masuk, Status, Aksi (Detail, Ubah, Hapus). Email tampil kecil di bawah nama. Pencarian "Cari nama, email, atau jabatan…" mencakup ketiganya. Tanggal memakai `formatDate` dan diurutkan menurut nilai ISO. Filter status Semua/Aktif/Tidak aktif. Teks kosong "Belum ada karyawan."
  - Detail: judul nama, deskripsi jabatan, `crumb` nama, tombol Ubah dan Hapus. Kartu berisi Email, Status, Tanggal masuk, Tanggal berhenti (`—` bila kosong), Gaji pokok, Tunjangan. Nominal ditulis `Rp ${formatIdr(v)}`.
  - Tambah dan ubah: `PageHeader` ("Tambah Karyawan" / "Ubah Karyawan") dan `EmployeeForm`.
  - Badge status: `success` untuk Aktif, `muted` untuk Tidak aktif.
  - Hapus di daftar dan detail memakai `DeleteDocumentDialog`, judul "Hapus karyawan", note "Bila karyawan berhenti bekerja, ubah statusnya menjadi Tidak aktif, jangan dihapus." Pesan sukses di daftar: "Karyawan dihapus."

- [ ] **Step 8: Verifikasi**

Run: `bun run check && bun run test && bunx playwright test tests/e2e/employees.spec.ts`
Expected: semua PASS. E2E memerlukan `docker compose up -d db sidecar`.

- [ ] **Step 9: Commit**

```bash
git add src tests
git commit -m "feat(app): employee pages and navigation"
```
