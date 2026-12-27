<script lang="ts">
	import type { Sport } from '../api.js';
	import { FAMILIES, FAMILY_NAMES } from '../form.js';
	import Popover from './Popover.svelte';
	import SportIcon from './SportIcon.svelte';

	type Choice = { kind: 'sport' | 'family'; key: string } | null;
	let {
		sports,
		value = $bindable(null),
		families = false,
		all = false
	}: { sports: Sport[]; value?: Choice; families?: boolean; all?: boolean } = $props();

	type Row = { kind: 'all' | 'family' | 'sport'; key: string; family: string; name: string };
	const rows = $derived.by(() => {
		const out: Row[] = all ? [{ kind: 'all', key: '', family: 'other', name: 'All sports' }] : [];
		for (const f of FAMILIES) {
			const inFamily = sports.filter((s) => s.family === f);
			if (!inFamily.length) continue;
			out.push({ kind: 'family', key: f, family: f, name: FAMILY_NAMES[f] });
			for (const s of inFamily) out.push({ kind: 'sport', key: s.key, family: f, name: s.name });
		}
		return out;
	});
	const current = $derived.by(() => {
		const v = value;
		if (!v) return rows.find((r) => r.kind === 'all') ?? null;
		return rows.find((r) => r.kind === v.kind && r.key === v.key) ?? null;
	});
	const selectable = (r: Row) => r.kind !== 'family' || families;
	const isSelected = (r: Row) => r === current;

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
	function pick(r: Row) {
		value = r.kind === 'all' ? null : { kind: r.kind, key: r.key };
		close(true);
	}
	function key(e: KeyboardEvent, r: Row) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		pick(r);
	}
	function triggerKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		e.preventDefault();
		if (!open) show(true);
	}
</script>

{#snippet label(r: Row)}
	{#if r.kind !== 'all'}<i style:background="var(--sport-{r.family})"></i>{/if}
	{#if r.kind === 'sport'}
		<span class="icon" style:color="var(--sport-{r.family})">
			<SportIcon key={r.key} size={16} />
		</span>
	{/if}
	<span>{r.name}</span>
{/snippet}

<div class="picker">
	<button
		type="button"
		class="trigger"
		bind:this={trigger}
		aria-haspopup="listbox"
		aria-expanded={open}
		onclick={(e) => (open ? close(false) : show(e.detail === 0))}
		onkeydown={triggerKey}
	>
		{#if current}{@render label(current)}{:else}<span>Sport</span>{/if}
	</button>
	{#if open}
		<Popover {trigger} {keyboard} title="Sport" onclose={close}>
			<ul role="listbox" aria-label="Sport">
				{#each rows as r (r.kind + r.key)}
					{#if selectable(r)}
						<li
							role="option"
							tabindex="-1"
							class={r.kind}
							aria-selected={isSelected(r)}
							onclick={() => pick(r)}
							onkeydown={(e) => key(e, r)}
						>
							{@render label(r)}
						</li>
					{:else}
						<li role="presentation" class="family">{@render label(r)}</li>
					{/if}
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
		background: var(--surface-2);
		color: var(--text);
		font: inherit;
		font-size: var(--text-sm);
		height: 32px;
		min-width: 12rem;
		justify-content: flex-start;
		text-align: left;
		padding: 0 var(--space-2);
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
	}
	li[role='option'] {
		cursor: pointer;
	}
	li.sport {
		padding-left: var(--space-4);
	}
	li.family {
		font-weight: 600;
	}
	li[role='presentation'] {
		color: var(--muted);
	}
	li[aria-selected='true'] {
		background: var(--border);
	}
	@media (hover: hover) {
		li:hover:not([role='presentation']) {
			background: var(--border);
		}
	}
	i {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}
	.icon {
		display: flex;
	}
</style>
