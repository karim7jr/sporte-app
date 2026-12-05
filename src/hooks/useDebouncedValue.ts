import { useEffect, useState } from 'react';

export const DEFAULT_DEBOUNCE_MS = 320;

export function useDebouncedValue<T>(
  value: T,
  delayMs: number = DEFAULT_DEBOUNCE_MS
): T {
  const effectiveDelay = Math.max(300, delayMs);
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, effectiveDelay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, effectiveDelay]);

  return debounced;
}
