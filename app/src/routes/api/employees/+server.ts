import { json } from '@sveltejs/kit';
import { EmployeeInput } from '$lib/schemas/employee';
import { apiHandler, parseJson } from '$lib/server/api';
import { createEmployee, listEmployees } from '$lib/server/employees/service';
import { requireRole } from '$lib/server/rbac';
import type { RequestHandler } from './$types';

// Berisi gaji: Viewer tidak boleh membaca data karyawan, termasuk daftarnya.
export const GET: RequestHandler = (event) =>
	apiHandler(async () => {
		const ctx = requireRole(event, 'accountant');
		return json({ employees: await listEmployees(ctx.companyId) });
	});

export const POST: RequestHandler = (event) =>
	apiHandler(async () => {
		const ctx = requireRole(event, 'accountant');
		const input = await parseJson(event.request, EmployeeInput);
		return json(await createEmployee(ctx.companyId, input), { status: 201 });
	});
