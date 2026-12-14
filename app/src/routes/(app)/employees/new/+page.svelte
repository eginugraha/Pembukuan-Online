<script lang="ts">
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmployeeForm from '$lib/components/EmployeeForm.svelte';

	let { data } = $props();
</script>

<PageHeader title="Tambah Karyawan" description="Catat data karyawan baru." />
<EmployeeForm nextSequence={data.nextSequence} />
