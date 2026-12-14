import { sql } from 'drizzle-orm';
import {
	type AnyPgColumn,
	boolean,
	check,
	customType,
	date,
	index,
	integer,
	jsonb,
	numeric,
	pgEnum,
	pgTable,
	primaryKey,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid,
	varchar
} from 'drizzle-orm/pg-core';
import type { HandoverItem } from '../../paklaring';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
const money = (name: string) => numeric(name, { precision: 18, scale: 2 });
const day = (name: string) => date(name, { mode: 'string' });
const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
	dataType: () => 'bytea',
	toDriver: (v) => Buffer.from(v),
	fromDriver: (v) => new Uint8Array(v)
});

export const userRole = pgEnum('user_role', ['admin', 'accountant', 'viewer']);
export const accountType = pgEnum('account_type', ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE']);
export const normalBalance = pgEnum('normal_balance', ['DEBIT', 'CREDIT']);
export const cashFlowCategory = pgEnum('cash_flow_category', ['OPERATING', 'INVESTING', 'FINANCING']);
export const ruleSource = pgEnum('rule_source', ['SYSTEM', 'USER']);
export const txDirection = pgEnum('tx_direction', ['DB', 'CR']);
export const uploadStatus = pgEnum('upload_status', ['processing', 'review', 'done', 'error']);
export const txSource = pgEnum('tx_source', ['RULE', 'AI', 'USER']);
export const journalType = pgEnum('journal_type', ['OPENING', 'TRANSACTION', 'CLOSING']);

// ── Better Auth ───────────────────────────────────────────────
export const user = pgTable('user', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: boolean('email_verified').notNull().default(false),
	image: text('image'),
	isSuperAdmin: boolean('is_super_admin').notNull().default(false),
	isActive: boolean('is_active').notNull().default(true),
	createdAt: createdAt(),
	updatedAt: updatedAt()
});

