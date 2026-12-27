<script lang="ts">
	import { tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import type { Repeat, Step, Target, Zones } from './api.js';
	import {
		defaultKind,
		detail,
		moveDown,
		moveTo,
		moveUp,
		newRepeat,
		newStep,
		paceToSpeed,
		speedToPace,
		summary,
		typeLabel,
		zoneLabel,
		type Entry,
		type Path
	} from './steps.js';
	import { trackPointer } from './pointer-drag.js';
	import Button from './ui/Button.svelte';
	import Segmented from './ui/Segmented.svelte';
	import ZonePicker from './ui/ZonePicker.svelte';

	let {
		steps = $bindable(),
		family,
		zones = null
	}: { steps: Entry[]; family: string; zones?: Zones | null } = $props();

	const PHONE = '(max-width: 767px), (max-height: 480px)';
	const swim = $derived(family === 'swim');
	// The open block's id: a template's new blocks match none, so nothing stays open.
	let open = $state<number | null>(null);

	const TYPES = [
		{ value: 'warmup', label: 'Warm up' },
		{ value: 'interval', label: 'Interval' },
		{ value: 'rest', label: 'Rest' },
		{ value: 'cooldown', label: 'Cool down' },
		{ value: 'other', label: 'Other' }
	] as const;
	const UNITS = [
		{ value: 's', label: 'Time' },
		{ value: 'm', label: 'Distance' },
		{ value: 'lap', label: 'Lap' }
	] as const;
	const KINDS = [
		{ value: 'none', label: 'None' },
		{ value: 'hr', label: 'Heart rate' },
		{ value: 'pace', label: 'Pace' },
		{ value: 'power', label: 'Power' }
	] as const;
	const MODES = [
		{ value: 'zone', label: 'Zone' },
		{ value: 'absolute', label: 'Absolute' }
	] as const;
	const ABS_UNIT = $derived({ hr: 'bpm', power: 'W', pace: swim ? '/100m' : '/km' });

	function target(kind: Target['kind'], mode: Target['mode']): Target {
		const abs = { hr: 140, pace: swim ? 100 / 120 : 1000 / 300, power: 200 };
		return { kind, mode, low: mode === 'zone' ? 2 : abs[kind], high: null };
	}
	const setKind = (s: Step, k: (typeof KINDS)[number]['value']) =>
		(s.target = k === 'none' ? null : target(k, s.target?.mode ?? 'zone'));
	// A mode picked on a step without target starts one of the family's default kind.
	const setMode = (s: Step, m: Target['mode']) =>
		(s.target = target(s.target?.kind ?? defaultKind(family), m));

	const setUnit = (s: Step, unit: 's' | 'm' | 'lap') => {
		if (unit !== s.length.unit)
			s.length = { unit, value: unit === 'm' ? 1000 : unit === 'lap' ? 600 : 300 };
	};
	type Len = Step['length'];
	// Time (and a lap's planned time) is edited in minutes, distance in meters.
	const lenOf = (l: Len) => (l.unit === 'm' ? l.value : Math.round((l.value / 60) * 100) / 100);
	const parse = (v: string) => Number(v.replace(',', '.').trim() || NaN);
	// Commits only a valid number; the field itself stays freely editable until it is left.
	function typeLen(l: Len, v: string) {
		const n = Math.round(parse(v) * (l.unit === 'm' ? 1 : 60));
		if (n > 0) l.value = n;
	}

	const zoneList = (t: Target) =>
		zones?.[t.kind]?.length
			? zones[t.kind].map((z) => ({ n: z.zone, text: zoneLabel(z, t.kind, family) }))
			: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ n, text: `Z${n}` }));

	// An empty or invalid value clears the optional upper bound and keeps the lower one.
	const LIMITS = { hr: [30, 250], power: [0, 2000] } as const;
	function setValue(t: Target, key: 'low' | 'high', v: number | null) {
		if (v != null && t.kind !== 'pace' && (v < LIMITS[t.kind][0] || v > LIMITS[t.kind][1])) return;
		if (v != null) t[key] = v;
		else if (key === 'high') t.high = null;
	}

	// The pure helpers clone, which a state proxy cannot do.
	const plain = () => $state.snapshot<Entry[]>(steps);
	// Moved on the id tree, so every block keeps its id and the editor stays on its step.
	function move(by: typeof moveUp, p: Path) {
		const r = by(model.tree as unknown as Entry[], p);
		apply(r.items as unknown as N[]);
		void keep(r.path);
	}
	async function keep(p: Path) {
		await tick();
		let el: Element | undefined = root.querySelectorAll(':scope > .item')[p[0]];
		if (p.length === 2) el = el?.querySelectorAll('.body > .item')[p[1]];
		el?.scrollIntoView?.({ block: 'nearest' }); // missing in happy-dom
	}
	function toggle(p: Path, id: number) {
		open = open === id ? null : id;
		if (open) void keep(p);
	}
	function remove(p: Path) {
		const list = p.length === 2 ? (steps[p[0]] as Repeat).steps : steps;
		list.splice(p.at(-1)!, 1);
		if (p.length === 2 && !list.length) steps.splice(p[0], 1);
		open = null;
	}

	// Pointer drag (design D10): ids are client-side only and keep blocks keyed across a preview.
	type N = { id: number; kind: 'step' | 'repeat'; steps?: N[] };
	type Drag = {
		id: number;
		from: Path;
		to: Path;
		x: number;
		y: number;
		ox: number;
		oy: number;
		w: number;
	};
	const ids = new WeakMap<object, number>();
	let seq = 0;
	const idOf = (o: object) => ids.get(o) ?? (ids.set(o, ++seq), seq);
	const model = $derived.by(() => {
		const map: Record<number, Entry> = {};
		const tree: N[] = steps.map((e) => {
			const id = idOf(e);
			map[id] = e;
			if (e.kind === 'step') return { id, kind: 'step' };
			return {
				id,
				kind: 'repeat',
				steps: e.steps.map((c) => ((map[idOf(c)] = c), { id: idOf(c), kind: 'step' as const }))
			};
		});
		return { tree, map };
	});
	const ent = (id: number) => model.map[id];
	// Writes a reordered id tree back to the steps, reusing the same entries.
	function apply(tree: N[]) {
		// Resolve against the current map first: assigning a repeat's steps re-derives the model.
		const get = (id: number) => model.map[id];
		const next = tree.map((n) => [get(n.id), n.steps?.map((c) => get(c.id) as Step)] as const);
		steps = next.map(([e, kids]) => {
			if (kids) (e as Repeat).steps = kids;
			return e;
		});
	}
	let drag = $state<Drag | null>(null);
	let root: HTMLElement;
	// moveTo only reads kinds and steps, so it also reorders the id tree.
	const view = $derived(
		drag
			? (moveTo(model.tree as unknown as Entry[], drag.from, drag.to).items as unknown as N[])
			: model.tree
	);
	const label = (id: number) => {
		const e = ent(id);
		return e.kind === 'repeat' ? `${e.count}x` : summary(e, family);
	};

	function start(ev: PointerEvent, from: Path, id: number) {
		if (ev.button) return;
		ev.preventDefault();
		const r = (ev.currentTarget as HTMLElement).closest('[data-block]')!.getBoundingClientRect();
		open = null;
		drag = {
			id,
			from,
			to: from,
			x: ev.clientX,
			y: ev.clientY,
			ox: ev.clientX - r.left,
			oy: ev.clientY - r.top,
			w: r.width
		};
	}

	// The slot is picked by counting the other blocks whose midpoint lies above the pointer.
	function slotAt(d: Drag): Path {
		const rep = ent(d.id).kind === 'repeat';
		const rest = model.tree
			.filter((n) => n.id !== d.id)
			.map((n) => (n.steps ? { ...n, steps: n.steps.filter((c) => c.id !== d.id) } : n));
		const els = [
			...root.querySelectorAll<HTMLElement>(rep ? ':scope > .item' : '[data-block]')
		].filter((el) => !el.closest('.dragging'));
		const k = els.filter((el) => {
			const r = el.getBoundingClientRect();
			return r.top + r.height / 2 < d.y;
		}).length;
		const slots: Path[] = [];
		rest.forEach((n, i) => {
			slots.push([i]);
			if (!rep) n.steps?.forEach((_, j) => slots.push([i, j]));
		});
		slots.push([rest.length]);
		const prev = slots[k - 1];
		// Below a repeat's last step, the pointer's indent decides between staying in and leaving it.
		if (!rep && prev?.length === 2 && slots[k].length === 1) {
			const left = els[k - 1].closest('.repeat')!.getBoundingClientRect().left;
			// 26 px on the desktop, less where the phone layout narrows the indent
			const narrow = window.matchMedia?.(PHONE).matches;
			if (d.x > left + (narrow ? 14 : 26)) return [prev[0], prev[1] + 1];
		}
		return slots[k];
	}

	$effect(() => {
		if (!drag) return;
		const end = (commit: boolean) => {
			if (commit && drag) {
				const r = root.getBoundingClientRect();
				const inside =
					drag.x >= r.left - 24 &&
					drag.x <= r.right + 24 &&
					drag.y >= r.top - 24 &&
					drag.y <= r.bottom + 24;
				if (inside) apply(view);
			}
			drag = null;
		};
		return trackPointer(
			(e) => {
				if (!drag) return;
				drag.x = e.clientX;
				drag.y = e.clientY;
				const to = slotAt(drag);
				if (to.join() !== drag.to.join()) drag.to = to;
			},
			(commit, e) => {
				if (e && drag) [drag.x, drag.y] = [e.clientX, e.clientY];
				end(commit);
			}
		);
	});
