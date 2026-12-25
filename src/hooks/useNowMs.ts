import { useEffect, useState } from 'react';

const DEFAULT_TICK_INTERVAL_MS = 1000;

export function useNowMs(enabled = true, intervalMs = DEFAULT_TICK_INTERVAL_MS): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => clearInterval(id);
  }, [enabled, intervalMs]);

  return nowMs;
}
