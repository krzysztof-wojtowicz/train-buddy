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
