import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Menu,
  Moon,
  PanelLeftOpen,
  Plus,
  Redo2,
  Search,
  Settings,
  Share2,
  Sun,
  Undo2,
  Upload,
  Users,
} from 'lucide-react';
import { ColumnSchema, Sheet, TAG_COLOR_STYLES } from '../types/sheet';
import { PresenceUser } from '../storage/syncClient';
import { FilterRule, SortConfig } from '../utils/filterSort';
import { FilterSortControls } from './FilterSortControls';

interface SheetHeaderProps {
  sheet: Sheet;
  filteredCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeStatusColId: string | null;
  statusFilterTagId: string | null;
  onChangeStatusFilter: (colId: string | null, tagId: string | null) => void;
  filterRules: FilterRule[];
  sort: SortConfig | null;
  onChangeFilters: (rules: FilterRule[]) => void;
  onChangeSort: (sort: SortConfig | null) => void;
  onRenameSheet: (name: string) => void;
  onAddColumn: () => void;
  onAddRow: () => void;
  onSaveAsTemplate: () => void;
  onExportHtml: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onCopyShareLink: () => void;
  wsConnected: boolean;
  presenceUsers: PresenceUser[];
  showPresence: boolean;
  isDark: boolean;
  onToggleQuickTheme: () => void;
  onOpenSettings: () => void;
  isTemplateSaved: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  sidebarCollapsed: boolean;
  onToggleDesktopSidebar: () => void;
  onToggleMobileSidebar: () => void;
}

export const SheetHeader: React.FC<SheetHeaderProps> = ({
  sheet,
  filteredCount,
  searchQuery,
  onSearchChange,
  activeStatusColId,
  statusFilterTagId,
  onChangeStatusFilter,
  filterRules,
  sort,
  onChangeFilters,
  onChangeSort,
  onRenameSheet,
  onAddColumn,
  onAddRow,
  onSaveAsTemplate,
  onExportHtml,
  onExportCsv,
  onExportJson,
  onImportJson,
  onCopyShareLink,
  wsConnected,
  presenceUsers,
  showPresence,
  isDark,
  onToggleQuickTheme,
  onOpenSettings,
  isTemplateSaved,
  canUndo,
  canRedo,
  undoCount,
  redoCount,
  onUndo,
  onRedo,
  sidebarCollapsed,
  onToggleDesktopSidebar,
  onToggleMobileSidebar,
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [exportOpen]);

  const statusColumns: ColumnSchema[] = sheet.columns.filter((c) => c.type === 'status');
  const summaryCol =
    statusColumns.find((c) => c.id === activeStatusColId) ?? statusColumns[0] ?? null;

  const countsByTag = new Map<string, number>();
  if (summaryCol) {
    for (const row of sheet.rows) {
      const val = row.cells[summaryCol.id];
      if (typeof val === 'string' && val) {
        countsByTag.set(val, (countsByTag.get(val) ?? 0) + 1);
      }
    }
  }

  return (
    <header className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
            title="Toggle sheets sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={onToggleDesktopSidebar}
              className="hidden rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={sheet.name}
              onChange={(e) => onRenameSheet(e.target.value)}
              className="w-full max-w-md truncate rounded-md bg-transparent px-1 py-0.5 text-lg font-bold text-slate-900 outline-none hover:bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500/30 dark:text-slate-100 dark:hover:bg-slate-800 dark:focus:bg-slate-800"
              aria-label="Sheet Name"
            />
            <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{sheet.columns.length} columns</span>
              <span>•</span>
              <span>
                {filteredCount === sheet.rows.length
                  ? `${sheet.rows.length} rows`
                  : `${filteredCount} of ${sheet.rows.length} rows`}
              </span>
              {sheet.syncedAt && (
                <>
                  <span>•</span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Synced {new Date(sheet.syncedAt).toLocaleTimeString()}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title={canUndo ? `Undo (${undoCount}/5) • Ctrl+Z` : 'Nothing to undo'}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title={canRedo ? `Redo (${redoCount}/5) • Ctrl+Y` : 'Nothing to redo'}
              className="inline-flex items-center gap-1 border-l border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {wsConnected && showPresence && (
            <div
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              title={presenceUsers.map((u) => u.userName).join(', ') || 'Live sync active'}
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              <Users className="h-3 w-3" />
              <span>{Math.max(1, presenceUsers.length)} live</span>
            </div>
          )}

          <button
            type="button"
            onClick={onCopyShareLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Copy direct link to this sheet for teammates"
          >
            <Share2 className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
            Share Link
          </button>

          <button
            type="button"
            onClick={onSaveAsTemplate}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              isTemplateSaved
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
            title={
              isTemplateSaved
                ? 'Template is saved (click to remove saved template)'
                : 'Save this column layout as a reusable template'
            }
          >
            {isTemplateSaved ? (
              <BookmarkCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            )}
            {isTemplateSaved ? 'Template Saved' : 'Save Template'}
          </button>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportJson(file);
                e.target.value = '';
              }
            }}
          />

          <div ref={exportRef} className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              Export / Import
            </button>
            {exportOpen && (
              <div className="absolute right-0 top-full z-40 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExportHtml();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <FileText className="h-3.5 w-3.5 text-indigo-500" />
                  Visual HTML / PDF Report
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExportCsv();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  Export CSV Table
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onExportJson();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  Backup Sheet JSON
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    importInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Upload className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  Import Sheet JSON
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onAddColumn}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Column
          </button>

          <button
            type="button"
            onClick={onAddRow}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Row
          </button>

          <button
            type="button"
            onClick={onToggleQuickTheme}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            title="Open Settings"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {summaryCol ? (
            <>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Filter className="h-3 w-3" />
                {statusColumns.length > 1 ? (
                  <select
                    value={summaryCol.id}
                    onChange={(e) => onChangeStatusFilter(e.target.value, null)}
                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {statusColumns.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span>{summaryCol.name}:</span>
                )}
              </span>

              <button
                type="button"
                onClick={() => onChangeStatusFilter(summaryCol.id, null)}
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                  statusFilterTagId === null
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-600'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                All ({sheet.rows.length})
              </button>

              {(summaryCol.options ?? []).map((opt) => {
                const st = TAG_COLOR_STYLES[opt.color] ?? TAG_COLOR_STYLES.slate;
                const count = countsByTag.get(opt.id) ?? 0;
                const active = statusFilterTagId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeStatusFilter(summaryCol.id, active ? null : opt.id)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-600 dark:bg-indigo-950 dark:text-indigo-200'
                        : `${st.bg} ${st.text} ${st.border} hover:opacity-90`
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                    {opt.label} ({count})
                  </button>
                );
              })}
            </>
          ) : (
            <span className="text-xs text-slate-400">
              Add a Status column to filter and summarize tags here.
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterSortControls
            columns={sheet.columns}
            filterRules={filterRules}
            sort={sort}
            onChangeFilters={onChangeFilters}
            onChangeSort={onChangeSort}
          />

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search rows..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-400 dark:focus:bg-slate-800"
            />
          </div>
        </div>
      </div>
    </header>
  );
};
