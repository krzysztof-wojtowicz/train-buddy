<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Card from '#lib/ui/Card.svelte';
	import Icon from '#lib/ui/Icon.svelte';

	const links = [
		{ href: '/', label: 'Dashboard', icon: 'dashboard' },
		{ href: '/planner', label: 'Planner', icon: 'planner' },
		{ href: '/activities', label: 'Activities', icon: 'activities' },
		{ href: '/stats', label: 'Stats', icon: 'stats' },
		{ href: '/health', label: 'Health', icon: 'health' },
		{ href: '/settings', label: 'Settings', icon: 'settings' }
	] as const;
	const MAIN = 3; // the rest sit behind Menu on a phone
	// Today belongs to the Dashboard.
	const active = (href: string) =>
		href === '/' ? ['/', '/today'].includes(page.url.pathname) : page.url.pathname.startsWith(href);

	const media = typeof matchMedia === 'function' ? matchMedia('(max-width: 767px)') : null;
	let phone = $state(media?.matches ?? false);
	let open = $state(false);
	let box: HTMLElement;
	let menu: HTMLButtonElement;

	const current = $derived(links.findIndex((x) => active(x.href)));
	const onMenu = $derived(phone && current >= MAIN);
	const idx = $derived(onMenu ? MAIN : current); // marker position, for its direction

	// the sliding marker, as in ui/Segmented
	let l = $state(0);
	let t = $state(0);
	let r = $state(0);
	let b = $state(0);
	let ready = $state(false);
	let dir = $state<'fwd' | 'back'>('fwd');
	let snap = $state(false);
	let prev = -1;

	function measure() {
		const el = onMenu ? menu : box.querySelectorAll('a')[current];
		if (!el) return;
		l = el.offsetLeft;
		t = el.offsetTop;
		r = box.clientWidth - el.offsetLeft - el.offsetWidth; // not `l`: the effect must not read it
		b = box.clientHeight - el.offsetTop - el.offsetHeight;
	}
	$effect(() => {
		dir = idx < prev ? 'back' : 'fwd';
		snap = prev < 0; // no previous marker to slide from
		prev = idx;
		measure();
	});
	onMount(() => {
		const change = () => (phone = media!.matches);
		media?.addEventListener('change', change);
		const f = requestAnimationFrame(() => (ready = true));
		const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
		ro?.observe(box);
		return () => {
			media?.removeEventListener('change', change);
			cancelAnimationFrame(f);
			ro?.disconnect();
		};
	});

	$effect(() => {
		void page.url.href; // any navigation, browser Back included
		open = false;
	});

	async function toggle(e: MouseEvent) {
		open = !open;
		if (!open || e.detail) return; // detail is 0 for a keyboard activation
		await tick(); // the row is inert until then
		box.querySelector<HTMLElement>('.more a')?.focus({ preventScroll: true });
	}
	function onkeydown(e: KeyboardEvent) {
		if (!open || e.key !== 'Escape') return;
		open = false;
		menu.focus();
	}
	function onpointerdown(e: PointerEvent) {
		if (open && !box.parentElement!.contains(e.target as Node)) open = false;
	}
</script>

<svelte:window {onkeydown} {onpointerdown} />

