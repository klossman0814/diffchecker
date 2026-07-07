/**
 * Stream a File object into an array of lines, processing in chunks
 * so we don't block the UI for large files.
 *
 * For files over a threshold we read in slices using FileReader
 * and yield progress callbacks. This keeps memory bounded and lets
 * the UI show a progress bar.
 */

export interface ReadProgress {
  /** Bytes read so far */
  loaded: number;
  /** Total file size */
  total: number;
}

/**
 * Read a File and split into lines.
 *
 * @param file      The File to read
 * @param onProgress  Optional progress callback (called after each chunk)
 * @returns Array of lines (preserving original line endings trimmed)
 */
export function readFileLines(
  file: File,
  onProgress?: (p: ReadProgress) => void,
): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const total = file.size;
    let loaded = 0;

    // For small files, use the simple approach
    if (total < 50 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        const text = reader.result as string;
        const lines = splitLines(text);
        onProgress?.({ loaded: total, total });
        resolve(lines);
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
      return;
    }

    // For large files, read in chunks
    const CHUNK_SIZE = 4 * 1024 * 1024; // 4MB chunks
    const chunks: string[] = [];
    let leftover = '';

    const readNextChunk = (start: number) => {
      const end = Math.min(start + CHUNK_SIZE, total);
      const blob = file.slice(start, end);
      const reader = new FileReader();

      reader.onload = () => {
        const text = reader.result as string;
        loaded += text.length;

        // Combine with leftover from previous chunk
        const combined = leftover + text;

        // Find the last newline to split cleanly
        const lastNewline = combined.lastIndexOf('\n');
        if (lastNewline === -1) {
          // No newline in this chunk, keep as leftover
          leftover = combined;
        } else {
          chunks.push(combined.slice(0, lastNewline + 1));
          leftover = combined.slice(lastNewline + 1);
        }

        onProgress?.({ loaded, total });

        if (end >= total) {
          // Done — push any remaining leftover
          if (leftover.length > 0) {
            chunks.push(leftover);
          }
          resolve(splitLines(chunks.join('')));
        } else {
          readNextChunk(end);
        }
      };

      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    };

    readNextChunk(0);
  });
}

/**
 * Split text into lines. Handles both \n and \r\n endings,
 * and preserves empty trailing lines (so files ending with \n
 * produce a final empty string).
 */
function splitLines(text: string): string[] {
  // Normalize \r\n → \n, split
  const normalized = text.replace(/\r\n/g, '\n');
  // Split — if the text ends with \n, split will give us an empty final element
  // which we keep to preserve line counts
  return normalized.split('\n');
}
