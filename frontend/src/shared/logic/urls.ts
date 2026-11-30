export function isWebUrl(value: string | null | undefined): value is string {
  return !!value && /^https?:\/\//i.test(value.trim());
}

// Ignores the parts that differ between visits of the same job ad.
export function sameJobUrl(
  first: string | null | undefined,
  second: string | null | undefined,
): boolean {
  const normalize = (value: string) =>
    value.trim().replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
  return !!first && !!second && normalize(first) === normalize(second);
}
