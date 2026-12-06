import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import {
  CellValue,
  ColumnSchema,
  ImageAttachment,
  Sheet,
  SheetRow,
  SheetTemplate,
  TagOption,
} from './types/sheet';
import { AppSettings, loadSettings, saveSettings } from './types/settings';
import { createId, getNextAutoNumber, renumberRowsSequentially } from './utils/id';
import {
  cloneColumnsWithFreshIds,
  createSheetFromTemplate,
  getStarterTemplates,
} from './utils/templates';
import {
  exportSheetAsCsv,
  exportSheetAsHtmlReport,
  exportSheetAsJson,
  formatRowForClipboard,
} from './utils/export';
import { FilterRule, SortConfig, applyFiltersAndSort } from './utils/filterSort';
import {
  deleteCustomTemplate,
  deleteSheetLocal,
  getAllSheets,
  getCustomTemplates,
  getMetaValue,
  getOfflineSyncQueue,
  saveCustomTemplate,
  saveOfflineSyncQueue,
  saveSheetLocal,
  setMetaValue,
} from './storage/indexedDb';
import {
  CLIENT_ID,
  PresenceUser,
  SyncStatus,
  SyncWsEvent,
  checkServerHealth,
  createSyncSocket,
  deleteRemoteSheet,
  deleteRemoteTemplate,
  fetchRemoteSheetById,
  fetchRemoteSheets,
  fetchRemoteTemplates,
  pushSheetToServer,
  remoteAddRow,
  remoteDeleteColumn,
  remoteDeleteRow,
  remoteReorderColumns,
  remoteUpdateCell,
  remoteUpdateSheetMeta,
  remoteUpsertColumn,
  remoteUpsertRow,
  saveRemoteTemplate,
  uploadAttachmentToCloudinary,
} from './storage/syncClient';
import {
  TeamMember,
  fetchMyMembership,
  getCurrentSession,
  onAuthChanged,
  signOutUser,
  updateMyPassword,
  verifyCurrentUserPassword,
} from './storage/authClient';
import { Sidebar } from './components/Sidebar';
import { SheetHeader } from './components/SheetHeader';
import { DynamicTable } from './components/DynamicTable';
import { ColumnModal } from './components/ColumnModal';
import { ImageLightbox } from './components/ImageLightbox';
import { RowDrawer } from './components/RowDrawer';
import { SettingsModal } from './components/SettingsModal';
import { LoginScreen } from './components/LoginScreen';

interface LightboxState {
  rowId: string;
  columnId: string;
  columnName: string;
  index: number;
}

