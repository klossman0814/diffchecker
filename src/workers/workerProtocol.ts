/**
 * Protocol types shared between the main thread and the diff worker.
 */

import type { DiffLine } from '../types';

export interface DiffWorkerInput {
  kind: 'diff';
  /** Unique id so we can correlate responses */
  id: string;
  oldLines: string[];
  newLines: string[];
}

export interface DiffWorkerProgress {
  kind: 'progress';
  id: string;
  done: number;
  total: number;
}

export interface DiffWorkerResult {
  kind: 'result';
  id: string;
  lines: DiffLine[];
  added: number;
  removed: number;
}

export type DiffWorkerOutput = DiffWorkerProgress | DiffWorkerResult;
