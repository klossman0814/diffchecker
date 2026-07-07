import { useRef, useCallback } from 'react';
import type { FileInfo } from '../types';
import './FileSelector.css';

interface Props {
  id: 'file-a' | 'file-b';
  label: string;
  fileInfo: FileInfo | null;
  onFile: (file: File) => void;
  disabled?: boolean;
}

export function FileSelector({ id, label, fileInfo, onFile, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClick = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) onFile(file);
      // Reset so re-selecting same file triggers change
      e.target.value = '';
    },
    [onFile],
  );

  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className={`file-selector ${fileInfo ? 'has-file' : ''}`}>
      <label className="file-label" htmlFor={id}>
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept=".txt,.log,.csv,.json,.xml,.yaml,.yml,.md,.js,.ts,.jsx,.tsx,.css,.html,.py,.rs,.go,.java,.c,.cpp,.h,.hpp,.sh,.bat,.ps1,.sql,.rb,.php,.swift,.kt,.toml,.ini,.cfg,.conf"
        onChange={handleChange}
        disabled={disabled}
        className="file-input-hidden"
      />
      <button
        type="button"
        className="file-button"
        onClick={handleClick}
        disabled={disabled}
      >
        {fileInfo ? (
          <>
            <span className="file-icon">📄</span>
            <span className="file-name">{fileInfo.name}</span>
            <span className="file-size">{formatSize(fileInfo.size)}</span>
          </>
        ) : (
          <>
            <span className="file-icon">📂</span>
            <span className="file-placeholder">Choose file…</span>
          </>
        )}
      </button>
    </div>
  );
}
