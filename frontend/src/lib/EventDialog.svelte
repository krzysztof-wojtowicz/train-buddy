<script lang="ts">
	import {
		createEvent,
		deleteEvent,
		updateEvent,
		type EventType,
		type SeasonEvent
	} from '#lib/api.js';
	import Button from '#lib/ui/Button.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';

	let {
		event,
		range,
		type = 'trip',
		onsaved,
		oncancel
	}: {
		event: SeasonEvent | null;
		range: { from: string; to: string };
		type?: EventType;
		onsaved: () => void;
		oncancel: () => void;
	} = $props();

	/* svelte-ignore state_referenced_locally */
	let f = $state({
		type: event?.type ?? type,
		priority: event?.priority ?? 'A',
		name: event?.name ?? '',
		note: event?.note ?? '',
		from: event?.start_date ?? range.from,
		to: event?.end_date ?? range.to
	});
	let error = $state('');
	let confirming = $state(false);

	const TYPES: { value: EventType; label: string }[] = [
		{ value: 'race', label: 'Race' },
		{ value: 'trip', label: 'Trip' },
		{ value: 'camp', label: 'Camp' },
		{ value: 'illness', label: 'Illness' },
		{ value: 'other', label: 'Other' }
	];
	const PRIORITIES = (['A', 'B', 'C'] as const).map((p) => ({ value: p, label: p }));

	async function run(action: () => Promise<unknown>) {
		error = '';
		try {
			await action();
			onsaved();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed';
		}
	}

	const save = (e: SubmitEvent) => {
		e.preventDefault();
		const body = {
			type: f.type,
			name: f.name,
			note: f.note,
			start_date: f.from,
			end_date: f.to,
			priority: f.type === 'race' ? f.priority : null
		};
		return run(() => (event ? updateEvent(event.id, body) : createEvent(body)));
	};
</script>

<Dialog title={event ? 'Edit event' : 'Add event'} onclose={oncancel}>
	<form id="event-form" onsubmit={save}>
		<Segmented label="Type" options={TYPES} bind:value={f.type} />
		<!-- always rendered so the dialog keeps one size; inert and muted unless the kind is a race -->
		<div class="prio" class:off={f.type !== 'race'} inert={f.type !== 'race'}>
			<Segmented label="Priority" options={PRIORITIES} bind:value={f.priority} />
		</div>
		<DateRangePicker bind:from={f.from} bind:to={f.to} clearable={false} />
		<label>Name <input name="name" bind:value={f.name} required maxlength="200" /></label>
		<label>Note <textarea bind:value={f.note} rows="3" maxlength="4000"></textarea></label>
	</form>
	{#snippet actions()}
		{#if error}<Message kind="error">{error}</Message>{/if}
		{#if event}
			<Button
				variant="danger"
				onclick={() => (confirming ? run(() => deleteEvent(event.id)) : (confirming = true))}
			>
				{confirming ? 'Confirm delete' : 'Delete'}
			</Button>
		{/if}
		<Button onclick={oncancel}>Cancel</Button>
		<Button type="submit" form="event-form" variant="primary">Save</Button>
	{/snippet}
</Dialog>

<style>
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		justify-items: start;
	}
	.prio.off {
		opacity: 0.4;
	}
	label {
		display: grid;
		gap: var(--space-1);
		justify-self: stretch;
	}
</style>
