import { sql } from 'drizzle-orm';

import { geographicZones } from '../schema/index.js';

/**
 * Cómo se nombra una zona para el equipo (2026-12-05): su nombre corto ("SUR") si tiene, si no el
 * completo ("Neuquén Sur"). Es lo que se ve en la columna Zona de Pedidos, las hojas de ruta, Por
 * cobrar y Clientes.
 *
 * No se usa para buscar en el mapa ni para reconocer la zona en una dirección escrita: ahí el
 * nombre completo dice más. Con un `leftJoin` sin zona, da null.
 */
export function zoneLabelSql() {
  return sql<
    string | null
  >`coalesce(nullif(trim(${geographicZones.shortName}), ''), ${geographicZones.displayName})`;
}
