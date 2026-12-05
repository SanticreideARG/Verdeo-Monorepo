import type { ThemeOption } from '../components/AppearanceMenu.js';

/**
 * El catálogo de temas, uno solo para el menú de Apariencia y para el Panel de control.
 *
 * Antes estaba repetido en la página de Apariencia y se había quedado sin Verano ni Calabaza. Para
 * agregar uno: su bloque `.dashboard-shell[data-theme='…']` en `styles.css` y una línea acá.
 */
export const THEMES: readonly ThemeOption[] = [
  { color: '#b7d96d', label: 'Natural', tone: 'claro', value: 'natural' },
  // Hoja y Lima (2026-12-05): los colores del logo, uno claro y uno oscuro.
  { color: '#4fae3a', label: 'Hoja', tone: 'claro', value: 'hoja' },
  { color: '#3b82f6', label: 'Cielo', tone: 'claro', value: 'cielo' },
  { color: '#b47834', label: 'Arena', tone: 'claro', value: 'arena' },
  { color: '#111111', label: 'Papel', tone: 'claro', value: 'papel' },
  // Fue el tema de temporada del verano 2026-27; desde el 2026-12-05 es un tema más, todo el año.
  { color: '#7cc8ef', label: 'Verano', tone: 'claro', value: 'verano' },
  { color: '#3a7d44', label: 'Bosque', tone: 'oscuro', value: 'bosque' },
  { color: '#c8f031', label: 'Lima', tone: 'oscuro', value: 'lima' },
  { color: '#a855f7', label: 'Aurora', tone: 'oscuro', value: 'aurora' },
  { color: '#6b7280', label: 'Carbón', tone: 'oscuro', value: 'carbon' },
  { color: '#d69e5c', label: 'Cacao', tone: 'oscuro', value: 'cacao' },
  { color: '#2db2ac', label: 'Marea', tone: 'oscuro', value: 'marea' },
  // Los colores de Halloween, para quien los quiera todo el año (sin adornos).
  { color: '#f97316', label: 'Calabaza', tone: 'oscuro', value: 'calabaza' },
];
