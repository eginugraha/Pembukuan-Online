export const PAKLARING_KIND_LABELS = {
	RESIGN: 'Pengunduran Diri',
	CONTRACT_END: 'Kontrak Berakhir',
	LAYOFF: 'PHK Efisiensi',
	// Hanya untuk aplikasi; kata "pelanggaran" tidak pernah dicetak di surat.
	MISCONDUCT: 'PHK Pelanggaran',
	RETIREMENT: 'Pensiun',
	ILLNESS: 'Sakit Berkepanjangan',
	DECEASED: 'Meninggal Dunia'
} as const;
export type PaklaringKind = keyof typeof PAKLARING_KIND_LABELS;

export const HANDOVER_STATUS_LABELS = { DONE: 'Selesai', PENDING: 'Belum', NA: 'Tidak Berlaku' } as const;
export type HandoverStatus = keyof typeof HANDOVER_STATUS_LABELS;
export interface HandoverItem {
	text: string;
	status: HandoverStatus;
}
export const MAX_HANDOVER_ROWS = 10;

/** Yang harus dilengkapi sebelum paklaring bisa dibuat. */
export const REQUIREMENT_LABELS = {
	INACTIVE: 'status karyawan Tidak aktif',
	NIK: 'NIK karyawan',
	COMPANY_CODE: 'kode perusahaan',
	SIGNER: 'penandatangan'
} as const;
export type PaklaringRequirement = keyof typeof REQUIREMENT_LABELS;

type Row = string | [text: string, status: HandoverStatus];

const LAPTOP = 'Pengembalian laptop & perangkat kerja kantor';
const ACCOUNTS = 'Penonaktifan akun email, SSO & aplikasi internal';
const REPOSITORY = 'Pencabutan akses repository kode (GitHub/GitLab)';
const SERVERS = 'Pencabutan akses server, cloud console & database';
const DOCUMENTATION = 'Dokumentasi teknis & knowledge transfer ke tim';

const COMMON: Row[] = [LAPTOP, ACCOUNTS, REPOSITORY, SERVERS, 'Serah terima kredensial, API key & secret yang dikelola', DOCUMENTATION];
const BY_KIND: Partial<Record<PaklaringKind, Row[]>> = {
	MISCONDUCT: [LAPTOP, ACCOUNTS, REPOSITORY, SERVERS, 'Rotasi kredensial, API key & secret yang pernah diakses', DOCUMENTATION],
	ILLNESS: [
		`${LAPTOP} (melalui keluarga)`,
		ACCOUNTS,
		'Pencabutan akses repository desain & kode (Figma/GitHub)',
		[SERVERS, 'NA'],
		'Serah terima file desain & aset yang dikelola',
		['Knowledge transfer langsung ke tim', 'NA']
	],
	DECEASED: [
		`${LAPTOP} (melalui keluarga)`,
		ACCOUNTS,
		REPOSITORY,
		SERVERS,
		'Rotasi kredensial, API key & secret yang dikelola',
		['Knowledge transfer (diambil alih oleh tim)', 'NA']
	]
};

export function defaultHandover(kind: PaklaringKind): HandoverItem[] {
	return (BY_KIND[kind] ?? COMMON).map((r) => (typeof r === 'string' ? { text: r, status: 'DONE' } : { text: r[0], status: r[1] }));
}

/** Ganti jenis: checklist yang belum disentuh ikut berganti, yang sudah diubah pengguna dipertahankan. */
export function handoverAfterKindChange(current: HandoverItem[], from: PaklaringKind, to: PaklaringKind): HandoverItem[] {
	const before = defaultHandover(from);
	const untouched = current.length === before.length && current.every((h, i) => h.text === before[i].text && h.status === before[i].status);
	return untouched ? defaultHandover(to) : current;
}
