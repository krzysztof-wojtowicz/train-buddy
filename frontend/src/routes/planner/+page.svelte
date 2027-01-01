<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, tick, untrack } from 'svelte';
	import {
		getAthleteProfile,
		getPlanWeek,
		getSeasonSummary,
		getSyncStatus,
		listPlanWeeks,
		listSeasonEvents,
		listSports,
		pushWeek,
		updateWorkout,
		type PlanWeek,
		type PushResult,
		type SeasonEvent,
		type SeasonSummary as Summary,
		type Sport,
		type WeekWorkout
	} from '#lib/api.js';
	import { addDays, isoDate, mondayOf } from '#lib/locale.js';
	import EventDialog from '#lib/EventDialog.svelte';
	import EventLane from '#lib/EventLane.svelte';
	import PlannedTile from '#lib/PlannedTile.svelte';
	import SummaryBar from '#lib/SummaryBar.svelte';
	import WeekRow, { placeholder } from '#lib/WeekRow.svelte';
	import { keepInPlace } from '#lib/anchor.js';
	import { onReturn } from '#lib/on-return.js';
	import { trackPointer } from '#lib/pointer-drag.js';
	import Button from '#lib/ui/Button.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import Message from '#lib/ui/Message.svelte';
	import WorkoutForm from '#lib/WorkoutForm.svelte';

	const now = new Date();
	const today = isoDate(now);
	const thisWeek = mondayOf(now);
	const FIRST = 6; // weeks loaded at the start, the active one first
	const MORE = 4; // weeks added by one scroll or "Load earlier weeks"
	const BATCH = 12; // the API's largest range

	// The URL names the active week; anything else means the current week.
	const fromUrl = () => {
		const w = page.url.searchParams.get('week');
		return w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : thisWeek;
	};

	let active = $state(fromUrl());
	let oldest = $state('2000-01-01'); // the week picker starts at the birth date when there is one
	let weeks = $state<PlanWeek[]>([]);
	let events = $state<SeasonEvent[]>([]);
	let summary = $state<Summary | null>(); // undefined while loading, null on failure
	let eventForm = $state<{
		event: SeasonEvent | null;
		range: { from: string; to: string };
	}>();
	let sports = $state<Sport[]>([]);
	let configured = $state(true);
	let failed = $state('');
	let weeksFailed = $state(false); // the first load: no weeks will replace the placeholders
	let form = $state<{ workout: WeekWorkout | null; date: string }>();
	let loading = false;
	let busy = $state<'earlier' | 'later' | null>(null); // which end is loading
	let sentinel = $state<HTMLElement>();
	let list = $state<HTMLElement>();
	// Pointer drag of a planned tile (design D10); `live` turns on after a few pixels so a click still opens it.
	type Drag = {
		id: number;
		from: string;
		fi: number;
		sx: number;
		sy: number;
		x: number;
		y: number;
		ox: number;
		oy: number;
		w: number;
		h: number;
		live: boolean;
		over: { date: string; index: number } | null;
	};
	let drag = $state<Drag | null>(null);
	let swallow = false;
	let pushing = $state(false);
	let pushError = $state('');
	let moveError = $state(''); // its own state: a later refresh clears `failed`
	let pushFailed = $state<PushResult['failed']>([]);

	// Replace loaded weeks in place by their Monday.
	const put = (ds: PlanWeek[]) =>
		(weeks = weeks.map((w) => ds.find((d) => d.week_start === w.week_start) ?? w));
	const family = (key: string) => sports.find((s) => s.key === key)?.family ?? 'other';
	const current = $derived(weeks.find((w) => w.week_start === active));

	let evSeq = 0;
	async function loadEvents() {
		if (!weeks.length) return;
		const mine = ++evSeq;
		try {
			const e = await listSeasonEvents(weeks[0].week_start, addDays(weeks.at(-1)!.week_start, 6));
			if (mine === evSeq) events = e;
		} catch {
			failed = 'Could not load events';
		}
	}
	async function loadSummary() {
		try {
			summary = await getSeasonSummary(today);
		} catch {
			failed = 'Could not load the season summary';
			summary ??= null;
		}
	}

	let listSeq = 0; // a list asked for before a jump to another week is dropped
	async function init() {
		const mine = ++listSeq;
		loading = false; // of the former list: its answer is dropped, and this list may load on
		busy = null;
		failed = ''; // before the await: a failure of another load stays reported
		weeksFailed = false;
		try {
			const got = await listPlanWeeks(active, FIRST, today);
			if (mine !== listSeq) return;
			weeks = got;
			await loadEvents();
		} catch {
			if (mine !== listSeq) return;
			failed = 'Could not load the week';
			weeksFailed = true;
		}
	}
	onMount(() => {
		void init();
		void loadSummary();
		listSports().then(
			(s) => (sports = s),
			() => (failed = 'Could not load sports')
		);
		getAthleteProfile().then(
			(p) => (oldest = p.birth_date ?? oldest),
			() => {}
		);
		getSyncStatus().then(
			(s) => (configured = s.configured),
			() => {}
		);
		return onReturn(() => (stale = true));
	});
	// A return to the window reads the loaded weeks again; a dialog, a drag or the save of a
	// drop holds it back (design D12).
	let stale = $state(false);
	let dropping = $state(0);
	$effect(() => {
		if (!stale || form || eventForm || drag || dropping) return;
		stale = false;
		untrack(() => {
			if (weeks.length) void refresh(weeks[0].week_start);
		});
	});
	// shortcut: a ?week= outside the loaded weeks restarts the list; weeks load only from the URL week on.
	$effect(() => {
		const w = fromUrl();
		untrack(() => {
			active = w;
			if (weeks.length && !weeks.some((x) => x.week_start === w)) void init();
		});
	});

	async function more(earlier: boolean) {
		if (loading || !weeks.length) return;
		loading = true;
		const first = list?.querySelector('[data-week]');
		const top = first?.getBoundingClientRect().top ?? 0;
		const mine = listSeq;
		busy = earlier ? 'earlier' : 'later';
		try {
			const from = earlier
				? addDays(weeks[0].week_start, -7 * MORE)
				: addDays(weeks.at(-1)!.week_start, 7);
			const asked = writes;
			const got = await listPlanWeeks(from, MORE, today);
			if (mine !== listSeq) return;
			weeks = earlier ? [...got, ...weeks] : [...weeks, ...got];
			if (asked !== writes) stale = true; // appended with the projection from before the write
			if (earlier && first) {
				await tick();
				window.scrollBy(0, first.getBoundingClientRect().top - top); // the list has overflow-anchor: none
			}
			void loadEvents();
		} catch {
			if (mine === listSeq) failed = 'Could not load more weeks';
		} finally {
			if (mine === listSeq) {
				busy = null;
				loading = false;
			}
		}
	}
	// A new observer per list length: it reports again while the sentinel is still near the viewport.
	$effect(() => {
		void weeks.length;
		if (!sentinel || typeof IntersectionObserver === 'undefined') return;
		const io = new IntersectionObserver(
			(es) => es.some((e) => e.isIntersecting) && void more(false),
			{ rootMargin: '600px' }
		);
		io.observe(sentinel);
		return () => io.disconnect();
	});

	function setActive(monday: string) {
		active = monday;
		pushFailed = [];
		pushError = '';
		// reset: false is this SvelteKit's noScroll + keepFocus
		void goto(resolve(`/planner?week=${monday}`), { replaceState: true, reset: false });
	}
	// The picked week starts the list, wherever it was before.
	function jump(monday: string) {
		if (weeks[0]?.week_start === monday && monday === active) return;
		weeks = [];
		setActive(monday);
		void init();
	}
	function activate(monday: string) {
		if (monday === active) return;
		const header = document.querySelector(`[data-week="${monday}"] .toggle`);
		const change = async () => {
			setActive(monday);
			await tick();
		};
		void (header ? keepInPlace(header, change) : change());
	}

	// A read asked before a write may hold the state from before it: it is dropped, and the
	// loaded weeks are read again.
	let writes = 0;
	let reading = 0;
	function wrote() {
		writes++;
		if (reading) stale = true;
	}

	// An edit moves the active week and the projection of every later week.
	// `from` is the earliest Monday the edit can touch (the active week, or an earlier week's workout).
	async function refresh(from = active) {
		const a = from < active ? from : active;
		const asked = writes;
		reading++;
		try {
			const first = await getPlanWeek(a, today);
			if (asked !== writes) return;
			put([first]);
			const later = weeks.map((w) => w.week_start).filter((m) => m > a);
			for (let i = 0; i < later.length; i += BATCH) {
				const got = await listPlanWeeks(later[i], Math.min(BATCH, later.length - i), today);
				if (asked !== writes) return;
				put(got);
			}
			failed = '';
		} catch {
			if (asked === writes) failed = 'Could not load the week';
		} finally {
			reading--;
		}
		void loadEvents();
		void loadSummary();
	}
	function eventSaved() {
		eventForm = undefined;
		void loadEvents();
		void loadSummary();
	}
	function openEvent(what: { from: string; to: string } | SeasonEvent) {
		eventForm =
			'id' in what
				? { event: what, range: { from: what.start_date, to: what.end_date } }
				: { event: null, range: what };
	}

	let dropSeq = 0;
	async function drop(id: number, date: string, position: number) {
		const before = current;
		const w = before?.days.flatMap((d) => d.workouts).find((x) => x.id === id);
		if (!before || !w || date < today || w.date < today) return;
		if (w.date === date && before.days.find((d) => d.date === date)?.workouts[position]?.id === id)
			return;
		const mine = ++dropSeq;
		wrote();
		moveError = '';
		// Optimistic: place the tile at once so it never shows in its old spot while saving.
		put([
			{
				...before,
				days: before.days.map((d) => {
					const rest = d.workouts.filter((x) => x.id !== id);
					if (d.date === date) rest.splice(position, 0, { ...w, date });
					return { ...d, workouts: rest };
				})
			}
		]);
		dropping++;
		try {
			await updateWorkout(
				w.id,
				{ date, sport_key: w.sport_key, name: w.name, note: w.note, steps: w.steps },
				today,
				position
			);
			if (mine === dropSeq) await refresh();
		} catch {
			// A newer drop owns the view now; restoring would clobber it.
			if (mine === dropSeq) put([before]);
			moveError = 'Could not move the workout';
		} finally {
			dropping--;
		}
	}

	function grab(ev: PointerEvent, w: WeekWorkout, fi: number) {
		if (ev.button || w.date < today) return;
		const r = (ev.currentTarget as HTMLElement).closest('[data-tile]')!.getBoundingClientRect();
		drag = {
			id: w.id,
			from: w.date,
			fi,
			sx: ev.clientX,
			sy: ev.clientY,
			x: ev.clientX,
			y: ev.clientY,
			ox: ev.clientX - r.left,
			oy: ev.clientY - r.top,
			w: r.width,
			h: r.height,
			live: false,
			over: null
		};
	}

	// The day under the pointer in the active week, from today on, and the slot among its other tiles.
	function overAt(d: Drag) {
		for (const el of list!.querySelectorAll<HTMLElement>('.row.active section.day')) {
			const r = el.getBoundingClientRect();
			if (d.x < r.left || d.x > r.right || d.y < r.top || d.y > r.bottom) continue;
			const date = el.dataset.date!;
			if (date < today) return null;
			const tiles = [...el.querySelectorAll<HTMLElement>('[data-tile]')];
			const index = tiles.filter((t) => {
				const b = t.getBoundingClientRect();
				return b.top + b.height / 2 < d.y;
			}).length;
			return { date, index };
		}
		return null;
	}

	$effect(() => {
		if (!drag) return;
		return trackPointer(
			(e) => {
				if (!drag) return;
				drag.x = e.clientX;
				drag.y = e.clientY;
				if (!drag.live && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) < 5) return;
				drag.live = true;
				const o = overAt(drag);
				if (o?.date !== drag.over?.date || o?.index !== drag.over?.index) drag.over = o;
			},
			(commit) => {
				const d = drag;
				drag = null;
				if (!d?.live) return;
				swallow = true;
				setTimeout(() => (swallow = false));
				if (commit && d.over) void drop(d.id, d.over.date, d.over.index);
			}
		);
	});

	async function push() {
		pushing = true;
		pushError = '';
		try {
			pushFailed = (await pushWeek(active, today)).failed;
			wrote();
			await refresh();
		} catch (e) {
			pushError = e instanceof Error ? e.message : 'Push failed';
		} finally {
			pushing = false;
		}
	}

	function saved(date: string) {
		const old = form?.workout?.date ?? date;
		form = undefined;
		wrote();
		void refresh(mondayOf(new Date(`${old < date ? old : date}T00:00:00`)));
	}
	const lifted = $derived(
		drag?.live
			? { id: drag.id, height: drag.h, at: drag.over ?? { date: drag.from, index: drag.fi } }
			: null
	);
	const floating = $derived(
		drag?.live ? current?.days.flatMap((d) => d.workouts).find((x) => x.id === drag!.id) : undefined
	);
