<script lang="ts">
	import { onMount } from 'svelte';
	import { isoDate } from '#lib/locale.js';
	import Card from '#lib/ui/Card.svelte';
	import DateRangePicker from '#lib/ui/DateRangePicker.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import { getAthleteProfile, saveAthleteProfile, type AthleteProfile } from '#lib/api.js';

	const SEXES = [
		{ value: 'male' as const, label: 'Male' },
		{ value: 'female' as const, label: 'Female' }
	];

	let stored = $state<AthleteProfile | null>(null); // null until loaded
	let birth = $state('');
	let sex = $state<AthleteProfile['sex']>(null);
	let loadFailed = $state(false);
	let saveFailed = $state(false);
	let queue = Promise.resolve(); // saves go out in the order they were made
	let saves = 0;

	const show = (p: AthleteProfile) => ((birth = p.birth_date ?? ''), (sex = p.sex));

	function save() {
		const body = { birth_date: birth || null, sex };
		const mine = ++saves;
		queue = queue.then(async () => {
			if (body.birth_date === stored!.birth_date && body.sex === stored!.sex) return;
			try {
				stored = await saveAthleteProfile(body);
				saveFailed = false;
			} catch {
				saveFailed = true;
				// a later change stays on screen: its own save decides
				if (mine === saves) show(stored!);
			}
		});
	}

	onMount(() => {
		getAthleteProfile().then(
			(p) => (show(p), (stored = p)),
			() => (loadFailed = true)
		);
	});
</script>

<Card class="sc" id="athlete" aria-busy={!stored && !loadFailed}>
	<h2>Athlete</h2>
	{#if stored}
		<div class="fields">
			<span>Birth date</span>
			<DateRangePicker
				single
				years
				max={isoDate(new Date())}
				label="Birth date"
				empty="Not set"
				bind:from={() => birth, (d) => ((birth = d), save())}
				bind:to={() => birth, () => {}}
			/>
			<span>Sex</span>
			<div>
				<Segmented
					label="Sex"
					options={SEXES}
					clearable
					bind:value={() => sex, (v) => ((sex = v), save())}
				/>
			</div>
		</div>
		{#if saveFailed}<Message kind="error">Could not save</Message>{/if}
		<p>Used to rate VO2 max and as the start of the week picker.</p>
	{:else if loadFailed}
		<Message kind="error">Could not load the profile</Message>
	{:else}
		<div class="skeletons"><Skeleton w="14rem" h="2rem" /><Skeleton w="12rem" h="2rem" /></div>
	{/if}
</Card>

<style>
	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-md);
	}
	.fields {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		justify-items: start;
		gap: var(--space-2) var(--space-3);
		margin-bottom: var(--space-2);
	}
	p {
		margin: 0;
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.skeletons {
		display: grid;
		gap: var(--space-2);
	}
</style>
