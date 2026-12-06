export type ColumnType =
  | 'auto_id'
  | 'text'
  | 'long_text'
  | 'image'
  | 'status'
  | 'multi_select'
  | 'checkbox'
  | 'url'
  | 'date';

export type TagColor =
  | 'slate'
  | 'amber'
  | 'emerald'
  | 'rose'
  | 'sky'
  | 'violet'
  | 'orange'
  | 'teal';

export interface TagOption {
  id: string;
  label: string;
  color: TagColor;
}

export interface ColumnSchema {
  id: string;
  name: string;
  type: ColumnType;
  width: number;
  options?: TagOption[];
  prefix?: string;
}

export interface ImageAttachment {
  id: string;
  name: string;
  dataUrl?: string;
  remoteUrl?: string;
  mimeType: string;
  size: number;
  createdAt: number;
}

export type CellValue = string | boolean | string[] | ImageAttachment[] | null;

export interface SheetRow {
  id: string;
  autoNumber: number;
  cells: Record<string, CellValue>;
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
  updatedBy?: string;
}

export interface Sheet {
  id: string;
  name: string;
  description?: string;
  columns: ColumnSchema[];
  rows: SheetRow[];
  nextAutoNumber: number;
  createdAt: number;
  updatedAt: number;
  syncedAt?: number;
}

export interface SheetTemplate {
  id: string;
  name: string;
  description: string;
  columns: ColumnSchema[];
}

export const TAG_COLOR_STYLES: Record<
  TagColor,
  { bg: string; text: string; border: string; dot: string; label: string }
> = {
  amber: {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
    label: 'Amber',
  },
  emerald: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    dot: 'bg-emerald-500',
    label: 'Green',
  },
  slate: {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-200',
    dot: 'bg-slate-400',
    label: 'Gray',
  },
  rose: {
    bg: 'bg-rose-50',
    text: 'text-rose-800',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
    label: 'Red',
  },
  sky: {
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
    dot: 'bg-sky-500',
    label: 'Blue',
  },
  violet: {
    bg: 'bg-violet-50',
    text: 'text-violet-800',
    border: 'border-violet-200',
    dot: 'bg-violet-500',
    label: 'Purple',
  },
  orange: {
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-200',
    dot: 'bg-orange-500',
    label: 'Orange',
  },
  teal: {
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    border: 'border-teal-200',
    dot: 'bg-teal-500',
    label: 'Teal',
  },
};

export const COLUMN_TYPE_META: Record<
  ColumnType,
  { label: string; description: string; defaultWidth: number }
> = {
  text: {
    label: 'Short Text',
    description: 'Single-line summary, screen name, or component',
    defaultWidth: 220,
  },
  long_text: {
    label: 'Long Text',
    description: 'Steps to reproduce, expected vs actual, dev notes',
    defaultWidth: 280,
  },
  image: {
    label: 'Image / Screenshot',
    description: 'Paste with Ctrl+V, drag-drop, or upload multiple images',
    defaultWidth: 220,
  },
  status: {
    label: 'Status / Single Tag',
    description: 'Custom status pills like Pending, Fixed, Ignored',
    defaultWidth: 150,
  },
  multi_select: {
    label: 'Multi-Select Tags',
    description: 'Multiple labels like Chrome, Mobile, Overflow',
    defaultWidth: 200,
  },
  url: {
    label: 'URL / Link',
    description: 'Clickable page route or Figma link',
    defaultWidth: 200,
  },
  checkbox: {
    label: 'Checkbox',
    description: 'Quick pass/fail or verified toggle',
    defaultWidth: 100,
  },
  date: {
    label: 'Date',
    description: 'Reported or verified date',
    defaultWidth: 140,
  },
  auto_id: {
    label: 'Auto ID',
    description: 'Auto-numbered bug ID (e.g. BUG-001)',
    defaultWidth: 105,
  },
};
