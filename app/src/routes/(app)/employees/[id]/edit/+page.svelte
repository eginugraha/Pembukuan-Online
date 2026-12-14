<script lang="ts">
	import PageHeader from '$lib/components/PageHeader.svelte';
	import EmployeeForm from '$lib/components/EmployeeForm.svelte';

	let { data } = $props();
</script>

<PageHeader title="Ubah Karyawan" description={data.employee.name} crumb={data.employee.name} />
<EmployeeForm employee={data.employee} nextSequence={data.nextSequence} />
