import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { DeskWorkNotice } from '../components/DeskWorkNotice.js';
import { DashboardShell } from '../components/DashboardShell.js';
import { DashboardFailed, DashboardLoading } from '../components/DashboardStatus.js';
import { ClosePeriodsDialog, periodsToOffer } from '../components/ClosePeriodsDialog.js';
import { DraftNotice } from '../components/DraftNotice.js';
import { apiRequest, storedOperatingSiteId } from '../lib/api.js';
import { buildMenuPayload, type OfferingDraft, type SizePriceDraft } from '../lib/menuPayload.js';
import { errorMessage, type WeeklyMenu } from '../lib/operations.js';
import { periodsFromMenus, type Period } from '../lib/periods.js';
import { showToast } from '../lib/toast.js';
import { hasPersistedState, usePersistedState } from '../lib/usePersistedState.js';
import { useDashboardProfile } from '../lib/useDashboardProfile.js';
import { DateTimeInput } from '../components/DateInputs.js';

const emptyOffering = (): OfferingDraft => ({
  description: '',
  dishes: '',
  familyAbbreviation: '',
  familyName: '',
});

// The price belongs to the size, so the week starts from its price list and the varieties hang off it.
const defaultSizePrices = (): SizePriceDraft[] => [
  { sizeName: '250', unitPrice: '' },
  { sizeName: '400', unitPrice: '' },
];

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

const DATE_LABELS = {
  closeAt: 'cierre',
  openAt: 'apertura',
  partialKitchenCutoffAt: 'parcial de cocina',
} as const;

/** "parcial de cocina y cierre": las fechas propias de una ciudad, o null si no tiene. */
function ownDatesLabel(fields: readonly (keyof typeof DATE_LABELS)[] | undefined): string | null {
  if (!fields || fields.length === 0) return null;
  const labels = fields.map((field) => DATE_LABELS[field]);
  return labels.length === 1
    ? (labels[0] ?? null)
    : `${labels.slice(0, -1).join(', ')} y ${labels.at(-1) ?? ''}`;
}

