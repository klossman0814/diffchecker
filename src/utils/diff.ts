import type { DiffLine } from '../types';

/**
 * Myers diff algorithm — O(ND), iterative with path reconstruction.
 *
 * During the forward pass we store for each (d, k) both the x value AND
 * the k of the predecessor, so reconstruction is a simple trace-back.
 *
 * Lines are pre-hashed (FNV-1a 32-bit) so snake extension is integer comparison.
 */

/* ---------- FNV-1a 32-bit hash ---------- */

function hashLine(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/* ---------- Core Myers with path tracking ---------- */

interface StepRecord {
  /** The x coordinate reached after snake on this (d,k) */
  x: number;
  /** The k of the predecessor step at depth d-1 (or undefined for d=0) */
  prevK: number | undefined;
}

/**
 * Compute diff of two sub-sequences, returning DiffLine[] in order.
 */
export function computeDiff(
  oldLines: string[],
  newLines: string[],
): { lines: DiffLine[]; added: number; removed: number } {
  const result = computeMyers({
    oldLines,
    newLines,
    oldOff: 0,
    newOff: 0,
    oldLen: oldLines.length,
    newLen: newLines.length,
  });

  let added = 0;
  let removed = 0;
  for (const l of result) {
    if (l.type === 'added') added++;
    else if (l.type === 'removed') removed++;
  }
  return { lines: result, added, removed };
}

function computeMyers(ctx: {
  oldLines: string[];
  newLines: string[];
  oldOff: number;
  newOff: number;
  oldLen: number;
  newLen: number;
}): DiffLine[] {
  const { oldLines, newLines, oldOff, newOff, oldLen: N, newLen: M } = ctx;

  // Trivial cases
  if (N === 0 && M === 0) return [];
  if (N === 0) {
    const out: DiffLine[] = [];
    for (let i = 0; i < M; i++) {
      out.push({
        type: 'added',
        content: newLines[newOff + i],
        oldLineNum: null,
        newLineNum: newOff + i + 1,
      });
    }
    return out;
  }
  if (M === 0) {
    const out: DiffLine[] = [];
    for (let i = 0; i < N; i++) {
      out.push({
        type: 'removed',
        content: oldLines[oldOff + i],
        oldLineNum: oldOff + i + 1,
        newLineNum: null,
      });
    }
    return out;
  }

  // Pre-hash
  const aHashes = new Uint32Array(N);
  const bHashes = new Uint32Array(M);
  for (let i = 0; i < N; i++) aHashes[i] = hashLine(oldLines[oldOff + i]);
  for (let j = 0; j < M; j++) bHashes[j] = hashLine(newLines[newOff + j]);

  const maxD = N + M;
  const arraySize = 2 * maxD + 1;
  const offset = maxD;

  // V[k] = furthest x reachable on diagonal k at current depth
  const V = new Int32Array(arraySize);
  V.fill(-1);
  // Myers starts with V[1] = 0 — the virtual point (0, -1)
  // that allows the first step at d=0, k=0 to read V[1]
  V[1 + offset] = 0;

  // Map keyed by "d,k" storing x and predecessor diagonal
  const steps = new Map<string, StepRecord>();

  // Virtual start at depth 0, diagonal 1
  steps.set(`0,${1 + offset}`, { x: 0, prevK: undefined });

  for (let d = 0; d <= maxD; d++) {
    const kStart = -d;
    const kEnd = d;

    for (let k = kStart; k <= kEnd; k += 2) {
      const ki = k + offset;
      let x: number;
      let prevK: number;

      if (k === -d) {
        x = V[ki + 1];
        prevK = k + 1;
      } else if (k === d) {
        x = V[ki - 1] + 1;
        prevK = k - 1;
      } else if (V[ki - 1] < V[ki + 1]) {
        x = V[ki + 1];
        prevK = k + 1;
      } else {
        x = V[ki - 1] + 1;
        prevK = k - 1;
      }

      let y = x - k;

      // Snake
      while (x < N && y < M && aHashes[x] === bHashes[y]) {
        x++;
        y++;
      }

      V[ki] = x;
      steps.set(`${d},${ki}`, { x, prevK });

      if (x >= N && y >= M) {
        // Reached end — reconstruct
        return reconstructFromSteps(
          oldLines, newLines, oldOff, newOff, N, M,
          steps, d, k, offset, arraySize,
        );
      }
    }
  }

  // Should never reach here
  return [];
}

/* ---------- Path reconstruction ---------- */

function reconstructFromSteps(
  oldLines: string[],
  newLines: string[],
  oldOff: number,
  newOff: number,
  _N: number,
  _M: number,
  steps: Map<string, StepRecord>,
  maxD: number,
  finalK: number,
  offset: number,
  _arraySize: number,
): DiffLine[] {
  // Walk backwards from (N, M) collecting edges
  // Edge types:
  //   - diag: lines matched (unchanged)
  //   - horiz: consumed an A line (removed)
  //   - vert:  consumed a B line (added)

  interface Edge {
    type: 'diag' | 'horiz' | 'vert';
    /** x (A index) in sub-sequence coordinates */
    x: number;
    /** y (B index) in sub-sequence coordinates */
    y: number;
    count: number;
  }

  const edges: Edge[] = [];

  let d = maxD;
  let k = finalK;

  while (d > 0) {
    const ki = k + offset;
    const rec = steps.get(`${d},${ki}`);
    if (!rec) break;

    const afterSnakeX = rec.x;
    const afterSnakeY = afterSnakeX - k;

    // Get predecessor
    const prevK = rec.prevK!;
    const prevKi = prevK + offset;
    const prevRec = steps.get(`${d - 1},${prevKi}`);
    if (!prevRec) break;

    const prevX = prevRec.x;
    const prevY = prevX - prevK;

    // Undo snake: from (prevSnakeStartX, prevSnakeStartY) to (afterSnakeX, afterSnakeY)
    // The snake goes along a diagonal, so it includes matched lines.
    // After the move (horiz/vert), we extend along the diagonal.
    // In forward coordinates: the move happens first, then the snake.
    // So the start of the snake is:
    let snakeStartX: number;
    let snakeStartY: number;

    // Determine if the move was vertical or horizontal
    // If prevK = k + 1: vertical (down) — we consumed from B
    // If prevK = k - 1: horizontal (right) — we consumed from A
    const moveIsVert = prevK === k + 1;

    if (moveIsVert) {
      // Vertical move: from (prevX, prevY) -> (prevX, prevY+1)
      // Then snake extends diagonally
      snakeStartX = prevX;
      snakeStartY = prevY + 1;
    } else {
      // Horizontal move: from (prevX, prevY) -> (prevX+1, prevY)
      snakeStartX = prevX + 1;
      snakeStartY = prevY;
    }

    const diagCount = Math.min(
      afterSnakeX - snakeStartX,
      afterSnakeY - snakeStartY,
    );

    if (diagCount > 0) {
      edges.push({
        type: 'diag',
        x: snakeStartX,
        y: snakeStartY,
        count: diagCount,
      });
    }

    // The move itself
    edges.push({
      type: moveIsVert ? 'vert' : 'horiz',
      x: prevX,
      y: prevY,
      count: 1,
    });

    // Move to previous depth
    d--;
    k = prevK;
  }

  // Handle d=0 — the initial diagonal snake from (0,0)
  // At d=0, k=0, the record stores x after the initial snake
  if (d === 0) {
    const rec = steps.get(`0,${0 + offset}`);
    if (rec && rec.x > 0) {
      // The snake extends from (0,0) along diagonal k=0
      edges.push({ type: 'diag', x: 0, y: 0, count: rec.x });
    }
  }

  // Reverse to get chronological order
  edges.reverse();

  // Convert to DiffLine[]
  const out: DiffLine[] = [];
  for (const edge of edges) {
    if (edge.type === 'diag') {
      for (let i = 0; i < edge.count; i++) {
        const ai = edge.x + i;
        const bi = edge.y + i;
        out.push({
          type: 'unchanged',
          content: oldLines[oldOff + ai],
          oldLineNum: oldOff + ai + 1,
          newLineNum: newOff + bi + 1,
        });
      }
    } else if (edge.type === 'horiz') {
      // Deletion: consume oldLines[edge.x]
      out.push({
        type: 'removed',
        content: oldLines[oldOff + edge.x],
        oldLineNum: oldOff + edge.x + 1,
        newLineNum: null,
      });
    } else {
      // Insertion: consume newLines[edge.y]
      out.push({
        type: 'added',
        content: newLines[newOff + edge.y],
        oldLineNum: null,
        newLineNum: newOff + edge.y + 1,
      });
    }
  }

  return out;
}
