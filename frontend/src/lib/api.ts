export async function fetchHealth(): Promise<boolean> {
	try {
		return (await fetch('/api/health', { signal: AbortSignal.timeout(3000) })).ok;
	} catch {
		return false;
	}
}
