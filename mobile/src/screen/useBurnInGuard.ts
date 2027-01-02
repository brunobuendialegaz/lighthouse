import { useEffect, useState } from 'react';

const INTERVAL_MS = 3 * 60_000;
const OFFSETS = [
  [0, 0],
  [2, 2],
  [-2, 2],
  [-2, -2],
  [2, -2],
  [0, 2],
  [0, -2],
  [2, 0],
  [-2, 0],
] as const;

export function useBurnInGuard(enabled = true): { offsetX: number; offsetY: number } {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % OFFSETS.length);
    }, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [enabled]);

  const [offsetX, offsetY] = OFFSETS[enabled ? index : 0];
  return { offsetX, offsetY };
}
