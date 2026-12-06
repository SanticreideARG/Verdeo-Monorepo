import { describe, expect, it } from 'vitest';

import {
  buildStatsReportData,
  buildStatsReportPrompt,
  precedingWindow,
  type StatsReportOverview,
  type StatsReportPeriods,
} from './stats-smart-report.js';

function overview(revenueMinor: number, orderCount: number): StatsReportOverview {
  return {
    byCycle: [],
    bySize: [{ revenueMinor, sizeName: '400', units: 30 }],
    byVariety: [
      { familyName: 'Keto', revenueMinor: revenueMinor / 2, units: 20 },
      { familyName: 'Veggie', revenueMinor: revenueMinor / 2, units: 10 },
    ],
    byZone: [{ operatingSiteName: 'Neuquén', orderCount, revenueMinor }],
    global: {
      averageOrderValueMinor: Math.round(revenueMinor / orderCount),
      currency: 'ARS',
      customerCount: 8,
      orderCount,
      ordersPerCustomer: orderCount / 8,
      revenueMinor,
      statusBreakdown: [],
    },
  };
}

const periods: StatsReportPeriods = {
  deliveryDays: [
    {
      cashMinor: 2_000_000,
      deliveryDate: '2026-12-02',
      operatingSiteName: 'Neuquén',
      orderCount: 10,
      transferPaidMinor: 5_000_000,
      transferPendingMinor: 1_000_000,
    },
  ],
  rows: [
    {
      cancelledCount: 1,
      cancelledMinor: 850_000,
      customerCount: 8,
      cycleAlias: 'Diciembre 1',
      discountMinor: 0,
      grossMinor: 8_000_000,
      methods: [
        { isCash: false, method: 'Transferencia', paidMinor: 5_000_000, totalMinor: 6_000_000 },
        { isCash: true, method: 'Efectivo', paidMinor: 2_000_000, totalMinor: 2_000_000 },
      ],
      netMinor: 8_000_000,
      newCustomerCount: 2,
      operatingSiteName: 'Neuquén',
      orderCount: 10,
      paidMinor: 7_000_000,
      pendingMinor: 1_000_000,
      units: 30,
    },
  ],
};

describe('Reportes inteligentes (2026-12-05)', () => {
  it('compara contra el período anterior del mismo largo', () => {
    expect(precedingWindow('2026-12-08', '2026-12-14')).toEqual({
      from: '2026-12-01',
      to: '2026-12-07',
    });
  });

  it('le pasa a la IA los números ya calculados, en pesos', () => {
    const data = buildStatsReportData({
      filters: { from: '2026-12-01', siteName: 'Neuquén', to: '2026-12-07' },
      overview: overview(8_000_000, 10),
      periods,
      previous: { from: '2026-11-24', overview: overview(4_000_000, 8), to: '2026-11-30' },
    });

    expect(data.alcance.ciudad).toBe('Neuquén');
    expect(data.resumen).toMatchObject({
      cobrado: 70_000,
      netoVendido: 80_000,
      pedidos: 10,
      porCobrar: 10_000,
      porcentajeCobrado: 87.5,
      vendido: 80_000,
    });
    expect(data.cambioPorcentualContraAnterior).toMatchObject({ pedidos: 25, vendido: 100 });
    expect(data.variedades[0]).toEqual({
      participacionUnidades: 66.7,
      unidades: 20,
      variedad: 'Keto',
      vendido: 40_000,
    });
    expect(data.mediosDePago).toContainEqual({
      cobrado: 50_000,
      efectivo: false,
      medio: 'Transferencia',
      porCobrar: 10_000,
      vendido: 60_000,
    });
  });

  it('sin rango cerrado no inventa un período anterior', () => {
    const data = buildStatsReportData({
      filters: { siteName: null },
      overview: overview(8_000_000, 10),
      periods,
      previous: null,
    });
    expect(data.alcance).toMatchObject({ ciudad: 'Todas las ciudades', hasta: 'hoy' });
    expect('periodoAnterior' in data).toBe(false);
  });

  it('arma el pedido con el enfoque, la pregunta y los datos', () => {
    const data = buildStatsReportData({
      filters: { siteName: null },
      overview: overview(8_000_000, 10),
      periods,
      previous: null,
    });
    const prompt = buildStatsReportPrompt({ data, focus: 'cobros', question: '¿Quién debe más?' });
    expect(prompt).toContain('Concentrate en la plata');
    expect(prompt).toContain('¿Quién debe más?');
    expect(prompt).toContain('"netoVendido":80000');
  });
});
