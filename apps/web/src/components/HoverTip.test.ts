import { describe, expect, it } from 'vitest';

import { hoverTipsEnabled, setHoverTipsEnabled, tipFor } from './HoverTip.js';

describe('consejos al pasar el mouse (2026-12-05)', () => {
  it('toma el consejo más cercano: el de adentro gana', () => {
    document.body.innerHTML = `
      <section data-tip="La sección">
        <div data-tip="El bloque"><span id="adentro">x</span></div>
        <p id="suelto">y</p>
        <i id="vacio" data-tip="  "></i>
      </section>`;
    expect(tipFor(document.getElementById('adentro'))?.text).toBe('El bloque');
    expect(tipFor(document.getElementById('suelto'))?.text).toBe('La sección');
    expect(tipFor(null)).toBeNull();
    document.body.innerHTML = '<p id="nada">z</p>';
    expect(tipFor(document.getElementById('nada'))).toBeNull();
  });

  it('se apagan y se prenden, y se recuerda', () => {
    setHoverTipsEnabled(false);
    expect(hoverTipsEnabled()).toBe(false);
    setHoverTipsEnabled(true);
    expect(hoverTipsEnabled()).toBe(true);
  });
});
