<script lang="ts">
	import { onMount } from 'svelte';
	import Card from '#lib/ui/Card.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import { onReturn } from '#lib/on-return.js';
	import { getCheckIn, saveCheckIn, type CheckInIn } from '#lib/api.js';

	let { date, onsaved }: { date: string; onsaved: () => void } = $props();
	// Captured: a queued save may run after a new day has replaced this form.
	// svelte-ignore state_referenced_locally
	const day = date;

	const QUESTIONS = [
		{ key: 'energy', label: 'Energy', low: 'Empty', high: 'Full' },
		{ key: 'soreness', label: 'Soreness', low: 'None', high: 'Severe' },
		{ key: 'stress', label: 'Stress', low: 'Calm', high: 'Very high' },
		{ key: 'mood', label: 'Mood', low: 'Bad', high: 'Great' }
	] as const;
	const STEPS = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));
	const ALCOHOL = [
		{ value: 0, label: 'None' },
		{ value: 1, label: 'Some' },
		{ value: 2, label: 'A lot' }
	];
	const pick = ({ energy, soreness, stress, mood, alcohol, note }: CheckInIn): CheckInIn => ({
		energy,
		soreness,
		stress,
		mood,
		alcohol,
		note
	});

	let draft = $state<CheckInIn>(); // shown, and undefined until loaded
	let loadFailed = $state(false);
	let saveFailed = $state(false);
	let stored: CheckInIn; // the last saved
	let sending = false;
	let saves = 0; // a load that started before a save must not bring the old answers back

	// One save at a time: overlapping PUTs could land out of order. Each sends the latest state.
	async function save() {
		saveFailed = false;
		if (sending || !draft) return;
		sending = true;
		try {
			while (JSON.stringify(pick(draft)) !== JSON.stringify(stored)) {
				const body = pick(draft);
				saves++;
				await saveCheckIn(day, body);
				stored = body;
				onsaved();
			}
		} catch {
			saveFailed = true;
			// The typed note stays, so that it is not lost; leaving the field again retries it.
			draft = { ...stored, note: draft.note };
		} finally {
			sending = false;
		}
	}

	const busy = () => sending || (!!draft && draft.note !== stored.note);

	// Also on return: the day may have been saved on another device.
	async function load() {
		if (busy()) return;
		const at = saves;
		try {
			const c = await getCheckIn(day);
			if (busy() || at !== saves) return;
			stored = pick(c);
			draft = pick(c);
		} catch {
			// No form without the stored day: saving would replace it with empty answers.
			if (!draft) loadFailed = true;
		}
	}

	onMount(() => {
		void load();
		const stop = onReturn(() => void load());
		return () => {
			stop();
			void save(); // a note not yet blurred; sends nothing when all is saved
		};
	});
</script>

<Card aria-busy={!draft && !loadFailed}>
	<h2>Check-in</h2>
	{#if draft}
		<div class="questions">
			{#each QUESTIONS as q (q.key)}
				<div class="question">
					<span>{q.label}</span>
					<div class="scale">
						<small>{q.low}</small>
						<Segmented
							label={q.label}
							options={STEPS}
							clearable
							bind:value={
								() => draft![q.key],
								(v) => {
									draft![q.key] = v;
									void save();
								}
							}
						/>
						<small>{q.high}</small>
					</div>
				</div>
			{/each}
			<div class="question">
				<span>Alcohol yesterday</span>
				<Segmented
					label="Alcohol yesterday"
					options={ALCOHOL}
					clearable
					bind:value={
						() => draft!.alcohol,
						(v) => {
							draft!.alcohol = v;
							void save();
						}
					}
				/>
			</div>
		</div>
		<textarea
			aria-label="Note"
			rows="2"
			maxlength="500"
			placeholder="Note"
			bind:value={draft.note}
			onblur={save}></textarea>
		{#if saveFailed}<Message kind="error">Could not save</Message>{/if}
	{:else if loadFailed}
		<Message kind="error">Could not load the check-in</Message>
	{:else}
		<div class="skeletons"><Skeleton h="2rem" /><Skeleton h="2rem" /><Skeleton h="2rem" /></div>
	{/if}
</Card>

<style>
	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-md);
	}
	.questions {
		container-type: inline-size;
	}
	.question {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1) var(--space-2);
		margin-bottom: var(--space-2);
	}
	/* fixed end columns line the four scales up */
	.scale {
		display: grid;
		grid-template-columns: minmax(0, 4rem) max-content minmax(0, 4rem);
		align-items: center;
		gap: var(--space-2);
	}
	/* all four or none: the longest label alone must not drop its scale to a second line */
	@container (max-width: 25rem) {
		.question {
			flex-direction: column;
			align-items: stretch;
		}
		.scale {
			grid-template-columns: 4rem minmax(0, 1fr) 4rem;
		}
		.question :global(.track) {
			width: 100%;
		}
	}
	small {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	small:first-child {
		text-align: right;
	}
	textarea {
		display: block;
		box-sizing: border-box;
		width: 100%;
		padding-block: var(--space-1);
		resize: vertical;
	}
	.skeletons {
		display: grid;
		gap: var(--space-2);
	}
</style>
