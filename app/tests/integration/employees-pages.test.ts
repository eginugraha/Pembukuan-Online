import { beforeEach, expect, test } from 'bun:test';
import { EmployeeInput } from '../../src/lib/schemas/employee';
import { defaultHandover } from '../../src/lib/paklaring';
import { PaklaringInput } from '../../src/lib/schemas/paklaring';
import { createSigner } from '../../src/lib/server/company/signers';
import { createPaklaring } from '../../src/lib/server/employees/paklaring';
import { load as paklaringLoad } from '../../src/routes/(app)/employees/[id]/paklaring/+page.server';
import { createEmployee, deleteEmployee } from '../../src/lib/server/employees/service';
import { load as listLoad } from '../../src/routes/(app)/employees/+page.server';
import { load as newLoad } from '../../src/routes/(app)/employees/new/+page.server';
import { load as detailLoad } from '../../src/routes/(app)/employees/[id]/+page.server';
import { load as editLoad } from '../../src/routes/(app)/employees/[id]/edit/+page.server';
import { addMember, contextFor, makeCompany, makeUser } from './factory';
import { fakeEvent } from './event';
import { resetDb } from './db';

beforeEach(resetDb);

const input = EmployeeInput.parse({ name: 'Budi', email: 'budi@contoh.co.id', position: 'Developer', joinDate: '2024-03-01', status: 'ACTIVE', baseSalary: '8000000' });

async function setup(role: 'accountant' | 'viewer') {
	const { companyId } = await makeCompany();
	const u = await makeUser();
	await addMember(u.id, companyId, role);
	const ctx = await contextFor(u);
	const run = async (load: unknown, id?: string) =>
		(load as (e: unknown) => Promise<Record<string, unknown>>)(fakeEvent({ ctx, params: id ? { id } : {} }));
	return { companyId, run };
}

test('akuntan mendapat data di daftar, detail, dan ubah', async () => {
	const { companyId, run } = await setup('accountant');
	const { id } = await createEmployee(companyId, { ...input, employeeNo: '2024007' });
	expect((await run(listLoad)).employees).toMatchObject([{ id, name: 'Budi', employeeNo: '2024007' }]);
	expect(await run(newLoad)).toEqual({ nextSequence: 8 });
	expect(await run(editLoad, id)).toMatchObject({ nextSequence: 8 });
	for (const load of [detailLoad, editLoad]) {
		expect((await run(load, id)).employee).toMatchObject({ id, baseSalary: '8000000.00' });
	}
});

test('viewer ditolak di semua halaman', async () => {
	const { companyId, run } = await setup('viewer');
	const { id } = await createEmployee(companyId, input);
	for (const load of [listLoad, newLoad, detailLoad, editLoad, paklaringLoad]) {
		await expect(run(load, id)).rejects.toMatchObject({ status: 403 });
	}
});

test('detail dan ubah 404 untuk id tidak valid, terhapus, atau milik perusahaan lain', async () => {
	const { companyId, run } = await setup('accountant');
	const { id: deleted } = await createEmployee(companyId, input);
	await deleteEmployee(companyId, deleted);
	const { id: foreign } = await createEmployee((await makeCompany('PT Lain')).companyId, input);
	for (const load of [detailLoad, editLoad, paklaringLoad]) {
		for (const id of ['abc', deleted, foreign]) {
			await expect(run(load, id)).rejects.toMatchObject({ status: 404 });
		}
	}
});

const inactive = EmployeeInput.parse({ ...input, status: 'INACTIVE', endDate: '2026-09-30', employeeNo: 'E-1' });
const letter = PaklaringInput.parse({ kind: 'RESIGN', issueDate: '2026-12-14', city: 'Bandung', handover: defaultHandover('RESIGN') });

test('detail menyebut syarat paklaring yang kurang, lalu suratnya setelah dibuat', async () => {
	const { companyId, run } = await setup('accountant');
	const { id } = await createEmployee(companyId, { ...inactive, employeeNo: null });
	expect(await run(detailLoad, id)).toMatchObject({ paklaring: null, missing: ['NIK', 'SIGNER'], signers: [] });
	const signerId = await createSigner(companyId, { name: 'Egi', title: null });
	const { id: ready } = await createEmployee(companyId, inactive);
	await createPaklaring(companyId, ready, letter);
	expect(await run(detailLoad, ready)).toMatchObject({ paklaring: { letterNo: '001/UJI/HRD/SKK/XII/2026' }, missing: [], signers: [{ id: signerId }] });
});

test('form paklaring: 422 bila syarat kurang, kota dari surat terakhir, dan surat yang ada untuk diubah', async () => {
	const { companyId, run } = await setup('accountant');
	const { id } = await createEmployee(companyId, inactive);
	await expect(run(paklaringLoad, id)).rejects.toMatchObject({ status: 422 });
	await createSigner(companyId, { name: 'Egi', title: null });
	expect(await run(paklaringLoad, id)).toMatchObject({ employee: { id }, paklaring: null, city: '' });
	await createPaklaring(companyId, id, letter);
	expect(await run(paklaringLoad, id)).toMatchObject({ paklaring: { kind: 'RESIGN' } });
	const { id: next } = await createEmployee(companyId, { ...inactive, employeeNo: 'E-2' });
	expect(await run(paklaringLoad, next)).toMatchObject({ paklaring: null, city: 'Bandung' });
});
