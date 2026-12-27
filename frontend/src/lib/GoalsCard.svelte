<script lang="ts">
	import { onMount } from 'svelte';
	import {
		getGoals,
		listAllSeasonEvents,
		type Goal,
		type Goals,
		type SeasonEvent
	} from '#lib/api.js';
	import GoalDialog from '#lib/GoalDialog.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import { deadlineText, STATUS_LABELS, timeLeft, valueText } from '#lib/goals.js';
	import { isoDate } from '#lib/locale.js';
	import { onReturn } from '#lib/on-return.js';

	let data = $state<Goals>();
	let events = $state<SeasonEvent[]>([]);
	let failed = $state(false);
	let today = $state(isoDate(new Date()));
	let showFinished = $state(false);
	let editing = $state<{ goal: Goal | null }>();
	let latest = 0;

	const active = $derived(data?.goals.filter((g) => g.status === 'active') ?? []);
	const finished = $derived(data?.goals.filter((g) => g.status !== 'active') ?? []);
	const shown = $derived(showFinished ? [...active, ...finished] : active);

	// A reload keeps what is shown until the answer is here: no placeholders, no flash.
	function load() {
		const mine = ++latest;
		today = isoDate(new Date());
		getGoals(today).then(
			(d) => mine === latest && ((data = d), (failed = false)),
			() => mine === latest && (failed = !data)
		);
		listAllSeasonEvents().then(
			(e) => mine === latest && (events = e),
			() => {} // goals still show, without event names
		);
	}

	onMount(() => {
		load();
		return onReturn(load);
	});

	const countdown = (g: Goal) =>
		g.deadline && g.status === 'active' ? timeLeft(g.deadline, today) : '';
	const meta = (g: Goal) =>
		[
			g.deadline ? deadlineText(g.deadline, today) : '',
			g.type !== 'race' ? countdown(g) : '',
			events.find((e) => e.id === g.event_id)?.name ?? ''
		].filter(Boolean);
</script>

<Card aria-busy={!data && !failed}>
	<div class="head">
		<strong>Goals</strong>
		{#if data}<Button onclick={() => (editing = { goal: null })}>Add goal</Button>{/if}
	</div>
	{#if data}
		{#if !data.goals.length}<p class="none">No goals yet</p>{/if}
		<ul>
			{#each shown as g (g.id)}
				{@const parts = meta(g)}
				{@const left = g.type === 'race' ? countdown(g) : ''}
				<li>
					<button type="button" class="goal" onclick={() => (editing = { goal: g })}>
						<span class="line">
							<span class="name" title={g.name}>{g.name}</span>
							{#if g.status !== 'active'}
								<span class="status {g.status}">{STATUS_LABELS[g.status]}</span>
							{/if}
						</span>
						<span class="value">
							{#if g.target_value !== null}
								<Num value={valueText(g.type, g.family, g.current, g.target_value)} />
							{/if}
						</span>
						<span class="meta" title={parts.join(' · ')}>
							{#each parts as part, i (i)}
								{i ? ' · ' : ''}<span class:overdue={part === 'Overdue'}>{part}</span>
							{/each}
						</span>
					</button>
					<!-- outside the button, which would hide the progressbar role -->
					<span class="slot">
						{#if g.progress !== null}
							<span
								class="bar"
								role="progressbar"
								aria-label="{g.name} progress"
								aria-valuemin="0"
								aria-valuemax="100"
								aria-valuenow={g.progress}
								aria-valuetext="{g.progress}%"
							>
								<span class:done={g.progress === 100} style:width="{g.progress}%"></span>
							</span>
						{:else if left}
							<span class:overdue={left === 'Overdue'}>{left}</span>
						{/if}
					</span>
				</li>
			{/each}
		</ul>
		{#if finished.length}
			<Button
				variant="ghost"
				aria-expanded={showFinished}
				onclick={() => (showFinished = !showFinished)}
			>
				Show finished ({finished.length})
			</Button>
		{/if}
	{:else if failed}
		<Message kind="error">Could not load goals</Message>
	{:else}
		<div class="skeletons">
			{#each [0, 1] as i (i)}
				<div>
					<Skeleton w="60%" /><Skeleton w="30%" /><Skeleton w="40%" h="0.9rem" /><Skeleton
						h="8px"
					/>
				</div>
			{/each}
		</div>
	{/if}
</Card>

{#if editing && data}
	<GoalDialog
		goal={editing.goal}
		current={data.current}
		{events}
		{today}
		onsaved={() => {
			editing = undefined;
			load();
		}}
		oncancel={() => (editing = undefined)}
	/>
{/if}

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-2);
		padding-bottom: var(--space-1);
	}
	ul,
	.skeletons {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
		align-items: start;
	}
	.skeletons div {
		display: grid;
		gap: var(--space-1);
		padding: var(--space-2);
	}
	li {
		position: relative;
		display: grid;
		gap: var(--space-1);
		min-width: 0;
		padding: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	li:hover {
		background: var(--surface-2);
	}
	li:hover .bar {
		background: var(--border);
	}
	.goal {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
		padding: 0;
		background: none;
		border: 0;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	/* the whole row, bar included, presses as the button */
	.goal::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius);
	}
	.goal:focus-visible {
		outline: none;
	}
	.goal:focus-visible::after {
		outline: 2px solid var(--primary);
		outline-offset: -2px;
	}
	.line {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
	}
	/* every row is the same four lines, empty or not */
	.line,
	.value,
	.meta,
	.slot {
		height: 1lh;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
	}
	.name,
	.value,
	.meta {
		text-overflow: ellipsis;
	}
	.name {
		min-width: 0;
		overflow: hidden;
	}
	.meta,
	.slot {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.slot {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: center;
	}
	.overdue {
		color: var(--warning);
	}
	.status {
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.status.achieved {
		color: var(--success);
	}
	.bar {
		display: block;
		height: 8px;
		border-radius: var(--radius-sm);
		overflow: hidden;
		background: var(--surface-2);
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--accent);
	}
	.bar span.done {
		background: var(--success);
	}
	@media (prefers-reduced-motion: no-preference) {
		.bar span {
			transition: width 200ms ease-out;
		}
	}
	.none {
		margin: 0;
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
