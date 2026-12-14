import { z } from 'zod';
import { HANDOVER_STATUS_LABELS, MAX_HANDOVER_ROWS, PAKLARING_KIND_LABELS, type HandoverStatus, type PaklaringKind } from '../paklaring';
import { optionalText, requiredText } from './common';
import { employeeDate } from './employee';

const OTHER_KINDS = (Object.keys(PAKLARING_KIND_LABELS) as PaklaringKind[]).filter((k) => k !== 'DECEASED');

const common = {
	issueDate: z.string({ error: 'Tanggal surat wajib diisi' }).min(1, 'Tanggal surat wajib diisi').pipe(employeeDate),
	city: requiredText('Kota', 100),
	reason: optionalText('Alasan', 300).transform((v) => v || null),
	handover: z
		.array(
			z.object({
				text: requiredText('Keterangan serah terima', 100),
				status: z.enum(Object.keys(HANDOVER_STATUS_LABELS) as HandoverStatus[], { error: 'Status serah terima wajib dipilih' })
			}),
			{ error: 'Serah terima tidak valid' }
		)
		.max(MAX_HANDOVER_ROWS, `Serah terima maksimal ${MAX_HANDOVER_ROWS} baris`)
};

// Isian ahli waris hanya diperiksa dan disimpan untuk jenis Meninggal.
export const PaklaringInput = z
	.discriminatedUnion(
		'kind',
		[
			z.object({ kind: z.enum(OTHER_KINDS as Exclude<PaklaringKind, 'DECEASED'>[]), ...common }),
			z.object({
				kind: z.literal('DECEASED'),
				...common,
				honorific: z.enum(['ALM', 'ALMH'], { error: 'Sebutan wajib dipilih' }),
				recipientName: requiredText('Nama ahli waris', 200),
				recipientRelation: requiredText('Hubungan', 100),
				recipientPhone: optionalText('Telepon', 30).transform((v) => v || null)
			})
		],
		{ error: 'Jenis wajib dipilih' }
	)
	.transform((v) => {
		const heir = v.kind === 'DECEASED' ? v : null;
		return {
			kind: v.kind as PaklaringKind,
			issueDate: v.issueDate,
			city: v.city,
			reason: v.reason,
			handover: v.handover,
			honorific: heir?.honorific ?? null,
			recipientName: heir?.recipientName ?? null,
			recipientRelation: heir?.recipientRelation ?? null,
			recipientPhone: heir?.recipientPhone ?? null
		};
	});
export type PaklaringInput = z.infer<typeof PaklaringInput>;
