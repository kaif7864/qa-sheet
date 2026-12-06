import { ColumnSchema, ImageAttachment, Sheet, SheetRow } from '../types/sheet';
import { formatAutoId, resolveImageSrc } from './id';

function escapeCsv(value: string): string {
  if (value.includes('"') || value.includes(',') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCellText(col: ColumnSchema, row: SheetRow): string {
  const raw = row.cells[col.id];
  if (col.type === 'auto_id') {
    return formatAutoId(col.prefix, row.autoNumber);
  }
  if (col.type === 'checkbox') {
    return raw ? 'Yes' : 'No';
  }
  if (col.type === 'status') {
    const opt = col.options?.find((o) => o.id === raw);
    return opt?.label ?? '';
  }
  if (col.type === 'multi_select') {
    const ids = Array.isArray(raw) ? (raw as string[]) : [];
    return ids
      .map((id) => col.options?.find((o) => o.id === id)?.label ?? '')
      .filter(Boolean)
      .join(', ');
  }
  if (col.type === 'image') {
    const imgs = Array.isArray(raw) ? (raw as ImageAttachment[]) : [];
    return imgs.map((i) => i.name).join('; ');
  }
  return typeof raw === 'string' ? raw : '';
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportSheetAsJson(sheet: Sheet) {
  const json = JSON.stringify(sheet, null, 2);
  downloadBlob(
    new Blob([json], { type: 'application/json' }),
    `${sheet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'qa-sheet'}.json`
  );
}

export function exportSheetAsCsv(sheet: Sheet, rows: SheetRow[] = sheet.rows) {
  const header = sheet.columns.map((c) => escapeCsv(c.name)).join(',');
  const body = rows.map((row) =>
    sheet.columns.map((col) => escapeCsv(formatCellText(col, row))).join(',')
  );
  const csv = [header, ...body].join('\r\n');
  downloadBlob(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `${sheet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'qa-sheet'}.csv`
  );
}

export function exportSheetAsHtmlReport(sheet: Sheet, rows: SheetRow[] = sheet.rows) {
  const headersHtml = sheet.columns
    .map((col) => `<th>${escapeHtml(col.name)}</th>`)
    .join('');

  const rowsHtml = rows
    .map((row) => {
      const cellsHtml = sheet.columns
        .map((col) => {
          if (col.type === 'image') {
            const imgs = Array.isArray(row.cells[col.id])
              ? (row.cells[col.id] as ImageAttachment[])
              : [];
            if (imgs.length === 0) return '<td><span class="muted">—</span></td>';
            const imgsHtml = imgs
              .map((img) => {
                const src = resolveImageSrc(img);
                return `<figure class="shot"><img src="${escapeHtml(src)}" alt="${escapeHtml(
                  img.name
                )}" /><figcaption>${escapeHtml(img.name)}</figcaption></figure>`;
              })
              .join('');
            return `<td><div class="shots">${imgsHtml}</div></td>`;
          }
          if (col.type === 'status') {
            const opt = col.options?.find((o) => o.id === row.cells[col.id]);
            return opt
              ? `<td><span class="pill">${escapeHtml(opt.label)}</span></td>`
              : '<td><span class="muted">—</span></td>';
          }
          const text = formatCellText(col, row);
          return `<td>${text ? escapeHtml(text).replace(/\n/g, '<br/>') : '<span class="muted">—</span>'}</td>`;
        })
        .join('');
      return `<tr>${cellsHtml}</tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(sheet.name)} — QA Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 28px; background: #fff; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .meta { color: #64748b; font-size: 13px; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #e2e8f0; padding: 10px 12px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 600; color: #334155; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #f1f5f9; border: 1px solid #cbd5e1; font-weight: 600; font-size: 12px; }
    .shots { display: flex; flex-wrap: wrap; gap: 8px; }
    .shot { margin: 0; max-width: 240px; }
    .shot img { display: block; max-width: 240px; max-height: 180px; border: 1px solid #cbd5e1; border-radius: 6px; object-fit: contain; background: #f8fafc; }
    .shot figcaption { font-size: 11px; color: #64748b; margin-top: 3px; word-break: break-all; }
    .muted { color: #94a3b8; }
    @media print { body { margin: 12px; } tr { break-inside: avoid; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(sheet.name)}</h1>
  <div class="meta">Exported ${new Date().toLocaleString()} • ${rows.length} row(s)</div>
  <table>
    <thead><tr>${headersHtml}</tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

  downloadBlob(
    new Blob([html], { type: 'text/html;charset=utf-8;' }),
    `${sheet.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'qa-report'}.html`
  );
}

export function formatRowForClipboard(sheet: Sheet, row: SheetRow): string {
  const idCol = sheet.columns.find((c) => c.type === 'auto_id');
  const titleCol = sheet.columns.find((c) => c.type === 'text');
  const idText = idCol ? formatCellText(idCol, row) : '';
  const titleText = titleCol ? formatCellText(titleCol, row) : '';

  const headerParts = [idText ? `[${idText}]` : '', titleText].filter(Boolean);
  const lines: string[] = [];
  if (headerParts.length > 0) {
    lines.push(headerParts.join(' '));
  } else {
    lines.push(`${sheet.name} — Bug Report`);
  }

  for (const col of sheet.columns) {
    if (col.id === idCol?.id || col.id === titleCol?.id) continue;
    if (col.type === 'image') {
      const imgs = Array.isArray(row.cells[col.id])
        ? (row.cells[col.id] as ImageAttachment[])
        : [];
      if (imgs.length > 0) {
        const urls = imgs.map((img) => img.remoteUrl || `[Local image: ${img.name}]`);
        lines.push(`${col.name}: ${urls.join(' , ')}`);
      }
      continue;
    }
    const text = formatCellText(col, row).trim();
    if (text) {
      lines.push(`${col.name}: ${text}`);
    }
  }

  return lines.join('\n');
}
