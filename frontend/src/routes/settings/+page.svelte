<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import Message from '#lib/ui/Message.svelte';
	import NotesCard from '#lib/NotesCard.svelte';
	import WeatherCard from '#lib/WeatherCard.svelte';
	import CopyField from '#lib/CopyField.svelte';
	import {
		getSyncStatus,
		getZones,
		syncSummary,
		triggerSync,
		type SyncStatus,
		type Zones
	} from '#lib/api.js';
	import { speedToPace, zoneLabel } from '#lib/steps.js';
	import { FAMILY_NAMES } from '#lib/form.js';

	const STATES = {
		ok: ['Up to date', '--success'],
		running: ['Syncing', '--accent'],
		error: ['Error', '--danger'],
		unconfigured: ['Not configured', '--muted']
	} as const;
	// The zone kind each family trains by (design D4).
	const FAMILIES = [
		{ key: 'ride', kind: 'power', fields: ['ftp', 'lthr'] },
		{ key: 'run', kind: 'hr', fields: ['lthr', 'pace'] },
		{ key: 'swim', kind: 'pace', fields: ['pace', 'lthr'] }
	] as const;
	const FEED = '/api/calendar.ics';
	// The MCP server answers on localhost only, so this never follows the page's host.
	const MCP = 'http://localhost:8420/mcp';

	let status = $state<SyncStatus | null>(null);
	let failed = $state(false);
	let triggerFailed = $state(false);
	let zones = $state<Zones[] | null>(null);
	let zonesFailed = $state(false);

	const summary = $derived(status && syncSummary(status));
	const fmt = (iso: string) =>
		new Date(iso).toLocaleString([], {
			day: 'numeric',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		});
	const rows = $derived(
		FAMILIES.flatMap((f, i) => {
			const z = zones?.[i];
			const swim = f.key === 'swim';
			const values = {
				ftp: z?.ftp != null ? `${z.ftp} W` : '–',
				lthr: z?.lthr != null ? `${z.lthr} bpm` : '–',
				pace: z?.threshold_pace
					? `${speedToPace(z.threshold_pace, swim)} /${swim ? '100m' : 'km'}`
					: '–'
			};
			const bands = z?.[f.kind] ?? [];
			return z && (z.ftp != null || z.lthr != null || z.threshold_pace || bands.length)
				? [
						{
							...f,
							name: FAMILY_NAMES[f.key],
							values: f.fields.map((k) => [k.toUpperCase(), values[k]] as const),
							chips: bands.map((b) => zoneLabel(b, f.kind, f.key))
						}
					]
				: [];
		})
	);

	const refresh = () =>
		getSyncStatus().then(
			(s) => ((status = s), (failed = false)),
			() => (failed = true)
		);
	const syncNow = async () => {
		triggerFailed = await triggerSync().then(
			() => false,
			() => true
		);
		await refresh();
	};

	onMount(() => {
		void refresh();
		Promise.all(FAMILIES.map((f) => getZones(f.key))).then(
			(z) => (zones = z),
			() => (zonesFailed = true)
		);
		const id = setInterval(() => void refresh(), 5000);
		return () => clearInterval(id);
	});
</script>

