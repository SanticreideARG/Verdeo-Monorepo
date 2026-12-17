import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  LABELS_PER_SHEET,
  NO_CALIBRATION,
  PRODUCTION_PAPER,
  normalizeCalibration,
  productionSheetCount,
  renderCalibrationSheet,
  renderProductionSheets,
  type LabelData,
  type PrintCalibration,
  type ProductionLabel,
} from '@verdeo/labels';

import { DashboardShell } from '../components/DashboardShell.js';
import { DashboardFailed, DashboardLoading } from '../components/DashboardStatus.js';
import { PeriodPicker } from '../components/PeriodPicker.js';
import { RunFilter } from '../components/RunFilter.js';
import { apiRequest, storedOperatingSiteId } from '../lib/api.js';
import { downloadLabelsPdf } from '../lib/labelsPdf.js';
import { todayInOperation, formatDateTimeNumeric } from '../lib/dates.js';
import { errorMessage, type WeeklyMenu } from '../lib/operations.js';
import { currentPeriod, periodsFromMenus, type Period } from '../lib/periods.js';
import {
  chooseWorkingPeriod,
  startingPeriod,
  useReturnToCurrentPeriod,
} from '../lib/workingPeriod.js';
import {
  adjustGroup,
  FILLER_SIZES,
  type FillerSize,
  fillerLabels,
  looseLabels,
  menuGroups,
  plateGroups,
  type KitchenLabelRow,
  type LabelGroup,
} from '../lib/productionLabels.js';
import { showToast } from '../lib/toast.js';
import { useDashboardProfile } from '../lib/useDashboardProfile.js';
import { periodProductionDate, WEEK_OFFSETS, WEEKDAY_NAMES } from '../lib/productionDate.js';
import { DateInput } from '../components/DateInputs.js';

interface PrintedLabel {
  key: string;
  lastPrintedAt: string;
  printCount: number;
}

/** Una etiqueta suelta agregada a mano: qué etiqueta y cuántas. */
interface LooseEntry {
  id: string;
  labels: ProductionLabel[];
  title: string;
}

/** Las sueltas son reposiciones a propósito: no se anotan ni se avisa si se repiten. */
const isLoose = (label: ProductionLabel) => label.key.startsWith('suelta:');

/**
 * Imprimir desde un marco oculto de la misma página: no abre ventanas, así que el bloqueador de
 * ventanas emergentes no la frena.
 */
/*
 * El ajuste de la impresora se guarda en este equipo: es de la impresora que tiene al lado, no de
 * la cuenta. Otra compu con otra impresora lleva el suyo.
 */
const CALIBRATION_KEY = 'verdeo-labels-calibration';

function storedCalibration(): PrintCalibration {
  try {
    const raw = window.localStorage.getItem(CALIBRATION_KEY);
    return raw
      ? normalizeCalibration(JSON.parse(raw) as Partial<PrintCalibration>)
      : NO_CALIBRATION;
  } catch {
    return NO_CALIBRATION;
  }
}

function printInFrame(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  // Fuera de la vista pero del tamaño de la hoja: con un marco de 0 × 0 algunos navegadores
  // paginan mal la impresión.
  frame.style.cssText = 'position:fixed;left:-300mm;top:0;width:210mm;height:297mm;border:0;';
  frame.srcdoc = html;
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) return;
    /*
     * La hoja ajusta el tamaño de cada plato cuando cargan las tipografías y lo marca con
     * `data-fitted`: se imprime recién entonces (o a los 4 s, por las dudas).
     */
    const started = Date.now();
    const ready = () => {
      if (
        !view.document.documentElement.hasAttribute('data-fitted') &&
        Date.now() - started < 4_000
      ) {
        window.setTimeout(ready, 100);
        return;
      }
      view.focus();
      view.print();
      // El diálogo de impresión frena la página hasta cerrarse; después, el marco sobra.
      window.setTimeout(() => frame.remove(), 1_000);
    };
    ready();
  };
  document.body.append(frame);
}

/**
 * Etiquetas 2.0 (LABELS_2_PLAN.md): las etiquetas de producción sobre el papel Husares H34124.
 *
 * Sin opciones de hoja ni de formato. Se arma la tanda —grupos enteros del período más etiquetas
 * sueltas—, se ve tal cual sale y se imprime. Lo impreso queda anotado: si la tanda repite
 * etiquetas, se avisa antes.
 */
