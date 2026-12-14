import type { PaklaringKind } from '../../paklaring';
import { formatLongDate } from '../invoicing/invoice-pdf';
import type { PaklaringRow } from './paklaring';

/*
 * Naskah paklaring (docs/superpowers/specs/2026-12-14-paklaring-design.md). Surat tidak boleh menyatakan hak
 * karyawan sudah dibayar atau diserahkan: aplikasi tidak tahu apakah itu benar.
 */

export interface TextRun {
	text: string;
	bold?: boolean;
}

/** Lama kerja dalam tahun dan bulan penuh; hari terakhir ikut dihitung (1 Jan – 31 Des = "1 tahun"). */
export function tenure(start: string, end: string): string {
	const [sy, sm, sd] = start.split('-').map(Number);
	const [y, m, d] = end.split('-').map(Number);
	const next = new Date(Date.UTC(y, m - 1, d + 1));
	const [ey, em, ed] = [next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()];
	const months = (ey - sy) * 12 + (em - sm) - (ed < sd ? 1 : 0);
	const years = Math.floor(months / 12);
	const rest = months % 12;
	return [years > 0 && `${years} tahun`, rest > 0 && `${rest} bulan`].filter(Boolean).join(' ') || 'kurang dari 1 bulan';
}

const CLOSING = 'Demikian surat keterangan ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya.';

/** `**teks**` menjadi potongan tebal. Hanya untuk naskah; nilai dari pengguna disisipkan lewat `fill`. */
function parse(template: string, values: Record<string, string>): TextRun[] {
	const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => values[k]);
	return template
		.split('**')
		.map((part, i): TextRun => (i % 2 === 1 ? { text: fill(part), bold: true } : { text: fill(part) }))
		.filter((r) => r.text !== '');
}

const OPENING = 'Nama tersebut di atas adalah benar telah bekerja di {company} dengan jabatan terakhir sebagai **{position}**';

