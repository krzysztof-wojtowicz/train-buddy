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
	...[1, 2, 3, 4, 5].map((n) => `rating-${n}`),
	'sport-ride',
	'sport-run',
	'sport-swim',
	'sport-gym',
	'sport-racket',
	'sport-target',
	'sport-orienteering',
	'sport-other',
	'sport-winter',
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
		// spec: planner / Event ribbons (colors)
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

const components = () =>
	readdirSync('src', { recursive: true, encoding: 'utf8' })
		.filter((f) => /\.(svelte|css)$/.test(f) && !f.includes('.test.'))
		.map((f) => [f, readFileSync(`src/${f}`, 'utf8')] as const);

test('no bordered card lies inside another card', () => {
	// spec: app-shell / Restrained visual style / No box in a box
	for (const [file, text] of components()) {
		let depth = 0;
		for (const [tag] of text.matchAll(/<\/?Card\b(?:[^>"{]|"[^"]*"|\{[^}]*\})*>/g)) {
			if (tag.startsWith('</')) depth--;
			else {
				expect(depth, file).toBe(0);
				if (!tag.endsWith('/>')) depth++;
			}
		}
	}
	// the rows inside the Goals card are no boxes either
	expect(readFileSync('src/lib/GoalsCard.svelte', 'utf8')).not.toMatch(/\sli \{[^}]*border:/);
});

test('labels are in sentence case', () => {
	// spec: app-shell / Restrained visual style / Labels
	for (const [file, text] of components())
		expect(text, file).not.toMatch(/text-transform:\s*(uppercase|capitalize)/);
});

test('narrow daily bars show the day number only', () => {
	// spec: stats / Volume by day for short ranges (labels never overlap)
	const text = readFileSync('src/lib/WeeklyVolume.svelte', 'utf8');
	expect(text).toMatch(/@container \(max-width: [\d.]+rem\) \{\s*\.month \{\s*display: none/);
});

test('chart legends show no value while no point is hovered or picked', () => {
	// spec: health / Metric cards (idle legends show names only)
	expect(readFileSync('src/lib/tokens.css', 'utf8')).toMatch(
		/\n\.uplot:not\(\.u-picked\) \.u-legend \.u-value \{\s*visibility: hidden;/
	);
});

// selectors with :hover that no `@media (hover: hover)` block encloses
function unguardedHover(style: string) {
	const found: string[] = [];
	const open: string[] = [];
	for (const [, head, brace] of style
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.matchAll(/([^{};]*)([{};])/g)) {
		if (brace === '}') open.pop();
		if (brace !== '{') continue;
		if (head.includes(':hover') && !open.some((h) => /@media[^{]*\(hover: hover\)/.test(h)))
			found.push(head.trim());
		open.push(head);
	}
	return found;
}

test('no unguarded hover style', () => {
	// spec: app-shell / No hover effects on touch screens / No unguarded hover style, Scroll over cards
	// spec: app-shell / Shared cards / Clickable card hover
	expect(unguardedHover('a { x: 1; } a:hover { x: 2; }')).toEqual(['a:hover']);
	expect(unguardedHover('@media (hover: hover) { a:hover { x: 2; } } b:hover {}')).toEqual([
		'b:hover'
	]);
	for (const [file, text] of components()) {
		const style = file.endsWith('.css') ? text : (text.split('<style>')[1] ?? '');
		expect(unguardedHover(style), file).toEqual([]);
	}
});
