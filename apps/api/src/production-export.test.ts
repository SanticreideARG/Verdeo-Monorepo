import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';

import {
  buildProductionExcel,
  buildProductionPrintHtml,
  buildProductionWhatsAppText,
  kitchenSheets,
  type ProductionReport,
} from './production-export.js';

const report: ProductionReport = {
  actuals: [],
  base: [
    {
      exceptions: [],
      familyName: 'Keto',
      orderCount: 8,
      quantityUnits: 12,
      variantName: '250',
    },
  ],
  custom: [
    {
      customerDisplayName: 'Lola',
      dietaryInstructions: [],
      dishSelections: ['Guiso', 'Tarta', 'Wok', 'Milanesa', 'Ensalada'],
      // Cuatro platos de Keto y uno de Anti-Age, cada uno con su posición en su menú.
      dishSources: [
        { familyName: 'Keto', slot: 1 },
        { familyName: 'Menú Anti-Age', slot: 2 },
        { familyName: 'Keto', slot: 3 },
        { familyName: 'Keto', slot: 4 },
        { familyName: 'Keto', slot: 5 },
      ],
      familyName: 'Intuitivo',
      orderPublicNumber: 'NQN-00030',
      quantityUnits: 2,
      sequence: 1,
      variantName: '400',
    },
    {
      customerDisplayName: 'Rosa',
      dietaryInstructions: [],
      dishSelections: ['Guiso', 'Tarta', 'Wok', 'Milanesa', 'Ensalada'],
      // Un pedido viejo: sus nombres estaban en dos menús y quedaron sin origen.
      dishSources: [],
      familyName: 'Intuitivo',
      orderPublicNumber: 'NQN-00031',
      quantityUnits: 1,
      sequence: 2,
      variantName: '400',
    },
  ],
  cycle: { alias: 'Semana 36', id: '00000000-0000-4000-8000-000000000001' },
  delta: null,
  dishTally: [{ dishName: 'Guiso', familyName: 'Keto', portions: 3 }],
  subtitle: 'Consolidado al momento',
  totalOrders: 10,
  totalUnits: 15,
};

describe('tags en la planilla de producción (2026-11-28)', () => {
  it('una hoja por tag, con la casilla si la pide', () => {
    const book = read(
      buildProductionExcel({
        ...report,
        tagged: [
          {
            checkColumn: true,
            name: 'Sin semillas',
            orders: [
              { customerDisplayName: 'Lola', items: 'Keto 250 × 1', orderPublicNumber: 'NQN-1' },
            ],
          },
        ],
      }),
    );
    expect(book.SheetNames).toContain('Sin semillas');
    const rows = XLSX.utils.sheet_to_json<Record<string, string>>(book.Sheets['Sin semillas']!, {
      range: 1,
    });
    expect(rows[0]).toMatchObject({ '☐': '☐', Cliente: 'Lola', Viandas: 'Keto 250 × 1' });
  });
});

describe('stock con nombre en la planilla de producción (2026-11-30)', () => {
  const conStock = {
    ...report,
    namedStock: [
      {
        customerDisplayName: 'Santi Creide',
        familyName: 'Menú Nuevo Keto',
        orderPublicNumber: 'MZA-9',
        quantityUnits: 1,
        stockLabel: 'Noviembre 4',
        variantName: '250',
      },
    ],
  };
  it('va en su hoja, en WhatsApp y en la impresión, como ya cocinado', () => {
    expect(read(buildProductionExcel(conStock)).SheetNames).toContain('Del stock con nombre');
    expect(buildProductionWhatsAppText(conStock)).toContain(
      '• 250 Santi Creide — Menú Nuevo Keto, stock Noviembre 4',
    );
    expect(buildProductionPrintHtml(conStock)).toContain('Del stock, con nombre (ya cocinado)');
  });
});

describe('stock de otras semanas (2026-12-18)', () => {
  const conAnterior: ProductionReport = {
    ...report,
    previousStock: [
      {
        cycleAlias: 'Semana 35',
        familyName: 'Menú Nuevo Keto',
        notes: null,
        operatingSiteName: 'Córdoba',
        remaining: 1,
        soldInCycle: 2,
        variantName: '400',
      },
    ],
  };
  const bloque = [
    ['YA COCINADO, DE OTRAS SEMANAS (NO SUMA)', 'VENDIDO', 'QUEDA'],
    ['NUEVO KETO 400 · Semana 35', 2, 1],
  ];

  it('va debajo del total, sin cambiarlo ni entrar en su fórmula', () => {
    const antes = read(buildProductionExcel(report));
    const despues = read(buildProductionExcel(conAnterior));
    for (const name of ['Pedido', 'Conciliado']) {
      const original = rowsOf(antes, name);
      const rows = rowsOf(despues, name);
      expect(rows.slice(0, original.length)).toEqual(original);
      expect(rows.slice(-2).map((row) => row.slice(0, 3))).toEqual(bloque);
      const column = name === 'Pedido' ? 'G' : 'B';
      const total = `${column}${String(original.length)}`;
      const formula = (book: XLSX.WorkBook) =>
        (book.Sheets[name]?.[total] as XLSX.CellObject | undefined)?.f;
      expect(formula(antes)).toMatch(/^SUM/);
      expect(formula(despues)).toBe(formula(antes));
    }
  });

  it('en el Informe del período, "Producción" es la de lunes a viernes', () => {
    const sheets = kitchenSheets(conAnterior);
    expect(sheets.map(({ name }) => name)).toEqual(['Conciliado', 'Producción']);
    const rows: unknown[][] = XLSX.utils.sheet_to_json(sheets[1]?.sheet as XLSX.WorkSheet, {
      header: 1,
    });
    expect(rows[0]?.slice(0, 6)).toEqual([
      'PEDIDO',
      'LUNES',
      'MARTES',
      'MIÉRCOLES',
      'JUEVES',
      'VIERNES',
    ]);
    expect(rows.at(-1)?.slice(0, 3)).toEqual(bloque[1]);
  });
});

