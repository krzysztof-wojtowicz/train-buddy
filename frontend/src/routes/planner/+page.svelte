<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		getPlanWeek,
		getSyncStatus,
		listSports,
		pushWeek,
		updateWorkout,
		type PlanWeek,
		type PushResult,
		type Sport,
		type WeekWorkout
	} from '#lib/api.js';
	import { formatDuration, isoDate, weekStart } from '#lib/locale.js';
	import { trackPointer } from '#lib/pointer-drag.js';
	import { flip } from 'svelte/animate';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Message from '#lib/ui/Message.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import WorkoutProfile from '#lib/ui/WorkoutProfile.svelte';
	import WeekActivityTile from '#lib/ui/WeekActivityTile.svelte';
	import WeekPicker from '#lib/ui/WeekPicker.svelte';
	import Num from '#lib/ui/Num.svelte';
	import WorkoutForm from '#lib/WorkoutForm.svelte';

	const today = isoDate(new Date());
	const thisWeek = isoDate(weekStart(new Date()));

	let week = $state(thisWeek);
	let data = $state<PlanWeek>();
	let sports = $state<Sport[]>([]);
	let configured = $state(true);
	let failed = $state('');
	let form = $state<{ workout: WeekWorkout | null; date: string }>();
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
	let grid = $state<HTMLElement>();
	let pushing = $state(false);
	let pushError = $state('');
	let pushFailed = $state<PushResult['failed']>([]);

	// The URL is the source of truth, so reload and back/forward keep working.
	$effect(() => {
		const w = page.url.searchParams.get('week');
		week = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : thisWeek;
	});

	async function load() {
		const w = week;
		try {
			const d = await getPlanWeek(w, today);
			if (w === week) data = d;
			failed = '';
		} catch {
			failed = 'Could not load the week';
		}
	}
	$effect(() => {
		void week;
		pushFailed = [];
		pushError = '';
		void load();
	});

	$effect(() => {
		listSports().then(
			(s) => (sports = s),
			() => (failed = 'Could not load sports')
		);
		getSyncStatus().then(
			(s) => (configured = s.configured),
			() => {}
		);
	});

	function go(to: string) {
		week = to;
		void goto(resolve(`/planner?week=${to}`));
	}

	const family = (key: string) => sports.find((s) => s.key === key)?.family ?? 'other';
	const dayLabel = (iso: string) =>
		new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
			timeZone: 'UTC',
			weekday: 'short',
			day: 'numeric',
			month: 'short'
		});

	let dropSeq = 0;
	async function drop(id: number, date: string, position: number) {
		const w = data?.days.flatMap((d) => d.workouts).find((x) => x.id === id);
		if (!w || date < today || w.date < today) return;
		if (w.date === date && data?.days.find((d) => d.date === date)?.workouts[position]?.id === id)
			return;
		const before = data;
		const mine = ++dropSeq;
		const wk0 = week;
		// Optimistic: place the tile at once so it never shows in its old spot while saving.
		if (before)
			data = {
				...before,
				days: before.days.map((d) => {
					const rest = d.workouts.filter((x) => x.id !== id);
					if (d.date === date) rest.splice(position, 0, { ...w, date });
					return { ...d, workouts: rest };
				})
			};
		try {
			await updateWorkout(
				w.id,
				{
					date,
					sport_key: w.sport_key,
					name: w.name,
					note: w.note,
					steps: w.steps
				},
				today,
				position
			);
			if (mine === dropSeq) await load();
		} catch {
			// A newer drop or another week owns the view now; restoring would clobber it.
			if (mine === dropSeq && wk0 === week) data = before;
			failed = 'Could not move the workout';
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

	// The day under the pointer, from today on, and the slot among its other tiles.
	function overAt(d: Drag) {
		for (const el of grid!.querySelectorAll<HTMLElement>('section.day')) {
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
			pushFailed = (await pushWeek(week)).failed;
			await load();
		} catch (e) {
			pushError = e instanceof Error ? e.message : 'Push failed';
		} finally {
			pushing = false;
		}
	}

	function saved() {
		form = undefined;
		void load();
	}

	const pushText = $derived(
		!data
			? ''
			: data.push_state === 'pushed'
				? `Pushed${data.pushed_at ? ` ${new Date(data.pushed_at).toLocaleString()}` : ''}`
				: data.push_state === 'not_pushed'
					? 'Not pushed'
					: 'Nothing to push'
	);
	// Workouts of a day as shown now: while dragging, the lifted tile leaves its day and a placeholder
	// marks the slot it would land in (its old slot when no day accepts it).
	function items(d: PlanWeek['days'][number]) {
		const all: { w?: WeekWorkout; i: number }[] = d.workouts.map((w, i) => ({ w, i }));
		if (!drag?.live) return all;
		const out = all.filter((x) => x.w?.id !== drag!.id);
		const at = drag.over ?? { date: drag.from, index: drag.fi };
		if (at.date === d.date) out.splice(at.index, 0, { w: undefined, i: -1 });
		return out;
	}
	const empty = $derived(data?.days.every((d) => !d.workouts.length && !d.unplanned.length));
	const sunday = $derived(data?.days[6]);
</script>

<header class="bar">
	<h1>Planner</h1>
	<WeekPicker bind:value={() => week, go} current={thisWeek} count={5} after={8} limit={false} />
	<span class="push">
		{#if data}<span class="chip">{pushText}</span>{/if}
		<Button variant="primary" disabled={!configured || pushing} onclick={push}>Push</Button>
	</span>
	{#if data}
		<div class="summary" aria-label="Week summary">
			<span>
				Planned <Num value={formatDuration(data.planned.moving_time_s)} />, load
				<Num value={String(Math.round(data.planned.load))} />
			</span>
			<span>
				Done <Num value={formatDuration(data.done.moving_time_s)} />, load
				<Num value={String(Math.round(data.done.load))} />
			</span>
			{#if sunday}
				<span>
					End of week{sunday.projected ? ' (projected)' : ''}: Fitness
					<Num value={String(Math.round(sunday.ctl))} />, Fatigue
					<Num value={String(Math.round(sunday.atl))} />, Form
					<Num value={String(Math.round(sunday.tsb))} />
				</span>
			{/if}
		</div>
	{/if}
</header>

{#if failed}<Message kind="error">{failed}</Message>{/if}
{#if !configured}
	<p>Sync is not configured. See <a href={resolve('/settings')}>Settings</a>.</p>
{/if}
{#if pushError}<Message kind="error">{pushError}</Message>{/if}
{#if pushFailed.length}
	<Message kind="error">Not sent: {pushFailed.map((f) => f.name).join(', ')}</Message>
{/if}

{#snippet tile(w: WeekWorkout, i: number)}
	<Card tag="article" compact dashed muted={w.status === 'skipped'}>
		<button
			class="open"
			onpointerdown={(e) => grab(e, w, i)}
			onclick={() => (swallow ? (swallow = false) : (form = { workout: w, date: w.date }))}
		>
			<strong>
				<span class="icon" style:color="var(--sport-{family(w.sport_key)})">
					<SportIcon key={w.sport_key} size={16} />
				</span>
				{w.name}
			</strong>
			{#if w.estimate?.segments.length}
				<WorkoutProfile segments={w.estimate.segments} height={16} />
			{/if}
			{#if w.duration_s || w.load != null}
				<span>
					{#if w.duration_s}<Num value={formatDuration(w.duration_s)} />{/if}
					{#if w.load != null}<Num value={String(w.load)} />{/if}
				</span>
			{/if}
			<span class="chip">{w.status}</span>
		</button>
	</Card>
{/snippet}

{#if data}
	{#if empty && data.days.some((d) => d.date >= today)}
		<p>Nothing planned this week. Add a workout to a day.</p>
	{/if}

	<div class="grid" bind:this={grid}>
		{#each data.days as d (d.date)}
			<section
				class="day"
				class:today={d.date === today}
				aria-label={dayLabel(d.date)}
				aria-current={d.date === today ? 'date' : undefined}
				data-date={d.date}
			>
				<h2>
					{dayLabel(d.date)}
					<span class="tsb" class:projected={d.projected}>
						Form <Num value={String(Math.round(d.tsb))} />
					</span>
				</h2>
				{#each items(d) as it (it.w?.id ?? 'ph')}
					<div class="item" data-tile={it.w ? '' : undefined} animate:flip={{ duration: 150 }}>
						{#if !it.w}
							<div class="ph" style:height="{drag?.h}px"></div>
						{:else if it.w.activity}
							<WeekActivityTile
								activity={it.w.activity}
								family={family(it.w.activity.sport_key)}
								planned={it.w.name}
							/>
						{:else}
							{@render tile(it.w, it.i)}
						{/if}
					</div>
				{/each}
				{#each d.unplanned as a (a.id)}
					<WeekActivityTile activity={a} family={family(a.sport_key)} />
				{/each}
				{#if d.date >= today}
					<Button
						variant="ghost"
						aria-label="Add workout"
						onclick={() => (form = { workout: null, date: d.date })}
					>
						+ Add
					</Button>
				{/if}
			</section>
		{/each}
	</div>
{/if}

{#if drag?.live}
	{@const w = data?.days.flatMap((d) => d.workouts).find((x) => x.id === drag!.id)}
	{#if w}
		<div
			class="float"
			style:left="{drag.x - drag.ox}px"
			style:top="{drag.y - drag.oy}px"
			style:width="{drag.w}px"
		>
			{@render tile(w, 0)}
		</div>
	{/if}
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
	.bar {
		position: sticky;
		top: 0;
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-2) 0;
		background: var(--bg);
	}
	h1 {
		margin: 0;
		font-size: var(--text-lg);
	}
	.push {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}
	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		flex-basis: 100%;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.grid {
		display: grid;
		grid-template-columns: 1fr;
		gap: var(--space-2);
	}
	.day {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		padding: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		min-width: 0;
	}
	.day.today {
		border-color: var(--primary);
	}
	h2 {
		margin: 0;
		font-size: var(--text-md);
	}
	.tsb {
		display: block;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.projected {
		font-style: italic;
	}
	.open {
		display: grid;
		width: 100%;
		text-align: left;
		gap: var(--space-1);
		background: none;
		border: 0;
		color: inherit;
		font: inherit;
		padding: 0;
		cursor: pointer;
	}
	.open {
		user-select: none;
	}
	.ph {
		box-sizing: border-box;
		border: 1px dashed var(--border);
		border-radius: var(--radius);
		background: var(--surface-2);
		opacity: 0.5;
	}
	.float {
		position: fixed;
		z-index: 100;
		pointer-events: none;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.5);
		cursor: grabbing;
	}
	.open strong {
		display: flex;
		align-items: center;
		min-width: 0;
	}
	.icon {
		display: flex;
		flex: none;
		margin-right: var(--space-1);
	}
	.chip {
		font-size: var(--text-sm);
		color: var(--primary);
	}
	:global(.muted) .chip {
		color: var(--muted);
	}
	@media (min-width: 1100px) {
		.bar {
			position: static;
		}
		.grid {
			grid-template-columns: repeat(7, minmax(0, 1fr));
		}
	}
</style>
