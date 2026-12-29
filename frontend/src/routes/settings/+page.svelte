<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import SportIcon from '#lib/ui/SportIcon.svelte';
	import Message from '#lib/ui/Message.svelte';
	import NotesCard from '#lib/NotesCard.svelte';
	import AthleteCard from '#lib/AthleteCard.svelte';
	import WeatherCard from '#lib/WeatherCard.svelte';
	import NotificationsCard from '#lib/NotificationsCard.svelte';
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
							chips: bands.map((b) => zoneLabel(b, f.kind, f.key).split(' · '))
						}
					]
				: [];
		})
	);

	// design D7: one row per source; [name, dot colour, last read or reason]
	const sources = $derived.by(() => {
		if (!status || !summary) return [];
		const g = status.garmin;
		const read = (at: string | null | undefined) => (at ? fmt(at) : 'Not read yet');
		const error = summary.error;
		const intervals = {
			key: 'intervals',
			name: 'intervals.icu',
			color: !status.configured ? '--muted' : STATES[summary.state][1],
			text: status.configured ? read(summary.lastSync) : 'Not configured',
			error: status.configured && error ? { text: error.text, at: error.at } : null
		};
		if (!g) return [intervals];
		return [
			intervals,
			{
				key: 'garmin',
				name: 'Garmin',
				color: !g.configured
					? '--muted'
					: g.last_error
						? '--danger'
						: g.last_success_at
							? '--success'
							: '--muted',
				text: !g.configured
					? 'Not configured (TB_GARMIN_API_KEY)'
					: g.last_error
						? null
						: read(g.last_success_at),
				error: g.configured && g.last_error ? { text: g.last_error, at: g.last_error_at } : null
			}
		];
	});

	// The Athlete card moves down as Sync and Thresholds load, so a link to it scrolls again after.
	const loaded = $derived(!!status && (!!zones || zonesFailed));
	$effect(() => {
		if (loaded && location.hash === '#athlete')
			document.getElementById('athlete')?.scrollIntoView?.();
	});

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
<div class="page">
	<div class="cards">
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
				{/if}
				<table class="sources">
					<thead>
						<tr><th scope="col">Source</th><th scope="col">Last sync</th></tr>
					</thead>
					<tbody>
						{#each sources as s (s.key)}
							<tr class={s.key}>
								<th scope="row"><i style:background="var({s.color})"></i>{s.name}</th>
								<td>
									{#if s.text}<Num value={s.text} />{/if}
								</td>
							</tr>
							{#if s.error}
								<tr class="why">
									<td colspan="2">
										<Message kind="error">
											{s.error.text}{s.error.at ? ` (${fmt(s.error.at)})` : ''}
										</Message>
									</td>
								</tr>
							{/if}
						{/each}
					</tbody>
				</table>
				{#if summary.state !== 'unconfigured'}
					<dl>
						{#if summary.backfill}
							<dt>Backfill</dt>
							<dd>
								<Num value={`oldest ${summary.backfill.oldest ?? 'none yet'},`} />
								<Num value={`${summary.backfill.pending} pending`} />
							</dd>
						{/if}
						<dt>Stored</dt>
						<dd>
							<Num value={`${summary.activities} activities,`} />
							<Num value={`${summary.wellness} wellness days`} />
						</dd>
					</dl>
					{#if summary.authFailed}<Message kind="error">
							Authentication failed: check the API key
						</Message>{/if}
				{/if}
				<div class="sync">
					<Button onclick={syncNow} disabled={!status.configured || status.running}>
						Sync now
					</Button>
					{#if status.configured}
						<span class="muted">
							Reads intervals.icu{status.garmin?.configured ? ' and Garmin' : ''}
						</span>
					{/if}
				</div>
			{:else if !failed}
				<div class="skeletons">
					<Skeleton w="14rem" /><Skeleton w="10rem" /><Skeleton w="6rem" h="2rem" />
				</div>
			{/if}
		</Card>
		<NotesCard />
		<Card class="sc full" aria-busy={!zones && !zonesFailed}>
			<h2>Thresholds</h2>
			{#if zonesFailed}
				<Message kind="error">Could not load thresholds</Message>
			{:else if zones}
				<div class="families">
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
								{#each r.chips as [zone, range], i (i)}<li style:--z="var(--zone-{i + 1})">
										<span class="zone">{zone}</span>
										<Num value={range} />
									</li>{/each}
							</ul>
						</div>
					{/each}
				</div>
				<p class="muted">From intervals.icu. Edit thresholds there.</p>
			{:else}
				<div class="skeletons">
					<Skeleton w="14rem" /><Skeleton w="10rem" /><Skeleton w="12rem" />
				</div>
			{/if}
		</Card>
		<AthleteCard />
		<WeatherCard />
		<NotificationsCard />
		<Card class="sc">
			<h2>Calendar</h2>
			<p>Planned workouts as a read-only calendar.</p>
			<CopyField label="Feed address" value="{location.origin}{FEED}" />
			<div class="further">
				<Button href="webcal://{location.host}{FEED}">Subscribe</Button>
			</div>
			<p class="muted">The device must be on the tailnet.</p>
			<p class="muted">The calendar app decides how often it refreshes.</p>
		</Card>
		<Card class="sc full">
			<h2>Claude</h2>
			<p>Add the app's MCP server to Claude Code.</p>
			<CopyField
				label="Command"
				value="claude mcp add --transport http --scope user train-buddy {MCP}"
			/>
			<p class="muted">
				Claude can read your plan, season, activities, zones, goals, recovery, check-ins and notes.
			</p>
			<p class="muted">
				It can change workouts, week plans, events, goals, activity feedback and athlete notes, and
				push to intervals.icu.
			</p>
			<p class="muted">The address works only on the server itself.</p>
		</Card>
	</div>
</div>

<style>
	.page {
		container-type: inline-size;
	}
	.cards {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}
	/* equal widths, and both cards of a row equally high (grid stretch) */
	@container (min-width: 700px) {
		.cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.cards > :global(.full) {
			grid-column: 1 / -1;
		}
	}
	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-md);
	}
	p {
		margin: 0 0 var(--space-2);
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
		flex: none;
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}
	.muted,
	dt,
	thead th {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.sources {
		width: 100%;
		margin-bottom: var(--space-3);
		border-collapse: collapse;
	}
	.sources th,
	.sources td {
		padding: 2px var(--space-3) 2px 0;
		text-align: left;
		vertical-align: top;
		font-weight: normal;
		overflow-wrap: anywhere;
	}
	/* the source column takes only its names, so a last-sync time stays on one line */
	.sources tr > th:first-child {
		width: 1%;
		white-space: nowrap;
	}
	tbody i {
		margin-right: var(--space-2);
		vertical-align: middle;
	}
	.sync {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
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
	.further {
		margin-bottom: var(--space-2);
	}
	/* one column per family; subgrid keeps names, values and chips on the same lines */
	.families {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
		column-gap: var(--space-4);
	}
	.family {
		display: grid;
		grid-row: span 3;
		grid-template-rows: subgrid;
		row-gap: var(--space-1);
		align-content: start;
		min-width: 0;
		margin-bottom: var(--space-3);
	}
	.family strong {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.family dl {
		margin: 0;
		align-content: start;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(10rem, 100%), 1fr));
		align-content: start;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--text-sm);
	}
	/* the chip of the lap table: a tint, one line, the zone muted inside it */
	li {
		padding: 1px var(--space-1);
		border-radius: var(--radius-sm);
		background: color-mix(in oklab, var(--z) 22%, transparent);
		white-space: nowrap;
	}
	.zone {
		color: color-mix(in oklab, var(--text) 35%, var(--muted));
	}
</style>