function read(built: ArrayBuffer) {
  return XLSX.read(built, { cellStyles: true, type: 'array' });
}

function rowsOf(book: XLSX.WorkBook, name: string): unknown[][] {
  return XLSX.utils.sheet_to_json(book.Sheets[name] as XLSX.WorkSheet, { header: 1 });
}

describe('buildProductionExcel', () => {
  it('abre con la hoja "Pedido" en el formato del cliente', () => {
    const book = read(
      buildProductionExcel({
        ...report,
        base: [
          ...report.base,
          {
            exceptions: [],
            familyName: 'Keto',
            orderCount: 9,
            quantityUnits: 11,
            variantName: '400',
          },
          {
            exceptions: [],
            familyName: 'Menú Anti-Age',
            orderCount: 1,
            quantityUnits: 1,
            variantName: '250',
          },
        ],
        stock: [{ familyName: 'Keto', quantityUnits: 2, variantName: '250' }],
      }),
    );

    expect(book.SheetNames[0]).toBe('Pedido');
    const rows = rowsOf(book, 'Pedido');
    expect(rows[0]?.slice(0, 6)).toEqual([
      'PEDIDO',
      'LUNES',
      'MARTES',
      'MIÉRCOLES',
      'JUEVES',
      'VIERNES',
    ]);
    // 250 arriba y 400 abajo (2026-11-01). Pedidos más stock, las mismas porciones en cada plato.
    expect(rows[1]?.slice(0, 6)).toEqual(['KETO 250', 14, 14, 14, 14, 14]);
    // El Intuitivo 400 (dos unidades) se desarma: sus platos de Keto suman en KETO 400, cada uno en
    // su día, y el de Anti-Age en ANTI-AGE 400 el martes.
    expect(rows[2]?.slice(0, 6)).toEqual(['KETO 400', 13, 11, 13, 13, 13]);
    expect((rows[3] ?? []).every((cell) => cell === '')).toBe(true);
    expect(rows[4]?.slice(0, 6)).toEqual(['ANTI-AGE 250', 1, 1, 1, 1, 1]);
    expect(rows[5]?.slice(0, 6)).toEqual(['ANTI-AGE 400', 0, 2, 0, 0, 0]);
    expect(rows.some((row) => String(row[0]).startsWith('INTUITIVO'))).toBe(false);
    // El pedido viejo sin origen va aparte, con sus porciones en la última columna.
    expect(rows[7]?.[0]).toBe('SIN MENÚ DE ORIGEN 400');
    expect(rows[7]?.[6]).toBe(5);
    // El total de porciones, abajo a la derecha: 70 + 63 + 5 + 2 + 5.
    const last = rows.at(-1) as unknown[];
    expect(last[0]).toBe('TOTAL');
    expect(last.at(-1)).toBe(145);
    expect((book.Sheets.Pedido as XLSX.WorkSheet).G10 as XLSX.CellObject).toMatchObject({
      f: 'SUM(B2:G8)',
    });
  });

  it('arma el conciliado como la planilla del cliente', () => {
    const book = read(
      buildProductionExcel({
        ...report,
        base: [
          ...report.base,
          {
            exceptions: [],
            familyName: 'Keto',
            orderCount: 5,
            quantityUnits: 5,
            variantName: '400',
          },
          {
            exceptions: [],
            familyName: 'Real',
            orderCount: 3,
            quantityUnits: 3,
            variantName: '250',
          },
        ],
        // El orden en que se cargó el menú ya no manda.
        familyOrder: ['Real', 'Keto'],
        stock: [{ familyName: 'Keto', quantityUnits: 2, variantName: '400' }],
      }),
    );

    expect(book.SheetNames[1]).toBe('Conciliado');
    expect(rowsOf(book, 'Conciliado')).toEqual([
      // La jerarquía de productos (PRODUCT_ORDER.md): Keto antes que Real, aunque el menú diga otra
      // cosa. 250 antes que 400, y el stock suma: 5 pedidos + 2 de stock.
      ['KETO 250', 12],
      ['KETO 400', 7],
      ['', ''],
      ['REAL 250', 3],
      ['', ''],
      // Los Intuitivos, uno por pedido, con el nombre de quien lo pidió y el tamaño.
      ['Lola 400', 2],
      ['Rosa 400', 1],
      ['', ''],
      ['TOTAL', 25],
    ]);
    const total = (book.Sheets.Conciliado as XLSX.WorkSheet).B9 as XLSX.CellObject;
    expect(total.f).toBe('SUM(B1:B8)');
  });

  it('la hoja "Pedido" lleva los colores del cliente', () => {
    const sheet = read(buildProductionExcel(report)).Sheets.Pedido as XLSX.WorkSheet;
    const fill = (address: string) =>
      ((sheet[address] as XLSX.CellObject).s as { fgColor?: { rgb?: string } } | undefined)?.fgColor
        ?.rgb;

    // Encabezado gris oscuro, la última columna del encabezado en negro y los menús en gris claro.
    expect(fill('A1')).toBe('808080');
    expect(fill('G1')).toBe('000000');
    expect(fill('A2')).toBe('F2F2F2');
  });

  it('pone la semana en el título de cada hoja', () => {
    const book = read(buildProductionExcel(report));

    // Abierta tres días después, "Producción base" sola no dice de qué semana es, y el nombre del
    // archivo se pierde apenas alguien la reenvía.
    // Salvo "Pedido", que copia el formato del cliente tal cual: arranca con su encabezado.
    // Tampoco "Conciliado", que copia la planilla del cliente.
    for (const name of book.SheetNames.filter(
      (sheet) => !['Pedido', 'Conciliado'].includes(sheet),
    )) {
      expect(rowsOf(book, name)[0]?.[0]).toBe('Producción — Semana 36 · Consolidado al momento');
    }
  });

  it('separa unidades de pedidos en la hoja base', () => {
    const book = read(buildProductionExcel(report));
    const rows = rowsOf(book, 'Producción base');

    // Antes decía "Unidades planificadas" sobre lo que en realidad es la demanda, y las columnas
    // salían en orden alfabético: Delta primero, Familia cuarta.
    expect(rows[1]).toEqual([
      'Familia',
      'Tamaño',
      'Unidades',
      'Pedidos',
      'Producción real',
      'Delta',
      'Excepciones',
    ]);
    expect(rows[2]?.slice(0, 4)).toEqual(['Keto', '250', 12, 8]);
  });

  it('lleva las cuatro hojas y les da ancho de columna', () => {
    const book = read(buildProductionExcel(report));

    expect(book.SheetNames).toEqual([
      'Pedido',
      'Conciliado',
      'Producción base',
      'Platos a preparar',
      'Intuitivos',
    ]);
    // Los anchos sí llegan al archivo; la negrita y los paneles fijos no los escribe esta versión.
    expect(book.Sheets['Producción base']?.['!cols']).toHaveLength(7);
  });

  it('omite las hojas que no tienen nada que mostrar', () => {
    const book = read(buildProductionExcel({ ...report, custom: [], dishTally: [] }));

    expect(book.SheetNames).toEqual(['Pedido', 'Conciliado', 'Producción base']);
  });

  it('suma las columnas numéricas al pie de cada hoja', () => {
    const book = read(buildProductionExcel(report));
    const rows = rowsOf(book, 'Producción base');

    // Un renglón en blanco separa la tabla del total, así que el total es la última fila.
    const total = rows.at(-1);
    expect(total?.[0]).toBe('Total');
    expect(total?.[2]).toBe(12);
    expect(total?.[3]).toBe(8);
  });

  /*
   * `SUBTOTAL(109, …)` y no `SUM`: 109 suma ignorando lo que el filtro esconde, así que filtrar por
   * una familia deja el total de esa familia. Con `SUM`, el número de abajo contradiría lo que se
   * está mirando arriba.
   */
  it('escribe el total como fórmula que respeta el autofiltro', () => {
    const book = read(buildProductionExcel(report));
    const sheet = book.Sheets['Producción base'] as XLSX.WorkSheet;

    const celda = Object.entries(sheet).find(
      ([reference, cell]) =>
        !reference.startsWith('!') && (cell as XLSX.CellObject).f !== undefined,
    );
    expect((celda?.[1] as XLSX.CellObject | undefined)?.f).toMatch(/^SUBTOTAL\(109,/);
  });

  /*
   * Con la fórmula va el valor ya calculado. Excel y Sheets recalculan al abrir, pero un lector que
   * sólo parsea el archivo no evalúa nada: sin el valor cacheado vería la celda vacía, y esta
   * planilla se reenvía y se abre con cualquier cosa.
   */
  it('deja el total también como número, para quien no recalcula', () => {
    const book = read(buildProductionExcel(report));
    const rows = rowsOf(book, 'Platos a preparar');

    expect(rows.at(-1)).toEqual(['Total', undefined, 3]);
  });

  it('no suma columnas que no son cantidades', () => {
    const book = read(buildProductionExcel(report));
    const rows = rowsOf(book, 'Intuitivos');

    const total = rows.at(-1);
    // El "#" es el número de renglón: sumarlo daría 3, un número sin significado.
    expect(total?.[0]).toBe('Total');
    expect(total?.[3]).toBe(3);
    expect(total?.[1]).toBeUndefined();
  });
});
