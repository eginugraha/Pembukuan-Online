import { beforeEach, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { PDFParse } from 'pdf-parse';
import { defaultHandover, PAKLARING_KIND_LABELS, type PaklaringKind } from '../../src/lib/paklaring';
import { EmployeeInput } from '../../src/lib/schemas/employee';
import { PaklaringInput } from '../../src/lib/schemas/paklaring';
import { UpdateCompanyInput, updateCompany } from '../../src/lib/server/company/service';
import { createSigner, deleteSigner } from '../../src/lib/server/company/signers';
import { db } from '../../src/lib/server/db';
import { companies } from '../../src/lib/server/db/schema';
import { createPaklaring, getPaklaring } from '../../src/lib/server/employees/paklaring';
import { paklaringText } from '../../src/lib/server/employees/paklaring-text';
import { createEmployee } from '../../src/lib/server/employees/service';
import { GET } from '../../src/routes/api/employees/[id]/paklaring/pdf/+server';
import { addMember, contextFor, makeCompany, makeUser } from './factory';
import { fakeEvent } from './event';
import { resetDb } from './db';

beforeEach(resetDb);

const clean = (s: string) => s.replace(/\s+/g, ' ');
async function read(res: Response) {
	const r = await new PDFParse({ data: new Uint8Array(await res.arrayBuffer()) }).getText();
	return { total: r.total, text: clean(r.text), pages: r.pages.map((p) => clean(p.text)) };
}

async function setup(over: object = {}, employeeOver: object = {}, role: 'accountant' | 'viewer' = 'accountant') {
	const { companyId } = await makeCompany();
	await db.update(companies).set({ email: 'hr@uji.id', phone: '+62812', address: 'Jalan Uji No. 1\nKota Bandung' }).where(eq(companies.id, companyId));
	const signerId = await createSigner(companyId, { name: 'Egi Penanda', title: 'Director' });
	const { id } = await createEmployee(
		companyId,
		EmployeeInput.parse({ name: 'Siti Aminah', employeeNo: 'SET-2023-014', email: 'siti@contoh.co.id', position: 'Senior Backend Engineer', joinDate: '2023-03-01', status: 'INACTIVE', endDate: '2026-12-31', baseSalary: '5000000', ...employeeOver })
	);
	const kind = ((over as { kind?: PaklaringKind }).kind ?? 'RESIGN') as PaklaringKind;
	const input = PaklaringInput.parse({ kind, issueDate: '2026-12-14', city: 'Bandung', handover: defaultHandover(kind), honorific: 'ALMH', recipientName: 'Budi Waris', recipientRelation: 'Suami', recipientPhone: '0813', ...over });
	const u = await makeUser();
	await addMember(u.id, companyId, role);
	const ctx = await contextFor(u);
	const fetchPdf = (query = '', target = id) => GET(fakeEvent({ ctx, path: `/x${query}`, params: { id: target } }) as never) as Promise<Response>;
	return { companyId, signerId, id, input, fetchPdf };
}

test.each(Object.keys(PAKLARING_KIND_LABELS) as PaklaringKind[])('jenis %s tercetak lengkap di satu halaman', async (kind) => {
	const { companyId, id, input, fetchPdf } = await setup({ kind });
	await createPaklaring(companyId, id, input);
	const res = await fetchPdf();
	expect(res.status).toBe(200);
	const { total, text } = await read(res);
	expect(total).toBe(1);
	const t = paklaringText(await getPaklaring(companyId, id), 'PT Uji Coba');
	for (const s of [
		'SURAT KETERANGAN KERJA', '001/UJI/HRD/SKK/XII/2026', '14 Desember 2026', 'Siti Aminah', 'SET-2023-014', 'Senior Backend Engineer',
		'1 Maret 2023 – 31 Desember 2026 (3 tahun 10 bulan)', 'Egi Penanda', 'Director', 'Bandung, 14 Desember 2026', 'Verifikasi keabsahan dapat dilakukan melalui hr@uji.id',
		t.subject, t.reason, clean(t.body.map((r) => r.text).join('')), t.confidentiality, t.closing,
		...input.handover.map((h) => h.text)
	]) {
		expect(text).toContain(s);
	}
	expect(text).not.toMatch(/Divisi|Status Kepegawaian/);
});

test('jenis Meninggal ditujukan ke ahli waris', async () => {
	const { companyId, id, input, fetchPdf } = await setup({ kind: 'DECEASED' });
	await createPaklaring(companyId, id, input);
	const { text } = await read(await fetchPdf());
	for (const s of ['Nama Lengkap (Almh.)', 'Budi Waris', 'Suami', 'dari Almh. Siti Aminah', '0813']) expect(text).toContain(s);
});

test('bagian kosong tidak dicetak', async () => {
	const { companyId, id, input, fetchPdf } = await setup({ handover: [] });
	await db.update(companies).set({ email: null }).where(eq(companies.id, companyId));
	await createPaklaring(companyId, id, input);
	const { text } = await read(await fetchPdf());
	expect(text).not.toContain('SERAH TERIMA');
	expect(text).not.toContain('Verifikasi keabsahan');
	expect(text).toContain('Dokumen ini diterbitkan secara resmi oleh PT Uji Coba.');
});

test('isi terpanjang berlanjut ke halaman 2 dengan tanda tangan utuh', async () => {
	const long = (n: number) => 'Keterangan panjang sekali '.repeat(20).slice(0, n).trim();
	const { companyId, id, input, fetchPdf } = await setup(
		{ reason: long(300), handover: Array.from({ length: 10 }, () => ({ text: long(100), status: 'PENDING' })) },
		{ position: long(200), name: long(200) }
	);
	await createPaklaring(companyId, id, input);
	const { total, pages } = await read(await fetchPdf());
	expect(total).toBe(2);
	const signed = pages.find((p) => p.includes('Hormat kami,'))!;
	expect(signed).toContain('Egi Penanda');
	expect(signed).toContain('Demikian surat keterangan ini');
});

test('penandatangan dipilih, diingat, dan diganti bila sudah dihapus', async () => {
	const { companyId, signerId, id, input, fetchPdf } = await setup();
	await createPaklaring(companyId, id, input);
	const second = await createSigner(companyId, { name: 'Sari Kedua', title: null });
	expect((await read(await fetchPdf(`?signer=${second}`))).text).toContain('Sari Kedua');
	expect((await getPaklaring(companyId, id)).lastSignerId).toBe(second);
	await deleteSigner(companyId, second);
	expect((await read(await fetchPdf())).text).toContain('Egi Penanda');
	await deleteSigner(companyId, signerId);
	const res = await fetchPdf();
	expect(res.status).toBe(422);
	expect(((await res.json()) as { error: object }).error).toMatchObject({ code: 'missing_signer', message: 'Tambahkan penandatangan di Pengaturan Perusahaan sebelum mengunduh paklaring' });
});

test('nama berkas, surat yang belum ada, dan viewer', async () => {
	const { companyId, id, input, fetchPdf } = await setup();
	expect((await fetchPdf()).status).toBe(404);
	expect((await fetchPdf('', 'abc')).status).toBe(404);
	await createPaklaring(companyId, id, input);
	expect((await fetchPdf()).headers.get('content-disposition')).toBe('attachment; filename="paklaring-001-UJI-HRD-SKK-XII-2026.pdf"');
	const viewer = await setup({}, {}, 'viewer');
	await createPaklaring(viewer.companyId, viewer.id, viewer.input);
	expect((await viewer.fetchPdf()).status).toBe(403);
});

test('karyawan tanpa email: surat tetap tercetak', async () => {
	const { companyId, id, input, fetchPdf } = await setup({}, { email: '' });
	await createPaklaring(companyId, id, input);
	const { text } = await read(await fetchPdf());
	expect(text).toContain('NIK: SET-2023-014');
	expect(text).not.toContain('null');
});

test('email khusus paklaring menggantikan email perusahaan, kosong kembali ke email perusahaan', async () => {
	const { companyId, id, input, fetchPdf } = await setup();
	await createPaklaring(companyId, id, input);
	const save = (paklaringEmail?: string) => updateCompany(companyId, UpdateCompanyInput.parse({ name: 'PT Uji Coba', paklaringEmail }));
	await save('contact@uji.id');
	await save(); // pemanggil lama yang tidak mengirim field ini tidak menghapusnya
	const { text } = await read(await fetchPdf());
	expect(text.match(/contact@uji\.id/g)).toHaveLength(2); // kepala dan kaki surat
	expect(text).not.toContain('hr@uji.id');
	await save('');
	expect((await read(await fetchPdf())).text).toContain('hr@uji.id');
	expect(UpdateCompanyInput.safeParse({ name: 'PT', paklaringEmail: 'contact' }).success).toBe(false);
});
