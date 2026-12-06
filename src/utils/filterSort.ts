import { ColumnSchema, ColumnType, ImageAttachment, SheetRow } from '../types/sheet';
import { formatAutoId } from './id';

export type FilterOperator =
  | 'contains'
  | 'not_contains'
  | 'is'
  | 'is_not'
  | 'has_image'
  | 'no_image'
  | 'is_checked'
  | 'is_unchecked'
  | 'date_is'
  | 'date_before'
  | 'date_after'
  | 'is_empty'
  | 'is_not_empty';

export interface FilterRule {
  id: string;
  columnId: string;
  operator: FilterOperator;
  value: string;
}

export interface SortConfig {
  field: string; // '__createdAt' | '__updatedAt' | columnId
  direction: 'asc' | 'desc';
}

export interface OperatorDef {
  value: FilterOperator;
  label: string;
  needsValue: boolean;
}

export function getOperatorsForColumn(type: ColumnType): OperatorDef[] {
  switch (type) {
    case 'status':
    case 'multi_select':
      return [
        { value: 'is', label: 'is', needsValue: true },
        { value: 'is_not', label: 'is not', needsValue: true },
        { value: 'is_empty', label: 'is empty', needsValue: false },
        { value: 'is_not_empty', label: 'is not empty', needsValue: false },
      ];
    case 'image':
      return [
        { value: 'has_image', label: 'has screenshot', needsValue: false },
        { value: 'no_image', label: 'no screenshot', needsValue: false },
      ];
    case 'checkbox':
      return [
        { value: 'is_checked', label: 'is checked', needsValue: false },
        { value: 'is_unchecked', label: 'is unchecked', needsValue: false },
      ];
    case 'date':
      return [
        { value: 'date_is', label: 'is on', needsValue: true },
        { value: 'date_before', label: 'is before', needsValue: true },
        { value: 'date_after', label: 'is after', needsValue: true },
        { value: 'is_empty', label: 'is empty', needsValue: false },
      ];
    case 'auto_id':
      return [
        { value: 'contains', label: 'contains', needsValue: true },
        { value: 'is', label: 'is exactly', needsValue: true },
      ];
    default:
      return [
        { value: 'contains', label: 'contains', needsValue: true },
        { value: 'not_contains', label: 'does not contain', needsValue: true },
        { value: 'is_empty', label: 'is empty', needsValue: false },
        { value: 'is_not_empty', label: 'is not empty', needsValue: false },
      ];
  }
}

function getTextRepresentation(col: ColumnSchema, row: SheetRow): string {
  const val = row.cells[col.id];
  if (col.type === 'auto_id') {
    return formatAutoId(col.prefix, row.autoNumber);
  }
  return typeof val === 'string' ? val : '';
}

function matchesRule(row: SheetRow, col: ColumnSchema, rule: FilterRule): boolean {
  const raw = row.cells[col.id];

  if (col.type === 'image') {
    const imgs = Array.isArray(raw) ? (raw as ImageAttachment[]) : [];
    return rule.operator === 'has_image' ? imgs.length > 0 : imgs.length === 0;
  }

  if (col.type === 'checkbox') {
    const checked = Boolean(raw);
    return rule.operator === 'is_checked' ? checked : !checked;
  }

  if (col.type === 'status') {
    const tagId = typeof raw === 'string' ? raw : '';
    if (rule.operator === 'is_empty') return !tagId;
    if (rule.operator === 'is_not_empty') return Boolean(tagId);
    if (!rule.value) return true;
    if (rule.operator === 'is') return tagId === rule.value;
    if (rule.operator === 'is_not') return tagId !== rule.value;
    return true;
  }

  if (col.type === 'multi_select') {
    const ids = Array.isArray(raw) ? (raw as string[]) : [];
    if (rule.operator === 'is_empty') return ids.length === 0;
    if (rule.operator === 'is_not_empty') return ids.length > 0;
    if (!rule.value) return true;
    if (rule.operator === 'is') return ids.includes(rule.value);
    if (rule.operator === 'is_not') return !ids.includes(rule.value);
    return true;
  }

  if (col.type === 'date') {
    const d = typeof raw === 'string' ? raw : '';
    if (rule.operator === 'is_empty') return !d;
    if (!rule.value) return true;
    if (!d) return false;
    if (rule.operator === 'date_is') return d === rule.value;
    if (rule.operator === 'date_before') return d < rule.value;
    if (rule.operator === 'date_after') return d > rule.value;
    return true;
  }

  const text = getTextRepresentation(col, row).trim();
  const q = rule.value.trim().toLowerCase();
  if (rule.operator === 'is_empty') return text.length === 0;
  if (rule.operator === 'is_not_empty') return text.length > 0;
  if (!q) return true;
  if (rule.operator === 'is') return text.toLowerCase() === q;
  if (rule.operator === 'not_contains') return !text.toLowerCase().includes(q);
  return text.toLowerCase().includes(q);
}

function getSortComparable(row: SheetRow, field: string, columns: ColumnSchema[]): number | string {
  if (field === '__createdAt') return row.createdAt;
  if (field === '__updatedAt') return row.updatedAt;

  const col = columns.find((c) => c.id === field);
  if (!col) return 0;
  const raw = row.cells[col.id];

  if (col.type === 'auto_id') return row.autoNumber;
  if (col.type === 'checkbox') return raw ? 1 : 0;
  if (col.type === 'image') return Array.isArray(raw) ? raw.length : 0;
  if (col.type === 'status') {
    const opts = col.options ?? [];
    const idx = opts.findIndex((o) => o.id === raw);
    return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
  }
  if (col.type === 'multi_select') {
    const ids = Array.isArray(raw) ? (raw as string[]) : [];
    const firstLabel =
      ids.map((id) => col.options?.find((o) => o.id === id)?.label ?? '').filter(Boolean)[0] ?? '';
    return firstLabel.toLowerCase();
  }
  return typeof raw === 'string' ? raw.toLowerCase() : '';
}

export function applyFiltersAndSort(params: {
  rows: SheetRow[];
  columns: ColumnSchema[];
  searchQuery: string;
  statusColId: string | null;
  statusTagId: string | null;
  filterRules: FilterRule[];
  sort: SortConfig | null;
}): SheetRow[] {
  const { rows, columns, searchQuery, statusColId, statusTagId, filterRules, sort } = params;

  const statusCols = columns.filter((c) => c.type === 'status');
  const quickFilterCol = statusCols.find((c) => c.id === statusColId) ?? statusCols[0] ?? null;
  const q = searchQuery.trim().toLowerCase();
  const colMap = new Map(columns.map((c) => [c.id, c]));

  const filtered = rows.filter((row) => {
    if (statusTagId && quickFilterCol) {
      if (row.cells[quickFilterCol.id] !== statusTagId) return false;
    }

    for (const rule of filterRules) {
      const col = colMap.get(rule.columnId);
      if (col && !matchesRule(row, col, rule)) {
        return false;
      }
    }

    if (!q) return true;

    for (const col of columns) {
      const val = row.cells[col.id];
      if (col.type === 'auto_id') {
        const text = formatAutoId(col.prefix, row.autoNumber);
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

  if (!sort) return filtered;

  const dir = sort.direction === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    const va = getSortComparable(a, sort.field, columns);
    const vb = getSortComparable(b, sort.field, columns);
    if (typeof va === 'number' && typeof vb === 'number') {
      return (va - vb) * dir;
    }
    return String(va).localeCompare(String(vb)) * dir;
  });
}
