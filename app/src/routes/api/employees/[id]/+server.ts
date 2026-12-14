import { json } from '@sveltejs/kit';
import { EmployeeInput } from '$lib/schemas/employee';
import { apiHandler, parseJson } from '$lib/server/api';
import { deleteEmployee, getEmployee, updateEmployee } from '$lib/server/employees/service';
import { requireRole } from '$lib/server/rbac';
import { parseId } from '$lib/server/validation';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) =>
	apiHandler(async () => {
		const ctx = requireRole(event, 'accountant');
		return json({ employee: await getEmployee(ctx.companyId, parseId(event.params.id, 'Karyawan')) });
	});

export const PUT: RequestHandler = (event) =>
	apiHandler(async () => {
		const ctx = requireRole(event, 'accountant');
		await updateEmployee(ctx.companyId, parseId(event.params.id, 'Karyawan'), await parseJson(event.request, EmployeeInput));
		return json({ ok: true });
	});

export const DELETE: RequestHandler = (event) =>
	apiHandler(async () => {
		const ctx = requireRole(event, 'accountant');
		await deleteEmployee(ctx.companyId, parseId(event.params.id, 'Karyawan'));
		return json({ ok: true });
	});
