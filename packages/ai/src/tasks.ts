import { z, type ZodType } from 'zod';

import {
  NORMALIZE_ADDRESS_SYSTEM_PROMPT,
  NormalizedAddressSchema,
  type NormalizedAddress,
} from '@verdeo/geocoding';

import type { ModelCapability } from './adapters.js';
import { ASSISTANT_MODES } from './assistant-modes.js';

/**
 * AI_TASK_CATALOG.md's first three tasks wired end-to-end, chosen to exercise the whole engine
 * before scaling to the rest of the catalog: one Level 0 plain-text task (`rewrite_message`), one
 * Level 1 structured-output task (`extract_order`, the delicate path — Zod-validated), and one
 * Level 0 task fed by data this codebase already computes deterministically
 * (`kitchen_summary`, from `@verdeo/orders`'s `buildKitchenSummary` — "la IA jamás calcula las
 * cantidades fuente", it only turns already-correct numbers into readable prose).
 *
 * `outputSchema` is undefined for a plain-text task; when present, the task runner parses the
 * model's response as JSON and validates it before returning — a failure there is a structured,
 * recoverable outcome (surfaced to whoever reviews the execution), never a crash.
 */
export interface AITaskDefinition<Output = unknown> {
  defaultMaxTokens: number;
  /**
   * La instrucción con la que corre la tarea cuando nadie escribió una propia.
   *
   * Sin esto una tarea nueva no funciona hasta que alguien crea su plantilla a mano, y una
   * función que depende de un paso manual que nadie sabe que existe queda apagada. Una
   * plantilla activa, si la hay, la reemplaza.
   */
  defaultSystemPrompt?: string;
  defaultTemperature: number;
  description: string;
  displayName: string;
  key: string;
  outputSchema?: ZodType<Output>;
  requiredCapabilities: readonly ModelCapability[];
}

export const RewriteMessageInputSchema = z.object({
  style: z.enum(['mejorar', 'acortar', 'cordial', 'corregir', 'tono']),
  text: z.string().trim().min(1).max(4_000),
});
export type RewriteMessageInput = z.infer<typeof RewriteMessageInputSchema>;

export const REWRITE_MESSAGE_TASK: AITaskDefinition<string> = {
  defaultMaxTokens: 500,
  defaultTemperature: 0.5,
  description:
    'Reescribe un mensaje según un estilo pedido (mejorar, acortar, cordial, corregir, tono).',
  displayName: 'Reescribir mensaje',
  key: 'rewrite_message',
  requiredCapabilities: ['TEXT'],
};

export const ExtractedOrderCandidateSchema = z.object({
  confidence: z.number().min(0).max(1),
  dishes: z.array(z.string()),
  familyName: z.string().nullable(),
  quantityUnits: z.number().int().nullable(),
  sizeName: z.string().nullable(),
  variantName: z.string().nullable(),
});
export type ExtractedOrderCandidate = z.infer<typeof ExtractedOrderCandidateSchema>;

export const EXTRACT_ORDER_TASK: AITaskDefinition<ExtractedOrderCandidate> = {
  defaultMaxTokens: 400,
  defaultSystemPrompt: [
    'Leés el mensaje de un cliente de una vianda semanal y proponés su pedido.',
    'Devolvés SOLO un objeto JSON con estas claves: familyName, sizeName, variantName, quantityUnits, dishes, confidence.',
    '- familyName: la variedad pedida, escrita EXACTAMENTE como aparece en la lista "menu" que recibís.',
    '- sizeName: el tamaño, exactamente como aparece en la lista para esa variedad.',
    '- variantName: siempre null.',
    '- quantityUnits: cuántas unidades pide (número entero), o null si no lo dice.',
    '- dishes: los platos que elige, si es un menú para armar; si no, una lista vacía.',
    '- confidence: de 0 a 1, qué tan seguro estás de la variedad y el tamaño.',
    'Reglas: no inventes; si el mensaje no dice algo, usá null. Si pide varias variedades, devolvé la primera.',
    'No devuelvas explicaciones, solo el JSON.',
  ].join('\n'),
  defaultTemperature: 0.1,
  description:
    'Extrae del mensaje de un cliente los datos candidatos de un pedido (variedad, tamaño, cantidad, platos). Solo propone: el operador confirma.',
  displayName: 'Extraer pedido',
  key: 'extract_order',
  outputSchema: ExtractedOrderCandidateSchema,
  requiredCapabilities: ['TEXT', 'STRUCTURED_OUTPUT'],
};

