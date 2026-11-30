import { useEffect, useState } from 'react';

export function useTimedMessage(durationMilliseconds: number) {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(
      () => setMessage(null),
      durationMilliseconds,
    );
    return () => window.clearTimeout(timer);
  }, [message, durationMilliseconds]);
  return [message, setMessage] as const;
}