</script>

{#snippet pushButton()}
	<Button
		variant="primary"
		disabled={!configured || pushing || current?.push_state === 'empty'}
		onclick={push}
	>
		{pushing ? 'Pushing...' : 'Push'}
	</Button>
{/snippet}

<div class="weekview">
	<header>
		<div class="title">
			<h1>Planner</h1>
			<DateRangePicker
				week
				years
				clearable={false}
				label="Week"
				min={oldest}
				max={addDays(today, 730)}
				bind:from={() => active, jump}
				to={addDays(active, 6)}
			/>
		</div>
		{#if summary}
			<SummaryBar {summary} {today} />
		{:else if summary === undefined}
			<div class="summaryph" aria-busy="true">
				{#each ['14rem', '7rem', '6rem', '9rem'] as w, i (i)}
					<Skeleton {w} h="calc(1.5em + 2 * var(--space-1) + 2px)" />
				{/each}
			</div>
		{/if}
	</header>

	{#if failed}<Message kind="error">{failed}</Message>{/if}
	{#if !configured}
		<p>Sync is not configured. See <a href={resolve('/settings')}>Settings</a>.</p>
	{/if}
	{#if moveError}<Message kind="error">{moveError}</Message>{/if}
	{#if pushError}<Message kind="error">{pushError}</Message>{/if}
	{#if pushFailed.length}
		<Message kind="error">Not sent: {pushFailed.map((f) => f.name).join(', ')}</Message>
	{/if}

	{#if weeks.length || !weeksFailed}
		<Button
			variant="ghost"
			disabled={!weeks.length || busy === 'earlier'}
			onclick={() => more(true)}
		>
			Load earlier weeks
		</Button>
	{/if}
	{#if !weeks.length && !weeksFailed}
		<div class="list">
			{#each [true, false, false, false] as full, i (i)}
				<!-- eslint-disable-next-line @typescript-eslint/no-unsafe-call -- typed linting cannot see a snippet export; svelte-check does -->
				{@render placeholder(full)}
			{/each}
		</div>
	{/if}
	{#if weeks.length}
		<div class="list" bind:this={list}>
			{#each weeks as w (w.week_start)}
				{@const on = w.week_start === active}
				<WeekRow
					week={w}
					active={on}
					current={thisWeek}
					{today}
					{family}
					{events}
					onactivate={() => activate(w.week_start)}
					onchanged={() => {
						wrote();
						void loadSummary();
					}}
					onopen={(x: WeekWorkout) =>
						swallow ? (swallow = false) : (form = { workout: x, date: x.date })}
					onadd={(date: string) => (form = { workout: null, date })}
					onevent={openEvent}
					ongrab={on ? grab : undefined}
					lifted={on ? lifted : null}
					push={on ? pushButton : undefined}
				>
					{#snippet lane()}
						<EventLane monday={w.week_start} {events} onevent={openEvent} />
					{/snippet}
				</WeekRow>
			{/each}
		</div>
		{#if busy === 'later'}
			<div class="list">
				{#each { length: MORE }, i (i)}
					<!-- eslint-disable-next-line @typescript-eslint/no-unsafe-call -- typed linting cannot see a snippet export; svelte-check does -->
					{@render placeholder(false)}
				{/each}
			</div>
		{/if}
		<div bind:this={sentinel}></div>
	{/if}
</div>

{#if eventForm}
	<EventDialog
		event={eventForm.event}
		range={eventForm.range}
		onsaved={eventSaved}
		oncancel={() => (eventForm = undefined)}
	/>
{/if}

{#if drag?.live && floating}
	<div
		class="float"
		style:left="{drag.x - drag.ox}px"
		style:top="{drag.y - drag.oy}px"
		style:width="{drag.w}px"
	>
		<PlannedTile w={floating} family={family(floating.sport_key)} />
	</div>
{/if}

{#if form}
	<WorkoutForm
		workout={form.workout}
		date={form.date}
		{sports}
		{today}
		onsaved={saved}
		oncancel={() => (form = undefined)}
	/>
{/if}

<style>
	.weekview {
		display: grid;
		gap: var(--space-2);
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}
	h1 {
		margin: 0;
	}
	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
	/* on a phone the week has a full row, like the dates on Stats and Health */
	@media (max-width: 767px) {
		.title,
		.title > :global(.picker),
		.title > :global(.picker .trigger) {
			width: 100%;
		}
	}
	.list {
		display: grid;
		gap: var(--space-2);
		overflow-anchor: none; /* the scroll fix in more() is exact in every browser */
	}
	.summaryph {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-2);
		font-size: var(--text-sm);
	}
	.float {
		position: fixed;
		z-index: 100;
		pointer-events: none;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.5);
		cursor: grabbing;
	}
</style>