export const KITCHEN_SUMMARY_TASK: AITaskDefinition<string> = {
  defaultMaxTokens: 700,
  defaultTemperature: 0.3,
  description:
    'Convierte el resumen de cocina ya calculado (cantidades deterministas) en un texto legible para el equipo. Nunca recalcula cantidades.',
  displayName: 'Resumen de cocina',
  key: 'kitchen_summary',
  requiredCapabilities: ['TEXT'],
};

export type { NormalizedAddress };

export const NORMALIZE_ADDRESS_TASK: AITaskDefinition<NormalizedAddress> = {
  defaultMaxTokens: 300,
  defaultSystemPrompt: NORMALIZE_ADDRESS_SYSTEM_PROMPT,
  defaultTemperature: 0,
  description:
    'Ordena una dirección escrita a mano (calle, número, piso, depto, barrio, ciudad) y arma la consulta limpia para el mapa. Nunca devuelve coordenadas.',
  displayName: 'Normalizar dirección',
  key: 'normalize_address',
  outputSchema: NormalizedAddressSchema,
  requiredCapabilities: ['TEXT', 'STRUCTURED_OUTPUT'],
};

/**
 * Reportes inteligentes de Estadísticas (2026-12-05). El servidor calcula los números con las mismas
 * consultas de la pantalla y los manda hechos; la tarea los redacta. Corre con el proveedor que esté
 * configurado (DeepSeek hoy), como las demás.
 */
export const STATS_REPORT_TASK: AITaskDefinition<string> = {
  defaultMaxTokens: 1_600,
  defaultSystemPrompt: [
    'Sos analista de Verdeo, un servicio de viandas semanales que reparte en varias ciudades de Argentina.',
    'Recibís estadísticas ya calculadas por el sistema, en JSON, y escribís un reporte para el equipo.',
    'Reglas:',
    '- Usá SOLO los números del JSON. No inventes cifras, no calcules totales nuevos, no estimes. Si algo no está en los datos, decí que no está.',
    '- Los montos están en pesos enteros: escribilos como $ 1.234.567.',
    '- Los porcentajes de cambio contra el período anterior ya vienen calculados ("cambioPorcentualContraAnterior"); si no vienen, no compares.',
    '- Español rioplatense, claro y directo. Sin saludos ni despedidas.',
    'Formato (markdown simple):',
    '## Resumen — dos o tres oraciones con lo más importante.',
    '## Lo que muestran los números — viñetas con "- ", cada una con su dato.',
    '## Para mirar — viñetas con lo que conviene revisar o hacer, sólo si los datos lo justifican.',
    'Podés usar **negrita** para las cifras clave. Nada de tablas ni otros encabezados.',
  ].join('\n'),
  defaultTemperature: 0.3,
  description:
    'Redacta un reporte de Estadísticas a partir de números ya calculados por el sistema (ventas, cobros, ciudades, menú). Nunca calcula ni inventa cifras.',
  displayName: 'Reporte inteligente de Estadísticas',
  key: 'stats_report',
  requiredCapabilities: ['TEXT'],
};

export const AI_TASKS: readonly AITaskDefinition[] = [
  REWRITE_MESSAGE_TASK,
  EXTRACT_ORDER_TASK,
  KITCHEN_SUMMARY_TASK,
  NORMALIZE_ADDRESS_TASK,
  STATS_REPORT_TASK,
  // Los modos del búho (BUHO_WORKBENCH_PLAN.md): tareas como las demás, con su prompt versionable.
  ...ASSISTANT_MODES.map((assistantMode) => assistantMode.task),
];

export function findTask(key: string): AITaskDefinition | undefined {
  return AI_TASKS.find((task) => task.key === key);
}
