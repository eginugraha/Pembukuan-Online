/** Pilihan jabatan di form karyawan, urut abjad. Jabatan baru cukup ditambahkan di sini. */
export const EMPLOYEE_POSITIONS = [
	'Admin',
	'Backend Developer',
	'CEO',
	'COO',
	'DevOps',
	'Frontend Developer',
	'Full Stack Developer',
	'Mobile Developer',
	'Office Boy',
	'Project Manager',
	'Quality Assurance',
	'System Analyst',
	'Technical Lead',
	'UI/UX Designer'
] as const;

/** Opsi dropdown; jabatan tersimpan yang tidak ada di daftar ikut ditampilkan supaya tidak hilang saat diubah. */
export function positionOptions(current: string): { value: string; label: string }[] {
	const all: string[] = [...EMPLOYEE_POSITIONS];
	if (current && !all.includes(current)) all.push(current);
	return all.map((p) => ({ value: p, label: p }));
}