export function LabelsStudioPage() {
  const { failed, logout, profile } = useDashboardProfile();
  const canRead = profile?.permissions.includes('production.read') ?? false;
  const canConfigure = profile?.permissions.includes('production.generate') ?? false;

  const [periods, setPeriods] = useState<Period[]>([]);
  const [cycleId, setCycleId] = useState('');
  const [runId, setRunId] = useState('');
  /*
   * La fecha de elaboración va en el pie de los platos (2026-11-25): por defecto, el jueves del
   * período —día y desfase en la configuración de etiquetas—. Si se cambia a mano, queda la elegida
   * hasta volver con "Usar la del período".
   */
  const [dateRule, setDateRule] = useState({ labelsPerPage: 8, weekOffset: 0, weekday: 4 });
  const [manualDate, setManualDate] = useState<string | null>(null);
  const [plates, setPlates] = useState<KitchenLabelRow[]>([]);
  const [units, setUnits] = useState<LabelData[]>([]);
  const [loading, setLoading] = useState(false);
  const [printed, setPrinted] = useState<Map<string, PrintedLabel>>(new Map());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loose, setLoose] = useState<LooseEntry[]>([]);
  // El − / + de cada grupo: cuántas etiquetas de más (o de menos) lleva.
  const [adjust, setAdjust] = useState<Map<string, number>>(new Map());
  // Las que se sacaron de la tanda con la "×" de la vista previa.
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  // Llenar la última hoja con verticales Keto 400 (2026-10-25) o Keto 250 (2026-11-25).
  const [fillLastSheet, setFillLastSheet] = useState(false);
  const [fillSize, setFillSize] = useState<FillerSize>('400');
  // Las verticales que no se imprimen siempre, a la vista sólo si se piden.
  const [showAllMenus, setShowAllMenus] = useState(false);

  /*
   * La vista previa avisa por mensaje cuál se tocó para sacar (la "×" que aparece al pasar por
   * encima de una etiqueta): está en un marco aparte y no puede tocar el estado de la página.
   */
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      const data = event.data as { key?: unknown; type?: unknown } | null;
      if (data?.type !== 'verdeo-label-remove' || typeof data.key !== 'string') return;
      const key = data.key;
      setRemoved((current) => new Set(current).add(key));
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  const [looseChoice, setLooseChoice] = useState('');
  const [looseQuantity, setLooseQuantity] = useState(1);
  const [startAt, setStartAt] = useState(1);
  const [message, setMessage] = useState('');
  const [repeated, setRepeated] = useState<ProductionLabel[] | null>(null);
  /** Qué se pidió con la tanda: mandarla a la impresora o bajar el PDF (2026-10-27). */
  const [output, setOutput] = useState<'pdf' | 'print'>('print');
  const [makingPdf, setMakingPdf] = useState(false);
  const [calibration, setCalibration] = useState<PrintCalibration>(() => storedCalibration());

  function changeCalibration(next: PrintCalibration) {
    const clean = normalizeCalibration(next);
    setCalibration(clean);
    try {
      window.localStorage.setItem(CALIBRATION_KEY, JSON.stringify(clean));
    } catch {
      // Sin almacenamiento (ventana privada): el ajuste dura lo que dure la pestaña.
    }
  }

  function printProbe(kind: 'pdf' | 'print') {
    const html = renderCalibrationSheet(calibration);
    if (kind === 'print') {
      printInFrame(html);
      return;
    }
    setMakingPdf(true);
    void downloadLabelsPdf(html, 'hoja-de-prueba.pdf')
      .catch(() => setMessage('No se pudo armar el PDF. Probá de nuevo o usá «Imprimir».'))
      .finally(() => setMakingPdf(false));
  }

  useReturnToCurrentPeriod(() => setCycleId(currentPeriod(periods)?.id ?? ''));

  const cyclePeriod = periods.find((period) => period.id === cycleId);
  const periodDate = cyclePeriod
    ? periodProductionDate(cyclePeriod, dateRule.weekday, dateRule.weekOffset)
    : todayInOperation();
  const productionDate = manualDate ?? periodDate;

  useEffect(() => {
    if (!canRead) return;
    void apiRequest('/api/v1/label-settings', { notify: false }).then(async (response) => {
      if (!response.ok) return;
      const settings = (await response.json()) as {
        labelsPerPage: number;
        productionWeekOffset?: number;
        productionWeekday?: number;
      };
      setDateRule({
        labelsPerPage: settings.labelsPerPage,
        weekOffset: settings.productionWeekOffset ?? 0,
        weekday: settings.productionWeekday ?? 4,
      });
    });
  }, [canRead]);

  async function saveDateRule(next: { weekOffset: number; weekday: number }) {
    const previous = dateRule;
    setDateRule({ ...dateRule, ...next });
    const response = await apiRequest('/api/v1/label-settings', {
      body: JSON.stringify({
        labelsPerPage: dateRule.labelsPerPage,
        productionWeekOffset: next.weekOffset,
        productionWeekday: next.weekday,
      }),
      method: 'PATCH',
    });
    if (!response.ok) {
      setDateRule(previous);
      setMessage(await errorMessage(response));
      return;
    }
    setManualDate(null);
    showToast('Listo: es la fecha de elaboración por defecto.');
  }

  useEffect(() => {
    if (!canRead) return;
    void apiRequest('/api/v1/menus').then(async (response) => {
      if (!response.ok) return;
      const list = periodsFromMenus(
        ((await response.json()) as { items: WeeklyMenu[] }).items,
        storedOperatingSiteId(),
      );
      setPeriods(list);
      setCycleId((current) => current || (startingPeriod(list)?.id ?? ''));
    });
  }, [canRead]);

  // Las dos series del período (o del reparto) y lo que ya se imprimió.
  useEffect(() => {
    if (!canRead || !cycleId) return;
    let active = true;
    setLoading(true);
    setMessage('');
    const reparto = runId ? `?reparto=${runId}` : '';
    // Los platos, siempre por tamaño: sumados, el 250 y el 400 daban el doble en "Platos KETO".
    const kitchenQuery = runId ? `?reparto=${runId}&tamano=1` : '?tamano=1';
    void Promise.all([
      apiRequest(`/api/v1/production/${cycleId}/kitchen-labels${kitchenQuery}`, {
        notify: false,
      }),
      apiRequest(`/api/v1/production/${cycleId}/labels${reparto}`, { notify: false }),
      apiRequest(`/api/v1/production/${cycleId}/printed-labels`, { notify: false }),
    ])
      .then(async ([kitchen, labels, prints]) => {
        if (!active) return;
        if (!kitchen.ok || !labels.ok) {
          setMessage(await errorMessage(kitchen.ok ? labels : kitchen));
          return;
        }
        const plateRows = ((await kitchen.json()) as { items: KitchenLabelRow[] }).items;
        const unitRows = ((await labels.json()) as { items: LabelData[] }).items;
        setPlates(plateRows);
        setUnits(unitRows);
        if (prints.ok) {
          const items = ((await prints.json()) as { items: PrintedLabel[] }).items;
          setPrinted(new Map(items.map((item) => [item.key, item])));
        }
        // Arranca sin nada tildado: la tanda se arma eligiendo (2026-10-23).
        setSelected(new Set());
        setLoose([]);
        setAdjust(new Map());
        setRemoved(new Set());
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // La fecha sólo cambia el pie: no hace falta volver a pedir nada.
  }, [canRead, cycleId, runId]);

  const platoGroups = useMemo(() => plateGroups(plates, productionDate), [plates, productionDate]);
  const menuGroupList = useMemo(() => menuGroups(units), [units]);

  // Lo que se puede agregar suelto: cada plato distinto y cada menú (variedad y tamaño, o cliente).
  const looseOptions = useMemo(() => {
    const options = new Map<string, { template: ProductionLabel; title: string }>();
    for (const group of platoGroups) {
      for (const label of group.labels) {
        if (label.kind !== 'plato') continue;
        const id = label.key.replace(/:\d+$/, '');
        if (!options.has(id)) {
          options.set(id, {
            template: label,
            title: `${label.dish}${label.side ? ` · ${label.side}` : ''} (${group.title.replace('Platos ', '')})`,
          });
        }
      }
    }
    for (const group of menuGroupList) {
      const first = group.labels[0];
      if (first) options.set(group.id, { template: first, title: `Menú ${group.title}` });
    }
    return [...options.entries()].map(([id, option]) => ({ id, ...option }));
  }, [platoGroups, menuGroupList]);

  const baseBatch = useMemo(() => {
    const fromGroups = [...platoGroups, ...menuGroupList]
      .filter((group) => selected.has(group.id))
      .flatMap((group) => adjustGroup(group, adjust.get(group.id) ?? 0));
    return [...fromGroups, ...loose.flatMap((entry) => entry.labels)].filter(
      (label) => !removed.has(label.key),
    );
  }, [platoGroups, menuGroupList, selected, loose, adjust, removed]);
  // Los lugares libres de la última hoja, antes de llenarlos.
  const freeAtEnd =
    productionSheetCount(baseBatch.length, startAt) * LABELS_PER_SHEET -
    (startAt - 1) -
    baseBatch.length;
  // Llenar la última hoja con verticales Keto (400 o 250), para no tirar etiquetas en blanco.
  const batch = useMemo(
    () => (fillLastSheet ? [...baseBatch, ...fillerLabels(freeAtEnd, fillSize)] : baseBatch),
    [baseBatch, fillLastSheet, fillSize, freeAtEnd],
  );

  const printedKeys = useMemo(() => new Set(printed.keys()), [printed]);
  const sheetCount = productionSheetCount(batch.length, startAt);
  const previewHtml = useMemo(
    () =>
      renderProductionSheets({
        labels: batch,
        preview: true,
        printedKeys,
        removable: true,
        startAt,
      }),
    [batch, printedKeys, startAt],
  );

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Una etiqueta más o una menos en un grupo; tocarlo lo suma a la tanda. */
  function step(group: LabelGroup, by: 1 | -1) {
    setAdjust((current) => {
      const next = new Map(current);
      const value = Math.max(-group.labels.length, (current.get(group.id) ?? 0) + by);
      if (value === 0) next.delete(group.id);
      else next.set(group.id, value);
      return next;
    });
    setSelected((current) => new Set(current).add(group.id));
  }

  function setAll(groups: readonly LabelGroup[], on: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const group of groups) {
        if (on) next.add(group.id);
        else next.delete(group.id);
      }
      return next;
    });
  }

  function addLoose() {
    const option = looseOptions.find((item) => item.id === looseChoice);
    if (!option || looseQuantity < 1) return;
    const already = loose.flatMap((entry) => entry.labels);
    setLoose((current) => [
      ...current,
      {
        id: `${option.id}:${String(Date.now())}`,
        labels: looseLabels(option.template, looseQuantity, already),
        title: option.title,
      },
    ]);
    setLooseQuantity(1);
  }

  /** Pedir imprimir o el PDF: si la tanda repite etiquetas, primero se pregunta. */
  function requestPrint(kind: 'pdf' | 'print') {
    setOutput(kind);
    const again = batch.filter((label) => !isLoose(label) && printed.has(label.key));
    if (again.length > 0) {
      setRepeated(again);
      return;
    }
    print(batch, kind);
  }

  function print(labels: readonly ProductionLabel[], kind = output) {
    setRepeated(null);
    if (labels.length === 0) return;
    const html = renderProductionSheets({ calibration, labels, startAt, title: 'Etiquetas' });
    if (kind === 'print') {
      printInFrame(html);
      void record(labels);
      return;
    }
    setMakingPdf(true);
    setMessage('');
    void downloadLabelsPdf(html, `etiquetas-${todayInOperation()}.pdf`)
      .then(() => record(labels))
      .catch(() => setMessage('No se pudo armar el PDF. Probá de nuevo o usá «Imprimir».'))
      .finally(() => setMakingPdf(false));
  }

  const verb = output === 'pdf' ? 'Descargar' : 'Imprimir';

  async function record(labels: readonly ProductionLabel[]) {
    const toRecord = labels
      .filter((label) => !isLoose(label))
      .map((label) => ({ key: label.key, kind: label.kind }));
    if (toRecord.length === 0) return;
    const response = await apiRequest(`/api/v1/production/${cycleId}/printed-labels`, {
      body: JSON.stringify({ labels: toRecord }),
      method: 'POST',
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const now = new Date().toISOString();
    setPrinted((current) => {
      const next = new Map(current);
      for (const { key } of toRecord) {
        next.set(key, {
          key,
          lastPrintedAt: now,
          printCount: (current.get(key)?.printCount ?? 0) + 1,
        });
      }
      return next;
    });
    showToast(`Anotadas ${String(toRecord.length)} etiquetas como impresas.`);
  }

  if (failed) return <DashboardFailed label="las etiquetas" />;
  if (!profile) return <DashboardLoading />;

  if (!canRead) {
    return (
      <DashboardShell profile={profile} onLogout={() => void logout()}>
        <section className="dashboard-panel">
          <h1 className="text-2xl font-semibold text-forest">Etiquetas</h1>
          <p className="mt-3 text-ink-muted">Tu usuario no tiene permiso para ver esto.</p>
        </section>
      </DashboardShell>
    );
  }

  const groupCard = (
    title: string,
    allGroups: readonly LabelGroup[],
    options: { collapsible?: boolean } = {},
  ) => {
    // En las verticales, a la vista sólo las que se imprimen siempre (Keto 400 e Intuitivos); el
    // resto con "Mostrar más". Una tildada no se esconde.
    const hidden = options.collapsible
      ? allGroups.filter((group) => !group.featured && !selected.has(group.id))
      : [];
    const groups = showAllMenus ? allGroups : allGroups.filter((group) => !hidden.includes(group));
    const count = (group: LabelGroup) => group.labels.length + (adjust.get(group.id) ?? 0);
    const total = groups.reduce((sum, group) => sum + count(group), 0);
    const chosen = groups.filter((group) => selected.has(group.id));
    return (
      <div className="operation-card grid gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-semibold text-forest">
            {title} <span className="font-normal text-ink-muted">· {String(total)}</span>
          </p>
          {groups.length > 0 ? (
            <span className="flex gap-3 text-sm">
              <button className="link-button" onClick={() => setAll(groups, true)} type="button">
                Todos
              </button>
              <button className="link-button" onClick={() => setAll(groups, false)} type="button">
                Ninguno
              </button>
            </span>
          ) : null}
        </div>
        {groups.length === 0 ? (
          <p className="text-sm text-ink-muted">
            {loading ? 'Cargando…' : 'No hay en este período.'}
          </p>
        ) : (
          <ul className="studio-groups">
            {groups.map((group) => {
              const done = group.labels.filter((label) => printed.has(label.key)).length;
              return (
                <li key={group.id}>
                  <label>
                    <input
                      checked={selected.has(group.id)}
                      onChange={() => toggle(group.id)}
                      type="checkbox"
                    />
                    <span className="studio-group-title">{group.title}</span>
                  </label>
                  {done > 0 ? (
                    <span className="studio-printed" title="Ya impresas en este período">
                      {done === group.labels.length ? 'impreso' : `${String(done)} impresas`}
                    </span>
                  ) : null}
                  <span className="studio-stepper">
                    <button
                      aria-label={`Una etiqueta menos de ${group.title}`}
                      disabled={count(group) === 0}
                      onClick={() => step(group, -1)}
                      type="button"
                    >
                      −
                    </button>
                    <span
                      className={`studio-group-count${adjust.has(group.id) ? ' is-adjusted' : ''}`}
                      title={
                        adjust.has(group.id)
                          ? `Del período: ${String(group.labels.length)}`
                          : undefined
                      }
                    >
                      {String(count(group))}
                    </span>
                    <button
                      aria-label={`Una etiqueta más de ${group.title}`}
                      onClick={() => step(group, 1)}
                      type="button"
                    >
                      +
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {hidden.length > 0 ? (
          <button
            className="link-button justify-self-start"
            onClick={() => setShowAllMenus((current) => !current)}
            type="button"
          >
            {showAllMenus ? 'Mostrar menos' : `Mostrar más (${String(hidden.length)})`}
          </button>
        ) : null}
        {groups.length > 0 ? (
          <p className="field-hint">
            {String(chosen.length)} de {String(allGroups.length)} grupos en la tanda.
          </p>
        ) : null}
      </div>
    );
  };

  const repeatedLast = repeated
    ?.map((label) => printed.get(label.key)?.lastPrintedAt ?? '')
    .sort()
    .at(-1);

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <section className="dashboard-panel">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="dashboard-kicker">Producción</p>
            <h1 className="text-2xl font-semibold text-forest">Etiquetas</h1>
            <p className="mt-2 max-w-3xl text-sm text-ink-muted">
              Las etiquetas de producción sobre el papel {PRODUCTION_PAPER.name}. Armá la tanda con
              platos y menús —grupos enteros o sueltas— y se imprime lista, con los márgenes del
              papel.
            </p>
          </div>
          <Link className="button button-secondary" to="/app/etiquetas/clasico">
            Versión anterior
          </Link>
        </header>

        {message ? (
          <p className="screen-notice mt-5" role="alert">
            {message}
          </p>
        ) : null}

        <div className={`labels-layout studio-layout mt-6 ${loading ? 'is-refreshing' : ''}`}>
          <div className="grid content-start gap-5">
            <div className="operation-card grid gap-4">
              <p className="text-sm font-semibold text-forest">Período</p>
              <PeriodPicker
                onChange={(id) => {
                  setCycleId(id);
                  chooseWorkingPeriod(id, periods);
                }}
                periods={periods}
                value={cycleId}
              />
              <RunFilter onChange={setRunId} value={runId} />
              <label className="field">
                Fecha de elaboración
                <DateInput
                  onChange={(value) => setManualDate(value && value !== periodDate ? value : null)}
                  value={productionDate}
                />
                <span className="field-hint">
                  Va en el pie de los platos: «ELAB # dd-mm».{' '}
                  {manualDate ? (
                    <button
                      className="link-button"
                      onClick={() => setManualDate(null)}
                      type="button"
                    >
                      Usar la del período
                    </button>
                  ) : (
                    `Es el ${WEEKDAY_NAMES[dateRule.weekday]?.toLowerCase() ?? ''} del período${
                      dateRule.weekOffset === 0
                        ? ''
                        : dateRule.weekOffset < 0
                          ? ', una semana antes'
                          : `, ${String(dateRule.weekOffset)} ${dateRule.weekOffset === 1 ? 'semana' : 'semanas'} después`
                    }.`
                  )}
                </span>
              </label>
              {canConfigure ? (
                <details className="field-hint">
                  <summary>Cambiar el día por defecto</summary>
                  <div className="mt-2 flex flex-wrap gap-3">
                    <label className="field">
                      Día
                      <select
                        onChange={(event) =>
                          void saveDateRule({
                            weekOffset: dateRule.weekOffset,
                            weekday: Number(event.target.value),
                          })
                        }
                        value={dateRule.weekday}
                      >
                        {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                          <option key={day} value={day}>
                            {WEEKDAY_NAMES[day]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Semana
                      <select
                        onChange={(event) =>
                          void saveDateRule({
                            weekOffset: Number(event.target.value),
                            weekday: dateRule.weekday,
                          })
                        }
                        value={dateRule.weekOffset}
                      >
                        {WEEK_OFFSETS.map((offset) => (
                          <option key={offset} value={offset}>
                            {offset === 0
                              ? 'La del período'
                              : offset < 0
                                ? 'Una semana antes'
                                : `${String(offset)} ${offset === 1 ? 'semana' : 'semanas'} después`}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </details>
              ) : null}
            </div>

            {groupCard('Platos', platoGroups)}
            {groupCard('Menús (verticales)', menuGroupList, { collapsible: true })}

            <div className="operation-card grid gap-3">
              <p className="text-sm font-semibold text-forest">Sueltas</p>
              <p className="text-sm text-ink-muted">
                Para reponer una etiqueta o completar la hoja. No se anotan como impresas.
              </p>
              <div className="studio-loose-form">
                <label className="field">
                  Etiqueta
                  <select
                    onChange={(event) => setLooseChoice(event.target.value)}
                    value={looseChoice}
                  >
                    <option value="">Elegí un plato o menú…</option>
                    {looseOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Cantidad
                  <input
                    max={LABELS_PER_SHEET * 4}
                    min={1}
                    onChange={(event) =>
                      setLooseQuantity(Math.max(1, Number(event.target.value) || 1))
                    }
                    type="number"
                    value={looseQuantity}
                  />
                </label>
                <button
                  className="button button-secondary"
                  disabled={!looseChoice}
                  onClick={addLoose}
                  type="button"
                >
                  Agregar
                </button>
              </div>
              {freeAtEnd > 0 && baseBatch.length > 0 ? (
                <div className="label-switch">
                  <label className="label-switch">
                    <input
                      checked={fillLastSheet}
                      onChange={(event) => setFillLastSheet(event.target.checked)}
                      type="checkbox"
                    />
                    Llenar la última hoja con
                  </label>
                  <select
                    aria-label="Tamaño de Keto para llenar la última hoja"
                    onChange={(event) => setFillSize(event.target.value as FillerSize)}
                    value={fillSize}
                  >
                    {FILLER_SIZES.map((size) => (
                      <option key={size} value={size}>
                        Keto {size}
                      </option>
                    ))}
                  </select>
                  <span>
                    ({String(freeAtEnd)} {freeAtEnd === 1 ? 'lugar libre' : 'lugares libres'})
                  </span>
                </div>
              ) : null}
              {loose.length > 0 ? (
                <ul className="studio-loose-list">
                  {loose.map((entry) => (
                    <li key={entry.id}>
                      <span>
                        {entry.title} <strong>× {String(entry.labels.length)}</strong>
                      </span>
                      <button
                        className="link-button"
                        onClick={() =>
                          setLoose((current) => current.filter((item) => item.id !== entry.id))
                        }
                        type="button"
                      >
                        Quitar
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>

          <aside className="labels-preview studio-preview">
            <div className="operation-card grid gap-3">
              <label className="field">
                Empezar en la posición
                <select
                  onChange={(event) => setStartAt(Number(event.target.value))}
                  value={startAt}
                >
                  {Array.from({ length: LABELS_PER_SHEET }, (_, index) => (
                    <option key={index} value={index + 1}>
                      {index + 1}
                      {index === 0 ? ' (hoja nueva)' : ''}
                    </option>
                  ))}
                </select>
                <span className="field-hint">
                  Para aprovechar una hoja usada: las posiciones van de izquierda a derecha y de
                  arriba hacia abajo.
                </span>
              </label>
              <p className="text-sm" role="status">
                <strong>{String(batch.length)}</strong> etiquetas ·{' '}
                <strong>{String(sheetCount)}</strong> {sheetCount === 1 ? 'hoja' : 'hojas'}
              </p>
              {removed.size > 0 ? (
                <p className="field-hint">
                  {String(removed.size)} {removed.size === 1 ? 'quitada' : 'quitadas'} desde la
                  vista previa ·{' '}
                  <button
                    className="link-button"
                    onClick={() => setRemoved(new Set())}
                    type="button"
                  >
                    Volver a ponerlas
                  </button>
                </p>
              ) : null}
              <div className="studio-output">
                <button
                  className="button button-primary"
                  disabled={batch.length === 0 || makingPdf}
                  onClick={() => requestPrint('pdf')}
                  type="button"
                >
                  {makingPdf ? 'Armando el PDF…' : 'Descargar PDF'}
                </button>
                <button
                  className="button button-secondary"
                  disabled={batch.length === 0}
                  onClick={() => requestPrint('print')}
                  type="button"
                >
                  Imprimir
                </button>
              </div>
              <p className="field-hint">Las marcadas en naranja ya se imprimieron.</p>
              <PrintInstructions />
              <PrinterCalibration
                busy={makingPdf}
                calibration={calibration}
                onChange={changeCalibration}
                onProbe={printProbe}
              />
            </div>
            <SheetPreview html={previewHtml} sheets={Math.max(1, sheetCount)} />
          </aside>
        </div>
      </section>

      {repeated ? (
        <div
          aria-label="Etiquetas ya impresas"
          aria-modal="true"
          className="modal-backdrop"
          role="dialog"
        >
          <div className="modal-panel">
            <h2 className="text-xl font-semibold text-forest">
              {repeated.length === 1
                ? 'Una etiqueta ya se imprimió'
                : `${String(repeated.length)} etiquetas ya se imprimieron`}
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              De las {String(batch.length)} de la tanda, {String(repeated.length)} ya salieron en
              este período
              {repeatedLast ? ` (la última vez, ${formatDateTimeNumeric(repeatedLast)})` : ''}.
              Podés sacarlas de la tanda o {output === 'pdf' ? 'incluirlas' : 'imprimirlas'} de
              nuevo.
            </p>
            <div className="form-actions mt-5">
              {repeated.length < batch.length ? (
                <button
                  className="button button-primary"
                  onClick={() => {
                    const keys = new Set(repeated.map((label) => label.key));
                    print(batch.filter((label) => !keys.has(label.key)));
                  }}
                  type="button"
                >
                  {verb} sólo las nuevas ({String(batch.length - repeated.length)})
                </button>
              ) : null}
              <button
                className={`button ${repeated.length < batch.length ? 'button-secondary' : 'button-primary'}`}
                onClick={() => print(batch)}
                type="button"
              >
                {verb} todas igual
              </button>
              <button
                className="button button-secondary"
                onClick={() => setRepeated(null)}
                type="button"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}

/** La vista previa: las hojas a tamaño real (210 mm ≈ 794 px), achicadas al ancho de la caja. */
function SheetPreview({ html, sheets }: { html: string; sheets: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setScale(element.clientWidth / 794));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // Cada hoja: 297 mm (≈ 1123 px) más el respiro de 8 mm (≈ 30 px) entre una y otra.
  const height = sheets * 1153;
  return (
    <div
      className="studio-sheet"
      ref={box}
      style={{ height: `${String(Math.ceil(height * scale))}px` }}
    >
      <iframe
        srcDoc={html}
        style={{ height: `${String(height)}px`, transform: `scale(${String(scale)})` }}
        title="Vista previa de las etiquetas"
      />
    </div>
  );
}

/**
 * El ajuste de la impresora (2026-10-29): mover y estirar la hoja entera, medido con la hoja de
 * prueba. Con el PDF a tamaño real una impresión salió igual corrida: cada impresora arrastra el
 * papel a su manera.
 */
function PrinterCalibration({
  busy,
  calibration,
  onChange,
  onProbe,
}: {
  busy: boolean;
  calibration: PrintCalibration;
  onChange: (next: PrintCalibration) => void;
  onProbe: (kind: 'pdf' | 'print') => void;
}) {
  const changed =
    calibration.offsetXMm !== 0 ||
    calibration.offsetYMm !== 0 ||
    calibration.scaleXPercent !== 100 ||
    calibration.scaleYPercent !== 100;
  const field = (
    key: keyof PrintCalibration,
    label: string,
    hint: string,
    step: number,
    unit: string,
  ) => (
    <label className="field">
      <span>
        {label} ({unit})
      </span>
      <input
        inputMode="decimal"
        onChange={(event) => {
          const value = Number(event.target.value);
          if (event.target.value !== '' && Number.isFinite(value))
            onChange({ ...calibration, [key]: value });
        }}
        step={step}
        type="number"
        value={calibration[key]}
      />
      <span className="field-hint">{hint}</span>
    </label>
  );
  return (
    <details className="studio-print-help" open={changed}>
      <summary>Ajuste de la impresora{changed ? ' (activo en este equipo)' : ''}</summary>
      <ol>
        <li>
          Imprimí la <strong>hoja de prueba</strong> en una hoja común, con los mismos ajustes que
          las etiquetas.
        </li>
        <li>
          Ponela a contraluz sobre una hoja de etiquetas y mirá cuánto se corren los recuadros,
          arriba y abajo de la hoja.
        </li>
        <li>
          Si se corren todos igual, usá <strong>mover</strong>. Si arriba calza y abajo no (o al
          revés), usá <strong>estirar</strong>: más de 100 separa las filas, menos las junta.
        </li>
        <li>Volvé a imprimir la prueba hasta que calce. Queda guardado en esta compu.</li>
      </ol>
      <div className="studio-calibration">
        {field('offsetYMm', 'Mover hacia abajo', 'Negativo: hacia arriba.', 0.5, 'mm')}
        {field('offsetXMm', 'Mover a la derecha', 'Negativo: a la izquierda.', 0.5, 'mm')}
        {field('scaleYPercent', 'Estirar a lo alto', '100 = tamaño real.', 0.1, '%')}
        {field('scaleXPercent', 'Estirar a lo ancho', '100 = tamaño real.', 0.1, '%')}
      </div>
      <div className="studio-output">
        <button
          className="button button-secondary"
          disabled={busy}
          onClick={() => onProbe('pdf')}
          type="button"
        >
          Hoja de prueba (PDF)
        </button>
        <button className="button button-secondary" onClick={() => onProbe('print')} type="button">
          Imprimir hoja de prueba
        </button>
        {changed ? (
          <button className="link-button" onClick={() => onChange(NO_CALIBRATION)} type="button">
            Volver a 0
          </button>
        ) : null}
      </div>
    </details>
  );
}

/**
 * Cómo imprimir (2026-10-27). Una impresión de prueba salió entera al 87 %: el molde estaba bien, el
 * diálogo de impresión la achicó. Estos son los ajustes que la dejan a tamaño real.
 */
function PrintInstructions() {
  return (
    <details className="studio-print-help" open>
      <summary>Cómo imprimir para que calce en la hoja</summary>
      <ol>
        <li>
          Papel: <strong>Husares H34124</strong> (A4, 24 etiquetas), con la cara de las etiquetas
          hacia donde imprime tu impresora.
        </li>
        <li>
          Abrí el PDF y elegí <strong>Imprimir</strong>. En el tamaño, marcá{' '}
          <strong>«Tamaño real»</strong> o <strong>escala 100 %</strong>. Nunca «Ajustar», «Ajustar
          a la página» ni «Reducir páginas grandes».
        </li>
        <li>
          Papel <strong>A4</strong> (no Carta) y bandeja la que tenga las hojas de etiquetas.
        </li>
        <li>
          Si imprimís con «Imprimir» desde acá: márgenes <strong>Ninguno</strong>, escala{' '}
          <strong>Predeterminada / 100</strong>, y sin encabezados ni pies de página.
        </li>
        <li>
          La primera vez, probá con una hoja común y ponela a contraluz sobre una de etiquetas: si
          calza, ya está. Si toda la hoja sale más chica (las de arriba corridas hacia abajo y las
          de abajo hacia arriba), el diálogo la está ajustando: revisá la escala y que el papel sea
          A4.
        </li>
      </ol>
    </details>
  );
}
