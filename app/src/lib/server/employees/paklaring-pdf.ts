import { HANDOVER_STATUS_LABELS, type HandoverStatus } from '../../paklaring';
import { asSrc, formatLongDate, openSafe, telHref } from '../invoicing/invoice-pdf';
import type { InvoiceCompanyData } from '../reports/company';
import type { PaklaringRow } from './paklaring';
import { paklaringText, tenure, type TextRun } from './paklaring-text';

/*
 * PDF paklaring mengikuti template HTML perusahaan (ukuran dan warna dari CSS-nya).
 * `doc` dibuat dengan `createPdfDocument({ margin: INVOICE_MARGIN })`.
 */

const TEXT = '#222222';
const MUTED = '#666666';
const LABEL = '#555555';
const EN = '#888888';
const RULE_ROW = '#e6e6e6';
const RULE_END = '#dddddd';
const RULE_HEAD = '#cccccc';
const STATUS_COLOR: Record<HandoverStatus, string> = { DONE: '#1a8a5a', PENDING: '#c0392b', NA: '#999999' };

const REG = 'Helvetica';
const BOLD = 'Helvetica-Bold';
const ITALIC = 'Helvetica-Oblique';
const BOLD_ITALIC = 'Helvetica-BoldOblique';

const RIGHT_COL_W = 205;
const KEY_COL_W = 170;
const STATUS_COL_W = 80;
const BOX_W = 300;
const CELL_PAD = 3.5;
const BODY = 8.5;
const LOGO_BOX = { w: 130, h: 28 };
const SIGNATURE_BOX = { w: 130, h: 40 };

/** Potongan isi yang tingginya sudah diukur. `keep`: harus sehalaman dengan blok berikutnya. */
interface Block {
	gap: number;
	height: number;
	keep?: boolean;
	draw: (y: number) => void;
}