{#snippet item({ href, label, icon }: (typeof links)[number])}
	<a
		href={resolve(href)}
		class:settings={icon === 'settings'}
		aria-current={active(href) ? 'page' : undefined}
		aria-label={label}
		title={label}
		onclick={() => (open = false)}
	>
		<Icon name={icon} size={22} />
	</a>
{/snippet}

<Card tag="nav" class="nav" aria-label="Main">
	<div class="box" bind:this={box}>
		<span
			class="thumb {dir}"
			class:ready={ready && !snap}
			class:off={idx < 0}
			style:--l="{l}px"
			style:--t="{t}px"
			style:--r="{r}px"
			style:--b="{b}px"
		></span>
		{#each links.slice(0, MAIN) as link (link.href)}{@render item(link)}{/each}
		<div class="more" class:open id="nav-more" inert={phone && !open}>
			<div class="more-row">
				{#each links.slice(MAIN) as link (link.href)}{@render item(link)}{/each}
			</div>
		</div>
		<button
			type="button"
			class="menu"
			class:on={onMenu}
			aria-label={onMenu ? `Menu, ${links[current].label}` : 'Menu'}
			title="Menu"
			aria-expanded={open}
			aria-controls="nav-more"
			bind:this={menu}
			onclick={toggle}
		>
			<Icon name={onMenu ? links[current].icon : 'menu'} size={22} />
		</button>
	</div>
</Card>

<style>
	:global(nav.card.nav) {
		position: fixed;
		z-index: 20; /* above popovers (10) and positioned chart elements */
		padding: var(--space-1);
	}
	.box {
		position: relative;
	}
	a,
	button {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: 2.75rem;
		height: 2.75rem;
		padding: 0;
		border: 0;
		background: transparent;
		border-radius: var(--radius);
		color: var(--muted);
		cursor: pointer;
	}
	a:focus-visible,
	button:focus-visible {
		outline-offset: -2px; /* the closed menu row clips outlines */
	}
	a[aria-current='page'],
	button.on {
		color: var(--primary);
	}
	.thumb {
		position: absolute;
		left: var(--l);
		right: var(--r);
		bottom: var(--b);
		background: var(--surface-2);
		border-radius: var(--radius);
	}
	.thumb.off {
		opacity: 0;
	}

	@media (max-width: 767px) {
		:global(nav.card.nav) {
			left: 0;
			right: 0;
			bottom: 0;
			border-width: 1px 0 0;
			border-radius: 0;
			/* the home indicator needs less room than iOS reserves */
			padding: var(--space-1) max(var(--space-1), env(safe-area-inset-right))
				max(0px, env(safe-area-inset-bottom) - 0.75rem);
			background: var(--surface); /* content scrolls under it */
		}
		.box {
			display: grid;
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		/* on a phone the marker stays in the bottom row, so a growing card cannot move it */
		.thumb {
			height: 2.75rem;
		}
		.box > a,
		.menu {
			grid-row: 2;
		}
		.more {
			display: grid;
			grid-column: 1 / -1;
			grid-row: 1;
			grid-template-rows: 0fr;
		}
		.more.open {
			grid-template-rows: 1fr;
		}
		.more-row {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			min-height: 0;
			overflow: hidden;
		}
		.more:not(.open) a {
			opacity: 0;
		}
	}

	@media (min-width: 768px) {
		:global(nav.card.nav) {
			display: flex;
			flex-direction: column;
			top: calc(var(--space-2) + env(safe-area-inset-top));
			bottom: calc(var(--space-2) + env(safe-area-inset-bottom));
			left: calc(var(--space-2) + env(safe-area-inset-left));
			width: var(--nav-width);
		}
		.box {
			flex: 1;
			display: flex;
			flex-direction: column;
			gap: var(--space-1);
		}
		.thumb {
			top: var(--t);
		}
		.more,
		.more-row {
			display: contents;
		}
		a.settings {
			margin-top: auto;
		}
		.menu {
			display: none;
		}
	}

	/* the edge in the direction of travel moves first, the trailing edge follows */
	@media (prefers-reduced-motion: no-preference) {
		.thumb.ready.fwd {
			transition:
				left 160ms 80ms,
				top 160ms 80ms,
				right 160ms,
				bottom 160ms;
		}
		.thumb.ready.back {
			transition:
				left 160ms,
				top 160ms,
				right 160ms 80ms,
				bottom 160ms 80ms;
		}
		.more {
			transition: grid-template-rows 250ms;
		}
		.more a {
			transition: opacity 150ms;
		}
	}
</style>
