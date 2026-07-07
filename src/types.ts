/** A single line in the diff output */
export interface DiffLine {
  type: 'added' | 'removed' | 'unchanged';
  content: string;
  oldLineNum: number | null;
  newLineNum: number | null;
}

/** Complete diff computation result */
export interface DiffResult {
  lines: DiffLine[];
  added: number;
  removed: number;
}

/** Metadata about a selected file */
export interface FileInfo {
  name: string;
  size: number;
}

/** Overall diff computation phase */
export type DiffStatus = 'idle' | 'reading' | 'computing' | 'done' | 'error';

/** Messages posted to the Web Worker */
export interface DiffRequest {
  kind: 'diff';
  oldLines: string[];
  newLines: string[];
}

/** Progress update from the Worker (Myers D is bounded by O(ND)) */
export interface DiffProgress {
  kind: 'progress';
  /** Current snake count processed */
  done: number;
  /** Estimated total work */
  total: number;
}

/** Final diff result from the Worker */
export interface DiffResponse {
  kind: 'result';
  lines: DiffLine[];
  added: number;
  removed: number;
}

export type WorkerMessage = DiffRequest | DiffProgress | DiffResponse;
