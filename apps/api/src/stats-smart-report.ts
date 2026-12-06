/**
 * Reportes inteligentes de Estadísticas (2026-12-05).
 *
 * El servidor calcula todo con las mismas consultas de la pantalla (indicadores, demanda, análisis
 * contable) y le pasa a la IA los números ya hechos, en pesos y redondeados. La IA sólo los ordena
 * y los cuenta: "la IA jamás calcula las cantidades fuente". Si hay un rango cerrado, también va el
 * período anterior del mismo largo, para que pueda decir qué subió y qué bajó sin hacer cuentas.
 */

export const STATS_REPORT_FOCUSES = ['general', 'ventas', 'cobros', 'ciudades', 'menu'] as const;
export type StatsReportFocus = (typeof STATS_REPORT_FOCUSES)[number];

const FOCUS_INSTRUCTIONS: Record<StatsReportFocus, string> = {
  ciudades:
    'Compará las ciudades entre sí: cuánto vende cada una, ticket promedio, clientes, cobrado y por cobrar. Señalá la que más creció o cayó si hay período anterior.',
  cobros:
    'Concentrate en la plata: neto vendido, cobrado, por cobrar (cuánto y en qué períodos o ciudades), medios de pago, efectivo frente a transferencia, y cancelados.',
  general:
    'Un panorama general: ventas, pedidos, clientes, ticket, cobros, lo más pedido y las diferencias contra el período anterior si las hay.',
  menu: 'Concentrate en la demanda: variedades y tamaños más y menos pedidos, su participación en las unidades, y qué cambió contra el período anterior si lo hay.',
  ventas:
    'Concentrate en las ventas: pedidos, neto vendido, ticket promedio, clientes nuevos y recurrentes, y su evolución por período.',
};

interface Global {
  averageOrderValueMinor: number;
  currency: string;
  customerCount: number;
  orderCount: number;
  ordersPerCustomer: number;
  revenueMinor: number;
  statusBreakdown: { count: number; status: string }[];
}

export interface StatsReportOverview {
  byCycle: { cycleAlias: string; orderCount: number; revenueMinor: number }[];
  bySize: { revenueMinor: number; sizeName: string; units: number }[];
  byVariety: { familyName: string; revenueMinor: number; units: number }[];
  byZone: { operatingSiteName: string; orderCount: number; revenueMinor: number }[];
  global: Global;
}

export interface StatsReportPeriods {
  deliveryDays: {
    cashMinor: number;
    deliveryDate: string;
    operatingSiteName: string;
    orderCount: number;
    transferPaidMinor: number;
    transferPendingMinor: number;
  }[];
  rows: {
    cancelledCount: number;
    cancelledMinor: number;
    customerCount: number;
    cycleAlias: string;
    discountMinor: number;
    grossMinor: number;
    methods: { isCash: boolean; method: string; paidMinor: number; totalMinor: number }[];
    netMinor: number;
    newCustomerCount: number;
    operatingSiteName: string;
    orderCount: number;
    paidMinor: number;
    pendingMinor: number;
    units: number;
  }[];
}

/** Pesos enteros: los centavos no cambian ninguna conclusión y le ahorran cuentas a la IA. */
const pesos = (minor: number) => Math.round(minor / 100);
const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;

/** El período anterior del mismo largo: del 8 al 14 se compara con el 1 al 7. */
export function precedingWindow(from: string, to: string): { from: string; to: string } {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const start = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  const spanDays = Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
  const previousEnd = new Date(start.getTime() - DAY_MS);
  const previousStart = new Date(previousEnd.getTime() - (spanDays - 1) * DAY_MS);
  return {
    from: previousStart.toISOString().slice(0, 10),
    to: previousEnd.toISOString().slice(0, 10),
  };
}

function summary(overview: StatsReportOverview) {
  const units = overview.byVariety.reduce((sum, row) => sum + row.units, 0);
  return {
    clientes: overview.global.customerCount,
    pedidos: overview.global.orderCount,
    pedidosPorCliente: Math.round(overview.global.ordersPerCustomer * 100) / 100,
    ticketPromedio: pesos(overview.global.averageOrderValueMinor),
    unidades: units,
    vendido: pesos(overview.global.revenueMinor),
  };
}

