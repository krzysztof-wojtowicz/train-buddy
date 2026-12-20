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
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';

	let {
		workout,
		date,
		sports,
		onsaved,
		oncancel
	}: {
		workout: Workout | null;
		date: string;
		sports: Sport[];
		onsaved: () => void;
		oncancel: () => void;
	} = $props();

	/* svelte-ignore state_referenced_locally */
	let f = $state({
		date: workout?.date ?? date,
		sport_key: workout?.sport_key ?? sports[0]?.key ?? '',
		name: workout?.name ?? '',
		description: workout?.description ?? '',
		minutes: workout?.manual_duration_s ? String(workout.manual_duration_s / 60) : '',
		load: workout?.manual_load != null ? String(workout.manual_load) : ''
	});
	/* svelte-ignore state_referenced_locally */
	let estimate = $state<Estimate | null>(workout?.estimate ?? null);
	let error = $state('');
	let el = $state<HTMLDialogElement>();
	const blank = (v: unknown) => v === '' || v == null;
	// showModal is missing in happy-dom, hence the optional call.
	$effect(() => {
		if (!el) return;
		if (el.showModal) el.showModal();
		else el.setAttribute('open', '');
	});

	// Debounced preview of the load estimate while the description is typed.
	$effect(() => {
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
				sport_key: f.sport_key,
				name: f.name,
				description: f.description,
				manual_duration_s: blank(f.minutes) ? null : Math.round(Number(f.minutes) * 60),
				manual_load: blank(f.load) ? null : Number(f.load)
			};
			return workout ? updateWorkout(workout.id, body) : createWorkout(body);
		});
	};
</script>

<dialog bind:this={el} onclose={oncancel} aria-label={workout ? 'Edit workout' : 'Add workout'}>
	<form onsubmit={save}>
		<label>Date <input type="date" bind:value={f.date} required /></label>
		<label>
			Sport
			<select bind:value={f.sport_key}>
				{#each sports as s (s.key)}<option value={s.key}>{s.name}</option>{/each}
			</select>
		</label>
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
		{#if error}<Message kind="error">{error}</Message>{/if}
		<div class="actions">
			<Button type="submit" variant="primary">Save</Button>
			<Button onclick={oncancel}>Cancel</Button>
			{#if workout}
				<Button variant="danger" onclick={() => run(() => deleteWorkout(workout.id))}>
					Delete
				</Button>
			{/if}
		</div>
	</form>
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		margin: auto;
		z-index: 10;
		width: min(30rem, 92vw);
		max-height: 92vh;
		overflow: auto;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	form {
		display: grid;
		gap: var(--space-2);
	}
	label {
		display: grid;
		gap: var(--space-1);
	}
	textarea {
		font-family: ui-monospace, monospace;
	}
	.estimate {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.actions {
		display: flex;
		gap: var(--space-2);
	}
</style>
