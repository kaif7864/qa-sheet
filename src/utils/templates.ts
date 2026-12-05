import { ColumnSchema, Sheet, SheetTemplate } from '../types/sheet';
import { createId } from './id';

export function getStarterTemplates(): SheetTemplate[] {
  return [
    {
      id: 'tpl_ui_bug_tracker',
      name: 'UI Bug Tracker',
      description: 'Bugs with pasted screenshots, custom Status tags (Pending / Fixed / Ignored), and severity.',
      columns: [
        { id: createId('col'), name: 'ID', type: 'auto_id', width: 100, prefix: 'BUG-' },
        { id: createId('col'), name: 'Issue Summary', type: 'text', width: 250 },
        { id: createId('col'), name: 'Screen / Route', type: 'text', width: 170 },
        { id: createId('col'), name: 'Screenshot', type: 'image', width: 230 },
        {
          id: createId('col'),
          name: 'Status',
          type: 'status',
          width: 145,
          options: [
            { id: createId('tag'), label: 'Pending', color: 'amber' },
            { id: createId('tag'), label: 'Fixed', color: 'emerald' },
            { id: createId('tag'), label: 'Ignored', color: 'slate' },
            { id: createId('tag'), label: 'Reopened', color: 'rose' },
          ],
        },
        {
          id: createId('col'),
          name: 'Severity',
          type: 'status',
          width: 135,
          options: [
            { id: createId('tag'), label: 'Critical', color: 'rose' },
            { id: createId('tag'), label: 'High', color: 'orange' },
            { id: createId('tag'), label: 'Medium', color: 'sky' },
            { id: createId('tag'), label: 'Low', color: 'slate' },
          ],
        },
        { id: createId('col'), name: 'Notes / Steps', type: 'long_text', width: 260 },
      ],
    },
    {
      id: 'tpl_visual_compare',
      name: 'Expected vs. Actual QA',
      description: 'Compare expected design screenshots against actual UI captures side by side.',
      columns: [
        { id: createId('col'), name: 'ID', type: 'auto_id', width: 95, prefix: 'QA-' },
        { id: createId('col'), name: 'Component / Page', type: 'text', width: 220 },
        { id: createId('col'), name: 'Expected (Design)', type: 'image', width: 220 },
        { id: createId('col'), name: 'Actual (Bug)', type: 'image', width: 220 },
        {
          id: createId('col'),
          name: 'Status',
          type: 'status',
          width: 145,
          options: [
            { id: createId('tag'), label: 'Pending', color: 'amber' },
            { id: createId('tag'), label: 'Fixed', color: 'emerald' },
            { id: createId('tag'), label: 'Ignored', color: 'slate' },
          ],
        },
        { id: createId('col'), name: 'Observations', type: 'long_text', width: 250 },
      ],
    },
    {
      id: 'tpl_blank',
      name: 'Blank Custom Sheet',
      description: 'Start minimal and add whatever columns, image fields, or status tags you need.',
      columns: [
        { id: createId('col'), name: 'Title', type: 'text', width: 240 },
        { id: createId('col'), name: 'Image', type: 'image', width: 220 },
        {
          id: createId('col'),
          name: 'Status',
          type: 'status',
          width: 150,
          options: [
            { id: createId('tag'), label: 'Pending', color: 'amber' },
            { id: createId('tag'), label: 'Fixed', color: 'emerald' },
            { id: createId('tag'), label: 'Ignored', color: 'slate' },
          ],
        },
      ],
    },
  ];
}

export function cloneColumnsWithFreshIds(columns: ColumnSchema[]): ColumnSchema[] {
  return columns.map((col) => ({
    ...col,
    id: createId('col'),
    options: col.options?.map((opt) => ({ ...opt, id: createId('tag') })),
  }));
}

export function createSheetFromTemplate(
  name: string,
  template: SheetTemplate,
  description?: string
): Sheet {
  const now = Date.now();
  const columns = cloneColumnsWithFreshIds(template.columns);
  const statusCol = columns.find((c) => c.type === 'status');
  const firstTagId = statusCol?.options?.[0]?.id ?? null;
  const textCol = columns.find((c) => c.type === 'text');

  const initialRowCells: Record<string, string | null> = {};
  if (statusCol && firstTagId) {
    initialRowCells[statusCol.id] = firstTagId;
  }
  if (textCol) {
    initialRowCells[textCol.id] = '';
  }

  return {
    id: createId('sheet'),
    name: name.trim() || template.name,
    description: description?.trim() || template.description,
    columns,
    rows: [
      {
        id: createId('row'),
        autoNumber: 1,
        cells: initialRowCells,
        createdAt: now,
        updatedAt: now,
      },
    ],
    nextAutoNumber: 2,
    createdAt: now,
    updatedAt: now,
  };
}
