<script lang="ts">
	import { untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import * as Alert from '$lib/components/ui/alert/index.js';
	import * as Card from '$lib/components/ui/card/index.js';
	import DateField from '$lib/components/DateField.svelte';
	import FormField from '$lib/components/FormField.svelte';
	import SimpleSelect from '$lib/components/SimpleSelect.svelte';
	import { apiFetch } from '$lib/api-client';
	import { suggestEmployeeNo } from '$lib/employee-no';
	import { positionOptions } from '$lib/employee-positions';
	import { FormState } from '$lib/forms/form-state.svelte';
	import { D } from '$lib/money';
	import { EMPLOYEE_STATUS_LABELS, EmployeeInput, type EmployeeStatus } from '$lib/schemas/employee';

	type Employee = {
		id: string;
		employeeNo: string | null;
		name: string;
		email: string;
		position: string;
		joinDate: string;
		endDate: string | null;
		status: EmployeeStatus;
		baseSalary: string;
		allowance: string;
	};
	let { employee, nextSequence }: { employee?: Employee; nextSequence: number } = $props();

	const STATUS_OPTIONS = Object.entries(EMPLOYEE_STATUS_LABELS).map(([value, label]) => ({ value, label }));

	// svelte-ignore state_referenced_locally
	const POSITION_OPTIONS = positionOptions(employee?.position ?? '');

	// Nilai awal tetap selama komponen hidup (rute berganti = komponen baru).
	// svelte-ignore state_referenced_locally
	const form = new FormState(EmployeeInput, {
		name: employee?.name ?? '',
		employeeNo: employee?.employeeNo ?? '',
		email: employee?.email ?? '',
		position: employee?.position ?? '',
		joinDate: employee?.joinDate ?? '',
		status: (employee?.status ?? 'ACTIVE') as string,
		endDate: employee?.endDate ?? '',
		baseSalary: employee ? D(employee.baseSalary).toString() : '',
		allowance: employee ? D(employee.allowance).toString() : ''
	});
	let errorMessage = $state<string | null>(null);
	let busy = $state(false);

	const suggestedNo = $derived(suggestEmployeeNo(form.values.joinDate, nextSequence));
	// Karyawan baru: NIK mengikuti tanggal masuk selama masih berisi nilai otomatis terakhir.
	let autoNo = '';
	$effect(() => {
		void form.values.joinDate;
		untrack(() => {
			if (employee || form.values.employeeNo !== autoNo) return;
			form.values.employeeNo = autoNo = suggestedNo;
		});
	});
	// NIK yang sudah tersimpan tidak ditawari penggantian.
	const canAutofill = $derived(suggestedNo !== '' && (employee ? form.values.employeeNo === '' : form.values.employeeNo !== suggestedNo));

	function onStatusChange(status: string) {
		if (status === 'ACTIVE') form.values.endDate = '';
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		errorMessage = null;
		if (!form.validateAll()) return;
		busy = true;
		try {
			let id = employee?.id;
			if (id) await apiFetch(`/api/employees/${id}`, { method: 'PUT', json: form.values });
			else id = (await apiFetch<{ id: string }>('/api/employees', { method: 'POST', json: form.values })).id;
			await goto(`/employees/${id}`);
		} catch (err) {
			errorMessage = form.handleServerError(err);
			// NIK bentrok: ambil nomor urut terbaru untuk "Isi otomatis".
			if (form.error('employeeNo')) await invalidateAll();
		} finally {
			busy = false;
		}
	}
</script>

<Card.Root class="mb-6">
	<Card.Content class="pt-6">
		<form class="space-y-6" onsubmit={submit} novalidate>
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<FormField id="employee-name" label="Nama" error={form.error('name')}>
					<Input bind:value={form.values.name} {...form.attrs('name', 'employee-name')} />
				</FormField>
				<FormField id="employee-no" label="NIK" error={form.error('employeeNo')} hint="Terisi dari tahun masuk + nomor urut, boleh diubah. Wajib untuk membuat paklaring.">
					<div class="flex gap-2">
						<Input placeholder="mis. 2023014" bind:value={form.values.employeeNo} {...form.attrs('employeeNo', 'employee-no')} />
						{#if canAutofill}
							<Button type="button" variant="outline" onclick={() => (form.values.employeeNo = autoNo = suggestedNo)}>Isi otomatis</Button>
						{/if}
					</div>
				</FormField>
				<FormField id="employee-email" label="Email" error={form.error('email')}>
					<Input type="email" bind:value={form.values.email} {...form.attrs('email', 'employee-email')} />
				</FormField>
				<FormField id="employee-position" label="Jabatan" error={form.error('position')}>
					<SimpleSelect bind:value={form.values.position} options={POSITION_OPTIONS} placeholder="Pilih jabatan…" {...form.attrs('position', 'employee-position')} />
				</FormField>
				<FormField id="employee-join-date" label="Tanggal masuk" error={form.error('joinDate')}>
					<DateField aria-label="Tanggal masuk" bind:value={form.values.joinDate} {...form.attrs('joinDate', 'employee-join-date')} />
				</FormField>
				<FormField id="employee-status" label="Status" error={form.error('status')}>
					<SimpleSelect bind:value={form.values.status} options={STATUS_OPTIONS} onchange={onStatusChange} {...form.attrs('status', 'employee-status')} />
				</FormField>
				{#if form.values.status === 'INACTIVE'}
					<FormField id="employee-end-date" label="Tanggal berhenti" error={form.error('endDate')}>
						<DateField aria-label="Tanggal berhenti" bind:value={form.values.endDate} {...form.attrs('endDate', 'employee-end-date')} />
					</FormField>
				{/if}
				<FormField id="employee-base-salary" label="Gaji pokok (Rp)" error={form.error('baseSalary')} class="sm:col-start-1">
					<Input class="text-right" inputmode="decimal" placeholder="0" bind:value={form.values.baseSalary} {...form.attrs('baseSalary', 'employee-base-salary')} />
				</FormField>
				<FormField id="employee-allowance" label="Tunjangan (Rp)" error={form.error('allowance')}>
					<Input class="text-right" inputmode="decimal" placeholder="0" bind:value={form.values.allowance} {...form.attrs('allowance', 'employee-allowance')} />
				</FormField>
			</div>

			{#if errorMessage}
				<Alert.Root variant="destructive">
					<Alert.Title>Gagal menyimpan</Alert.Title>
					<Alert.Description>{errorMessage}</Alert.Description>
				</Alert.Root>
			{/if}

			<Button type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</Button>
		</form>
	</Card.Content>
</Card.Root>
