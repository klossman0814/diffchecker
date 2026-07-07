import type { DiffStatus, FileInfo } from '../types';
import './StatusBar.css';

interface Props {
  status: DiffStatus;
  progress?: { done: number; total: number };
  fileA: FileInfo | null;
  fileB: FileInfo | null;
  error?: string;
  onCompare: () => void;
  onSwap: () => void;
  onReset: () => void;
}

export function StatusBar({
  status,
  progress,
  fileA,
  fileB,
  error,
  onCompare,
  onSwap,
  onReset,
}: Props) {
  const ready = fileA !== null && fileB !== null;

  const statusText = () => {
    switch (status) {
      case 'idle':
        return 'Select two files to compare';
      case 'reading':
        return 'Reading files…';
      case 'computing':
        return progress
          ? `Computing diff… ${Math.round((progress.done / progress.total) * 100)}%`
          : 'Computing diff…';
      case 'done':
        return 'Comparison complete';
      case 'error':
        return error ?? 'An error occurred';
    }
  };

  return (
    <div className="status-bar">
      <div className="status-bar-left">
        <span className={`status-indicator status-${status}`} />
        <span className={`status-text ${status === 'error' ? 'status-text-error' : ''}`}>
          {statusText()}
        </span>
      </div>
      <div className="status-bar-actions">
        <button
          type="button"
          className="action-button"
          onClick={onSwap}
          disabled={!ready || status === 'computing' || status === 'reading'}
          title="Swap files A and B"
        >
          ⇄ Swap
        </button>
        <button
          type="button"
          className="action-button action-button--primary"
          onClick={onCompare}
          disabled={!ready || status === 'computing' || status === 'reading'}
        >
          {status === 'done' ? '⟳ Re-compare' : '▶ Compare'}
        </button>
        <button
          type="button"
          className="action-button"
          onClick={onReset}
          disabled={status === 'computing' || status === 'reading'}
        >
          ✕ Clear
        </button>
      </div>
    </div>
  );
}