export const App: React.FC = () => {
  const starterTemplates = useMemo(() => getStarterTemplates(), []);
  const [authLoading, setAuthLoading] = useState(true);
  const [membershipLoading, setMembershipLoading] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [membership, setMembership] = useState<TeamMember | null>(null);
  const [recoveryMode, setRecoveryMode] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('set_password') === '1'
  );
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [customTemplates, setCustomTemplates] = useState<SheetTemplate[]>([]);
  const [activeSheetId, setActiveSheetId] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const [userName, setUserName] = useState<string>(
    () => localStorage.getItem('qa_tester_name') || `Tester-${CLIENT_ID.slice(4, 8)}`
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [activeStatusColId, setActiveStatusColId] = useState<string | null>(null);
  const [statusFilterTagId, setStatusFilterTagId] = useState<string | null>(null);
  const [filterRules, setFilterRules] = useState<FilterRule[]>([]);
  const [sort, setSort] = useState<SortConfig | null>(null);

  const [columnModalState, setColumnModalState] = useState<{
    open: boolean;
    editing: ColumnSchema | null;
  }>({ open: false, editing: null });
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [drawerRowId, setDrawerRowId] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(
    () => localStorage.getItem('qa_sidebar_collapsed') === 'true'
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches
  );

  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    online: false,
    checkedAt: 0,
  });
  const [wsConnected, setWsConnected] = useState(false);
  const [presenceUsers, setPresenceUsers] = useState<PresenceUser[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const activeSheetIdRef = useRef(activeSheetId);
  activeSheetIdRef.current = activeSheetId;
  const sheetsRef = useRef(sheets);
  sheetsRef.current = sheets;
  const userNameRef = useRef(userName);
  userNameRef.current = userName;
  const syncOnlineRef = useRef(syncStatus.online);
  syncOnlineRef.current = syncStatus.online;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const isDark =
    settings.theme === 'dark' || (settings.theme === 'system' && systemPrefersDark);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const cellDebounceTimers = useRef<Map<string, number>>(new Map());
  const metaDebounceTimer = useRef<number | null>(null);
  const resizeDebounceTimer = useRef<number | null>(null);
  const wsControllerRef = useRef<ReturnType<typeof createSyncSocket> | null>(null);
  const pendingSheetCreatesRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendingRowAddsRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendingRowDeletesRef = useRef<Set<string>>(new Set());
  const unsyncedRowKeysRef = useRef<Set<string>>(new Set());
  const dirtyRowKeysRef = useRef<Set<string>>(new Set());
  const unsyncedSheetIdsRef = useRef<Set<string>>(new Set());
  const dirtySheetMetaIdsRef = useRef<Set<string>>(new Set());
  const localPushingSheetsRef = useRef<Set<string>>(new Set());
  const activeCloudWritesRef = useRef(0);
  const offlineAuthCachedRef = useRef(false);

  const persistOfflineQueue = useCallback(() => {
    void saveOfflineSyncQueue({
      unsyncedSheetIds: Array.from(unsyncedSheetIdsRef.current),
      unsyncedRowKeys: Array.from(unsyncedRowKeysRef.current),
      dirtyRowKeys: Array.from(dirtyRowKeysRef.current),
      pendingDeleteRowKeys: Array.from(pendingRowDeletesRef.current),
      dirtySheetMetaIds: Array.from(dirtySheetMetaIdsRef.current),
    }).catch(() => {});
  }, []);

  const runTrackedCloudWrite = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    activeCloudWritesRef.current += 1;
    try {
      return await fn();
    } finally {
      activeCloudWritesRef.current = Math.max(0, activeCloudWritesRef.current - 1);
    }
  }, []);

  const preserveLocalImagePreviews = useCallback(
    (incomingRow: SheetRow, localRow?: SheetRow): SheetRow => {
      if (!localRow) return incomingRow;
      const mergedCells = Object.fromEntries(
        Object.entries(incomingRow.cells).map(([colId, val]) => {
          if (Array.isArray(val) && Array.isArray(localRow.cells[colId])) {
            const localImgs = localRow.cells[colId] as ImageAttachment[];
            const merged = (val as ImageAttachment[]).map((img) => {
              const localMatch = localImgs.find((li) => li.id === img.id);
              return localMatch?.dataUrl ? { ...img, dataUrl: localMatch.dataUrl } : img;
            });
            return [colId, merged];
          }
          return [colId, val];
        })
      );
      return { ...incomingRow, cells: mergedCells };
    },
    []
  );

  const pushSheetSafely = useCallback(
    async (sheet: Sheet): Promise<Sheet> => {
      localPushingSheetsRef.current.add(sheet.id);
      try {
        const synced = await runTrackedCloudWrite(() => pushSheetToServer(sheet));
        unsyncedSheetIdsRef.current.delete(synced.id);
        dirtySheetMetaIdsRef.current.delete(synced.id);
        for (const key of Array.from(unsyncedRowKeysRef.current)) {
          if (key.startsWith(`${synced.id}:`)) unsyncedRowKeysRef.current.delete(key);
        }
        for (const key of Array.from(dirtyRowKeysRef.current)) {
          if (key.startsWith(`${synced.id}:`)) dirtyRowKeysRef.current.delete(key);
        }
        for (const key of Array.from(pendingRowDeletesRef.current)) {
          if (key.startsWith(`${synced.id}:`)) pendingRowDeletesRef.current.delete(key);
        }
        persistOfflineQueue();
        await saveSheetLocal(synced);
        setSheets((prev) => prev.map((s) => (s.id === synced.id ? synced : s)));
        return synced;
      } finally {
        localPushingSheetsRef.current.delete(sheet.id);
      }
    },
    [persistOfflineQueue, runTrackedCloudWrite]
  );

  const mergeAndReconcileSheets = useCallback(
    async (
      remoteSheets: Sheet[],
      localSheets: Sheet[],
      autoPushPending: boolean
    ): Promise<Sheet[]> => {
      const localById = new Map(localSheets.map((ls) => [ls.id, ls]));
      const remoteById = new Map(remoteSheets.map((rs) => [rs.id, rs]));

      // Clean up pending deletes that are already absent on server
      for (const delKey of Array.from(pendingRowDeletesRef.current)) {
        const sep = delKey.indexOf(':');
        if (sep === -1) continue;
        const sid = delKey.slice(0, sep);
        const rid = delKey.slice(sep + 1);
        const remoteSheet = remoteById.get(sid);
        if (!remoteSheet || !remoteSheet.rows.some((r) => r.id === rid)) {
          pendingRowDeletesRef.current.delete(delKey);
        }
      }

      type ReplayAction =
        | { type: 'pushSheet'; sheet: Sheet }
        | { type: 'addRow'; sheetId: string; row: SheetRow }
        | { type: 'upsertRow'; sheetId: string; row: SheetRow; columns: ColumnSchema[]; position: number }
        | { type: 'deleteRow'; sheetId: string; rowId: string };

      const replayQueue: ReplayAction[] = [];

      const mergedSheets: Sheet[] = remoteSheets.map((rs) => {
        const localSheet = localById.get(rs.id);
        if (
          localSheet &&
          dirtySheetMetaIdsRef.current.has(rs.id) &&
          localSheet.updatedAt >= rs.updatedAt
        ) {
          replayQueue.push({ type: 'pushSheet', sheet: localSheet });
          const seqRows = renumberRowsSequentially(localSheet.rows);
          return { ...localSheet, rows: seqRows, nextAutoNumber: getNextAutoNumber(seqRows) };
        }
        if (dirtySheetMetaIdsRef.current.has(rs.id) && localSheet && rs.updatedAt > localSheet.updatedAt) {
          dirtySheetMetaIdsRef.current.delete(rs.id);
        }

        const localRowsById = new Map((localSheet?.rows ?? []).map((r) => [r.id, r]));
        const syncedRows: SheetRow[] = [];

        rs.rows.forEach((r, idx) => {
          const rowKey = `${rs.id}:${r.id}`;
          if (pendingRowDeletesRef.current.has(rowKey)) {
            replayQueue.push({ type: 'deleteRow', sheetId: rs.id, rowId: r.id });
            return;
          }
          const localRow = localRowsById.get(r.id);
          if (localRow && dirtyRowKeysRef.current.has(rowKey) && localRow.updatedAt >= r.updatedAt) {
            syncedRows.push(localRow);
            replayQueue.push({
              type: 'upsertRow',
              sheetId: rs.id,
              row: localRow,
              columns: rs.columns,
              position: idx,
            });
            return;
          }
          dirtyRowKeysRef.current.delete(rowKey);
          syncedRows.push(preserveLocalImagePreviews(r, localRow));
        });

        const remoteRowIds = new Set(rs.rows.map((r) => r.id));
        const unsyncedLocalRows = (localSheet?.rows ?? []).filter((r) => {
          const rowKey = `${rs.id}:${r.id}`;
          if (remoteRowIds.has(r.id) || pendingRowDeletesRef.current.has(rowKey)) {
            unsyncedRowKeysRef.current.delete(rowKey);
            return false;
          }
          return unsyncedRowKeysRef.current.has(rowKey);
        });

        for (const ur of unsyncedLocalRows) {
          replayQueue.push({ type: 'addRow', sheetId: rs.id, row: ur });
        }

        const combinedRows = renumberRowsSequentially([...syncedRows, ...unsyncedLocalRows]);
        return {
          ...rs,
          rows: combinedRows,
          nextAutoNumber: getNextAutoNumber(combinedRows),
        };
      });

      // Retain any sheets created offline that have not been pushed yet
      for (const ls of localSheets) {
        if (!remoteById.has(ls.id) && unsyncedSheetIdsRef.current.has(ls.id)) {
          const seqRows = renumberRowsSequentially(ls.rows);
          const normalizedLocal = {
            ...ls,
            rows: seqRows,
            nextAutoNumber: getNextAutoNumber(seqRows),
          };
          mergedSheets.unshift(normalizedLocal);
          replayQueue.push({ type: 'pushSheet', sheet: normalizedLocal });
        } else if (remoteById.has(ls.id)) {
          unsyncedSheetIdsRef.current.delete(ls.id);
        }
      }

      persistOfflineQueue();
      for (const ms of mergedSheets) {
        await saveSheetLocal(ms);
      }

      if (autoPushPending && replayQueue.length > 0) {
        void (async () => {
          for (const action of replayQueue) {
            try {
              if (action.type === 'pushSheet') {
                await pushSheetSafely(action.sheet);
              } else if (action.type === 'addRow') {
                const key = `${action.sheetId}:${action.row.id}`;
                await runTrackedCloudWrite(async () => {
                  await remoteAddRow(action.sheetId, action.row, undefined, action.row.createdBy);
                });
                unsyncedRowKeysRef.current.delete(key);
                dirtyRowKeysRef.current.delete(key);
                persistOfflineQueue();
              } else if (action.type === 'upsertRow') {
                const key = `${action.sheetId}:${action.row.id}`;
                const syncedLocalRow = await runTrackedCloudWrite(() =>
                  remoteUpsertRow(action.sheetId, action.row, action.columns, action.position)
                );
                dirtyRowKeysRef.current.delete(key);
                persistOfflineQueue();
                setSheets((prev) =>
                  prev.map((s) => {
                    if (s.id !== action.sheetId) return s;
                    const next = {
                      ...s,
                      rows: s.rows.map((r) => (r.id === syncedLocalRow.id ? syncedLocalRow : r)),
                      syncedAt: Date.now(),
                    };
                    void saveSheetLocal(next);
                    return next;
                  })
                );
              } else if (action.type === 'deleteRow') {
                const key = `${action.sheetId}:${action.rowId}`;
                await runTrackedCloudWrite(() => remoteDeleteRow(action.sheetId, action.rowId));
                pendingRowDeletesRef.current.delete(key);
                persistOfflineQueue();
              }
            } catch {
              // Keep failed entries in IndexedDB queue for the next reconnect/pull
            }
          }
        })();
      }

      return mergedSheets;
    },
    [persistOfflineQueue, preserveLocalImagePreviews, pushSheetSafely, runTrackedCloudWrite]
  );

  const handleUpdateSettings = useCallback((next: AppSettings) => {
    const turningAutoSaveOn = !settingsRef.current.autoSaveCloud && next.autoSaveCloud;
    setSettings(next);
    saveSettings(next);
    if (turningAutoSaveOn) {
      const target = sheetsRef.current.find((s) => s.id === activeSheetIdRef.current);
      if (target) {
        void pushSheetSafely(target).catch(() => {});
      }
    }
  }, [pushSheetSafely]);

  const handleToggleQuickTheme = useCallback(() => {
    const nextTheme = isDark ? 'light' : 'dark';
    handleUpdateSettings({ ...settingsRef.current, theme: nextTheme });
  }, [isDark, handleUpdateSettings]);

  // 5-step Undo/Redo history per sheet
  const MAX_HISTORY_STEPS = 5;
  type SheetSnapshot = Pick<Sheet, 'name' | 'columns' | 'rows' | 'nextAutoNumber'>;
  const pastHistoryRef = useRef<Map<string, SheetSnapshot[]>>(new Map());
  const futureHistoryRef = useRef<Map<string, SheetSnapshot[]>>(new Map());
  const [historyTick, setHistoryTick] = useState(0);

  const snapshotSheet = (s: Sheet): SheetSnapshot => ({
    name: s.name,
    columns: JSON.parse(JSON.stringify(s.columns)) as ColumnSchema[],
    rows: JSON.parse(JSON.stringify(s.rows)) as SheetRow[],
    nextAutoNumber: s.nextAutoNumber,
  });

  const pushUndoSnapshot = useCallback((sheet: Sheet | undefined | null) => {
    if (!sheet) return;
    const past = pastHistoryRef.current.get(sheet.id) ?? [];
    const nextPast = [...past, snapshotSheet(sheet)].slice(-MAX_HISTORY_STEPS);
    pastHistoryRef.current.set(sheet.id, nextPast);
    futureHistoryRef.current.set(sheet.id, []);
    setHistoryTick((t) => t + 1);
  }, []);

  const markSheetSynced = useCallback((sheetId: string) => {
    const now = Date.now();
    setSheets((prev) =>
      prev.map((s) => {
        if (s.id !== sheetId) return s;
        const next = { ...s, syncedAt: now };
        void saveSheetLocal(next);
        return next;
      })
    );
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const handleToggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('qa_sidebar_collapsed', String(next));
      return next;
    });
  }, []);

  const handleChangeUserName = (name: string) => {
    setUserName(name);
    localStorage.setItem('qa_tester_name', name);
    wsControllerRef.current?.sendJoin();
  };

  const refreshServerStatus = useCallback(async () => {
    const status = await checkServerHealth();
    setSyncStatus(status);
    return status;
  }, []);

  const handleWsEvent = useCallback((event: SyncWsEvent) => {
    if (event.type === 'presence:update') {
      if (event.sheetId === activeSheetIdRef.current) {
        setPresenceUsers(event.users);
      }
      return;
    }

    if (event.type === 'db:sheet_upsert') {
      const m = event.sheetMeta;
      setSheets((prev) => {
        const existing = prev.find((s) => s.id === m.id);
        if (existing) {
          return prev.map((s) => {
            if (s.id !== m.id) return s;
            const next = {
              ...s,
              name: m.name,
              description: m.description,
              nextAutoNumber: Math.max(s.nextAutoNumber, m.nextAutoNumber),
              updatedAt: m.updatedAt,
              syncedAt: Date.now(),
            };
            void saveSheetLocal(next);
            return next;
          });
        }
        const created: Sheet = {
          id: m.id,
          name: m.name,
          description: m.description,
          nextAutoNumber: m.nextAutoNumber,
          createdAt: m.createdAt,
          updatedAt: m.updatedAt,
          syncedAt: Date.now(),
          columns: [],
          rows: [],
        };
        void saveSheetLocal(created);
        return [created, ...prev];
      });
      return;
    }

    if (event.type === 'db:sheet_delete') {
      void deleteSheetLocal(event.sheetId);
      setSheets((prev) => {
        const remaining = prev.filter((s) => s.id !== event.sheetId);
        if (activeSheetIdRef.current === event.sheetId && remaining.length > 0) {
          setActiveSheetId(remaining[0].id);
        }
        return remaining;
      });
      return;
    }

    if (event.type === 'db:column_upsert') {
      setSheets((prev) =>
        prev.map((s) => {
          if (s.id !== event.sheetId) return s;
          const exists = s.columns.some((c) => c.id === event.column.id);
          let nextCols: ColumnSchema[];
          if (exists) {
            nextCols = s.columns.map((c) => (c.id === event.column.id ? event.column : c));
          } else {
            nextCols = [...s.columns];
            const pos = Math.max(0, Math.min(event.position, nextCols.length));
            nextCols.splice(pos, 0, event.column);
          }
          const next = { ...s, columns: nextCols, syncedAt: Date.now() };
          void saveSheetLocal(next);
          return next;
        })
      );
      return;
    }

    if (event.type === 'db:column_delete') {
      if (localPushingSheetsRef.current.has(event.sheetId)) return;
      setSheets((prev) =>
        prev.map((s) => {
          if (s.id !== event.sheetId) return s;
          const next = {
            ...s,
            columns: s.columns.filter((c) => c.id !== event.columnId),
            syncedAt: Date.now(),
          };
          void saveSheetLocal(next);
          return next;
        })
      );
      return;
    }

    if (event.type === 'db:row_upsert') {
      const rowKey = `${event.sheetId}:${event.row.id}`;
      if (pendingRowDeletesRef.current.has(rowKey)) return;
      setSheets((prev) =>
        prev.map((s) => {
          if (s.id !== event.sheetId) return s;
          const existing = s.rows.find((r) => r.id === event.row.id);
          let nextRows: SheetRow[];
          if (existing) {
            // Skip overwriting while user is actively typing in this row or local edit is newer
            const hasPendingTyping = Array.from(cellDebounceTimers.current.keys()).some((k) =>
              k.startsWith(`${event.sheetId}:${event.row.id}:`)
            );
            if (
              hasPendingTyping ||
              (dirtyRowKeysRef.current.has(`${event.sheetId}:${event.row.id}`) &&
                existing.updatedAt >= event.row.updatedAt) ||
              (activeCloudWritesRef.current > 0 && existing.updatedAt > event.row.updatedAt)
            ) {
              return s;
            }
            nextRows = s.rows.map((r) =>
              r.id === event.row.id
                ? preserveLocalImagePreviews(event.row, r)
                : r
            );
          } else {
            nextRows = [...s.rows];
            const pos = Math.max(0, Math.min(event.position, nextRows.length));
            nextRows.splice(pos, 0, event.row);
          }
          const sequentialRows = renumberRowsSequentially(nextRows);
          const next = {
            ...s,
            rows: sequentialRows,
            nextAutoNumber: getNextAutoNumber(sequentialRows),
            syncedAt: Date.now(),
          };
          void saveSheetLocal(next);
          return next;
        })
      );
      return;
    }

    if (event.type === 'db:row_delete') {
      if (localPushingSheetsRef.current.has(event.sheetId)) return;
      const delKey = `${event.sheetId}:${event.rowId}`;
      unsyncedRowKeysRef.current.delete(delKey);
      dirtyRowKeysRef.current.delete(delKey);
      persistOfflineQueue();
      setSheets((prev) =>
        prev.map((s) => {
          if (s.id !== event.sheetId) return s;
          const nextRows = renumberRowsSequentially(
            s.rows.filter((r) => r.id !== event.rowId)
          );
          const next = {
            ...s,
            rows: nextRows,
            nextAutoNumber: getNextAutoNumber(nextRows),
            syncedAt: Date.now(),
          };
          void saveSheetLocal(next);
          return next;
        })
      );
    }
  }, [persistOfflineQueue, preserveLocalImagePreviews]);

  const verifiedEmailRef = useRef<string | null>(null);

  // Subscribe to Supabase Auth session without re-triggering loading on tab-switch token refreshes
  useEffect(() => {
    let active = true;

    void getCurrentSession().then((initialSession) => {
      if (!active) return;
      const nextEmail = initialSession?.user?.email?.toLowerCase() ?? null;
      if (nextEmail && nextEmail !== verifiedEmailRef.current) {
        setMembershipLoading(true);
      }
      setSession(initialSession);
      setAuthLoading(false);
    });

    const unsubscribe = onAuthChanged((nextSession, event) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true);
      }
      const nextEmail = nextSession?.user?.email?.toLowerCase() ?? null;
      if (!nextEmail) {
        verifiedEmailRef.current = null;
        setMembership(null);
        setMembershipLoading(false);
        setSheets([]);
        setActiveSheetId('');
      } else if (nextEmail !== verifiedEmailRef.current) {
        setMembershipLoading(true);
      }
      setSession(nextSession);
      setAuthLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Verify team membership outside the auth lock only when email changes
  useEffect(() => {
    const email = session?.user?.email?.toLowerCase() ?? null;
    if (!email) {
      verifiedEmailRef.current = null;
      setMembership(null);
      setMembershipLoading(false);
      return;
    }
    if (verifiedEmailRef.current === email && membership) {
      setMembershipLoading(false);
      return;
    }

    let cancelled = false;
    setMembershipLoading(true);

    const timer = window.setTimeout(async () => {
      try {
        const member = await fetchMyMembership(email);
        if (cancelled) return;
        offlineAuthCachedRef.current = false;
        verifiedEmailRef.current = member ? email : null;
        void setMetaValue('cachedMembership', member);
        setMembership(member);
        if (member?.name && !localStorage.getItem('qa_tester_name')) {
          setUserName(member.name);
        }
      } catch {
        if (cancelled) return;
        // Offline fallback: reuse last verified membership for this exact signed-in email
        const cached = await getMetaValue<TeamMember | null>('cachedMembership').catch(() => null);
        if (!cancelled && cached && cached.email.toLowerCase() === email) {
          offlineAuthCachedRef.current = true;
          verifiedEmailRef.current = email;
          setMembership(cached);
          if (cached.name && !localStorage.getItem('qa_tester_name')) {
            setUserName(cached.name);
          }
        } else if (!cancelled) {
          verifiedEmailRef.current = null;
          setMembership(null);
        }
      } finally {
        if (!cancelled) setMembershipLoading(false);
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [session?.user?.email]);

  const handleSignOut = async () => {
    await signOutUser();
    offlineAuthCachedRef.current = false;
    verifiedEmailRef.current = null;
    void setMetaValue('cachedMembership', null);
    setMembership(null);
    setSheets([]);
    setActiveSheetId('');
    setSettingsOpen(false);
  };

  // Initialize data (Supabase + IndexedDB) and Realtime sync ONLY when authorized email changes
  useEffect(() => {
    if (!membership?.email) return;
    let cancelled = false;
    setLoading(true);

    let initialLoadDone = false;
    let lastAutoPullAt = 0;

    const hasBusyWrites = () =>
      cellDebounceTimers.current.size > 0 ||
      pendingSheetCreatesRef.current.size > 0 ||
      pendingRowAddsRef.current.size > 0 ||
      localPushingSheetsRef.current.size > 0 ||
      activeCloudWritesRef.current > 0;

    const silentAutoPull = async () => {
      if (cancelled || !initialLoadDone) return;
      if (!settingsRef.current.autoSaveCloud) return;
      if (hasBusyWrites()) return;
      const now = Date.now();
      if (now - lastAutoPullAt < 4000) return;
      lastAutoPullAt = now;

      try {
        const [remoteSheets, remoteTemplates] = await Promise.all([
          fetchRemoteSheets(),
          fetchRemoteTemplates(),
        ]);
        if (cancelled) return;
        // Re-check after network roundtrip so in-flight user edits/adds are never overwritten
        if (hasBusyWrites()) return;
        // Guard against transient empty RLS read wiping local sheets
        if (remoteSheets.length === 0 && sheetsRef.current.length > 0) return;

        const mergedRemote = await mergeAndReconcileSheets(
          remoteSheets,
          sheetsRef.current,
          settingsRef.current.autoSaveCloud
        );
        if (cancelled) return;
        setSheets(mergedRemote);

        if (remoteTemplates.length > 0) {
          for (const rt of remoteTemplates) {
            await saveCustomTemplate(rt);
          }
          setCustomTemplates(remoteTemplates);
        }
      } catch {
        // Ignore transient network errors during background auto-pull
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void silentAutoPull();
      }
    };
    const onOnline = () => {
      lastAutoPullAt = 0;
      void refreshServerStatus();
      if (offlineAuthCachedRef.current && membership?.email) {
        void fetchMyMembership(membership.email)
          .then((member) => {
            if (cancelled) return;
            offlineAuthCachedRef.current = false;
            void setMetaValue('cachedMembership', member);
            if (!member) {
              verifiedEmailRef.current = null;
              setMembership(null);
            }
          })
          .catch(() => {});
      }
      void silentAutoPull();
    };
    const onOffline = () => {
      setSyncStatus((prev) => ({ ...prev, online: false, checkedAt: Date.now() }));
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const socket = createSyncSocket({
      getJoinPayload: () => ({
        clientId: CLIENT_ID,
        userName: userNameRef.current || 'Tester',
        sheetId: activeSheetIdRef.current || null,
      }),
      onEvent: handleWsEvent,
      onConnectionChange: (connected) => {
        setWsConnected(connected);
        if (connected) {
          setSyncStatus((prev) => ({ ...prev, online: true, checkedAt: Date.now() }));
          void silentAutoPull();
        }
      },
    });
    wsControllerRef.current = socket;

    (async () => {
      try {
        const urlSheetId = new URLSearchParams(window.location.search).get('sheet');
        const [health, localSheets, localTemplates, savedActiveId, savedQueue] = await Promise.all([
          checkServerHealth(),
          getAllSheets(),
          getCustomTemplates(),
          getMetaValue<string>('activeSheetId'),
          getOfflineSyncQueue(),
        ]);

        if (cancelled) return;
        unsyncedSheetIdsRef.current = new Set(savedQueue.unsyncedSheetIds);
        unsyncedRowKeysRef.current = new Set(savedQueue.unsyncedRowKeys);
        dirtyRowKeysRef.current = new Set(savedQueue.dirtyRowKeys);
        pendingRowDeletesRef.current = new Set(savedQueue.pendingDeleteRowKeys);
        dirtySheetMetaIdsRef.current = new Set(savedQueue.dirtySheetMetaIds);
        setSyncStatus(health);

        let initialSheets = localSheets;
        let initialTemplates = localTemplates;

        if (health.online) {
          try {
            const [remoteSheets, remoteTemplates] = await Promise.all([
              fetchRemoteSheets(),
              fetchRemoteTemplates(),
            ]);

            if (remoteSheets.length > 0) {
              initialSheets = await mergeAndReconcileSheets(
                remoteSheets,
                localSheets,
                settingsRef.current.autoSaveCloud
              );
            } else if (localSheets.length > 0) {
              // Seed server with existing local sheets if remote DB was blank
              const pushed: Sheet[] = [];
              for (const ls of localSheets) {
                const saved = await pushSheetToServer(ls);
                unsyncedSheetIdsRef.current.delete(saved.id);
                dirtySheetMetaIdsRef.current.delete(saved.id);
                pushed.push(saved);
              }
              unsyncedRowKeysRef.current.clear();
              dirtyRowKeysRef.current.clear();
              pendingRowDeletesRef.current.clear();
              persistOfflineQueue();
              initialSheets = pushed;
            }

            if (remoteTemplates.length > 0) {
              for (const rt of remoteTemplates) {
                await saveCustomTemplate(rt);
              }
              initialTemplates = remoteTemplates;
            }

            if (urlSheetId && !initialSheets.some((s) => s.id === urlSheetId)) {
              const target = await fetchRemoteSheetById(urlSheetId);
              if (target) {
                await saveSheetLocal(target);
                initialSheets = [target, ...initialSheets];
              }
            }
          } catch {
            // Fall back cleanly to local IndexedDB
          }
        }

        if (initialSheets.length === 0) {
          const defaultSheet = createSheetFromTemplate(
            'UI Bug Report Sheet',
            starterTemplates[0]
          );
          await saveSheetLocal(defaultSheet);
          if (health.online) {
            try {
              const saved = await pushSheetToServer(defaultSheet);
              await saveSheetLocal(saved);
              initialSheets = [saved];
            } catch {
              unsyncedSheetIdsRef.current.add(defaultSheet.id);
              persistOfflineQueue();
              initialSheets = [defaultSheet];
            }
          } else {
            unsyncedSheetIdsRef.current.add(defaultSheet.id);
            persistOfflineQueue();
            initialSheets = [defaultSheet];
          }
        }

        if (cancelled) return;
        const normalizedSheets = initialSheets.map((s) => {
          const seqRows = renumberRowsSequentially(s.rows);
          return { ...s, rows: seqRows, nextAutoNumber: getNextAutoNumber(seqRows) };
        });
        setSheets(normalizedSheets);
        setCustomTemplates(initialTemplates);

        const chosenId =
          normalizedSheets.find((s) => s.id === urlSheetId)?.id ??
          normalizedSheets.find((s) => s.id === savedActiveId)?.id ??
          normalizedSheets[0].id;
        setActiveSheetId(chosenId);
        initialLoadDone = true;
        lastAutoPullAt = Date.now();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      socket.close();
      wsControllerRef.current = null;
    };
  }, [
    membership?.email,
    starterTemplates,
    handleWsEvent,
    mergeAndReconcileSheets,
    persistOfflineQueue,
    refreshServerStatus,
  ]);

  // Keep URL ?sheet=<id> and WebSocket room membership updated
  useEffect(() => {
    if (!activeSheetId) return;
    void setMetaValue('activeSheetId', activeSheetId);
    const url = new URL(window.location.href);
    url.searchParams.set('sheet', activeSheetId);
    window.history.replaceState({}, '', url.toString());
    wsControllerRef.current?.sendJoin();
  }, [activeSheetId]);

  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === activeSheetId) ?? sheets[0] ?? null,
    [sheets, activeSheetId]
  );

  const getActorLabel = useCallback(() => {
    const name = userNameRef.current.trim();
    const email = membership?.email ?? '';
    if (name && email && !name.includes(email)) {
      return `${name} (${email})`;
    }
    return name || email || 'Tester';
  }, [membership?.email]);

  const applySnapshot = useCallback(
    (sheetId: string, snap: SheetSnapshot) => {
      const current = sheetsRef.current.find((s) => s.id === sheetId);
      if (!current) return;
      const updatedSheet: Sheet = {
        ...current,
        name: snap.name,
        columns: snap.columns,
        rows: renumberRowsSequentially(snap.rows),
        nextAutoNumber: snap.nextAutoNumber,
        updatedAt: Date.now(),
      };
      void saveSheetLocal(updatedSheet);
      setSheets((prev) =>
        prev.map((s) => (s.id === sheetId ? updatedSheet : s))
      );
      if (settingsRef.current.autoSaveCloud) {
        dirtySheetMetaIdsRef.current.add(sheetId);
        persistOfflineQueue();
        void pushSheetSafely(updatedSheet).catch((err) => {
          showToast(err instanceof Error ? `Sync failed: ${err.message}` : 'Sync failed');
        });
      }
    },
    [persistOfflineQueue, pushSheetSafely, showToast]
  );

  const handleUndo = useCallback(() => {
    if (!activeSheet) return;
    const past = pastHistoryRef.current.get(activeSheet.id) ?? [];
    if (past.length === 0) return;
    const prevSnap = past[past.length - 1];
    pastHistoryRef.current.set(activeSheet.id, past.slice(0, -1));
    const future = futureHistoryRef.current.get(activeSheet.id) ?? [];
    futureHistoryRef.current.set(
      activeSheet.id,
      [...future, snapshotSheet(activeSheet)].slice(-MAX_HISTORY_STEPS)
    );
    setHistoryTick((t) => t + 1);
    applySnapshot(activeSheet.id, prevSnap);
    showToast('Undid last action');
  }, [activeSheet, applySnapshot, showToast]);

  const handleRedo = useCallback(() => {
    if (!activeSheet) return;
    const future = futureHistoryRef.current.get(activeSheet.id) ?? [];
    if (future.length === 0) return;
    const nextSnap = future[future.length - 1];
    futureHistoryRef.current.set(activeSheet.id, future.slice(0, -1));
    const past = pastHistoryRef.current.get(activeSheet.id) ?? [];
    pastHistoryRef.current.set(
      activeSheet.id,
      [...past, snapshotSheet(activeSheet)].slice(-MAX_HISTORY_STEPS)
    );
    setHistoryTick((t) => t + 1);
    applySnapshot(activeSheet.id, nextSnap);
    showToast('Redid action');
  }, [activeSheet, applySnapshot, showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isEditingText) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
        } else if (
          e.key.toLowerCase() === 'y' ||
          (e.key.toLowerCase() === 'z' && e.shiftKey)
        ) {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const undoCount = useMemo(() => {
    void historyTick;
    return activeSheet ? (pastHistoryRef.current.get(activeSheet.id)?.length ?? 0) : 0;
  }, [activeSheet, historyTick]);

  const redoCount = useMemo(() => {
    void historyTick;
    return activeSheet ? (futureHistoryRef.current.get(activeSheet.id)?.length ?? 0) : 0;
  }, [activeSheet, historyTick]);

  useEffect(() => {
    setSearchQuery('');
    setStatusFilterTagId(null);
    setActiveStatusColId(null);
    setFilterRules([]);
    setSort(null);
    setDrawerRowId(null);
    setLightbox(null);
  }, [activeSheetId]);

  const updateActiveSheet = useCallback(
    (updater: (prev: Sheet) => Sheet) => {
      setSheets((prevSheets) =>
        prevSheets.map((s) => {
          if (s.id !== activeSheetId) return s;
          const next = { ...updater(s), updatedAt: Date.now() };
          void saveSheetLocal(next);
          return next;
        })
      );
    },
    [activeSheetId]
  );

  const handleCreateSheet = async (name: string, template: SheetTemplate) => {
    const created = createSheetFromTemplate(name, template);
    await saveSheetLocal(created);
    setSheets((prev) => [created, ...prev]);
    setActiveSheetId(created.id);
    if (settingsRef.current.autoSaveCloud) {
      unsyncedSheetIdsRef.current.add(created.id);
      persistOfflineQueue();
      const p = (async () => {
        try {
          await pushSheetSafely(created);
        } catch (err) {
          showToast(
            err instanceof Error ? `Cloud sync pending: ${err.message}` : 'Cloud sync pending'
          );
        } finally {
          pendingSheetCreatesRef.current.delete(created.id);
        }
      })();
      pendingSheetCreatesRef.current.set(created.id, p);
      await p;
    }
    showToast(`Created "${created.name}"`);
  };

  const handleDeleteSheet = async (id: string, adminPassword: string) => {
    if (!membership || membership.role !== 'admin') {
      throw new Error('Only admins can delete sheets.');
    }
    await verifyCurrentUserPassword(membership.email, adminPassword);
    if (syncOnlineRef.current) {
      await deleteRemoteSheet(id);
    }
    await deleteSheetLocal(id);
    setSheets((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (activeSheetId === id) {
        setActiveSheetId(remaining[0]?.id ?? '');
      }
      return remaining;
    });
    showToast('Sheet deleted');
  };

  const handleRenameSheet = (name: string) => {
    const targetId = activeSheetId;
    updateActiveSheet((s) => ({ ...s, name }));
    if (settingsRef.current.autoSaveCloud) {
      dirtySheetMetaIdsRef.current.add(targetId);
      persistOfflineQueue();
      if (metaDebounceTimer.current) window.clearTimeout(metaDebounceTimer.current);
      metaDebounceTimer.current = window.setTimeout(() => {
        void (async () => {
          try {
            await pendingSheetCreatesRef.current.get(targetId);
            await runTrackedCloudWrite(() => remoteUpdateSheetMeta(targetId, name));
            dirtySheetMetaIdsRef.current.delete(targetId);
            persistOfflineQueue();
            markSheetSynced(targetId);
          } catch (err) {
            showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
          }
        })();
      }, 350);
    }
  };

  const handleSaveColumn = (column: ColumnSchema) => {
    pushUndoSnapshot(activeSheet);
    const isEdit = Boolean(columnModalState.editing);
    const targetSheetId = activeSheetId;
    const current = sheetsRef.current.find((s) => s.id === targetSheetId);
    const existingIdx = current?.columns.findIndex((c) => c.id === column.id) ?? -1;
    const position = existingIdx !== -1 ? existingIdx : (current?.columns.length ?? 0);

    updateActiveSheet((sheet) => {
      const idx = sheet.columns.findIndex((c) => c.id === column.id);
      if (idx !== -1) {
        return {
          ...sheet,
          columns: sheet.columns.map((c) => (c.id === column.id ? column : c)),
        };
      }
      return { ...sheet, columns: [...sheet.columns, column] };
    });

    if (settingsRef.current.autoSaveCloud) {
      dirtySheetMetaIdsRef.current.add(targetSheetId);
      persistOfflineQueue();
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await runTrackedCloudWrite(() => remoteUpsertColumn(targetSheetId, column, position));
          dirtySheetMetaIdsRef.current.delete(targetSheetId);
          persistOfflineQueue();
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        }
      })();
    }
    setColumnModalState({ open: false, editing: null });
    showToast(isEdit ? `Updated "${column.name}"` : `Added "${column.name}" column`);
  };

  const handleMoveColumn = (columnId: string, direction: 'left' | 'right') => {
    pushUndoSnapshot(activeSheet);
    const targetSheetId = activeSheetId;
    const current = sheetsRef.current.find((s) => s.id === targetSheetId);
    if (!current) return;
    const idx = current.columns.findIndex((c) => c.id === columnId);
    if (idx === -1) return;
    const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= current.columns.length) return;
    const reordered = [...current.columns];
    [reordered[idx], reordered[targetIdx]] = [reordered[targetIdx], reordered[idx]];
    const orderedIds = reordered.map((c) => c.id);

    updateActiveSheet((sheet) => {
      const curIdx = sheet.columns.findIndex((c) => c.id === columnId);
      if (curIdx === -1) return sheet;
      const curTargetIdx = direction === 'left' ? curIdx - 1 : curIdx + 1;
      if (curTargetIdx < 0 || curTargetIdx >= sheet.columns.length) return sheet;
      const next = [...sheet.columns];
      [next[curIdx], next[curTargetIdx]] = [next[curTargetIdx], next[curIdx]];
      return { ...sheet, columns: next };
    });

    if (settingsRef.current.autoSaveCloud) {
      dirtySheetMetaIdsRef.current.add(targetSheetId);
      persistOfflineQueue();
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await runTrackedCloudWrite(() => remoteReorderColumns(targetSheetId, orderedIds));
          dirtySheetMetaIdsRef.current.delete(targetSheetId);
          persistOfflineQueue();
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        }
      })();
    }
  };

  const handleDuplicateColumn = (columnId: string) => {
    pushUndoSnapshot(activeSheet);
    const targetSheetId = activeSheetId;
    const current = sheetsRef.current.find((s) => s.id === targetSheetId);
    if (!current) return;
    const idx = current.columns.findIndex((c) => c.id === columnId);
    if (idx === -1) return;
    const orig = current.columns[idx];
    const clonedCol: ColumnSchema = {
      ...orig,
      id: createId('col'),
      name: `${orig.name} (Copy)`,
      options: orig.options?.map((o) => ({ ...o, id: createId('tag') })),
    };
    const nextCols = [...current.columns];
    nextCols.splice(idx + 1, 0, clonedCol);
    const orderedIds = nextCols.map((c) => c.id);

    updateActiveSheet((sheet) => {
      const curIdx = sheet.columns.findIndex((c) => c.id === columnId);
      if (curIdx === -1) return sheet;
      const next = [...sheet.columns];
      next.splice(curIdx + 1, 0, clonedCol);
      return { ...sheet, columns: next };
    });

    if (settingsRef.current.autoSaveCloud) {
      dirtySheetMetaIdsRef.current.add(targetSheetId);
      persistOfflineQueue();
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await runTrackedCloudWrite(async () => {
            await remoteUpsertColumn(targetSheetId, clonedCol);
            await remoteReorderColumns(targetSheetId, orderedIds);
          });
          dirtySheetMetaIdsRef.current.delete(targetSheetId);
          persistOfflineQueue();
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        }
      })();
    }
  };

  const handleDeleteColumn = (columnId: string) => {
    pushUndoSnapshot(activeSheet);
    const targetSheetId = activeSheetId;
    updateActiveSheet((sheet) => {
      if (sheet.columns.length <= 1) return sheet;
      return {
        ...sheet,
        columns: sheet.columns.filter((c) => c.id !== columnId),
      };
    });
    if (settingsRef.current.autoSaveCloud) {
      dirtySheetMetaIdsRef.current.add(targetSheetId);
      persistOfflineQueue();
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await runTrackedCloudWrite(() => remoteDeleteColumn(targetSheetId, columnId));
          dirtySheetMetaIdsRef.current.delete(targetSheetId);
          persistOfflineQueue();
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        }
      })();
    }
    showToast('Column removed');
  };

  const handleResizeColumn = (columnId: string, width: number) => {
    const targetSheetId = activeSheetId;
    const current = sheetsRef.current.find((s) => s.id === targetSheetId);
    const colPos = current?.columns.findIndex((c) => c.id === columnId) ?? -1;
    const existingCol = colPos !== -1 && current ? current.columns[colPos] : null;
    const colSnapshot: ColumnSchema | null = existingCol ? { ...existingCol, width } : null;

    updateActiveSheet((sheet) => ({
      ...sheet,
      columns: sheet.columns.map((c) => (c.id === columnId ? { ...c, width } : c)),
    }));

    if (colSnapshot && settingsRef.current.autoSaveCloud) {
      if (resizeDebounceTimer.current) window.clearTimeout(resizeDebounceTimer.current);
      resizeDebounceTimer.current = window.setTimeout(() => {
        void (async () => {
          try {
            await pendingSheetCreatesRef.current.get(targetSheetId);
            await runTrackedCloudWrite(() => remoteUpsertColumn(targetSheetId, colSnapshot, colPos));
            markSheetSynced(targetSheetId);
          } catch {
            // Non-critical width resize
          }
        })();
      }, 300);
    }
  };

  const handleAddRow = async () => {
    pushUndoSnapshot(activeSheet);
    const targetSheetId = activeSheetId;
    const targetSheet = sheetsRef.current.find((s) => s.id === targetSheetId) ?? activeSheet;
    if (!targetSheet) return;

    const now = Date.now();
    const actor = getActorLabel();
    const cells: Record<string, CellValue> = {};
    if (settingsRef.current.defaultFirstStatusTag) {
      for (const col of targetSheet.columns) {
        if (col.type === 'status' && col.options && col.options.length > 0) {
          cells[col.id] = col.options[0].id;
        }
      }
    }
    const nextNum = getNextAutoNumber(targetSheet.rows);
    const createdRow: SheetRow = {
      id: createId('row'),
      autoNumber: nextNum,
      cells,
      createdAt: now,
      updatedAt: now,
      createdBy: actor,
      updatedBy: actor,
    };
    const rowKey = `${targetSheetId}:${createdRow.id}`;
    unsyncedRowKeysRef.current.add(rowKey);
    persistOfflineQueue();

    updateActiveSheet((sheet) => {
      const seqNum = getNextAutoNumber(sheet.rows);
      return {
        ...sheet,
        rows: [...sheet.rows, { ...createdRow, autoNumber: seqNum }],
        nextAutoNumber: seqNum + 1,
      };
    });

    if (settingsRef.current.autoSaveCloud) {
      const p = (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          const serverRow = await runTrackedCloudWrite(() =>
            remoteAddRow(targetSheetId, createdRow, undefined, actor)
          );
          unsyncedRowKeysRef.current.delete(rowKey);
          persistOfflineQueue();
          if (serverRow) {
            setSheets((prev) =>
              prev.map((sheet) => {
                if (sheet.id !== targetSheetId) return sheet;
                const localRow = sheet.rows.find((r) => r.id === serverRow.id);
                if (!localRow) return sheet;
                // Merge server metadata/autoNumber without clobbering newer local cell edits
                const nextRows = sheet.rows.map((r) =>
                  r.id === serverRow.id
                    ? {
                        ...r,
                        autoNumber: serverRow.autoNumber,
                        cells: r.updatedAt > createdRow.updatedAt ? r.cells : serverRow.cells,
                      }
                    : r
                );
                const next = {
                  ...sheet,
                  rows: nextRows,
                  nextAutoNumber: Math.max(sheet.nextAutoNumber, serverRow.autoNumber + 1),
                  syncedAt: Date.now(),
                };
                void saveSheetLocal(next);
                return next;
              })
            );
          } else {
            markSheetSynced(targetSheetId);
          }
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        } finally {
          pendingRowAddsRef.current.delete(createdRow.id);
        }
      })();
      pendingRowAddsRef.current.set(createdRow.id, p);
      await p;
    }
  };

  const handleDuplicateRow = async (rowId: string) => {
    pushUndoSnapshot(activeSheet);
    const targetSheetId = activeSheetId;
    const targetSheet = sheetsRef.current.find((s) => s.id === targetSheetId) ?? activeSheet;
    if (!targetSheet) return;
    const idx = targetSheet.rows.findIndex((r) => r.id === rowId);
    if (idx === -1) return;

    const actor = getActorLabel();
    const orig = targetSheet.rows[idx];
    const now = Date.now();
    const nextNum = getNextAutoNumber(targetSheet.rows);
    const copyRow: SheetRow = {
      id: createId('row'),
      autoNumber: nextNum,
      cells: JSON.parse(JSON.stringify(orig.cells)),
      createdAt: now,
      updatedAt: now,
      createdBy: actor,
      updatedBy: actor,
    };
    const insertPos = idx + 1;
    const rowKey = `${targetSheetId}:${copyRow.id}`;
    unsyncedRowKeysRef.current.add(rowKey);
    persistOfflineQueue();

    updateActiveSheet((sheet) => {
      const curIdx = sheet.rows.findIndex((r) => r.id === rowId);
      const pos = curIdx === -1 ? sheet.rows.length : curIdx + 1;
      const inserted = [...sheet.rows];
      inserted.splice(pos, 0, copyRow);
      const nextRows = renumberRowsSequentially(inserted);
      return {
        ...sheet,
        rows: nextRows,
        nextAutoNumber: getNextAutoNumber(nextRows),
      };
    });

    if (settingsRef.current.autoSaveCloud) {
      const p = (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await runTrackedCloudWrite(() => remoteAddRow(targetSheetId, copyRow, insertPos, actor));
          unsyncedRowKeysRef.current.delete(rowKey);
          persistOfflineQueue();
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        } finally {
          pendingRowAddsRef.current.delete(copyRow.id);
        }
      })();
      pendingRowAddsRef.current.set(copyRow.id, p);
      await p;
    }
  };

  const handleDeleteRow = (rowId: string) => {
    pushUndoSnapshot(activeSheet);
    const targetSheetId = activeSheetId;
    const rowKey = `${targetSheetId}:${rowId}`;

    for (const [k, timer] of cellDebounceTimers.current.entries()) {
      if (k.startsWith(`${rowKey}:`)) {
        window.clearTimeout(timer);
        cellDebounceTimers.current.delete(k);
      }
    }

    const wasUnsyncedOnly =
      unsyncedRowKeysRef.current.has(rowKey) && !pendingRowAddsRef.current.has(rowId);
    unsyncedRowKeysRef.current.delete(rowKey);
    dirtyRowKeysRef.current.delete(rowKey);

    updateActiveSheet((sheet) => {
      const nextRows = renumberRowsSequentially(
        sheet.rows.filter((r) => r.id !== rowId)
      );
      return {
        ...sheet,
        rows: nextRows,
        nextAutoNumber: getNextAutoNumber(nextRows),
      };
    });
    if (settingsRef.current.autoSaveCloud && !wasUnsyncedOnly) {
      pendingRowDeletesRef.current.add(rowKey);
      persistOfflineQueue();
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await pendingRowAddsRef.current.get(rowId);
          await runTrackedCloudWrite(() => remoteDeleteRow(targetSheetId, rowId));
          pendingRowDeletesRef.current.delete(rowKey);
          persistOfflineQueue();
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        }
      })();
    } else {
      persistOfflineQueue();
    }
  };

  const handleCopyRow = async (row: SheetRow) => {
    if (!activeSheet) return;
    const text = formatRowForClipboard(activeSheet, row);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied bug summary to clipboard!');
    } catch {
      showToast('Could not access clipboard');
    }
  };

  const handleUpdateCell = (rowId: string, columnId: string, value: CellValue) => {
    const targetSheetId = activeSheetId;
    const actor = getActorLabel();
    const col = activeSheet?.columns.find((c) => c.id === columnId);

    const isTextual =
      col?.type === 'text' || col?.type === 'long_text' || col?.type === 'url';
    const key = `${targetSheetId}:${rowId}:${columnId}`;

    // Push undo snapshot once per typing burst (or immediately for discrete edits)
    if (!isTextual || !cellDebounceTimers.current.has(key)) {
      pushUndoSnapshot(activeSheet);
    }

    // Apply immediately to local state + IndexedDB
    updateActiveSheet((sheet) => ({
      ...sheet,
      rows: sheet.rows.map((r) =>
        r.id === rowId
          ? {
              ...r,
              cells: { ...r.cells, [columnId]: value },
              updatedAt: Date.now(),
              updatedBy: actor,
            }
          : r
      ),
    }));

    if (!settingsRef.current.autoSaveCloud) return;

    const rowKey = `${targetSheetId}:${rowId}`;
    dirtyRowKeysRef.current.add(rowKey);
    persistOfflineQueue();

    const syncCell = async (cellVal: CellValue) => {
      await runTrackedCloudWrite(async () => {
        await pendingSheetCreatesRef.current.get(targetSheetId);
        await pendingRowAddsRef.current.get(rowId);
        if (pendingRowDeletesRef.current.has(rowKey)) return;
        if (unsyncedRowKeysRef.current.has(rowKey)) {
          const localRow = sheetsRef.current
            .find((s) => s.id === targetSheetId)
            ?.rows.find((r) => r.id === rowId);
          if (localRow) {
            await remoteAddRow(
              targetSheetId,
              localRow,
              undefined,
              localRow.createdBy ?? actor
            );
            unsyncedRowKeysRef.current.delete(rowKey);
          }
        }
        await remoteUpdateCell(targetSheetId, rowId, columnId, cellVal, actor);
        const stillDebouncing = Array.from(cellDebounceTimers.current.keys()).some((k) =>
          k.startsWith(`${rowKey}:`)
        );
        if (!stillDebouncing) {
          dirtyRowKeysRef.current.delete(rowKey);
        }
        persistOfflineQueue();
      });
      markSheetSynced(targetSheetId);
    };

    // For image cells: upload any un-uploaded images to Cloudinary qa-sheet-studio first, then broadcast URLs
    if (col?.type === 'image' && Array.isArray(value)) {
      if (!settingsRef.current.autoUploadImages) return;
      const attachments = value as ImageAttachment[];
      const hasPendingUploads = attachments.some((img) => !img.remoteUrl && img.dataUrl);
      if (hasPendingUploads) {
        void runTrackedCloudWrite(() =>
          Promise.all(attachments.map((img) => uploadAttachmentToCloudinary(img)))
        )
          .then((uploadedList) => {
            const cleanForCloud = uploadedList.map((img) =>
              img.remoteUrl ? { ...img, dataUrl: undefined } : img
            );
            updateActiveSheet((sheet) => ({
              ...sheet,
              rows: sheet.rows.map((r) =>
                r.id === rowId
                  ? {
                      ...r,
                      cells: { ...r.cells, [columnId]: uploadedList },
                      updatedAt: Date.now(),
                      updatedBy: actor,
                    }
                  : r
              ),
            }));
            return syncCell(cleanForCloud);
          })
          .catch(() => {
            showToast('Image saved locally; Cloudinary/cloud sync failed');
          });
      } else {
        const cleanForCloud = attachments.map((img) =>
          img.remoteUrl ? { ...img, dataUrl: undefined } : img
        );
        void syncCell(cleanForCloud).catch((err) => {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        });
      }
      return;
    }

    // Debounce high-frequency text inputs; flush discrete fields immediately
    if (isTextual) {
      const existing = cellDebounceTimers.current.get(key);
      if (existing) window.clearTimeout(existing);
      const timer = window.setTimeout(() => {
        cellDebounceTimers.current.delete(key);
        void syncCell(value).catch((err) => {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        });
      }, 300);
      cellDebounceTimers.current.set(key, timer);
    } else {
      void syncCell(value).catch((err) => {
        showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
      });
    }
  };

  const handleSaveAnnotatedImage = async (imageId: string, dataUrl: string) => {
    if (!lightbox) return;
    const nextImages = lightboxImages.map((img) =>
      img.id === imageId
        ? {
            ...img,
            dataUrl,
            remoteUrl: undefined,
            mimeType: 'image/png',
            size: Math.round((dataUrl.length * 3) / 4),
            createdAt: Date.now(),
          }
        : img
    );
    handleUpdateCell(lightbox.rowId, lightbox.columnId, nextImages);
    showToast('Annotated screenshot saved!');
  };

  const handleAddTagOption = (columnId: string, option: TagOption) => {
    pushUndoSnapshot(activeSheet);
    const targetSheetId = activeSheetId;
    const current = sheetsRef.current.find((s) => s.id === targetSheetId);
    const colPos = current?.columns.findIndex((c) => c.id === columnId) ?? -1;
    const existingCol = colPos !== -1 && current ? current.columns[colPos] : null;
    const colSnap: ColumnSchema | null = existingCol
      ? { ...existingCol, options: [...(existingCol.options ?? []), option] }
      : null;

    updateActiveSheet((sheet) => ({
      ...sheet,
      columns: sheet.columns.map((col) =>
        col.id === columnId
          ? { ...col, options: [...(col.options ?? []), option] }
          : col
      ),
    }));

    if (colSnap && settingsRef.current.autoSaveCloud) {
      dirtySheetMetaIdsRef.current.add(targetSheetId);
      persistOfflineQueue();
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await runTrackedCloudWrite(() => remoteUpsertColumn(targetSheetId, colSnap, colPos));
          dirtySheetMetaIdsRef.current.delete(targetSheetId);
          persistOfflineQueue();
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        }
      })();
    }
  };

  const matchingSavedTemplate = useMemo(() => {
    if (!activeSheet) return null;
    const expectedName = `${activeSheet.name} Template`;
    const activeSig = JSON.stringify(
      activeSheet.columns.map((c) => ({
        name: c.name,
        type: c.type,
        prefix: c.prefix ?? null,
        options: (c.options ?? []).map((o) => ({ label: o.label, color: o.color })),
      }))
    );
    return (
      customTemplates.find((tpl) => {
        if (tpl.name !== expectedName) return false;
        const tplSig = JSON.stringify(
          tpl.columns.map((c) => ({
            name: c.name,
            type: c.type,
            prefix: c.prefix ?? null,
            options: (c.options ?? []).map((o) => ({ label: o.label, color: o.color })),
          }))
        );
        return tplSig === activeSig;
      }) ?? null
    );
  }, [activeSheet, customTemplates]);

  const handleSaveAsTemplate = async () => {
    if (!activeSheet) return;
    if (matchingSavedTemplate) {
      await deleteCustomTemplate(matchingSavedTemplate.id);
      if (syncOnlineRef.current) {
        void deleteRemoteTemplate(matchingSavedTemplate.id).catch(() => {});
      }
      setCustomTemplates((prev) => prev.filter((t) => t.id !== matchingSavedTemplate.id));
      showToast(`Removed "${matchingSavedTemplate.name}"`);
      return;
    }
    const tpl: SheetTemplate = {
      id: createId('tpl'),
      name: `${activeSheet.name} Template`,
      description: `Custom template (${activeSheet.columns.length} columns)`,
      columns: cloneColumnsWithFreshIds(activeSheet.columns),
    };
    await saveCustomTemplate(tpl);
    if (syncOnlineRef.current) {
      void saveRemoteTemplate(tpl).catch(() => {});
    }
    setCustomTemplates((prev) => [...prev, tpl]);
    showToast(`Saved "${tpl.name}"`);
  };

  const handleDeleteCustomTemplate = async (id: string) => {
    await deleteCustomTemplate(id);
    if (syncOnlineRef.current) {
      void deleteRemoteTemplate(id).catch(() => {});
    }
    setCustomTemplates((prev) => prev.filter((t) => t.id !== id));
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Sheet;
      if (!parsed || !Array.isArray(parsed.columns) || !Array.isArray(parsed.rows)) {
        throw new Error('Invalid sheet JSON format');
      }
      const now = Date.now();
      const imported: Sheet = {
        ...parsed,
        id: createId('sheet'),
        name: `${parsed.name || 'Imported Sheet'}`,
        createdAt: now,
        updatedAt: now,
      };
      await saveSheetLocal(imported);
      setSheets((prev) => [imported, ...prev]);
      setActiveSheetId(imported.id);
      if (syncOnlineRef.current) {
        await pushSheetSafely(imported);
      }
      showToast(`Imported "${imported.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import JSON');
    }
  };

  const handlePushCurrentSheet = async () => {
    if (!activeSheet) return;
    setIsSyncing(true);
    try {
      const synced = await pushSheetSafely(activeSheet);
      showToast(`Synced "${synced.name}" to Supabase & Cloudinary`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sync push failed');
      await refreshServerStatus();
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePullFromServer = async () => {
    setIsSyncing(true);
    try {
      const remoteSheets = await fetchRemoteSheets();
      if (remoteSheets.length === 0) {
        showToast('No sheets stored in database yet');
        return;
      }
      const localById = new Map(sheetsRef.current.map((ls) => [ls.id, ls]));
      const merged = remoteSheets.map((rs) => {
        const localRowsById = new Map((localById.get(rs.id)?.rows ?? []).map((r) => [r.id, r]));
        const rows = renumberRowsSequentially(
          rs.rows.map((r) => preserveLocalImagePreviews(r, localRowsById.get(r.id)))
        );
        return { ...rs, rows, nextAutoNumber: getNextAutoNumber(rows) };
      });
      for (const rs of merged) {
        await saveSheetLocal(rs);
      }
      unsyncedSheetIdsRef.current.clear();
      unsyncedRowKeysRef.current.clear();
      dirtyRowKeysRef.current.clear();
      pendingRowDeletesRef.current.clear();
      dirtySheetMetaIdsRef.current.clear();
      persistOfflineQueue();
      setSheets(merged);
      if (!merged.some((s) => s.id === activeSheetId)) {
        setActiveSheetId(merged[0].id);
      }
      showToast(`Loaded ${merged.length} sheet(s) from Supabase`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sync pull failed');
      await refreshServerStatus();
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!activeSheet) return;
    const url = new URL(window.location.href);
    url.searchParams.set('sheet', activeSheet.id);
    try {
      await navigator.clipboard.writeText(url.toString());
      showToast('Share link copied to clipboard!');
    } catch {
      showToast(`Share URL: ?sheet=${activeSheet.id}`);
    }
  };

  const filteredRows = useMemo(() => {
    if (!activeSheet) return [];
    return applyFiltersAndSort({
      rows: activeSheet.rows,
      columns: activeSheet.columns,
      searchQuery,
      statusColId: activeStatusColId,
      statusTagId: statusFilterTagId,
      filterRules,
      sort,
    });
  }, [activeSheet, activeStatusColId, statusFilterTagId, searchQuery, filterRules, sort]);

  const lightboxImages: ImageAttachment[] = useMemo(() => {
    if (!lightbox || !activeSheet) return [];
    const row = activeSheet.rows.find((r) => r.id === lightbox.rowId);
    const val = row?.cells[lightbox.columnId];
    return Array.isArray(val) ? (val as ImageAttachment[]) : [];
  }, [lightbox, activeSheet]);

  const drawerRow = useMemo(() => {
    if (!drawerRowId || !activeSheet) return null;
    return activeSheet.rows.find((r) => r.id === drawerRowId) ?? null;
  }, [drawerRowId, activeSheet]);

  if (authLoading || membershipLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Checking authentication...
      </div>
    );
  }

  if (!session) {
    return <LoginScreen onSuccess={() => {}} />;
  }

  if (recoveryMode) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 dark:bg-slate-950">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setRecoveryError(null);
            if (recoveryPassword.length < 6) {
              setRecoveryError('Password must be at least 6 characters.');
              return;
            }
            try {
              await updateMyPassword(recoveryPassword);
              setRecoveryPassword('');
              setRecoveryMode(false);
              const url = new URL(window.location.href);
              url.searchParams.delete('set_password');
              window.history.replaceState({}, '', url.toString());
              showToast('Password updated!');
            } catch (err) {
              setRecoveryError(err instanceof Error ? err.message : 'Failed to update password');
            }
          }}
          className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Set New Password
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enter a new password for {session.user.email}.
          </p>
          <input
            type="password"
            autoFocus
            value={recoveryPassword}
            onChange={(e) => setRecoveryPassword(e.target.value)}
            placeholder="New password (min 6 chars)"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          {recoveryError && (
            <div className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {recoveryError}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRecoveryMode(false);
                const url = new URL(window.location.href);
                url.searchParams.delete('set_password');
                window.history.replaceState({}, '', url.toString());
              }}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              Skip for now
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Update Password
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (!membership) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Access Not Authorized
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Signed in as <span className="font-semibold text-slate-800 dark:text-slate-200">{session.user.email}</span>,
            but this email is not in the approved QA team list. Ask your admin to add your email.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Loading QA Sheet...
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-slate-100 dark:bg-slate-950">
      <Sidebar
        sheets={sheets}
        activeSheetId={activeSheet?.id ?? ''}
        templates={starterTemplates}
        customTemplates={customTemplates}
        syncStatus={syncStatus}
        wsConnected={wsConnected}
        isSyncing={isSyncing}
        userName={userName}
        userEmail={membership.email}
        userRole={membership.role}
        onChangeUserName={handleChangeUserName}
        onSignOut={handleSignOut}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectSheet={setActiveSheetId}
        onCreateSheet={handleCreateSheet}
        onDeleteSheet={handleDeleteSheet}
        onDeleteCustomTemplate={handleDeleteCustomTemplate}
        onRefreshServer={refreshServerStatus}
        onPushCurrentSheet={handlePushCurrentSheet}
        onPullFromServer={handlePullFromServer}
      />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {!activeSheet ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
              No QA Sheets Yet
            </h2>
            <p className="max-w-sm text-xs text-slate-500 dark:text-slate-400">
              Create a new sheet from the sidebar or start a fresh UI Bug Tracker sheet.
            </p>
            <button
              type="button"
              onClick={() => void handleCreateSheet('UI Bug Report Sheet', starterTemplates[0])}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              + Create UI Bug Sheet
            </button>
          </div>
        ) : (
          <>
            <SheetHeader
              sheet={activeSheet}
              filteredCount={filteredRows.length}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              activeStatusColId={activeStatusColId}
              statusFilterTagId={statusFilterTagId}
              onChangeStatusFilter={(colId, tagId) => {
                setActiveStatusColId(colId);
                setStatusFilterTagId(tagId);
              }}
              filterRules={filterRules}
              sort={sort}
              onChangeFilters={setFilterRules}
              onChangeSort={setSort}
              onRenameSheet={handleRenameSheet}
              onAddColumn={() => setColumnModalState({ open: true, editing: null })}
              onAddRow={handleAddRow}
              onSaveAsTemplate={handleSaveAsTemplate}
              onExportHtml={() => exportSheetAsHtmlReport(activeSheet, filteredRows)}
              onExportCsv={() => exportSheetAsCsv(activeSheet, filteredRows)}
              onExportJson={() => exportSheetAsJson(activeSheet)}
              onImportJson={handleImportJson}
              onCopyShareLink={handleCopyShareLink}
              wsConnected={wsConnected}
              presenceUsers={presenceUsers}
              showPresence={settings.showPresence}
              isDark={isDark}
              onToggleQuickTheme={handleToggleQuickTheme}
              onOpenSettings={() => setSettingsOpen(true)}
              isTemplateSaved={Boolean(matchingSavedTemplate)}
              canUndo={undoCount > 0}
              canRedo={redoCount > 0}
              undoCount={undoCount}
              redoCount={redoCount}
              onUndo={handleUndo}
              onRedo={handleRedo}
              sidebarCollapsed={sidebarCollapsed}
              onToggleDesktopSidebar={handleToggleSidebar}
              onToggleMobileSidebar={() => setMobileSidebarOpen(true)}
            />

            <DynamicTable
              columns={activeSheet.columns}
              rows={filteredRows}
              totalRowCount={activeSheet.rows.length}
              density={settings.density}
              onAddColumn={() => setColumnModalState({ open: true, editing: null })}
              onEditColumn={(col) => setColumnModalState({ open: true, editing: col })}
              onMoveColumn={handleMoveColumn}
              onDuplicateColumn={handleDuplicateColumn}
              onDeleteColumn={handleDeleteColumn}
              onResizeColumn={handleResizeColumn}
              onAddRow={handleAddRow}
              onDuplicateRow={handleDuplicateRow}
              onCopyRow={handleCopyRow}
              onDeleteRow={handleDeleteRow}
              onExpandRow={(rowId) => setDrawerRowId(rowId)}
              onUpdateCell={handleUpdateCell}
              onAddTagOption={handleAddTagOption}
              onOpenLightbox={(rowId, columnId, columnName, index) =>
                setLightbox({ rowId, columnId, columnName, index })
              }
            />
          </>
        )}
      </main>

      {columnModalState.open && (
        <ColumnModal
          initialColumn={columnModalState.editing}
          onClose={() => setColumnModalState({ open: false, editing: null })}
          onSave={handleSaveColumn}
        />
      )}

      {lightbox && lightboxImages.length > 0 && (
        <ImageLightbox
          images={lightboxImages}
          activeIndex={lightbox.index}
          columnName={lightbox.columnName}
          onChangeIndex={(index) => setLightbox((prev) => (prev ? { ...prev, index } : null))}
          onDeleteImage={(imgId) => {
            const next = lightboxImages.filter((i) => i.id !== imgId);
            handleUpdateCell(lightbox.rowId, lightbox.columnId, next);
          }}
          onSaveAnnotatedImage={handleSaveAnnotatedImage}
          onClose={() => setLightbox(null)}
        />
      )}

      {drawerRow && (
        <RowDrawer
          row={drawerRow}
          columns={activeSheet.columns}
          onClose={() => setDrawerRowId(null)}
          onCopyRow={handleCopyRow}
          onUpdateCell={handleUpdateCell}
          onAddTagOption={handleAddTagOption}
          onOpenLightbox={(rowId, columnId, columnName, index) =>
            setLightbox({ rowId, columnId, columnName, index })
          }
          onDeleteRow={handleDeleteRow}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          userName={userName}
          currentEmail={membership.email}
          isAdmin={membership.role === 'admin'}
          onChangeUserName={handleChangeUserName}
          onChangeSettings={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {toast && (
        <div className="fixed inset-x-4 bottom-14 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-center text-xs font-medium text-white shadow-xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:rounded-lg sm:py-2 sm:text-left dark:border dark:border-slate-700">
          {toast}
        </div>
      )}
    </div>
  );
};

export default App;
