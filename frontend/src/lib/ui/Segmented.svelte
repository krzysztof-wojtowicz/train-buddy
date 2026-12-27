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
	let t = $state(0);
	let u = $state(0);
	let ready = $state(false);
	let dir = $state<'fwd' | 'back'>('fwd');
	let snap = $state(false);
	let prev = -1;
	const idx = $derived(options.findIndex((o) => o.value === value));

	// every part as wide as the widest label, so wrapped rows stay equal
	function fit() {
		track.style.removeProperty('--w'); // natural widths
		const w = Math.max(...[...track.querySelectorAll('button')].map((b) => b.offsetWidth));
		// +1: offsetWidth rounds down as often as up, and half a pixel short breaks the label
		if (w) track.style.setProperty('--w', `${w + 1}px`); // 0: not laid out yet
	}
	function measure() {
		const b = track?.querySelectorAll('button')[idx];
		if (!b) return;
		l = b.offsetLeft;
		r = track.clientWidth - b.offsetLeft - b.offsetWidth;
		t = b.offsetTop;
		u = track.clientHeight - b.offsetTop - b.offsetHeight;
	}
	function refit() {
		if (!track) return; // unmounted before the fonts arrived
		fit();
		measure();
	}
	$effect(() => {
		if (options.length) fit();
	});
	$effect(() => {
		dir = idx < prev ? 'back' : 'fwd';
		snap = prev < 0; // no previous marker to slide from
		prev = idx;
		measure();
	});
	onMount(() => {
		// ready only after the first measure is painted, so the thumb does not fly in
		const f = requestAnimationFrame(() => (ready = true));
		const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(refit);
		ro?.observe(track);
		// the fixed parts hide a late web font from the observer
		void document.fonts?.ready.then(refit);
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
		style:--t="{t}px"
		style:--b="{u}px"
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
		/* equal parts that wrap before a label would be cut */
		display: inline-flex;
		flex-wrap: wrap;
		max-width: 100%;
		box-sizing: border-box;
		gap: 2px;
		padding: 2px;
		background: var(--surface-2);
		border-radius: var(--radius);
		position: relative;
	}
	.thumb {
		position: absolute;
		top: var(--t);
		bottom: var(--b);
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
				right 160ms,
				top 160ms,
				bottom 160ms;
		}
		.thumb.ready.back {
			transition:
				left 160ms,
				right 160ms 80ms,
				top 160ms,
				bottom 160ms;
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
		justify-content: center;
		flex: 0 0 var(--w, auto);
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