// Foto profil disimpan terpisah dari tabel user agar query user tetap ringan.
export const userAvatars = pgTable('user_avatars', {
	userId: uuid('user_id')
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' }),
	content: bytea('content').notNull(),
	mime: varchar('mime', { length: 20 }).notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const session = pgTable('session', {
	id: uuid('id').primaryKey().defaultRandom(),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
	token: text('token').notNull().unique(),
	ipAddress: text('ip_address'),
	userAgent: text('user_agent'),
	userId: uuid('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	createdAt: createdAt(),
	updatedAt: updatedAt()
});

export const authAccount = pgTable('account', {
	id: uuid('id').primaryKey().defaultRandom(),
	accountId: text('account_id').notNull(),
	providerId: text('provider_id').notNull(),
	userId: uuid('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	accessToken: text('access_token'),
	refreshToken: text('refresh_token'),
	idToken: text('id_token'),
	accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
	refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
	scope: text('scope'),
	password: text('password'),
	createdAt: createdAt(),
	updatedAt: updatedAt()
});

export const verification = pgTable('verification', {
	id: uuid('id').primaryKey().defaultRandom(),
	identifier: text('identifier').notNull(),
	value: text('value').notNull(),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
	createdAt: createdAt(),
	updatedAt: updatedAt()
});

// ── Multi-company ─────────────────────────────────────────────
export const companies = pgTable('companies', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: text('name').notNull(),
	npwp: varchar('npwp', { length: 20 }),
	address: text('address'),
	fiscalYear: varchar('fiscal_year', { length: 10 }).notNull().default('JANUARY'),
	currency: varchar('currency', { length: 5 }).notNull().default('IDR'),
	bankAccountId: uuid('bank_account_id').references((): AnyPgColumn => accounts.id, {
		onDelete: 'set null'
	}),
	logoUrl: text('logo_url'),
	// Kode dokumen (nomor invoice/PO), kontak, dan rekening pembayaran; semuanya opsional.
	code: varchar('code', { length: 15 }),
	email: text('email'),
	// Dicetak di paklaring menggantikan `email`; kosong = pakai `email`.
	paklaringEmail: text('paklaring_email'),
	phone: varchar('phone', { length: 30 }),
	bankName: varchar('bank_name', { length: 100 }),
	bankAccountNo: varchar('bank_account_no', { length: 50 }),
	bankAccountHolder: text('bank_account_holder'),
	swiftCode: varchar('swift_code', { length: 11 }),
	watermarkUrl: text('watermark_url'),
	createdAt: createdAt()
});

// Logo perusahaan disimpan terpisah dari tabel companies agar query companies tetap ringan.
export const companyLogos = pgTable('company_logos', {
	companyId: uuid('company_id')
		.primaryKey()
		.references(() => companies.id, { onDelete: 'cascade' }),
	content: bytea('content').notNull(),
	mime: varchar('mime', { length: 20 }).notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

// Gambar watermark per perusahaan, disimpan terpisah seperti companyLogos.
export const companyAssets = pgTable(
	'company_assets',
	{
		companyId: uuid('company_id')
			.notNull()
			.references(() => companies.id, { onDelete: 'cascade' }),
		kind: varchar('kind', { length: 20 }).$type<'watermark'>().notNull(),
		content: bytea('content').notNull(),
		mime: varchar('mime', { length: 20 }).notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.companyId, t.kind] })]
);

// Penandatangan dokumen (invoice, receipt, PO); gambar tanda tangan opsional. Dipilih saat PDF diunduh.
export const companySigners = pgTable('company_signers', {
	id: uuid('id').primaryKey().defaultRandom(),
	companyId: uuid('company_id')
		.notNull()
		.references(() => companies.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	title: text('title'),
	content: bytea('content'),
	mime: varchar('mime', { length: 20 }),
	createdAt: createdAt()
});

export const userCompanies = pgTable(
	'user_companies',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		companyId: uuid('company_id')
			.notNull()
			.references(() => companies.id, { onDelete: 'cascade' }),
		role: userRole('role').notNull()
	},
	(t) => [unique('user_companies_user_company_uq').on(t.userId, t.companyId)]
);

// ── Chart of Accounts ─────────────────────────────────────────
export const accounts = pgTable(
	'accounts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id')
			.notNull()
			.references(() => companies.id, { onDelete: 'cascade' }),
		code: varchar('code', { length: 20 }).notNull(),
		name: text('name').notNull(),
		type: accountType('type').notNull(),
		normalBal: normalBalance('normal_bal').notNull(),
		parentId: uuid('parent_id').references((): AnyPgColumn => accounts.id),
		cashFlowCat: cashFlowCategory('cash_flow_cat'),
		isActive: boolean('is_active').notNull().default(true)
	},
	(t) => [unique('accounts_company_code_uq').on(t.companyId, t.code), index('accounts_parent_idx').on(t.parentId)]
);

// ── Category rules ────────────────────────────────────────────
export const categoryRules = pgTable(
	'category_rules',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id')
			.notNull()
			.references(() => companies.id, { onDelete: 'cascade' }),
		keywordPattern: text('keyword_pattern').notNull(),
		accountId: uuid('account_id')
			.notNull()
			.references(() => accounts.id),
		direction: txDirection('direction'),
		priority: integer('priority').notNull().default(0),
		source: ruleSource('source').notNull().default('SYSTEM'),
		createdAt: createdAt()
	},
	(t) => [
		unique('category_rules_company_keyword_direction_uq')
			.on(t.companyId, t.keywordPattern, t.direction)
			.nullsNotDistinct()
	]
);

// ── Statement & transactions ──────────────────────────────────
export const statementUploads = pgTable(
	'statement_uploads',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id')
			.notNull()
			.references(() => companies.id, { onDelete: 'cascade' }),
		uploadedBy: uuid('uploaded_by').references(() => user.id, { onDelete: 'set null' }),
		filename: text('filename').notNull(),
		bank: varchar('bank', { length: 20 }).notNull().default('BCA'),
		accountNo: varchar('account_no', { length: 30 }).notNull(),
		periodStart: day('period_start').notNull(),
		periodEnd: day('period_end').notNull(),
		openingBalance: money('opening_balance').notNull(),
		closingBalance: money('closing_balance').notNull(),
		status: uploadStatus('status').notNull().default('processing'),
		balanceWarning: text('balance_warning'),
		errorMessage: text('error_message'),
		aiStatus: text('ai_status'),
		hasPdf: boolean('has_pdf').notNull().default(false),
		uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('statement_uploads_company_account_idx').on(t.companyId, t.accountNo)]
);

