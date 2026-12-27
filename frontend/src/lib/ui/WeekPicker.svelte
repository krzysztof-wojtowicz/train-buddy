<script lang="ts">
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import Popover from './Popover.svelte';
	import { addDays, weekLabel } from '../locale.js';

	let {
		value = $bindable(),
		current,
		count = 5,
		after = 0,
		limit = true
	}: { value: string; current: string; count?: number; after?: number; limit?: boolean } = $props();

	let open = $state(false);
	let keyboard = $state(false);
	let trigger = $state<HTMLButtonElement>()!;
	const weeks = $derived(
		Array.from({ length: count + after }, (_, i) => addDays(current, 7 * (after - i)))
	);

	function show(byKey: boolean) {
		keyboard = byKey;
		open = true;
	}
	function close(refocus: boolean) {
		open = false;
		if (refocus) trigger.focus();
	}
	function pick(w: string) {
		value = w;
		close(true);
	}
	function key(e: KeyboardEvent, w: string) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		pick(w);
	}
</script>

<div class="picker">
	<Button
		variant="ghost"
		aria-label="Previous week"
		disabled={limit && value <= weeks.at(-1)!}
		onclick={() => (value = addDays(value, -7))}
	>
		<Icon name="prev" />
	</Button>
	<button
		type="button"
		class="trigger"
		bind:this={trigger}
		aria-haspopup="listbox"
		aria-expanded={open}
		onclick={(e) => (open ? close(false) : show(e.detail === 0))}
	>
		{weekLabel(value, current)}
	</button>
	<Button
		variant="ghost"
		aria-label="Next week"
		disabled={limit && value >= current}
		onclick={() => (value = addDays(value, 7))}
	>
		<Icon name="next" />
	</Button>
	{#if open}
		<Popover {trigger} {keyboard} title="Week" onclose={close}>
			<ul role="listbox" aria-label="Week">
				{#each weeks as w (w)}
					<li
						role="option"
						tabindex="-1"
						aria-selected={w === value}
						onclick={() => pick(w)}
						onkeydown={(e) => key(e, w)}
					>
						{weekLabel(w, current)}
					</li>
				{/each}
			</ul>
		</Popover>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
	.trigger {
		border: 0;
		background: var(--surface-2);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		height: 32px;
		width: 10rem;
		text-align: center;
		padding: 0 var(--space-2);
		border-radius: var(--radius);
		cursor: pointer;
	}
	.picker :global(.btn) {
		display: inline-grid;
		place-items: center;
		width: 32px;
		padding: 0;
	}
	.picker :global(svg) {
		display: block;
	}
	.trigger:focus-visible,
	li:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	li[aria-selected='true'] {
		background: var(--border);
	}
	@media (hover: hover) {
		li:hover {
			background: var(--border);
		}
	}
</style>
