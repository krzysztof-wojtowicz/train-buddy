<script lang="ts">
	import { tick, type Snippet } from 'svelte';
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
	// The list is fixed so the header's overflow never clips it.
	let pos = $state({ left: 0, top: 0, bottom: 0, above: false, maxH: 0 });
	let root: HTMLElement;
	let trigger: HTMLButtonElement;
	let list = $state<HTMLElement>();
	const current = $derived(options.find((o) => o.value === value) ?? options[0]);
	const items = () => [...root.querySelectorAll<HTMLElement>('[role=option]')];

	async function show() {
		const t = trigger.getBoundingClientRect();
		const below = innerHeight - t.bottom - 8; // 8 mirrors --space-2
		// 224 mirrors the 14rem max list height
		const above = below < 224 && t.top > below;
		pos = {
			left: t.left,
			top: t.bottom + 4,
			bottom: innerHeight - t.top + 4,
			above,
			maxH: Math.max(above ? t.top - 8 : below, 96)
		};
		open = true;
		await tick();
		// shifted left only as far as needed to stay inside the window; 8 mirrors --space-2
		pos.left = Math.max(8, Math.min(t.left, innerWidth - (list?.offsetWidth ?? 0) - 8));
		(items().find((o) => o.getAttribute('aria-selected') === 'true') ?? items()[0])?.focus({
			preventScroll: true
		});
	}
	function close() {
		open = false;
		trigger.focus();
	}
	function pick(v: string) {
		open = false;
		trigger.focus();
		if (v !== value) onpick(v);
	}
	function key(e: KeyboardEvent, v: string) {
		const o = items();
		const i = o.indexOf(e.currentTarget as HTMLElement);
		if (e.key === 'ArrowDown') o[Math.min(i + 1, o.length - 1)].focus();
		else if (e.key === 'ArrowUp') o[Math.max(i - 1, 0)].focus();
		else if (e.key === 'Enter' || e.key === ' ') pick(v);
		else if (e.key === 'Escape') {
			e.stopPropagation(); // a parent dialog must not close too
			close();
		} else return;
		e.preventDefault();
	}
	$effect(() => {
		if (!open) return;
		const away = (e: PointerEvent) => root.contains(e.target as Node) || (open = false);
		const shut = (e?: Event) => root.contains(e?.target as Node) || (open = false);
		document.addEventListener('pointerdown', away);
		addEventListener('scroll', shut, true);
		addEventListener('resize', shut);
		return () => {
			document.removeEventListener('pointerdown', away);
			removeEventListener('scroll', shut, true);
			removeEventListener('resize', shut);
		};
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
		onclick={() => (open ? (open = false) : void show())}
		onkeydown={(e) => {
			if (e.key !== 'ArrowDown' || open) return;
			e.preventDefault();
			void show();
		}}
	>
		{#if face}{@render face()}{:else}{current?.label}{/if}
	</button>
	{#if open}
		<ul
			bind:this={list}
			role="listbox"
			aria-label={label}
			style:left="{pos.left}px"
			style:top={pos.above ? undefined : `${pos.top}px`}
			style:bottom={pos.above ? `${pos.bottom}px` : undefined}
			style:max-height="{pos.maxH}px"
			onfocusout={(e) => root.contains(e.relatedTarget as Node | null) || (open = false)}
		>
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
	{/if}
</div>

<style>
	.picker {
		position: relative;
		display: inline-block;
	}
	.trigger {
		min-width: 7rem;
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
		position: fixed;
		z-index: 10;
		width: max-content;
		min-width: 7rem;
		max-width: min(20rem, calc(100vw - 2 * var(--space-2)));
		max-height: 14rem;
		overflow: auto;
		box-sizing: border-box;
		margin: 0;
		padding: var(--space-1);
		list-style: none;
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	li {
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	li:hover,
	li[aria-selected='true'] {
		background: var(--border);
	}
</style>
