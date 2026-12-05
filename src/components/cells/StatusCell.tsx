import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { TAG_COLOR_STYLES, TagColor, TagOption } from '../../types/sheet';
import { createId } from '../../utils/id';

interface StatusCellProps {
  mode: 'status' | 'multi_select';
  options: TagOption[];
  value: string | string[] | null;
  onChange: (nextValue: string | string[] | null) => void;
  onAddOption: (newOption: TagOption) => void;
}

const COLORS = Object.keys(TAG_COLOR_STYLES) as TagColor[];

export const StatusCell: React.FC<StatusCellProps> = ({
  mode,
  options,
  value,
  onChange,
  onAddOption,
}) => {
  const [open, setOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const selectedIds: string[] =
    mode === 'multi_select'
      ? Array.isArray(value)
        ? value
        : []
      : typeof value === 'string' && value
      ? [value]
      : [];

  const selectedOptions = selectedIds
    .map((id) => options.find((o) => o.id === id))
    .filter((o): o is TagOption => Boolean(o));

  const handleToggleOption = (optId: string) => {
    if (mode === 'status') {
      onChange(selectedIds[0] === optId ? null : optId);
      setOpen(false);
    } else {
      const exists = selectedIds.includes(optId);
      const next = exists ? selectedIds.filter((id) => id !== optId) : [...selectedIds, optId];
      onChange(next);
    }
  };

  const handleQuickCreate = () => {
    const trimmed = newLabel.trim();
    if (!trimmed) return;
    const color = COLORS[options.length % COLORS.length];
    const created: TagOption = { id: createId('tag'), label: trimmed, color };
    onAddOption(created);
    if (mode === 'status') {
      onChange(created.id);
      setOpen(false);
    } else {
      onChange([...selectedIds, created.id]);
    }
    setNewLabel('');
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[34px] w-full flex-wrap items-center justify-between gap-1 rounded-md px-1.5 py-1 text-left transition hover:bg-slate-100/80 dark:hover:bg-slate-800/70"
      >
        <div className="flex flex-wrap items-center gap-1">
          {selectedOptions.length === 0 ? (
            <span className="text-xs text-slate-400">Select tag...</span>
          ) : (
            selectedOptions.map((opt) => {
              const st = TAG_COLOR_STYLES[opt.color] ?? TAG_COLOR_STYLES.slate;
              return (
                <span
                  key={opt.id}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${st.bg} ${st.text} ${st.border}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                  {opt.label}
                </span>
              );
            })
          )}
        </div>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-40 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-800">
          <div className="max-h-52 space-y-0.5 overflow-y-auto">
            {options.map((opt) => {
              const st = TAG_COLOR_STYLES[opt.color] ?? TAG_COLOR_STYLES.slate;
              const isSelected = selectedIds.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleToggleOption(opt.id)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium ${st.bg} ${st.text} ${st.border}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                    {opt.label}
                  </span>
                  {isSelected && <Check className="h-3.5 w-3.5 text-indigo-600" />}
                </button>
              );
            })}
            {options.length === 0 && (
              <div className="px-2 py-2 text-center text-xs text-slate-400">
                No tags yet. Create one below.
              </div>
            )}
          </div>

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onChange(mode === 'status' ? null : []);
                if (mode === 'status') setOpen(false);
              }}
              className="mt-1 flex w-full items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-50 hover:text-slate-700"
            >
              <X className="h-3 w-3" /> Clear selection
            </button>
          )}

          <div className="mt-1.5 border-t border-slate-100 pt-1.5 dark:border-slate-700">
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleQuickCreate();
                  }
                }}
                placeholder="New tag..."
                className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1 text-xs outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleQuickCreate}
                className="inline-flex items-center rounded-md bg-slate-900 p-1.5 text-white hover:bg-slate-800"
                title="Create tag"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
