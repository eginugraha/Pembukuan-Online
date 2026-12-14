import { getEmployee } from '$lib/server/employees/service';
import { requirePageRole } from '$lib/server/rbac';
import { withPageErrors } from '$lib/server/page';
import { parseId } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const ctx = requirePageRole(event, 'accountant');
	return { employee: await withPageErrors(async () => getEmployee(ctx.companyId, parseId(event.params.id, 'Karyawan'))) };
};
