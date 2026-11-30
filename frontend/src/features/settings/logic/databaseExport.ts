const pad = (value: number) => String(value).padStart(2, '0');

// Local time to the second, so a second export of the day gets its own name.
export function exportFileName(now: Date) {
  const parts = [
    now.getMonth() + 1,
    now.getDate(),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
  ].map(pad);
  const day = `${String(now.getFullYear())}${parts.slice(0, 2).join('')}`;
  return `jobs-${day}-${parts.slice(2).join('')}.db`;
}
