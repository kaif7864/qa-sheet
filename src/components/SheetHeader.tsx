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
  MoreHorizontal,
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
  X,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!exportOpen && !mobileMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (exportOpen && exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
      if (
        mobileMenuOpen &&
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(e.target as Node)
      ) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [exportOpen, mobileMenuOpen]);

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
    <header className="relative z-40 border-b border-slate-200 bg-white px-3 py-2.5 sm:px-6 sm:py-3.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            className="shrink-0 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            title="Toggle sheets sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>

          {sidebarCollapsed && (
            <button
              type="button"
              onClick={onToggleDesktopSidebar}
              className="hidden shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={sheet.name}
                onChange={(e) => onRenameSheet(e.target.value)}
                className="w-full max-w-md truncate rounded-md bg-transparent px-1 py-0.5 text-base font-bold tracking-tight text-slate-900 outline-none hover:bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500/30 sm:text-lg dark:text-slate-100 dark:hover:bg-slate-800 dark:focus:bg-slate-800"
                aria-label="Sheet Name"
              />
              {wsConnected && showPresence && (
                <span
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 md:hidden dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  title={presenceUsers.map((u) => u.userName).join(', ') || 'Live sync active'}
                >
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  {Math.max(1, presenceUsers.length)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 truncate px-1 text-[11px] text-slate-500 sm:gap-2 sm:text-xs dark:text-slate-400">
              <span>{sheet.columns.length} cols</span>
              <span>•</span>
              <span>
                {filteredCount === sheet.rows.length
                  ? `${sheet.rows.length} rows`
                  : `${filteredCount}/${sheet.rows.length} rows`}
              </span>
              {sheet.syncedAt && (
                <>
                  <span className="hidden sm:inline">•</span>
                  <span className="hidden truncate text-emerald-600 sm:inline dark:text-emerald-400">
                    Synced {new Date(sheet.syncedAt).toLocaleTimeString()}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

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

        {/* Compact Mobile Primary Controls */}
        <div className="flex shrink-0 items-center gap-1.5 md:hidden">
          <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title={canUndo ? `Undo (${undoCount}/5)` : 'Nothing to undo'}
              className="p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-35 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title={canRedo ? `Redo (${redoCount}/5)` : 'Nothing to redo'}
              className="border-l border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-35 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onAddRow}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Row
          </button>

          <div ref={mobileMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              title="More sheet actions"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {mobileMenuOpen && (
              <div className="absolute right-0 top-full z-50 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onAddColumn();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5 text-indigo-500" />
                  Add Column
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onCopyShareLink();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Share2 className="h-3.5 w-3.5 text-indigo-500" />
                  Copy Share Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSaveAsTemplate();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {isTemplateSaved ? (
                    <BookmarkCheck className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  {isTemplateSaved ? 'Template Saved (Remove)' : 'Save as Template'}
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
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
                    setMobileMenuOpen(false);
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
                    setMobileMenuOpen(false);
                    onExportJson();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5 text-slate-500" />
                  Backup Sheet JSON
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    importInputRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Upload className="h-3.5 w-3.5 text-slate-500" />
                  Import Sheet JSON
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onToggleQuickTheme();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {isDark ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  {isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Settings className="h-3.5 w-3.5 text-slate-500" />
                  Settings & Team Access
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Full Laptop / Desktop Action Bar */}
        <div className="hidden shrink-0 flex-wrap items-center gap-2 md:flex">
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
            <span className="hidden xl:inline">Share Link</span>
            <span className="xl:hidden">Share</span>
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
            <span className="hidden xl:inline">
              {isTemplateSaved ? 'Template Saved' : 'Save Template'}
            </span>
          </button>

          <div ref={exportRef} className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Export or Import sheet"
            >
              <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span className="hidden xl:inline">Export / Import</span>
              <span className="xl:hidden">Export</span>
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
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

      {/* Filter & Search Toolbar */}
      <div className="mt-2.5 flex flex-col gap-2 sm:mt-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {summaryCol ? (
            <>
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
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
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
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
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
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

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search rows..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-400 dark:focus:bg-slate-800"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                title="Clear search"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <FilterSortControls
            columns={sheet.columns}
            filterRules={filterRules}
            sort={sort}
            onChangeFilters={onChangeFilters}
            onChangeSort={onChangeSort}
          />
        </div>
      </div>

      {/* Active Filter / Sort Summary Pills */}
      {(filterRules.length > 0 || sort !== null) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] dark:border-slate-800">
          <span className="font-medium text-slate-400">Active:</span>
          {filterRules.map((rule) => {
            const col = sheet.columns.find((c) => c.id === rule.columnId);
            const colName = col?.name ?? 'Column';
            const optLabel =
              (col?.type === 'status' || col?.type === 'multi_select') && rule.value
                ? col.options?.find((o) => o.id === rule.value)?.label ?? rule.value
                : rule.value;
            return (
              <span
                key={rule.id}
                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300"
              >
                <span>
                  {colName} {rule.operator.replace(/_/g, ' ')}
                  {optLabel ? ` "${optLabel}"` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeFilters(filterRules.filter((r) => r.id !== rule.id))}
                  className="rounded hover:bg-indigo-200/60 dark:hover:bg-indigo-900"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
          {sort && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50/70 px-2 py-0.5 font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
              <span>
                Sort:{' '}
                {sort.field === '__createdAt'
                  ? 'Created'
                  : sort.field === '__updatedAt'
                    ? 'Updated'
                    : sheet.columns.find((c) => c.id === sort.field)?.name ?? 'Column'}{' '}
                ({sort.direction === 'asc' ? '↑' : '↓'})
              </span>
              <button
                type="button"
                onClick={() => onChangeSort(null)}
                className="rounded hover:bg-amber-200/60 dark:hover:bg-amber-900"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              onChangeFilters([]);
              onChangeSort(null);
            }}
            className="ml-1 font-medium text-rose-600 hover:underline dark:text-rose-400"
          >
            Reset all
          </button>
        </div>
      )}
    </header>
  );
};
