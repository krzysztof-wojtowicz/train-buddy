<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { place } from './popover.js';

	const ITEMS = '[role=option], [data-item]';
	const PHONE = '(max-width: 767px), (max-height: 480px)';
	// One layer for every option list and popover (design D4): the browser's top layer.
	// Mounted while open: `{#if open}<Popover ...>`.
	let {
		trigger,
		title,
		keyboard = false,
		role,
		onclose,
		children
	}: {
		trigger: HTMLButtonElement;
		title: string; // shown on the phone sheet
		keyboard?: boolean; // opened by keyboard: focus goes to the selected option
		role?: 'dialog';
		onclose: (refocus: boolean) => void;
		children: Snippet;
	} = $props();

	let el: HTMLDivElement;

	const selected = () =>
		el.querySelector<HTMLElement>('[aria-selected=true]') ?? el.querySelector<HTMLElement>(ITEMS);

	function position() {
		if (matchMedia(PHONE).matches) {
			el.removeAttribute('style'); // the sheet is placed by CSS
			return;
		}
		const t = trigger.getBoundingClientRect();
		const scrolled = el.scrollTop;
		el.style.minWidth = `${t.width}px`;
		el.style.maxHeight = ''; // measure the natural height
		// the visible window: excludes a scrollbar and follows a zoomed or sideways-scrolled page
		const vv = window.visualViewport;
		const p = place(t, el.getBoundingClientRect(), {
			left: vv?.offsetLeft ?? 0,
			width: vv?.width || document.documentElement.clientWidth || innerWidth,
			height: innerHeight
		});
		el.style.left = `${p.left}px`;
		el.style.top = p.above ? '' : `${p.top}px`;
		el.style.bottom = p.above ? `${p.bottom}px` : '';
		el.style.maxHeight = `${p.maxHeight}px`;
		el.scrollTop = scrolled;
	}

	function key(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			onclose(true);
		} else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			const items = [...el.querySelectorAll<HTMLElement>(ITEMS)];
			if (!items.length) return;
			const i = items.indexOf(e.target as HTMLElement);
			const next = i + (e.key === 'ArrowDown' ? 1 : -1);
			(i < 0 ? selected() : items[Math.max(0, Math.min(next, items.length - 1))])?.focus();
		} else return;
		e.preventDefault();
		e.stopPropagation(); // a parent dialog must not close too
	}

	onMount(() => {
		const invoker = trigger;
		// an invoker's press is not light dismiss, so the trigger's own click can close
		invoker.popoverTargetElement = el;
		invoker.popoverTargetAction = 'show';
		el.showPopover();
		position();
		const first = keyboard ? selected() : null;
		if (first) first.focus();
		else el.focus({ preventScroll: true }); // no option or field: no keyboard pops up

		// the list is fixed at the trigger's spot, so a scroll outside it would leave it adrift
		const drift = (e: Event) => {
			const phone = matchMedia(PHONE).matches;
			if (!phone && !el.contains(e.target as Node)) onclose(false);
		};
		const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(position) : undefined;
		ro?.observe(el);
		invoker.addEventListener('keydown', key);
		document.addEventListener('scroll', drift, true);
		addEventListener('resize', position);
		return () => {
			invoker.removeEventListener('keydown', key);
			document.removeEventListener('scroll', drift, true);
			removeEventListener('resize', position);
			ro?.disconnect();
		};
	});
</script>

<div
	bind:this={el}
	class="sheet"
	popover="auto"
	tabindex="-1"
	{role}
	aria-label={role ? title : undefined}
	onkeydown={key}
	ontoggle={(e) => e.newState === 'closed' && onclose(false)}
	onfocusout={(e) => {
		const to = e.relatedTarget as Node | null;
		// Safari focuses no pressed button but its focusable ancestor (the dialog): not a way out
		if (to && !el.contains(to) && !trigger.contains(to) && to !== trigger.closest('[tabindex]'))
			onclose(false);
	}}
>
	<div class="title" aria-hidden="true">{title}</div>
	{@render children()}
</div>

<style>
	/* no `display` here: it would show a closed popover */
	.sheet {
		position: fixed;
		inset: auto;
		margin: 0;
		box-sizing: border-box;
		max-width: min(20rem, calc(100vw - 2 * var(--space-2)));
		overflow: auto;
		overscroll-behavior: contain;
		padding: var(--space-1);
		background: var(--surface-2);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		font-weight: 400;
		text-align: left;
		white-space: normal;
	}
	.sheet:focus {
		outline: none;
	}
	.title {
		display: none;
	}
	@media (max-width: 767px), (max-height: 480px) {
		.sheet {
			inset: auto 0 0;
			width: 100%;
			max-width: none;
			max-height: 70dvh;
			padding: 0 max(var(--space-2), env(safe-area-inset-right))
				calc(var(--space-2) + env(safe-area-inset-bottom))
				max(var(--space-2), env(safe-area-inset-left));
			border-width: 1px 0 0;
			border-radius: var(--radius-lg) var(--radius-lg) 0 0;
		}
		.sheet::backdrop {
			background: rgb(0 0 0 / 0.5);
		}
		.title {
			display: block;
			position: sticky;
			top: 0;
			z-index: 1;
			padding: var(--space-3) var(--space-2) var(--space-2);
			background: var(--surface-2);
			font-weight: 600;
		}
		.sheet :global([role='option']),
		.sheet :global(button) {
			min-height: 44px;
		}
		.sheet :global([role='option']) {
			display: flex;
			align-items: center;
		}
	}
	@media (max-height: 480px) {
		.sheet {
			max-height: 85dvh;
		}
	}
</style>
