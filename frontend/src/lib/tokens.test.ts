import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*#([0-9a-f]{6})`))![1];

function luminance(hex: string) {
	const [r, g, b] = [0, 2, 4].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: string, b: string) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

const bgs = ['bg', 'surface', 'surface-2'];
const pairs = (names: string[]) => names.flatMap((n) => bgs.map((b) => [n, b]));

test.each(pairs(['text', 'muted', 'primary', 'accent', 'success', 'danger', 'warning']))(
	'contrast: %s on %s is >= 4.5:1',
	(name, bg) => {
		// spec: app-shell / Dark theme / Contrast, Semantic colors are readable
		expect(contrast(token(name), token(bg))).toBeGreaterThanOrEqual(4.5);
	}
);

test('contrast: --on-primary on --primary is >= 4.5:1', () => {
	// spec: app-shell / Dark theme / Primary button label is readable
	expect(contrast(token('on-primary'), token('primary'))).toBeGreaterThanOrEqual(4.5);
});

test('dark theme is the default appearance', () => {
	// spec: app-shell / Dark theme / Default appearance
	expect(css).toMatch(/color-scheme:\s*dark/);
	expect(css).toMatch(/body\s*{[^}]*background:\s*var\(--bg\)[^}]*color:\s*var\(--text\)/);
	const layout = readFileSync(new URL('../routes/+layout.svelte', import.meta.url), 'utf8');
	expect(layout).toContain("import '#lib/tokens.css'");
});

const chartNames = [
	'chart-1',
	'chart-2',
	'chart-3',
	'chart-4',
	'chart-5',
	'chart-6',
	'chart-fitness',
	'chart-fatigue',
	'chart-form',
	'chart-load',
	'metric-hr',
	'metric-power',
	'metric-elevation',
	'metric-cadence',
	'metric-stride',
	'band-excellent',
	'band-good',
	'band-average',
	'band-fair',
	'band-poor',
	'sport-ride',
	'sport-run',
	'sport-swim',
	'sport-gym',
	'sport-racket',
	'sport-target',
	'sport-orienteering',
	'sport-other',
	'step-warmup',
	'step-cooldown',
	'step-rest',
	...[1, 2, 3, 4, 5, 6, 7].map((n) => `zone-${n}`)
];

test.each(pairs(chartNames))('contrast: %s on %s is >= 3:1', (name, bg) => {
	// spec: app-shell / Dark theme / Chart and sport colors are distinguishable from the background
	expect(contrast(token(name), token(bg))).toBeGreaterThanOrEqual(3);
});

test.each(['race-a', 'race-b', 'race-c', 'trip', 'camp', 'illness', 'other'])(
	'contrast: day number on --event-%s is >= 4.5:1',
	(name) => {
		// spec: season-plan / Event colors in the calendar (design D3)
		expect(contrast(token('bg'), token(`event-${name}`))).toBeGreaterThanOrEqual(4.5);
	}
);

test('fonts are bundled, not fetched from a third party', () => {
	// spec: app-shell / Typography / Fonts work offline
	const layout = readFileSync(new URL('../routes/+layout.svelte', import.meta.url), 'utf8');
	expect(layout).toContain("import '@fontsource-variable/space-grotesk'");
	expect(layout).toContain("import '@fontsource-variable/jetbrains-mono'");
	expect(css).not.toMatch(/https?:\/\//);
});

test('.num uses the mono font with tabular digits', () => {
	// spec: app-shell / Typography / Numbers align in columns
	expect(css).toMatch(/\.num\s*{[^}]*var\(--font-mono\)[^}]*tabular-nums/);
});

test('no CSS file under src references a remote URL', () => {
	// spec: app-shell / Typography / Fonts work offline
	const root = new URL('..', import.meta.url);
	const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) =>
		f.endsWith('.css')
	);
	expect(files.length).toBeGreaterThan(0);
	for (const f of files)
		expect(readFileSync(new URL(f, root), 'utf8'), f).not.toMatch(/https?:\/\//);
});

test('placeholders shimmer, and are static with reduced motion', () => {
	// spec: app-shell / Placeholder animation / Reduced motion
	expect(css).toMatch(/\.skeleton\s*{[^}]*animation:\s*skeleton-shimmer/);
	expect(css).toMatch(
		/prefers-reduced-motion:\s*reduce\)\s*{\s*\.skeleton\s*{[^}]*animation:\s*none/
	);
});

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('other pages have a plain background and opaque cards', () => {
	// spec: dashboard / Animated backdrop / Other pages
	expect(read('./ui/Card.svelte')).toContain('background: var(--card-bg, var(--surface))');
	expect(css.match(/--card-bg:/g)).toHaveLength(1);
	expect(css).toMatch(/:root:has\(\.backdrop\)\s*{\s*--card-bg:/);
	const root = new URL('../routes/', import.meta.url);
	const withBackdrop = (readdirSync(root, { recursive: true }) as string[]).filter(
		(f) => f.endsWith('.svelte') && read(`../routes/${f}`).includes('class="backdrop"')
	);
	expect(withBackdrop).toEqual(['+page.svelte']);
});

test('contrast on the backdrop', () => {
	// spec: dashboard / Animated backdrop / Contrast on the backdrop
	const opacity = Number(css.match(/--card-bg:[^;]*var\(--surface\) (\d+)%/)![1]) / 100;
	const glows = [
		...read('../routes/+page.svelte').matchAll(/var\(--([\w-]+)\) (\d+)%, transparent\)/g)
	];
	expect(glows).toHaveLength(3);
	const mix = (top: string, under: string, a: number) =>
		[0, 2, 4]
			.map((i) => {
				const [t, u] = [top, under].map((c) => parseInt(c.slice(i, i + 2), 16));
				return Math.round(a * t + (1 - a) * u)
					.toString(16)
					.padStart(2, '0');
			})
			.join('');
	// brightest: all three gradients at their centres on top of each other
	const behind = glows.reduce(
		(under, [, name, pct]) => mix(token(name), under, Number(pct) / 100),
		token('bg')
	);
	const card = mix(token('surface'), behind, opacity);
	for (const name of ['text', 'muted', 'primary', 'accent', 'success', 'danger', 'warning'])
		expect(contrast(token(name), card), name).toBeGreaterThanOrEqual(4.5);
});
