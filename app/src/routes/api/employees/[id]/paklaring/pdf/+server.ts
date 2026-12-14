import { ApiError, apiHandler } from '$lib/server/api';
import { getCompany } from '$lib/server/company/service';
import { signerForDownload } from '$lib/server/company/signers';
import { paklaring as paklaringTable } from '$lib/server/db/schema';
import { getPaklaring } from '$lib/server/employees/paklaring';
import { drawPaklaringPdf } from '$lib/server/employees/paklaring-pdf';
import { INVOICE_MARGIN } from '$lib/server/invoicing/invoice-pdf';
import { requireRole } from '$lib/server/rbac';
import { getInvoiceCompanyData } from '$lib/server/reports/company';
import { createPdfDocument, finishPdf, pdfResponse } from '$lib/server/reports/pdf-scaffold';
import { parseId } from '$lib/server/validation';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = (event) =>
	apiHandler(async () => {
		const ctx = requireRole(event, 'accountant');
		const paklaring = await getPaklaring(ctx.companyId, parseId(event.params.id, 'Karyawan'));
		const signerId = await signerForDownload(ctx.companyId, paklaringTable, paklaring, event.url.searchParams.get('signer'));
		if (!signerId) throw new ApiError(422, 'missing_signer', 'Tambahkan penandatangan di Pengaturan Perusahaan sebelum mengunduh paklaring');
		const [company, { paklaringEmail }] = await Promise.all([getInvoiceCompanyData(ctx.companyId, signerId), getCompany(ctx.companyId)]);

		const doc = createPdfDocument({ margin: INVOICE_MARGIN });
		drawPaklaringPdf(doc, { company: { ...company, email: paklaringEmail ?? company.email }, paklaring });
		return pdfResponse(await finishPdf(doc), `paklaring-${paklaring.letterNo.replaceAll('/', '-')}.pdf`);
	});
