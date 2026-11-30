import type { ActivityKind } from '../types';

const ICON_PATHS: Record<ActivityKind, string> = {
  email: 'M3 5h18v14H3z M3 6l9 7 9-7',
  phone: [
    'M6.6 10.8a15.1 15.1 0 006.6 6.6l2.2-2.2',
    'a1 1 0 011-.25 11.4 11.4 0 003.6.6 1 1 0 011 1V20a1 1 0 01-1 1',
    'A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.6 3.6',
    'a1 1 0 01-.25 1z',
  ].join(''),
  video: 'M3 6h12v12H3z M15 10l6-3v10l-6-3',
  onsite: 'M4 21V4h10v17 M14 9h6v12 M2 21h20 M7 8h2 M7 12h2 M7 16h2',
  note: 'M5 3h10l4 4v14H5z M15 3v4h4 M8 12h8 M8 16h6',
  reminder: 'M6 16V11a6 6 0 0112 0v5l2 2H4z M10 20a2 2 0 004 0',
};

interface KindIconProps {
  kind: ActivityKind;
  size?: number;
}

export function KindIcon({ kind, size = 16 }: KindIconProps) {
  return (
    <svg
      data-kind={kind}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[kind]} />
    </svg>
  );
}
