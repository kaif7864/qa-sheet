import React, { useState } from 'react';
import { Plus, Trash2, X, GripVertical } from 'lucide-react';
import {
  COLUMN_TYPE_META,
  ColumnSchema,
  ColumnType,
  TAG_COLOR_STYLES,
  TagColor,
  TagOption,
} from '../types/sheet';
import { createId } from '../utils/id';

interface ColumnModalProps {
  initialColumn?: ColumnSchema | null;
  onClose: () => void;
  onSave: (column: ColumnSchema) => void;
}

const COLOR_KEYS = Object.keys(TAG_COLOR_STYLES) as TagColor[];

const DEFAULT_STATUS_OPTIONS = (): TagOption[] => [
  { id: createId('tag'), label: 'Pending', color: 'amber' },
  { id: createId('tag'), label: 'Fixed', color: 'emerald' },
  { id: createId('tag'), label: 'Ignored', color: 'slate' },
];

export const ColumnModal: React.FC<ColumnModalProps> = ({
  initialColumn,
  onClose,
  onSave,
}) => {
  const isEditing = Boolean(initialColumn);
  const [name, setName] = useState(initialColumn?.name ?? '');
  const [type, setType] = useState<ColumnType>(initialColumn?.type ?? 'text');
  const [prefix, setPrefix] = useState(initialColumn?.prefix ?? 'BUG-');
  const [options, setOptions] = useState<TagOption[]>(() =>
    initialColumn?.options?.length ? initialColumn.options : DEFAULT_STATUS_OPTIONS()
  );
  const [newTagLabel, setNewTagLabel] = useState('');
  const [newTagColor, setNewTagColor] = useState<TagColor>('sky');

  const needsOptions = type === 'status' || type === 'multi_select';

  const handleAddOption = () => {
    const trimmed = newTagLabel.trim();
    if (!trimmed) return;
    setOptions((prev) => [...prev, { id: createId('tag'), label: trimmed, color: newTagColor }]);
    setNewTagLabel('');
    const nextIdx = (COLOR_KEYS.indexOf(newTagColor) + 1) % COLOR_KEYS.length;
    setNewTagColor(COLOR_KEYS[nextIdx]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || COLUMN_TYPE_META[type].label;
    const column: ColumnSchema = {
      id: initialColumn?.id ?? createId('col'),
      name: finalName,
      type,
      width:
        initialColumn && initialColumn.type === type
          ? initialColumn.width
          : COLUMN_TYPE_META[type].defaultWidth,
      ...(needsOptions ? { options } : {}),
      ...(type === 'auto_id' ? { prefix: prefix || 'BUG-' } : {}),
    };
    onSave(column);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isEditing ? 'Edit Column' : 'Add Custom Column'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure the column name, data type, and custom options.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Column Name
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Screenshot, Status, Browser, Severity..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Column Type
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(Object.keys(COLUMN_TYPE_META) as ColumnType[]).map((colType) => {
                const meta = COLUMN_TYPE_META[colType];
                const selected = type === colType;
                return (
                  <button
                    key={colType}
                    type="button"
                    onClick={() => setType(colType)}
                    className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600 dark:border-indigo-500 dark:bg-indigo-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        selected
                          ? 'text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {meta.label}
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-[11px] leading-tight text-slate-500 dark:text-slate-400">
                      {meta.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {type === 'auto_id' && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                ID Prefix
              </label>
              <input
                type="text"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="BUG-"
                className="w-44 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          )}

          {needsOptions && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Custom Tags ({options.length})
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Add, rename, or pick colors
                </span>
              </div>

              <div className="space-y-2">
                {options.map((opt, idx) => {
                  const style = TAG_COLOR_STYLES[opt.color] ?? TAG_COLOR_STYLES.slate;
                  return (
                    <div
                      key={opt.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                    >
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-300 dark:text-slate-600" />
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`} />
                      <input
                        type="text"
                        value={opt.label}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOptions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                          );
                        }}
                        className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none dark:text-slate-100"
                      />
                      <select
                        value={opt.color}
                        onChange={(e) => {
                          const color = e.target.value as TagColor;
                          setOptions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, color } : item))
                          );
                        }}
                        className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {COLOR_KEYS.map((ck) => (
                          <option key={ck} value={ck}>
                            {TAG_COLOR_STYLES[ck].label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950 dark:hover:text-rose-400"
                        title="Remove tag"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center gap-2">
                <select
                  value={newTagColor}
                  onChange={(e) => setNewTagColor(e.target.value as TagColor)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {COLOR_KEYS.map((ck) => (
                    <option key={ck} value={ck}>
                      {TAG_COLOR_STYLES[ck].label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newTagLabel}
                  onChange={(e) => setNewTagLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddOption();
                    }
                  }}
                  placeholder="New tag name (e.g., Verified)"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleAddOption}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>
          )}
        </form>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            {isEditing ? 'Save Changes' : 'Add Column'}
          </button>
        </div>
      </div>
    </div>
  );
};
