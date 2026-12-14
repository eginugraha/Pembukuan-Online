import { z } from 'zod';
import { COA_TEMPLATE_IDS } from '../coa-templates';
import { documentCode, optionalText, requiredText } from './common';

const CompanyFields = z.object({
	name: requiredText('Nama perusahaan', 200),
	npwp: optionalText('NPWP', 20),
	address: optionalText('Alamat', 500)
});

export const CreateCompanyInput = CompanyFields.extend({
	coaTemplate: z.enum(COA_TEMPLATE_IDS, { error: 'Template bagan akun tidak valid' }).default('general')
});
const optionalEmail = z.string().trim().max(200).email('Format email tidak valid').nullable().optional().or(z.literal(''));

export const UpdateCompanyInput = CompanyFields.extend({
	bankAccountId: z.uuid('Akun bank tidak valid').nullable().optional(),
	code: documentCode,
	email: optionalEmail,
	paklaringEmail: optionalEmail,
	phone: optionalText('Telepon', 30),
	bankName: optionalText('Nama bank', 100),
	bankAccountNo: optionalText('Nomor rekening', 50),
	bankAccountHolder: optionalText('Nama pemilik rekening', 200),
	swiftCode: z
		.string()
		.trim()
		.toUpperCase()
		.max(11, 'Kode SWIFT maksimal 11 karakter')
		.nullable()
		.optional(),
});
export type UpdateCompanyInput = z.infer<typeof UpdateCompanyInput>;

export const DeleteCompanyInput = z.object({ confirmName: z.string() });
export type DeleteCompanyInput = z.infer<typeof DeleteCompanyInput>;

export const ChangeTemplateInput = z.object({
	target: z.enum(COA_TEMPLATE_IDS, { error: 'Template bagan akun tidak valid' }),
	fingerprint: z.string().min(1),
	conflicts: z.record(
		z.string(),
		z.object({ action: z.enum(['rename', 'keep']), reactivate: z.boolean().default(false) })
	),
	missing: z.record(z.string(), z.enum(['keep', 'deactivate'])), // key = accountId
	skip: z.array(z.string()).default([]) // templateCode dari additions yang dilewati
});
export type ChangeTemplateInput = z.infer<typeof ChangeTemplateInput>;