function isoToLocalInput(iso: string): string {
  // El campo de fecha y hora quiere "YYYY-MM-DDTHH:mm" en hora local, no el ISO en UTC.
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Reconstructs the form's shape (one row per variety, one row per size) from a menu's flat,
// one-row-per-(variety,size) offering list — the inverse of the flatMap createMenu/updateMenu send.
function decomposeMenu(menu: WeeklyMenu): {
  includeIntuitivo: boolean;
  intuitivoAbbreviation: string;
  offerings: OfferingDraft[];
  sizePrices: SizePriceDraft[];
} {
  const fixed = menu.offerings.filter((offering) => !offering.composable);
  const includeIntuitivo = menu.offerings.some((offering) => offering.composable);

  const byFamily = new Map<string, (typeof fixed)[number][]>();
  for (const offering of fixed) {
    const rows = byFamily.get(offering.familyName) ?? [];
    rows.push(offering);
    byFamily.set(offering.familyName, rows);
  }
  const offerings = [...byFamily.entries()].map(([familyName, rows]) => ({
    description: rows[0]?.description ?? '',
    dishes: rows[0]?.dishes.join('\n') ?? '',
    familyAbbreviation: rows[0]?.familyAbbreviation ?? '',
    familyName,
  }));

  const bySize = new Map<string, (typeof fixed)[number][]>();
  for (const offering of fixed) {
    const rows = bySize.get(offering.sizeName) ?? [];
    rows.push(offering);
    bySize.set(offering.sizeName, rows);
  }
  const sizePrices = [...bySize.entries()].map(([sizeName, rows]) => {
    // A per-variety price override shouldn't be mistaken for the size's own price — prefer a row
    // that isn't overridden; every offering of a size overriding it in different ways is the one
    // case this can't recover exactly, same limitation the create form already has.
    const reference = rows.find((row) => !row.priceOverridden) ?? rows[0];
    return { sizeName, unitPrice: reference ? String(reference.unitPriceMinor / 100) : '' };
  });

  return {
    includeIntuitivo,
    intuitivoAbbreviation:
      menu.offerings.find((offering) => offering.composable)?.familyAbbreviation ?? '',
    offerings: offerings.length > 0 ? offerings : [emptyOffering()],
    sizePrices: sizePrices.length > 0 ? sizePrices : defaultSizePrices(),
  };
}

/** "Configurar la semana" doubles as the editor: with no `:id` it creates a new master menu: with
 * one (reached from "Ver menús" → Editar) it loads that menu — master or regional — and PATCHes it
 * instead. Same form either way; only the submit target and the initial values differ. */
export function MenuBuilderPage() {
  const { failed, logout, profile } = useDashboardProfile();
  const navigate = useNavigate();
  const { id: editingMenuId } = useParams<{ id?: string }>();
  // Only a new week keeps a draft. While editing, the loaded menu is the source of truth and a
  // leftover draft from an unrelated week must never overwrite it.
  const draftsEnabled = !editingMenuId;
  const [offerings, setOfferings, clearOfferingsDraft] = usePersistedState<OfferingDraft[]>(
    'menu-builder-offerings',
    [emptyOffering()],
    draftsEnabled,
  );
  const [sizePrices, setSizePrices, clearPricesDraft] = usePersistedState<SizePriceDraft[]>(
    'menu-builder-prices',
    defaultSizePrices(),
    draftsEnabled,
  );
  const [message, setMessage] = useState('');
  const [intuitivoAbbreviation, setIntuitivoAbbreviation] = useState('');
  const [includeIntuitivo, setIncludeIntuitivo, clearIntuitivoDraft] = usePersistedState(
    'menu-builder-intuitivo',
    true,
    draftsEnabled,
  );
  const [editingMenu, setEditingMenu] = useState<WeeklyMenu | null>(null);
  const [loading, setLoading] = useState(Boolean(editingMenuId));
  const [publishing, setPublishing] = useState(false);
  /*
   * Los períodos que se ofrecen cerrar después de publicar.
   *
   * Vacío significa que no hay nada que preguntar y la pantalla navega derecho, que es el caso de
   * la primera semana de una instalación.
   */
  const [toClose, setToClose] = useState<Period[]>([]);
  const [closeSiteName, setCloseSiteName] = useState<string | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // A validation error or a caught failure sets `message`, but on a long form the message renders
  // above the fold — easy to miss while scrolled down filling in the last variety, which reads as
  // "no pasó nada" even though it did. Force it into view every time it changes.
  useEffect(() => {
    if (message) messageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [message]);

  useEffect(() => {
    if (!editingMenuId) return;
    let active = true;
    void apiRequest('/api/v1/menus')
      .then(async (response) => {
        if (!response.ok || !active) return;
        const found = ((await response.json()) as { items: WeeklyMenu[] }).items.find(
          (menu) => menu.id === editingMenuId,
        );
        if (!active) return;
        if (!found) {
          setMessage('No encontramos ese menú.');
          setLoading(false);
          return;
        }
        setEditingMenu(found);
        const decomposed = decomposeMenu(found);
        setOfferings(decomposed.offerings);
        setSizePrices(decomposed.sizePrices);
        setIncludeIntuitivo(decomposed.includeIntuitivo);
        setIntuitivoAbbreviation(decomposed.intuitivoAbbreviation);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setMessage('No pudimos cargar el menú.');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [editingMenuId]);

  // "Cada vez que vamos a crear un menú, un borrador cargado con los nombres y descripciones" —
  // the varieties (Keto, Real, Vegetariano, ...) repeat week to week; only the five dishes and the
  // prices actually change. Pre-fills a fresh "Configurar la semana" from the most recent master
  // menu's variety names + descriptions (never its dishes, prices, or alias — those are what
  // change and must be entered fresh each week; alias in particular has to be unique, so
  // pre-filling it would just walk straight into the "ya existe una semana con ese alias" conflict).
  useEffect(() => {
    if (editingMenuId) return;
    // A restored draft outranks the template: pre-filling here would wipe the dishes someone
    // already typed with the previous week's empty ones — exactly the loss the draft prevents.
    if (hasPersistedState('menu-builder-offerings')) {
      setDraftRestored(true);
      return;
    }
    let active = true;
    void apiRequest('/api/v1/menus')
      .then(async (response) => {
        if (!response.ok || !active) return;
        const mostRecentMaster = ((await response.json()) as { items: WeeklyMenu[] }).items.find(
          (menu) => menu.operatingSiteId === null,
        );
        if (!mostRecentMaster || !active) return;
        const decomposed = decomposeMenu(mostRecentMaster);
        setOfferings(decomposed.offerings.map((offering) => ({ ...offering, dishes: '' })));
        setIncludeIntuitivo(decomposed.includeIntuitivo);
        setIntuitivoAbbreviation(decomposed.intuitivoAbbreviation);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
    // Deliberately keyed on editingMenuId alone: setOfferings/setIncludeIntuitivo are stable
    // setters, and re-running this on them would refetch the template on every keystroke.
  }, [editingMenuId]);

  /** Drops the whole week draft and starts from the previous week's template again. */
  function clearWeekDraft() {
    clearOfferingsDraft();
    clearPricesDraft();
    clearIntuitivoDraft();
    setDraftRestored(false);
    setOfferings([emptyOffering()]);
    setSizePrices(defaultSizePrices());
    setIncludeIntuitivo(true);
    formRef.current?.reset();
  }

  // Thin adapter over the extracted, tested builder: the screen owns how an error is shown,
  // buildMenuPayload owns what counts as one.
  function buildPayload(form: FormData) {
    const result = buildMenuPayload({
      alias: formText(form, 'alias'),
      closeAt: formText(form, 'closeAt'),
      includeIntuitivo,
      intuitivoAbbreviation,
      offerings,
      openAt: formText(form, 'openAt'),
      partialKitchenCutoffAt: formText(form, 'partialKitchenCutoffAt'),
      sizePrices,
    });
    if (result.payload) return result.payload;
    setMessage(result.error);
    return null;
  }

  /**
   * Una semana se configura una vez y vale para toda la operación.
   *
   * El modelo materializa una revisión por ciudad (ADR-028) y eso no cambia —es lo que permite que
   * cada una tenga su precio—, pero armar la semana no puede significar repetir el mismo trabajo
   * una vez por localidad. Al publicarla se lleva sola a todas las activas, en el modo que sólo
   * crea lo que falta: nada de lo que una ciudad haya personalizado se pisa.
   *
   * Si esto falla, la semana igual quedó publicada: se avisa y se puede repartir desde "Períodos",
   * que es donde vive el alcance. No es motivo para tirar abajo un guardado que sí funcionó.
   */
  async function spreadToEveryCity(menuId: string): Promise<void> {
    if (!profile?.permissions.includes('menus.distribute')) return;
    try {
      const siteResponse = await apiRequest('/api/v1/operating-sites');
      if (!siteResponse.ok) return;
      const siteIds = (
        (await siteResponse.json()) as { items: { active: boolean; id: string }[] }
      ).items
        .filter((site) => site.active)
        .map((site) => site.id);
      if (siteIds.length === 0) return;

      const response = await apiRequest(`/api/v1/menus/${menuId}/distribute`, {
        body: JSON.stringify({
          confirmedReplace: false,
          mode: 'CREATE_MISSING',
          operatingSiteIds: siteIds,
        }),
        method: 'POST',
      });
      if (!response.ok) {
        showToast('La semana se publicó, pero no llegó a las localidades. Revisá "Períodos".');
        return;
      }

      /*
       * Distribuir crea la revisión de cada ciudad en borrador, y un borrador no se puede vender:
       * el formulario de pedidos sólo ofrece menús publicados. La semana llegaba a las tres
       * ciudades y en ninguna se podía tomar un pedido, que es lo contrario de lo que "publicar"
       * promete.
       *
       * Se publica cada una. Una que falle no frena a las otras: son ciudades independientes y es
       * mejor tener dos vendiendo que ninguna.
       */
      const { results } = (await response.json()) as {
        results: { outcome: string; weeklyMenuId: string }[];
      };
      const created = results.filter((result) => result.outcome === 'CREATED');
      const failed: string[] = [];
      for (const result of created) {
        const published = await apiRequest(`/api/v1/menus/${result.weeklyMenuId}/publish`, {
          method: 'POST',
        });
        if (!published.ok) failed.push(result.weeklyMenuId);
      }
      if (failed.length > 0) {
        showToast(
          `La semana llegó a las localidades, pero ${String(failed.length)} quedó sin publicar. Publicala desde "Períodos".`,
        );
      }
    } catch {
      showToast('La semana se publicó, pero no llegó a las localidades. Revisá "Períodos".');
    }
  }

  /**
   * Qué períodos quedaron abiertos y conviene cerrar.
   *
   * Falla en silencio devolviendo nada: la semana ya se publicó, y no poder ofrecer el cierre no es
   * motivo para dejar a alguien mirando un error sobre algo que sí funcionó.
   */
  async function periodsPendingClose(newCycleId: string): Promise<Period[]> {
    try {
      const response = await apiRequest('/api/v1/menus');
      if (!response.ok) return [];
      const menus = ((await response.json()) as { items: WeeklyMenu[] }).items;
      const siteId = storedOperatingSiteId();
      setCloseSiteName(
        siteId
          ? (menus.find((menu) => menu.operatingSiteId === siteId)?.operatingSiteName ??
              'la ciudad elegida')
          : null,
      );
      return periodsToOffer(periodsFromMenus(menus, siteId), newCycleId);
    } catch {
      return [];
    }
  }

  /** Cierra los elegidos y recién ahí sale de la pantalla. */
  async function closeChosen(cycleIds: string[]) {
    let closed = 0;
    for (const cycleId of cycleIds) {
      const response = await apiRequest(`/api/v1/production/${cycleId}/closed`, {
        body: JSON.stringify({ closed: true }),
        method: 'POST',
      });
      // Uno que falle no cancela al resto: son períodos independientes.
      if (!response.ok) continue;
      closed += 1;
    }
    showToast(
      `${String(closed)} período(s) cerrado(s) en ${closeSiteName ?? 'todas las ciudades'}.`,
    );
    setToClose([]);
    await navigate('/app/menus');
  }

  async function saveMenu(form: FormData, options: { alsoPublish: boolean }) {
    const payload = buildPayload(form);
    if (!payload) return;

    try {
      const response = editingMenu
        ? await apiRequest(`/api/v1/menus/${editingMenu.id}`, {
            body: JSON.stringify(payload),
            method: 'PATCH',
          })
        : await apiRequest('/api/v1/menus', { body: JSON.stringify(payload), method: 'POST' });
      if (!response.ok) throw new Error(await errorMessage(response));

      if (editingMenu) {
        // La semana general lleva la corrección a las copias de cada ciudad, salvo lo que una
        // ciudad haya personalizado (2026-10-28): antes las ciudades seguían vendiendo la carga vieja.
        showToast(
          editingMenu.operatingSiteId === null
            ? 'Cambios guardados, también en las ciudades (salvo lo que cada una personalizó).'
            : 'Cambios guardados.',
        );
        return;
      }

      const created = (await response.json()) as WeeklyMenu;
      if (options.alsoPublish) {
        const publishResponse = await apiRequest(`/api/v1/menus/${created.id}/publish`, {
          method: 'POST',
        });
        if (!publishResponse.ok) {
          // The draft did save — say so plainly instead of only reporting the publish failure,
          // so a retry doesn't look like it needs to redo the whole form.
          throw new Error(
            `El borrador se guardó, pero no pudimos publicarlo: ${await errorMessage(publishResponse)} Podés publicarlo desde "Períodos".`,
          );
        }
        await spreadToEveryCity(created.id);
      }

      // Redirect to "Ver menús" instead of just clearing the form in place — on a long form, an
      // inline message above the fold goes unseen while every field blanks out, which reads as
      // "perdí lo que cargué" even though the draft did save. Landing on the list with the new
      // menu visible there is confirmation nobody can miss; the toast survives the navigation
      // (it's a module-level store, not this page's state) so it still shows up on arrival.
      // Saved for real, so the local draft has done its job — dropping it here (rather than on
      // unmount) is what keeps the next new week from starting on top of this one.
      clearOfferingsDraft();
      clearPricesDraft();
      clearIntuitivoDraft();
      showToast(
        options.alsoPublish
          ? `Semana "${payload.alias}" publicada en todas las localidades.`
          : `Menú "${payload.alias}" guardado como borrador.`,
      );

      /*
       * Publicar una semana es exactamente cuando la anterior dejó de estar en curso, así que es el
       * momento de preguntar por ella. Sólo al publicar: un borrador no reemplaza a nada todavía.
       */
      if (options.alsoPublish) {
        const pending = await periodsPendingClose(created.cycle.id);
        if (pending.length > 0) {
          setToClose(pending);
          return;
        }
      }
      await navigate('/app/menus');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No pudimos guardar el menú.');
    }
  }

  async function submitMenu(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await saveMenu(new FormData(event.currentTarget), { alsoPublish: false });
  }

  async function saveAndPublish(formElement: HTMLFormElement) {
    setPublishing(true);
    try {
      await saveMenu(new FormData(formElement), { alsoPublish: true });
    } finally {
      setPublishing(false);
    }
  }

  if (failed) return <DashboardFailed label="el menú" />;
  if (!profile) return <DashboardLoading />;
  if (loading) return <DashboardLoading />;

  // Ajustando una revisión de una ciudad: los platos y precios son suyos, el nombre y las fechas
  // de la semana no. Se dejan de sólo lectura y no deshabilitados para que sigan viajando en el
  // envío tal como están —el servidor los compara y rechaza si difieren— y para que se puedan leer.
  const cycleLocked = Boolean(editingMenu && editingMenu.operatingSiteId !== null);

  if (!profile.permissions.includes('production.generate')) {
    return (
      <DashboardShell profile={profile} onLogout={() => void logout()}>
        <section className="dashboard-panel">
          <h1 className="text-2xl font-semibold text-forest">Configurar la semana</h1>
          <p className="mt-3 text-ink-muted">Tu usuario no tiene permiso para crear menús.</p>
        </section>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <DeskWorkNotice can="podés revisar el menú vigente; armarlo pide varios campos a la vez." />
      <section className="dashboard-panel">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="dashboard-kicker">Menús</p>
            <h1 className="text-2xl font-semibold text-forest">
              {editingMenu
                ? `Editar ${editingMenu.cycle.alias}${editingMenu.operatingSiteName ? ` · ${editingMenu.operatingSiteName}` : ''}`
                : 'Configurar la semana'}
            </h1>
          </div>
          <Link className="button button-secondary" to="/app/menus">
            Períodos
          </Link>
        </header>

        {message ? (
          <p className="screen-notice mt-5" ref={messageRef} role="alert">
            {message}
          </p>
        ) : null}

        <form
          className="operation-card mt-6 max-w-2xl"
          ref={formRef}
          onSubmit={(event) => void submitMenu(event)}
        >
          {draftRestored ? <DraftNotice onDiscard={clearWeekDraft} /> : null}
          {cycleLocked ? (
            /* El nombre vive en el ciclo de venta, que es uno solo para todas las localidades: se
               muestra, porque ubica, pero se cambia en la semana general. Las fechas, en cambio,
               pueden ser propias de la ciudad (2026-11-16). */
            <p className="intake-rule mb-4">
              Estás ajustando <strong>{editingMenu?.operatingSiteName}</strong>. Las fechas que
              cambies acá valen sólo para esta ciudad; el nombre se cambia en la semana general.
            </p>
          ) : null}
          {editingMenu && ownDatesLabel(editingMenu.cycle.ownDates) ? (
            <p className="screen-notice mb-4" role="status">
              Una o más fechas de {editingMenu.operatingSiteName} difieren de las demás ciudades:{' '}
              {ownDatesLabel(editingMenu.cycle.ownDates)}.
            </p>
          ) : null}
          {editingMenu && !cycleLocked && editingMenu.cycle.sitesWithOwnDates?.length ? (
            <p className="screen-notice mb-4" role="status">
              {editingMenu.cycle.sitesWithOwnDates.join(', ')}{' '}
              {editingMenu.cycle.sitesWithOwnDates.length === 1 ? 'tiene' : 'tienen'} fechas
              propias: lo que cambies acá no les cambia esas fechas.
            </p>
          ) : null}
          <div className="form-grid">
            <label className="field field-wide">
              Alias de la semana
              <input
                defaultValue={editingMenu?.cycle.alias}
                name="alias"
                placeholder="Ej. Semana 34 · 24 al 28 de agosto"
                readOnly={cycleLocked}
                required
              />
            </label>
            <label className="field">
              Apertura
              <DateTimeInput
                defaultValue={editingMenu ? isoToLocalInput(editingMenu.cycle.openAt) : undefined}
                name="openAt"
                required
              />
            </label>
            <label className="field">
              Parcial de cocina
              <DateTimeInput
                defaultValue={
                  editingMenu
                    ? isoToLocalInput(editingMenu.cycle.partialKitchenCutoffAt)
                    : undefined
                }
                name="partialKitchenCutoffAt"
                required
              />
            </label>
            <label className="field">
              Cierre
              <DateTimeInput
                defaultValue={editingMenu ? isoToLocalInput(editingMenu.cycle.closeAt) : undefined}
                name="closeAt"
                required
              />
            </label>
          </div>

          <fieldset className="mt-5 rounded-2xl border border-forest/10 p-4">
            <legend className="px-2 text-sm font-bold text-forest">Precios por tamaño</legend>
            <p className="mb-3 text-sm text-ink-muted">
              El precio depende del tamaño, no de la variedad: todas las variedades de un mismo
              tamaño valen igual esta semana.
            </p>
            <div className="form-grid">
              {sizePrices.map((price, index) => (
                <label className="field" key={index}>
                  Precio de {price.sizeName || `tamaño ${index + 1}`} en ARS
                  <input
                    min="0"
                    onChange={(event) =>
                      setSizePrices((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, unitPrice: event.target.value } : item,
                        ),
                      )
                    }
                    step="0.01"
                    type="number"
                    value={price.unitPrice}
                  />
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-5 grid gap-4">
            {offerings.map((offering, index) => (
              <fieldset className="rounded-2xl border border-forest/10 p-4" key={index}>
                <legend className="px-2 text-sm font-bold text-forest">Variedad {index + 1}</legend>
                <p className="mb-3 text-sm text-ink-muted">
                  Se carga una vez: sale disponible en todos los tamaños definidos arriba.
                </p>
                <div className="form-grid">
                  <label className="field">
                    Abreviatura
                    <input
                      maxLength={16}
                      onChange={(event) =>
                        setOfferings((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, familyAbbreviation: event.target.value.toUpperCase() }
                              : item,
                          ),
                        )
                      }
                      placeholder="KETO"
                      value={offering.familyAbbreviation ?? ''}
                    />
                    <small className="field-hint">Va en el pie de la etiqueta de cocina.</small>
                  </label>
                  <label className="field field-wide">
                    Variedad
                    <input
                      onChange={(event) =>
                        setOfferings((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, familyName: event.target.value }
                              : item,
                          ),
                        )
                      }
                      required
                      value={offering.familyName}
                    />
                  </label>
                  <label className="field field-wide">
                    Cinco platos, uno por línea
                    <textarea
                      onChange={(event) =>
                        setOfferings((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, dishes: event.target.value } : item,
                          ),
                        )
                      }
                      required
                      rows={5}
                      value={offering.dishes}
                    />
                    <small className="field-hint">
                      El acompañamiento va después de una barra: «Wraps de pechuga / Tortilla de
                      brócoli». En la etiqueta de cocina sale debajo, en cursiva.
                    </small>
                  </label>
                  <label className="field field-wide">
                    Descripción (opcional, se muestra al cliente)
                    <textarea
                      onChange={(event) =>
                        setOfferings((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, description: event.target.value }
                              : item,
                          ),
                        )
                      }
                      rows={2}
                      value={offering.description}
                    />
                  </label>
                </div>
              </fieldset>
            ))}
          </div>

          <fieldset className="mt-5 rounded-2xl border border-forest/10 p-4">
            <legend className="px-2 text-sm font-bold text-forest">Menú personalizado</legend>
            <label className="flex items-center gap-2 text-sm text-ink-muted">
              <input
                checked={includeIntuitivo}
                onChange={(event) => setIncludeIntuitivo(event.target.checked)}
                type="checkbox"
              />
              Incluir Menú especial esta semana (el cliente elige cinco platos del universo
              publicado para su tamaño; el nombre y la existencia de esta variedad no se editan
              acá). Qué operaciones lo ofrecen se decide por ciudad en{' '}
              <Link className="underline" to="/app/ajustes/menu">
                Ajustes → Menú personalizado
              </Link>
              .
            </label>
            {includeIntuitivo ? (
              <label className="field mt-3 max-w-xs">
                Abreviatura del Menú especial
                <input
                  maxLength={16}
                  onChange={(event) => setIntuitivoAbbreviation(event.target.value.toUpperCase())}
                  placeholder="ESPECIAL"
                  value={intuitivoAbbreviation}
                />
              </label>
            ) : null}
          </fieldset>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              className="button button-secondary"
              onClick={() => setOfferings((current) => [...current, emptyOffering()])}
              type="button"
            >
              Agregar opción
            </button>
            {offerings.length > 1 ? (
              <button
                className="button button-secondary"
                onClick={() => setOfferings((current) => current.slice(0, -1))}
                type="button"
              >
                Quitar última
              </button>
            ) : null}
            <button className="button button-primary" disabled={publishing} type="submit">
              {editingMenu ? 'Guardar cambios' : 'Guardar borrador'}
            </button>
            {!editingMenu ? (
              <button
                className="button button-primary"
                disabled={publishing}
                onClick={() => {
                  if (formRef.current) void saveAndPublish(formRef.current);
                }}
                type="button"
              >
                {publishing ? 'Publicando…' : 'Guardar y publicar'}
              </button>
            ) : null}
          </div>
        </form>
      </section>

      {toClose.length > 0 ? (
        <ClosePeriodsDialog
          onConfirm={closeChosen}
          onSkip={() => {
            setToClose([]);
            void navigate('/app/menus');
          }}
          periods={toClose}
          siteName={closeSiteName}
        />
      ) : null}
    </DashboardShell>
  );
}