export const transactions = pgTable(
	'transactions',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		uploadId: uuid('upload_id')
			.notNull()
			.references(() => statementUploads.id, { onDelete: 'cascade' }),
		companyId: uuid('company_id')
			.notNull()
			.references(() => companies.id, { onDelete: 'cascade' }),
		lineNo: integer('line_no').notNull(),
		txnDate: day('txn_date').notNull(),
		description: text('description').notNull(),
		groupKey: text('group_key').notNull(),
		debit: money('debit').notNull().default('0'),
		credit: money('credit').notNull().default('0'),
		balance: money('balance'),
		accountId: uuid('account_id').references(() => accounts.id),
		isConfirmed: boolean('is_confirmed').notNull().default(false),
		aiConfidence: numeric('ai_confidence', { precision: 4, scale: 3 }),
		source: txSource('source'),
		aiSuggestedAccountId: uuid('ai_suggested_account_id').references(() => accounts.id),
		aiReason: text('ai_reason'),
		aiKeyword: text('ai_keyword'),
		confirmedBy: uuid('confirmed_by').references(() => user.id, { onDelete: 'set null' }),
		confirmedAt: timestamp('confirmed_at', { withTimezone: true })
	},
	(t) => [
		index('transactions_company_pending_idx').on(t.companyId, t.isConfirmed),
		index('transactions_upload_idx').on(t.uploadId, t.lineNo)
	]
);

// ── Journal ───────────────────────────────────────────────────
export const journalEntries = pgTable(
	'journal_entries',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id')
			.notNull()
			.references(() => companies.id, { onDelete: 'cascade' }),
		type: journalType('type').notNull(),
		uploadId: uuid('upload_id').references(() => statementUploads.id, { onDelete: 'cascade' }),
		transactionId: uuid('transaction_id')
			.unique()
			.references(() => transactions.id, { onDelete: 'cascade' }),
		entryDate: day('entry_date').notNull(),
		description: text('description'),
		refNo: varchar('ref_no', { length: 50 }),
		createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [index('journal_entries_company_date_idx').on(t.companyId, t.entryDate)]
);

export const fiscalClosings = pgTable(
	'fiscal_closings',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id')
			.notNull()
			.references(() => companies.id, { onDelete: 'cascade' }),
		periodStart: day('period_start').notNull(),
		periodEnd: day('period_end').notNull(),
		journalId: uuid('journal_id').references(() => journalEntries.id, { onDelete: 'set null' }),
		retainedEarningsAccountId: uuid('retained_earnings_account_id')
			.notNull()
			.references(() => accounts.id),
		closedBy: uuid('closed_by').references(() => user.id, { onDelete: 'set null' }),
		closedAt: timestamp('closed_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [unique('fiscal_closings_company_start_uq').on(t.companyId, t.periodStart)]
);

export const journalLines = pgTable(
	'journal_lines',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		journalId: uuid('journal_id')
			.notNull()
			.references(() => journalEntries.id, { onDelete: 'cascade' }),
		accountId: uuid('account_id')
			.notNull()
			.references(() => accounts.id),
		debit: money('debit').notNull().default('0'),
		credit: money('credit').notNull().default('0')
	},
	(t) => [
		index('journal_lines_account_idx').on(t.accountId),
		check(
			'journal_lines_one_side',
			sql`${t.debit} >= 0 AND ${t.credit} >= 0 AND ((${t.debit} = 0) <> (${t.credit} = 0))`
		)
	]
);

// ── Invoicing ─────────────────────────────────────────────────
export const contactKind = pgEnum('contact_kind', ['CUSTOMER', 'VENDOR', 'BOTH']);

export const contacts = pgTable('contacts', {
	id: uuid('id').primaryKey().defaultRandom(),
	companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
	kind: contactKind('kind').notNull(),
	name: text('name').notNull(),
	code: varchar('code', { length: 15 }),
	npwp: varchar('npwp', { length: 20 }),
	attention: text('attention'),
	position: text('position'),
	address: text('address'),
	email: text('email'),
	phone: varchar('phone', { length: 30 }),
	isActive: boolean('is_active').notNull().default(true),
	deletedAt: timestamp('deleted_at', { withTimezone: true }),
	createdAt: createdAt()
});

