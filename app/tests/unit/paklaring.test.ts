import { expect, test } from 'bun:test';
import { defaultHandover, handoverAfterKindChange } from '../../src/lib/paklaring';
import { PaklaringInput } from '../../src/lib/schemas/paklaring';
import { formatPaklaringNumber } from '../../src/lib/document-number';
import { fieldErrors } from '../../src/lib/forms/validation';

const base = { kind: 'RESIGN', issueDate: '2026-12-14', city: 'Bandung', reason: '', handover: defaultHandover('RESIGN'), honorific: 'ALM', recipientName: 'Siti', recipientRelation: 'Istri', recipientPhone: '08' };
const errors = (o: object) => fieldErrors(PaklaringInput, { ...base, ...o });

test('data ahli waris hanya disimpan untuk jenis Meninggal', () => {
	expect(PaklaringInput.parse(base)).toMatchObject({ reason: null, honorific: null, recipientName: null, recipientRelation: null, recipientPhone: null });
	expect(PaklaringInput.parse({ ...base, kind: 'DECEASED' })).toMatchObject({ honorific: 'ALM', recipientName: 'Siti', recipientPhone: '08' });
});
test('isian ahli waris yang tersembunyi tidak menghalangi jenis lain', () => {
	expect(errors({ honorific: '', recipientName: 'x'.repeat(500), recipientRelation: '', recipientPhone: 'x'.repeat(500) })).toEqual({});
});
test('jenis Meninggal mewajibkan sebutan, nama, dan hubungan, juga saat field lain salah', () => {
	expect(errors({ kind: 'DECEASED', city: '', honorific: '', recipientName: '', recipientRelation: '', recipientPhone: '' })).toEqual({
		city: 'Kota wajib diisi',
		honorific: 'Sebutan wajib dipilih',
		recipientName: 'Nama ahli waris wajib diisi',
		recipientRelation: 'Hubungan wajib diisi'
	});
	expect(errors({ kind: 'DECEASED', recipientPhone: '' })).toEqual({});
});
test('batas checklist, alasan, dan tahun', () => {
	const row = { text: 'x', status: 'DONE' };
	expect(errors({ handover: [] })).toEqual({});
	expect(errors({ handover: Array(10).fill(row) })).toEqual({});
	expect(errors({ handover: Array(11).fill(row) })).toEqual({ handover: 'Serah terima maksimal 10 baris' });
	expect(errors({ handover: [{ ...row, text: ' ' }] })).toEqual({ handover: 'Keterangan serah terima wajib diisi' });
	expect(errors({ handover: [{ ...row, text: 'x'.repeat(101) }] })).toEqual({ handover: 'Keterangan serah terima maksimal 100 karakter' });
	expect(errors({ reason: 'x'.repeat(301) })).toEqual({ reason: 'Alasan maksimal 300 karakter' });
	expect(errors({ issueDate: '0026-12-14' })).toEqual({ issueDate: 'Tahun harus 4 digit, mis. 2024' });
});
test('checklist bawaan mengikuti jenis hanya bila belum diubah', () => {
	const d = defaultHandover('RESIGN');
	expect(d).toHaveLength(6);
	expect(defaultHandover('ILLNESS').map((h) => h.status)).toEqual(['DONE', 'DONE', 'DONE', 'NA', 'DONE', 'NA']);
	expect(handoverAfterKindChange(d, 'RESIGN', 'DECEASED')).toEqual(defaultHandover('DECEASED'));
	const edited = [{ ...d[0], status: 'PENDING' as const }, ...d.slice(1)];
	expect(handoverAfterKindChange(edited, 'RESIGN', 'DECEASED')).toEqual(edited);
});
test('nomor paklaring', () => {
	expect(formatPaklaringNumber({ seq: 1, companyCode: 'SET', issueDate: '2026-12-14' })).toBe('001/SET/HRD/SKK/XII/2026');
});
