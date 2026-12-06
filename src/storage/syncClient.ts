import { RealtimeChannel } from '@supabase/supabase-js';
import {
  CellValue,
  ColumnSchema,
  ImageAttachment,
  Sheet,
  SheetRow,
  SheetTemplate,
} from '../types/sheet';
import { dataUrlToBlob } from '../utils/images';
import { getNextAutoNumber, renumberRowsSequentially } from '../utils/id';
import {
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_FOLDER,
  CLOUDINARY_UPLOAD_PRESET,
  supabase,
} from './supabaseClient';

export interface SyncStatus {
  online: boolean;
  checkedAt: number;
  db?: string;
  cloudinaryFolder?: string;
  error?: string;
}

export interface PresenceUser {
  clientId: string;
  userName: string;
  sheetId?: string | null;
}

export type SyncWsEvent =
  | { type: 'presence:update'; sheetId: string; users: PresenceUser[] }
  | { type: 'db:sheet_upsert'; sheetMeta: { id: string; name: string; description?: string; nextAutoNumber: number; createdAt: number; updatedAt: number } }
  | { type: 'db:sheet_delete'; sheetId: string }
  | { type: 'db:column_upsert'; sheetId: string; column: ColumnSchema; position: number }
  | { type: 'db:column_delete'; sheetId: string; columnId: string }
  | { type: 'db:row_upsert'; sheetId: string; row: SheetRow; position: number }
  | { type: 'db:row_delete'; sheetId: string; rowId: string };