// Data karyawan berdiri sendiri (tidak terkait jurnal). Status aktif/tidak aktif diturunkan dari `endDate`.
export const employees = pgTable(
	'employees',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
		// NIK (Nomor Induk Karyawan); opsional, tetapi wajib ada sebelum paklaring dibuat.
		employeeNo: varchar('employee_no', { length: 50 }),
		name: text('name').notNull(),
		email: text('email'),
		position: text('position').notNull(),
		joinDate: day('join_date').notNull(),
		endDate: day('end_date'),
		baseSalary: money('base_salary').notNull(),
		allowance: money('allowance').notNull().default('0'),
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		createdAt: createdAt()
	},
	(t) => [
		index('employees_company_idx').on(t.companyId),
		uniqueIndex('employees_company_no_uq').on(t.companyId, t.employeeNo).where(sql`${t.deletedAt} IS NULL`),
		check('employees_end_after_join_ck', sql`${t.endDate} IS NULL OR ${t.endDate} >= ${t.joinDate}`),
		check('employees_amounts_ck', sql`${t.baseSalary} >= 0 AND ${t.allowance} >= 0`)
	]
);

export const paklaringKind = pgEnum('paklaring_kind', ['RESIGN', 'CONTRACT_END', 'LAYOFF', 'MISCONDUCT', 'RETIREMENT', 'ILLNESS', 'DECEASED']);

// Surat keterangan kerja, satu per karyawan. Data karyawan disalin saat disimpan supaya salinan lama tidak berubah.
export const paklaring = pgTable('paklaring', {
	id: uuid('id').primaryKey().defaultRandom(),
	companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
	employeeId: uuid('employee_id')
		.notNull()
		.unique('paklaring_employee_uq')
		.references(() => employees.id, { onDelete: 'cascade' }),
	letterNo: varchar('letter_no', { length: 50 }).notNull(),
	kind: paklaringKind('kind').notNull(),
	issueDate: day('issue_date').notNull(),
	city: text('city').notNull(),
	reason: text('reason'),
	handover: jsonb('handover').$type<HandoverItem[]>().notNull(),
	honorific: varchar('honorific', { length: 4 }).$type<'ALM' | 'ALMH'>(),
	recipientName: text('recipient_name'),
	recipientRelation: text('recipient_relation'),
	recipientPhone: varchar('recipient_phone', { length: 30 }),
	employeeName: text('employee_name').notNull(),
	employeeNo: varchar('employee_no', { length: 50 }).notNull(),
	employeePosition: text('employee_position').notNull(),
	employeeEmail: text('employee_email'),
	joinDate: day('join_date').notNull(),
	endDate: day('end_date').notNull(),
	lastSignerId: uuid('last_signer_id').references(() => companySigners.id, { onDelete: 'set null' }),
	createdAt: createdAt()
});

export const invoices = pgTable(
	'invoices',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
		contactId: uuid('contact_id').notNull().references(() => contacts.id),
		invoiceNo: varchar('invoice_no', { length: 50 }).notNull(),
		issueDate: day('issue_date').notNull(),
		dueDate: day('due_date'),
		subtotal: money('subtotal').notNull(),
		discount: money('discount').notNull().default('0'),
		taxRate: numeric('tax_rate', { precision: 5, scale: 2 }),
		taxAmount: money('tax_amount').notNull().default('0'),
		total: money('total').notNull(),
		subject: text('subject'),
		currency: varchar('currency', { length: 3 }).notNull().default('IDR'),
		notes: text('notes'),
		lastSignerId: uuid('last_signer_id').references(() => companySigners.id, { onDelete: 'set null' }),
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [unique('invoices_company_no_uq').on(t.companyId, t.invoiceNo)]
);

export const invoiceLines = pgTable('invoice_lines', {
	id: uuid('id').primaryKey().defaultRandom(),
	invoiceId: uuid('invoice_id').notNull().references(() => invoices.id, { onDelete: 'cascade' }),
	lineNo: integer('line_no').notNull(),
	description: text('description').notNull(),
	quantity: numeric('quantity', { precision: 12, scale: 2 }).notNull(),
	unitPrice: money('unit_price').notNull(),
	amount: money('amount').notNull()
});

