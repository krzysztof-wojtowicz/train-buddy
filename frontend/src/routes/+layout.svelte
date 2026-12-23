<script lang="ts">
	import '@fontsource-variable/space-grotesk';
	import '@fontsource-variable/jetbrains-mono';
	import '#lib/tokens.css';
	import favicon from '#lib/assets/favicon.svg';
	import Offline from '#lib/Offline.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const links = [
		{ href: '/', label: 'Dashboard', icon: 'dashboard' },
		{ href: '/planner', label: 'Planner', icon: 'planner' },
		{ href: '/activities', label: 'Activities', icon: 'activities' },
		{ href: '/stats', label: 'Stats', icon: 'stats' },
		{ href: '/health', label: 'Health', icon: 'health' }
	] as const;
	const active = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);

	$effect(() => {
		if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="manifest" href="/manifest.webmanifest" />
	<meta name="theme-color" content="#0c0a0a" />
	<title>train-buddy</title>
</svelte:head>

<Offline />
<nav aria-label="Main">
	<span class="wordmark">train<span>_</span>buddy</span>
	{#each links as { href, label, icon } (href)}
		<a href={resolve(href)} aria-current={active(href) ? 'page' : undefined}>
			<Icon name={icon} />{label}
		</a>
	{/each}
</nav>
<main>{@render children()}</main>

<style>
	nav {
		display: flex;
		position: fixed;
		inset: auto 0 0 0;
		z-index: 20; /* above popovers (10) and positioned chart elements */
		height: var(--bar-height);
		background: var(--surface);
		border-top: 1px solid var(--border);
	}
	.wordmark {
		display: none;
	}
	nav a {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		color: var(--muted);
		text-decoration: none;
		font-size: var(--text-sm);
	}
	nav a[aria-current='page'] {
		color: var(--primary);
		font-weight: 600;
	}
	main {
		padding: var(--space-3) var(--space-3) calc(var(--bar-height) + var(--space-3));
	}
	@media (min-width: 768px) {
		nav {
			inset: 0 auto 0 0;
			width: var(--nav-width);
			height: auto;
			flex-direction: column;
			padding: var(--space-3);
			gap: var(--space-1);
			border-top: 0;
			border-right: 1px solid var(--border);
		}
		.wordmark {
			display: block;
			padding: var(--space-2) var(--space-3) var(--space-3);
			font-weight: 600;
			font-size: var(--text-lg);
		}
		.wordmark span {
			color: var(--primary);
		}
		nav a {
			flex: none;
			flex-direction: row;
			gap: var(--space-2);
			justify-content: flex-start;
			padding: var(--space-2) var(--space-3);
			border-radius: var(--radius);
			font-size: var(--text-md);
		}
		nav a[aria-current='page'] {
			background: var(--surface-2);
			color: var(--text);
		}
		nav a[aria-current='page'] :global(svg) {
			color: var(--primary);
		}
		main {
			margin-left: var(--nav-width);
			padding: var(--space-4);
		}
	}
</style>
