<script lang="ts">
	import '@fontsource-variable/space-grotesk';
	import '@fontsource-variable/jetbrains-mono';
	import '#lib/tokens.css';
	import favicon from '#lib/assets/favicon.svg';
	import Offline from '#lib/Offline.svelte';
	import Nav from '#lib/Nav.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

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
<Nav />
<main>{@render children()}</main>

<style>
	main {
		padding: var(--space-3) calc(var(--space-3) + env(safe-area-inset-right))
			calc(var(--bar-height) + var(--space-2) + env(safe-area-inset-bottom) + var(--space-4));
	}
	@media (min-width: 768px) {
		main {
			margin-left: calc(var(--nav-width) + var(--space-2) + env(safe-area-inset-left));
			padding: var(--space-3) calc(var(--space-3) + env(safe-area-inset-right)) var(--space-3)
				var(--space-3);
		}
	}
</style>
