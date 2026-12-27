<script lang="ts">
	import {
		createGoal,
		deleteGoal,
		updateGoal,
		type CurrentValues,
		type Goal,
		type GoalFamily,
		type GoalIn,
		type GoalType,
		type SeasonEvent
	} from '#lib/api.js';
	import Button from '#lib/ui/Button.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import OptionPicker from '#lib/ui/OptionPicker.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import {
		autoName,
		currentOf,
		formatValue,
		parseTarget,
		STATUS_LABELS,
		TYPE_LABELS,
		unit
	} from '#lib/goals.js';

	let {
		goal,
		current,
		events,
		today,
		onsaved,
		oncancel
	}: {
		goal: Goal | null;
		current: CurrentValues;
		events: SeasonEvent[];
		today: string;
		onsaved: () => void;
		oncancel: () => void;
	} = $props();

	const options = <T extends string>(labels: Record<T, string>) =>
		(Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }));
	const FAMILIES: { value: GoalFamily; label: string }[] = [
		{ value: 'run', label: 'Run' },
		{ value: 'swim', label: 'Swim' }
	];

	/* svelte-ignore state_referenced_locally */
	const stored =
		goal && goal.target_value !== null
			? formatValue(goal.type, goal.family, goal.target_value)
			: '';
	/* svelte-ignore state_referenced_locally */
	let f = $state({
		type: goal?.type ?? 'ftp',
		family: goal?.family ?? 'run',
		target: stored,
		name: goal?.name ?? '',
		named: goal !== null, // until the user edits it, the name follows type and target
		deadline: goal?.deadline ?? '',
		until: goal?.deadline ?? '', // the single-date picker binds both ends
		event: String(goal?.event_id ?? ''),
		status: goal?.status ?? 'active'
	});
	let errors = $state({ name: '', target: '' });
	let error = $state('');
	let confirming = $state(false);
	let busy = $state(false);

	const family = $derived(f.type === 'threshold_pace' ? f.family : null);
	const picked = $derived(events.find((e) => String(e.id) === f.event));
	const name = $derived(
		f.named ? f.name : (f.type === 'race' && picked?.name) || autoName(f.type, family, f.target)
	);
	const targetUnit = $derived(unit(f.type, family));
	const asText = $derived(f.type === 'threshold_pace' || f.type === 'race');
	const now = $derived(currentOf(current, f.type, family));
	const linked = $derived(goal?.event_id ?? null);
	const eventOptions = $derived([
		{ value: '', label: 'No event' },
		// A link whose event is not loaded (yet, or after a failure) must not read as "No event".
		...(linked !== null && !events.some((e) => e.id === linked)
			? [{ value: String(linked), label: 'Linked event (name not loaded)' }]
			: []),
		...events
			.filter((e) => e.end_date >= today || e.id === linked)
			.map((e) => ({ value: String(e.id), label: e.name }))
	]);

	async function run(action: () => Promise<unknown>) {
		error = '';
		busy = true;
		try {
			await action();
			onsaved();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed';
		} finally {
			busy = false;
		}
	}

	function save(e: SubmitEvent) {
		e.preventDefault();
		// An untouched target keeps its stored value, which m:ss or hours would round.
		const target =
			f.type === 'other'
				? null
				: goal && f.target === stored
					? goal.target_value
					: parseTarget(f.type, family, f.target);
		const optional = f.type === 'other' || (f.type === 'race' && !f.target.trim());
		errors = {
			name: name.trim() ? '' : 'Enter a name',
			target:
				optional || target !== null
					? ''
					: f.type === 'race'
						? 'Enter a time as h:mm:ss'
						: f.type === 'threshold_pace'
							? 'Enter a pace as m:ss'
							: 'Enter a number above zero'
		};
		if (errors.name || errors.target) return;
		const body: GoalIn = {
			type: f.type,
			name: name.trim(),
			family,
			target_value: target,
			deadline: f.deadline || null,
			event_id: f.event ? Number(f.event) : null,
			status: f.status
		};
		void run(() => (goal ? updateGoal(goal.id, body, today) : createGoal(body, today)));
	}
</script>

