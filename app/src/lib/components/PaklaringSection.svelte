<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import DeleteDocumentDialog from '$lib/components/DeleteDocumentDialog.svelte';
	import SignerPdfButton from '$lib/components/SignerPdfButton.svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import * as Card from '$lib/components/ui/card/index.js';
	import { apiFetch } from '$lib/api-client';
	import { formatDate } from '$lib/dates';
	import { PAKLARING_KIND_LABELS, REQUIREMENT_LABELS, type PaklaringKind, type PaklaringRequirement } from '$lib/paklaring';
	import type { SignerOption } from '$lib/server/company/signers';

	let {
		employeeId,
		paklaring,
		missing,
		signers,
		isAdmin
	}: {
		employeeId: string;
		paklaring: { letterNo: string; kind: PaklaringKind; issueDate: string; lastSignerId: string | null } | null;
		missing: PaklaringRequirement[];
		signers: SignerOption[];
		isAdmin: boolean;
	} = $props();

	const base = $derived(`/employees/${employeeId}`);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let deleteOpen = $state(false);

	async function doDelete() {
		error = null;
		busy = true;
		try {
			await apiFetch(`/api${base}/paklaring`, { method: 'DELETE' });
			await invalidateAll();
		} catch (err) {
			error = err instanceof Error ? err.message : 'Terjadi kesalahan';
		} finally {
			deleteOpen = false;
			busy = false;
		}
	}
</script>

{#snippet requirement(m: PaklaringRequirement)}
	{#if m === 'NIK'}
		<a class="font-medium text-deep underline" href="{base}/edit">{REQUIREMENT_LABELS[m]}</a>
	{:else if isAdmin}
		<a class="font-medium text-deep underline" href="/settings/company">{REQUIREMENT_LABELS[m]}</a> di Pengaturan Perusahaan
	{:else}
		{REQUIREMENT_LABELS[m]} (minta Admin melengkapi di Pengaturan Perusahaan)
	{/if}
{/snippet}

<Card.Root class="mt-6">
	<Card.Header><Card.Title>Paklaring</Card.Title></Card.Header>
	<Card.Content>
		<div class="flex flex-row flex-wrap items-center justify-between gap-4 text-sm">
			{#if paklaring}
				<div class="min-w-0">
					<p class="font-medium break-words">{paklaring.letterNo}</p>
					<p class="text-muted-foreground">{PAKLARING_KIND_LABELS[paklaring.kind]} · {formatDate(paklaring.issueDate)}</p>
				</div>
				<div class="flex flex-wrap gap-2">
					{#if signers.length > 0}
						<SignerPdfButton label="Unduh PDF" href="/api{base}/paklaring/pdf" {signers} lastSignerId={paklaring.lastSignerId} />
					{/if}
					<Button variant="outline" href="{base}/paklaring" aria-label="Ubah paklaring">Ubah</Button>
					<Button variant="outline" aria-label="Hapus paklaring" onclick={() => (deleteOpen = true)}>Hapus</Button>
				</div>
				{#if signers.length === 0}
					<p class="w-full">Untuk mengunduh, tambahkan dulu {@render requirement('SIGNER')}.</p>
				{/if}
			{:else if missing.length > 0}
				<div>
					<p>Belum ada paklaring. Lengkapi dulu:</p>
					<ul class="mt-1 list-disc pl-5">
						{#each missing as m (m)}<li>{@render requirement(m)}</li>{/each}
					</ul>
				</div>
			{:else}
				<p class="text-muted-foreground">Belum ada paklaring.</p>
				<Button href="{base}/paklaring">Buat paklaring</Button>
			{/if}
			{#if error}<p role="alert" class="w-full font-medium text-destructive">{error}</p>{/if}
		</div>
	</Card.Content>
</Card.Root>

<DeleteDocumentDialog
	bind:open={deleteOpen}
	title="Hapus paklaring"
	name="Paklaring {paklaring?.letterNo ?? ''}"
	note="Nomor surat ini tidak akan dipakai lagi."
	{busy}
	onconfirm={doDelete}
/>
