<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import DataTable from '$lib/components/DataTable.svelte';
	import DeleteDocumentDialog from '$lib/components/DeleteDocumentDialog.svelte';
	import SimpleSelect from '$lib/components/SimpleSelect.svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import * as Alert from '$lib/components/ui/alert/index.js';
	import type { Column } from '$lib/table';
	import { apiFetch } from '$lib/api-client';
	import { formatDate } from '$lib/dates';
	import { EMPLOYEE_STATUS_LABELS } from '$lib/schemas/employee';

	let { data } = $props();
	type Employee = (typeof data.employees)[number];

	const COLUMNS: Column<Employee>[] = [
		{ key: 'employeeNo', label: 'NIK', sortable: true, searchable: true, sortValue: (e) => e.employeeNo ?? '', text: (e) => e.employeeNo ?? '' },
		// Email tampil di bawah nama, jadi ikut dicari lewat kolom ini; urutannya tetap menurut nama.
		{ key: 'name', label: 'Nama', sortable: true, searchable: true, sortValue: (e) => e.name, text: (e) => `${e.name} ${e.email ?? ''}` },
		{ key: 'position', label: 'Jabatan', sortable: true, searchable: true, text: (e) => e.position },
		{ key: 'joinDate', label: 'Tanggal masuk', sortable: true, sortValue: (e) => e.joinDate, text: (e) => formatDate(e.joinDate) },
		{ key: 'status', label: 'Status', sortable: true, text: (e) => EMPLOYEE_STATUS_LABELS[e.status] },
		{ key: 'actions', label: 'Aksi' }
	];
	const STATUS_OPTIONS = [
		{ value: 'ALL', label: 'Semua' },
		...Object.entries(EMPLOYEE_STATUS_LABELS).map(([value, label]) => ({ value, label }))
	];

	let statusFilter = $state('ALL');
	const rows = $derived(statusFilter === 'ALL' ? data.employees : data.employees.filter((e) => e.status === statusFilter));

	let deleting = $state<Employee | null>(null);
	let deleteOpen = $state(false);
	let busy = $state(false);
	let message = $state<string | null>(null);
	let errorMessage = $state<string | null>(null);

	async function confirmDelete() {
		if (!deleting) return;
		message = errorMessage = null;
		busy = true;
		try {
			await apiFetch(`/api/employees/${deleting.id}`, { method: 'DELETE' });
			deleteOpen = false;
			message = 'Karyawan dihapus.';
			await invalidateAll();
		} catch (err) {
			deleteOpen = false;
			errorMessage = err instanceof Error ? err.message : 'Terjadi kesalahan';
		} finally {
			busy = false;
		}
	}
</script>

<PageHeader title="Data Karyawan" description="Daftar karyawan perusahaan. Data ini tidak memengaruhi jurnal dan laporan keuangan.">
	{#snippet actions()}
		<Button href="/employees/new">Tambah karyawan</Button>
	{/snippet}
</PageHeader>

<div class="mb-4 flex items-center justify-end gap-2 text-sm">
	<span class="text-muted-foreground">Status</span>
	<SimpleSelect aria-label="Filter status" bind:value={statusFilter} options={STATUS_OPTIONS} class="w-40" />
</div>

{#if message}<Alert.Root class="mb-4"><Alert.Description>{message}</Alert.Description></Alert.Root>{/if}
{#if errorMessage}<Alert.Root variant="destructive" class="mb-4"><Alert.Description>{errorMessage}</Alert.Description></Alert.Root>{/if}

<DataTable
	{rows}
	columns={COLUMNS}
	rowKey={(e) => e.id}
	searchPlaceholder="Cari NIK, nama, email, atau jabatan…"
	emptyText={data.employees.length === 0 ? 'Belum ada karyawan.' : 'Tidak ada karyawan dengan status ini.'}
>
	{#snippet cell(e, col)}
		{#if col.key === 'employeeNo'}
			{e.employeeNo ?? '—'}
		{:else if col.key === 'name'}
			<span class="block">{e.name}</span>
			{#if e.email}<span class="block text-xs text-muted-foreground">{e.email}</span>{/if}
		{:else if col.key === 'position'}
			{e.position}
		{:else if col.key === 'joinDate'}
			{formatDate(e.joinDate)}
		{:else if col.key === 'status'}
			<Badge variant={e.status === 'ACTIVE' ? 'success' : 'muted'}>{EMPLOYEE_STATUS_LABELS[e.status]}</Badge>
			{#if e.hasPaklaring}<Badge variant="outline" class="ml-1">Paklaring</Badge>{/if}
		{:else if col.key === 'actions'}
			<span class="flex gap-1">
				<Button size="sm" variant="ghost" href="/employees/{e.id}">Detail</Button>
				<Button size="sm" variant="ghost" href="/employees/{e.id}/edit">Ubah</Button>
				<Button size="sm" variant="ghost" onclick={() => { deleting = e; deleteOpen = true; }}>Hapus</Button>
			</span>
		{/if}
	{/snippet}
</DataTable>

<DeleteDocumentDialog
	bind:open={deleteOpen}
	title="Hapus karyawan"
	name={deleting?.name ?? ''}
	note="Bila karyawan berhenti bekerja, ubah statusnya menjadi Tidak aktif, jangan dihapus."
	{busy}
	onconfirm={confirmDelete}
/>
