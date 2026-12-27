<script lang="ts">
	import Popover from './Popover.svelte';

	let {
		options,
		value = $bindable(1),
		label = 'Zone'
	}: { options: { n: number; text: string }[]; value?: number; label?: string } = $props();

	const current = $derived(options.find((o) => o.n === value) ?? { n: value, text: `Z${value}` });
	let open = $state(false);
	let keyboard = $state(false);
	let trigger = $state<HTMLButtonElement>()!;

	function show(byKey: boolean) {
		keyboard = byKey;
		open = true;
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
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		e.stopPropagation();
		pick(n);
	}
	function triggerKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		e.preventDefault();
		if (!open) show(true);
	}
</script>

<div class="picker">
	<button
		type="button"
		class="trigger"
		bind:this={trigger}
		aria-label={label}
		aria-haspopup="listbox"
		aria-expanded={open}
		onclick={(e) => (open ? close(false) : show(e.detail === 0))}
		onkeydown={triggerKey}
	>
		{#if current}<i style:background="var(--zone-{current.n})"></i><span>{current.text}</span>{/if}
	</button>
	{#if open}
		<Popover {trigger} {keyboard} title={label} onclose={close}>
			<ul role="listbox" aria-label={label}>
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
		</Popover>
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
		margin: 0;
		padding: 0;
		list-style: none;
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
	li[aria-selected='true'] {
		background: var(--border);
	}
	@media (hover: hover) {
		li:hover {
			background: var(--border);
		}
	}
	i {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 3px;
	}
</style>
