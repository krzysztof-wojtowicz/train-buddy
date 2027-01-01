<script lang="ts">
	import { untrack } from 'svelte';
	import {
		createTemplate,
		createWorkout,
		deleteTemplate,
		deleteWorkout,
		estimateWorkout,
		getZones,
		listTemplates,
		updateWorkout,
		updateWorkoutNote,
		type Estimate,
		type Sport,
		type Template,
		type Zones,
		type WeekWorkout,
		type Workout
	} from '#lib/api.js';
	import { FAMILIES, FAMILY_NAMES, familyOf } from '#lib/form.js';
	import { formatDuration } from '#lib/locale.js';
	import Button from '#lib/ui/Button.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Popover from '#lib/ui/Popover.svelte';
	import StepBuilder from '#lib/StepBuilder.svelte';
	import { warmup, type Entry } from '#lib/steps.js';
	import WorkoutProfile from '#lib/ui/WorkoutProfile.svelte';
	import Num from '#lib/ui/Num.svelte';
	import WorkoutPreview from '#lib/WorkoutPreview.svelte';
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
		workout: (Workout & { status?: WeekWorkout['status'] }) | null;
		date: string;
		sports: Sport[];
		today: string;
		onsaved: (date: string) => void; // the date the workout has now
		oncancel: () => void;
	} = $props();

	/* svelte-ignore state_referenced_locally */
	const first = workout?.sport_key ?? (sports.find((s) => s.key === 'run') ?? sports[0])?.key ?? '';
	/* svelte-ignore state_referenced_locally */
	let f = $state({
		date: workout?.date ?? date,
		sport_key: first,
		name: workout?.name ?? '',
		note: workout?.note ?? '',
		steps: workout?.steps ?? ([warmup(sports.find((s) => s.key === first)?.family)] as Entry[])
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

	const family = $derived(sports.find((s) => s.key === (sport?.key ?? f.sport_key))?.family ?? '');
	// While the steps are still the untouched default warm-up, a sport change swaps it by family.
	let seen = untrack(() => family);
	$effect(() => {
		const fam = family;
		untrack(() => {
			if (!workout && JSON.stringify($state.snapshot(f.steps)) === JSON.stringify([warmup(seen)]))
				f.steps = [warmup(fam)];
			seen = fam;
		});
	});
	const HINT: Record<string, string> = {
		threshold_pace: 'Set threshold pace in intervals.icu to estimate the load of pace steps',
		ftp: 'Set FTP in intervals.icu to estimate the load of power steps',
		lthr: 'Set LTHR in intervals.icu to estimate the load of heart-rate steps in bpm',
		average_speed:
			'Distance steps without a pace need recent activities of this sport to estimate their time'
	};

	let zones = $state<Zones | null>(null);
	$effect(() => {
		if (readonly) return;
		const key = sport?.key ?? f.sport_key;
		zones = null;
		let stale = false;
		getZones(key).then(
			(z) => !stale && (zones = z),
			() => !stale && (zones = null)
		);
		return () => (stale = true);
	});

	// Debounced preview of the load estimate while the steps are edited.
	$effect(() => {
		if (readonly) return;
		const steps = $state.snapshot(f.steps) as Entry[];
		const key = sport?.key ?? f.sport_key;
		if (!steps.length) {
			estimate = null;
			return;
		}
		let stale = false;
		const t = setTimeout(() => {
			estimateWorkout(key, steps).then(
				(e) => !stale && (estimate = e),
				() => !stale && (estimate = null)
			);
		}, 300);
		return () => {
			stale = true;
			clearTimeout(t);
		};
	});

	let templates = $state<Template[]>([]);
	let menu = $state(false);
	let menuTrigger = $state<HTMLButtonElement>()!;
	let byKey = $state(false);
	function closeMenu(refocus: boolean) {
		menu = false;
		if (refocus) menuTrigger.focus();
	}
	let confirmTpl = $state<number | null>(null);
	let saved = $state(false);
	const groups = $derived(
		FAMILIES.map((fam) => ({
			fam,
			items: templates.filter((t) => familyOf(t.sport_key, sports) === fam)
		})).filter((g) => g.items.length)
	);
	const loadTemplates = () =>
		listTemplates().then(
			(t) => (templates = t),
			() => (templates = [])
		);
	/* svelte-ignore state_referenced_locally */
	if (!workout) void loadTemplates();

	const content = () => ({
		sport_key: sport?.key ?? f.sport_key,
		name: f.name,
		note: f.note,
		steps: $state.snapshot(f.steps) as Entry[]
	});

	function fill(t: Template) {
		f.name = t.name;
		f.note = t.note;
		f.steps = structuredClone($state.snapshot(t.steps));
		f.sport_key = t.sport_key;
		sport = { kind: 'sport', key: t.sport_key };
		closeMenu(true);
	}

	async function saveTemplate() {
		saved = false;
		error = '';
		// The button is not a submit, so the name's `required` does not guard it.
		if (!f.name.trim()) {
			error = 'Name is required';
			return;
		}
		try {
			await createTemplate(content());
			saved = true;
			if (!workout) await loadTemplates();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed';
		}
	}

	async function removeTemplate(id: number) {
		if (confirmTpl !== id) {
			confirmTpl = id;
			return;
		}
		confirmTpl = null;
		try {
			await deleteTemplate(id);
			await loadTemplates();
			if (!templates.length) menu = false;
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed';
		}
	}

	async function run(action: () => Promise<unknown>) {
		error = '';
		try {
			await action();
			onsaved(f.date);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed';
		}
	}

	const save = (e: SubmitEvent) => {
		e.preventDefault();
		return run(() => {
			const body = { date: f.date, ...content() };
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

{#snippet tplMenu()}
	{#if !workout}
		<div class="tpl">
			<Button
				aria-expanded={menu}
				disabled={!templates.length}
				onclick={(e: MouseEvent) => {
					menuTrigger = e.currentTarget as HTMLButtonElement;
					byKey = e.detail === 0;
					menu = !menu;
				}}
			>
				From template
			</Button>
			{#if menu}
				<Popover trigger={menuTrigger} keyboard={byKey} title="Templates" onclose={closeMenu}>
					<ul aria-label="Templates">
						{#each groups as g (g.fam)}
							<li role="presentation" class="fam">{FAMILY_NAMES[g.fam]}</li>
							{#each g.items as t (t.id)}
								<li class="row">
									<button type="button" data-item onclick={() => fill(t)}>
										<span class="ico" style:color="var(--sport-{familyOf(t.sport_key, sports)})">
											<SportIcon key={t.sport_key} size={16} />
										</span>
										{t.name}
									</button>
									<button
										type="button"
										class="x"
										aria-label="{confirmTpl === t.id
											? 'Confirm delete'
											: 'Delete'} template {t.name}"
										onclick={() => removeTemplate(t.id)}
									>
										{confirmTpl === t.id ? 'Confirm' : '×'}
									</button>
								</li>
							{/each}
						{/each}
					</ul>
				</Popover>
			{/if}
		</div>
	{/if}
{/snippet}

<Dialog
	title={readonly ? 'Workout' : workout ? 'Edit workout' : 'Add workout'}
	onclose={oncancel}
	tall={!readonly}
	header={readonly ? undefined : tplMenu}
>
	{#if readonly && workout}
		<WorkoutPreview {workout} sport={sports.find((s) => s.key === workout.sport_key)} />
		<label class="past-note">
			Note <textarea bind:value={f.note} rows="3" maxlength="4000"></textarea>
		</label>
	{:else}
		<form id="workout-form" onsubmit={save} oninput={() => (saved = false)}>
			<div class="pick">
				<DateRangePicker single min={today} bind:from={f.date} bind:to={f.date} />
				<SportPicker {sports} bind:value={sport} />
			</div>
			<label>Name <input bind:value={f.name} required maxlength="200" /></label>
			<label>Note <textarea bind:value={f.note} rows="3" maxlength="4000"></textarea></label>
			<div class="estimate">
				<div class="fig">
					<strong><Num value={estimate ? formatDuration(estimate.duration_s) : '–'} /></strong>
					<small>Duration</small>
				</div>
				<div class="fig">
					<strong><Num value={estimate ? String(estimate.load) : '–'} /></strong>
					<small>Load</small>
				</div>
				{#if estimate && !estimate.complete}<span class="badge">incomplete</span>{/if}
			</div>
			{#if estimate}
				{#each estimate.missing as name (name)}
					{#if HINT[name]}<Message kind="warning">{HINT[name]}</Message>{/if}
				{/each}
			{/if}
			<h3>Steps</h3>
			<div class="profile">
				{#if estimate}<WorkoutProfile segments={estimate.segments} height={48} />{/if}
			</div>
			<StepBuilder bind:steps={f.steps} {family} {zones} />
		</form>
	{/if}
	{#snippet actions()}
		{#if error}<Message kind="error">{error}</Message>{/if}
		{#if saved}<Message kind="success">Template saved</Message>{/if}
		<span class="del">{@render del()}</span>
		{#if readonly}
			<Button onclick={oncancel}>Close</Button>
			<Button
				variant="primary"
				onclick={() => run(() => updateWorkoutNote(workout!.id, f.note, today))}
			>
				Save note
			</Button>
		{:else}
			<Button onclick={saveTemplate}>Save as template</Button>
			<Button onclick={oncancel}>Cancel</Button>
			<Button type="submit" form="workout-form" variant="primary">Save</Button>
		{/if}
	{/snippet}
</Dialog>

<style>
	.past-note {
		margin-top: var(--space-3);
	}
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}
	label {
		display: grid;
		gap: var(--space-1);
	}
	h3 {
		margin: 0;
	}
	.pick {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}
	.pick :global(.picker),
	.pick :global(.trigger) {
		display: flex;
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
	}
	/* a long sport name is cut, its dot and icon stay */
	.pick :global(.trigger > span:last-child) {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.estimate {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-2) var(--space-3);
		background: var(--surface-2);
		border-radius: var(--radius);
	}
	.profile {
		min-height: 48px; /* reserved so the dialog does not resize when the estimate arrives */
	}
	.fig {
		display: grid;
	}
	.fig strong {
		font-size: var(--text-xl);
	}
	.fig small {
		color: var(--muted);
	}
	.badge {
		margin-left: auto;
		padding: 2px var(--space-2);
		font-size: var(--text-sm);
		color: var(--warning);
		background: color-mix(in srgb, var(--warning) 12%, transparent);
		border-radius: var(--radius);
	}
	.tpl ul {
		margin: 0;
		padding: 0;
		list-style: none;
		min-width: 14rem;
	}
	.fam {
		font-weight: 600;
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.row {
		display: flex;
		align-items: center;
	}
	.row button {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		padding: var(--space-1) var(--space-2);
		cursor: pointer;
	}
	.ico {
		display: inline-flex;
	}
	.row .x {
		color: var(--danger);
	}
	.row button:first-child {
		flex: 1;
	}
	.del {
		margin-right: auto;
	}
</style>