const TEXTS: Record<PaklaringKind, { subject: string; body: string; reason: string; closing: string }> = {
	RESIGN: {
		subject: 'Pengunduran Diri',
		body: `${OPENING}. Yang bersangkutan telah **mengundurkan diri atas permintaan sendiri** dan hubungan kerja berakhir terhitung sejak tanggal **{end}**. Selama bekerja, yang bersangkutan telah menunjukkan dedikasi, tanggung jawab, dan kinerja yang baik.`,
		reason: 'Pengunduran diri atas permintaan sendiri (resign) dengan pemberitahuan sesuai ketentuan perusahaan.',
		closing: `Kami mengucapkan terima kasih atas kontribusi yang telah diberikan selama ini dan mendoakan kesuksesan dalam perjalanan karier selanjutnya. ${CLOSING}`
	},
	CONTRACT_END: {
		subject: 'Berakhirnya Kontrak Kerja',
		body: `${OPENING} berdasarkan Perjanjian Kerja Waktu Tertentu (PKWT). Hubungan kerja dengan yang bersangkutan **berakhir sesuai jangka waktu perjanjian kerja** terhitung sejak tanggal **{end}**. Selama masa kerjanya, yang bersangkutan telah melaksanakan tugas dan tanggung jawab yang diberikan dengan baik.`,
		reason: 'Berakhirnya jangka waktu Perjanjian Kerja Waktu Tertentu (PKWT) dan tidak dilakukan perpanjangan.',
		closing: `Kami mengucapkan terima kasih atas kerja sama dan kontribusi yang telah diberikan. ${CLOSING}`
	},
	LAYOFF: {
		subject: 'PHK Efisiensi',
		body: `${OPENING}. Hubungan kerja dengan yang bersangkutan berakhir melalui **Pemutusan Hubungan Kerja (PHK) dalam rangka efisiensi dan restrukturisasi organisasi perusahaan** terhitung sejak tanggal **{end}**. Pemutusan hubungan kerja ini **tidak disebabkan oleh kesalahan maupun kinerja** yang bersangkutan. Selama bekerja, yang bersangkutan telah menunjukkan kinerja dan sikap kerja yang baik.`,
		reason: 'Efisiensi dan restrukturisasi organisasi perusahaan sesuai PP No. 35 Tahun 2021.',
		closing: `Kami sangat menghargai kontribusi yang telah diberikan dan dengan senang hati merekomendasikan yang bersangkutan kepada calon pemberi kerja. ${CLOSING}`
	},
	MISCONDUCT: {
		subject: 'Pemutusan Hubungan Kerja',
		body: `${OPENING}. Hubungan kerja antara perusahaan dan yang bersangkutan telah berakhir melalui **Pemutusan Hubungan Kerja (PHK)** terhitung sejak tanggal **{end}**, sesuai dengan Peraturan Perusahaan serta ketentuan peraturan perundang-undangan ketenagakerjaan yang berlaku.`,
		reason: 'Pemutusan Hubungan Kerja sesuai ketentuan Peraturan Perusahaan dan peraturan perundang-undangan yang berlaku.',
		closing: CLOSING
	},
	RETIREMENT: {
		subject: 'Pensiun',
		body: `${OPENING}. Hubungan kerja dengan yang bersangkutan berakhir karena **telah memasuki usia pensiun** terhitung sejak tanggal **{end}**. Selama {tenure} pengabdiannya, yang bersangkutan telah memberikan kontribusi besar bagi perusahaan.`,
		reason: 'Memasuki usia pensiun sesuai Peraturan Perusahaan dan ketentuan perundang-undangan yang berlaku.',
		closing: `Kami menyampaikan terima kasih dan penghargaan setinggi-tingginya atas dedikasi dan pengabdian yang telah diberikan, serta mendoakan kesehatan dan kebahagiaan di masa purnabakti. ${CLOSING}`
	},
	ILLNESS: {
		subject: 'Sakit Berkepanjangan',
		body: `${OPENING}. Hubungan kerja dengan yang bersangkutan berakhir terhitung sejak tanggal **{end}** karena **kondisi kesehatan yang tidak memungkinkan untuk melanjutkan pekerjaan** setelah melampaui batas 12 (dua belas) bulan, berdasarkan keterangan dokter dan atas kesepakatan bersama. Selama bekerja, yang bersangkutan telah menunjukkan dedikasi dan kinerja yang baik.`,
		reason: 'Sakit berkepanjangan melebihi 12 bulan sehingga tidak dapat melakukan pekerjaan, sesuai PP No. 35 Tahun 2021.',
		closing: `Kami mendoakan kesembuhan dan kesehatan bagi yang bersangkutan. ${CLOSING}`
	},
	DECEASED: {
		subject: 'Karyawan Meninggal Dunia',
		body: '**{Late} {name}** adalah benar telah bekerja di {company} dengan jabatan terakhir sebagai **{position}**. Hubungan kerja berakhir karena yang bersangkutan **meninggal dunia** pada tanggal **{end}**. Semasa hidupnya, {late} dikenal sebagai rekan kerja yang berdedikasi, bertanggung jawab, dan memberikan kontribusi berarti bagi perusahaan. Keluarga besar {company} turut berduka cita yang sedalam-dalamnya.',
		reason: 'Karyawan meninggal dunia.',
		closing: `Surat keterangan ini diberikan kepada ahli waris untuk keperluan administrasi, termasuk pengurusan klaim BPJS Ketenagakerjaan. ${CLOSING}`
	}
};

export function paklaringText(
	p: PaklaringRow,
	companyName: string
): { subject: string; body: TextRun[]; reason: string; confidentiality: string; closing: string } {
	const t = TEXTS[p.kind];
	const late = p.honorific === 'ALMH' ? 'almarhumah' : 'almarhum';
	return {
		subject: `Surat Keterangan Kerja — ${t.subject}`,
		body: parse(t.body, {
			company: companyName,
			position: p.employeePosition,
			name: p.employeeName,
			end: formatLongDate(p.endDate),
			tenure: tenure(p.joinDate, p.endDate),
			late,
			Late: late[0].toUpperCase() + late.slice(1)
		}),
		reason: p.reason ?? t.reason,
		confidentiality:
			p.kind === 'DECEASED'
				? `Seluruh akses sistem, kredensial, dan aset digital yang dikelola ${late} telah diamankan dan dialihkan kepada tim terkait untuk menjaga kerahasiaan source code dan data pelanggan perusahaan.`
				: 'Sesuai perjanjian kerja, yang bersangkutan tetap terikat kewajiban menjaga kerahasiaan atas source code, data pelanggan, kredensial sistem, dan informasi bisnis perusahaan meskipun hubungan kerja telah berakhir.',
		closing: t.closing
	};
}