export const CLIENT_ID = `cli_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;

interface DbSheetRow {
  id: string;
  name: string;
  description: string | null;
  next_auto_number: number;
  created_at: number | string;
  updated_at: number | string;
}

interface DbColumnRow {
  id: string;
  sheet_id: string;
  name: string;
  type: ColumnSchema['type'];
  width: number;
  position: number;
  options: ColumnSchema['options'] | null;
  prefix: string | null;
}

interface DbRowRecord {
  id: string;
  sheet_id: string;
  auto_number: number;
  cells: Record<string, CellValue> | null;
  position: number;
  created_at: number | string;
  updated_at: number | string;
  created_by?: string | null;
  updated_by?: string | null;
}

function mapColumn(c: DbColumnRow): ColumnSchema {
  return {
    id: c.id,
    name: c.name,
    type: c.type,
    width: Number(c.width),
    ...(c.options ? { options: c.options } : {}),
    ...(c.prefix ? { prefix: c.prefix } : {}),
  };
}

function mapRow(r: DbRowRecord): SheetRow {
  return {
    id: r.id,
    autoNumber: Number(r.auto_number),
    cells: r.cells ?? {},
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
    ...(r.created_by ? { createdBy: r.created_by } : {}),
    ...(r.updated_by ? { updatedBy: r.updated_by } : {}),
  };
}

export async function checkServerHealth(): Promise<SyncStatus> {
  if (!supabase) {
    return { online: false, checkedAt: Date.now(), error: 'Supabase env missing' };
  }
  try {
    const { error } = await supabase.from('qa_sheets').select('id').limit(1);
    if (error) {
      return { online: false, checkedAt: Date.now(), error: error.message };
    }
    return {
      online: true,
      checkedAt: Date.now(),
      db: 'supabase',
      cloudinaryFolder: CLOUDINARY_FOLDER,
    };
  } catch (err) {
    return {
      online: false,
      checkedAt: Date.now(),
      error: err instanceof Error ? err.message : 'Network offline',
    };
  }
}

export async function fetchRemoteSheets(): Promise<Sheet[]> {
  if (!supabase) return [];
  const [sheetsRes, colsRes, rowsRes] = await Promise.all([
    supabase.from('qa_sheets').select('*').order('updated_at', { ascending: false }),
    supabase.from('qa_columns').select('*').order('position', { ascending: true }),
    supabase
      .from('qa_rows')
      .select('*')
      .order('position', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  if (sheetsRes.error) throw sheetsRes.error;
  if (colsRes.error) throw colsRes.error;
  if (rowsRes.error) throw rowsRes.error;

  const colsBySheet = new Map<string, ColumnSchema[]>();
  for (const c of (colsRes.data ?? []) as DbColumnRow[]) {
    const list = colsBySheet.get(c.sheet_id) ?? [];
    list.push(mapColumn(c));
    colsBySheet.set(c.sheet_id, list);
  }

  const rowsBySheet = new Map<string, SheetRow[]>();
  for (const r of (rowsRes.data ?? []) as DbRowRecord[]) {
    const list = rowsBySheet.get(r.sheet_id) ?? [];
    list.push(mapRow(r));
    rowsBySheet.set(r.sheet_id, list);
  }

  return ((sheetsRes.data ?? []) as DbSheetRow[]).map((s) => ({
    id: s.id,
    name: s.name,
    description: s.description ?? undefined,
    nextAutoNumber: Number(s.next_auto_number),
    createdAt: Number(s.created_at),
    updatedAt: Number(s.updated_at),
    syncedAt: Date.now(),
    columns: colsBySheet.get(s.id) ?? [],
    rows: rowsBySheet.get(s.id) ?? [],
  }));
}

export async function fetchRemoteSheetById(sheetId: string): Promise<Sheet | null> {
  if (!supabase) return null;
  const [sheetRes, colsRes, rowsRes] = await Promise.all([
    supabase.from('qa_sheets').select('*').eq('id', sheetId).maybeSingle(),
    supabase
      .from('qa_columns')
      .select('*')
      .eq('sheet_id', sheetId)
      .order('position', { ascending: true }),
    supabase
      .from('qa_rows')
      .select('*')
      .eq('sheet_id', sheetId)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  if (sheetRes.error) throw sheetRes.error;
  if (!sheetRes.data) return null;
  if (colsRes.error) throw colsRes.error;
  if (rowsRes.error) throw rowsRes.error;

  const s = sheetRes.data as DbSheetRow;
  return {
    id: s.id,
    name: s.name,
    description: s.description ?? undefined,
    nextAutoNumber: Number(s.next_auto_number),
    createdAt: Number(s.created_at),
    updatedAt: Number(s.updated_at),
    syncedAt: Date.now(),
    columns: ((colsRes.data ?? []) as DbColumnRow[]).map(mapColumn),
    rows: ((rowsRes.data ?? []) as DbRowRecord[]).map(mapRow),
  };
}

export async function uploadAttachmentToCloudinary(img: ImageAttachment): Promise<ImageAttachment> {
  if (img.remoteUrl || !img.dataUrl) return img;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
    throw new Error('Cloudinary env variables not configured');
  }

  const blob = dataUrlToBlob(img.dataUrl);
  const form = new FormData();
  form.append('file', blob, img.name || 'screenshot.png');
  form.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  form.append('folder', CLOUDINARY_FOLDER);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CLOUD_NAME)}/image/upload`,
    {
      method: 'POST',
      body: form,
    }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Cloudinary upload failed (${res.status}): ${text}`);
  }
  const uploaded = (await res.json()) as { secure_url: string; bytes?: number };
  return {
    ...img,
    remoteUrl: uploaded.secure_url,
    size: uploaded.bytes ?? img.size,
  };
}

export async function pushSheetToServer(sheet: Sheet): Promise<Sheet> {
  if (!supabase) return sheet;
  const imageCols = new Set(sheet.columns.filter((c) => c.type === 'image').map((c) => c.id));

  const updatedRowsLocal = await Promise.all(
    sheet.rows.map(async (row) => {
      const nextCells = { ...row.cells };
      for (const colId of imageCols) {
        const val = nextCells[colId];
        if (Array.isArray(val)) {
          nextCells[colId] = await Promise.all(
            (val as ImageAttachment[]).map((img) => uploadAttachmentToCloudinary(img))
          );
        }
      }
      return { ...row, cells: nextCells };
    })
  );

  const remoteRows = updatedRowsLocal.map((row) => {
    const nextCells = { ...row.cells };
    for (const colId of imageCols) {
      const val = nextCells[colId];
      if (Array.isArray(val)) {
        nextCells[colId] = (val as ImageAttachment[]).map((img) =>
          img.remoteUrl ? { ...img, dataUrl: undefined } : img
        );
      }
    }
    return { ...row, cells: nextCells };
  });

  const now = Date.now();
  const normalizedRows = renumberRowsSequentially(remoteRows);
  const nextAuto = getNextAutoNumber(normalizedRows);
  const { error: sheetErr } = await supabase.from('qa_sheets').upsert({
    id: sheet.id,
    name: sheet.name,
    description: sheet.description ?? null,
    next_auto_number: nextAuto,
    created_at: sheet.createdAt,
    updated_at: sheet.updatedAt || now,
  });
  if (sheetErr) throw sheetErr;

  // Sync columns cleanly
  const { error: delColsErr } = await supabase.from('qa_columns').delete().eq('sheet_id', sheet.id);
  if (delColsErr) throw delColsErr;
  if (sheet.columns.length > 0) {
    const { error: insColsErr } = await supabase.from('qa_columns').insert(
      sheet.columns.map((c, idx) => ({
        id: c.id,
        sheet_id: sheet.id,
        name: c.name,
        type: c.type,
        width: c.width,
        position: idx,
        options: c.options ?? null,
        prefix: c.prefix ?? null,
      }))
    );
    if (insColsErr) throw insColsErr;
  }

  // Sync rows cleanly
  const { error: delRowsErr } = await supabase.from('qa_rows').delete().eq('sheet_id', sheet.id);
  if (delRowsErr) throw delRowsErr;
  if (normalizedRows.length > 0) {
    const { error: insRowsErr } = await supabase.from('qa_rows').insert(
      normalizedRows.map((r, idx) => ({
        id: r.id,
        sheet_id: sheet.id,
        auto_number: r.autoNumber,
        cells: r.cells,
        position: idx,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
        created_by: r.createdBy ?? null,
        updated_by: r.updatedBy ?? null,
      }))
    );
    if (insRowsErr) throw insRowsErr;
  }

  return {
    ...sheet,
    rows: renumberRowsSequentially(updatedRowsLocal),
    nextAutoNumber: nextAuto,
    syncedAt: Date.now(),
  };
}

export async function remoteUpdateSheetMeta(sheetId: string, name?: string, description?: string) {
  if (!supabase) return;
  const patch: Record<string, unknown> = { updated_at: Date.now() };
  if (name !== undefined) patch.name = name;
  if (description !== undefined) patch.description = description;
  const { error } = await supabase.from('qa_sheets').update(patch).eq('id', sheetId);
  if (error) throw error;
}

export async function deleteRemoteSheet(sheetId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('qa_sheets').delete().eq('id', sheetId);
  if (error) throw error;
}

export async function remoteUpsertColumn(sheetId: string, column: ColumnSchema, position?: number) {
  if (!supabase) return;
  let pos = position;
  if (typeof pos !== 'number') {
    const { data, error: qErr } = await supabase
      .from('qa_columns')
      .select('position')
      .eq('sheet_id', sheetId)
      .order('position', { ascending: false })
      .limit(1);
    if (qErr) throw qErr;
    pos = data && data.length > 0 ? Number(data[0].position) + 1 : 0;
  }

  const { error: colErr } = await supabase.from('qa_columns').upsert({
    id: column.id,
    sheet_id: sheetId,
    name: column.name,
    type: column.type,
    width: column.width,
    position: pos,
    options: column.options ?? null,
    prefix: column.prefix ?? null,
  });
  if (colErr) throw colErr;
  const { error: sErr } = await supabase
    .from('qa_sheets')
    .update({ updated_at: Date.now() })
    .eq('id', sheetId);
  if (sErr) throw sErr;
}

export async function remoteReorderColumns(sheetId: string, orderedColumnIds: string[]) {
  if (!supabase) return;
  const client = supabase;
  const results = await Promise.all(
    orderedColumnIds.map((colId, idx) =>
      client.from('qa_columns').update({ position: idx }).eq('id', colId).eq('sheet_id', sheetId)
    )
  );
  for (const r of results) {
    if (r.error) throw r.error;
  }
  const { error } = await client
    .from('qa_sheets')
    .update({ updated_at: Date.now() })
    .eq('id', sheetId);
  if (error) throw error;
}

export async function remoteDeleteColumn(sheetId: string, colId: string) {
  if (!supabase) return;
  const { error: dErr } = await supabase
    .from('qa_columns')
    .delete()
    .eq('id', colId)
    .eq('sheet_id', sheetId);
  if (dErr) throw dErr;
  const { error: sErr } = await supabase
    .from('qa_sheets')
    .update({ updated_at: Date.now() })
    .eq('id', sheetId);
  if (sErr) throw sErr;
}

export async function remoteAddRow(
  sheetId: string,
  row: SheetRow,
  insertAfterPosition?: number,
  actor?: string
): Promise<SheetRow | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('add_qa_row', {
    p_sheet_id: sheetId,
    p_row_id: row.id,
    p_cells: row.cells ?? {},
    p_position: typeof insertAfterPosition === 'number' ? insertAfterPosition : null,
    p_created_at: row.createdAt || Date.now(),
    p_actor: actor ?? row.createdBy ?? null,
  });
  if (error) throw error;
  if (!Array.isArray(data) || data.length === 0) return null;
  return mapRow(data[0] as DbRowRecord);
}

export async function remoteUpdateCell(
  sheetId: string,
  rowId: string,
  columnId: string,
  value: CellValue,
  actor?: string
) {
  if (!supabase) return;
  const { error } = await supabase.rpc('update_qa_cell', {
    p_sheet_id: sheetId,
    p_row_id: rowId,
    p_column_id: columnId,
    p_value: value ?? null,
    p_updated_at: Date.now(),
    p_actor: actor ?? null,
  });
  if (error) throw error;
}

export async function remoteDeleteRow(sheetId: string, rowId: string) {
  if (!supabase) return;
  const { error } = await supabase.rpc('delete_qa_row', {
    p_sheet_id: sheetId,
    p_row_id: rowId,
    p_updated_at: Date.now(),
  });
  if (error) throw error;
}

export async function fetchRemoteTemplates(): Promise<SheetTemplate[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('qa_templates')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return [];
  return (data ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    description: (r.description as string) ?? '',
    columns: (r.columns as ColumnSchema[]) ?? [],
  }));
}

export async function saveRemoteTemplate(template: SheetTemplate) {
  if (!supabase) return;
  await supabase.from('qa_templates').upsert({
    id: template.id,
    name: template.name,
    description: template.description ?? '',
    columns: template.columns,
    created_at: Date.now(),
  });
}

export async function deleteRemoteTemplate(templateId: string) {
  if (!supabase) return;
  await supabase.from('qa_templates').delete().eq('id', templateId);
}

export function createSyncSocket(options: {
  getJoinPayload: () => { clientId: string; userName: string; sheetId: string | null };
  onEvent: (event: SyncWsEvent) => void;
  onConnectionChange: (connected: boolean) => void;
}) {
  if (!supabase) {
    options.onConnectionChange(false);
    return {
      sendJoin: () => {},
      close: () => {},
    };
  }

  const client = supabase;
  let closed = false;
  let channel: RealtimeChannel | null = null;

  const emitPresence = () => {
    if (!channel) return;
    const state = channel.presenceState<PresenceUser>();
    const activeSheet = options.getJoinPayload().sheetId;
    if (!activeSheet) return;
    const users: PresenceUser[] = [];
    for (const entries of Object.values(state)) {
      for (const entry of entries) {
        if (entry.sheetId === activeSheet) {
          users.push({
            clientId: entry.clientId,
            userName: entry.userName,
            sheetId: entry.sheetId,
          });
        }
      }
    }
    options.onEvent({ type: 'presence:update', sheetId: activeSheet, users });
  };

  channel = client
    .channel('qa-sheet-studio-realtime', {
      config: { presence: { key: options.getJoinPayload().clientId } },
    })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'qa_sheets' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldRec = payload.old as Partial<DbSheetRow>;
          if (oldRec.id) {
            options.onEvent({ type: 'db:sheet_delete', sheetId: oldRec.id });
          }
          return;
        }
        const s = payload.new as DbSheetRow;
        if (s?.id) {
          options.onEvent({
            type: 'db:sheet_upsert',
            sheetMeta: {
              id: s.id,
              name: s.name,
              description: s.description ?? undefined,
              nextAutoNumber: Number(s.next_auto_number),
              createdAt: Number(s.created_at),
              updatedAt: Number(s.updated_at),
            },
          });
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'qa_columns' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldRec = payload.old as Partial<DbColumnRow>;
          if (oldRec.id && oldRec.sheet_id) {
            options.onEvent({
              type: 'db:column_delete',
              sheetId: oldRec.sheet_id,
              columnId: oldRec.id,
            });
          }
          return;
        }
        const c = payload.new as DbColumnRow;
        if (c?.id && c?.sheet_id) {
          options.onEvent({
            type: 'db:column_upsert',
            sheetId: c.sheet_id,
            column: mapColumn(c),
            position: Number(c.position),
          });
        }
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'qa_rows' },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldRec = payload.old as Partial<DbRowRecord>;
          if (oldRec.id && oldRec.sheet_id) {
            options.onEvent({
              type: 'db:row_delete',
              sheetId: oldRec.sheet_id,
              rowId: oldRec.id,
            });
          }
          return;
        }
        const r = payload.new as DbRowRecord;
        if (r?.id && r?.sheet_id) {
          options.onEvent({
            type: 'db:row_upsert',
            sheetId: r.sheet_id,
            row: mapRow(r),
            position: Number(r.position),
          });
        }
      }
    )
    .on('presence', { event: 'sync' }, emitPresence)
    .subscribe(async (status) => {
      if (closed) return;
      const isUp = status === 'SUBSCRIBED';
      options.onConnectionChange(isUp);
      if (isUp && channel) {
        await channel.track(options.getJoinPayload());
      }
    });

  return {
    sendJoin: () => {
      if (channel && !closed) {
        void channel.track(options.getJoinPayload());
        emitPresence();
      }
    },
    close: () => {
      closed = true;
      if (channel) {
        void client.removeChannel(channel);
        channel = null;
      }
    },
  };
}
