import { z } from 'zod';
import { emailField, isoDate, moneyString, optionalText, requiredText } from './common';

export const EMPLOYEE_STATUS_LABELS = { ACTIVE: 'Aktif', INACTIVE: 'Tidak aktif' } as const;
export type EmployeeStatus = keyof typeof EMPLOYEE_STATUS_LABELS;

const blankTo = (fallback: string | null) => (v: unknown) =>
	v === undefined || v === null || (typeof v === 'string' && v.trim() === '') ? fallback : v;
// DateField membaca tahun yang diketik "24" sebagai 0024, jadi tahun yang tidak masuk akal ditolak di sini.
export const employeeDate = isoDate.refine((v) => v >= '1900-01-01', 'Tahun harus 4 digit, mis. 2024');
const isDate = (v: unknown) => employeeDate.safeParse(v).success;
// Aturan antar-field harus tetap berjalan saat field lain gagal (defaultnya Zod melewatinya),
// supaya semua pesan tampil bersamaan di form.
const when = (payload: { value: unknown }) => typeof payload.value === 'object' && payload.value !== null;

export const EmployeeInput = z
	.object({
		name: requiredText('Nama', 200),
		employeeNo: optionalText('NIK', 50).transform((v) => v || null),
		email: z.preprocess(blankTo(null), emailField.nullable()),
		position: requiredText('Jabatan', 200),
		joinDate: z.string({ error: 'Tanggal masuk wajib diisi' }).min(1, 'Tanggal masuk wajib diisi').pipe(employeeDate),
		status: z.enum(['ACTIVE', 'INACTIVE'], { error: 'Status wajib dipilih' }),
		endDate: z.preprocess(blankTo(null), employeeDate.nullable()),
		baseSalary: z.string({ error: 'Gaji pokok wajib diisi' }).trim().min(1, 'Gaji pokok wajib diisi').pipe(moneyString),
		allowance: z.preprocess(blankTo('0'), moneyString)
	})
	.refine((v) => v.status !== 'INACTIVE' || !!v.endDate, { path: ['endDate'], message: 'Tanggal berhenti wajib diisi', when })
	.refine((v) => v.status !== 'INACTIVE' || !isDate(v.joinDate) || !isDate(v.endDate) || v.endDate! >= v.joinDate, {
		path: ['endDate'],
		message: 'Tanggal berhenti tidak boleh sebelum tanggal masuk',
		when
	})
	.transform((v) => ({ ...v, endDate: v.status === 'ACTIVE' ? null : v.endDate }));
export type EmployeeInput = z.infer<typeof EmployeeInput>;
