// App-shell caching only. API requests are never intercepted or cached.
const CACHE = 'shell-v1';

self.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CACHE).then((c) => c.add('/')));
	self.skipWaiting();
});

self.addEventListener('activate', (e) => {
	e.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			// so that a press on a notification can also move the window of the first visit
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (e) => {
	const url = new URL(e.request.url);
	if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
	e.respondWith(
		fetch(e.request)
			.then((res) => {
				if (res.ok) {
					const copy = res.clone();
					caches.open(CACHE).then((c) => c.put(e.request, copy));
				}
				return res;
			})
			.catch(() => caches.match(e.request).then((r) => r ?? caches.match('/')))
	);
});

// Always shows something: Safari withdraws the permission after a push without a notification.
self.addEventListener('push', (e) => {
	let data = {};
	try {
		data = e.data?.json() ?? {};
	} catch {
		// unreadable: the default title below
	}
	e.waitUntil(
		self.registration.showNotification(data.title ?? 'train-buddy', {
			body: data.body ?? '',
			icon: '/icon-192.png'
		})
	);
});

self.addEventListener('notificationclick', (e) => {
	e.notification.close();
	const open = () => self.clients.openWindow('/today');
	e.waitUntil(
		self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(([win]) =>
			// navigate() rejects for a window this worker does not control
			win ? win.focus().then((w) => w.navigate('/today')).catch(open) : open()
		)
	);
});
