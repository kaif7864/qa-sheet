import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  CloudUpload,
  DownloadCloud,
  FileSpreadsheet,
  Loader2,
  Lock,
  LogOut,
  PanelLeftClose,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { Sheet, SheetTemplate } from '../types/sheet';
import { SyncStatus } from '../storage/syncClient';

interface SidebarProps {
  sheets: Sheet[];
  activeSheetId: string;
  templates: SheetTemplate[];
  customTemplates: SheetTemplate[];
  syncStatus: SyncStatus;
  wsConnected: boolean;
  isSyncing: boolean;
  userName: string;
  userEmail: string;
  userRole: 'admin' | 'tester';
  onChangeUserName: (name: string) => void;
  onSignOut: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectSheet: (id: string) => void;
  onCreateSheet: (name: string, template: SheetTemplate) => void;
  onDeleteSheet: (id: string, adminPassword: string) => Promise<void>;
  onDeleteCustomTemplate: (id: string) => void;
  onRefreshServer: () => void;
  onPushCurrentSheet: () => void;
  onPullFromServer: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  sheets,
  activeSheetId,
  templates,
  customTemplates,
  syncStatus,
  wsConnected,
  isSyncing,
  userName,
  userEmail,
  userRole,
  onChangeUserName,
  onSignOut,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onSelectSheet,
  onCreateSheet,
  onDeleteSheet,
  onDeleteCustomTemplate,
  onRefreshServer,
  onPushCurrentSheet,
  onPullFromServer,
}) => {
  const [showNewModal, setShowNewModal] = useState(false);
  const [newSheetName, setNewSheetName] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState(templates[0]?.id ?? '');

  const [pendingDeleteSheet, setPendingDeleteSheet] = useState<Sheet | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingSheet, setDeletingSheet] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const allTemplates = [...templates, ...customTemplates];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const tpl = allTemplates.find((t) => t.id === selectedTemplateId) ?? allTemplates[0];
    if (!tpl) return;
    onCreateSheet(newSheetName.trim() || tpl.name, tpl);
    setNewSheetName('');
    setShowNewModal(false);
  };

  const content = (
    <aside className="flex h-full w-[82vw] max-w-72 flex-col border-r border-slate-200 bg-slate-900 text-slate-100 lg:w-64 xl:w-68">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500 font-bold text-white shadow-sm">
            Q
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">QA Sheet</div>
            <div className="text-[10px] text-slate-400">Dynamic Visual Bug Sheets</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="p-3">
        <button
          type="button"
          onClick={() => {
            setSelectedTemplateId(templates[0]?.id ?? '');
            setShowNewModal(true);
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          New QA Sheet
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-1">
        <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Your Sheets ({sheets.length})
        </div>
        <div className="space-y-1">
          {sheets.map((s) => {
            const active = s.id === activeSheetId;
            return (
              <div
                key={s.id}
                onClick={() => {
                  onSelectSheet(s.id);
                  onCloseMobile();
                }}
                className={`group flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                  active
                    ? 'border-l-2 border-indigo-400 bg-slate-800/95 font-semibold text-white shadow-2xs'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <FileSpreadsheet
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-indigo-400' : 'text-slate-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="truncate">{s.name}</div>
                    <div className="text-[10px] font-normal text-slate-400">
                      {s.rows.length} rows • {s.columns.length} cols
                    </div>
                  </div>
                </div>

                {userRole === 'admin' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPendingDeleteSheet(s);
                      setDeletePassword('');
                      setDeleteError(null);
                    }}
                    className="rounded p-1 text-slate-400 opacity-65 transition hover:bg-rose-500/20 hover:text-rose-300 hover:opacity-100 group-hover:opacity-100"
                    title="Delete sheet (Admin only)"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="border-t border-slate-800 bg-slate-950/50 p-3 text-xs">
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-2.5 py-2">
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-100">{userEmail}</div>
            <div className="text-[10px] uppercase tracking-wider text-indigo-400">
              {userRole}
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mb-2.5">
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Tester Name
          </label>
          <input
            type="text"
            value={userName}
            onChange={(e) => onChangeUserName(e.target.value)}
            placeholder="Your name..."
            className="w-full rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {syncStatus.online ? (
              <Cloud className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span className="font-medium text-slate-200">
              {syncStatus.online
                ? wsConnected
                  ? 'Live Sync Active'
                  : 'Cloud DB Online'
                : 'Local-First Mode'}
            </span>
          </div>
          <button
            type="button"
            onClick={onRefreshServer}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="Check sync server"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
          {syncStatus.online
            ? `Supabase + Cloudinary (${syncStatus.cloudinaryFolder || 'qa-sheet-studio'}) auto-syncing live.`
            : 'Saved offline in IndexedDB. Check internet or Supabase env.'}
        </p>

        {syncStatus.online && (
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={isSyncing}
              onClick={onPushCurrentSheet}
              className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600/20 px-2 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-600/30 disabled:opacity-50"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Push Sheet
            </button>
            <button
              type="button"
              disabled={isSyncing}
              onClick={onPullFromServer}
              className="inline-flex items-center justify-center gap-1 rounded-md bg-slate-800 px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
            >
              <DownloadCloud className="h-3.5 w-3.5" />
              Pull All
            </button>
          </div>
        )}
      </div>

      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 text-slate-900 backdrop-blur-[1px]"
          onClick={() => setShowNewModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">Create New QA Sheet</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Sheet Name
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newSheetName}
                  onChange={(e) => setNewSheetName(e.target.value)}
                  placeholder="e.g., Checkout Flow v3, Mobile Safari QA..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Choose Starter Structure (Fully Customizable Later)
                </label>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {allTemplates.map((tpl) => {
                    const isCustom = customTemplates.some((ct) => ct.id === tpl.id);
                    const selected = selectedTemplateId === tpl.id;
                    return (
                      <div
                        key={tpl.id}
                        onClick={() => setSelectedTemplateId(tpl.id)}
                        className={`flex cursor-pointer items-start justify-between rounded-xl border p-3 transition ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {tpl.name}
                            </span>
                            {isCustom && (
                              <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                Saved Template
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">{tpl.description}</p>
                          <div className="mt-2 flex flex-wrap gap-1">
                            {tpl.columns.map((c) => (
                              <span
                                key={c.id}
                                className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200"
                              >
                                {c.name}
                              </span>
                            ))}
                          </div>
                        </div>

                        {isCustom && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCustomTemplate(tpl.id);
                            }}
                            className="ml-2 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete saved template"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Create Sheet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingDeleteSheet && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 text-slate-900 backdrop-blur-[1px]"
          onClick={() => !deletingSheet && setPendingDeleteSheet(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-rose-600" />
                <h2 className="text-base font-semibold">Admin Confirmation Required</h2>
              </div>
              <button
                type="button"
                disabled={deletingSheet}
                onClick={() => setPendingDeleteSheet(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setDeleteError(null);
                if (!deletePassword) {
                  setDeleteError('Please enter your admin password.');
                  return;
                }
                setDeletingSheet(true);
                try {
                  await onDeleteSheet(pendingDeleteSheet.id, deletePassword);
                  setPendingDeleteSheet(null);
                  setDeletePassword('');
                } catch (err) {
                  setDeleteError(err instanceof Error ? err.message : 'Failed to delete sheet');
                } finally {
                  setDeletingSheet(false);
                }
              }}
              className="space-y-4 p-5"
            >
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                You are about to permanently delete{' '}
                <span className="font-semibold text-slate-900 dark:text-white">
                  &ldquo;{pendingDeleteSheet.name}&rdquo;
                </span>{' '}
                ({pendingDeleteSheet.rows.length} rows). Enter your password to confirm.
              </p>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Admin Password
                </label>
                <input
                  type="password"
                  autoFocus
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter your password..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {deleteError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                  {deleteError}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  disabled={deletingSheet}
                  onClick={() => setPendingDeleteSheet(null)}
                  className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deletingSheet}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {deletingSheet && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Delete Sheet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </aside>
  );

  return (
    <>
      {!collapsed && <div className="hidden h-full lg:block">{content}</div>}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-slate-950/50 lg:hidden"
          onClick={onCloseMobile}
        >
          <div className="h-full" onClick={(e) => e.stopPropagation()}>
            {content}
          </div>
        </div>
      )}
    </>
  );
};