<Dialog title={goal ? 'Edit goal' : 'Add goal'} onclose={oncancel}>
	<form id="goal-form" onsubmit={save} novalidate>
		<div class="field">
			<span>Type</span>
			{#if goal}
				<strong>
					{TYPE_LABELS[f.type]}{family ? ` · ${family === 'run' ? 'Run' : 'Swim'}` : ''}
				</strong>
			{:else}
				<OptionPicker
					label="Type"
					options={options(TYPE_LABELS)}
					value={f.type}
					onpick={(v: string) => {
						f.type = v as GoalType;
						f.target = '';
						errors.target = '';
					}}
				/>
			{/if}
		</div>
		{#if f.type !== 'other'}
			<div class="field">
				<label for="goal-target">Target</label>
				<div class="input" style:--unit="{targetUnit.length}ch">
					<input
						id="goal-target"
						name="target"
						type={asText ? 'text' : 'number'}
						inputmode={asText ? 'text' : 'decimal'}
						step={f.type === 'weekly_time' ? '0.5' : 'any'}
						min="0"
						placeholder={f.type === 'race' ? 'h:mm:ss' : asText ? 'm:ss' : ''}
						value={f.target}
						oninput={(e) => (f.target = e.currentTarget.value)}
						aria-invalid={errors.target ? 'true' : undefined}
						aria-describedby={errors.target ? 'goal-target-error' : undefined}
					/>
					{#if targetUnit}<span class="unit">{targetUnit}</span>{/if}
				</div>
				{#if f.type !== 'race'}
					<span class="now">
						Now <Num value={formatValue(f.type, family, now)} />
						{now === null ? '' : targetUnit}
					</span>
				{/if}
				{#if errors.target}
					<span class="error" id="goal-target-error" role="alert">{errors.target}</span>
				{/if}
			</div>
		{/if}
		{#if !goal && f.type === 'threshold_pace'}
			<div class="wide">
				<Segmented
					label="Family"
					options={FAMILIES}
					bind:value={() => f.family, (v) => v && (f.family = v)}
				/>
			</div>
		{/if}
		<label class="field wide">
			Name
			<input
				name="name"
				maxlength="120"
				value={name}
				oninput={(e) => {
					f.name = e.currentTarget.value;
					f.named = true;
				}}
				aria-invalid={errors.name ? 'true' : undefined}
				aria-describedby={errors.name ? 'goal-name-error' : undefined}
			/>
			{#if errors.name}<span class="error" id="goal-name-error" role="alert">
					{errors.name}
				</span>{/if}
		</label>
		<div class="field">
			<span>Deadline</span>
			<div class="row">
				<DateRangePicker single empty="No deadline" bind:from={f.deadline} bind:to={f.until} />
				{#if f.deadline}
					<Button
						variant="ghost"
						aria-label="Remove deadline"
						onclick={() => (f.deadline = f.until = '')}
					>
						×
					</Button>
				{/if}
			</div>
		</div>
		<div class="field">
			<span>Linked event</span>
			<OptionPicker
				label="Linked event"
				options={eventOptions}
				value={f.event}
				onpick={(v: string) => {
					f.event = v;
					const e = events.find((x) => String(x.id) === v);
					if (e) f.deadline = f.until = e.start_date;
				}}
			/>
		</div>
		{#if goal}
			<div class="wide">
				<Segmented
					label="Status"
					options={options(STATUS_LABELS)}
					bind:value={() => f.status, (v) => v && (f.status = v)}
				/>
			</div>
		{/if}
	</form>
	{#if error}<Message kind="error">{error}</Message>{/if}
	{#snippet actions()}
		{#if goal}
			<Button
				variant="danger"
				disabled={busy}
				onclick={() => (confirming ? run(() => deleteGoal(goal.id)) : (confirming = true))}
			>
				{confirming ? 'Confirm delete' : 'Delete'}
			</Button>
		{/if}
		<Button onclick={oncancel}>Cancel</Button>
		<Button type="submit" form="goal-form" variant="primary" disabled={busy}>Save</Button>
	{/snippet}
</Dialog>

<style>
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		justify-items: start;
		align-items: start;
	}
	@media (min-width: 480px) {
		form {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.wide {
			grid-column: 1 / -1;
		}
	}
	.field {
		display: grid;
		grid-template-columns: minmax(0, 1fr); /* or a long event name widens the dialog */
		gap: var(--space-1);
		justify-self: stretch;
		justify-items: start;
		min-width: 0;
	}
	label.field {
		justify-items: stretch;
	}
	.row {
		display: flex;
		justify-self: stretch;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}
	.input {
		position: relative;
		justify-self: stretch;
	}
	.input input {
		width: 100%;
		padding-right: calc(var(--unit) + var(--space-3));
		appearance: textfield;
	}
	.input input::-webkit-inner-spin-button,
	.input input::-webkit-outer-spin-button {
		appearance: none;
		margin: 0;
	}
	.unit {
		position: absolute;
		top: 50%;
		right: var(--space-2);
		transform: translateY(-50%);
		color: var(--muted);
		font-size: var(--text-sm);
		pointer-events: none;
	}
	.now {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	/* pickers as tall as the inputs beside them; a long event name is cut, not overflowing */
	form :global(.field > .picker) {
		justify-self: stretch;
		min-width: 0;
	}
	/* the date picker leaves "×" its room */
	.row :global(.picker) {
		flex: 1;
		min-width: 0;
	}
	form :global(.picker .trigger) {
		width: 100%;
		min-width: 0;
		height: 32px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.error {
		color: var(--danger);
		font-size: var(--text-sm);
	}
</style>