// Payment receipt: salinan tetap dari invoice saat diterbitkan (data kontak, baris, nominal), tanpa jurnal.
export const paymentReceipts = pgTable(
	'payment_receipts',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
		invoiceId: uuid('invoice_id').notNull().references(() => invoices.id),
		receiptNo: varchar('receipt_no', { length: 50 }).notNull(),
		paymentDate: day('payment_date').notNull(),
		invoiceNo: varchar('invoice_no', { length: 50 }).notNull(),
		subject: text('subject'),
		currency: varchar('currency', { length: 3 }).notNull(),
		subtotal: money('subtotal').notNull(),
		discount: money('discount').notNull().default('0'),
		taxRate: numeric('tax_rate', { precision: 5, scale: 2 }),
		taxAmount: money('tax_amount').notNull().default('0'),
		total: money('total').notNull(),
		notes: text('notes'),
		lastSignerId: uuid('last_signer_id').references(() => companySigners.id, { onDelete: 'set null' }),
		contactName: text('contact_name').notNull(),
		contactAttention: text('contact_attention'),
		contactPosition: text('contact_position'),
		contactAddress: text('contact_address'),
		contactEmail: text('contact_email'),
		contactPhone: varchar('contact_phone', { length: 30 }),
		contactNpwp: varchar('contact_npwp', { length: 20 }),
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [
		// Nomor unik termasuk yang sudah dihapus, supaya tidak pernah dipakai ulang.
		unique('payment_receipts_company_no_uq').on(t.companyId, t.receiptNo),
		// Satu invoice hanya boleh punya satu receipt aktif.
		uniqueIndex('payment_receipts_active_invoice_uq').on(t.invoiceId).where(sql`${t.deletedAt} IS NULL`)
	]
);

export const paymentReceiptLines = pgTable('payment_receipt_lines', {
	id: uuid('id').primaryKey().defaultRandom(),
	receiptId: uuid('receipt_id').notNull().references(() => paymentReceipts.id, { onDelete: 'cascade' }),
	lineNo: integer('line_no').notNull(),
	description: text('description').notNull(),
	quantity: numeric('quantity', { precision: 12, scale: 2 }).notNull(),
	unitPrice: money('unit_price').notNull(),
	amount: money('amount').notNull()
});

// AR/AP: setiap entri selalu punya >=1 baris termin; entri "tanpa termin" memakai satu termin implisit (hasTerms=false).
export const arApKind = pgEnum('ar_ap_kind', ['AR', 'AP']);

export const arApEntries = pgTable('ar_ap_entries', {
	id: uuid('id').primaryKey().defaultRandom(),
	companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
	kind: arApKind('kind').notNull(),
	contactId: uuid('contact_id').notNull().references(() => contacts.id),
	title: text('title').notNull(),
	total: money('total').notNull(),
	currency: varchar('currency', { length: 3 }).notNull().default('IDR'),
	hasTerms: boolean('has_terms').notNull().default(false),
	deletedAt: timestamp('deleted_at', { withTimezone: true }),
	createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
	createdAt: createdAt()
});

export const arApTerms = pgTable(
	'ar_ap_terms',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		entryId: uuid('entry_id').notNull().references(() => arApEntries.id, { onDelete: 'cascade' }),
		termNo: integer('term_no').notNull(),
		name: text('name'),
		percent: numeric('percent', { precision: 5, scale: 2 }).notNull(),
		amount: money('amount').notNull(),
		paid: boolean('paid').notNull().default(false),
		invoiceId: uuid('invoice_id').references(() => invoices.id),
		purchaseOrderId: uuid('purchase_order_id').references(() => purchaseOrders.id)
	},
	(t) => [
		unique('ar_ap_terms_entry_no_uq').on(t.entryId, t.termNo),
		uniqueIndex('ar_ap_terms_invoice_uq').on(t.invoiceId).where(sql`${t.invoiceId} IS NOT NULL`),
		uniqueIndex('ar_ap_terms_po_uq').on(t.purchaseOrderId).where(sql`${t.purchaseOrderId} IS NOT NULL`),
		check('ar_ap_terms_one_doc_ck', sql`${t.invoiceId} IS NULL OR ${t.purchaseOrderId} IS NULL`)
	]
);