/** Cambio porcentual entre dos números, o null si no hay base. */
function change(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/**
 * Los datos que lee la IA, en JSON. Todo lo que dice el reporte tiene que salir de acá.
 */
export function buildStatsReportData(input: {
  filters: { from?: string | undefined; siteName: string | null; to?: string | undefined };
  overview: StatsReportOverview;
  periods: StatsReportPeriods;
  previous: { from: string; overview: StatsReportOverview; to: string } | null;
}) {
  const { overview, periods, previous } = input;
  const current = summary(overview);
  const units = current.unidades;
  const totals = periods.rows.reduce(
    (sum, row) => ({
      cancelados: sum.cancelados + row.cancelledCount,
      canceladosMonto: sum.canceladosMonto + pesos(row.cancelledMinor),
      clientesNuevos: sum.clientesNuevos + row.newCustomerCount,
      cobrado: sum.cobrado + pesos(row.paidMinor),
      descuentos: sum.descuentos + pesos(row.discountMinor),
      netoVendido: sum.netoVendido + pesos(row.netMinor),
      porCobrar: sum.porCobrar + pesos(row.pendingMinor),
    }),
    {
      cancelados: 0,
      canceladosMonto: 0,
      clientesNuevos: 0,
      cobrado: 0,
      descuentos: 0,
      netoVendido: 0,
      porCobrar: 0,
    },
  );
  const methods = new Map<string, { cobrado: number; efectivo: boolean; vendido: number }>();
  for (const row of periods.rows)
    for (const method of row.methods) {
      const entry = methods.get(method.method) ?? {
        cobrado: 0,
        efectivo: method.isCash,
        vendido: 0,
      };
      entry.cobrado += pesos(method.paidMinor);
      entry.vendido += pesos(method.totalMinor);
      methods.set(method.method, entry);
    }

  return {
    alcance: {
      ciudad: input.filters.siteName ?? 'Todas las ciudades',
      desde: input.filters.from ?? 'el inicio del historial',
      hasta: input.filters.to ?? 'hoy',
      moneda: overview.global.currency,
      nota: 'Montos en pesos enteros. Sin cancelados ni pedidos de stock en lo vendido.',
    },
    resumen: {
      ...current,
      ...totals,
      porcentajeCobrado: percent(totals.cobrado, totals.netoVendido),
    },
    ...(previous
      ? {
          periodoAnterior: {
            desde: previous.from,
            hasta: previous.to,
            ...summary(previous.overview),
          },
          cambioPorcentualContraAnterior: (() => {
            const before = summary(previous.overview);
            return {
              clientes: change(current.clientes, before.clientes),
              pedidos: change(current.pedidos, before.pedidos),
              ticketPromedio: change(current.ticketPromedio, before.ticketPromedio),
              unidades: change(current.unidades, before.unidades),
              vendido: change(current.vendido, before.vendido),
            };
          })(),
        }
      : {}),
    porCiudad: overview.byZone.map((row) => ({
      ciudad: row.operatingSiteName,
      pedidos: row.orderCount,
      vendido: pesos(row.revenueMinor),
    })),
    porPeriodoYCiudad: periods.rows.map((row) => ({
      canceladosCantidad: row.cancelledCount,
      ciudad: row.operatingSiteName,
      clientes: row.customerCount,
      clientesNuevos: row.newCustomerCount,
      cobrado: pesos(row.paidMinor),
      netoVendido: pesos(row.netMinor),
      pedidos: row.orderCount,
      periodo: row.cycleAlias,
      porCobrar: pesos(row.pendingMinor),
      unidades: row.units,
    })),
    variedades: overview.byVariety.map((row) => ({
      participacionUnidades: percent(row.units, units),
      unidades: row.units,
      variedad: row.familyName,
      vendido: pesos(row.revenueMinor),
    })),
    tamaños: overview.bySize.map((row) => ({
      participacionUnidades: percent(row.units, units),
      tamaño: row.sizeName,
      unidades: row.units,
    })),
    mediosDePago: [...methods.entries()].map(([method, entry]) => ({
      cobrado: entry.cobrado,
      efectivo: entry.efectivo,
      medio: method,
      porCobrar: entry.vendido - entry.cobrado,
      vendido: entry.vendido,
    })),
    // Los últimos días de reparto: lo más reciente es lo que más se pregunta.
    ultimosRepartos: periods.deliveryDays.slice(-14).map((day) => ({
      ciudad: day.operatingSiteName,
      dia: day.deliveryDate,
      efectivo: pesos(day.cashMinor),
      pedidos: day.orderCount,
      transferenciaCobrada: pesos(day.transferPaidMinor),
      transferenciaPendiente: pesos(day.transferPendingMinor),
    })),
  };
}

/** Lo que recibe la IA: qué mirar, la pregunta (si hay) y los datos. */
export function buildStatsReportPrompt(input: {
  data: ReturnType<typeof buildStatsReportData>;
  focus: StatsReportFocus;
  question?: string | undefined;
}): string {
  return [
    `Enfoque: ${FOCUS_INSTRUCTIONS[input.focus]}`,
    input.question?.trim() ? `Pregunta de quien pide el reporte: ${input.question.trim()}` : '',
    'Datos (JSON):',
    JSON.stringify(input.data),
  ]
    .filter(Boolean)
    .join('\n\n');
}
