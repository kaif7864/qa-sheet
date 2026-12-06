import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckSquare,
  ClipboardCopy,
  Copy,
  Hash,
  Image as ImageIcon,
  Info,
  Link2,
  Maximize2,
  MoreVertical,
  Pencil,
  Plus,
  Tag,
  Tags,
  Trash2,
  Type,
  AlignLeft,
} from 'lucide-react';
import {
  CellValue,
  ColumnSchema,
  ColumnType,
  ImageAttachment,
  SheetRow,
  TagOption,
} from '../types/sheet';
import { TableDensity } from '../types/settings';
import { ImageCell } from './cells/ImageCell';
import { StatusCell } from './cells/StatusCell';
import { TextCell } from './cells/TextCell';

interface DynamicTableProps {
  columns: ColumnSchema[];
  rows: SheetRow[];
  totalRowCount: number;
  density?: TableDensity;
  onAddColumn: () => void;
  onEditColumn: (column: ColumnSchema) => void;
  onMoveColumn: (columnId: string, direction: 'left' | 'right') => void;
  onDuplicateColumn: (columnId: string) => void;
  onDeleteColumn: (columnId: string) => void;
  onResizeColumn: (columnId: string, width: number) => void;
  onAddRow: () => void;
  onDuplicateRow: (rowId: string) => void;
  onCopyRow: (row: SheetRow) => void;
  onDeleteRow: (rowId: string) => void;
  onExpandRow: (rowId: string) => void;
  onUpdateCell: (rowId: string, columnId: string, value: CellValue) => void;
  onAddTagOption: (columnId: string, option: TagOption) => void;
  onOpenLightbox: (rowId: string, columnId: string, columnName: string, index: number) => void;
}

function ColumnIcon({ type }: { type: ColumnType }) {
  const cls = 'h-3.5 w-3.5 shrink-0 text-slate-400';
  switch (type) {
    case 'auto_id':
      return <Hash className={cls} />;
    case 'image':
      return <ImageIcon className="h-3.5 w-3.5 shrink-0 text-indigo-500" />;
    case 'status':
      return <Tag className="h-3.5 w-3.5 shrink-0 text-amber-500" />;
    case 'multi_select':
      return <Tags className={cls} />;
    case 'long_text':
      return <AlignLeft className={cls} />;
    case 'checkbox':
      return <CheckSquare className={cls} />;
    case 'url':
      return <Link2 className={cls} />;
    case 'date':
      return <Calendar className={cls} />;
    default:
      return <Type className={cls} />;
  }
}

