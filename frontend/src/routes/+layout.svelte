<script lang="ts">
	import { onNavigate } from '$app/navigation';
	import '@fontsource-variable/space-grotesk';
	import '@fontsource-variable/jetbrains-mono';
	import '#lib/tokens.css';
	import favicon from '#lib/assets/favicon.svg';
	import Offline from '#lib/Offline.svelte';
	import Nav from '#lib/Nav.svelte';
	import { ms } from '#lib/motion.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let transition: ViewTransition;
	$effect(() => {
		if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js');
	});

	// page crossfade (design D3); ms() is 0 under reduced motion
	onNavigate(({ from, to, complete }) => {
		if (!document.startViewTransition || !ms() || from?.url.pathname === to?.url.pathname) return;
		const root = document.documentElement.classList;
		root.add('paging');
		return new Promise<void>((resolve) => {
			const mine = (transition = document.startViewTransition(async () => {
				resolve();
				await complete;
			}));
			// a newer navigation skips this one and still needs the class
			const done = () => mine === transition && root.remove('paging');
			void mine.finished.then(done, done);
		});
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="apple-touch-icon" href="/icon-192.png" />
	<!-- with cookies: the login refuses it otherwise -->
	<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials" />
	<meta name="theme-color" content="#0c0a0a" />
	<title>runtime</title>
</svelte:head>

<Offline />
<Nav />
<main>{@render children()}</main>

<style>
	main {
		padding: calc(var(--space-3) + env(safe-area-inset-top))
			calc(var(--space-3) + env(safe-area-inset-right)) calc(var(--bar-height) + var(--space-4));
	}
	@media (min-width: 768px) {
		main {
			margin-left: calc(var(--nav-width) + var(--space-2) + env(safe-area-inset-left));
			padding: calc(var(--space-3) + env(safe-area-inset-top))
				calc(var(--space-3) + env(safe-area-inset-right))
				calc(var(--space-3) + env(safe-area-inset-bottom)) var(--space-3);
		}
	}
</style>
