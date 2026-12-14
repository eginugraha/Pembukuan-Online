import { assertReady, findPaklaring, lastPaklaringCity, missingRequirements } from '$lib/server/employees/paklaring';
import { getEmployee } from '$lib/server/employees/service';
import { requirePageRole } from '$lib/server/rbac';
import { withPageErrors } from '$lib/server/page';
import { parseId } from '$lib/server/validation';
import type { PageServerLoad } from './$types';

/** Satu halaman untuk membuat dan mengubah: `paklaring` null berarti surat baru. */
export const load: PageServerLoad = async (event) => {
	const ctx = requirePageRole(event, 'accountant');
	return withPageErrors(async () => {
		const employee = await getEmployee(ctx.companyId, parseId(event.params.id, 'Karyawan'));
		const paklaring = await findPaklaring(ctx.companyId, employee.id);
		// Surat yang sudah ada tetap bisa diubah walaupun kode perusahaan atau penandatangan kosong.
		const missing = await missingRequirements(ctx.companyId, employee);
		assertReady(paklaring ? missing.filter((m) => m === 'INACTIVE' || m === 'NIK') : missing);
		return { employee, paklaring, city: await lastPaklaringCity(ctx.companyId) };
	});
};
