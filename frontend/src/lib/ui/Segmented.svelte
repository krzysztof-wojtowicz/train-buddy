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

	// One row of equal parts; if that is too wide, less padding; if still, equal rows (3 + 2 is centred).
	// Set on the element, not as state: each try is measured at once.
	function fit() {
		const parts = [...track.querySelectorAll('button')];
		const last = parts.at(-1);
		if (!last || !track.clientWidth) return; // not laid out yet
		track.dataset.fit = 'row';
		// 1 of the 2 px of padding: the other is for rounding
		const wide = () => last.offsetLeft + last.offsetWidth + 1 > track.clientWidth;
		if (!wide()) return;
		track.dataset.fit = 'tight';
		if (!wide()) return;
		track.dataset.fit = 'rows';
		for (let rows = 2; rows <= parts.length; rows++) {
			track.style.setProperty('--per-row', String(Math.ceil(parts.length / rows)));
			if (parts.every((p) => p.scrollWidth <= p.clientWidth)) return;
		}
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
		void options.map((o) => o.label);
		fit();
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
		// a wider web font may arrive without a new track size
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
	/* The grid, not a flex basis, makes the parts equal: Safari leaves a flex basis out of the
	   width of an inline box, so every toggle wrapped there. */
	.track {
		display: inline-grid;
		grid-auto-flow: column;
		grid-auto-columns: 1fr; /* never narrower than the label */
		min-width: 0;
		max-width: 100%;
		box-sizing: border-box;
		gap: 2px;
		padding: 2px;
		background: var(--surface-2);
		border-radius: var(--radius);
		position: relative;
	}
	/* full width, so a container that grows again is noticed */
	.track:global([data-fit='tight']),
	.track:global([data-fit='rows']) {
		width: 100%;
	}
	.track:global([data-fit='rows']) {
		display: inline-flex;
		flex-wrap: wrap;
		justify-content: center;
	}
	.track:global(:is([data-fit='tight'], [data-fit='rows'])) button {
		padding-inline: 4px;
	}
	.track:global([data-fit='rows']) button {
		/* 0.1px: rounding must not push the last part of a row down */
		flex: 0 0 calc((100% - (var(--per-row) - 1) * 2px) / var(--per-row) - 0.1px);
		min-width: 0;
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
		white-space: nowrap;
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
