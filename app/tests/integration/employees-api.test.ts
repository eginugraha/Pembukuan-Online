import { beforeEach, expect, test } from 'bun:test';
import { GET as list, POST as create } from '../../src/routes/api/employees/+server';
import { DELETE as remove, GET as read, PUT as update } from '../../src/routes/api/employees/[id]/+server';
import { addMember, contextFor, makeCompany, makeUser } from './factory';
import { call, fakeEvent } from './event';
import { resetDb } from './db';
import type { AppContext } from '../../src/lib/server/rbac';

beforeEach(resetDb);

const body = { name: 'Budi', email: 'budi@contoh.co.id', position: 'Developer', joinDate: '2024-03-01', status: 'ACTIVE', endDate: '', baseSalary: '8000000', allowance: '' };
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

async function member(role: 'accountant' | 'viewer', name = 'PT Uji Coba') {
	const { companyId } = await makeCompany(name);
	const u = await makeUser();
	await addMember(u.id, companyId, role);
	return contextFor(u);
}
const api = (ctx: AppContext | null) => ({
	list: () => call(list as never, fakeEvent({ ctx })),
	create: (b: object = body) => call(create as never, fakeEvent({ ctx, method: 'POST', body: b })),
	read: (id: string) => call(read as never, fakeEvent({ ctx, params: { id } })),
	update: (id: string, b: object = body) => call(update as never, fakeEvent({ ctx, method: 'PUT', params: { id }, body: b })),
	remove: (id: string) => call(remove as never, fakeEvent({ ctx, method: 'DELETE', params: { id } }))
});

test('akuntan dapat menjalankan seluruh siklus', async () => {
	const a = api(await member('accountant'));
	const created = await a.create();
	expect(created.status).toBe(201);
	const { id } = created.body;

	const listed = await a.list();
	expect(listed.status).toBe(200);
	expect(listed.body.employees.map((e: { id: string }) => e.id)).toEqual([id]);
	expect((await a.read(id)).body.employee.baseSalary).toBe('8000000.00');

	expect(await a.update(id, { ...body, position: 'Lead' })).toEqual({ status: 200, body: { ok: true } });
	expect((await a.read(id)).body.employee.position).toBe('Lead');

	expect(await a.remove(id)).toEqual({ status: 200, body: { ok: true } });
	expect((await a.read(id)).status).toBe(404);
});

test.each([
	['viewer', 403],
	['tanpa login', 401]
] as const)('%s ditolak di semua method', async (who, status) => {
	const a = api(who === 'viewer' ? await member('viewer') : null);
	const results = [await a.list(), await a.create(), await a.read(UNKNOWN_ID), await a.update(UNKNOWN_ID), await a.remove(UNKNOWN_ID)];
	expect(results.map((r) => r.status)).toEqual([status, status, status, status, status]);
});

test('input salah menghasilkan pesan per field', async () => {
	const res = await api(await member('accountant')).create({ ...body, status: 'INACTIVE' });
	expect(res.status).toBe(400);
	expect(res.body.error.fields).toEqual({ endDate: 'Tanggal berhenti wajib diisi' });
});

test('id tidak valid atau milik perusahaan lain menghasilkan 404', async () => {
	const other = (await api(await member('accountant', 'PT Lain')).create()).body.id;
	const a = api(await member('accountant'));
	for (const id of ['abc', other]) {
		expect([(await a.read(id)).status, (await a.update(id)).status, (await a.remove(id)).status]).toEqual([404, 404, 404]);
	}
});

test('NIK ganda menghasilkan pesan di field NIK', async () => {
	const a = api(await member('accountant'));
	expect((await a.create({ ...body, employeeNo: 'E-1' })).status).toBe(201);
	const res = await a.create({ ...body, employeeNo: 'E-1' });
	expect(res.status).toBe(409);
	expect(res.body.error.fields).toEqual({ employeeNo: 'NIK ini sudah dipakai karyawan lain' });
});
