import { expect, test, type Page } from '@playwright/test';
import { E2E_PASSWORD } from '../../playwright.config';

const NAME = 'Karyawan E2E';

async function typeDate(page: Page, label: string, ddmmyyyy: string) {
	await page.getByRole('group', { name: label }).getByRole('spinbutton').first().click();
	await page.keyboard.type(ddmmyyyy);
}

test('add an employee, mark them inactive, filter the list, then delete', async ({ page }) => {
	await page.goto('/login');
	await page.getByLabel('Email').fill('admin@pembukuan.local');
	await page.getByLabel('Password').fill(E2E_PASSWORD);
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page).toHaveURL(/\/dashboard$/);

	// --- Tambah ---
	await page.goto('/employees');
	await page.getByRole('link', { name: 'Tambah karyawan' }).click();
	await expect(page).toHaveURL(/\/employees\/new$/);
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page.getByText('Nama wajib diisi')).toBeVisible();
	await page.getByLabel('Nama', { exact: true }).fill(NAME);
	await expect(page.getByText('Email wajib diisi')).toHaveCount(0);
	await expect(page.getByText('Jabatan wajib diisi')).toBeVisible();
	await page.getByLabel('Jabatan').click();
	await expect(page.getByRole('option')).toHaveCount(14);
	await page.getByRole('option', { name: 'Backend Developer' }).click();
	// NIK mengikuti tahun masuk, tetapi yang diketik sendiri tidak ditimpa.
	const nik = page.getByLabel('NIK');
	const autofill = page.getByRole('button', { name: 'Isi otomatis' });
	await expect(nik).toHaveValue('');
	await typeDate(page, 'Tanggal masuk', '01032023');
	await expect(nik).toHaveValue(/^2023\d{3}$/);
	await expect(autofill).toHaveCount(0);
	await typeDate(page, 'Tanggal masuk', '01032024');
	await expect(nik).toHaveValue(/^2024\d{3}$/);
	await nik.fill('MANUAL-1');
	await typeDate(page, 'Tanggal masuk', '01032025');
	await expect(nik).toHaveValue('MANUAL-1');
	await typeDate(page, 'Tanggal masuk', '01032024');
	await autofill.click();
	await expect(nik).toHaveValue(/^2024\d{3}$/);
	const suggested = await nik.inputValue();

	// Orang lain lebih dulu memakai nomor itu: pesan muncul, lalu nomor berikutnya tersedia.
	const rival = await page.request.post('/api/employees', {
		data: { name: 'Pesaing Nomor', employeeNo: suggested, email: 'p@contoh.co.id', position: 'Senior Backend Engineer', joinDate: '2024-01-01', status: 'ACTIVE', baseSalary: '1' }
	});
	expect(rival.ok()).toBe(true);
	await page.getByLabel('Gaji pokok (Rp)').fill('8000000');
	await page.getByLabel('Tunjangan (Rp)').fill('1500000');
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page.getByText('NIK ini sudah dipakai karyawan lain')).toBeVisible();
	await autofill.click();
	await expect(nik).toHaveValue(String(Number(suggested) + 1));
	// Jabatan lama di luar daftar tetap tampil saat diubah.
	const rivalId = (await rival.json()).id;
	const other = await page.context().newPage();
	await other.goto(`/employees/${rivalId}/edit`);
	await expect(other.getByLabel('Jabatan')).toContainText('Senior Backend Engineer');
	await other.close();
	await page.request.delete(`/api/employees/${rivalId}`);
	await nik.fill('');
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page).toHaveURL(/\/employees\/[0-9a-f-]{36}$/);
	await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
	await expect(page.getByText('Rp 8.000.000,00')).toBeVisible();
	await expect(page.getByText('Rp 1.500.000,00')).toBeVisible();
	await expect(page.getByText('Aktif', { exact: true })).toBeVisible();

	// --- Ubah menjadi Tidak aktif ---
	await page.getByRole('link', { name: 'Ubah' }).click();
	await expect(page.getByLabel('Gaji pokok (Rp)')).toHaveValue('8000000');
	await expect(page.getByLabel('Jabatan')).toContainText('Backend Developer');
	await expect(nik).toHaveValue('');
	await autofill.click();
	await expect(nik).toHaveValue(/^2024\d{3}$/);
	await expect(autofill).toHaveCount(0);
	await expect(page.getByRole('group', { name: 'Tanggal berhenti' })).toHaveCount(0);
	await page.getByLabel('Status').click();
	await page.getByRole('option', { name: 'Tidak aktif' }).click();
	await typeDate(page, 'Tanggal berhenti', '30092026');
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page).toHaveURL(/\/employees\/[0-9a-f-]{36}$/);
	await expect(page.getByText('Tidak aktif', { exact: true })).toBeVisible();
	await expect(page.getByText('30/09/2026')).toBeVisible();
	const detailUrl = page.url();

	// --- Daftar: tanpa gaji, filter status ---
	await page.goto('/employees');
	const row = page.getByRole('row').filter({ hasText: NAME });
	await expect(row).toBeVisible();
	await expect(page.getByRole('columnheader', { name: 'NIK' })).toBeVisible();
	await expect(row.getByText(/^2024\d{3}$/)).toBeVisible();
	await expect(row).not.toContainText('null');
	await expect(page.getByRole('columnheader', { name: /Gaji|Tunjangan/ })).toHaveCount(0);
	await page.getByLabel('Filter status').click();
	await page.getByRole('option', { name: 'Aktif', exact: true }).click();
	await expect(row).toHaveCount(0);
	await page.getByLabel('Filter status').click();
	await page.getByRole('option', { name: 'Tidak aktif' }).click();
	await expect(row).toBeVisible();

	// --- Hapus dari detail ---
	await page.goto(detailUrl);
	await page.getByRole('button', { name: 'Hapus' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Hapus' }).click();
	await expect(page).toHaveURL(/\/employees$/);
	await expect(page.getByRole('heading', { name: 'Data Karyawan' })).toBeVisible();
	await expect(row).toHaveCount(0);
});
