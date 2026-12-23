import type { Repeat, Step, Target, ZoneBand } from './api';

export type Entry = Step | Repeat;
// [i] is a top-level entry, [i, j] a step inside the repeat at i.
export type Path = number[];

const LABEL = {
	warmup: 'Warm up',
	interval: 'Interval',
	rest: 'Rest',
	cooldown: 'Cool down',
	steady: 'Steady',
	other: 'Other'
};
const UNIT = { hr: 'HR', pace: 'pace', power: '' };

export const defaultKind = (family: string): Target['kind'] =>
	family === 'run' || family === 'swim' ? 'pace' : family === 'ride' ? 'power' : 'hr';

// "m:ss" per km (per 100 m for swim) <-> speed in m/s.
export function paceToSpeed(text: string, swim: boolean): number | null {
	const m = /^(\d+):([0-5]\d)$/.exec(text.trim());
	const secs = m ? +m[1] * 60 + +m[2] : 0;
	return secs ? (swim ? 100 : 1000) / secs : null;
}

export function speedToPace(speed: number, swim: boolean): string {
	const secs = Math.round((swim ? 100 : 1000) / speed);
	return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
}

function length(l: Step['length']): string {
	const { unit, value } = l;
	if (unit === 'm') return value % 1000 ? `${value} m` : `${value / 1000} km`;
	const h = Math.floor(value / 3600);
	const min = Math.floor((value % 3600) / 60);
	const s = value % 60;
	const t = [h && `${h} h`, min && `${min} min`, s && `${s} s`].filter(Boolean).join(' ');
	return unit === 'lap' ? `${t} until lap` : t;
}

function target(t: Target, swim: boolean): string {
	const unit = UNIT[t.kind];
	const vals = [t.low, ...(t.high === null ? [] : [t.high])];
	if (t.mode === 'zone') return `${vals.map((v) => `Z${v}`).join('-')} ${unit}`.trim();
	if (t.kind !== 'pace') return `${vals.join('-')} ${UNITS[t.kind]}`;
	return `${vals.map((v) => speedToPace(v, swim)).join('-')} /${swim ? '100m' : 'km'}`;
}

const UNITS = { hr: 'bpm', power: 'W' };

// "Z2 · 158-167 bpm"; pace bounds are speeds, so the faster bound comes second. Open ends read "+"/"<".
export function zoneLabel(z: ZoneBand, kind: Target['kind'], family: string): string {
	const swim = family === 'swim';
	const head = `Z${z.zone} · `;
	if (kind === 'pace') {
		const unit = ` /${swim ? '100m' : 'km'}`;
		const slow = z.low > 0 ? speedToPace(z.low, swim) : null;
		const fast = z.high === null ? null : speedToPace(z.high, swim);
		return head + (slow && fast ? `${slow}-${fast}` : slow ? `<${slow}` : `>${fast}`) + unit;
	}
	return `${head}${z.low}${z.high === null ? '+' : `-${z.high}`} ${UNITS[kind]}`;
}

export const typeLabel = (s: Step): string => LABEL[s.type];
// Length and target, without the type.
export const detail = (s: Step, family: string): string =>
	[length(s.length), s.target && target(s.target, family === 'swim')].filter(Boolean).join(' · ');
export const summary = (s: Step, family: string): string =>
	`${LABEL[s.type]} · ${detail(s, family)}`;

const step = (type: Step['type'], value: number): Step => ({
	kind: 'step',
	type,
	length: { unit: 's', value },
	target: null
});

// The first step is a 15-minute warm-up at zone 1 of power for rides, of heart rate otherwise.
export const warmup = (family = ''): Step => ({
	...step('warmup', 900),
	target: { kind: family === 'ride' ? 'power' : 'hr', mode: 'zone', low: 1, high: null }
});

// Copies the previous step (the last one of a trailing repeat), else the default warm-up.
export function newStep(steps: Entry[], family = ''): Step {
	const last = steps.at(-1);
	const prev = last?.kind === 'repeat' ? last.steps.at(-1) : last;
	return prev ? structuredClone(prev) : warmup(family);
}

export const newRepeat = (): Repeat => ({
	kind: 'repeat',
	count: 5,
	steps: [step('interval', 180), step('rest', 120)]
});

type Moved = { items: Entry[]; path: Path };

// Removes the entry at `from`, then inserts it so it ends up at `to`.
// No-op when a repeat would enter a repeat or be left empty.
export function moveTo(items: Entry[], from: Path, to: Path): Moved {
	const keep = { items, path: from };
	const src = from.length === 2 ? (items[from[0]] as Repeat).steps : items;
	const e = src[from.at(-1)!];
	if (e.kind === 'repeat' && to.length === 2) return keep;
	if (from.length === 2 && src.length === 1 && !(to.length === 2 && to[0] === from[0])) return keep;
	const out = structuredClone(items);
	const take = from.length === 2 ? (out[from[0]] as Repeat).steps : out;
	take.splice(from.at(-1)!, 1);
	const dst = to.length === 2 ? (out[to[0]] as Repeat).steps : out;
	dst.splice(to.at(-1)!, 0, e);
	return { items: out, path: to };
}

export function moveUp(items: Entry[], path: Path): Moved {
	const [i, j] = path;
	if (path.length === 2) return j > 0 ? moveTo(items, path, [i, j - 1]) : moveTo(items, path, [i]);
	const prev = items[i - 1];
	if (!prev) return { items, path };
	return prev.kind === 'repeat' && items[i].kind === 'step'
		? moveTo(items, path, [i - 1, prev.steps.length])
		: moveTo(items, path, [i - 1]);
}

export function moveDown(items: Entry[], path: Path): Moved {
	const [i, j] = path;
	if (path.length === 2) {
		const n = (items[i] as Repeat).steps.length;
		return j < n - 1 ? moveTo(items, path, [i, j + 1]) : moveTo(items, path, [i + 1]);
	}
	const next = items[i + 1];
	if (!next) return { items, path };
	return next.kind === 'repeat' && items[i].kind === 'step'
		? moveTo(items, path, [i, 0])
		: moveTo(items, path, [i + 1]);
}
