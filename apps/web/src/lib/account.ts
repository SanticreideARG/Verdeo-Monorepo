/**
 * Textos de "Mi perfil" (2026-12-05): cuánto hace que alguien está en Verdeo y cómo puede entrar.
 */

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** "marzo de 2026", en hora de Argentina. */
export function joinedLabel(iso: string): string {
  const [year, month] = new Intl.DateTimeFormat('en-CA', {
    month: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
  })
    .format(new Date(iso))
    .split('-')
    .map(Number);
  return `${MONTHS[(month ?? 1) - 1] ?? ''} de ${String(year)}`;
}

/** Días enteros entre dos momentos. */
export function daysBetween(fromIso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(fromIso).getTime()) / 86_400_000));
}

/** "hoy", "hace 12 días", "hace 9 meses", "hace 1 año y 2 meses". */
export function timeSince(fromIso: string, now: Date): string {
  const days = daysBetween(fromIso, now);
  if (days === 0) return 'hoy';
  if (days < 31) return days === 1 ? 'hace 1 día' : `hace ${String(days)} días`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return months === 1 ? 'hace 1 mes' : `hace ${String(months)} meses`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yearText = years === 1 ? '1 año' : `${String(years)} años`;
  if (rest === 0) return `hace ${yearText}`;
  return `hace ${yearText} y ${rest === 1 ? '1 mes' : `${String(rest)} meses`}`;
}

const SIGN_IN_LABELS: Record<string, string> = {
  password: 'Email y contraseña',
  supabase: 'Cuenta de Google',
};

/** Las formas de entrar que existen, en orden, y si esta cuenta tiene cada una. */
export function signInOptions(methods: readonly string[]): { label: string; linked: boolean }[] {
  const known = Object.entries(SIGN_IN_LABELS).map(([key, label]) => ({
    label,
    linked: methods.includes(key),
  }));
  const others = methods
    .filter((method) => !(method in SIGN_IN_LABELS))
    .map((method) => ({ label: method, linked: true }));
  return [...known, ...others];
}
