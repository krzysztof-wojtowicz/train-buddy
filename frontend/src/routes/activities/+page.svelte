<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		listActivities,
		listSports,
		type ActivityFilter,
		type ActivitySummary,
		type Sport
	} from '#lib/api.js';
	import { familyOf } from '#lib/form.js';
	import ActivityTile from '#lib/ui/ActivityTile.svelte';
	import Button from '#lib/ui/Button.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Message from '#lib/ui/Message.svelte';
	import TileSkeleton from '#lib/ui/TileSkeleton.svelte';
	import SportPicker from '#lib/ui/SportPicker.svelte';

	const PAGE_SIZE = 50;
	const params = page.url.searchParams;

	let sports = $state<Sport[]>([]);
	let q = $state(params.get('q') ?? '');
	let qInput = $state(untrack(() => q));
	let from = $state(params.get('from') ?? '');
	let to = $state(params.get('to') ?? '');
	let choice = $state<{ kind: 'sport' | 'family'; key: string } | null>(
		params.get('sport')
			? { kind: 'sport', key: params.get('sport')! }
			: params.get('family')
				? { kind: 'family', key: params.get('family')! }
				: null
	);
	let items = $state<ActivitySummary[]>([]);
	let hasMore = $state(true);
	let loaded = $state(false);
	let failed = $state(false);
	let sentinel = $state<HTMLElement>();
	let loading = $state(false);
	let reloading = $state(false); // a new filter's first page is on its way
	let timer: ReturnType<typeof setTimeout>;

	const filter = $derived<ActivityFilter>({
		q: q.trim(),
		from,
		to,
		...(choice ? { [choice.kind]: choice.key } : {})
	});
	const filtered = $derived(Object.values(filter).some(Boolean));
	let active = 0; // generation of the current filter; bumped on every real change
	let activeKey = '';
	// shallow navigation leaves page.url stale, so remember what we wrote ourselves
	let written = params.toString();

	function onSearch() {
		clearTimeout(timer);
		timer = setTimeout(() => (q = qInput), 250);
	}
	function clearFilters() {
		clearTimeout(timer);
		qInput = q = from = to = '';
		choice = null;
	}

	// `fresh` loads page one of a new filter and swaps it in at once, leaving the old list on screen until then.
	async function loadMore(fresh = false) {
		if (!fresh && (loading || !hasMore)) return;
		loading = true;
		reloading = fresh;
		const key = active;
		try {
			const p = await listActivities(fresh ? 0 : items.length, PAGE_SIZE, filter);
			if (key !== active) return; // a newer filter took over
			const seen = new Set(fresh ? [] : items.map((i) => i.id));
			items = [...(fresh ? [] : items), ...p.items.filter((i) => !seen.has(i.id))];
			hasMore = p.has_more;
			failed = false;
		} catch {
			if (key === active) failed = true;
		} finally {
			if (key === active) {
				loading = reloading = false;
				loaded = true;
			}
		}
	}

	// A filter change resets the list; the key guards responses of the previous filter.
	$effect(() => {
		const key = JSON.stringify(filter);
		untrack(() => {
			if (key === activeKey) return;
			activeKey = key;
			active++;
			hasMore = true;
			const qs = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
			if (qs.toString() !== written) {
				written = qs.toString();
				void goto(qs.size ? resolve(`/activities?${qs}`) : resolve('/activities'), {
					replace: true,
					shallow: true
				});
			}
			void loadMore(true);
		});
	});

	$effect(() => {
		listSports().then(
			(s) => (sports = s),
			() => (failed = true)
		);
		return () => clearTimeout(timer);
	});

	// Re-created after every page, so a sentinel that is still visible triggers the next load.
	$effect(() => {
		void items;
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
<div class="filters">
	<input
		type="search"
		placeholder="Search by name"
		aria-label="Search by name"
		bind:value={qInput}
		oninput={onSearch}
	/>
	<div class="pickers">
		<DateRangePicker bind:from bind:to />
		<SportPicker {sports} bind:value={choice} families all />
	</div>
</div>

{#if failed}<Message kind="error">Could not load activities</Message>{/if}

{#if loaded && items.length === 0 && !failed}
	{#if filtered}
		<p>No activity matches the filters.</p>
		<Button variant="ghost" onclick={clearFilters}>Clear filters</Button>
	{:else}
		<p>
			No activities yet. Check the sync status in <a href={resolve('/settings')}>Settings</a>.
		</p>
	{/if}
{/if}

<ul aria-busy={reloading}>
	{#each items as a (a.id)}
		<li><ActivityTile activity={a} family={familyOf(a.sport_key, sports)} /></li>
	{/each}
	{#if loading && !failed && !(reloading && (items.length || loaded))}
		{#each { length: items.length ? 3 : 6 }, i (i)}<li><TileSkeleton /></li>{/each}
	{/if}
</ul>
{#if hasMore}<div bind:this={sentinel} class="sentinel" aria-hidden="true"></div>{/if}

<style>
	/* Container query, not viewport: it also holds when the sidebar narrows the page. Below 40rem
	   the search and the pickers row each take the full width, so they are always equal. */
	.filters {
		container-type: inline-size;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		align-items: center;
	}
	input {
		flex: 1 1 100%;
		height: 32px;
		padding: 0 var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
	}
	.pickers {
		display: flex;
		gap: var(--space-2);
		flex: 1 1 100%;
	}
	.pickers :global(.picker) {
		flex: 1;
	}
	.pickers :global(.trigger) {
		width: 100%;
		min-width: 0;
	}
	@container (min-width: 40rem) {
		input {
			flex: 1 1 10rem;
			max-width: 20rem;
		}
		.pickers {
			flex: 0 0 auto;
		}
		.pickers :global(.picker) {
			flex: none;
		}
		.pickers :global(.trigger) {
			width: auto;
			min-width: 14rem;
		}
	}
	ul {
		list-style: none;
		display: grid;
		gap: var(--space-2);
		padding: 0;
		margin: var(--space-3) 0 0;
	}
	.sentinel {
		height: 1px;
	}
</style>
