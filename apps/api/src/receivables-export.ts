import * as XLSX from 'xlsx';

/**
 * Por cobrar → Excel (2026-12-16): un renglón por pedido, con las columnas que elige quien exporta.
 *
 * El catálogo vive acá y la pantalla lo pide, como en la exportación de clientes: no se puede
 * ofrecer una columna que el archivo no sabe escribir.
 */
interface ExportOrder {
  addressLine1: string;
  addressLine2: string | null;
  createdAt: Date | string;
  cycleAlias: string;
  cycleId: string;
  deliveryDate: string;
  deliveryTimeSlot: string | null;
  items: string;
  notes: string | null;
  orderTotalMinor: number;
  paymentExpectation: string;
  publicNumber: string;
  siteName: string;
  source: string;
  status: string;
  totalMinor: number;
  units: number;
  zoneName: string | null;
}

export interface ExportReceivable {
  customer: {
    displayName: string;
    email?: string | null;
    phone: string | null;
    whatsapp: string | null;
  };
  orders: readonly ExportOrder[];
}

interface Row extends ExportOrder {
  customer: ExportReceivable['customer'];
}

interface Column {
  group: 'Cliente' | 'Cobro' | 'Entrega' | 'Pedido';
  key: string;
  label: string;
  value: (row: Row) => number | string | null;
}

const STATUS_LABELS: Record<string, string> = {
  CONFIRMED: 'Confirmado',
  DELIVERED: 'Entregado',
  READY: 'Listo',
};

const SOURCE_LABELS: Record<string, string> = {
  email: 'Email',
  facebook: 'Facebook',
  instagram: 'Instagram',
  manual: 'Manual',
  opportunity_sale: 'Del stock',
  phone: 'Teléfono',
  referral: 'Recomendación',
  spreadsheet_import: 'Planilla',
  web: 'Sitio web',
  whatsapp: 'WhatsApp',
};

/** "22/11/2026". La fecha de entrega es un día; la de carga, un momento: va en hora argentina. */
function day(value: Date | string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
    return value.split('-').reverse().join('/');
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
  }).format(new Date(value));
}

const COLUMNS: readonly Column[] = [
  {
    group: 'Cliente',
    key: 'customer',
    label: 'Cliente',
    value: (row) => row.customer.displayName,
  },
  { group: 'Cliente', key: 'phone', label: 'Teléfono', value: (row) => row.customer.phone },
  { group: 'Cliente', key: 'whatsapp', label: 'WhatsApp', value: (row) => row.customer.whatsapp },
  { group: 'Cliente', key: 'email', label: 'Email', value: (row) => row.customer.email ?? null },
  { group: 'Pedido', key: 'number', label: 'Pedido', value: (row) => row.publicNumber },
  { group: 'Pedido', key: 'period', label: 'Período', value: (row) => row.cycleAlias },
  {
    group: 'Pedido',
    key: 'status',
    label: 'Estado',
    value: (row) => STATUS_LABELS[row.status] ?? row.status,
  },
  { group: 'Pedido', key: 'items', label: 'Qué pidió', value: (row) => row.items },
  { group: 'Pedido', key: 'units', label: 'Viandas', value: (row) => row.units },
  { group: 'Pedido', key: 'notes', label: 'Nota', value: (row) => row.notes },
  {
    group: 'Pedido',
    key: 'source',
    label: 'Origen',
    value: (row) => SOURCE_LABELS[row.source] ?? row.source,
  },
  { group: 'Pedido', key: 'createdAt', label: 'Cargado', value: (row) => day(row.createdAt) },
  {
    group: 'Entrega',
    key: 'deliveryDate',
    label: 'Entrega',
    value: (row) => day(row.deliveryDate),
  },
  { group: 'Entrega', key: 'timeSlot', label: 'Franja', value: (row) => row.deliveryTimeSlot },
  { group: 'Entrega', key: 'site', label: 'Ciudad', value: (row) => row.siteName },
  { group: 'Entrega', key: 'zone', label: 'Zona', value: (row) => row.zoneName },
  { group: 'Entrega', key: 'address', label: 'Dirección', value: (row) => row.addressLine1 },
  {
    group: 'Entrega',
    key: 'addressLine2',
    label: 'Detalle de la dirección',
    value: (row) => row.addressLine2,
  },
  {
    group: 'Cobro',
    key: 'payment',
    label: 'Medio de pago',
    value: (row) => row.paymentExpectation,
  },
  // En pesos y como número, para poder sumar.
  { group: 'Cobro', key: 'total', label: 'Total', value: (row) => row.orderTotalMinor / 100 },
  { group: 'Cobro', key: 'owed', label: 'Falta cobrar', value: (row) => row.totalMinor / 100 },
];

export const RECEIVABLES_EXPORT_CATALOG = COLUMNS.map(({ group, key, label }) => ({
  group,
  key,
  label,
}));

export const DEFAULT_RECEIVABLES_EXPORT_COLUMNS = [
  'customer',
  'whatsapp',
  'number',
  'period',
  'status',
  'items',
  'deliveryDate',
  'site',
  'payment',
  'owed',
];

export interface ReceivablesExportFilters {
  cycleId?: string | undefined;
  delivery?: 'delivered' | 'pending' | undefined;
  sort?: 'amount' | 'date' | undefined;
}

/** Los mismos filtros y el mismo orden que la pantalla: sale lo que se está mirando. */
export function receivableExportRows(
  items: readonly ExportReceivable[],
  filters: ReceivablesExportFilters,
): Row[] {
  const kept = items
    .map((item) => {
      const orders = item.orders.filter(
        (order) =>
          (!filters.cycleId || order.cycleId === filters.cycleId) &&
          (!filters.delivery ||
            (order.status === 'DELIVERED') === (filters.delivery === 'delivered')),
      );
      return {
        customer: item.customer,
        oldest: orders[0]?.deliveryDate ?? '',
        orders,
        owed: orders.reduce((sum, order) => sum + order.totalMinor, 0),
      };
    })
    .filter((item) => item.orders.length > 0)
    .sort((left, right) =>
      filters.sort === 'date' ? left.oldest.localeCompare(right.oldest) : right.owed - left.owed,
    );
  return kept.flatMap((item) =>
    item.orders.map((order) => ({ ...order, customer: item.customer })),
  );
}

export function buildReceivablesExcel(
  rows: readonly Row[],
  columnKeys: readonly string[],
): ArrayBuffer {
  const known = COLUMNS.filter((column) => columnKeys.includes(column.key));
  const columns =
    known.length > 0
      ? known
      : COLUMNS.filter((column) => DEFAULT_RECEIVABLES_EXPORT_COLUMNS.includes(column.key));
  const cells = rows.map((row) => columns.map((column) => column.value(row) ?? ''));
  const sheet = XLSX.utils.aoa_to_sheet([columns.map((column) => column.label), ...cells]);
  // Del ancho de lo que llevan, con un tope: "Qué pidió" y las notas pueden ser largas.
  sheet['!cols'] = columns.map((column, index) => ({
    wch: Math.min(
      50,
      Math.max(column.label.length, ...cells.map((row) => String(row[index]).length)) + 2,
    ),
  }));
  sheet['!autofilter'] = {
    ref: `A1:${XLSX.utils.encode_col(columns.length - 1)}${String(cells.length + 1)}`,
  };
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Por cobrar');
  return XLSX.write(book, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}
