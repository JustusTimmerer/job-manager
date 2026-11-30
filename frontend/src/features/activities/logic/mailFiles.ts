export const isMailFileName = (name: string) => /\.(msg|eml)$/i.test(name);

export const isMailFile = (file: File) => isMailFileName(file.name);

// Names the dropped files that are not mails, or null when all are.
export function leftOutFiles(files: File[]): string | null {
  const names = files
    .filter((file) => !isMailFile(file))
    .map((file) => file.name);
  if (names.length === 0) return null;
  const list = names.join(', ');
  return names.length === 1
    ? `${list} is not a mail file and was left out.`
    : `${list} are not mail files and were left out.`;
}
