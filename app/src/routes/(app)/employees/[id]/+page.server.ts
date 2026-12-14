import { listSigners } from '$lib/server/company/signers';
import { findPaklaring, missingRequirements } from '$lib/server/employees/paklaring';
import { getEmployee } from '$lib/server/employees/service';
import { requirePageRole } from '$lib/server/rbac';
import { withPageErrors } from '$lib/server/page';
import { parseId } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const ctx = requirePageRole(event, 'accountant');
	const employee = await withPageErrors(async () => getEmployee(ctx.companyId, parseId(event.params.id, 'Karyawan')));
	const [paklaring, missing, signers] = await Promise.all([
		findPaklaring(ctx.companyId, employee.id),
		missingRequirements(ctx.companyId, employee),
		listSigners(ctx.companyId)
	]);
	return { employee, paklaring, missing, signers };
};
