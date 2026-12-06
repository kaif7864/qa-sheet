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
import {
  deleteCustomTemplate,
  deleteSheetLocal,
  getAllSheets,
  getCustomTemplates,
  getMetaValue,
  saveCustomTemplate,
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

  const handleUpdateSettings = useCallback((next: AppSettings) => {
    const turningAutoSaveOn = !settingsRef.current.autoSaveCloud && next.autoSaveCloud;
    setSettings(next);
    saveSettings(next);
    if (turningAutoSaveOn) {
      const target = sheets.find((s) => s.id === activeSheetIdRef.current);
      if (target) {
        void pushSheetToServer(target)
          .then((synced) => {
            void saveSheetLocal(synced);
            setSheets((prev) => prev.map((s) => (s.id === synced.id ? synced : s)));
          })
          .catch(() => {});
      }
    }
  }, [sheets]);

  const handleToggleQuickTheme = useCallback(() => {
    const nextTheme = isDark ? 'light' : 'dark';
    handleUpdateSettings({ ...settingsRef.current, theme: nextTheme });
  }, [isDark, handleUpdateSettings]);

  const cellDebounceTimers = useRef<Map<string, number>>(new Map());
  const metaDebounceTimer = useRef<number | null>(null);
  const resizeDebounceTimer = useRef<number | null>(null);
  const wsControllerRef = useRef<ReturnType<typeof createSyncSocket> | null>(null);
  const pendingSheetCreatesRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendingRowAddsRef = useRef<Map<string, Promise<void>>>(new Map());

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
      setSheets((prev) =>
        prev.map((s) => {
          if (s.id !== event.sheetId) return s;
          const existing = s.rows.find((r) => r.id === event.row.id);
          let nextRows: SheetRow[];
          if (existing) {
            // Skip overwriting while user is actively typing in this row
            const hasPendingTyping = Array.from(cellDebounceTimers.current.keys()).some((k) =>
              k.startsWith(`${event.sheetId}:${event.row.id}:`)
            );
            if (hasPendingTyping) {
              return s;
            }
            nextRows = s.rows.map((r) =>
              r.id === event.row.id
                ? {
                    ...event.row,
                    // Preserve local dataUrls on matching image ids for snappy preview
                    cells: Object.fromEntries(
                      Object.entries(event.row.cells).map(([colId, val]) => {
                        if (Array.isArray(val) && Array.isArray(r.cells[colId])) {
                          const localImgs = r.cells[colId] as ImageAttachment[];
                          const merged = (val as ImageAttachment[]).map((img) => {
                            const localMatch = localImgs.find((li) => li.id === img.id);
                            return localMatch?.dataUrl ? { ...img, dataUrl: localMatch.dataUrl } : img;
                          });
                          return [colId, merged];
                        }
                        return [colId, val];
                      })
                    ),
                  }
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
  }, []);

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
        verifiedEmailRef.current = member ? email : null;
        setMembership(member);
        if (member?.name && !localStorage.getItem('qa_tester_name')) {
          setUserName(member.name);
        }
      } catch {
        if (!cancelled) {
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
    verifiedEmailRef.current = null;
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

    const silentAutoPull = async () => {
      if (cancelled || !initialLoadDone) return;
      if (!settingsRef.current.autoSaveCloud) return;
      if (
        cellDebounceTimers.current.size > 0 ||
        pendingSheetCreatesRef.current.size > 0 ||
        pendingRowAddsRef.current.size > 0
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastAutoPullAt < 4000) return;
      lastAutoPullAt = now;

      try {
        const [remoteSheets, remoteTemplates] = await Promise.all([
          fetchRemoteSheets(),
          fetchRemoteTemplates(),
        ]);
        if (cancelled) return;
        const normalized = remoteSheets.map((s) => {
          const seqRows = renumberRowsSequentially(s.rows);
          return { ...s, rows: seqRows, nextAutoNumber: getNextAutoNumber(seqRows) };
        });
        for (const rs of normalized) {
          await saveSheetLocal(rs);
        }
        setSheets(normalized);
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
      void silentAutoPull();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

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
        const [health, localSheets, localTemplates, savedActiveId] = await Promise.all([
          checkServerHealth(),
          getAllSheets(),
          getCustomTemplates(),
          getMetaValue<string>('activeSheetId'),
        ]);

        if (cancelled) return;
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
              for (const rs of remoteSheets) {
                await saveSheetLocal(rs);
              }
              initialSheets = remoteSheets;
            } else if (localSheets.length > 0) {
              // Seed server with existing local sheets if remote DB was blank
              const pushed: Sheet[] = [];
              for (const ls of localSheets) {
                pushed.push(await pushSheetToServer(ls));
              }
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
              initialSheets = [defaultSheet];
            }
          } else {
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
      socket.close();
      wsControllerRef.current = null;
    };
  }, [membership?.email, starterTemplates, handleWsEvent]);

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
      let updatedSheet: Sheet | null = null;
      setSheets((prev) =>
        prev.map((s) => {
          if (s.id !== sheetId) return s;
          updatedSheet = {
            ...s,
            name: snap.name,
            columns: snap.columns,
            rows: renumberRowsSequentially(snap.rows),
            nextAutoNumber: snap.nextAutoNumber,
            updatedAt: Date.now(),
          };
          void saveSheetLocal(updatedSheet);
          return updatedSheet;
        })
      );
      if (updatedSheet && settingsRef.current.autoSaveCloud) {
        const toSync = updatedSheet as Sheet;
        void pushSheetToServer(toSync)
          .then((synced) => {
            void saveSheetLocal(synced);
            setSheets((prev) => prev.map((s) => (s.id === synced.id ? synced : s)));
          })
          .catch((err) => {
            showToast(err instanceof Error ? `Sync failed: ${err.message}` : 'Sync failed');
          });
      }
    },
    [showToast]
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
      const p = (async () => {
        try {
          const synced = await pushSheetToServer(created);
          await saveSheetLocal(synced);
          setSheets((prev) => prev.map((s) => (s.id === synced.id ? synced : s)));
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
      if (metaDebounceTimer.current) window.clearTimeout(metaDebounceTimer.current);
      metaDebounceTimer.current = window.setTimeout(() => {
        void (async () => {
          try {
            await pendingSheetCreatesRef.current.get(targetId);
            await remoteUpdateSheetMeta(targetId, name);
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
    let position: number | undefined;

    updateActiveSheet((sheet) => {
      const existingIdx = sheet.columns.findIndex((c) => c.id === column.id);
      if (existingIdx !== -1) {
        position = existingIdx;
        return {
          ...sheet,
          columns: sheet.columns.map((c) => (c.id === column.id ? column : c)),
        };
      }
      position = sheet.columns.length;
      return { ...sheet, columns: [...sheet.columns, column] };
    });

    if (settingsRef.current.autoSaveCloud) {
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await remoteUpsertColumn(targetSheetId, column, position);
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
    let orderedIds: string[] | null = null;
    updateActiveSheet((sheet) => {
      const idx = sheet.columns.findIndex((c) => c.id === columnId);
      if (idx === -1) return sheet;
      const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= sheet.columns.length) return sheet;
      const next = [...sheet.columns];
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      orderedIds = next.map((c) => c.id);
      return { ...sheet, columns: next };
    });
    if (orderedIds && settingsRef.current.autoSaveCloud) {
      const ids = orderedIds;
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await remoteReorderColumns(targetSheetId, ids);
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
    let clonedCol: ColumnSchema | null = null;
    let orderedIds: string[] | null = null;

    updateActiveSheet((sheet) => {
      const idx = sheet.columns.findIndex((c) => c.id === columnId);
      if (idx === -1) return sheet;
      const orig = sheet.columns[idx];
      clonedCol = {
        ...orig,
        id: createId('col'),
        name: `${orig.name} (Copy)`,
        options: orig.options?.map((o) => ({ ...o, id: createId('tag') })),
      };
      const next = [...sheet.columns];
      next.splice(idx + 1, 0, clonedCol);
      orderedIds = next.map((c) => c.id);
      return { ...sheet, columns: next };
    });

    if (clonedCol && settingsRef.current.autoSaveCloud) {
      const colSnap = clonedCol;
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await remoteUpsertColumn(targetSheetId, colSnap);
          if (orderedIds) await remoteReorderColumns(targetSheetId, orderedIds);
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
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await remoteDeleteColumn(targetSheetId, columnId);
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
    let updatedCol: ColumnSchema | null = null;
    let colPos = 0;

    updateActiveSheet((sheet) => ({
      ...sheet,
      columns: sheet.columns.map((c, idx) => {
        if (c.id === columnId) {
          updatedCol = { ...c, width };
          colPos = idx;
          return updatedCol;
        }
        return c;
      }),
    }));

    if (updatedCol && settingsRef.current.autoSaveCloud) {
      const colSnapshot = updatedCol;
      if (resizeDebounceTimer.current) window.clearTimeout(resizeDebounceTimer.current);
      resizeDebounceTimer.current = window.setTimeout(() => {
        void (async () => {
          try {
            await pendingSheetCreatesRef.current.get(targetSheetId);
            await remoteUpsertColumn(targetSheetId, colSnapshot, colPos);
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
    const now = Date.now();
    const actor = getActorLabel();
    let createdRow: SheetRow | null = null;

    updateActiveSheet((sheet) => {
      const cells: Record<string, CellValue> = {};
      if (settingsRef.current.defaultFirstStatusTag) {
        for (const col of sheet.columns) {
          if (col.type === 'status' && col.options && col.options.length > 0) {
            cells[col.id] = col.options[0].id;
          }
        }
      }
      const nextNum = getNextAutoNumber(sheet.rows);
      createdRow = {
        id: createId('row'),
        autoNumber: nextNum,
        cells,
        createdAt: now,
        updatedAt: now,
        createdBy: actor,
        updatedBy: actor,
      };
      return {
        ...sheet,
        rows: [...sheet.rows, createdRow],
        nextAutoNumber: nextNum + 1,
      };
    });

    if (createdRow && settingsRef.current.autoSaveCloud) {
      const snap = createdRow as SheetRow;
      const p = (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          const serverRow = await remoteAddRow(targetSheetId, snap, undefined, actor);
          if (serverRow && serverRow.autoNumber !== snap.autoNumber) {
            updateActiveSheet((sheet) => ({
              ...sheet,
              rows: sheet.rows.map((r) => (r.id === serverRow.id ? serverRow : r)),
              nextAutoNumber: Math.max(sheet.nextAutoNumber, serverRow.autoNumber + 1),
            }));
          }
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        } finally {
          pendingRowAddsRef.current.delete(snap.id);
        }
      })();
      pendingRowAddsRef.current.set(snap.id, p);
      await p;
    }
  };

  const handleDuplicateRow = async (rowId: string) => {
    pushUndoSnapshot(activeSheet);
    const targetSheetId = activeSheetId;
    const actor = getActorLabel();
    let copyRow: SheetRow | null = null;
    let insertPos: number | undefined;

    updateActiveSheet((sheet) => {
      const idx = sheet.rows.findIndex((r) => r.id === rowId);
      if (idx === -1) return sheet;
      const orig = sheet.rows[idx];
      const now = Date.now();
      const nextNum = getNextAutoNumber(sheet.rows);
      copyRow = {
        id: createId('row'),
        autoNumber: nextNum,
        cells: JSON.parse(JSON.stringify(orig.cells)),
        createdAt: now,
        updatedAt: now,
        createdBy: actor,
        updatedBy: actor,
      };
      insertPos = idx + 1;
      const inserted = [...sheet.rows];
      inserted.splice(idx + 1, 0, copyRow);
      const nextRows = renumberRowsSequentially(inserted);
      return {
        ...sheet,
        rows: nextRows,
        nextAutoNumber: getNextAutoNumber(nextRows),
      };
    });

    if (copyRow && settingsRef.current.autoSaveCloud) {
      const snap = copyRow as SheetRow;
      const p = (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await remoteAddRow(targetSheetId, snap, insertPos, actor);
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        } finally {
          pendingRowAddsRef.current.delete(snap.id);
        }
      })();
      pendingRowAddsRef.current.set(snap.id, p);
      await p;
    }
  };

  const handleDeleteRow = (rowId: string) => {
    pushUndoSnapshot(activeSheet);
    const targetSheetId = activeSheetId;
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
    if (settingsRef.current.autoSaveCloud) {
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await pendingRowAddsRef.current.get(rowId);
          await remoteDeleteRow(targetSheetId, rowId);
          markSheetSynced(targetSheetId);
        } catch (err) {
          showToast(err instanceof Error ? `Auto-save failed: ${err.message}` : 'Auto-save failed');
        }
      })();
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

    const syncCell = async (cellVal: CellValue) => {
      await pendingSheetCreatesRef.current.get(targetSheetId);
      await pendingRowAddsRef.current.get(rowId);
      await remoteUpdateCell(targetSheetId, rowId, columnId, cellVal, actor);
      markSheetSynced(targetSheetId);
    };

    // For image cells: upload any un-uploaded images to Cloudinary qa-sheet-studio first, then broadcast URLs
    if (col?.type === 'image' && Array.isArray(value)) {
      if (!settingsRef.current.autoUploadImages) return;
      const attachments = value as ImageAttachment[];
      const hasPendingUploads = attachments.some((img) => !img.remoteUrl && img.dataUrl);
      if (hasPendingUploads) {
        void Promise.all(attachments.map((img) => uploadAttachmentToCloudinary(img)))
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
    let updatedCol: ColumnSchema | null = null;
    let colPos = 0;

    updateActiveSheet((sheet) => ({
      ...sheet,
      columns: sheet.columns.map((col, idx) => {
        if (col.id === columnId) {
          updatedCol = { ...col, options: [...(col.options ?? []), option] };
          colPos = idx;
          return updatedCol;
        }
        return col;
      }),
    }));

    if (updatedCol && settingsRef.current.autoSaveCloud) {
      const colSnap = updatedCol;
      void (async () => {
        try {
          await pendingSheetCreatesRef.current.get(targetSheetId);
          await remoteUpsertColumn(targetSheetId, colSnap, colPos);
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
        const synced = await pushSheetToServer(imported);
        await saveSheetLocal(synced);
        setSheets((prev) => prev.map((s) => (s.id === synced.id ? synced : s)));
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
      const synced = await pushSheetToServer(activeSheet);
      await saveSheetLocal(synced);
      setSheets((prev) => prev.map((s) => (s.id === synced.id ? synced : s)));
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
      for (const rs of remoteSheets) {
        await saveSheetLocal(rs);
      }
      setSheets(remoteSheets);
      if (!remoteSheets.some((s) => s.id === activeSheetId)) {
        setActiveSheetId(remoteSheets[0].id);
      }
      showToast(`Loaded ${remoteSheets.length} sheet(s) from Supabase`);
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
    const statusCols = activeSheet.columns.filter((c) => c.type === 'status');
    const filterCol =
      statusCols.find((c) => c.id === activeStatusColId) ?? statusCols[0] ?? null;
    const q = searchQuery.trim().toLowerCase();

    return activeSheet.rows.filter((row) => {
      if (statusFilterTagId && filterCol) {
        if (row.cells[filterCol.id] !== statusFilterTagId) return false;
      }
      if (!q) return true;

      for (const col of activeSheet.columns) {
        const val = row.cells[col.id];
        if (col.type === 'auto_id') {
          const text = `${col.prefix ?? 'BUG-'}${String(row.autoNumber).padStart(3, '0')}`;
          if (text.toLowerCase().includes(q)) return true;
        } else if (typeof val === 'string') {
          if (col.type === 'status') {
            const label = col.options?.find((o) => o.id === val)?.label ?? '';
            if (label.toLowerCase().includes(q)) return true;
          } else if (val.toLowerCase().includes(q)) {
            return true;
          }
        } else if (Array.isArray(val)) {
          if (col.type === 'multi_select') {
            const matched = (val as string[]).some((id) =>
              (col.options?.find((o) => o.id === id)?.label ?? '').toLowerCase().includes(q)
            );
            if (matched) return true;
          } else if (col.type === 'image') {
            const matched = (val as ImageAttachment[]).some((img) =>
              img.name.toLowerCase().includes(q)
            );
            if (matched) return true;
          }
        }
      }
      return false;
    });
  }, [activeSheet, activeStatusColId, statusFilterTagId, searchQuery]);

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
    <div className="flex h-screen w-screen overflow-hidden bg-slate-100 dark:bg-slate-950">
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
        <div className="fixed bottom-4 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
};

export default App;
