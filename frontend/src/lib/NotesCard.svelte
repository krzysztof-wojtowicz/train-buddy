<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Num from '#lib/ui/Num.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import { getAthleteNotes, saveAthleteNotes } from '#lib/api.js';
	import { onReturn } from '#lib/on-return.js';

	const MAX = 4000;
	const COUNT_FROM = 3600;

	let stored = $state<string | null>(null); // null until loaded
	let draft = $state('');
	let loadFailed = $state(false);
	let saveFailed = $state(false);
	let saving = $state(false);
	let saved = $state(false);
	const dirty = $derived(stored !== null && draft !== stored);
	let saves = 0; // a load that started before a save must not bring the old text back

	async function load() {
		if (dirty || saving) return;
		const at = saves;
		try {
			const { text } = await getAthleteNotes();
			// Typing or saving may have started while the request was out.
			if (dirty || at !== saves) return;
			if (text !== stored) saved = false;
			stored = draft = text;
			loadFailed = false;
		} catch {
			if (stored === null) loadFailed = true;
		}
	}

	async function save() {
		const sent = draft;
		saving = true;
		saves++;
		saveFailed = false;
		try {
			stored = (await saveAthleteNotes(sent)).text;
			saved = draft === sent;
		} catch {
			saveFailed = true;
		} finally {
			saving = false;
		}
	}

	onMount(() => {
		void load();
		return onReturn(() => void load());
	});
</script>

<Card class="sc" aria-busy={stored === null && !loadFailed}>
	<div class="head">
		<h2 id="notes-title">Athlete notes</h2>
		<span class="help" id="notes-help">Notes for agents</span>
	</div>
	{#if stored !== null}
		<textarea
			aria-labelledby="notes-title"
			aria-describedby="notes-help"
			rows="8"
			maxlength={MAX}
			placeholder="For example: at most 8 h a week, no training on Fridays, padel on Tuesdays, sore left knee."
			bind:value={draft}
			oninput={() => (saved = saveFailed = false)}></textarea>
		{#if draft.length >= COUNT_FROM}
			<p class="help"><Num value={`${draft.length} / ${MAX}`} /></p>
		{/if}
		{#if saveFailed}<Message kind="error">Could not save notes</Message>{/if}
		<div class="actions">
			<Button variant="primary" onclick={save} disabled={!dirty || saving}>Save</Button>
			<span class="help" role="status">{saved ? 'Saved' : ''}</span>
		</div>
	{:else if loadFailed}
		<Message kind="error">Could not load notes</Message>
	{:else}
		<div class="skeletons">
			<Skeleton w="100%" h="8rem" /><Skeleton w="14rem" /><Skeleton w="4rem" h="2rem" />
		</div>
	{/if}
</Card>

<style>
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	h2 {
		margin: 0;
		font-size: var(--text-md);
	}
	textarea {
		display: block;
		box-sizing: border-box;
		width: 100%;
		padding-block: var(--space-1);
		resize: vertical;
	}
	.head .help {
		margin: 0;
	}
	.help {
		margin: var(--space-1) 0;
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}
	.skeletons {
		display: grid;
		gap: var(--space-2);
	}
</style>
