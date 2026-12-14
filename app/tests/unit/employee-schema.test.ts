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
