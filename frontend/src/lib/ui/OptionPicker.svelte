<script lang="ts">
	import type { Snippet } from 'svelte';
	import Popover from './Popover.svelte';
	type Option = { value: string; label: string };
	let {
		label,
		options,
		value,
		onpick,
		trigger: face
	}: {
		label: string;
		options: Option[];
		value: string;
		onpick: (v: string) => void;
		trigger?: Snippet; // replaces the current label inside the trigger button
	} = $props();

	let open = $state(false);
	let keyboard = $state(false);
	let trigger = $state<HTMLButtonElement>()!;
	const current = $derived(options.find((o) => o.value === value) ?? options[0]);

	function show(byKey: boolean) {
		keyboard = byKey;
		open = true;
	}
	function close(refocus: boolean) {
		open = false;
		if (refocus) trigger.focus();
	}
	function pick(v: string) {
		close(true);
		if (v !== value) onpick(v);
	}
	function key(e: KeyboardEvent, v: string) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		pick(v);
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
		onkeydown={(e) => {
			if (e.key !== 'ArrowDown' || open) return;
			e.preventDefault();
			show(true);
		}}
	>
		{#if face}{@render face()}{:else}{current?.label}{/if}
	</button>
	{#if open}
		<Popover {trigger} {keyboard} title={label} onclose={close}>
			<ul role="listbox" aria-label={label}>
				{#each options as o (o.value)}
					<li
						role="option"
						tabindex="-1"
						aria-selected={o.value === value}
						onclick={() => pick(o.value)}
						onkeydown={(e) => key(e, o.value)}
					>
						{o.label}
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
		max-width: 100%;
	}
	.trigger {
		min-width: 7rem;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		height: 28px;
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		text-align: left;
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
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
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
