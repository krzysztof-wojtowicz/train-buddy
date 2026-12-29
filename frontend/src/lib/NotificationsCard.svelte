<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Message from '#lib/ui/Message.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import Skeleton from '#lib/ui/Skeleton.svelte';
	import {
		getNotifications,
		removeDevice,
		saveDevice,
		saveNotificationTime,
		testNotification
	} from '#lib/api.js';
	import { onReturn } from '#lib/on-return.js';

	const SWITCH: { value: 'off' | 'on'; label: string }[] = [
		{ value: 'off', label: 'Off' },
		{ value: 'on', label: 'On' }
	];

	let unavailable = $state<'install' | 'unsupported'>();
	let publicKey = $state<string>(); // undefined until loaded
	let time = $state('');
	let saved = ''; // the time the server has
	let on = $state(false); // this browser has a subscription and the server has it
	let blocked = $state(false);
	let busy = $state(false);
	let failed = $state('');
	let sent = $state(false);

	const registration = () => navigator.serviceWorker.ready;
	const subscription = async () => (await registration()).pushManager.getSubscription();
	const base64url = (bytes: ArrayBuffer) =>
		btoa(String.fromCharCode(...new Uint8Array(bytes)))
			.replaceAll('+', '-')
			.replaceAll('/', '_')
			.replace(/=+$/, '');

	async function enable(key: string) {
		const { pushManager } = await registration();
		let sub = await pushManager.getSubscription();
		// A server that lost its database has a new key, which the old subscription does not accept.
		const used = sub?.options.applicationServerKey;
		if (sub && (!used || base64url(used) !== key)) {
			await sub.unsubscribe();
			sub = null;
		}
		sub ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
		await saveDevice(sub.toJSON()); // also restores a device the server has lost
		on = true;
	}

	// One action at a time; the controls are disabled meanwhile.
	async function run(error: string, action: () => Promise<void>) {
		busy = true;
		failed = '';
		sent = false;
		try {
			await action();
		} catch {
			failed = error;
		} finally {
			busy = false;
		}
	}

	async function load() {
		if (busy) return;
		await run('Could not load notifications', async () => {
			const settings = await getNotifications();
			time = saved = settings.time;
			publicKey = settings.public_key;
			blocked = Notification.permission === 'denied';
			if (Notification.permission === 'granted' && (await subscription())) {
				await enable(publicKey).catch(() => {
					on = false;
					failed = 'Could not save';
				});
			} else on = false;
		});
	}

	function turn(value: 'off' | 'on' | null) {
		if ((value === 'on') === on) return;
		if (value === 'on') {
			// asked here, in the press itself, as Safari requires
			const permission = Notification.requestPermission();
			void run('Could not save', async () => {
				const answer = await permission;
				blocked = answer === 'denied';
				if (answer === 'granted') await enable(publicKey!);
			});
		} else {
			void run('Could not save', async () => {
				const sub = await subscription();
				if (sub) {
					await removeDevice(sub.endpoint);
					await sub.unsubscribe();
				}
				on = false;
			});
		}
	}

	// On blur: Chromium fires `change` per keystroke, and a partial time may already have passed.
	async function saveTime() {
		time ||= saved; // an emptied field goes back
		if (time === saved) return;
		failed = '';
		const wanted = time;
		try {
			saved = (await saveNotificationTime(wanted)).time;
		} catch {
			if (time !== wanted) return; // a newer change is on its way
			time = saved;
			failed = 'Could not save';
		}
	}

	const test = () =>
		run('Could not send a test', async () => {
			const sub = await subscription();
			const status = sub ? await testNotification(sub.endpoint) : 404;
			if (status === 404) {
				await sub?.unsubscribe(); // so that turning it on makes a new one
				on = false;
				failed = 'Turn notifications on again';
			} else if (status >= 300) throw new Error(`test ${status}`);
			else sent = true;
		});

	onMount(() => {
		// iOS offers push only to the app on the Home Screen
		if (
			/iPhone|iPad|iPod/.test(navigator.userAgent) &&
			!('standalone' in navigator && navigator.standalone)
		)
			unavailable = 'install';
		else if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window))
			unavailable = 'unsupported';
		if (unavailable) return;
		void load();
		return onReturn(() => void load()); // permission may have changed in the system settings
	});
</script>

<Card class="sc" aria-busy={!unavailable && publicKey === undefined && !failed}>
	<h2>Notifications</h2>
	<p>A morning notification with readiness and today's workouts.</p>
	{#if unavailable === 'install'}
		<p class="muted">Add the app to the Home Screen first, then turn notifications on there.</p>
	{:else if unavailable}
		<p class="muted">This browser cannot show notifications here. They need HTTPS.</p>
	{:else if publicKey !== undefined}
		<div class="row">
			<span>This device</span>
			<Segmented
				label="Notifications on this device"
				options={SWITCH}
				disabled={busy || blocked}
				bind:value={() => (on && !blocked ? 'on' : 'off'), turn}
			/>
		</div>
		<label class="row">
			Time
			<input type="time" bind:value={time} onblur={saveTime} />
		</label>
		<div class="row">
			<Button onclick={test} disabled={!on || blocked || busy}>Send a test</Button>
			<span class="muted" role="status">{sent ? 'Sent' : ''}</span>
		</div>
		{#if blocked}
			<p class="muted">
				Notifications are blocked. Allow them for this app in the system settings, or in the site
				settings of the browser.
			</p>
		{/if}
	{:else if !failed}
		<Skeleton w="12rem" />
	{/if}
	{#if failed}<Message kind="error">{failed}</Message>{/if}
</Card>

<style>
	h2 {
		margin: 0 0 var(--space-2);
		font-size: var(--text-md);
	}
	p {
		margin: 0 0 var(--space-2);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
	.muted {
		color: var(--muted);
		font-size: var(--text-sm);
	}
</style>
