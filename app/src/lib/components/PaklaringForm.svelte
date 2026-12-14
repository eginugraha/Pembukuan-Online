<script lang="ts">
	import { untrack } from 'svelte';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import { goto } from '$app/navigation';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import * as Alert from '$lib/components/ui/alert/index.js';
	import * as Card from '$lib/components/ui/card/index.js';
	import DateField from '$lib/components/DateField.svelte';
	import FormField from '$lib/components/FormField.svelte';
	import SimpleSelect from '$lib/components/SimpleSelect.svelte';
	import { apiFetch } from '$lib/api-client';
	import { todayIso } from '$lib/dates';
	import { FormState } from '$lib/forms/form-state.svelte';
	import {
		defaultHandover,
		HANDOVER_STATUS_LABELS,
		handoverAfterKindChange,
		MAX_HANDOVER_ROWS,
		PAKLARING_KIND_LABELS,
		type HandoverItem,
		type PaklaringKind
	} from '$lib/paklaring';
	import { PaklaringInput } from '$lib/schemas/paklaring';
	import { textareaClass } from '$lib/ui';

	let { employeeId, paklaring, city }: { employeeId: string; paklaring: PaklaringInput | null; city: string } = $props();

	const toOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));
	const KIND_OPTIONS = toOptions(PAKLARING_KIND_LABELS);
	const STATUS_OPTIONS = toOptions(HANDOVER_STATUS_LABELS);
	const HONORIFIC_OPTIONS = toOptions({ ALM: 'Almarhum', ALMH: 'Almarhumah' });

	// Nilai awal tetap selama komponen hidup (rute berganti = komponen baru).
	const initial = untrack(() => ({
		kind: (paklaring?.kind ?? 'RESIGN') as string,
		issueDate: paklaring?.issueDate ?? todayIso(),
		city: paklaring?.city ?? city,
		reason: paklaring?.reason ?? '',
		handover: (paklaring?.handover ?? defaultHandover('RESIGN')) as HandoverItem[],
		honorific: (paklaring?.honorific ?? '') as string,
		recipientName: paklaring?.recipientName ?? '',
		recipientRelation: paklaring?.recipientRelation ?? '',
		recipientPhone: paklaring?.recipientPhone ?? ''
	}));
	const form = new FormState(PaklaringInput, initial);
	let previousKind = initial.kind as PaklaringKind;
	let errorMessage = $state<string | null>(null);
	let busy = $state(false);

	function onKindChange(kind: string) {
		form.values.handover = handoverAfterKindChange(form.values.handover, previousKind, kind as PaklaringKind);
		previousKind = kind as PaklaringKind;
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		errorMessage = null;
		if (!form.validateAll()) return;
		busy = true;
		try {
			await apiFetch(`/api/employees/${employeeId}/paklaring`, { method: paklaring ? 'PUT' : 'POST', json: form.values });
			await goto(`/employees/${employeeId}`);
		} catch (err) {
			errorMessage = form.handleServerError(err);
		} finally {
			busy = false;
		}
	}
</script>

<Card.Root class="mb-6">
	<Card.Content class="pt-6">
		<form class="space-y-6" onsubmit={submit} novalidate>
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
				<FormField id="paklaring-kind" label="Jenis" error={form.error('kind')}>
					<SimpleSelect bind:value={form.values.kind} options={KIND_OPTIONS} onchange={onKindChange} {...form.attrs('kind', 'paklaring-kind')} />
				</FormField>
				<FormField id="paklaring-date" label="Tanggal surat" error={form.error('issueDate')}>
					<DateField aria-label="Tanggal surat" bind:value={form.values.issueDate} {...form.attrs('issueDate', 'paklaring-date')} />
				</FormField>
				<FormField id="paklaring-city" label="Kota" error={form.error('city')}>
					<Input placeholder="mis. Bandung" bind:value={form.values.city} {...form.attrs('city', 'paklaring-city')} />
				</FormField>
				{#if form.values.kind === 'DECEASED'}
					<FormField id="paklaring-honorific" label="Sebutan" error={form.error('honorific')}>
						<SimpleSelect bind:value={form.values.honorific} options={HONORIFIC_OPTIONS} placeholder="Pilih sebutan…" {...form.attrs('honorific', 'paklaring-honorific')} />
					</FormField>
					<FormField id="paklaring-recipient" label="Nama ahli waris" error={form.error('recipientName')} class="sm:col-start-1">
						<Input bind:value={form.values.recipientName} {...form.attrs('recipientName', 'paklaring-recipient')} />
					</FormField>
					<FormField id="paklaring-relation" label="Hubungan" error={form.error('recipientRelation')}>
						<Input placeholder="mis. Istri / Ahli Waris" bind:value={form.values.recipientRelation} {...form.attrs('recipientRelation', 'paklaring-relation')} />
					</FormField>
					<FormField id="paklaring-phone" label="Telepon (opsional)" error={form.error('recipientPhone')}>
						<Input type="tel" bind:value={form.values.recipientPhone} {...form.attrs('recipientPhone', 'paklaring-phone')} />
					</FormField>
				{/if}
				<FormField id="paklaring-reason" label="Alasan khusus (opsional)" error={form.error('reason')} hint="Kosongkan untuk memakai teks bawaan sesuai jenis surat." class="sm:col-span-3">
					<textarea rows="2" class={textareaClass} bind:value={form.values.reason} {...form.attrs('reason', 'paklaring-reason')}></textarea>
				</FormField>
			</div>

			<fieldset class="space-y-3" aria-describedby="paklaring-handover-note">
				<legend class="text-sm font-medium">Serah terima</legend>
				<p id="paklaring-handover-note" class="text-xs text-muted-foreground">Tercetak di surat. Periksa statusnya sebelum menyimpan.</p>
				{#each form.values.handover as row, i (i)}
					<div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-center">
						<Input class="col-span-2 sm:col-span-1" aria-label="Serah terima {i + 1}" bind:value={row.text} onblur={() => form.touch('handover')} />
						<SimpleSelect aria-label="Status serah terima {i + 1}" bind:value={row.status} options={STATUS_OPTIONS} />
						<Button type="button" variant="ghost" size="icon-sm" aria-label="Hapus baris {i + 1}" onclick={() => (form.values.handover = form.values.handover.filter((_, n) => n !== i))}>
							<Trash2 class="size-4" />
						</Button>
					</div>
				{/each}
				{#if form.error('handover')}<p role="alert" class="text-xs font-medium text-destructive">{form.error('handover')}</p>{/if}
				<Button
					type="button"
					variant="outline"
					disabled={form.values.handover.length >= MAX_HANDOVER_ROWS}
					onclick={() => (form.values.handover = [...form.values.handover, { text: '', status: 'PENDING' }])}
				>
					+ Tambah baris
				</Button>
			</fieldset>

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
