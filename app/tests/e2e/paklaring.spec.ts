import { expect, test } from '@playwright/test';
import { E2E_PASSWORD } from '../../playwright.config';

const NAME = 'Siti Paklaring';
const COMPANY = 'PT Uji Paklaring';
let companyId: string | null = null;

// Perusahaan sendiri: kode dan penandatangan di perusahaan seed dipakai test lain yang berjalan bersamaan.
test.afterEach(async ({ page }) => {
	if (!companyId) return;
	const res = await page.request.delete(`/api/companies/${companyId}`, { data: { confirmName: COMPANY } });
	expect(res.ok()).toBe(true);
	companyId = null;
});

test('complete NIK, create a paklaring, download, edit, then delete it', async ({ page }) => {
	await page.goto('/login');
	await page.getByLabel('Email').fill('admin@pembukuan.local');
	await page.getByLabel('Password').fill(E2E_PASSWORD);
	await page.getByRole('button', { name: 'Masuk' }).click();
	await expect(page).toHaveURL(/\/dashboard$/);

	// --- Persiapan: kode perusahaan dan penandatangan ---
	companyId = (await (await page.request.post('/api/companies', { data: { name: COMPANY } })).json()).id;
	expect((await page.request.post('/api/companies/switch', { data: { companyId } })).ok()).toBe(true);
	await page.goto('/settings/company');
	await page.getByLabel('Kode perusahaan').fill('E2E');
	await page.getByLabel('Email paklaring').fill('contact@contoh.co.id');
	await page.getByRole('button', { name: 'Simpan' }).first().click();
	await expect(page.getByText('Data perusahaan disimpan.')).toBeVisible();
	await page.reload();
	await expect(page.getByLabel('Email paklaring')).toHaveValue('contact@contoh.co.id');
	await page.getByRole('button', { name: 'Tambah Penandatangan' }).click();
	await page.getByRole('dialog').getByLabel('Nama').fill('Penanda Paklaring');
	await page.getByRole('dialog').getByRole('button', { name: 'Simpan' }).click();
	await expect(page.getByText('Penanda Paklaring')).toBeVisible();
	const created = await page.request.post('/api/employees', {
		data: { name: NAME, email: 'mantan@contoh.co.id', position: 'Admin', joinDate: '2023-03-01', status: 'INACTIVE', endDate: '2026-09-30', baseSalary: '5000000' }
	});
	const { id } = await created.json();

	// --- Syarat yang kurang: NIK ---
	await page.goto(`/employees/${id}`);
	await expect(page.getByRole('link', { name: 'NIK karyawan' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Buat paklaring' })).toHaveCount(0);
	await page.getByRole('link', { name: 'NIK karyawan' }).click();
	await page.getByLabel('NIK').fill('E2E-001');
	await page.getByRole('button', { name: 'Simpan' }).click();

	// --- Buat ---
	await page.getByRole('link', { name: 'Buat paklaring' }).click();
	await expect(page.getByRole('heading', { name: 'Buat Paklaring' })).toBeVisible();
	const pickKind = async (name: string) => {
		await page.getByLabel('Jenis').click();
		await page.getByRole('option', { name }).click();
	};
	await pickKind('Meninggal Dunia');
	await expect(page.getByLabel('Nama ahli waris')).toBeVisible();
	await expect(page.getByLabel('Serah terima 6', { exact: true })).toHaveValue('Knowledge transfer (diambil alih oleh tim)');
	await pickKind('Pengunduran Diri');
	await expect(page.getByLabel('Nama ahli waris')).toHaveCount(0);
	await expect(page.getByLabel('Serah terima 6', { exact: true })).toHaveValue('Dokumentasi teknis & knowledge transfer ke tim');
	await page.getByRole('button', { name: 'Hapus baris 6' }).click();
	await expect(page.getByLabel('Serah terima 6', { exact: true })).toHaveCount(0);
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page.getByText('Kota wajib diisi')).toBeVisible();
	await page.getByLabel('Kota').fill('Bandung');
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page).toHaveURL(new RegExp(`/employees/${id}$`));
	const number = page.getByText(/^\d{3}\/E2E\/HRD\/SKK\/[IVX]+\/\d{4}$/);
	await expect(number).toBeVisible();
	const letterNo = await number.innerText();

	// --- Unduh ---
	const download = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Unduh PDF' }).click();
	expect((await download).suggestedFilename()).toBe(`paklaring-${letterNo.replaceAll('/', '-')}.pdf`);

	// --- Ubah: nomor tetap ---
	await page.goto(`/employees/${id}`);
	await page.getByRole('link', { name: 'Ubah paklaring' }).click();
	await expect(page.getByLabel('Kota')).toHaveValue('Bandung');
	await page.getByLabel('Kota').fill('Jakarta');
	await page.getByRole('button', { name: 'Simpan' }).click();
	await expect(page).toHaveURL(new RegExp(`/employees/${id}$`));
	await expect(number).toHaveText(letterNo);

	await page.goto('/employees');
	await expect(page.getByRole('row').filter({ hasText: NAME }).getByText('Paklaring', { exact: true })).toBeVisible();

	// --- Hapus ---
	await page.goto(`/employees/${id}`);
	await page.getByRole('button', { name: 'Hapus paklaring' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Hapus' }).click();
	await expect(page.getByRole('link', { name: 'Buat paklaring' })).toBeVisible();
	await expect(number).toHaveCount(0);
});
