<script lang="ts">
	import type { CheckIn } from './api';
	import Popover from './ui/Popover.svelte';

	let { checkIn }: { checkIn: CheckIn } = $props();

	// reverse: a high answer is a bad one, so it takes the color from the other end
	const QUESTIONS = [
		{ key: 'energy', label: 'Energy', reverse: false },
		{ key: 'soreness', label: 'Soreness', reverse: true },
		{ key: 'stress', label: 'Stress', reverse: true },
		{ key: 'mood', label: 'Mood', reverse: false }
	] as const;

	let open = $state(false);
	let trigger = $state<HTMLButtonElement>()!;

	function close(refocus: boolean) {
		open = false;
		if (refocus) trigger.focus();
	}
</script>

<button
	type="button"
	class="checkin"
	bind:this={trigger}
	aria-haspopup="dialog"
	aria-expanded={open}
	aria-label="Check-in: {QUESTIONS.map((q) => `${q.label} ${checkIn[q.key] ?? '–'}`).join(', ')}"
	onclick={() => (open = !open)}
>
	{#each QUESTIONS as q (q.key)}
		{@const n = checkIn[q.key]}
		<span
			class="dot num"
			class:empty={n === null}
			style:background={n === null ? null : `var(--rating-${q.reverse ? 6 - n : n})`}
		>
			{n}
		</span>
	{/each}
</button>
{#if open}
	<Popover {trigger} role="dialog" title="Check-in" onclose={close}>
		<dl>
			{#each QUESTIONS as q (q.key)}
				<dt>{q.label}</dt>
				<dd class="num">{checkIn[q.key] ?? '–'}</dd>
			{/each}
			{#if checkIn.alcohol != null}
				<dt>Alcohol the day before</dt>
				<dd>{['None', 'Some', 'A lot'][checkIn.alcohol]}</dd>
			{/if}
		</dl>
		{#if checkIn.note}<p>{checkIn.note}</p>{/if}
	</Popover>
{/if}

<style>
	.checkin {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		height: 1.5rem;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}
	.dot {
		display: grid;
		place-items: center;
		width: 1rem;
		height: 1rem;
		border-radius: 50%;
		color: var(--bg);
		font-size: var(--text-xs);
		font-weight: 600;
		line-height: 1;
	}
	.empty {
		border: 1px solid var(--muted);
	}
	dl {
		display: grid;
		grid-template-columns: auto auto;
		justify-content: start;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: var(--space-2);
	}
	dd {
		margin: 0;
	}
	p {
		margin: 0;
		padding: 0 var(--space-2) var(--space-2);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
