import { expect, test } from 'bun:test';
import { defaultHandover, PAKLARING_KIND_LABELS, type PaklaringKind } from '../../src/lib/paklaring';
import { paklaringText, tenure } from '../../src/lib/server/employees/paklaring-text';
import type { PaklaringRow } from '../../src/lib/server/employees/paklaring';

const row = (kind: PaklaringKind, over: Partial<PaklaringRow> = {}): PaklaringRow => ({
	id: 'x', letterNo: '001/SET/HRD/SKK/XII/2026', lastSignerId: null, kind, issueDate: '2026-12-14', city: 'Bandung', reason: null,
	handover: defaultHandover(kind), honorific: kind === 'DECEASED' ? 'ALM' : null, recipientName: null, recipientRelation: null, recipientPhone: null,
	employeeName: 'Rizky Pratama', employeeNo: 'SET-1', employeePosition: 'Admin', employeeEmail: 'r@x.id', joinDate: '2023-03-01', endDate: '2026-12-31', ...over
});
const text = (kind: PaklaringKind, over?: Partial<PaklaringRow>) => {
	const t = paklaringText(row(kind, over), 'PT Uji');
	return { ...t, plain: t.body.map((r) => r.text).join(''), bold: t.body.filter((r) => r.bold).map((r) => r.text) };
};

const AWAL = 'Nama tersebut di atas adalah benar telah bekerja di PT Uji dengan jabatan terakhir sebagai Admin';
const DEMIKIAN = 'Demikian surat keterangan ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya.';
const END = '31 Desember 2026';

const EXPECTED: Record<PaklaringKind, { subject: string; plain: string; bold: string[]; reason: string; closing: string }> = {
	RESIGN: {
		subject: 'Surat Keterangan Kerja — Pengunduran Diri',
		plain: `${AWAL}. Yang bersangkutan telah mengundurkan diri atas permintaan sendiri dan hubungan kerja berakhir terhitung sejak tanggal ${END}. Selama bekerja, yang bersangkutan telah menunjukkan dedikasi, tanggung jawab, dan kinerja yang baik.`,
		bold: ['Admin', 'mengundurkan diri atas permintaan sendiri', END],
		reason: 'Pengunduran diri atas permintaan sendiri (resign) dengan pemberitahuan sesuai ketentuan perusahaan.',
		closing: `Kami mengucapkan terima kasih atas kontribusi yang telah diberikan selama ini dan mendoakan kesuksesan dalam perjalanan karier selanjutnya. ${DEMIKIAN}`
	},
	CONTRACT_END: {
		subject: 'Surat Keterangan Kerja — Berakhirnya Kontrak Kerja',
		plain: `${AWAL} berdasarkan Perjanjian Kerja Waktu Tertentu (PKWT). Hubungan kerja dengan yang bersangkutan berakhir sesuai jangka waktu perjanjian kerja terhitung sejak tanggal ${END}. Selama masa kerjanya, yang bersangkutan telah melaksanakan tugas dan tanggung jawab yang diberikan dengan baik.`,
		bold: ['Admin', 'berakhir sesuai jangka waktu perjanjian kerja', END],
		reason: 'Berakhirnya jangka waktu Perjanjian Kerja Waktu Tertentu (PKWT) dan tidak dilakukan perpanjangan.',
		closing: `Kami mengucapkan terima kasih atas kerja sama dan kontribusi yang telah diberikan. ${DEMIKIAN}`
	},
	LAYOFF: {
		subject: 'Surat Keterangan Kerja — PHK Efisiensi',
		plain: `${AWAL}. Hubungan kerja dengan yang bersangkutan berakhir melalui Pemutusan Hubungan Kerja (PHK) dalam rangka efisiensi dan restrukturisasi organisasi perusahaan terhitung sejak tanggal ${END}. Pemutusan hubungan kerja ini tidak disebabkan oleh kesalahan maupun kinerja yang bersangkutan. Selama bekerja, yang bersangkutan telah menunjukkan kinerja dan sikap kerja yang baik.`,
		bold: ['Admin', 'Pemutusan Hubungan Kerja (PHK) dalam rangka efisiensi dan restrukturisasi organisasi perusahaan', END, 'tidak disebabkan oleh kesalahan maupun kinerja'],
		reason: 'Efisiensi dan restrukturisasi organisasi perusahaan sesuai PP No. 35 Tahun 2021.',
		closing: `Kami sangat menghargai kontribusi yang telah diberikan dan dengan senang hati merekomendasikan yang bersangkutan kepada calon pemberi kerja. ${DEMIKIAN}`
	},
	MISCONDUCT: {
		subject: 'Surat Keterangan Kerja — Pemutusan Hubungan Kerja',
		plain: `${AWAL}. Hubungan kerja antara perusahaan dan yang bersangkutan telah berakhir melalui Pemutusan Hubungan Kerja (PHK) terhitung sejak tanggal ${END}, sesuai dengan Peraturan Perusahaan serta ketentuan peraturan perundang-undangan ketenagakerjaan yang berlaku.`,
		bold: ['Admin', 'Pemutusan Hubungan Kerja (PHK)', END],
		reason: 'Pemutusan Hubungan Kerja sesuai ketentuan Peraturan Perusahaan dan peraturan perundang-undangan yang berlaku.',
		closing: DEMIKIAN
	},
	RETIREMENT: {
		subject: 'Surat Keterangan Kerja — Pensiun',
		plain: `${AWAL}. Hubungan kerja dengan yang bersangkutan berakhir karena telah memasuki usia pensiun terhitung sejak tanggal ${END}. Selama 3 tahun 10 bulan pengabdiannya, yang bersangkutan telah memberikan kontribusi besar bagi perusahaan.`,
		bold: ['Admin', 'telah memasuki usia pensiun', END],
		reason: 'Memasuki usia pensiun sesuai Peraturan Perusahaan dan ketentuan perundang-undangan yang berlaku.',
		closing: `Kami menyampaikan terima kasih dan penghargaan setinggi-tingginya atas dedikasi dan pengabdian yang telah diberikan, serta mendoakan kesehatan dan kebahagiaan di masa purnabakti. ${DEMIKIAN}`
	},
	ILLNESS: {
		subject: 'Surat Keterangan Kerja — Sakit Berkepanjangan',
		plain: `${AWAL}. Hubungan kerja dengan yang bersangkutan berakhir terhitung sejak tanggal ${END} karena kondisi kesehatan yang tidak memungkinkan untuk melanjutkan pekerjaan setelah melampaui batas 12 (dua belas) bulan, berdasarkan keterangan dokter dan atas kesepakatan bersama. Selama bekerja, yang bersangkutan telah menunjukkan dedikasi dan kinerja yang baik.`,
		bold: ['Admin', END, 'kondisi kesehatan yang tidak memungkinkan untuk melanjutkan pekerjaan'],
		reason: 'Sakit berkepanjangan melebihi 12 bulan sehingga tidak dapat melakukan pekerjaan, sesuai PP No. 35 Tahun 2021.',
		closing: `Kami mendoakan kesembuhan dan kesehatan bagi yang bersangkutan. ${DEMIKIAN}`
	},
	DECEASED: {
		subject: 'Surat Keterangan Kerja — Karyawan Meninggal Dunia',
		plain: `Almarhum Rizky Pratama adalah benar telah bekerja di PT Uji dengan jabatan terakhir sebagai Admin. Hubungan kerja berakhir karena yang bersangkutan meninggal dunia pada tanggal ${END}. Semasa hidupnya, almarhum dikenal sebagai rekan kerja yang berdedikasi, bertanggung jawab, dan memberikan kontribusi berarti bagi perusahaan. Keluarga besar PT Uji turut berduka cita yang sedalam-dalamnya.`,
		bold: ['Almarhum Rizky Pratama', 'Admin', 'meninggal dunia', END],
		reason: 'Karyawan meninggal dunia.',
		closing: `Surat keterangan ini diberikan kepada ahli waris untuk keperluan administrasi, termasuk pengurusan klaim BPJS Ketenagakerjaan. ${DEMIKIAN}`
	}
};
const KINDS = Object.keys(PAKLARING_KIND_LABELS) as PaklaringKind[];