export function drawPaklaringPdf(doc: PDFKit.PDFDocument, d: { company: InvoiceCompanyData; paklaring: PaklaringRow }): void {
	const { company, paklaring: p } = d;
	const t = paklaringText(p, company.name);
	const L = doc.page.margins.left;
	const R = doc.page.width - doc.page.margins.right;
	const W = R - L;
	const TOP = doc.page.margins.top;
	const BOTTOM = doc.page.height - doc.page.margins.bottom;
	const RX = R - RIGHT_COL_W;
	const late = p.honorific === 'ALMH' ? 'Almh.' : 'Alm.';

	const logo = openSafe(doc, company.logoPng);
	const signature = openSafe(doc, company.signaturePng);
	const watermark = openSafe(doc, company.watermarkPng);

	const drawWatermark = () => {
		if (!watermark) return;
		const w = W * 0.78;
		const h = (w * watermark.height) / watermark.width;
		doc.opacity(0.75);
		doc.image(asSrc(watermark), doc.page.width - w, doc.page.height - 150 - h, { width: w, height: h });
		doc.opacity(1);
	};
	drawWatermark();
	doc.on('pageAdded', drawWatermark);

	// ── Alat bantu teks ─────────────────────────────────────────────────────────────────────────
	type Style = { font?: string; size?: number; color?: string; align?: 'left' | 'right' | 'center'; link?: string };
	const lineH = (font: string, size: number) => doc.font(font).fontSize(size).currentLineHeight(true);
	const widthOf = (text: string, font: string, size: number) => doc.font(font).fontSize(size).widthOfString(text);
	const heightOf = (text: string, width: number, o: Style = {}) =>
		doc.font(o.font ?? REG).fontSize(o.size ?? BODY).heightOfString(text, { width });
	const line = (text: string, x: number, y: number, o: Style = {}) =>
		doc.font(o.font ?? REG).fontSize(o.size ?? BODY).fillColor(o.color ?? TEXT).text(text, x, y, { lineBreak: false, ...(o.link ? { link: o.link, underline: false } : {}) });
	/** Teks yang boleh dibungkus; mengembalikan tinggi yang dipakai. */
	const para = (text: string, x: number, y: number, width: number, o: Style = {}) => {
		const h = heightOf(text, width, o);
		doc
			.font(o.font ?? REG)
			.fontSize(o.size ?? BODY)
			.fillColor(o.color ?? TEXT)
			.text(text, x, y, { width, align: o.align ?? 'left', ...(o.link ? { link: o.link, underline: false } : {}) });
		return h;
	};
	const rule = (y: number, color: string, width: number) => {
		doc.save().moveTo(L, y).lineTo(R, y).lineWidth(width).strokeColor(color).stroke().restore();
	};
	/** "Indonesia / English" dengan baseline sejajar. */
	const biLabel = (id: string, en: string, x: number, y: number, size: number, enSize: number) => {
		const head = `${id} `;
		line(head, x, y, { font: BOLD, size });
		line(`/ ${en}`, x + widthOf(head, BOLD, size), y + ((size - enSize) * 718) / 1000, { font: ITALIC, size: enSize, color: EN });
		return lineH(BOLD, size);
	};

	/**
	 * Paragraf rata kiri-kanan dengan potongan tebal. `continued` + `justify` pdfkit menghitung spasi per
	 * potongan, jadi barisnya ditata sendiri: sisa lebar dibagi rata ke spasi, kecuali di baris terakhir.
	 */
	const justified = (runs: TextRun[], width: number, size: number, color = TEXT) => {
		type Word = { parts: Array<{ text: string; font: string }>; width: number };
		const words: Word[] = [];
		let open = false;
		for (const r of runs) {
			const font = r.bold ? BOLD : REG;
			for (const token of r.text.split(/(\s+)/)) {
				if (token === '') continue;
				if (/^\s+$/.test(token)) {
					open = false;
					continue;
				}
				// Kata sangat panjang tanpa spasi dipotong supaya tidak keluar dari kolom.
				for (const [i, text] of (token.match(/.{1,50}/gu) ?? []).entries()) {
					if (!open || i > 0) words.push({ parts: [], width: 0 });
					const word = words[words.length - 1];
					word.parts.push({ text, font });
					word.width += widthOf(text, font, size);
					open = true;
				}
			}
		}
		const space = widthOf(' ', REG, size);
		const lines: Word[][] = [[]];
		let x = 0;
		for (const w of words) {
			const current = lines[lines.length - 1];
			if (current.length > 0 && x + space + w.width > width) {
				lines.push([w]);
				x = w.width;
			} else {
				x += (current.length > 0 ? space : 0) + w.width;
				current.push(w);
			}
		}
		const lh = lineH(REG, size) * 1.12;
		return {
			height: lines.length * lh,
			draw: (left: number, top: number) =>
				lines.forEach((ws, i) => {
					const used = ws.reduce((a, w) => a + w.width, 0);
					const gap = i === lines.length - 1 || ws.length === 1 ? space : (width - used) / (ws.length - 1);
					let cx = left;
					ws.forEach((w, n) => {
						w.parts.forEach((part, k) => {
							// Spasi ikut ditulis di akhir kata supaya teks yang disalin dari PDF tetap terpisah.
							const last = k === w.parts.length - 1 && n < ws.length - 1;
							line(last ? `${part.text} ` : part.text, cx, top + i * lh, { font: part.font, size, color });
							cx += widthOf(part.text, part.font, size);
						});
						cx += gap;
					});
				})
		};
	};

	const drawIcon = (kind: 'mail' | 'phone', x: number, y: number) => {
		doc.save();
		doc.translate(x, y).scale(9 / 24);
		doc.lineWidth(1.6).lineJoin('round').lineCap('round').strokeColor(LABEL);
		if (kind === 'mail') {
			doc.roundedRect(3, 5, 18, 14, 2).stroke();
			doc.path('M3 7l9 6 9-6').stroke();
		} else {
			doc.path('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2').stroke();
		}
		doc.restore();
	};

	// ── Kepala surat ────────────────────────────────────────────────────────────────────────────
	const leftW = RX - L - 20;
	let ly = TOP;
	if (logo) {
		const scale = Math.min(LOGO_BOX.w / logo.width, LOGO_BOX.h / logo.height);
		doc.image(asSrc(logo), L, TOP, { width: logo.width * scale, height: logo.height * scale });
		ly += logo.height * scale + 12;
	}
	ly += para(company.name, L, ly, leftW, { size: 8, color: MUTED });
	if (company.address) ly += para(company.address, L, ly, leftW, { size: 8, color: MUTED });
	ly += 5;
	const contactRow = (kind: 'mail' | 'phone', text: string, link: string) => {
		drawIcon(kind, L, ly);
		line(text, L + 14, ly + 1, { size: 8, color: MUTED, link });
		ly += 13;
	};
	if (company.email) contactRow('mail', company.email, `mailto:${company.email.trim()}`);
	if (company.phone) contactRow('phone', company.phone, telHref(company.phone));
	ly += 8;
	line('PERIHAL / SUBJECT', L, ly, { font: BOLD, size: 7, color: LABEL });
	ly += 11;
	ly += para(t.subject, L, ly, leftW, { font: BOLD, size: 9 });

	let ry = TOP;
	line('SURAT KETERANGAN KERJA', RX, ry, { font: BOLD, size: 14 });
	ry += 17;
	line('Paklaring / Certificate of Employment', RX, ry, { font: ITALIC, size: 8, color: EN });
	ry += 19;
	for (const [id, en, value] of [
		['Nomor Surat', 'Letter Number', p.letterNo],
		['Tanggal', 'Issue Date', formatLongDate(p.issueDate)]
	]) {
		ry += biLabel(id, en, RX, ry, 8.5, 8.5) + 1;
		ry += para(value, RX, ry, RIGHT_COL_W, { font: BOLD, size: 11 }) + 7;
	}
	ry += 5;
	line('DIBERIKAN KEPADA / ISSUED TO', RX, ry, { font: BOLD, size: 7, color: LABEL });
	ry += 11;
	const strong = { font: BOLD, size: 9 };
	const muted = { size: 8, color: MUTED };
	const issuedTo: Array<[string | null, Style]> =
		p.kind === 'DECEASED'
			? [
					[p.recipientName, strong],
					[p.recipientRelation, muted],
					[`dari ${late} ${p.employeeName} · NIK ${p.employeeNo}`, muted],
					[p.recipientPhone, muted]
				]
			: [
					[p.employeeName, strong],
					[p.employeePosition, strong],
					[`NIK: ${p.employeeNo}`, muted],
					[p.employeeEmail, muted]
				];
	for (const [text, style] of issuedTo) if (text) ry += para(text, RX, ry, RIGHT_COL_W, style) + 1;

	// ── Isi: blok-blok yang diukur dulu supaya tidak terpotong di batas halaman ──────────────────
	const blocks: Block[] = [];
	const heading = (id: string, en: string, gap = 13) => blocks.push({ gap, height: lineH(BOLD, 9) + 6, keep: true, draw: (y) => void biLabel(id, en, L, y, 9, 8) });
	const paragraph = (runs: TextRun[], gap: number, keep = false) => {
		const j = justified(runs, W, BODY);
		blocks.push({ gap, height: j.height, keep, draw: (y) => j.draw(L, y) });
	};

	heading('KETERANGAN', 'Statement', 16);
	paragraph(
		[
			{ text: 'Yang bertanda tangan di bawah ini, ' },
			{ text: company.signerName ?? '', bold: true },
			...(company.signerTitle ? [{ text: ' selaku ' }, { text: company.signerTitle, bold: true }] : []),
			{ text: ` ${company.signerTitle ? '' : 'dari '}${company.name}, dengan ini menerangkan bahwa:` }
		],
		0
	);

	const rows: Array<[string, string, string]> = [
		[p.kind === 'DECEASED' ? `Nama Lengkap (${late})` : 'Nama Lengkap', 'Full Name', p.employeeName],
		['Nomor Induk Karyawan', 'Employee ID', p.employeeNo],
		['Jabatan Terakhir', 'Last Position', p.employeePosition],
		['Periode Bekerja', 'Employment Period', `${formatLongDate(p.joinDate)} – ${formatLongDate(p.endDate)} (${tenure(p.joinDate, p.endDate)})`]
	];
	rows.forEach(([id, en, value], i) => {
		const last = i === rows.length - 1;
		const height = heightOf(value, W - KEY_COL_W) + CELL_PAD * 2;
		blocks.push({
			gap: i === 0 ? 5 : 0,
			height,
			draw: (y) => {
				biLabel(id, en, L, y + CELL_PAD, BODY, 7);
				para(value, L + KEY_COL_W, y + CELL_PAD, W - KEY_COL_W);
				rule(y + height, last ? RULE_END : RULE_ROW, last ? 1.2 : 0.6);
			}
		});
	});
	paragraph(t.body, 10);

	heading('ALASAN BERAKHIRNYA HUBUNGAN KERJA', 'Reason for Separation');
	{
		const style = { font: BOLD_ITALIC, size: 9 };
		const height = heightOf(t.reason, W - 12, style);
		blocks.push({
			gap: 0,
			height,
			draw: (y) => {
				doc.rect(L, y - 1, 3, height).fill(RULE_HEAD);
				para(t.reason, L + 12, y, W - 12, style);
			}
		});
	}

	if (p.handover.length > 0) {
		heading('SERAH TERIMA & OFFBOARDING', 'Handover Checklist');
		const headH = lineH(BOLD, BODY) + lineH(ITALIC, 7) + 4;
		blocks.push({
			gap: 0,
			height: headH,
			keep: true,
			draw: (y) => {
				line('Keterangan', L, y, { font: BOLD });
				line('Description', L, y + lineH(BOLD, BODY), { font: ITALIC, size: 7, color: EN });
				para('Status', R - STATUS_COL_W, y, STATUS_COL_W, { font: BOLD, align: 'right' });
				rule(y + headH, RULE_HEAD, 1.2);
			}
		});
		p.handover.forEach((h, i) => {
			const last = i === p.handover.length - 1;
			const textW = W - STATUS_COL_W - 10;
			const height = heightOf(h.text, textW) + CELL_PAD * 2;
			blocks.push({
				gap: 0,
				height,
				draw: (y) => {
					para(h.text, L, y + CELL_PAD, textW);
					para(HANDOVER_STATUS_LABELS[h.status], R - STATUS_COL_W, y + CELL_PAD, STATUS_COL_W, { font: h.status === 'NA' ? REG : BOLD, color: STATUS_COLOR[h.status], align: 'right' });
					rule(y + height, last ? RULE_END : RULE_ROW, last ? 1.2 : 0.6);
				}
			});
		});
	}

	{
		const j = justified([{ text: t.confidentiality }], BOX_W - 22, 7.8, LABEL);
		const titleH = lineH(BOLD, BODY) + 3;
		const height = 16 + titleH + j.height;
		blocks.push({
			gap: 13,
			height,
			draw: (y) => {
				doc.save().roundedRect(L, y, BOX_W, height, 4).lineWidth(0.6).fillOpacity(0.92).fillAndStroke('#f8f8f8', '#e4e4e4').restore();
				biLabel('KERAHASIAAN', 'Confidentiality', L + 11, y + 8, BODY, BODY);
				j.draw(L + 11, y + 8 + titleH);
			}
		});
	}

	paragraph([{ text: t.closing }], 12, true);

	{
		const place = `${p.city}, ${formatLongDate(p.issueDate)}`;
		const signer: Array<[string, Style]> = [];
		if (company.signerName) signer.push([company.signerName, { font: BOLD, align: 'right' }]);
		if (company.signerTitle) signer.push([company.signerTitle, { align: 'right' }]);
		const placeH = heightOf(place, W) + 2;
		const byH = lineH(BOLD, BODY) + 2;
		blocks.push({
			gap: 8,
			height: placeH + byH + SIGNATURE_BOX.h + 4 + signer.reduce((a, [text, o]) => a + heightOf(text, W, o), 0),
			draw: (y) => {
				let sy = y;
				para(place, L, sy, W, { align: 'right' });
				sy += placeH;
				para('Hormat kami,', L, sy, W, { font: BOLD, align: 'right' });
				sy += byH;
				// Tanpa gambar: ruang kosong untuk tanda tangan basah.
				if (signature) doc.image(asSrc(signature), R - SIGNATURE_BOX.w, sy, { fit: [SIGNATURE_BOX.w, SIGNATURE_BOX.h], align: 'right', valign: 'bottom' });
				sy += SIGNATURE_BOX.h + 4;
				for (const [text, o] of signer) sy += para(text, L, sy, W, o);
			}
		});
	}

	let y = Math.max(ly, ry);
	blocks.forEach((b, i) => {
		let need = b.gap + b.height;
		for (let k = i; blocks[k].keep && blocks[k + 1]; k++) need += blocks[k + 1].gap + blocks[k + 1].height;
		if (y !== TOP && y + need > BOTTOM) {
			doc.addPage();
			y = TOP;
		}
		if (y !== TOP) y += b.gap;
		b.draw(y);
		y += b.height;
	});

	// Kaki surat ada di dalam margin bawah; margin dinolkan sementara agar pdfkit tidak menambah halaman.
	const foot = `Dokumen ini diterbitkan secara resmi oleh ${company.name}.${company.email ? ` Verifikasi keabsahan dapat dilakukan melalui ${company.email}.` : ''}`;
	const bottom = doc.page.margins.bottom;
	doc.page.margins.bottom = 0;
	const footStyle: Style = { size: 6.8, color: '#999999', align: 'center' };
	para(foot, L, doc.page.height - 12 - heightOf(foot, W, footStyle), W, footStyle);
	doc.page.margins.bottom = bottom;
	doc.fillColor(TEXT);
}
