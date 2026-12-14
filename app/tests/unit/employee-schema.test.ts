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
		name: 'Nama wajib diisi', position: 'Jabatan wajib diisi',
		joinDate: 'Tanggal masuk wajib diisi', baseSalary: 'Gaji pokok wajib diisi'
	});
	expect(errors({ email: 'budi' })).toEqual({ email: 'Format email tidak valid' });
	for (const v of ['8.000.000', '-1']) {
		expect(Object.keys(errors({ baseSalary: v, allowance: v })).sort()).toEqual(['allowance', 'baseSalary']);
	}
	expect(errors({ baseSalary: '0' })).toEqual({});
});
test('tahun dua digit ditolak, bukan tersimpan sebagai tahun 00xx', () => {
	const message = 'Tahun harus 4 digit, mis. 2024';
	for (const joinDate of ['0024-03-01', '0000-01-01', '1899-12-31']) expect(errors({ joinDate })).toEqual({ joinDate: message });
	expect(errors({ status: 'INACTIVE', endDate: '0026-09-30' })).toEqual({ endDate: message });
	expect(errors({ joinDate: '1900-01-01' })).toEqual({});
});
test('email opsional, kosong menjadi null', () => {
	for (const email of ['', ' ', null, undefined]) expect(EmployeeInput.parse({ ...valid, email }).email).toBeNull();
	expect(EmployeeInput.parse({ ...valid, email: ' a@b.id ' }).email).toBe('a@b.id');
});
test('NIK opsional, kosong menjadi null, maksimal 50 karakter', () => {
	expect(EmployeeInput.parse(valid).employeeNo).toBeNull();
	expect(EmployeeInput.parse({ ...valid, employeeNo: ' SET-2023-014 ' }).employeeNo).toBe('SET-2023-014');
	expect(errors({ employeeNo: 'x'.repeat(51) })).toEqual({ employeeNo: 'NIK maksimal 50 karakter' });
});
