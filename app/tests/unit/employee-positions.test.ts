import { expect, test } from 'bun:test';
import { EMPLOYEE_POSITIONS, positionOptions } from '../../src/lib/employee-positions';

test('14 jabatan tanpa duplikat, urut abjad', () => {
	expect(EMPLOYEE_POSITIONS).toHaveLength(14);
	expect(new Set(EMPLOYEE_POSITIONS).size).toBe(14);
	expect([...EMPLOYEE_POSITIONS]).toEqual([...EMPLOYEE_POSITIONS].sort((a, b) => a.localeCompare(b)));
});

test('jabatan lama di luar daftar tetap menjadi pilihan', () => {
	expect(positionOptions('')).toHaveLength(14);
	expect(positionOptions('CEO')).toHaveLength(14);
	expect(positionOptions('Senior Backend Engineer').at(-1)).toEqual({ value: 'Senior Backend Engineer', label: 'Senior Backend Engineer' });
});
