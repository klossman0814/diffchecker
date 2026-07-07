import { useRef, useState, useCallback, useEffect, memo } from 'react';
import type { DiffLine } from '../types';
import './DiffViewer.css';

/* ---------- Constants ---------- */

const LINE_HEIGHT = 24; // px per line — matches CSS
const OVERSCAN = 20; // extra lines above/below viewport

/* ---------- Props ---------- */

interface Props {
  lines: DiffLine[];
  added: number;
  removed: number;
}

/* ---------- Component ---------- */

export function DiffViewer({ lines, added, removed }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);

  // Track viewport size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewportHeight(entry.contentRect.height);
      }
    });
    observer.observe(el);
    setViewportHeight(el.clientHeight);

    return () => observer.disconnect();
  }, []);

  const handleScroll = useCallback(() => {
    if (containerRef.current) {
      setScrollTop(containerRef.current.scrollTop);
    }
  }, []);

  const totalHeight = lines.length * LINE_HEIGHT;

  // Compute visible range
  const startIndex = Math.max(0, Math.floor(scrollTop / LINE_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(
    lines.length,
    Math.ceil((scrollTop + viewportHeight) / LINE_HEIGHT) + OVERSCAN,
  );

  const visibleLines = lines.slice(startIndex, endIndex);

  return (
    <div className="diff-viewer-container">
      {/* Summary bar */}
      <div className="diff-summary">
        <span className="diff-summary-total">
          {lines.length.toLocaleString()} lines
        </span>
        <span className="diff-summary-added">
          +{added.toLocaleString()} added
        </span>
        <span className="diff-summary-removed">
          -{removed.toLocaleString()} removed
        </span>
      </div>

      {/* Virtual-scrolled diff content */}
      <div
        ref={containerRef}
        className="diff-viewport"
        onScroll={handleScroll}
      >
        <div className="diff-scroll-sheet" style={{ height: totalHeight }}>
          <div
            className="diff-lines"
            style={{
              transform: `translateY(${startIndex * LINE_HEIGHT}px)`,
            }}
          >
            {visibleLines.map((line, i) => (
              <DiffRow
                key={startIndex + i}
                line={line}
                index={startIndex + i}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Single row ---------- */

const DiffRow = memo(function DiffRow({
  line,
  index: _index,
}: {
  line: DiffLine;
  index: number;
}) {
  const classNames = [
    'diff-row',
    `diff-row--${line.type}`,
  ].join(' ');

  const oldNum = line.oldLineNum ?? '';
  const newNum = line.newLineNum ?? '';

  return (
    <div className={classNames}>
      <span className="diff-row-num diff-row-num--old">{oldNum}</span>
      <span className="diff-row-num diff-row-num--new">{newNum}</span>
      <span className="diff-row-marker">
        {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
      </span>
      <span className="diff-row-content">{line.content}</span>
    </div>
  );
});

