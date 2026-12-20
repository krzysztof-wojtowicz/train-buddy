<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		listActivities,
		listSports,
		loadText,
		type ActivitySummary,
		type Sport
	} from '#lib/api.js';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import { formatDistance, formatDuration, formatLocalStart } from '#lib/locale.js';

	const PAGE_SIZE = 50;

	let sports = $state<Sport[]>([]);
	let sport = $state(page.url.searchParams.get('sport') ?? '');
	let items = $state<ActivitySummary[]>([]);
	let hasMore = $state(true);
	let loaded = $state(false);
	let failed = $state(false);
	let sentinel = $state<HTMLElement>();
	let loading = false;

	const sportName = (key: string) => sports.find((s) => s.key === key)?.name ?? key;

	async function loadMore() {
		if (loading || !hasMore) return;
		loading = true;
		const forSport = sport;
		try {
			const p = await listActivities(items.length, PAGE_SIZE, forSport || null);
			if (forSport !== sport) return;
			const seen = new Set(items.map((i) => i.id));
			items = [...items, ...p.items.filter((i) => !seen.has(i.id))];
			hasMore = p.has_more;
			failed = false;
		} catch {
			failed = true;
		} finally {
			loading = false;
			loaded = true;
		}
	}

	function pickSport(key: string) {
		sport = key;
		items = [];
		hasMore = true;
		loaded = false;
		loading = false;
		const target = key
			? resolve(`/activities?sport=${encodeURIComponent(key)}`)
			: resolve('/activities');
		void goto(target, { replace: true, shallow: true });
		void loadMore();
	}

	onMount(() => {
		listSports().then(
			(s) => (sports = s),
			() => (failed = true)
		);
		void loadMore();
	});

	// Re-created after every page, so a sentinel that is still visible triggers the next load.
	$effect(() => {
		void items.length;
		const el = sentinel;
		if (!el) return;
		const io = new IntersectionObserver((entries) => {
			if (entries.some((e) => e.isIntersecting)) void untrack(loadMore);
		});
		io.observe(el);
		return () => io.disconnect();
	});
</script>

<h1>Activities</h1>
<label>
	Sport
	<select value={sport} onchange={(e) => pickSport(e.currentTarget.value)}>
		<option value="">All sports</option>
		{#each sports as s (s.key)}<option value={s.key}>{s.name}</option>{/each}
	</select>
</label>

{#if failed}<Message kind="error">Could not load activities</Message>{/if}

{#if loaded && items.length === 0 && !failed}
	<p>
		No activities yet. Check the sync status in <a href={resolve('/settings')}>Settings</a>.
	</p>
{/if}

<ul>
	{#each items as a (a.id)}
		<li>
			<a href={resolve('/activities/[id]', { id: a.id })}>
				<span class="when">{formatLocalStart(a.start_time, a.utc_offset_s)}</span>
				<span class="name">{a.name || sportName(a.sport_key)}</span>
				<span class="meta">
					{sportName(a.sport_key)}
					{#if a.distance_m}· <Num value={formatDistance(a.distance_m)} />{/if}
					{#if a.moving_time_s}· <Num value={formatDuration(a.moving_time_s)} />{/if}
					{#if a.load_method !== 'none'}· {loadText(a.load, a.load_method)}{/if}
				</span>
				{#if !a.has_feedback}<span class="badge">no feedback</span>{/if}
			</a>
		</li>
	{/each}
</ul>
{#if hasMore}<div bind:this={sentinel} class="sentinel" aria-hidden="true"></div>{/if}

<style>
	label {
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
		color: var(--muted);
	}
	select {
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
	}
	ul {
		list-style: none;
		padding: 0;
		margin: var(--space-3) 0 0;
	}
	li a {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0 var(--space-2);
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--border);
		color: var(--text);
		text-decoration: none;
	}
	.when,
	.meta {
		grid-column: 1;
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.name {
		grid-column: 1;
		font-weight: 600;
	}
	.badge {
		grid-column: 2;
		grid-row: 1 / span 3;
		align-self: center;
		color: var(--primary);
		font-size: var(--text-sm);
	}
	.sentinel {
		height: 1px;
	}
</style>
