import { apiRequest } from './api.js';

/**
 * "No volver a mostrar" en la alerta de pedidos repetidos (2026-12-03).
 *
 * Esconde la alerta de ese grupo de pedidos y de ningún otro: la clave sale de los pedidos que lo
 * forman. Si al grupo se le suma otro pedido igual, es otro grupo y la alerta vuelve; un cliente
 * nuevo con pedidos repetidos avisa como siempre.
 *
 * Se guarda como una tarjeta del feed escondida (por persona, en el servidor, sin migración) y
 * también en el navegador, para quien no tiene el feed.
 */
const STORAGE_KEY = 'verdeo-repetidos-ocultos';
const FOREVER_DAYS = 3650;

/** La clave de un grupo: un resumen corto de sus pedidos, sin importar el orden. */
export function duplicateGroupKey(orderIds: readonly string[]): string {
  const text = [...orderIds].sort().join('|');
  // FNV-1a de 32 bits, dos veces con semillas distintas: corto y estable, cabe en la clave.
  const hash = (seed: number) => {
    let value = seed;
    for (let index = 0; index < text.length; index += 1) {
      value ^= text.charCodeAt(index);
      value = Math.imul(value, 0x01000193) >>> 0;
    }
    return value.toString(36);
  };
  return `repetido:${hash(0x811c9dc5)}${hash(0x2f6b1e3d)}`;
}

function storedKeys(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((key): key is string => typeof key === 'string')
      : [];
  } catch {
    return [];
  }
}

/** Las alertas de repetidos escondidas: las del navegador y las del servidor. */
export async function hiddenDuplicateKeys(): Promise<Set<string>> {
  const keys = new Set(storedKeys());
  const response = await apiRequest('/api/v1/feed/cards/hidden', { notify: false }).catch(
    () => null,
  );
  if (response?.ok) {
    const body = (await response.json().catch(() => null)) as { keys?: string[] } | null;
    for (const key of body?.keys ?? []) if (key.startsWith('repetido:')) keys.add(key);
  }
  return keys;
}

export async function hideDuplicateGroup(key: string): Promise<void> {
  try {
    const keys = storedKeys();
    if (!keys.includes(key)) {
      // Las últimas 200 alcanzan: un grupo viejo ya no vuelve a aparecer.
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...keys, key].slice(-200)));
    }
  } catch {
    // Sin almacenamiento, queda el servidor.
  }
  const until = new Date(Date.now() + FOREVER_DAYS * 86_400_000);
  await apiRequest('/api/v1/feed/cards', {
    body: JSON.stringify({ cardKey: key, hiddenUntil: until.toISOString() }),
    method: 'PUT',
    notify: false,
  }).catch(() => undefined);
}
