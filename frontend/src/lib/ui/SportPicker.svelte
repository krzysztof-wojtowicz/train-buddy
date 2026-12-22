<script lang="ts">
	import { tick } from 'svelte';
	import type { Sport } from '../api.js';
	import { FAMILIES, FAMILY_NAMES } from '../form.js';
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
	let above = $state(false);
	let end = $state(false); // right-aligned when it would leave the viewport
	let maxH = $state(0);
	let root: HTMLElement;
	let trigger: HTMLButtonElement;

	const items = () => [...root.querySelectorAll<HTMLElement>('[role=option]')];
	async function show() {
		open = true;
		maxH = 0;
		await tick();
		const r = root.querySelector('ul')?.getBoundingClientRect();
		const t = trigger.getBoundingClientRect();
		// 8 mirrors --space-2: keep the list inside the viewport, scrolling when neither side fits
		const below = innerHeight - t.bottom - 8;
		above = below < (r?.height ?? 0) && t.top > below;
		maxH = Math.max(above ? t.top - 8 : below, 96);
		end = t.left + (r?.width ?? 0) > innerWidth;
		(items().find((o) => o.getAttribute('aria-selected') === 'true') ?? items()[0])?.focus();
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
		const o = items();
		const i = o.indexOf(e.currentTarget as HTMLElement);
		if (e.key === 'ArrowDown') o[Math.min(i + 1, o.length - 1)].focus();
		else if (e.key === 'ArrowUp') o[Math.max(i - 1, 0)].focus();
		else if (e.key === 'Enter' || e.key === ' ') pick(r);
		else if (e.key === 'Escape') close(true);
		else return;
		e.preventDefault();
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

{#snippet label(r: Row)}
	{#if r.kind !== 'all'}<i style:background="var(--sport-{r.family})"></i>{/if}
	{#if r.kind === 'sport'}
		<span class="icon" style:color="var(--sport-{r.family})">
			<SportIcon key={r.key} size={16} />
		</span>
	{/if}
	<span>{r.name}</span>
{/snippet}

<div class="picker" bind:this={root}>
	<button
		type="button"
		class="trigger"
		bind:this={trigger}
		aria-haspopup="listbox"
		aria-expanded={open}
		onclick={() => (open ? close(false) : void show())}
		onkeydown={triggerKey}
	>
		{#if current}{@render label(current)}{:else}<span>Sport</span>{/if}
	</button>
	{#if open}
		<ul
			role="listbox"
			aria-label="Sport"
			class:above
			class:end
			style:max-height={maxH ? `${maxH}px` : undefined}
			onfocusout={(e) => root.contains(e.relatedTarget as Node | null) || close(false)}
		>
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
		position: absolute;
		top: 100%;
		left: 0;
		z-index: 10;
		min-width: 14rem;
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
	ul.end {
		left: auto;
		right: 0;
	}
	@media (min-width: 640px) {
		ul {
			width: 100%;
			min-width: 0;
		}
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
	li:hover:not([role='presentation']),
	li[aria-selected='true'] {
		background: var(--border);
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