test('lama kerja', () => {
	expect(tenure('2023-03-01', '2026-12-31')).toBe('3 tahun 10 bulan');
	expect(tenure('2024-02-05', '2026-12-12')).toBe('2 tahun 10 bulan');
	expect(tenure('2024-01-15', '2025-01-15')).toBe('1 tahun');
	// Hari terakhir ikut dihitung.
	expect(tenure('2023-01-01', '2023-12-31')).toBe('1 tahun');
	expect(tenure('2026-01-01', '2026-01-31')).toBe('1 bulan');
	expect(tenure('2024-01-15', '2025-01-14')).toBe('1 tahun');
	expect(tenure('2024-01-15', '2025-01-13')).toBe('11 bulan');
	expect(tenure('2024-02-01', '2024-02-28')).toBe('kurang dari 1 bulan');
	expect(tenure('2024-02-01', '2024-02-29')).toBe('1 bulan');
	expect(tenure('2026-12-01', '2026-12-20')).toBe('kurang dari 1 bulan');
});

test.each(KINDS)('naskah %s sesuai desain', (kind) => {
	expect(text(kind)).toMatchObject(EXPECTED[kind]);
});

test.each(KINDS)('naskah %s tidak menyatakan hak karyawan sudah dibayar', (kind) => {
	const t = text(kind);
	const all = [t.subject, t.plain, t.reason, t.confidentiality, t.closing].join(' ');
	expect(all).not.toMatch(/dibayar|pesangon|kompensasi|diselesaikan|diserahkan|hak-hak/i);
	if (kind === 'MISCONDUCT') expect(all).not.toMatch(/pelanggaran/i);
});

test('kerahasiaan: teks umum, dan teks khusus untuk yang meninggal', () => {
	expect(text('RESIGN').confidentiality).toBe('Sesuai perjanjian kerja, yang bersangkutan tetap terikat kewajiban menjaga kerahasiaan atas source code, data pelanggan, kredensial sistem, dan informasi bisnis perusahaan meskipun hubungan kerja telah berakhir.');
	expect(text('DECEASED').confidentiality).toBe('Seluruh akses sistem, kredensial, dan aset digital yang dikelola almarhum telah diamankan dan dialihkan kepada tim terkait untuk menjaga kerahasiaan source code dan data pelanggan perusahaan.');
});

test('alasan khusus menggantikan teks bawaan', () => {
	expect(text('RESIGN', { reason: 'Melanjutkan studi.' }).reason).toBe('Melanjutkan studi.');
});

test('almarhumah dipakai di isi dan kerahasiaan', () => {
	const t = text('DECEASED', { honorific: 'ALMH' });
	expect(t.bold[0]).toBe('Almarhumah Rizky Pratama');
	expect(t.plain).toContain('Semasa hidupnya, almarhumah dikenal');
	expect(t.confidentiality).toContain('yang dikelola almarhumah telah');
});
