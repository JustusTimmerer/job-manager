import { useCallback, useRef, useState } from 'react';

export interface PageError {
  id: number;
  message: string;
}

export function usePageErrors() {
  const [errors, setErrors] = useState<PageError[]>([]);
  const lastId = useRef(0);
  // Stable, because the dialog queue and its event stream depend on it.
  const report = useCallback((message: string) => {
    lastId.current += 1;
    const id = lastId.current;
    setErrors((current) => [...current, { id, message }]);
  }, []);
  const dismiss = (id: number) =>
    setErrors((current) => current.filter((error) => error.id !== id));
  return { errors, report, dismiss };
}
