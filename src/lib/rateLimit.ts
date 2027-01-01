/**
 * Sliding-window limit kept in memory. Each server instance counts separately,
 * so this slows abuse down rather than stopping it completely.
 */
export function createRateLimiter(limit: number, windowMs: number, maxKeys = 5000) {
  const hits = new Map<string, number[]>();
  return (key: string, now = Date.now()): { ok: boolean; retryAfter: number } => {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    const ok = recent.length < limit;
    if (ok) recent.push(now);
    hits.delete(key);
    hits.set(key, recent);
    if (hits.size > maxKeys) hits.delete(hits.keys().next().value!);
    return { ok, retryAfter: ok ? 0 : Math.ceil((windowMs - (now - recent[0]!)) / 1000) };
  };
}
