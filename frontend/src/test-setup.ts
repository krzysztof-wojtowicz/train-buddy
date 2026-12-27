// Tests never hit the network: a stray fetch (unstubbed, or after unstubAllGlobals) fails loudly.
globalThis.fetch = (input) => Promise.reject(new Error(`unmocked fetch: ${input as string}`));

// happy-dom rejects `finished` when a running transition is cancelled (e.g. on unmount); browsers do not surface it.
// eslint-disable-next-line @typescript-eslint/unbound-method -- re-applied with the right this below
const animate = Element.prototype.animate;
if (animate)
	Element.prototype.animate = function (...args: Parameters<typeof animate>) {
		const a = animate.apply(this, args);
		a.finished.catch(() => {});
		return a;
	};

// happy-dom has no Popover API: showing and hiding only fire `toggle`, as light dismiss would.
if (typeof HTMLElement === 'function' && !('showPopover' in HTMLElement.prototype)) {
	const toggle = (el: HTMLElement, newState: 'open' | 'closed') =>
		el.dispatchEvent(Object.assign(new Event('toggle'), { newState }));
	Object.assign(HTMLElement.prototype, {
		showPopover(this: HTMLElement) {
			toggle(this, 'open');
		},
		hidePopover(this: HTMLElement) {
			toggle(this, 'closed');
		}
	});
}
