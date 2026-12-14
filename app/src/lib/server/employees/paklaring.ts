import { and, desc, eq, getTableColumns, isNull } from 'drizzle-orm';
import { formatPaklaringNumber } from '../../document-number';
import { REQUIREMENT_LABELS, type PaklaringRequirement } from '../../paklaring';
import type { PaklaringInput } from '../../schemas/paklaring';
import { ApiError, notFound } from '../api';
import { db, type Executor } from '../db';
import { companies, companySigners, employees, paklaring } from '../db/schema';
import { nextSequence, requireCompanyCode } from '../invoicing/numbering';
import { lockEmployee, type EmployeeRow } from './service';

export interface PaklaringRow extends PaklaringInput {
	id: string;
	letterNo: string;
	lastSignerId: string | null;
	employeeName: string;
	employeeNo: string;
	employeePosition: string;
	employeeEmail: string | null;
	joinDate: string;
	endDate: string;
}

/** Yang masih kurang dari karyawan itu sendiri; berlaku juga saat surat yang ada disimpan ulang. */
function missingFromEmployee(employee: EmployeeRow): PaklaringRequirement[] {
	const missing: PaklaringRequirement[] = [];
	if (employee.status !== 'INACTIVE') missing.push('INACTIVE');
	if (!employee.employeeNo) missing.push('NIK');
	return missing;
}

/** Semua yang masih kurang sebelum paklaring karyawan ini bisa dibuat; `[]` bila sudah siap. */
export async function missingRequirements(companyId: string, employee: EmployeeRow, ex: Executor = db): Promise<PaklaringRequirement[]> {
	const missing = missingFromEmployee(employee);
	const [company] = await ex.select({ code: companies.code }).from(companies).where(eq(companies.id, companyId));
	if (!company?.code) missing.push('COMPANY_CODE');
	const [signer] = await ex.select({ id: companySigners.id }).from(companySigners).where(eq(companySigners.companyId, companyId)).limit(1);
	if (!signer) missing.push('SIGNER');
	return missing;
}

export function assertReady(missing: PaklaringRequirement[]): void {
	if (missing.length === 0) return;
	const list = missing.map((m) => REQUIREMENT_LABELS[m]).join(', ');
	throw new ApiError(422, 'paklaring_not_ready', `Paklaring belum bisa dibuat. Lengkapi dulu: ${list}`);
}

const snapshotOf = (e: EmployeeRow) => ({
	employeeName: e.name,
	employeeNo: e.employeeNo!,
	employeePosition: e.position,
	employeeEmail: e.email,
	joinDate: e.joinDate,
	endDate: e.endDate!
});

export async function findPaklaring(companyId: string, employeeId: string): Promise<PaklaringRow | null> {
	const { companyId: _c, employeeId: _e, createdAt: _t, ...columns } = getTableColumns(paklaring);
	const [row] = await db
		.select(columns)
		.from(paklaring)
		.innerJoin(employees, eq(employees.id, paklaring.employeeId))
		.where(and(eq(paklaring.employeeId, employeeId), eq(paklaring.companyId, companyId), isNull(employees.deletedAt)));
	return row ?? null;
}

export async function getPaklaring(companyId: string, employeeId: string): Promise<PaklaringRow> {
	const row = await findPaklaring(companyId, employeeId);
	if (!row) throw notFound('Paklaring');
	return row;
}

/** Kota dari surat yang terakhir dibuat perusahaan ini, sebagai isian awal surat baru. */
export async function lastPaklaringCity(companyId: string): Promise<string> {
	const [row] = await db
		.select({ city: paklaring.city })
		.from(paklaring)
		.where(eq(paklaring.companyId, companyId))
		.orderBy(desc(paklaring.createdAt))
		.limit(1);
	return row?.city ?? '';
}

export async function createPaklaring(companyId: string, employeeId: string, input: PaklaringInput): Promise<{ id: string }> {
	return db.transaction(async (tx) => {
		const employee = await lockEmployee(tx, companyId, employeeId);
		// Sebelum mengambil nomor, supaya penolakan tidak membuang nomor surat.
		if (employee.hasPaklaring) throw new ApiError(409, 'paklaring_exists', 'Karyawan ini sudah punya paklaring. Muat ulang halaman');
		assertReady(await missingRequirements(companyId, employee, tx));
		const companyCode = await requireCompanyCode(tx, companyId);
		const seq = await nextSequence(tx, companyId, 'SKK', input.issueDate.slice(0, 4));
		const [row] = await tx
			.insert(paklaring)
			.values({
				companyId,
				employeeId,
				letterNo: formatPaklaringNumber({ seq, companyCode, issueDate: input.issueDate }),
				...input,
				...snapshotOf(employee)
			})
			.returning({ id: paklaring.id });
		return row;
	});
}

/** Nomor surat tetap; salinan data karyawan diperbarui. */
export async function updatePaklaring(companyId: string, employeeId: string, input: PaklaringInput): Promise<void> {
	await db.transaction(async (tx) => {
		const employee = await lockEmployee(tx, companyId, employeeId);
		if (!employee.hasPaklaring) throw notFound('Paklaring');
		assertReady(missingFromEmployee(employee));
		await tx.update(paklaring).set({ ...input, ...snapshotOf(employee) }).where(eq(paklaring.employeeId, employeeId));
	});
}

export async function deletePaklaring(companyId: string, employeeId: string): Promise<void> {
	await db.transaction(async (tx) => {
		const employee = await lockEmployee(tx, companyId, employeeId);
		if (!employee.hasPaklaring) throw notFound('Paklaring');
		await tx.delete(paklaring).where(eq(paklaring.employeeId, employeeId));
	});
}
