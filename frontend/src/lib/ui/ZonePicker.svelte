<script lang="ts">
	import { tick } from 'svelte';

	let {
		options,
		value = $bindable(1),
		label = 'Zone'
	}: { options: { n: number; text: string }[]; value?: number; label?: string } = $props();

	const current = $derived(options.find((o) => o.n === value) ?? { n: value, text: `Z${value}` });
	let open = $state(false);
	let root: HTMLElement;
	let trigger: HTMLButtonElement;
	const items = () => [...root.querySelectorAll<HTMLElement>('[role=option]')];

	async function show() {
		open = true;
		await tick();
		(items().find((o) => o.getAttribute('aria-selected') === 'true') ?? items()[0])?.focus();
	}
	function close(refocus: boolean) {
		open = false;
		if (refocus) trigger.focus();
	}
	function pick(n: number) {
		value = n;
		close(true);
	}
	function key(e: KeyboardEvent, n: number) {
		const o = items();
		const i = o.indexOf(e.currentTarget as HTMLElement);
		if (e.key === 'ArrowDown') o[Math.min(i + 1, o.length - 1)].focus();
		else if (e.key === 'ArrowUp') o[Math.max(i - 1, 0)].focus();
		else if (e.key === 'Enter' || e.key === ' ') pick(n);
		else if (e.key === 'Escape') close(true);
		else return;
		e.preventDefault();
		e.stopPropagation();
	}
	function triggerKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		e.preventDefault();
		if (!open) void show();
	}
	$effect(() => {
		if (!open) return;
		const away = (e: PointerEvent) => root.contains(e.target as Node) || close(false);
		document.addEventListener('pointerdown', away);
		return () => document.removeEventListener('pointerdown', away);
	});
</script>

<div class="picker" bind:this={root}>
	<button
		type="button"
		class="trigger"
		bind:this={trigger}
		aria-label={label}
		aria-haspopup="listbox"
		aria-expanded={open}
		onclick={() => (open ? close(false) : void show())}
		onkeydown={triggerKey}
	>
		{#if current}<i style:background="var(--zone-{current.n})"></i><span>{current.text}</span>{/if}
	</button>
	{#if open}
		<ul
			role="listbox"
			aria-label={label}
			onfocusout={(e) => root.contains(e.relatedTarget as Node | null) || close(false)}
		>
			{#each options as o (o.n)}
				<li
					role="option"
					tabindex="-1"
					aria-selected={o.n === value}
					onclick={() => pick(o.n)}
					onkeydown={(e) => key(e, o.n)}
				>
					<i style:background="var(--zone-{o.n})"></i><span>{o.text}</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		display: inline-block;
	}
	.trigger {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		border: 0;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		height: 32px;
		min-width: 12rem;
		text-align: left;
		padding: 0 var(--field-pad-x);
		border-radius: var(--radius);
		cursor: pointer;
	}
	.trigger:focus-visible,
	li:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
	ul {
		position: absolute;
		top: 100%;
		left: 0;
		z-index: 10;
		min-width: 100%;
		box-sizing: border-box;
		margin: var(--space-1) 0 0;
		padding: var(--space-1);
		list-style: none;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		white-space: nowrap;
		cursor: pointer;
	}
	li:hover,
	li[aria-selected='true'] {
		background: var(--border);
	}
	i {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 3px;
	}
</style>
