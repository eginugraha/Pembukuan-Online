import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { ApiError, notFound } from '../api';
import { db, type Tx } from '../db';
import { isUniqueViolation } from '../db/errors';
import { employees, paklaring } from '../db/schema';
import type { EmployeeInput, EmployeeStatus } from '../../schemas/employee';

export interface EmployeeListItem {
	id: string;
	employeeNo: string | null;
	name: string;
	email: string | null;
	position: string;
	joinDate: string;
	endDate: string | null;
	status: EmployeeStatus;
	hasPaklaring: boolean;
}
export interface EmployeeRow extends EmployeeListItem {
	baseSalary: string;
	allowance: string;
}

const LIST_COLUMNS = {
	id: employees.id,
	employeeNo: employees.employeeNo,
	name: employees.name,
	email: employees.email,
	position: employees.position,
	joinDate: employees.joinDate,
	endDate: employees.endDate,
	hasPaklaring: sql<boolean>`${isNotNull(paklaring.id)}`
};
const ROW_COLUMNS = { ...LIST_COLUMNS, baseSalary: employees.baseSalary, allowance: employees.allowance };

const withStatus = <T extends { endDate: string | null }>(row: T) => ({
	...row,
	status: (row.endDate === null ? 'ACTIVE' : 'INACTIVE') as EmployeeStatus
});

/** Karyawan milik perusahaan ini yang belum dihapus. */
const owned = (companyId: string, id: string) =>
	and(eq(employees.id, id), eq(employees.companyId, companyId), isNull(employees.deletedAt));

/** `status` tidak punya kolom: cukup `endDate`, yang sudah dikosongkan skema bila statusnya Aktif. */
const toColumns = ({ status: _status, ...columns }: EmployeeInput) => columns;

/** Jalankan penyimpanan; NIK yang sudah dipakai menjadi pesan di field NIK. */
async function savingEmployeeNo<T>(save: () => Promise<T>): Promise<T> {
	try {
		return await save();
	} catch (e) {
		if (isUniqueViolation(e, 'employees_company_no_uq')) {
			throw new ApiError(409, 'duplicate_employee_no', 'NIK ini sudah dipakai karyawan lain', undefined, { field: 'employeeNo' });
		}
		throw e;
	}
}

/** Tanpa gaji dan tunjangan: keduanya hanya dibaca di halaman detail dan form. */
export async function listEmployees(companyId: string): Promise<EmployeeListItem[]> {
	const rows = await db
		.select(LIST_COLUMNS)
		.from(employees)
		.leftJoin(paklaring, eq(paklaring.employeeId, employees.id))
		.where(and(eq(employees.companyId, companyId), isNull(employees.deletedAt)))
		.orderBy(asc(employees.name));
	return rows.map(withStatus);
}

export async function getEmployee(companyId: string, id: string): Promise<EmployeeRow> {
	const [row] = await db
		.select(ROW_COLUMNS)
		.from(employees)
		.leftJoin(paklaring, eq(paklaring.employeeId, employees.id))
		.where(owned(companyId, id));
	if (!row) throw notFound('Karyawan');
	return withStatus(row);
}

/**
 * Kunci baris karyawan sampai transaksi selesai, lalu baca. Dipakai sebelum membuat paklaring dan sebelum
 * mengaktifkan kembali, supaya keduanya tidak saling mendahului.
 */
export async function lockEmployee(tx: Tx, companyId: string, id: string): Promise<EmployeeRow> {
	await tx.select({ id: employees.id }).from(employees).where(owned(companyId, id)).for('update');
	const [row] = await tx
		.select(ROW_COLUMNS)
		.from(employees)
		.leftJoin(paklaring, eq(paklaring.employeeId, employees.id))
		.where(owned(companyId, id));
	if (!row) throw notFound('Karyawan');
	return withStatus(row);
}

/**
 * Nomor urut berikutnya untuk NIK berformat tahun + 3 digit (lihat `suggestEmployeeNo`). Berlanjut lintas tahun;
 * karyawan terhapus ikut dihitung supaya nomornya tidak dipakai lagi. NIK berformat lain diabaikan.
 */
export async function nextEmployeeSequence(companyId: string): Promise<number> {
	const [row] = await db
		.select({ last: sql<number>`COALESCE(MAX(RIGHT(${employees.employeeNo}, 3)::int), 0)` })
		.from(employees)
		.where(and(eq(employees.companyId, companyId), sql`${employees.employeeNo} ~ '^(19|20)[0-9]{5}$'`));
	return Number(row.last) + 1;
}

export async function createEmployee(companyId: string, input: EmployeeInput): Promise<{ id: string }> {
	const [row] = await savingEmployeeNo(() =>
		db
			.insert(employees)
			.values({ companyId, ...toColumns(input) })
			.returning({ id: employees.id })
	);
	return row;
}

export async function updateEmployee(companyId: string, id: string, input: EmployeeInput): Promise<void> {
	await savingEmployeeNo(() =>
		db.transaction(async (tx) => {
			const current = await lockEmployee(tx, companyId, id);
			if (input.status === 'ACTIVE' && current.hasPaklaring) {
				throw new ApiError(409, 'has_paklaring', 'Hapus paklaring karyawan ini sebelum mengaktifkannya kembali', undefined, { field: 'status' });
			}
			await tx.update(employees).set(toColumns(input)).where(owned(companyId, id));
		})
	);
}

/** Soft delete: barisnya tetap ada di database, tetapi tidak bisa dibaca lagi dari aplikasi. */
export async function deleteEmployee(companyId: string, id: string): Promise<void> {
	const deleted = await db
		.update(employees)
		.set({ deletedAt: new Date() })
		.where(owned(companyId, id))
		.returning({ id: employees.id });
	if (deleted.length === 0) throw notFound('Karyawan');
}
