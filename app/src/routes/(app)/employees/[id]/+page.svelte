<script lang="ts">
	import { goto } from '$app/navigation';
	import PageHeader from '$lib/components/PageHeader.svelte';
	import PaklaringSection from '$lib/components/PaklaringSection.svelte';
	import DeleteDocumentDialog from '$lib/components/DeleteDocumentDialog.svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import * as Card from '$lib/components/ui/card/index.js';
	import { apiFetch } from '$lib/api-client';
	import { formatDate } from '$lib/dates';
	import { formatIdr } from '$lib/money';
	import { roleAtLeast } from '$lib/roles';
	import { EMPLOYEE_STATUS_LABELS } from '$lib/schemas/employee';

	let { data } = $props();
	const employee = $derived(data.employee);

	let error = $state<string | null>(null);
	let busy = $state(false);
	let deleteOpen = $state(false);

	async function doDelete() {
		error = null;
		busy = true;
		try {
			await apiFetch(`/api/employees/${employee.id}`, { method: 'DELETE' });
			deleteOpen = false;
			await goto('/employees');
		} catch (err) {
			deleteOpen = false;
			error = err instanceof Error ? err.message : 'Terjadi kesalahan';
		} finally {
			busy = false;
		}
	}
</script>

{#snippet item(label: string, value: string)}
	<div class="min-w-0">
		<p class="text-muted-foreground">{label}</p>
		<p class="font-medium break-words tabular-nums">{value}</p>
	</div>
{/snippet}

<PageHeader title={employee.name} description={employee.position} crumb={employee.name}>
	{#snippet actions()}
		<Button variant="outline" href="/employees/{employee.id}/edit">Ubah</Button>
		<Button variant="outline" onclick={() => (deleteOpen = true)}>Hapus</Button>
	{/snippet}
</PageHeader>
{#if error}<p role="alert" class="mb-4 rounded-xl bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>{/if}

<Card.Root>
	<Card.Content class="grid gap-4 pt-6 text-sm sm:grid-cols-2">
		{@render item('NIK', employee.employeeNo ?? '—')}
		{@render item('Email', employee.email ?? '—')}
		<div>
			<p class="text-muted-foreground">Status</p>
			<Badge variant={employee.status === 'ACTIVE' ? 'success' : 'muted'}>{EMPLOYEE_STATUS_LABELS[employee.status]}</Badge>
		</div>
		{@render item('Tanggal masuk', formatDate(employee.joinDate))}
		{@render item('Tanggal berhenti', formatDate(employee.endDate) || '—')}
		{@render item('Gaji pokok', `Rp ${formatIdr(employee.baseSalary)}`)}
		{@render item('Tunjangan', `Rp ${formatIdr(employee.allowance)}`)}
	</Card.Content>
</Card.Root>

{#if employee.status === 'INACTIVE'}
	<PaklaringSection employeeId={employee.id} paklaring={data.paklaring} missing={data.missing} signers={data.signers} isAdmin={roleAtLeast(data.ctx.role, 'admin')} />
{/if}

<DeleteDocumentDialog
	bind:open={deleteOpen}
	title="Hapus karyawan"
	name={employee.name}
	note="Bila karyawan berhenti bekerja, ubah statusnya menjadi Tidak aktif, jangan dihapus."
	{busy}
	onconfirm={doDelete}
/>
