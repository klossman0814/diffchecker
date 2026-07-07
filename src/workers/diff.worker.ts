/**
 * Web Worker for computing diffs off the main thread.
 *
 * Receives two arrays of lines (the full file contents split by newline),
 * computes the Myers diff, and posts back the result.
 *
 * For extremely large files (>500k lines each) we also send progress updates
 * by splitting the work into chunks.
 */

import type { DiffWorkerInput, DiffWorkerOutput } from './workerProtocol';

self.onmessage = (e: MessageEvent<DiffWorkerInput>) => {
  const { kind, id, oldLines, newLines } = e.data;

  if (kind !== 'diff') return;

  // Dynamic import so the worker chunk is loaded on demand
  import('../utils/diff').then(({ computeDiff }) => {
    // For very large inputs, chunk the diff to send progress
    const totalLines = oldLines.length + newLines.length;
    const CHUNK_THRESHOLD = 500_000;

    if (totalLines < CHUNK_THRESHOLD) {
      // Simple case — one shot
      const result = computeDiff(oldLines, newLines);
      const msg: DiffWorkerOutput = {
        kind: 'result',
        id,
        ...result,
      };
      self.postMessage(msg);
      return;
    }

    // Large case — compute in chunks with progress
    // We'll send periodic progress by running the diff on slices
    const CHUNK_SIZE = 100_000; // lines per chunk
    const allLines: import('../types').DiffLine[] = [];
    let totalAdded = 0;
    let totalRemoved = 0;

    let oldPos = 0;
    let newPos = 0;
    let chunkIndex = 0;
    const totalChunks = Math.ceil(Math.max(oldLines.length, newLines.length) / CHUNK_SIZE);

    function processNextChunk() {
      const oldEnd = Math.min(oldPos + CHUNK_SIZE, oldLines.length);
      const newEnd = Math.min(newPos + CHUNK_SIZE, newLines.length);

      const oldChunk = oldLines.slice(oldPos, oldEnd);
      const newChunk = newLines.slice(newPos, newEnd);

      const result = computeDiff(oldChunk, newChunk);
      allLines.push(...result.lines);
      totalAdded += result.added;
      totalRemoved += result.removed;

      oldPos = oldEnd;
      newPos = newEnd;
      chunkIndex++;

      // Send progress
      const progressMsg: DiffWorkerOutput = {
        kind: 'progress',
        id,
        done: chunkIndex,
        total: totalChunks,
      };
      self.postMessage(progressMsg);

      if (oldPos >= oldLines.length && newPos >= newLines.length) {
        // Done
        const msg: DiffWorkerOutput = {
          kind: 'result',
          id,
          lines: allLines,
          added: totalAdded,
          removed: totalRemoved,
        };
        self.postMessage(msg);
      } else {
        // Schedule next chunk (yield to event loop)
        setTimeout(processNextChunk, 0);
      }
    }

    processNextChunk();
  });
};

export {}; // Ensure module scope
