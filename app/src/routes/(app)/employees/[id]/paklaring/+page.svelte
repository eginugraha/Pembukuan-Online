<script lang="ts">
	import PageHeader from '$lib/components/PageHeader.svelte';
	import PaklaringForm from '$lib/components/PaklaringForm.svelte';

	let { data } = $props();
</script>

<PageHeader
	title={data.paklaring ? 'Ubah Paklaring' : 'Buat Paklaring'}
	description={data.paklaring
		? `${data.employee.name} · ${data.paklaring.letterNo}. Nama, NIK, jabatan, dan tanggal kerja di surat diperbarui saat disimpan.`
		: `${data.employee.name} · NIK ${data.employee.employeeNo}`}
	crumb={data.employee.name}
/>
<PaklaringForm employeeId={data.employee.id} paklaring={data.paklaring} city={data.city} />
