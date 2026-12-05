import React, { useState } from 'react';
import { ExternalLink, Pencil } from 'lucide-react';
import { ColumnSchema, SheetRow } from '../../types/sheet';
import { formatAutoId } from '../../utils/id';

interface TextCellProps {
  column: ColumnSchema;
  row: SheetRow;
  onChange: (value: string | boolean) => void;
}

export const TextCell: React.FC<TextCellProps> = ({ column, row, onChange }) => {
  const raw = row.cells[column.id];
  const [editingUrl, setEditingUrl] = useState(false);

  if (column.type === 'auto_id') {
    return (
      <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
        {formatAutoId(column.prefix, row.autoNumber)}
      </span>
    );
  }

  if (column.type === 'checkbox') {
    return (
      <label className="flex cursor-pointer items-center justify-center py-1">
        <input
          type="checkbox"
          checked={Boolean(raw)}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800"
        />
      </label>
    );
  }

  if (column.type === 'date') {
    return (
      <input
        type="date"
        value={typeof raw === 'string' ? raw : ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md bg-transparent px-1.5 py-1 text-xs text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-400/60 dark:text-slate-200 dark:focus:bg-slate-900"
      />
    );
  }

  if (column.type === 'url') {
    const str = typeof raw === 'string' ? raw : '';
    if (str && !editingUrl) {
      const href = /^https?:\/\//i.test(str) ? str : `https://${str}`;
      return (
        <div className="group/url flex items-center justify-between gap-1 px-1">
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-w-0 items-center gap-1 truncate text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <span className="truncate">{str}</span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
          <button
            type="button"
            onClick={() => setEditingUrl(true)}
            className="rounded p-1 text-slate-400 opacity-0 hover:bg-slate-100 hover:text-slate-700 group-hover/url:opacity-100 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Edit URL"
          >
            <Pencil className="h-3 w-3" />
          </button>
        </div>
      );
    }
    return (
      <input
        type="text"
        autoFocus={editingUrl}
        value={str}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditingUrl(false)}
        placeholder="https://..."
        className="w-full rounded-md bg-transparent px-2 py-1 text-xs text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-400/60 dark:text-slate-200 dark:placeholder-slate-500 dark:focus:bg-slate-900"
      />
    );
  }

  if (column.type === 'long_text') {
    return (
      <textarea
        rows={2}
        value={typeof raw === 'string' ? raw : ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Add notes..."
        className="w-full resize-y rounded-md bg-transparent px-2 py-1 text-xs leading-relaxed text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-400/60 dark:text-slate-200 dark:placeholder-slate-500 dark:focus:bg-slate-900"
      />
    );
  }

  return (
    <input
      type="text"
      value={typeof raw === 'string' ? raw : ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Type here..."
      className="w-full rounded-md bg-transparent px-2 py-1.5 text-sm text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-400/60 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:bg-slate-900"
    />
  );
};
