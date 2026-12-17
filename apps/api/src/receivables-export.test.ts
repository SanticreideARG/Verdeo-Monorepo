import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';

import {
  buildReceivablesExcel,
  receivableExportRows,
  RECEIVABLES_EXPORT_CATALOG,
  type ExportReceivable,
} from './receivables-export.js';

const order = (
  overrides: Partial<ExportReceivable['orders'][number]> = {},
): ExportReceivable['orders'][number] => ({
  addressLine1: 'Mitre 100',
  addressLine2: null,
  // Las 23 del 14 en Argentina.
  createdAt: new Date('2026-12-15T02:00:00.000Z'),
  cycleAlias: 'DIC 3',
  cycleId: 'dic-3',
  deliveryDate: '2026-12-18',
  deliveryTimeSlot: null,
  items: 'Keto 400 × 1',
  notes: null,
  orderTotalMinor: 9_000_000,
  paymentExpectation: 'Transferencia',
  publicNumber: 'NQN-1',
  siteName: 'Valle',
  source: 'whatsapp',
  status: 'CONFIRMED',
  totalMinor: 9_000_000,
  units: 1,
  zoneName: null,
  ...overrides,
});

const customer = (displayName: string) => ({
  displayName,
  email: null,
  phone: null,
  whatsapp: '2994000000',
});

const ITEMS: ExportReceivable[] = [
  { customer: customer('Ana'), orders: [order()] },
  {
    customer: customer('Beto'),
    orders: [
      order({ deliveryDate: '2026-12-19', publicNumber: 'NQN-2', status: 'DELIVERED' }),
      order({ cycleId: 'dic-2', deliveryDate: '2026-12-20', publicNumber: 'NQN-3' }),
    ],
  },
];

const numbers = (filters: Parameters<typeof receivableExportRows>[1]) =>
  receivableExportRows(ITEMS, filters).map((row) => row.publicNumber);

describe('exportar Por cobrar', () => {
  it('filtra y ordena como la pantalla', () => {
    expect(numbers({})).toEqual(['NQN-2', 'NQN-3', 'NQN-1']);
    expect(numbers({ sort: 'date' })).toEqual(['NQN-1', 'NQN-2', 'NQN-3']);
    expect(numbers({ delivery: 'delivered' })).toEqual(['NQN-2']);
    expect(numbers({ delivery: 'pending', sort: 'date' })).toEqual(['NQN-1', 'NQN-3']);
    expect(numbers({ cycleId: 'dic-2' })).toEqual(['NQN-3']);
  });

  it('escribe sólo las columnas elegidas, con la plata como número', () => {
    const buffer = buildReceivablesExcel(receivableExportRows(ITEMS, { sort: 'date' }), [
      'customer',
      'owed',
      'status',
      'createdAt',
      'deliveryDate',
    ]);
    const sheet = XLSX.read(buffer, { type: 'array' }).Sheets['Por cobrar'];
    if (!sheet) throw new Error('sin hoja');
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
    expect(rows[0]).toEqual(['Cliente', 'Estado', 'Cargado', 'Entrega', 'Falta cobrar']);
    expect(rows[1]).toEqual(['Ana', 'Confirmado', '14/12/2026', '18/12/2026', 90_000]);
    expect(rows).toHaveLength(4);
  });

  it('ninguna clave se repite', () => {
    const keys = RECEIVABLES_EXPORT_CATALOG.map((column) => column.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
