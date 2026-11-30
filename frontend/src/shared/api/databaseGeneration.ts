// The server names the database that it serves. A page that read one
// database must not show or change another one, so it loads again when the
// name changes.
export const GENERATION_HEADER = 'X-Database-Generation';

let known: string | null = null;
let onReplaced: () => void = () => undefined;

export function watchDatabaseReplacement(replaced: () => void) {
  onReplaced = replaced;
  return () => {
    onReplaced = () => undefined;
  };
}

export function noteDatabaseGeneration(generation: string | null) {
  if (!generation) return;
  if (known === null) known = generation;
  else if (generation !== known) onReplaced();
}

export function reportDatabaseReplaced() {
  onReplaced();
}

export function sendDatabaseGeneration(headers: Headers) {
  if (known !== null) headers.set(GENERATION_HEADER, known);
}

export function forgetDatabaseGeneration() {
  known = null;
  onReplaced = () => undefined;
}
