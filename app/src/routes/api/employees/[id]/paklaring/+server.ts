import { json } from '@sveltejs/kit';
import { PaklaringInput } from '$lib/schemas/paklaring';
import { apiHandler, parseJson } from '$lib/server/api';
import { createPaklaring, deletePaklaring, updatePaklaring } from '$lib/server/employees/paklaring';
import { requireRole } from '$lib/server/rbac';
import { parseId } from '$lib/server/validation';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) =>
	apiHandler(async () => {
		const ctx = requireRole(event, 'accountant');
		const employeeId = parseId(event.params.id, 'Karyawan');
		return json(await createPaklaring(ctx.companyId, employeeId, await parseJson(event.request, PaklaringInput)), { status: 201 });
	});

export const PUT: RequestHandler = (event) =>
	apiHandler(async () => {
		const ctx = requireRole(event, 'accountant');
		const employeeId = parseId(event.params.id, 'Karyawan');
		await updatePaklaring(ctx.companyId, employeeId, await parseJson(event.request, PaklaringInput));
		return json({ ok: true });
	});

export const DELETE: RequestHandler = (event) =>
	apiHandler(async () => {
		const ctx = requireRole(event, 'accountant');
		await deletePaklaring(ctx.companyId, parseId(event.params.id, 'Karyawan'));
		return json({ ok: true });
	});