</script>

{#snippet grip(p: Path, id: number)}
	<span
		class="handle"
		role="img"
		aria-label="Drag to reorder"
		onpointerdown={(e) => start(e, p, id)}
	>
		⋮⋮
	</span>
{/snippet}

{#snippet moves(p: Path)}
	<Button aria-label="Move up" onclick={() => move(moveUp, p)}>↑</Button>
	<Button aria-label="Move down" onclick={() => move(moveDown, p)}>↓</Button>
	<Button variant="danger" aria-label="Remove" onclick={() => remove(p)}>×</Button>
{/snippet}

{#snippet value(t: Target, key: 'low' | 'high')}
	{#if t.kind === 'pace'}
		<input
			aria-label={key === 'low' ? 'From' : 'To'}
			placeholder="m:ss"
			value={t[key] == null ? '' : speedToPace(t[key], swim)}
			onchange={(e) => {
				setValue(t, key, paceToSpeed(e.currentTarget.value, swim));
				e.currentTarget.value = t[key] == null ? '' : speedToPace(t[key], swim);
			}}
		/>
	{:else}
		<input
			type="number"
			min={LIMITS[t.kind][0]}
			max={LIMITS[t.kind][1]}
			aria-label={key === 'low' ? 'From' : 'To'}
			value={t[key]}
			oninput={(e) => setValue(t, key, e.currentTarget.valueAsNumber || null)}
			onchange={(e) => (e.currentTarget.value = String(t[key] ?? ''))}
		/>
	{/if}
{/snippet}

{#snippet stepRow(s: Step, p: Path, id: number)}
	<div class="row" role="presentation" data-block>
		{@render grip(p, id)}
		<button
			type="button"
			class="summary {s.type}"
			aria-expanded={open === id}
			onclick={() => toggle(p, id)}
		>
			<span class="type">{typeLabel(s)}</span><span class="detail">
				{` · ${detail(s, family)}`}
			</span>
		</button>
		{@render moves(p)}
	</div>
	{#if open === id}
		<div class="editor">
			<Segmented label="Step type" options={[...TYPES]} bind:value={s.type} />
			<div class="line len">
				<Segmented
					label="Length unit"
					options={[...UNITS]}
					bind:value={() => s.length.unit, (u) => setUnit(s, u)}
				/>
				<span class="in">
					<input
						type="text"
						inputmode="decimal"
						aria-label={s.length.unit === 'm' ? 'Meters' : 'Minutes'}
						value={lenOf(s.length)}
						oninput={(e) => typeLen(s.length, e.currentTarget.value)}
						onblur={(e) => (e.currentTarget.value = String(lenOf(s.length)))}
					/>
					<em>{s.length.unit === 'm' ? 'm' : 'min'}</em>
				</span>
			</div>
			<Segmented
				label="Target kind"
				options={[...KINDS]}
				bind:value={() => s.target?.kind ?? 'none', (k) => setKind(s, k)}
			/>
			<Segmented
				label="Target mode"
				options={[...MODES]}
				bind:value={() => s.target?.mode ?? null, (m) => setMode(s, m!)}
			/>
			{#if s.target}
				{@const t = s.target}
				<div class="line" class:abs={t.mode === 'absolute'}>
					{#if t.mode === 'zone'}
						<ZonePicker options={zoneList(t)} bind:value={t.low} />
					{:else}
						{#each ['low', 'high'] as const as key (key)}
							<label class="fld">
								<span class="in">{@render value(t, key)}<em>{ABS_UNIT[t.kind]}</em></span>
							</label>
						{/each}
					{/if}
				</div>
			{/if}
		</div>
	{/if}
{/snippet}

<div class="builder" bind:this={root}>
	{#each view as n, i (n.id)}
		{@const e = ent(n.id)}
		<div class="item" class:dragging={drag?.id === n.id} animate:flip={{ duration: 150 }}>
			{#if e.kind === 'repeat'}
				<div class="repeat">
					<div class="line head" data-block>
						{@render grip([i], n.id)}
						x<input type="number" min="2" max="99" aria-label="Repeat count" bind:value={e.count} />
						<span class="gap"></span>
						{@render moves([i])}
					</div>
					<div class="body">
						{#each n.steps ?? [] as c, j (c.id)}
							<div class="item" class:dragging={drag?.id === c.id} animate:flip={{ duration: 150 }}>
								{@render stepRow(ent(c.id) as Step, [i, j], c.id)}
							</div>
						{/each}
					</div>
				</div>
			{:else}
				{@render stepRow(e, [i], n.id)}
			{/if}
		</div>
	{/each}
	<div class="add">
		<Button onclick={() => steps.push(newStep(plain(), family))}>+ Step</Button>
		<Button onclick={() => steps.push(newRepeat())}>+ Repeat</Button>
	</div>
	{#if drag}
		{@const e = ent(drag.id)}
		<div
			class="float {e.kind === 'step' ? e.type : ''}"
			style:left="{drag.x - drag.ox}px"
			style:top="{drag.y - drag.oy}px"
			style:width="{drag.w}px"
		>
			{label(drag.id)}
		</div>
	{/if}
</div>

<style>
	.builder,
	.editor,
	.repeat,
	.body {
		display: grid;
		grid-template-columns: minmax(0, 1fr); /* or a wide field widens the dialog */
		gap: var(--space-1);
	}
	/* or the five step types do not fit one row on desktop */
	.editor :global(.track button) {
		padding-inline: 5px;
	}
	.editor {
		padding: var(--space-2);
		background: var(--surface-2);
		border-radius: var(--radius);
	}
	.repeat {
		padding: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	.head {
		padding: var(--space-1);
		background: var(--surface-2);
		border-radius: var(--radius-sm);
	}
	.body {
		margin-left: var(--space-3);
		padding-left: var(--space-2);
		border-left: 2px solid var(--border);
	}
	.row,
	.line {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		flex-wrap: wrap;
	}
	.gap {
		flex: 1;
	}
	.row {
		flex-wrap: nowrap;
	}
	.line.abs {
		flex-wrap: nowrap;
	}
	.in {
		position: relative;
		display: inline-flex;
		align-items: center;
	}
	.in input {
		padding-right: 3em;
		box-sizing: border-box;
		width: 10em;
	}
	.fld {
		flex: 1;
		min-width: 0;
	}
	.fld .in,
	.fld .in input {
		width: 100%;
	}
	.in input[type='number'] {
		appearance: textfield; /* the spinner would eat the digits */
	}
	.in input::-webkit-inner-spin-button,
	.in input::-webkit-outer-spin-button {
		appearance: none;
		margin: 0;
	}
	.in em {
		position: absolute;
		right: var(--space-2);
		font-style: normal;
		font-size: var(--text-sm);
		color: var(--muted);
		pointer-events: none;
	}
	.summary {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		--bar: var(--primary);
		flex: 1;
		text-align: left;
		font: inherit;
		padding: var(--space-1) var(--space-2);
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-left: 4px solid var(--bar);
		border-radius: var(--radius-sm);
		cursor: pointer;
	}
	.add {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-1);
	}
	.add :global(button) {
		width: 100%;
	}
	.detail {
		color: var(--muted);
	}
	.warmup {
		--bar: var(--step-warmup, var(--primary));
	}
	.interval {
		--bar: var(--step-interval, var(--warning));
	}
	.rest {
		--bar: var(--step-rest, var(--muted));
	}
	.cooldown {
		--bar: var(--step-cooldown, var(--success));
	}
	.other {
		--bar: var(--step-other, var(--muted));
	}
	.fld {
		display: grid;
		gap: 2px;
	}
	.handle {
		cursor: grab;
		color: var(--muted);
		user-select: none;
		touch-action: none;
	}
	.dragging {
		opacity: 0.35;
		filter: grayscale(1);
	}
	.float {
		--bar: var(--primary);
		position: fixed;
		z-index: 100;
		box-sizing: border-box;
		pointer-events: none;
		padding: var(--space-1) var(--space-2);
		background: var(--surface-2);
		border: 1px solid var(--border);
		border-left: 4px solid var(--bar);
		border-radius: var(--radius-sm);
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.5);
		cursor: grabbing;
	}
	input[type='number']:not(.in input),
	input[type='text']:not(.in input) {
		width: 6em;
	}
	@media (max-width: 767px), (max-height: 480px) {
		.body {
			margin-left: 0;
		}
		/* the toggle keeps its labels in one row, the field takes the rest */
		.len > :global(.track) {
			flex: 0 0 auto;
		}
		.len .in {
			flex: 1 1 5em;
		}
		.len .in input {
			width: 100%;
		}
		.row :global(.btn),
		.head :global(.btn) {
			height: 44px;
		}
	}
</style>
