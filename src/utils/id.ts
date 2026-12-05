export function createId(prefix = 'id'): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${random}_${Date.now().toString(36)}`;
}

export function formatAutoId(prefix: string | undefined, num: number): string {
  const safePrefix = (prefix ?? 'BUG-').trim();
  return `${safePrefix}${String(num).padStart(3, '0')}`;
}

export function getNextAutoNumber(rows: Array<{ autoNumber?: number }>): number {
  return rows.length + 1;
}

export function renumberRowsSequentially<T extends { autoNumber: number }>(rows: T[]): T[] {
  return rows.map((row, idx) =>
    row.autoNumber === idx + 1 ? row : { ...row, autoNumber: idx + 1 }
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function resolveImageSrc(img: { dataUrl?: string; remoteUrl?: string }): string {
  return img.dataUrl || img.remoteUrl || '';
}
