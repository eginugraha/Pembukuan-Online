import { expect, test } from 'bun:test';
import { suggestEmployeeNo } from '../../src/lib/employee-no';

test('NIK = tahun masuk + 3 digit nomor urut', () => {
	expect(suggestEmployeeNo('2023-03-01', 14)).toBe('2023014');
	expect(suggestEmployeeNo('1998-12-31', 999)).toBe('1998999');
});

test('tanpa saran bila tanggal kosong, tahun belum lengkap, atau nomor habis', () => {
	expect(suggestEmployeeNo('', 1)).toBe('');
	expect(suggestEmployeeNo('0020-03-01', 1)).toBe('');
	expect(suggestEmployeeNo('2023-03-01', 1000)).toBe('');
});
