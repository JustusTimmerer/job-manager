import { type Stage, STAGES, type Status, STATUSES } from '../types';

export const isStatus = (value: string): value is Status =>
  STATUSES.some((status) => status === value);

export const isStage = (value: string): value is Stage =>
  STAGES.some((stage) => stage === value);
