import { beforeEach, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { defaultHandover } from '../../src/lib/paklaring';
import { EmployeeInput } from '../../src/lib/schemas/employee';
import { PaklaringInput } from '../../src/lib/schemas/paklaring';
import { createSigner, deleteSigner } from '../../src/lib/server/company/signers';
import { db } from '../../src/lib/server/db';
import { companies } from '../../src/lib/server/db/schema';
import { createEmployee, deleteEmployee, getEmployee, listEmployees, updateEmployee } from '../../src/lib/server/employees/service';
import {
	createPaklaring,
	deletePaklaring,
	findPaklaring,
	getPaklaring,
	lastPaklaringCity,
	missingRequirements,
	updatePaklaring
} from '../../src/lib/server/employees/paklaring';
import { nextDocumentNumber } from '../../src/lib/server/invoicing/numbering';
import { makeCompany } from './factory';
import { resetDb } from './db';

beforeEach(resetDb);

let seq = 0;
const employee = (over: object = {}) =>
	EmployeeInput.parse({ name: 'Siti Aminah', employeeNo: `E-${++seq}`, email: 'siti@contoh.co.id', position: 'Admin', joinDate: '2023-03-01', status: 'INACTIVE', endDate: '2026-12-31', baseSalary: '5000000', ...over });
const letter = (over: object = {}) =>
	PaklaringInput.parse({ kind: 'RESIGN', issueDate: '2026-12-14', city: 'Bandung', handover: defaultHandover('RESIGN'), ...over });

async function setup() {
	const { companyId } = await makeCompany();
	const signerId = await createSigner(companyId, { name: 'Egi', title: 'Director' });
	const data = employee();
	const { id } = await createEmployee(companyId, data);
	return { companyId, signerId, id, data };
}

test('surat dibuat bernomor, dengan salinan data karyawan', async () => {
	const { companyId, id, data } = await setup();
	expect(await findPaklaring(companyId, id)).toBeNull();
	expect(await lastPaklaringCity(companyId)).toBe('');
	expect((await listEmployees(companyId))[0].hasPaklaring).toBe(false);
	await createPaklaring(companyId, id, letter());
	expect(await getPaklaring(companyId, id)).toMatchObject({
		...letter(),
		letterNo: '001/UJI/HRD/SKK/XII/2026',
		employeeName: 'Siti Aminah',
		employeeNo: data.employeeNo,
		employeePosition: 'Admin',
		employeeEmail: 'siti@contoh.co.id',
		joinDate: '2023-03-01',
		endDate: '2026-12-31',
		lastSignerId: null
	});
	expect((await listEmployees(companyId))[0].hasPaklaring).toBe(true);
	expect(await lastPaklaringCity(companyId)).toBe('Bandung');
});

test('syarat yang kurang disebutkan dan menolak pembuatan', async () => {
	const { companyId, id, signerId } = await setup();
	const missing = async (employeeId: string) => missingRequirements(companyId, await getEmployee(companyId, employeeId));
	expect(await missing(id)).toEqual([]);

	const { id: active } = await createEmployee(companyId, employee({ status: 'ACTIVE', endDate: '', employeeNo: '' }));
	expect(await missing(active)).toEqual(['INACTIVE', 'NIK']);
	await db.update(companies).set({ code: null }).where(eq(companies.id, companyId));
	await deleteSigner(companyId, signerId);
	expect(await missing(id)).toEqual(['COMPANY_CODE', 'SIGNER']);
	await expect(createPaklaring(companyId, id, letter())).rejects.toMatchObject({
		status: 422,
		code: 'paklaring_not_ready',
		message: 'Paklaring belum bisa dibuat. Lengkapi dulu: kode perusahaan, penandatangan'
	});
	expect(await findPaklaring(companyId, id)).toBeNull();
});

test('satu surat per karyawan, juga saat dibuat bersamaan, tanpa nomor terlewat', async () => {
	const { companyId, id } = await setup();
	const results = await Promise.allSettled([createPaklaring(companyId, id, letter()), createPaklaring(companyId, id, letter())]);
	expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
	expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { status: 409, code: 'paklaring_exists' } });
	const { id: next } = await createEmployee(companyId, employee());
	await createPaklaring(companyId, next, letter());
	expect((await getPaklaring(companyId, next)).letterNo).toBe('002/UJI/HRD/SKK/XII/2026');
});

