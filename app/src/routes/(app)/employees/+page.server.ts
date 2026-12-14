import { listEmployees } from '$lib/server/employees/service';
import { requirePageRole } from '$lib/server/rbac';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const ctx = requirePageRole(event, 'accountant');
	return { employees: await listEmployees(ctx.companyId) };
};
