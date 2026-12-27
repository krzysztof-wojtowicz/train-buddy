<script lang="ts" generics="T extends string | number">
	import { onMount, type Snippet } from 'svelte';

	type Option = { value: T; label: string; title?: string };
	let {
		options,
		value = $bindable(),
		clearable = false,
		disabled = false,
		label,
		content
	}: {
		options: Option[];
		value: T | null;
		clearable?: boolean;
		disabled?: boolean;
		label: string;
		content?: Snippet<[Option]>; // replaces the text label, e.g. with a face
	} = $props();

	let track: HTMLElement;
	let l = $state(0);
	let r = $state(0);
	let ready = $state(false);
	let dir = $state<'fwd' | 'back'>('fwd');
	let snap = $state(false);
	let prev = -1;
	const idx = $derived(options.findIndex((o) => o.value === value));

	function measure() {
		const b = track?.querySelectorAll('button')[idx];
		if (!b) return;
		l = b.offsetLeft;
		r = track.clientWidth - b.offsetLeft - b.offsetWidth;
	}
	$effect(() => {
		dir = idx < prev ? 'back' : 'fwd';
		snap = prev < 0; // no previous marker to slide from
		prev = idx;
		measure();
	});
	onMount(() => {
		// ready only after the first measure is painted, so the thumb does not fly in
		const f = requestAnimationFrame(() => (ready = true));
		const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
		ro?.observe(track);
		return () => {
			cancelAnimationFrame(f);
			ro?.disconnect();
		};
	});

	const pick = (v: T) => (value = v === value && clearable ? null : v);
</script>

<div class="track" role="group" aria-label={label} bind:this={track}>
	<span
		class="thumb {dir}"
		class:ready={ready && !snap}
		class:off={idx < 0}
		style:--l="{l}px"
		style:--r="{r}px"
		data-testid="thumb"
	></span>
	{#each options as o (o.value)}
		<button
			type="button"
			{disabled}
			class:on={o.value === value}
			aria-pressed={o.value === value}
			title={o.title}
			aria-label={content ? o.label : undefined}
			onclick={() => pick(o.value)}
		>
			{#if content}{@render content(o)}{:else}{o.label}{/if}
		</button>
	{/each}
</div>

<style>
	.track {
		display: inline-flex;
		gap: 2px;
		padding: 2px;
		background: var(--surface-2);
		border-radius: var(--radius);
		position: relative;
	}
	.thumb {
		position: absolute;
		top: 2px;
		bottom: 2px;
		left: var(--l);
		right: var(--r);
		background: var(--surface);
		border-radius: var(--radius-sm);
	}
	.thumb.off {
		opacity: 0;
	}
	/* the edge in the direction of travel moves first, the trailing edge follows */
	@media (prefers-reduced-motion: no-preference) {
		.thumb.ready.fwd {
			transition:
				left 160ms 80ms,
				right 160ms;
		}
		.thumb.ready.back {
			transition:
				left 160ms,
				right 160ms 80ms;
		}
	}
	button {
		position: relative;
		border: 0;
		background: transparent;
		color: var(--muted);
		font: inherit;
		font-size: var(--text-sm);
		padding: 4px 10px;
		border-radius: var(--radius-sm);
		cursor: pointer;
		display: inline-flex;
		align-items: center;
	}
	button.on {
		color: var(--text);
	}
	button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	button:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
</style>
