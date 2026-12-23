// Tests never hit the network: a stray fetch (unstubbed, or after unstubAllGlobals) fails loudly.
globalThis.fetch = (input) => Promise.reject(new Error(`unmocked fetch: ${input as string}`));
