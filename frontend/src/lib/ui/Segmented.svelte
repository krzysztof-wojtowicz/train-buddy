<script lang="ts" generics="T extends string | number">
	type Option = { value: T; label: string; title?: string };
	let {
		options,
		value = $bindable(),
		clearable = false,
		label
	}: { options: Option[]; value: T | null; clearable?: boolean; label: string } = $props();

	const pick = (v: T) => (value = v === value && clearable ? null : v);
</script>

<div class="track" role="group" aria-label={label}>
	{#each options as o (o.value)}
		<button
			type="button"
			class:on={o.value === value}
			aria-pressed={o.value === value}
			title={o.title}
			onclick={() => pick(o.value)}
		>
			{o.label}
		</button>
	{/each}
</div>

<style>
	.track {
		display: inline-flex;
		gap: 2px;
		padding: 2px;
		background: var(--surface-2);
		border-radius: var(--radius);
	}
	button {
		border: 0;
		background: transparent;
		color: var(--muted);
		font: inherit;
		font-size: var(--text-sm);
		padding: 4px 10px;
		border-radius: var(--radius-sm);
		cursor: pointer;
	}
	button.on {
		background: var(--surface);
		color: var(--text);
	}
	button:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 2px;
	}
</style>
