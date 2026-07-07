import { describe, it, expect } from 'vitest';
import { computeDiff } from './diff';

describe('computeDiff', () => {
  it('returns empty for identical single-line files', () => {
    const result = computeDiff(['hello'], ['hello']);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0].type).toBe('unchanged');
    expect(result.added).toBe(0);
    expect(result.removed).toBe(0);
  });

  it('detects a single insertion', () => {
    const result = computeDiff(['a'], ['a', 'b']);
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].type).toBe('unchanged');
    expect(result.lines[1].type).toBe('added');
    expect(result.added).toBe(1);
    expect(result.removed).toBe(0);
  });

  it('detects a single deletion', () => {
    const result = computeDiff(['a', 'b'], ['a']);
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].type).toBe('unchanged');
    expect(result.lines[1].type).toBe('removed');
    expect(result.added).toBe(0);
    expect(result.removed).toBe(1);
  });

  it('detects substitution', () => {
    const result = computeDiff(['a', 'b', 'c'], ['a', 'd', 'c']);
    // Myers minimal edit: a (unchanged), b (removed), d (added), c (unchanged) = 4 ops
    expect(result.lines).toHaveLength(4);
    expect(result.removed).toBe(1);
    expect(result.added).toBe(1);
    const unchanged = result.lines.filter(l => l.type === 'unchanged').length;
    expect(unchanged).toBe(2);
  });

  it('handles completely different files', () => {
    const result = computeDiff(
      ['line1', 'line2', 'line3'],
      ['foo', 'bar'],
    );
    expect(result.removed).toBe(3);
    expect(result.added).toBe(2);
  });

  it('handles empty files', () => {
    const result = computeDiff([], []);
    expect(result.lines).toHaveLength(0);
    expect(result.added).toBe(0);
    expect(result.removed).toBe(0);
  });

  it('handles one empty file', () => {
    const result = computeDiff([], ['a', 'b']);
    expect(result.lines).toHaveLength(2);
    expect(result.lines.every(l => l.type === 'added')).toBe(true);
    expect(result.added).toBe(2);
  });

  it('handles the other empty file', () => {
    const result = computeDiff(['a', 'b'], []);
    expect(result.lines).toHaveLength(2);
    expect(result.lines.every(l => l.type === 'removed')).toBe(true);
    expect(result.removed).toBe(2);
  });

  it('handles large identical files efficiently', () => {
    const linesA = Array.from({ length: 10_000 }, (_, i) => `line ${i}`);
    const linesB = [...linesA];
    const result = computeDiff(linesA, linesB);
    expect(result.lines).toHaveLength(10_000);
    expect(result.lines.every(l => l.type === 'unchanged')).toBe(true);
    expect(result.added).toBe(0);
    expect(result.removed).toBe(0);
  });

  it('correctly tracks line numbers', () => {
    const result = computeDiff(['a', 'b', 'c'], ['a', 'x', 'c']);
    // a is unchanged: oldLineNum=1, newLineNum=1
    const aLine = result.lines.find(l => l.content === 'a')!;
    expect(aLine.oldLineNum).toBe(1);
    expect(aLine.newLineNum).toBe(1);

    // c is unchanged but shifted
    const cLine = result.lines.find(l => l.content === 'c')!;
    expect(cLine.oldLineNum).toBe(3);
    expect(cLine.newLineNum).toBe(3);

    // b is removed
    const bLine = result.lines.find(l => l.content === 'b')!;
    expect(bLine?.type).toBe('removed');
    expect(bLine?.oldLineNum).toBe(2);
    expect(bLine?.newLineNum).toBeNull();
  });

  it('handles multiple changes interleaved', () => {
    const oldLines = ['keep', 'remove1', 'keep', 'remove2', 'keep'];
    const newLines = ['keep', 'insert1', 'keep', 'insert2', 'keep'];
    const result = computeDiff(oldLines, newLines);

    // Should have: keep, insert1 (added), remove1 (removed), keep, insert2, remove2, keep
    // or similar ordering
    expect(result.lines.length).toBeGreaterThanOrEqual(5);
    expect(result.added).toBe(2);
    expect(result.removed).toBe(2);
  });

  it('handles files with trailing newline (empty last line)', () => {
    const oldLines = ['a', 'b', ''];
    const newLines = ['a', 'b', 'c', ''];
    const result = computeDiff(oldLines, newLines);
    expect(result.added).toBe(1);
    expect(result.removed).toBe(0);
  });
});
