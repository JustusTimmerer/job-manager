import type { Direction } from '../types';

export const isDirection = (value: string): value is Direction =>
  value === 'incoming' || value === 'outgoing';