export const DynamicTable: React.FC<DynamicTableProps> = ({
  columns,
  rows,
  totalRowCount,
  density = 'comfortable',
  onAddColumn,
  onEditColumn,
  onMoveColumn,
  onDuplicateColumn,
  onDeleteColumn,
  onResizeColumn,
  onAddRow,
  onDuplicateRow,
  onCopyRow,
  onDeleteRow,
  onExpandRow,
  onUpdateCell,
  onAddTagOption,
  onOpenLightbox,
}) => {
  const [openMenuColId, setOpenMenuColId] = useState<string | null>(null);
  const [infoRowId, setInfoRowId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const infoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuColId && !infoRowId) return;
    const onOutside = (e: MouseEvent) => {
      if (openMenuColId && menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuColId(null);
      }
      if (infoRowId && infoRef.current && !infoRef.current.contains(e.target as Node)) {
        setInfoRowId(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [openMenuColId, infoRowId]);

  const startResize = (e: React.MouseEvent, col: ColumnSchema) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = col.width;

    const onMove = (ev: MouseEvent) => {
      const nextWidth = Math.max(90, Math.min(600, startWidth + (ev.clientX - startX)));
      onResizeColumn(col.id, nextWidth);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const cellPadClass = density === 'compact' ? 'px-1.5 py-0.5' : 'px-1.5 py-1.5';

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-white dark:bg-slate-950">
      <div className="flex-1 overflow-auto">
        <table className="w-max min-w-full border-collapse text-left">
          <thead className="sticky top-0 z-20 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0] dark:bg-slate-900 dark:shadow-[0_1px_0_0_#1e293b]">
            <tr>
              <th className="sticky left-0 z-30 w-32 min-w-[128px] border-r border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-900">
                #
              </th>

              {columns.map((col, idx) => (
                <th
                  key={col.id}
                  style={{ width: col.width, minWidth: col.width }}
                  className="group/col relative border-r border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 select-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEditColumn(col)}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left hover:text-indigo-600 dark:hover:text-indigo-400"
                      title="Click to configure column"
                    >
                      <ColumnIcon type={col.type} />
                      <span className="truncate">{col.name}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuColId((prev) => (prev === col.id ? null : col.id));
                      }}
                      className="rounded p-0.5 text-slate-400 opacity-60 hover:bg-slate-200/70 hover:text-slate-700 group-hover/col:opacity-100 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      title="Column options"
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {openMenuColId === col.id && (
                    <div
                      ref={menuRef}
                      className="absolute right-1 top-full z-40 mt-1 w-48 rounded-xl border border-slate-200 bg-white p-1.5 font-normal text-slate-700 shadow-xl dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuColId(null);
                          onEditColumn(col);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5 text-slate-400" />
                        Edit Column & Tags
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          setOpenMenuColId(null);
                          onMoveColumn(col.id, 'left');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-40 dark:hover:bg-slate-700"
                      >
                        <ArrowLeft className="h-3.5 w-3.5 text-slate-400" />
                        Move Left
                      </button>
                      <button
                        type="button"
                        disabled={idx === columns.length - 1}
                        onClick={() => {
                          setOpenMenuColId(null);
                          onMoveColumn(col.id, 'right');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-40 dark:hover:bg-slate-700"
                      >
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                        Move Right
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuColId(null);
                          onDuplicateColumn(col.id);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-700"
                      >
                        <Copy className="h-3.5 w-3.5 text-slate-400" />
                        Duplicate Column
                      </button>
                      <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
                      <button
                        type="button"
                        disabled={columns.length <= 1}
                        onClick={() => {
                          setOpenMenuColId(null);
                          onDeleteColumn(col.id);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Column
                      </button>
                    </div>
                  )}

                  <div
                    onMouseDown={(e) => startResize(e, col)}
                    className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-indigo-400"
                    title="Drag to resize column"
                  />
                </th>
              ))}

              <th className="w-36 bg-slate-50 px-2 py-1.5 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={onAddColumn}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50/50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Column
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-950">
            {rows.map((row, rowIndex) => (
              <tr
                key={row.id}
                className="group/row transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-900/70"
              >
                <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-1.5 py-2 text-center align-top group-hover/row:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:group-hover/row:bg-slate-900">
                  <div className="relative flex items-center justify-center gap-0.5">
                    <span
                      className={`w-5 text-[11px] font-medium text-slate-400 ${
                        infoRowId === row.id ? 'hidden' : 'group-hover/row:hidden'
                      }`}
                    >
                      {rowIndex + 1}
                    </span>
                    <div
                      className={`items-center gap-0.5 ${
                        infoRowId === row.id ? 'flex' : 'hidden group-hover/row:flex'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onExpandRow(row.id)}
                        className="rounded p-1 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-indigo-950 dark:hover:text-indigo-400"
                        title="Open row drawer"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyRow(row)}
                        className="rounded p-1 text-slate-500 hover:bg-emerald-50 hover:text-emerald-600 dark:text-slate-400 dark:hover:bg-emerald-950 dark:hover:text-emerald-400"
                        title="Copy bug for WhatsApp / Slack / Jira"
                      >
                        <ClipboardCopy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateRow(row.id)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        title="Duplicate row"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInfoRowId((prev) => (prev === row.id ? null : row.id));
                        }}
                        className={`rounded p-1 transition ${
                          infoRowId === row.id
                            ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                            : 'text-slate-500 hover:bg-sky-50 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-sky-950 dark:hover:text-sky-400'
                        }`}
                        title="Row audit info (Reported / Updated by)"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRow(row.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950 dark:hover:text-rose-400"
                        title="Delete row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {infoRowId === row.id && (
                      <div
                        ref={infoRef}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs shadow-xl dark:border-slate-700 dark:bg-slate-800"
                      >
                        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Row Activity
                        </div>
                        <div className="space-y-2">
                          <div>
                            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              Reported by
                            </div>
                            <div className="truncate text-xs text-slate-900 dark:text-white">
                              {row.createdBy || 'Team member'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {new Date(row.createdAt).toLocaleString()}
                            </div>
                          </div>
                          <div className="border-t border-slate-100 pt-2 dark:border-slate-700">
                            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              Last updated by
                            </div>
                            <div className="truncate text-xs text-slate-900 dark:text-white">
                              {row.updatedBy || row.createdBy || 'Team member'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {new Date(row.updatedAt).toLocaleString()}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </td>

                {columns.map((col) => {
                  const val = row.cells[col.id] ?? null;
                  return (
                    <td
                      key={col.id}
                      style={{ width: col.width, minWidth: col.width }}
                      className={`border-r border-slate-200 align-top dark:border-slate-800 ${cellPadClass}`}
                    >
                      {col.type === 'image' ? (
                        <ImageCell
                          images={Array.isArray(val) ? (val as ImageAttachment[]) : []}
                          onChange={(next) => onUpdateCell(row.id, col.id, next)}
                          onOpenLightbox={(idx) => onOpenLightbox(row.id, col.id, col.name, idx)}
                        />
                      ) : col.type === 'status' || col.type === 'multi_select' ? (
                        <StatusCell
                          mode={col.type}
                          options={col.options ?? []}
                          value={val as string | string[] | null}
                          onChange={(next) => onUpdateCell(row.id, col.id, next)}
                          onAddOption={(opt) => onAddTagOption(col.id, opt)}
                        />
                      ) : (
                        <TextCell
                          column={col}
                          row={row}
                          onChange={(next) => onUpdateCell(row.id, col.id, next)}
                        />
                      )}
                    </td>
                  );
                })}

                <td className="px-2 py-2 align-top">
                  <button
                    type="button"
                    onClick={() => onExpandRow(row.id)}
                    className="rounded px-2 py-1 text-[11px] text-slate-400 opacity-0 hover:bg-slate-100 hover:text-slate-700 group-hover/row:opacity-100 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    Inspect
                  </button>
                </td>
              </tr>
            ))}

            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                    {totalRowCount === 0
                      ? 'No rows in this sheet yet.'
                      : 'No rows match your current search or filter.'}
                  </p>
                  {totalRowCount === 0 && (
                    <button
                      type="button"
                      onClick={onAddRow}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add First Row
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={onAddRow}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-400 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Row
        </button>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Tip: Click any <span className="font-semibold text-slate-700 dark:text-slate-200">Image</span> cell and press{' '}
          <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            Ctrl+V
          </kbd>{' '}
          to paste a screenshot directly.
        </div>
      </div>
    </div>
  );
};
