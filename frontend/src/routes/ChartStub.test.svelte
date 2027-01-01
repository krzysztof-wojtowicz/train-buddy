<script lang="ts">
	let {
		days,
		dates,
		values,
		label,
		average,
		band,
		color,
		kind,
		scores,
		hours,
		projection,
		onhover,
		onday
	}: {
		days?: unknown[];
		dates?: string[];
		values?: unknown[];
		label?: string;
		average?: unknown[];
		band?: object;
		color?: string;
		kind?: string;
		scores?: unknown[];
		hours?: unknown[];
		projection?: unknown[];
		onhover?: (date: string | null) => void;
		onday?: (i: number | null) => void;
	} = $props();

	let el: HTMLDivElement;
	// tests hover a day with a `hover` event whose detail is the date
	$effect(() => {
		const f = (e: Event) => onhover?.((e as CustomEvent<string | null>).detail);
		el.addEventListener('hover', f);
		const d = (e: Event) => onday?.((e as CustomEvent<number | null>).detail);
		el.addEventListener('day', d);
		return () => {
			el.removeEventListener('hover', f);
			el.removeEventListener('day', d);
		};
	});
</script>

<div
	bind:this={el}
	data-testid="chart"
	data-projection={JSON.stringify(projection ?? null)}
	data-label={label ?? 'fitness'}
	data-n={(days ?? dates)?.length}
	data-values={JSON.stringify(values ?? hours ?? null)}
	data-scores={JSON.stringify(scores ?? null)}
	data-color={color}
	data-kind={kind}
	data-average={JSON.stringify(average ?? null)}
	data-band={JSON.stringify(band ?? null)}
></div>