<h1>Settings</h1>
<div class="cards">
	<!-- Two column wrappers, so a tall Thresholds card leaves no gap under Sync (design D11). -->
	<div class="column">
		<Card class="sc" aria-busy={!status && !failed}>
			<h2>Sync</h2>
			{#if failed}<Message kind="error">Backend unreachable</Message>{/if}
			{#if triggerFailed}<Message kind="error">Could not start sync</Message>{/if}
			{#if status && summary}
				{@const [label, color] = STATES[summary.state]}
				<p class="state"><i style:background="var({color})"></i>{label}</p>
				{#if summary.state === 'unconfigured'}
					<p class="muted">
						Set TB_INTERVALS_ATHLETE_ID and TB_INTERVALS_API_KEY in backend/.env and restart the
						backend.
					</p>
				{:else}
					<dl>
						<dt>Last sync</dt>
						<dd>
							{#if summary.lastSync}<Num value={fmt(summary.lastSync)} />{:else}–{/if}
						</dd>
						{#if summary.backfill}
							<dt>Backfill</dt>
							<dd>
								<Num
									value={`oldest ${summary.backfill.oldest ?? 'none yet'}, ${summary.backfill.pending} pending`}
								/>
							</dd>
						{/if}
						<dt>Stored</dt>
						<dd>
							<Num value={`${summary.activities} activities, ${summary.wellness} wellness days`} />
						</dd>
					</dl>
					{#if summary.error}
						<Message kind="error">
							{summary.error.text}{summary.error.at ? ` (${fmt(summary.error.at)})` : ''}
						</Message>
					{/if}
					{#if summary.authFailed}<Message kind="error">
							Authentication failed: check the API key
						</Message>{/if}
				{/if}
				{@const g = status.garmin}
				{#if g}
					{#if !g.configured}
						<p class="muted garmin">Garmin: Not configured (TB_GARMIN_API_KEY)</p>
					{:else if g.last_error}
						<div class="garmin">
							<Message kind="error">
								{g.last_error}{g.last_error_at ? ` (${fmt(g.last_error_at)})` : ''}
							</Message>
						</div>
					{:else}
						<p class="muted garmin">
							Garmin:
							{#if g.last_success_at}read <Num value={fmt(g.last_success_at)} />{:else}not read yet{/if}
						</p>
					{/if}
				{/if}
				<Button onclick={syncNow} disabled={!status.configured || status.running}>Sync now</Button>
			{:else if !failed}
				<div class="skeletons">
					<Skeleton w="14rem" /><Skeleton w="10rem" /><Skeleton w="6rem" h="2rem" />
				</div>
			{/if}
		</Card>
		<NotesCard />
		<WeatherCard />
	</div>

	<div class="column">
		<Card class="sc" aria-busy={!zones && !zonesFailed}>
			<h2>Thresholds</h2>
			{#if zonesFailed}
				<Message kind="error">Could not load thresholds</Message>
			{:else if zones}
				{#each rows as r (r.key)}
					<div class="family">
						<strong style:color="var(--sport-{r.key})"><SportIcon key={r.key} />{r.name}</strong>
						<dl>
							{#each r.values as [k, v] (k)}
								<dt>{k}</dt>
								<dd><Num value={v} /></dd>
							{/each}
						</dl>
						<ul>
							{#each r.chips as c, i (c)}<li style:--z="var(--zone-{i + 1})">
									<Num value={c} />
								</li>{/each}
						</ul>
					</div>
				{/each}
				<p class="muted">From intervals.icu. Edit thresholds there.</p>
			{:else}
				<div class="skeletons">
					<Skeleton w="14rem" /><Skeleton w="10rem" /><Skeleton w="12rem" />
				</div>
			{/if}
		</Card>
		<Card class="sc">
			<h2>Calendar</h2>
			<p>Planned workouts as a read-only calendar.</p>
			<CopyField label="Feed address" value="{location.origin}{FEED}" />
			<p><a href="webcal://{location.host}{FEED}">Subscribe</a></p>
			<p class="muted">
				The device must be on the tailnet. The calendar app decides how often it refreshes.
			</p>
		</Card>
		<Card class="sc">
			<h2>Claude</h2>
			<p>The app has an MCP server at <code>{MCP}</code>. Add it to Claude Code:</p>
			<CopyField
				label="Command"
				value="claude mcp add --transport http --scope user train-buddy {MCP}"
			/>
			<p>
				Claude can read your plan, season, activities, zones, goals, recovery and notes. It can
				change workouts, week plans, events, goals, activity feedback and athlete notes, and push to
				intervals.icu.
			</p>
			<p class="muted">The address works only on the server itself.</p>
		</Card>
	</div>
</div>

<style>
	.cards,
	.column {
		display: grid;
		gap: var(--space-4);
		align-content: start;
		align-items: start;
		min-width: 0;
	}
	@media (min-width: 768px) {
		.cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-md);
	}
	p {
		margin: 0 0 var(--space-2);
	}
	code {
		font-family: var(--font-mono);
		overflow-wrap: anywhere;
	}
	.skeletons {
		display: grid;
		gap: var(--space-2);
	}
	.state {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0 0 var(--space-2);
		font-size: var(--text-lg);
	}
	i {
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}
	.muted,
	dt {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	/* each card is a size container: it stacks its rows by its own width, not the viewport's */
	:global(.sc) {
		container-type: inline-size;
	}
	dl {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-1) var(--space-3);
		margin: 0 0 var(--space-3);
	}
	dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.family {
		margin-bottom: var(--space-3);
	}
	.family strong {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-1);
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--text-sm);
	}
	li {
		padding: 0 var(--space-2);
		border-left: 3px solid var(--z);
		background: color-mix(in srgb, var(--z) 18%, var(--surface-2));
		border-radius: var(--radius-sm);
		overflow-wrap: anywhere;
	}
	@container (max-width: 22rem) {
		dl {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}
		dd {
			margin-bottom: var(--space-1);
		}
	}
</style>
