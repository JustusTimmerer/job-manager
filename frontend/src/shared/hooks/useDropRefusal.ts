import { createContext, useContext } from 'react';

// What a dialog says when a file is dropped on it. Without a provider, a
// dialog leaves file drags alone.
export const DropRefusalContext = createContext<string | null>(null);

export function useDropRefusal(): string | null {
  return useContext(DropRefusalContext);
}
