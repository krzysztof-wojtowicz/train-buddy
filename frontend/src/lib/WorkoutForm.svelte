<script lang="ts">
	import {
		createWorkout,
		deleteWorkout,
		estimateWorkout,
		updateWorkout,
		type Estimate,
		type Sport,
		type Workout
	} from '#lib/api.js';
	import { formatDuration } from '#lib/locale.js';
	import Button from '#lib/ui/Button.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import SportPicker from '#lib/ui/SportPicker.svelte';

	let {
		workout,
		date,
		sports,
		today,
		onsaved,
		oncancel
	}: {
		workout: Workout | null;
		date: string;
		sports: Sport[];
		today: string;
		onsaved: () => void;
		oncancel: () => void;
	} = $props();

	/* svelte-ignore state_referenced_locally */
	let f = $state({
		date: workout?.date ?? date,
		sport_key: workout?.sport_key ?? (sports.find((s) => s.key === 'run') ?? sports[0])?.key ?? '',
		name: workout?.name ?? '',
		description: workout?.description ?? '',
		minutes: workout?.manual_duration_s ? String(workout.manual_duration_s / 60) : '',
		load: workout?.manual_load != null ? String(workout.manual_load) : ''
	});
	/* svelte-ignore state_referenced_locally */
	let estimate = $state<Estimate | null>(workout?.estimate ?? null);
	let error = $state('');
	let sport = $state<{ kind: 'sport' | 'family'; key: string } | null>({
		kind: 'sport',
		key: f.sport_key
	});
	let confirming = $state(false);
	const readonly = $derived(!!workout && workout.date < today);
	const blank = (v: unknown) => v === '' || v == null;

	// Debounced preview of the load estimate while the description is typed.
	$effect(() => {
		if (readonly) return;
		const text = f.description;
		if (!text.trim()) {
			estimate = null;
			return;
		}
		const t = setTimeout(() => {
			estimateWorkout(text).then(
				(e) => (estimate = e),
				() => (estimate = null)
			);
		}, 300);
		return () => clearTimeout(t);
	});

	async function run(action: () => Promise<unknown>) {
		try {
			await action();
			onsaved();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed';
		}
	}

	const save = (e: SubmitEvent) => {
		e.preventDefault();
		return run(() => {
			const body = {
				date: f.date,
				sport_key: sport?.key ?? f.sport_key,
				name: f.name,
				description: f.description,
				manual_duration_s: blank(f.minutes) ? null : Math.round(Number(f.minutes) * 60),
				manual_load: blank(f.load) ? null : Number(f.load)
			};
			return workout ? updateWorkout(workout.id, body, today) : createWorkout(body, today);
		});
	};
</script>

{#snippet del()}
	{#if workout}
		<Button
			variant="danger"
			onclick={() => (confirming ? run(() => deleteWorkout(workout.id)) : (confirming = true))}
		>
			{confirming ? 'Confirm delete' : 'Delete'}
		</Button>
	{/if}
{/snippet}

<Dialog title={readonly ? 'Workout' : workout ? 'Edit workout' : 'Add workout'} onclose={oncancel}>
	{#if readonly && workout}
		<dl class="values">
			<dt>Date</dt>
			<dd>{workout.date}</dd>
			<dt>Sport</dt>
			<dd class="sport">
				<SportIcon key={workout.sport_key} size={16} />
				{sports.find((s) => s.key === workout.sport_key)?.name ?? workout.sport_key}
			</dd>
			<dt>Name</dt>
			<dd>{workout.name}</dd>
			{#if workout.description}
				<dt>Description</dt>
				<dd class="mono">{workout.description}</dd>
			{/if}
			{#if workout.duration_s != null}
				<dt>Duration</dt>
				<dd><Num value={formatDuration(workout.duration_s)} /></dd>
			{/if}
			{#if workout.load != null}
				<dt>Load</dt>
				<dd><Num value={String(workout.load)} /></dd>
			{/if}
		</dl>
	{:else}
		<form id="workout-form" onsubmit={save}>
			<div class="field">
				Date
				<DateRangePicker single min={today} bind:from={f.date} bind:to={f.date} />
			</div>
			<div class="field">
				Sport
				<SportPicker {sports} bind:value={sport} />
			</div>
			<label>Name <input bind:value={f.name} required maxlength="200" /></label>
			<label>
				Description
				<textarea bind:value={f.description} rows="6" maxlength="4000"></textarea>
			</label>
			{#if estimate}
				<p class="estimate">
					Estimate: <Num value={formatDuration(estimate.duration_s)} />, load
					<Num value={String(estimate.load)} />{#if !estimate.complete}
						(estimate incomplete){/if}
				</p>
				{#each estimate.ignored_repeats as header, i (i)}
					<Message kind="warning">
						"{header}" is ignored: add a blank line before it so intervals.icu repeats the block.
					</Message>
				{/each}
			{/if}
			<label>Duration (min, optional) <input type="number" min="1" bind:value={f.minutes} /></label>
			<label>Load (optional) <input type="number" min="0" bind:value={f.load} /></label>
		</form>
	{/if}
	{#if error}<Message kind="error">{error}</Message>{/if}
	{#snippet actions()}
		<span class="del">{@render del()}</span>
		{#if readonly}
			<Button onclick={oncancel}>Close</Button>
		{:else}
			<Button onclick={oncancel}>Cancel</Button>
			<Button type="submit" form="workout-form" variant="primary">Save</Button>
		{/if}
	{/snippet}
</Dialog>

<style>
	form,
	.values {
		display: grid;
		gap: var(--space-2);
	}
	label,
	.field {
		display: grid;
		gap: var(--space-1);
	}
	.values {
		grid-template-columns: auto 1fr;
		margin: 0;
	}
	dd {
		margin: 0;
	}
	.sport {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	textarea,
	.mono {
		font-family: ui-monospace, monospace;
		white-space: pre-wrap;
	}
	.estimate {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.del {
		margin-right: auto;
	}
</style>