test('nomor tetap saat diubah, tidak dipakai ulang, dan mulai lagi tiap tahun', async () => {
	const { companyId, id } = await setup();
	await createPaklaring(companyId, id, letter());
	await updatePaklaring(companyId, id, letter({ issueDate: '2027-01-05' }));
	expect(await getPaklaring(companyId, id)).toMatchObject({ letterNo: '001/UJI/HRD/SKK/XII/2026', issueDate: '2027-01-05' });

	await deletePaklaring(companyId, id);
	await createPaklaring(companyId, id, letter());
	expect((await getPaklaring(companyId, id)).letterNo).toBe('002/UJI/HRD/SKK/XII/2026');

	const { id: next } = await createEmployee(companyId, employee());
	await createPaklaring(companyId, next, letter({ issueDate: '2027-01-05' }));
	expect((await getPaklaring(companyId, next)).letterNo).toBe('001/UJI/HRD/SKK/I/2027');
	const invoiceNo = await db.transaction((tx) => nextDocumentNumber(tx, companyId, { kind: 'INV', issueDate: '2026-12-14', companyCode: 'UJI', contactCode: 'PLG' }));
	expect(invoiceNo).toBe('001/UJI-PLG/INV/XII/2026');
});

test('salinan data hanya diperbarui saat surat disimpan ulang', async () => {
	const { companyId, id, data } = await setup();
	await createPaklaring(companyId, id, letter());
	await updateEmployee(companyId, id, { ...data, name: 'Siti Aminah, S.E.' });
	expect((await getPaklaring(companyId, id)).employeeName).toBe('Siti Aminah');
	await updatePaklaring(companyId, id, letter());
	expect((await getPaklaring(companyId, id)).employeeName).toBe('Siti Aminah, S.E.');
});

test('jenis Meninggal yang diubah ke jenis lain kehilangan data ahli waris', async () => {
	const { companyId, id } = await setup();
	await createPaklaring(companyId, id, letter({ kind: 'DECEASED', honorific: 'ALMH', recipientName: 'Budi', recipientRelation: 'Suami', recipientPhone: '0812' }));
	expect(await getPaklaring(companyId, id)).toMatchObject({ honorific: 'ALMH', recipientName: 'Budi', recipientPhone: '0812' });
	await updatePaklaring(companyId, id, letter());
	expect(await getPaklaring(companyId, id)).toMatchObject({ kind: 'RESIGN', honorific: null, recipientName: null, recipientRelation: null, recipientPhone: null });
});

test('karyawan yang punya paklaring tidak bisa diaktifkan kembali', async () => {
	const { companyId, id, data } = await setup();
	await createPaklaring(companyId, id, letter());
	const active = { ...data, status: 'ACTIVE' as const, endDate: null };
	await expect(updateEmployee(companyId, id, active)).rejects.toMatchObject({
		status: 409,
		code: 'has_paklaring',
		field: 'status',
		message: 'Hapus paklaring karyawan ini sebelum mengaktifkannya kembali'
	});
	await deletePaklaring(companyId, id);
	await updateEmployee(companyId, id, active);
	expect((await getEmployee(companyId, id)).status).toBe('ACTIVE');
});

test('karyawan terhapus, perusahaan lain, dan surat yang belum ada menghasilkan 404', async () => {
	const { companyId, id } = await setup();
	for (const op of [() => getPaklaring(companyId, id), () => updatePaklaring(companyId, id, letter()), () => deletePaklaring(companyId, id)]) {
		await expect(op()).rejects.toMatchObject({ status: 404 });
	}
	await createPaklaring(companyId, id, letter());
	const other = (await makeCompany('PT Lain')).companyId;
	await createSigner(other, { name: 'X', title: null });
	const all = (c: string) => [() => getPaklaring(c, id), () => createPaklaring(c, id, letter()), () => updatePaklaring(c, id, letter()), () => deletePaklaring(c, id)];
	for (const op of all(other)) await expect(op()).rejects.toMatchObject({ status: 404 });
	await deleteEmployee(companyId, id);
	for (const op of all(companyId)) await expect(op()).rejects.toMatchObject({ status: 404 });
});
