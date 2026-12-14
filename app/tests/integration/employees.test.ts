import { beforeEach, expect, test } from 'bun:test';
import { EmployeeInput } from '../../src/lib/schemas/employee';
import { createEmployee, deleteEmployee, getEmployee, listEmployees, nextEmployeeSequence, updateEmployee } from '../../src/lib/server/employees/service';
import { db } from '../../src/lib/server/db';
import { employees } from '../../src/lib/server/db/schema';
import { makeCompany } from './factory';
import { resetDb } from './db';

beforeEach(resetDb);

const valid = { name: 'Budi', email: 'budi@contoh.co.id', position: 'Developer', joinDate: '2024-03-01', status: 'ACTIVE', endDate: '', baseSalary: '8000000', allowance: '' };
const input = (over: object = {}) => EmployeeInput.parse({ ...valid, ...over });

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

test('nomor urut NIK berlanjut lintas tahun, menghitung yang terhapus, dan mengabaikan format lain', async () => {
	const a = await makeCompany('PT A');
	const b = await makeCompany('PT B');
	expect(await nextEmployeeSequence(a.companyId)).toBe(1);
	// Tanggal lahir (DDMMYYYY / YYYYMMDD) dan format berawalan bukan nomor urut.
	for (const employeeNo of ['05062003', '20011990', '19900115', 'SET-2023-500', null]) await createEmployee(a.companyId, input({ employeeNo }));
	expect(await nextEmployeeSequence(a.companyId)).toBe(1);
	await createEmployee(a.companyId, input({ employeeNo: '2022013' }));
	const { id } = await createEmployee(a.companyId, input({ employeeNo: '2021014' }));
	expect(await nextEmployeeSequence(a.companyId)).toBe(15);
	await deleteEmployee(a.companyId, id);
	expect(await nextEmployeeSequence(a.companyId)).toBe(15);
	expect(await nextEmployeeSequence(b.companyId)).toBe(1);
});

test('karyawan tanpa email bisa disimpan, dibaca, dan diubah', async () => {
	const { companyId } = await makeCompany();
	const { id } = await createEmployee(companyId, input({ email: '' }));
	expect(await getEmployee(companyId, id)).toMatchObject({ email: null });
	await updateEmployee(companyId, id, input());
	await updateEmployee(companyId, id, input({ email: '' }));
	expect((await listEmployees(companyId))[0]).toMatchObject({ email: null });
});
