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
	await page.getByLabel('Email').fill('karyawan@contoh.co.id');
	await page.getByLabel('Jabatan').fill('Developer');
	await typeDate(page, 'Tanggal masuk', '01032024');
	await page.getByLabel('Gaji pokok (Rp)').fill('8000000');
	await page.getByLabel('Tunjangan (Rp)').fill('1500000');
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page).toHaveURL(/\/employees\/[0-9a-f-]{36}$/);
	await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
	await expect(page.getByText('Rp 8.000.000,00')).toBeVisible();
	await expect(page.getByText('Rp 1.500.000,00')).toBeVisible();
	await expect(page.getByText('Aktif', { exact: true })).toBeVisible();

	// --- Ubah menjadi Tidak aktif ---
	await page.getByRole('link', { name: 'Ubah' }).click();
	await expect(page.getByLabel('Gaji pokok (Rp)')).toHaveValue('8000000');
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
