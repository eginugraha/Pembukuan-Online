import { beforeEach, expect, test } from 'bun:test';
import { defaultHandover } from '../../src/lib/paklaring';
import { EmployeeInput } from '../../src/lib/schemas/employee';
import { createSigner } from '../../src/lib/server/company/signers';
import { findPaklaring } from '../../src/lib/server/employees/paklaring';
import { createEmployee } from '../../src/lib/server/employees/service';
import { DELETE as remove, POST as create, PUT as update } from '../../src/routes/api/employees/[id]/paklaring/+server';
import { addMember, contextFor, makeCompany, makeUser } from './factory';
import { call, fakeEvent } from './event';
import { resetDb } from './db';

beforeEach(resetDb);

const body = { kind: 'RESIGN', issueDate: '2026-12-14', city: 'Bandung', reason: '', handover: defaultHandover('RESIGN') };

async function setup(role: 'accountant' | 'viewer' | null) {
	const { companyId } = await makeCompany();
	await createSigner(companyId, { name: 'Egi', title: 'Director' });
	const { id } = await createEmployee(
		companyId,
		EmployeeInput.parse({ name: 'Siti', employeeNo: 'E-1', email: 'siti@contoh.co.id', position: 'Admin', joinDate: '2023-03-01', status: 'INACTIVE', endDate: '2026-12-31', baseSalary: '1' })
	);
	const u = await makeUser();
	if (role) await addMember(u.id, companyId, role);
	const ctx = role ? await contextFor(u) : null;
	const send = (handler: unknown, method: string, b?: object, target = id) => call(handler as never, fakeEvent({ ctx, method, params: { id: target }, body: b }));
	return { companyId, id, send };
}

test('akuntan membuat, mengubah, dan menghapus paklaring', async () => {
	const { companyId, id, send } = await setup('accountant');
	expect(await send(create, 'POST', body)).toMatchObject({ status: 201, body: { id: expect.any(String) } });
	expect(await send(update, 'PUT', { ...body, city: 'Jakarta' })).toEqual({ status: 200, body: { ok: true } });
	expect((await findPaklaring(companyId, id))?.city).toBe('Jakarta');
	expect(await send(remove, 'DELETE')).toEqual({ status: 200, body: { ok: true } });
	expect(await findPaklaring(companyId, id)).toBeNull();
});

test.each([
	['viewer', 403],
	[null, 401]
] as const)('role %s ditolak di semua method', async (role, status) => {
	const { send } = await setup(role);
	expect([(await send(create, 'POST', body)).status, (await send(update, 'PUT', body)).status, (await send(remove, 'DELETE')).status]).toEqual([status, status, status]);
});

test('id tidak valid 404 dan input salah 400 dengan pesan per field', async () => {
	const { send } = await setup('accountant');
	expect([(await send(create, 'POST', body, 'abc')).status, (await send(update, 'PUT', body, 'abc')).status, (await send(remove, 'DELETE', undefined, 'abc')).status]).toEqual([404, 404, 404]);
	const res = await send(create, 'POST', { ...body, kind: 'DECEASED', city: '' });
	expect(res.status).toBe(400);
	expect(res.body.error.fields).toMatchObject({ city: 'Kota wajib diisi', honorific: 'Sebutan wajib dipilih' });
});
