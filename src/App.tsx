import { useState, useCallback, useRef, useEffect } from 'react';
import type { DiffLine, DiffStatus } from './types';
import type { DiffWorkerInput, DiffWorkerOutput } from './workers/workerProtocol';
import { FileSelector } from './components/FileSelector';
import { DiffViewer } from './components/DiffViewer';
import { StatusBar } from './components/StatusBar';
import { readFileLines } from './utils/fileReader';
import './App.css';

/* ---------- Unique id for worker requests ---------- */

let requestIdCounter = 0;
function nextId(): string {
  return `diff-${++requestIdCounter}`;
}

/* ---------- App ---------- */

export default function App() {
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);

  const [status, setStatus] = useState<DiffStatus>('idle');
  const [error, setError] = useState<string | undefined>();
  const [progress, setProgress] = useState<{ done: number; total: number } | undefined>();

  const [diffLines, setDiffLines] = useState<DiffLine[]>([]);
  const [diffAdded, setDiffAdded] = useState(0);
  const [diffRemoved, setDiffRemoved] = useState(0);

  const workerRef = useRef<Worker | null>(null);
  const abortRef = useRef<boolean>(false);

  /* --- Cleanup worker on unmount --- */
  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  /* --- Create/reuse worker --- */
  function getWorker(): Worker {
    if (!workerRef.current) {
      workerRef.current = new Worker(
        new URL('./workers/diff.worker.ts', import.meta.url),
        { type: 'module' },
      );

      workerRef.current.onmessage = (e: MessageEvent<DiffWorkerOutput>) => {
        const msg = e.data;
        if (abortRef.current) return;

        if (msg.kind === 'progress') {
          setProgress({ done: msg.done, total: msg.total });
        } else if (msg.kind === 'result') {
          setDiffLines(msg.lines);
          setDiffAdded(msg.added);
          setDiffRemoved(msg.removed);
          setStatus('done');
          setProgress(undefined);
        }
      };

      workerRef.current.onerror = () => {
        setStatus('error');
        setError('Diff worker encountered an error.');
      };
    }
    return workerRef.current;
  }

  /* --- Read files & start diff --- */
  const handleCompare = useCallback(async () => {
    if (!fileA || !fileB) return;

    abortRef.current = false;
    setStatus('reading');
    setDiffLines([]);
    setDiffAdded(0);
    setDiffRemoved(0);
    setError(undefined);
    setProgress(undefined);

    try {
      // Read both files in parallel
      const [linesA, linesB] = await Promise.all([
        readFileLines(fileA, () => {
          setStatus('reading');
        }),
        readFileLines(fileB, () => {
          setStatus('reading');
        }),
      ]);

      if (abortRef.current) return;

      setStatus('computing');

      // Send to worker
      const worker = getWorker();
      const msg: DiffWorkerInput = {
        kind: 'diff',
        id: nextId(),
        oldLines: linesA,
        newLines: linesB,
      };
      worker.postMessage(msg);
    } catch (err) {
      if (abortRef.current) return;
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Failed to read files');
    }
  }, [fileA, fileB]);

  /* --- Swap files --- */
  const handleSwap = useCallback(() => {
    const tmp = fileA;
    setFileA(fileB);
    setFileB(tmp);
    setDiffLines([]);
    setStatus('idle');
    setError(undefined);
    setProgress(undefined);
  }, [fileA, fileB]);

  /* --- Reset --- */
  const handleReset = useCallback(() => {
    abortRef.current = true;
    setFileA(null);
    setFileB(null);
    setStatus('idle');
    setError(undefined);
    setProgress(undefined);
    setDiffLines([]);
    setDiffAdded(0);
    setDiffRemoved(0);
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  /* --- File info helpers --- */
  const fileInfoA = fileA ? { name: fileA.name, size: fileA.size } : null;
  const fileInfoB = fileB ? { name: fileB.name, size: fileB.size } : null;

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">
          <span className="app-logo">Diff</span>Checker
        </h1>
        <p className="app-subtitle">
          High-performance text file comparison — handles files up to 100 MB+
        </p>
      </header>

      {/* File selectors */}
      <div className="file-selectors">
        <FileSelector
          id="file-a"
          label="Original file (A)"
          fileInfo={fileInfoA}
          onFile={setFileA}
          disabled={status === 'reading' || status === 'computing'}
        />
        <span className="file-selectors-vs">vs</span>
        <FileSelector
          id="file-b"
          label="Modified file (B)"
          fileInfo={fileInfoB}
          onFile={setFileB}
          disabled={status === 'reading' || status === 'computing'}
        />
      </div>

      {/* Status + actions */}
      <StatusBar
        status={status}
        progress={progress}
        fileA={fileInfoA}
        fileB={fileInfoB}
        error={error}
        onCompare={handleCompare}
        onSwap={handleSwap}
        onReset={handleReset}
      />

      {/* Diff output */}
      {diffLines.length > 0 && (
        <DiffViewer lines={diffLines} added={diffAdded} removed={diffRemoved} />
      )}

      {/* Empty / error states */}
      {diffLines.length === 0 && status !== 'error' && (
        <div className="empty-state">
          <div className="empty-state-icon">≂</div>
          <p className="empty-state-text">
            Select two text files and click <strong>Compare</strong> to see differences.
          </p>
        </div>
      )}

      {status === 'error' && diffLines.length === 0 && (
        <div className="empty-state">
          <p className="empty-state-text error-text">{error}</p>
        </div>
      )}
    </div>
  );
}
