import { beforeEach, expect, test } from 'bun:test';
import { EmployeeInput } from '../../src/lib/schemas/employee';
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
	const { id } = await createEmployee(companyId, input);
	expect((await run(listLoad)).employees).toMatchObject([{ id, name: 'Budi' }]);
	expect(await run(newLoad)).toEqual({});
	for (const load of [detailLoad, editLoad]) {
		expect((await run(load, id)).employee).toMatchObject({ id, baseSalary: '8000000.00' });
	}
});

test('viewer ditolak di semua halaman', async () => {
	const { companyId, run } = await setup('viewer');
	const { id } = await createEmployee(companyId, input);
	for (const load of [listLoad, newLoad, detailLoad, editLoad]) {
		await expect(run(load, id)).rejects.toMatchObject({ status: 403 });
	}
});

test('detail dan ubah 404 untuk id tidak valid, terhapus, atau milik perusahaan lain', async () => {
	const { companyId, run } = await setup('accountant');
	const { id: deleted } = await createEmployee(companyId, input);
	await deleteEmployee(companyId, deleted);
	const { id: foreign } = await createEmployee((await makeCompany('PT Lain')).companyId, input);
	for (const load of [detailLoad, editLoad]) {
		for (const id of ['abc', deleted, foreign]) {
			await expect(run(load, id)).rejects.toMatchObject({ status: 404 });
		}
	}
});
