import { readFileSync } from 'node:fs';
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

test.each(['text', 'text-muted', 'accent'])(
	'contrast: %s on base background is >= 4.5:1',
	(name) => {
		// spec: app-shell / Dark theme / Contrast
		expect(contrast(token(name), token('bg'))).toBeGreaterThanOrEqual(4.5);
	}
);

test('dark theme is the default appearance', () => {
	// spec: app-shell / Dark theme / Default appearance
	expect(css).toMatch(/color-scheme:\s*dark/);
	expect(css).toMatch(/body\s*{[^}]*background:\s*var\(--bg\)[^}]*color:\s*var\(--text\)/);
	const layout = readFileSync(new URL('../routes/+layout.svelte', import.meta.url), 'utf8');
	expect(layout).toContain("import '#lib/tokens.css'");
});

test.each(['chart-fitness', 'chart-fatigue', 'chart-form', 'chart-load'])(
	'contrast: %s on base background is >= 3:1',
	(name) => {
		// spec: dashboard / Fitness chart (graphical elements, 3:1)
		expect(contrast(token(name), token('bg'))).toBeGreaterThanOrEqual(3);
	}
);
