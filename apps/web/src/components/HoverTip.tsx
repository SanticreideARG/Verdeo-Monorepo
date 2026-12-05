import { useEffect, useState } from 'react';

/**
 * Consejos al pasar el mouse (2026-12-05).
 *
 * Un elemento con `data-tip="…"` dice, al pasarle el mouse por encima un momento, de qué se trata,
 * en un globo chico al lado del búho. Aparece y desaparece rápido, y sólo en escritorio (con mouse):
 * en una pantalla táctil no hay "pasar por encima". Se apaga desde la ayuda del búho.
 *
 * Mientras están prendidos, el `<html>` lleva la clase `hover-tips`: las aclaraciones fijas que
 * repiten un consejo (`data-tip-inline`) se esconden en escritorio, porque ya las dice el globo.
 */
const STORAGE_KEY = 'verdeo-consejos';
const CHANGED = 'verdeo:consejos-cambio';
const SHOW_DELAY_MS = 350;
const HIDE_DELAY_MS = 120;

export function hoverTipsEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setHoverTipsEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Sin almacenamiento vale hasta recargar.
  }
  window.dispatchEvent(new CustomEvent<boolean>(CHANGED, { detail: on }));
}

/** Prendidos o no, y al día si se cambia desde otro lado (la ayuda del búho). */
export function useHoverTipsEnabled(): boolean {
  const [enabled, setEnabled] = useState(hoverTipsEnabled);
  useEffect(() => {
    const changed = (event: Event) => setEnabled((event as CustomEvent<boolean>).detail);
    window.addEventListener(CHANGED, changed);
    return () => window.removeEventListener(CHANGED, changed);
  }, []);
  return enabled;
}

function canHover(): boolean {
  return window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
}

/** El texto del consejo más cercano al elemento: el de adentro gana. */
export function tipFor(target: EventTarget | null): { element: Element; text: string } | null {
  if (!(target instanceof Element)) return null;
  const element = target.closest('[data-tip]');
  const text = element?.getAttribute('data-tip')?.trim();
  return element && text ? { element, text } : null;
}

export function HoverTip() {
  const enabled = useHoverTipsEnabled();
  const [tip, setTip] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('hover-tips', enabled && canHover());
    if (!enabled || !canHover()) {
      setTip(null);
      return () => root.classList.remove('hover-tips');
    }
    let showTimer: number | undefined;
    let hideTimer: number | undefined;
    let current: Element | null = null;

    const over = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const found = tipFor(event.target);
      if (!found) return;
      window.clearTimeout(hideTimer);
      if (found.element === current) return;
      current = found.element;
      window.clearTimeout(showTimer);
      showTimer = window.setTimeout(() => setTip(found.text), SHOW_DELAY_MS);
    };
    const out = (event: PointerEvent) => {
      if (!current) return;
      // Sigue adentro del mismo elemento (pasó a un hijo): no se va.
      if (event.relatedTarget instanceof Node && current.contains(event.relatedTarget)) return;
      current = null;
      window.clearTimeout(showTimer);
      hideTimer = window.setTimeout(() => setTip(null), HIDE_DELAY_MS);
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerout', out);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerout', out);
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
      root.classList.remove('hover-tips');
    };
  }, [enabled]);

  return (
    // Para la vista: el mismo texto sigue en la pantalla para los lectores (ver `data-tip-inline`).
    <div aria-hidden="true" className={`hover-tip${tip ? ' is-visible' : ''}`}>
      {tip ?? ''}
    </div>
  );
}
