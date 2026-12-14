/** NIK berformat tahun masuk + 3 digit nomor urut, mis. "2023014"; '' bila belum bisa disarankan. */
export function suggestEmployeeNo(joinDate: string, sequence: number): string {
	const year = joinDate.slice(0, 4);
	if (!/^(19|20)\d{2}$/.test(year) || sequence > 999) return '';
	return `${year}${String(sequence).padStart(3, '0')}`;
}
