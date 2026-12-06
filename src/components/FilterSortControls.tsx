import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpDown, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { ColumnSchema } from '../types/sheet';
import { createId } from '../utils/id';
import {
  FilterOperator,
  FilterRule,
  SortConfig,
  getOperatorsForColumn,
} from '../utils/filterSort';

interface FilterSortControlsProps {
  columns: ColumnSchema[];
  filterRules: FilterRule[];
  sort: SortConfig | null;
  onChangeFilters: (rules: FilterRule[]) => void;
  onChangeSort: (sort: SortConfig | null) => void;
}

export const FilterSortControls: React.FC<FilterSortControlsProps> = ({
  columns,
  filterRules,
  sort,
  onChangeFilters,
  onChangeSort,
}) => {
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filterOpen && !sortOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (filterOpen && filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
      if (sortOpen && sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterOpen(false);
        setSortOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [filterOpen, sortOpen]);

  const addRule = () => {
    const defaultCol = columns.find((c) => c.type !== 'auto_id') ?? columns[0];
    if (!defaultCol) return;
    const ops = getOperatorsForColumn(defaultCol.type);
    const defaultOp = ops[0].value;
    const defaultValue =
      (defaultCol.type === 'status' || defaultCol.type === 'multi_select') &&
      defaultCol.options?.[0]?.id
        ? defaultCol.options[0].id
        : '';

    onChangeFilters([
      ...filterRules,
      {
        id: createId('flt'),
        columnId: defaultCol.id,
        operator: defaultOp,
        value: defaultValue,
      },
    ]);
  };

  const updateRule = (id: string, patch: Partial<FilterRule>) => {
    onChangeFilters(filterRules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleColumnChange = (ruleId: string, nextColId: string) => {
    const col = columns.find((c) => c.id === nextColId);
    if (!col) return;
    const ops = getOperatorsForColumn(col.type);
    const defaultValue =
      (col.type === 'status' || col.type === 'multi_select') && col.options?.[0]?.id
        ? col.options[0].id
        : '';
    updateRule(ruleId, {
      columnId: col.id,
      operator: ops[0].value,
      value: defaultValue,
    });
  };

  return (
    <div className="flex items-center gap-1.5">
      {/* Filter Popover */}
      <div ref={filterRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setSortOpen(false);
            setFilterOpen((v) => !v);
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            filterRules.length > 0
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>Filter{filterRules.length > 0 ? ` (${filterRules.length})` : ''}</span>
        </button>

        {filterOpen && (
          <div className="fixed inset-x-3 top-36 z-50 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-[440px] dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Multi-Column Filters (AND)
              </span>
              {filterRules.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeFilters([])}
                  className="text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400"
                >
                  Clear all
                </button>
              )}
            </div>

            {filterRules.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400 dark:border-slate-800">
                No filter rules yet. Click &ldquo;Add Filter&rdquo; to filter by status, screenshots,
                dates, or text.
              </div>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
                {filterRules.map((rule) => {
                  const col = columns.find((c) => c.id === rule.columnId) ?? columns[0];
                  if (!col) return null;
                  const ops = getOperatorsForColumn(col.type);
                  const activeOp = ops.find((o) => o.value === rule.operator) ?? ops[0];

                  return (
                    <div key={rule.id} className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={col.id}
                        onChange={(e) => handleColumnChange(rule.id, e.target.value)}
                        className="max-w-[130px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        {columns.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>

                      <select
                        value={activeOp.value}
                        onChange={(e) =>
                          updateRule(rule.id, { operator: e.target.value as FilterOperator })
                        }
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        {ops.map((op) => (
                          <option key={op.value} value={op.value}>
                            {op.label}
                          </option>
                        ))}
                      </select>

                      {activeOp.needsValue &&
                        (col.type === 'status' || col.type === 'multi_select' ? (
                          <select
                            value={rule.value}
                            onChange={(e) => updateRule(rule.id, { value: e.target.value })}
                            className="min-w-[110px] flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          >
                            <option value="">Any tag</option>
                            {(col.options ?? []).map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : col.type === 'date' ? (
                          <input
                            type="date"
                            value={rule.value}
                            onChange={(e) => updateRule(rule.id, { value: e.target.value })}
                            className="min-w-[120px] flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        ) : (
                          <input
                            type="text"
                            value={rule.value}
                            onChange={(e) => updateRule(rule.id, { value: e.target.value })}
                            placeholder="Value..."
                            className="min-w-[110px] flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        ))}

                      <button
                        type="button"
                        onClick={() =>
                          onChangeFilters(filterRules.filter((r) => r.id !== rule.id))
                        }
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950"
                        title="Remove rule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <button
                type="button"
                onClick={addRule}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Filter
              </button>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sort Popover */}
      <div ref={sortRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setFilterOpen(false);
            setSortOpen((v) => !v);
          }}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            sort
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          <span>Sort</span>
        </button>

        {sortOpen && (
          <div className="fixed inset-x-3 top-36 z-50 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-72 dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Sort Rows
              </span>
              {sort && (
                <button
                  type="button"
                  onClick={() => onChangeSort(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400"
                >
                  <X className="h-3 w-3" /> Reset
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Sort by
                </label>
                <select
                  value={sort?.field ?? ''}
                  onChange={(e) => {
                    const field = e.target.value;
                    if (!field) {
                      onChangeSort(null);
                    } else {
                      onChangeSort({
                        field,
                        direction:
                          sort?.direction ??
                          (field === '__createdAt' || field === '__updatedAt' ? 'desc' : 'asc'),
                      });
                    }
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">Sheet Order (Default)</option>
                  <option value="__createdAt">Created Time</option>
                  <option value="__updatedAt">Last Updated Time</option>
                  {columns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {sort && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Order
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangeSort({ ...sort, direction: 'asc' })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        sort.direction === 'asc'
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950 dark:text-indigo-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Ascending (A→Z / Oldest)
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeSort({ ...sort, direction: 'desc' })}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        sort.direction === 'desc'
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950 dark:text-indigo-300'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Descending (Z→A / Newest)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
