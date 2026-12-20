<script lang="ts">
	import '@fontsource-variable/space-grotesk';
	import '@fontsource-variable/jetbrains-mono';
	import '#lib/tokens.css';
	import favicon from '#lib/assets/favicon.svg';
	import Offline from '#lib/Offline.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const links = [
		{ href: '/', label: 'Dashboard' },
		{ href: '/activities', label: 'Activities' },
		{ href: '/planner', label: 'Planner' },
		{ href: '/settings', label: 'Settings' }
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
	{#each links as { href, label } (href)}
		<a href={resolve(href)} aria-current={active(href) ? 'page' : undefined}>{label}</a>
	{/each}
</nav>
<main>{@render children()}</main>

<style>
	nav {
		display: flex;
		position: fixed;
		inset: auto 0 0 0;
		height: var(--bar-height);
		background: var(--surface);
		border-top: 1px solid var(--border);
	}
	nav a {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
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
		nav a {
			flex: none;
			justify-content: flex-start;
			padding: var(--space-2) var(--space-3);
			border-radius: var(--radius);
			font-size: var(--text-md);
		}
		nav a[aria-current='page'] {
			background: var(--bg);
		}
		main {
			margin-left: var(--nav-width);
			padding: var(--space-4);
		}
	}
</style>