export const purchaseOrders = pgTable(
	'purchase_orders',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
		contactId: uuid('contact_id').notNull().references(() => contacts.id),
		poNo: varchar('po_no', { length: 50 }).notNull(),
		subject: text('subject'),
		currency: varchar('currency', { length: 3 }).notNull().default('IDR'),
		issueDate: day('issue_date').notNull(),
		expectedDate: day('expected_date'),
		subtotal: money('subtotal').notNull(),
		taxRate: numeric('tax_rate', { precision: 5, scale: 2 }),
		taxAmount: money('tax_amount').notNull().default('0'),
		total: money('total').notNull(),
		notes: text('notes'),
		lastSignerId: uuid('last_signer_id').references(() => companySigners.id, { onDelete: 'set null' }),
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [unique('purchase_orders_company_no_uq').on(t.companyId, t.poNo)]
);

export const purchaseOrderLines = pgTable('purchase_order_lines', {
	id: uuid('id').primaryKey().defaultRandom(),
	poId: uuid('po_id').notNull().references(() => purchaseOrders.id, { onDelete: 'cascade' }),
	lineNo: integer('line_no').notNull(),
	description: text('description').notNull(),
	quantity: numeric('quantity', { precision: 12, scale: 2 }).notNull(),
	unitPrice: money('unit_price').notNull(),
	amount: money('amount').notNull()
});

// Penawaran: satu baris per versi. Versi dikelompokkan oleh `base_no`; revisi 0 = versi pertama, revisi n tampil `-R<n>`.
// Versi terbaru = revisi tertinggi yang belum dihapus. Status dihitung saat dibaca (approved_at + valid_until).
export const quotations = pgTable(
	'quotations',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
		contactId: uuid('contact_id').notNull().references(() => contacts.id),
		baseNo: varchar('base_no', { length: 50 }).notNull(),
		revision: integer('revision').notNull().default(0),
		subject: text('subject'),
		currency: varchar('currency', { length: 3 }).notNull().default('IDR'),
		issueDate: day('issue_date').notNull(),
		validUntil: day('valid_until'),
		subtotal: money('subtotal').notNull(),
		discount: money('discount').notNull().default('0'),
		taxRate: numeric('tax_rate', { precision: 5, scale: 2 }),
		taxAmount: money('tax_amount').notNull().default('0'),
		total: money('total').notNull(),
		notes: text('notes'),
		lastSignerId: uuid('last_signer_id').references(() => companySigners.id, { onDelete: 'set null' }),
		approvedAt: timestamp('approved_at', { withTimezone: true }),
		approvedBy: uuid('approved_by').references(() => user.id, { onDelete: 'set null' }),
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
		createdBy: uuid('created_by').references(() => user.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	// Termasuk baris terhapus, supaya nomor revisi tidak pernah dipakai ulang.
	(t) => [unique('quotations_company_no_rev_uq').on(t.companyId, t.baseNo, t.revision)]
);

export const quotationLines = pgTable('quotation_lines', {
	id: uuid('id').primaryKey().defaultRandom(),
	quotationId: uuid('quotation_id').notNull().references(() => quotations.id, { onDelete: 'cascade' }),
	lineNo: integer('line_no').notNull(),
	description: text('description').notNull(),
	quantity: numeric('quantity', { precision: 12, scale: 2 }).notNull(),
	unitPrice: money('unit_price').notNull(),
	amount: money('amount').notNull()
});

export const documentNumberCounters = pgTable(
	'document_number_counters',
	{
		companyId: uuid('company_id').notNull().references(() => companies.id, { onDelete: 'cascade' }),
		prefix: varchar('prefix', { length: 10 }).notNull(),
		year: varchar('year', { length: 4 }).notNull(),
		lastSeq: integer('last_seq').notNull().default(0)
	},
	(t) => [primaryKey({ columns: [t.companyId, t.prefix, t.year] })]
);
