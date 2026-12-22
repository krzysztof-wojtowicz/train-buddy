<script lang="ts">
	import { tick } from 'svelte';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';
	import { addDays, weekLabel } from '../locale.js';

	let {
		value = $bindable(),
		current,
		count = 5,
		after = 0,
		limit = true
	}: { value: string; current: string; count?: number; after?: number; limit?: boolean } = $props();

	let open = $state(false);
	let above = $state(false);
	let root: HTMLElement;
	let trigger: HTMLButtonElement;
	const weeks = $derived(
		Array.from({ length: count + after }, (_, i) => addDays(current, 7 * (after - i)))
	);

	const items = () => [...root.querySelectorAll<HTMLElement>('[role=option]')];
	async function show() {
		open = true;
		await tick();
		const list = root.querySelector('ul')?.getBoundingClientRect().height ?? 0;
		// 8 mirrors --space-2
		above = innerHeight - trigger.getBoundingClientRect().bottom < list + 8;
		(items().find((o) => o.getAttribute('aria-selected') === 'true') ?? items()[0])?.focus();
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
		const o = items();
		const i = o.indexOf(e.currentTarget as HTMLElement);
		if (e.key === 'ArrowDown') o[Math.min(i + 1, o.length - 1)].focus();
		else if (e.key === 'ArrowUp') o[Math.max(i - 1, 0)].focus();
		else if (e.key === 'Enter' || e.key === ' ') pick(w);
		else if (e.key === 'Escape') close(true);
		else return;
		e.preventDefault();
	}
	$effect(() => {
		if (!open) return;
		const away = (e: PointerEvent) => root.contains(e.target as Node) || close(false);
		document.addEventListener('pointerdown', away);
		return () => document.removeEventListener('pointerdown', away);
	});
</script>

<div class="picker" bind:this={root}>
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
		onclick={() => (open ? close(false) : void show())}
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
		<ul role="listbox" aria-label="Week" class:above>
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
		position: absolute;
		top: 100%;
		right: 0;
		z-index: 10;
		min-width: 10rem;
		max-height: 60vh;
		overflow: auto;
		margin: var(--space-1) 0 0;
		padding: var(--space-1);
		list-style: none;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	ul.above {
		top: auto;
		bottom: 100%;
		margin: 0 0 var(--space-1);
	}
	li {
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		cursor: pointer;
	}
	li:hover,
	li[aria-selected='true'] {
		background: var(--border);
	}
</style>
