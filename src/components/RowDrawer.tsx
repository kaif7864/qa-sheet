import React from 'react';
import { ClipboardCopy, Info, Trash2, X } from 'lucide-react';
import { CellValue, ColumnSchema, ImageAttachment, SheetRow, TagOption } from '../types/sheet';
import { ImageCell } from './cells/ImageCell';
import { StatusCell } from './cells/StatusCell';
import { TextCell } from './cells/TextCell';

interface RowDrawerProps {
  row: SheetRow;
  columns: ColumnSchema[];
  onClose: () => void;
  onCopyRow: (row: SheetRow) => void;
  onUpdateCell: (rowId: string, columnId: string, value: CellValue) => void;
  onAddTagOption: (columnId: string, option: TagOption) => void;
  onOpenLightbox: (rowId: string, columnId: string, columnName: string, index: number) => void;
  onDeleteRow: (rowId: string) => void;
}

export const RowDrawer: React.FC<RowDrawerProps> = ({
  row,
  columns,
  onClose,
  onCopyRow,
  onUpdateCell,
  onAddTagOption,
  onOpenLightbox,
  onDeleteRow,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900 sm:text-base dark:text-slate-100">
              Row Details
            </h3>
            <p className="truncate text-[11px] text-slate-500 sm:text-xs dark:text-slate-400">
              Created {new Date(row.createdAt).toLocaleString()}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => onCopyRow(row)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 sm:px-2.5 dark:text-indigo-400 dark:hover:bg-indigo-950"
              title="Copy bug summary"
            >
              <ClipboardCopy className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Copy Bug</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteRow(row.id);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 sm:px-2.5 dark:text-rose-400 dark:hover:bg-rose-950"
              title="Delete row"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Delete Row</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              title="Close details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500 sm:px-5 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Info className="h-3 w-3 text-sky-500" />
            Reported by:{' '}
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              {row.createdBy || 'Team member'}
            </strong>
          </span>
          <span>
            Last updated by:{' '}
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              {row.updatedBy || row.createdBy || 'Team member'}
            </strong>{' '}
            ({new Date(row.updatedAt).toLocaleString()})
          </span>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5 sm:space-y-4 sm:px-5 sm:py-4">
          {columns.map((col) => {
            const val = row.cells[col.id] ?? null;
            return (
              <div
                key={col.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    {col.name}
                  </label>
                  <span className="text-[10px] font-medium uppercase text-slate-400">
                    {col.type.replace('_', ' ')}
                  </span>
                </div>

                {col.type === 'image' ? (
                  <ImageCell
                    compact={false}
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
                  <div className="rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
                    <TextCell
                      column={col}
                      row={row}
                      onChange={(next) => onUpdateCell(row.id, col.id, next)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
