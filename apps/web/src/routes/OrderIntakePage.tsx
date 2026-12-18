import { bagCount, compareSizes, isNoCharge, NO_CHARGE_PAYMENT_CODE } from '@verdeo/orders';
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { ActionButton } from '../components/ActionButton.js';
import { AddressMap } from '../components/AddressMap.js';
import { LocateOrderControl } from '../components/LocateAddress.js';
import { AfterSaveDialog } from '../components/AfterSaveDialog.js';
import { CancelOrderDialog } from '../components/CancelOrderDialog.js';
import { ColumnPicker } from '../components/ColumnPicker.js';
import { ConfirmDialog } from '../components/ConfirmDialog.js';
import { DashboardShell } from '../components/DashboardShell.js';
import { StockAvailablePanel, type StockSale } from '../components/StockAvailablePanel.js';
import { StockLotsPicker } from '../components/StockLotsPicker.js';
import { StockSaleOption } from '../components/StockSaleOption.js';
import { stockItemsPayload, type StockLot, type StockPicks } from '../lib/stockLots.js';
import { type OrderListSummary, sourceLabel } from '../lib/orderColumns.js';
import { rememberOrderList } from '../lib/orderNavigation.js';
import { DashboardFailed, DashboardLoading } from '../components/DashboardStatus.js';
import { DataTable } from '../components/DataTable.js';
import { OrderDetailDialog } from '../components/OrderDetailDialog.js';
import { ActionMenu } from '../components/ActionMenu.js';
import { DispatchTodayBanner } from '../components/DispatchTodayBanner.js';
import { DuplicateOrdersPanel } from '../components/DuplicateOrdersPanel.js';
import { InboundEmailsPanel } from '../components/InboundEmailsPanel.js';
import { OrderEditDialog } from '../components/OrderEditDialog.js';
import { recentPeriods } from '../lib/recentPeriods.js';
import { OrderImportDialog } from '../components/OrderImportDialog.js';
import type { CustomerPrefill } from '../lib/customerPrefill.js';
import {
  paymentMethodLabel,
  paymentOptionsWithSplit,
  paymentSelectValue,
  SPLIT_CHOICE,
  usePaymentMethods,
  isNoChargeChoice,
} from '../lib/paymentMethods.js';
import { cashAmountOf } from '../lib/paymentStatus.js';
import {
  defaultSplitMethods,
  parseMoneyInput,
  SplitPaymentDialog,
} from '../components/SplitPaymentDialog.js';
import { orderRowActions, type OrderRowActionKey } from '../lib/orderRowActions.js';
import {
  matchMenuOffering,
  menuNameKey,
  orderItemsSummary,
  planRepeat,
} from '../lib/orderRepeat.js';
import { DraftNotice } from '../components/DraftNotice.js';
import { EmptyState } from '../components/EmptyState.js';
import { ReasonDialog } from '../components/ReasonDialog.js';
import { ErrorNotice } from '../components/ErrorNotice.js';
import { IntuitivoDishPicker } from '../components/IntuitivoDishPicker.js';
import {
  DeliveryDayPicker,
  type DeliveryOption,
  useDeliveryOptions,
  weekdayName,
} from '../components/DeliveryDayPicker.js';
import {
  deliveryDateFor,
  formatDateNumeric,
  formatDayHeading,
  todayInOperation,
} from '../lib/dates.js';
import { routeSheetLink, type DayRoute } from '../lib/routeSheetLink.js';
import { apiRequest, storedOperatingSiteId } from '../lib/api.js';
import { AppearanceContext } from '../lib/appearanceContext.js';
import { describeResponse, type AppError } from '../lib/errors.js';
import {
  buildOrderColumns,
  ORDER_COLUMNS,
  orderRowTone,
  readStoredColumns,
  writeStoredColumns,
  type OrderColumn,
} from '../lib/orderColumns.js';
import { PeriodPicker } from '../components/PeriodPicker.js';
import { currentPeriod, periodsFromMenus, type Period } from '../lib/periods.js';
import {
  chooseWorkingPeriod,
  startingPeriod,
  useReturnToCurrentPeriod,
} from '../lib/workingPeriod.js';
import { showToast } from '../lib/toast.js';
import { useNarrowViewport } from '../lib/useNarrowViewport.js';
import {
  dishLabel,
  errorMessage,
  formatMoney,
  menusForAmbientScope,
  offeringsForPicking,
  orderStatusLabel,
  type CustomerSummary,
  type OrderSummary,
  type PickedDish,
  type WeeklyMenu,
} from '../lib/operations.js';
import { useDashboardProfile } from '../lib/useDashboardProfile.js';
import { useOrderFormSettings } from '../lib/useOrderFormSettings.js';
import { useFormDraft } from '../lib/useFormDraft.js';
import {
  cartItemsPayload,
  cartTotalMinor,
  linesToSubmit,
  pendingCartLine,
  splitPendingLine,
  type CartLine,
} from '../lib/orderCart.js';
import { usePersistedState } from '../lib/usePersistedState.js';
import { DateInput } from '../components/DateInputs.js';

// Ya se cocinó: al cancelarlo se puede pasar a stock (2026-10-25).
const COOKED: readonly string[] = ['CONFIRMED', 'READY', 'DELIVERED'];

/**
 * Qué se ve de cada pedido en la cola de trabajo.
 *
 * Menos que en "Ver pedidos" a propósito: acá no se consulta, se decide si confirmar o cancelar. El
 * número de pedido queda disponible pero apagado —sirve para citarlo, no para reconocerlo—; lo que
 * identifica la fila es el nombre, y lo que se necesita a mano para terminar de acordarlo es el
 * WhatsApp.
 */
const DEFAULT_COLUMNS = [
  'cliente',
  'whatsapp',
  'pedido',
  'estado',
  'total',
  'cobrado',
  'entrega',
  'acciones',
];

const COLUMNS_KEY = 'verdeo-intake-columns';
const BY_DELIVERY_KEY = 'verdeo-intake-by-delivery';

function readByDelivery(): boolean {
  try {
    return window.localStorage.getItem(BY_DELIVERY_KEY) === '1';
  } catch {
    return false;
  }
}

/** Sólo claves y candados: los botones se arman en el render, donde están los permisos. */
const INTAKE_CATALOGUE: readonly { key: string; locked?: boolean }[] = [
  ...ORDER_COLUMNS,
  { key: 'acciones', locked: true },
];

/**
 * Cómo se llama cada campo para una persona.
 *
 * Un aviso que dice "deliveryAddress" no ayuda a nadie. Se declara acá y no se lee del DOM porque
 * la etiqueta de un `select` incluye su valor y saldría "Medio de pago Transferencia".
 */
const FIELD_LABELS: Record<string, string> = {
  deliveryAddress: 'la dirección de entrega',
  menuId: 'el período',
  newCustomerDisplayName: 'el nombre del cliente nuevo',
  offeringFamily: 'la variedad',
  offeringId: 'la variedad',
  offeringSize: 'el tamaño',
  paymentExpectation: 'el medio de pago',
  quantityUnits: 'las unidades',
  source: 'el origen del pedido',
};

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

/** "Tomar y confirmar pedidos": the operational screen — a compact intake form plus every order
 * still in motion (draft through ready) with its next action. Browsing the full history lives in
 * "Ver pedidos" instead, so this screen stays short. */
/**
 * Los estados que esperan que alguien haga algo.
 *
 * Es el recorte con el que se trabaja durante la semana, y ahora lo resuelve el servidor: filtrarlo
 * acá después de paginar dejaba páginas enteras vacías —de treinta pedidos traídos podían ser
 * treinta entregados— y escondía trabajo pendiente.
 */
const PENDING_STATUSES = 'DRAFT,CONFIRMED,READY';
const PENDING_FILTER = 'PENDIENTES';
const STATUS_OPTIONS = ['DRAFT', 'CONFIRMED', 'DELIVERED', 'CANCELLED'] as const;

/**
 * "Pedidos": una sola pantalla para tomar, confirmar, buscar y cobrar.
 *
 * Eran dos —"Tomar y confirmar pedidos" y "Ver pedidos"— con la misma tabla, las mismas columnas
 * configurables y el mismo Excel, y cada una con la mitad de las herramientas: en una se confirmaba
 * pero no se podía buscar, en la otra se buscaba pero no se podía confirmar el borrador que estabas
 * viendo. Ahora es la misma pantalla con dos puntos de entrada: la cola de la semana (con el
 * formulario a mano) y el historial completo.
 *
 * `?search=` sigue funcionando como enlace directo a un pedido —una tarjeta de chat apunta acá con
 * su número—, y `?cycleId=` abre una semana puntual.
 */
export function OrderIntakePage() {
  const { failed, logout, profile } = useDashboardProfile();
  const narrow = useNarrowViewport();
  const [searchParams] = useSearchParams();
  const [permissions, setPermissions] = useState<string[]>([]);
  const [menus, setMenus] = useState<WeeklyMenu[]>([]);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  // El orden de la lista, para "Anterior" y "Siguiente" en el detalle de un pedido.
  useEffect(() => {
    rememberOrderList(orders);
  }, [orders]);
  const paymentMethods = usePaymentMethods();
  const canConfirm = permissions.includes('orders.confirm');
  const canDelete = permissions.includes('orders.delete');
  /*
   * Las hojas de ruta de los días a la vista, para el enlace de la cabecera de cada día
   * (2026-11-28). Un solo pedido por carga, con el rango de fechas de la lista.
   */
  const canReadRoutes = permissions.includes('routes.read');
  const canManageRoutes = permissions.includes('routes.manage');
  const [dayRoutes, setDayRoutes] = useState<DayRoute[]>([]);
  const today = todayInOperation();
  // Hasta hoy: los días futuros no llevan enlace.
  const routeDays = useMemo(
    () =>
      orders
        .map((order) => order.deliveryDate)
        .filter((day): day is string => Boolean(day) && day <= today)
        .sort(),
    [orders, today],
  );
  const routesFrom = routeDays[0] ?? null;
  const routesTo = routeDays[routeDays.length - 1] ?? null;
  useEffect(() => {
    if (!canReadRoutes || !routesFrom || !routesTo) return;
    let cancelled = false;
    const params = new URLSearchParams({ from: routesFrom, to: routesTo });
    void apiRequest(`/api/v1/delivery/routes?${params.toString()}`).then(async (response) => {
      if (!response.ok || cancelled) return;
      setDayRoutes(((await response.json()) as { items: DayRoute[] }).items);
    });
    return () => {
      cancelled = true;
    };
  }, [canReadRoutes, routesFrom, routesTo]);
  const [message, setMessage] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const draft = useFormDraft(formRef, 'order-intake', formOpen);
  /*
   * Los renglones del pedido viven acá y no en el formulario.
   *
   * `useFormDraft` guarda los campos del DOM, que no puede representar una lista que crece y
   * se achica. Es la misma razón por la que el armador de menús usa esto para sus variedades.
   */
  const [cart, setCart, clearStoredCart] = usePersistedState<CartLine[]>('order-intake-cart', []);
  const [selectedMenuId, setSelectedMenuId] = useState('');
  // "Sale del stock": el pedido es una venta de oportunidad (STOCK_PLAN.md, fase 2).
  const [fromStock, setFromStock] = useState(false);
  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [selectedDishes, setSelectedDishes] = useState<PickedDish[]>([]);
  /* Las unidades, en el estado: sin esto no hay total que mostrar al pie del formulario. */
  const [units, setUnits] = useState(1);
  // Número del pedido recién guardado: mientras haya uno, el diálogo pregunta qué sigue.
  const [savedNumber, setSavedNumber] = useState<string | null>(null);
  // Si el último guardado salió confirmado, para decirlo en el diálogo.
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  // Qué resultado de la búsqueda de clientes está marcado, para elegirlo con Enter.
  const [customerActive, setCustomerActive] = useState(0);
  // El último pedido del cliente elegido, para ofrecer repetirlo.
  const [lastOrder, setLastOrder] = useState<OrderSummary | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [pasteBusy, setPasteBusy] = useState(false);

  // "Nuevo cliente" (quick alta) vs "Buscar cliente" (by name/number) — a client is picked before
  // the rest of the order form matters, so this drives what `customerId` ends up as on submit.
  const [customerMode, setCustomerMode] = useState<'new' | 'search'>('search');
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerResults, setCustomerResults] = useState<CustomerSummary[]>([]);
  const [customerSearching, setCustomerSearching] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);
  /*
   * El domicilio, en el estado y no suelto en el formulario: al elegir un cliente se completa con
   * el que ya tiene cargado. Se puede pisar a mano —una entrega puntual a otra dirección— y por eso
   * es un campo de texto y no una lista cerrada.
   */
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryAddressLine2, setDeliveryAddressLine2] = useState('');
  /*
   * Las zonas de la ciudad: una dirección nueva queda en la ficha del cliente, y para eso necesita
   * zona. Con una sola se usa ésa; con varias, se elige acá.
   */
  const [zones, setZones] = useState<{ displayName: string; id: string }[]>([]);
  const [addressZoneId, setAddressZoneId] = useState('');
  useEffect(() => {
    const siteId = storedOperatingSiteId();
    if (!siteId) return;
    let active = true;
    void apiRequest('/api/v1/zones')
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as {
          items: { active?: boolean; displayName: string; id: string; operatingSiteId: string }[];
        };
        if (active) {
          setZones(
            body.items.filter((zone) => zone.operatingSiteId === siteId && zone.active !== false),
          );
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  const [addressHint, setAddressHint] = useState('');
  const [zoneHint, setZoneHint] = useState('');
  const [slotHint, setSlotHint] = useState('');
  const [savedToLocate, setSavedToLocate] = useState<{ address: string; id: string } | null>(null);
  /** Dónde queda el domicilio del cliente elegido, si está ubicado: se muestra en un mapa chico. */
  const [addressPoint, setAddressPoint] = useState<{
    address: string;
    latitude: number;
    longitude: number;
  } | null>(null);
  /** La zona que se completó sola: si se cambia de cliente sin tocarla, se reemplaza por la del nuevo. */
  const autoZone = useRef('');
  /** Lo mismo para la franja horaria. */
  const autoSlot = useRef('');
  /** Medio de pago y origen que se completaron solos con el último pedido (2026-12-08). */
  const autoPayment = useRef('');
  const autoSource = useRef('');

  const loadedOnce = useRef(false);
  const [loading, setLoading] = useState(true);
  // El pedido que se está por cancelar: mientras haya uno, el diálogo pide el motivo.
  const [cancelling, setCancelling] = useState<OrderSummary | null>(null);
  /*
   * El pedido que se está por revertir.
   *
   * Marcar listo un lote es la acción más fácil de disparar de más, y hasta ahora volver atrás una
   * fila pedía tocar la base. El permiso existía desde el principio; lo que faltaba era el botón.
   */
  const [reverting, setReverting] = useState<OrderSummary | null>(null);
  const [deleting, setDeleting] = useState<OrderSummary | null>(null);
  // Cambiar el cobro pide confirmación, en los dos sentidos (2026-10-23): un tilde suelto no se
  // nota y deja a alguien como que pagó, o como que debe.
  const [paying, setPaying] = useState<OrderSummary | null>(null);
  // Pago dividido (2026-11-17): la ventana para dividir, y el tilde de una parte.
  const [splitting, setSplitting] = useState<OrderSummary | null>(null);
  const [payingPart, setPayingPart] = useState<{ order: OrderSummary; part: number } | null>(null);
  // Pedidos tildados para borrar de a varios (2026-11-17), como en una casilla de correo.
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  /*
   * "Editar fechas" (2026-11-18): los pedidos tildados para cambiarles la fecha juntos, las fechas
   * de reparto de cada menú (las de su ciudad), y si hay un cambio en curso.
   */
  const [dateBatch, setDateBatch] = useState<ReadonlySet<string>>(() => new Set());
  const [dateOptions, setDateOptions] = useState<Record<string, DeliveryOption[]>>({});
  const requestedDateMenus = useRef(new Set<string>());
  const [movingDates, setMovingDates] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  // Lo elegido del stock de períodos anteriores (STOCK_LOTS_PLAN.md) y los lotes que se pueden
  // vender con el menú elegido.
  const [stockPicks, setStockPicks] = useState<StockPicks>(new Map());
  const [stockLots, setStockLots] = useState<(StockLot & { offeringId: string })[]>([]);
  // Sube con cada pedido guardado, para que "Stock disponible" vuelva a mirar lo que queda.
  const [stockVersion, setStockVersion] = useState(0);
  /** El pedido que se está mirando en la ficha. Es el de la lista: no se vuelve a pedir nada. */
  const [viewing, setViewing] = useState<OrderSummary | null>(null);
  // "Editar" del menú ⋯: un modal encima de la lista, ya en edición (2026-12-08).
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  // La zona cuyo lote se está marcando: deshabilita todos los botones mientras corre, para que dos
  // clics seguidos no manden la misma tanda dos veces.
  // La zona elegida en la barra del pie para marcar lista.
  /*
   * Sobre qué semana trabaja la cola.
   *
   * `null` es "todavía no se resolvió"; la primera carga lo fija en el período actual. Es una cola
   * de trabajo: sin esto, un borrador que alguien dejó a medias hace tres semanas se queda acá para
   * siempre.
   */
  const [periods, setPeriods] = useState<Period[]>([]);
  const [periodId, setPeriodId] = useState<string | null>(null);
  // El filtro de estado: vacío es todos, PENDIENTES es el recorte de trabajo, o un estado puntual.
  // Abre por lo que espera trabajo; llegar con ?search= abre el histórico, que es lo que se busca.
  const [statusFilter, setStatusFilter] = useState(() =>
    searchParams.get('search') ? '' : PENDING_FILTER,
  );
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') ?? '');
  // Lo que se tipea y lo que se consulta son dos cosas: sin el retardo, cada tecla es un pedido.
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const navigate = useNavigate();
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingMoreRef = useRef<string | null>(null);
  const cursorRef = useRef<string | null>(null);
  const listEndRef = useRef<HTMLDivElement>(null);
  // Los totales de todo lo filtrado, para el pie cuando la lista está partida (2026-10-28).
  const [listSummary, setListSummary] = useState<OrderListSummary | null>(null);
  // Qué pasó, qué hacer y si tiene sentido reintentar, separado de las confirmaciones.
  const [error, setError] = useState<AppError | null>(null);
  const [byDelivery, setByDelivery] = useState(readByDelivery);
  const [noChargeFor, setNoChargeFor] = useState<OrderSummary | null>(null);
  // Sólo muestra el motivo y el $0: al guardar manda lo que dice el formulario.
  const [noChargeChosen, setNoChargeChosen] = useState(false);
  // "Dividido" en el alta (2026-11-17): pide cuánto va en efectivo.
  const [splitChosen, setSplitChosen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<string[]>(() =>
    readStoredColumns(COLUMNS_KEY, DEFAULT_COLUMNS, INTAKE_CATALOGUE),
  );
  // Si esta ciudad pide indicaciones alimentarias. Vienen apagadas: se pidió sacarlas.
  const { dietaryInstructionsEnabled } = useOrderFormSettings({ siteId: storedOperatingSiteId() });

  const loadData = useCallback(async () => {
    if (!profile) return;
    if (!loadedOnce.current) setLoading(true);
    setPermissions(profile.permissions);

    /*
     * Los menús se piden primero y no en paralelo con los pedidos, a propósito.
     *
     * La cola tiene que salir filtrada por período, y para eso hay que saber cuál es antes de
     * pedirla. Filtrar del lado del cliente no alcanzaría: la lista viene paginada de a treinta, y
     * con doscientos treinta pedidos históricos la primera página podría no traer ni uno de la
     * semana actual — la cola se vería vacía teniendo trabajo pendiente.
     */
    const menuResponse = profile.permissions.some((permission) =>
      ['orders.read', 'production.read'].includes(permission),
    )
      ? await apiRequest('/api/v1/menus')
      : null;

    let queueCycleId = periodId;
    if (menuResponse?.ok) {
      const allMenus = ((await menuResponse.json()) as { items: WeeklyMenu[] }).items;
      const loadedMenus = menusForAmbientScope(allMenus, storedOperatingSiteId());
      setMenus(loadedMenus);
      setSelectedMenuId(
        (current) =>
          current ||
          loadedMenus.find((menu) => menu.status === 'PUBLISHED')?.id ||
          loadedMenus[0]?.id ||
          '',
      );
      const list = periodsFromMenus(allMenus, storedOperatingSiteId());
      setPeriods(list);
      /*
       * La primera carga elige el período actual; después manda lo que el operador haya elegido.
       * `?cycleId=` gana: se llega ahí desde un pedido para ver el resto de su semana, sea o no la
       * actual.
       */
      if (queueCycleId === null) {
        queueCycleId = searchParams.get('cycleId') ?? startingPeriod(list)?.id ?? '';
        // Abrir en un período anterior es como elegirlo: ahí no hay cola de pendientes que mirar.
        if (queueCycleId !== (currentPeriod(list)?.id ?? '')) {
          setStatusFilter((filter) => (filter === PENDING_FILTER ? '' : filter));
        }
      }
      setPeriodId(queueCycleId);
    }

    /*
     * Un pedido puntual puede ser de cualquier semana: llegar buscando abre el histórico entero,
     * porque si no el enlace no encuentra nada justo cuando apunta a algo viejo.
     */
    const params = new URLSearchParams();
    if (queueCycleId && !search.trim()) params.set('cycleId', queueCycleId);
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter === PENDING_FILTER) params.set('statuses', PENDING_STATUSES);
    else if (statusFilter) params.set('status', statusFilter);
    // Agrupada por día, las páginas vienen por fecha de entrega: si no, "Cargar más" trae días anteriores arriba.
    if (byDelivery) params.set('sort', 'delivery');

    const orderResponse = profile.permissions.includes('orders.read')
      ? await apiRequest(`/api/v1/orders?${params.toString()}`)
      : null;
    if (orderResponse?.ok) {
      const body = (await orderResponse.json()) as {
        items: OrderSummary[];
        nextCursor: string | null;
        summary?: OrderListSummary | null;
      };
      setOrders(body.items);
      setNextCursor(body.nextCursor);
      setListSummary(body.summary ?? null);
      setError(null);
    } else if (orderResponse) {
      setError(await describeResponse(orderResponse));
    }

    loadedOnce.current = true;
    setLoading(false);
  }, [byDelivery, periodId, profile, search, searchParams, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput), 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    void loadData().catch((error: unknown) => {
      setLoading(false);
      setMessage(error instanceof Error ? error.message : 'No pudimos cargar los pedidos.');
    });
  }, [loadData]);

  /*
   * Después de cambiar un pedido: la lista y también "Stock disponible" (2026-12-18). Antes sólo lo
   * renovaba Nuevo pedido, y lo vendido desde Editar seguía figurando arriba.
   */
  async function reloadAfterChange() {
    setStockVersion((current) => current + 1);
    await loadData();
  }

  /**
   * La página siguiente, agregada abajo.
   *
   * Con `cursor` el servidor sigue desde el último pedido traído; las filas ya cargadas se
   * conservan para no perder de vista la fila donde estabas.
   */
  async function loadMore(cursor: string) {
    // Una sola página a la vez: el scroll avisa muchas veces seguidas.
    if (loadingMoreRef.current === cursor) return;
    loadingMoreRef.current = cursor;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({ cursor });
      if (periodId && !search.trim()) params.set('cycleId', periodId);
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter === PENDING_FILTER) params.set('statuses', PENDING_STATUSES);
      else if (statusFilter) params.set('status', statusFilter);
      if (byDelivery) params.set('sort', 'delivery');
      const response = await apiRequest(`/api/v1/orders?${params.toString()}`);
      // Si mientras tanto cambió el filtro, la lista volvió a empezar: esta página ya no va.
      if (cursorRef.current !== cursor) return;
      if (!response.ok) {
        setError(await describeResponse(response));
        return;
      }
      const body = (await response.json()) as {
        items: OrderSummary[];
        nextCursor: string | null;
      };
      setOrders((current) => [...current, ...body.items]);
      setNextCursor(body.nextCursor);
    } finally {
      loadingMoreRef.current = null;
      setLoadingMore(false);
    }
  }
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  cursorRef.current = nextCursor;

  /*
   * La lista se carga sola al bajar (2026-12-03): cuando el final asoma, pide los 30 siguientes,
   * y así hasta el último. Como en Clientes, escucha cualquier scroll (la página o la tabla) y no
   * un IntersectionObserver, que en una pestaña en segundo plano no avisa. El botón queda por si
   * el scroll no alcanza (una lista corta en una pantalla alta se completa sola igual).
   */
  useEffect(() => {
    if (!nextCursor) return;
    const check = () => {
      const end = listEndRef.current;
      if (!end) return;
      let bottom = window.innerHeight;
      for (let node = end.parentElement; node; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflowY;
        if (
          (overflow === 'auto' || overflow === 'scroll') &&
          node.scrollHeight > node.clientHeight
        ) {
          bottom = Math.min(bottom, node.getBoundingClientRect().bottom);
          break;
        }
      }
      if (end.getBoundingClientRect().top < bottom + 400) void loadMoreRef.current(nextCursor);
    };
    document.addEventListener('scroll', check, { capture: true, passive: true });
    check();
    return () => document.removeEventListener('scroll', check, { capture: true });
  }, [nextCursor]);

  /** El tilde de cobrado, en la misma lista. Actualiza la fila en el lugar: recargar la lista
   * paginada devolvería al principio y perdería de vista justo la fila recién tildada. */
  /** Cambiar el medio de pago desde la lista, sin abrir el pedido. */
  async function changePayment(order: OrderSummary, value: string, reason?: string) {
    if (value === SPLIT_CHOICE) {
      setSplitting(order);
      return;
    }
    // "Sin pago" pide el motivo antes de guardar: es lo que explica por qué ese pedido da $0.
    if (reason === undefined && isNoChargeChoice(value, paymentMethods)) {
      setNoChargeFor(order);
      return;
    }
    const response = await apiRequest(`/api/v1/orders/${order.id}`, {
      body: JSON.stringify({
        paymentExpectation: value,
        ...(reason === undefined
          ? {}
          : { notes: [order.notes, `Sin pago: ${reason}`].filter(Boolean).join(' · ') }),
      }),
      method: 'PATCH',
    });
    if (!response.ok) {
      setError(await describeResponse(response));
      return;
    }
    const updated = (await response.json()) as OrderSummary;
    setOrders((current) =>
      current.map((row) =>
        row.id === updated.id
          ? {
              ...row,
              notes: updated.notes,
              paidAt: updated.paidAt,
              paymentExpectation: updated.paymentExpectation,
              paymentParts: updated.paymentParts ?? [],
              totalMinor: updated.totalMinor,
            }
          : row,
      ),
    );
  }

  /**
   * "NUEVO" desde la lista, sin confirmación (2026-11-01). Vale para el cliente en el período del
   * pedido: el servidor lo marca en todos sus pedidos de ese período y devuelve cuáles cambiaron.
   */
  async function toggleNew(order: OrderSummary) {
    const response = await apiRequest(`/api/v1/orders/${order.id}/new`, {
      body: JSON.stringify({ isNew: !order.customer.isNew }),
      method: 'POST',
    });
    if (!response.ok) {
      setError(await describeResponse(response));
      return;
    }
    const { isNew, orderIds } = (await response.json()) as { isNew: boolean; orderIds: string[] };
    setOrders((current) =>
      current.map((row) =>
        orderIds.includes(row.id) ? { ...row, customer: { ...row.customer, isNew } } : row,
      ),
    );
  }

  /** El tilde de cobrado: del pedido entero o, si el pago está dividido, de una parte. */
  async function togglePaid(order: OrderSummary, part?: number) {
    const paidNow =
      part === undefined
        ? Boolean(order.paidAt)
        : Boolean(order.paymentParts?.find((row) => row.position === part)?.paidAt);
    const response = await apiRequest(`/api/v1/orders/${order.id}/paid`, {
      body: JSON.stringify({ paid: !paidNow, ...(part === undefined ? {} : { part }) }),
      method: 'POST',
    });
    if (!response.ok) {
      setError(await describeResponse(response));
      return;
    }
    const updated = (await response.json()) as OrderSummary;
    setOrders((current) =>
      current.map((row) =>
        row.id === updated.id
          ? { ...row, paidAt: updated.paidAt, paymentParts: updated.paymentParts ?? [] }
          : row,
      ),
    );
  }

  /** Dividir el pago (2026-11-17), o cambiar cómo está dividido. */
  async function saveSplit(order: OrderSummary, parts: { amountMinor?: number; method: string }[]) {
    const response = await apiRequest(`/api/v1/orders/${order.id}`, {
      body: JSON.stringify({ paymentParts: parts }),
      method: 'PATCH',
    });
    if (!response.ok) {
      setError(await describeResponse(response));
      return;
    }
    const updated = (await response.json()) as OrderSummary;
    setOrders((current) =>
      current.map((row) =>
        row.id === updated.id
          ? {
              ...row,
              paidAt: updated.paidAt,
              paymentExpectation: updated.paymentExpectation,
              paymentParts: updated.paymentParts ?? [],
              totalMinor: updated.totalMinor,
            }
          : row,
      ),
    );
    setSplitting(null);
  }

  /**
   * Borrar los pedidos tildados (2026-11-17), con un solo motivo para todos. Todo o nada: si uno
   * no se puede borrar, no se borra ninguno.
   */
  async function removePicked(reason: string) {
    setMessage('');
    const orderIds = orders.filter((order) => picked.has(order.id)).map((order) => order.id);
    const response = await apiRequest('/api/v1/orders/bulk-delete', {
      body: JSON.stringify({ orderIds, ...(reason ? { reason } : {}) }),
      method: 'POST',
      notify: false,
    });
    if (!response.ok) {
      setBulkDeleting(false);
      setMessage(await errorMessage(response));
      return;
    }
    const result = (await response.json()) as { count: number };
    setBulkDeleting(false);
    setPicked(new Set());
    showToast(
      result.count === 1 ? '1 pedido eliminado.' : `${String(result.count)} pedidos eliminados.`,
    );
    await reloadAfterChange();
  }

  const publishedMenus = menus.filter((menu) => menu.status === 'PUBLISHED');
  // Los períodos para elegir al cargar: los 8 más recientes, y el elegido aunque sea más viejo.
  const intakePeriodChoices = recentPeriods(publishedMenus, selectedMenuId, 8);
  // Lo tildado que está a la vista: un filtro nuevo no deja tildes escondidos.
  const pickedOrders = orders.filter((order) => picked.has(order.id));
  const payingPartRow = payingPart
    ? (payingPart.order.paymentParts ?? []).find((part) => part.position === payingPart.part)
    : undefined;
  const selectedMenu = menus.find((menu) => menu.id === selectedMenuId) ?? null;
  /*
   * El día de reparto, entre los de la ciudad para este menú. Arranca en el de siempre; si la
   * ciudad no tiene días configurados hay uno solo, el del cierre, y no se elige nada.
   */
  const deliveryChoices = useDeliveryOptions(selectedMenu?.id ?? null);

  const editingDates = visibleColumns.includes('editar-fechas');
  useEffect(() => {
    if (!editingDates) return;
    for (const menuId of new Set(orders.map((order) => order.menuId))) {
      if (!menuId || requestedDateMenus.current.has(menuId)) continue;
      requestedDateMenus.current.add(menuId);
      void apiRequest(`/api/v1/delivery/options?menuId=${encodeURIComponent(menuId)}`, {
        notify: false,
      })
        .then(async (response) =>
          response.ok ? ((await response.json()) as { options?: DeliveryOption[] }) : null,
        )
        .catch(() => null)
        .then((result) => {
          const options = Array.isArray(result?.options) ? result.options : [];
          setDateOptions((current) => ({ ...current, [menuId]: options }));
        });
    }
  }, [editingDates, orders]);

  /**
   * Cambiar la fecha de reparto desde la lista. Si el pedido está tildado, cambia la de todos los
   * tildados; si no, sólo la suya. Uno que no se pueda (período cerrado, por ejemplo) se dice por
   * nombre y no frena a los demás.
   */
  async function changeDeliveryDates(order: OrderSummary, date: string) {
    const targets = (
      dateBatch.has(order.id) ? orders.filter((row) => dateBatch.has(row.id)) : [order]
    ).filter((row) => row.deliveryDate !== date);
    if (targets.length === 0) return;
    setMovingDates(true);
    setMessage('');
    const moved: string[] = [];
    const failed: string[] = [];
    for (const target of targets) {
      const response = await apiRequest(`/api/v1/orders/${target.id}`, {
        body: JSON.stringify({ deliveryDate: date }),
        method: 'PATCH',
        notify: false,
      });
      const name = target.customer.displayName;
      if (!response.ok) {
        failed.push(`${name} (${(await describeResponse(response)).message})`);
        continue;
      }
      const updated = (await response.json()) as OrderSummary;
      moved.push(updated.id);
      setOrders((current) =>
        current.map((row) =>
          row.id === updated.id ? { ...row, deliveryDate: updated.deliveryDate } : row,
        ),
      );
    }
    setMovingDates(false);
    setDateBatch((current) => new Set([...current].filter((id) => !moved.includes(id))));
    if (moved.length > 0)
      showToast(
        moved.length === 1
          ? `Fecha cambiada al ${formatDateNumeric(date)}.`
          : `Fecha cambiada al ${formatDateNumeric(date)} en ${String(moved.length)} pedidos.`,
      );
    if (failed.length > 0) setMessage(`No se pudo cambiar la fecha de: ${failed.join('; ')}.`);
  }

  function dateEditColumn(column: OrderColumn): OrderColumn {
    return {
      ...column,
      render: (order: OrderSummary) => {
        const name = order.customer.displayName;
        const options = dateOptions[order.menuId] ?? [];
        // La fecha que tiene, aunque no sea uno de los días de reparto de hoy, para que se vea.
        const choices = options.some((option) => option.date === order.deliveryDate)
          ? options
          : [
              {
                date: order.deliveryDate,
                weekday: new Date(`${order.deliveryDate}T12:00:00Z`).getUTCDay(),
              },
              ...options,
            ];
        return (
          <div className="date-edit">
            <input
              aria-label={`Tildar a ${name} para cambiar la fecha junto con otros`}
              checked={dateBatch.has(order.id)}
              onChange={() =>
                setDateBatch((current) => {
                  const next = new Set(current);
                  if (next.has(order.id)) next.delete(order.id);
                  else next.add(order.id);
                  return next;
                })
              }
              type="checkbox"
            />
            <select
              aria-label={`Fecha de reparto de ${name}`}
              className="inline-select"
              disabled={movingDates || options.length === 0}
              onChange={(event) => void changeDeliveryDates(order, event.target.value)}
              title={
                options.length === 0
                  ? 'Elegí una ciudad arriba para ver sus días de reparto.'
                  : dateBatch.has(order.id) && dateBatch.size > 1
                    ? `Cambia la fecha de los ${String(dateBatch.size)} pedidos tildados.`
                    : undefined
              }
              value={order.deliveryDate}
            >
              {choices.map((option) => (
                <option key={option.date} value={option.date}>
                  {weekdayName(option.weekday)} {formatDateNumeric(option.date)}
                </option>
              ))}
            </select>
          </div>
        );
      },
    };
  }
  const [chosenDeliveryDate, setChosenDeliveryDate] = useState('');
  // "Otra fecha": una que no es día de reparto, elegida a mano (como al editar el pedido).
  const [otherDate, setOtherDate] = useState(false);
  const [customDeliveryDate, setCustomDeliveryDate] = useState('');
  const deliveryDate =
    deliveryChoices.options.find((option) => option.date === chosenDeliveryDate)?.date ??
    (deliveryChoices.defaultDate ||
      (selectedMenu ? deliveryDateFor(selectedMenu.cycle.closeAt) : ''));
  /*
   * Lo que la ciudad permite y cómo cobra los platos de más.
   *
   * Viaja con el menú: sin esto el formulario mostraría el precio del menú con siete platos
   * elegidos, y el total diría una cosa mientras el pedido sale con otra.
   */
  const intuitivoLimits = {
    pricing: selectedMenu?.intuitivoPricing ?? {
      extraDishMinor: 0,
      factorBasisPoints: 10_000,
      mode: 'proporcional' as const,
      roundingMinor: 50_000,
    },
  };

  const selectedOffering =
    selectedMenu?.offerings.find((offering) => offering.id === selectedOfferingId) ?? null;

  /**
   * Vaciar el carrito de verdad.
   *
   * El `clear` del hook borra lo guardado pero no el valor en memoria, así que por sí solo deja
   * el pedido siguiente arrancando con los renglones del anterior.
   */
  function resetCart() {
    setCart([]);
    clearStoredCart();
  }

  /** Agrega lo elegido y limpia la selección, para que lo de arriba no quede contado dos veces. */
  function addToCart() {
    const pending = pendingCartLine(selectedOffering, units, selectedDishes, intuitivoLimits);
    if (pending === null) {
      setMessage('Elegí una variedad antes de agregarla.');
      return;
    }
    if ('reason' in pending) {
      setMessage(pending.reason);
      return;
    }
    setMessage('');
    setCart((current) => [...current, pending.line]);
    setSelectedOfferingId('');
    setSelectedDishes([]);
    setUnits(1);
  }

  /** Un Intuitivo de más de seis platos, en uno por bolsa: pasan todos a la lista del pedido. */
  function splitToCart() {
    if (!selectedOffering) return;
    const lines = splitPendingLine(selectedOffering, units, selectedDishes, intuitivoLimits);
    setMessage('');
    setCart((current) => [...current, ...lines]);
    setSelectedOfferingId('');
    setSelectedDishes([]);
    setUnits(1);
  }

  const pending = pendingCartLine(selectedOffering, units, selectedDishes, intuitivoLimits);
  const pendingLineValue = pending !== null && 'line' in pending ? pending.line : null;
  const totalMinor = cartTotalMinor(cart, pending);
  const cartCurrency = cart[0]?.currency ?? pendingLineValue?.currency ?? 'ARS';

  /*
   * Variedad y tamaño, en dos desplegables.
   *
   * Era uno solo con las diez combinaciones —"Menú Real 250 · $70.000", "Menú Real 400 · $85.000"—,
   * que obliga a leer diez renglones para tomar dos decisiones. Por dentro sigue habiendo una sola
   * oferta elegida, que viaja en el campo oculto `offeringId`: el guardado no cambia.
   */
  const intakeFamilies = [
    ...new Map(
      offeringsForPicking(selectedMenu?.offerings ?? []).map(
        (offering) => [offering.familyName, offering] as const,
      ),
    ).keys(),
  ];
  const intakeSizes = [
    ...new Set((selectedMenu?.offerings ?? []).map((offering) => offering.variantName)),
  ].sort(compareSizes);

  function findIntakeOffering(familyName: string, variantName: string) {
    return selectedMenu?.offerings.find(
      (offering) => offering.familyName === familyName && offering.variantName === variantName,
    );
  }

  /*
   * Elegir una variedad completa el tamaño solo —el que ya estaba, o el primero que esa variedad
   * tenga—, así nunca queda una variedad elegida sin tamaño a medio camino. Los platos de un
   * Intuitivo se vacían sólo si cambia la variedad, no si cambia el tamaño.
   */
  function chooseIntakeFamily(familyName: string) {
    if (!familyName) {
      setSelectedOfferingId('');
      setSelectedDishes([]);
      return;
    }
    const next =
      findIntakeOffering(familyName, selectedOffering?.variantName ?? '') ??
      selectedMenu?.offerings.find((offering) => offering.familyName === familyName);
    if (!next) return;
    if (next.familyName !== selectedOffering?.familyName) setSelectedDishes([]);
    setSelectedOfferingId(next.id);
  }

  function chooseIntakeSize(variantName: string) {
    const next = findIntakeOffering(selectedOffering?.familyName ?? '', variantName);
    if (next) setSelectedOfferingId(next.id);
  }

  /**
   * "Vender" desde "Stock disponible": abre Nuevo pedido con eso ya elegido. Del período es la
   * variedad con "Sale del stock" marcado; de un período anterior, una vianda de ese lote. El resto
   * —cliente, entrega, cuántas— se completa como siempre.
   */
  function sellFromStock(sale: StockSale) {
    setSelectedMenuId(sale.menuId);
    setSelectedDishes([]);
    setUnits(1);
    if (sale.kind === 'period') {
      setSelectedOfferingId(sale.offeringId);
      setFromStock(true);
      setStockPicks(new Map());
    } else {
      setSelectedOfferingId('');
      setFromStock(false);
      setStockPicks(new Map([[sale.lot.id, 1]]));
    }
    setFormOpen(true);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }

  /**
   * Lo que vino del cliente elegido (2026-12-08): su domicilio, su último pedido y lo que se
   * completó solo con él. Al pasar a "Nuevo cliente" o tocar "Cambiar" quedaba la dirección del
   * anterior, y el pedido del cliente nuevo salía con ella. Lo escrito a mano no se toca.
   */
  function clearCustomerFields() {
    setSelectedCustomer(null);
    setLastOrder(null);
    setDeliveryAddress('');
    setDeliveryAddressLine2('');
    setAddressZoneId('');
    setAddressPoint(null);
    setAddressHint('');
    const autos: [string, { current: string }, ((hint: string) => void) | null][] = [
      ['deliveryDayText', autoZone, setZoneHint],
      ['deliveryTimeSlot', autoSlot, setSlotHint],
      ['paymentExpectation', autoPayment, null],
      ['source', autoSource, null],
    ];
    for (const [name, auto, setHint] of autos) {
      const field = formRef.current?.elements.namedItem(name);
      if (
        auto.current &&
        (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) &&
        field.value === auto.current
      ) {
        field.value = '';
      }
      auto.current = '';
      setHint?.('');
    }
  }

  /** Vaciar todo el formulario: "Limpiar" y "Cargar otro pedido" (unificados el 2026-12-08). */
  function clearIntakeForm() {
    draft.clear();
    clearCustomerFields();
    setCustomerMode('search');
    setCustomerQuery('');
    setCustomerResults([]);
    setNoChargeChosen(false);
    setSplitChosen(false);
    resetCart();
    setFromStock(false);
    setStockPicks(new Map());
    setOtherDate(false);
    setSelectedOfferingId('');
    setSelectedDishes([]);
    setUnits(1);
    setPasteText('');
    setMessage('');
  }

  /**
   * Completa el domicilio con el del cliente elegido.
   *
   * El principal activo si lo hay; si no, el primero activo. Sin domicilio cargado no pasa nada: el
   * campo queda vacío y se escribe, que es lo que se hacía siempre.
   */
  async function fillAddressFor(customerId: string) {
    setAddressHint('');
    setAddressPoint(null);
    const response = await apiRequest(`/api/v1/customers/${customerId}`);
    if (!response.ok) return;
    const detail = (await response.json()) as {
      addresses?: {
        active: boolean;
        geographicZoneId?: string;
        latitude: number | null;
        longitude: number | null;
        primary: boolean;
        unit: string | null;
        writtenAddress: string;
      }[];
    };
    const active = (detail.addresses ?? []).filter((address) => address.active);
    const chosen = active.find((address) => address.primary) ?? active[0];
    if (!chosen) {
      setAddressHint('Este cliente no tiene domicilio cargado.');
      return;
    }
    setDeliveryAddress(chosen.writtenAddress);
    setDeliveryAddressLine2(chosen.unit ?? '');
    if (chosen.geographicZoneId) fillZoneFromAddress(chosen.geographicZoneId);
    setAddressHint('Domicilio del cliente. Podés cambiarlo para esta entrega.');
    if (chosen.latitude !== null && chosen.longitude !== null) {
      setAddressPoint({
        address: chosen.writtenAddress,
        latitude: chosen.latitude,
        longitude: chosen.longitude,
      });
    }
  }

  /*
   * En Valle y Mendoza la Zona del pedido es la zona del domicilio (pedido 2026-11-18, ajuste en
   * Panel de control → Reparto): elegir el domicilio, o su zona, completa el campo. No pisa lo que
   * se escribió a mano.
   */
  function fillZoneFromAddress(zoneId: string) {
    if (!deliveryChoices.zoneFromAddress) return;
    const name = zones.find((zone) => zone.id === zoneId)?.displayName ?? '';
    const field = formRef.current?.elements.namedItem('deliveryDayText');
    if (!name || !(field instanceof HTMLInputElement)) return;
    if (field.value.trim() && field.value !== autoZone.current) return;
    autoZone.current = name;
    field.value = name;
    setZoneHint('La zona del domicilio.');
  }

  /** Elegir un cliente: su domicilio, su último pedido, y el foco a la variedad para seguir. */
  function chooseCustomer(customer: CustomerSummary) {
    setSelectedCustomer(customer);
    setCustomerResults([]);
    setCustomerActive(0);
    void fillAddressFor(customer.id);
    void loadLastOrder(customer.id);
    window.setTimeout(() => {
      formRef.current?.querySelector<HTMLSelectElement>('select[name="offeringFamily"]')?.focus();
    }, 0);
  }

  /** El pedido más reciente del cliente que no se canceló: es el que tiene sentido repetir. */
  async function loadLastOrder(customerId: string) {
    setLastOrder(null);
    const response = await apiRequest(
      `/api/v1/orders?customerId=${encodeURIComponent(customerId)}&limit=5`,
      { notify: false },
    );
    if (!response.ok) return;
    const items = ((await response.json()) as { items: OrderSummary[] }).items;
    setLastOrder(items.find((order) => order.status !== 'CANCELLED') ?? null);
    /*
     * La "Zona" que se escribe a mano (Palermo, Recoleta, "Centro") se guardaba en cada pedido pero
     * no volvía al cargar el siguiente: el domicilio sí, la zona no (pedido 2026-11-07). Se completa
     * con la del pedido más reciente que la tenga, en todas las ciudades. No pisa lo que se escribió:
     * sólo completa un campo vacío o uno que se completó solo para otro cliente.
     */
    /*
     * La franja horaria seguía el mismo camino que la zona antes del arreglo: se guardaba en el
     * pedido pero el siguiente la mostraba vacía y parecía que no se había guardado (2026-11-10).
     */
    const fill = (
      name: 'deliveryDayText' | 'deliveryTimeSlot',
      auto: { current: string },
      setHint: (hint: string) => void,
    ) => {
      const value = items.find((order) => order.status !== 'CANCELLED' && order[name]?.trim())?.[
        name
      ];
      const field = formRef.current?.elements.namedItem(name);
      if (!(field instanceof HTMLInputElement)) return;
      const untouched = !field.value.trim() || field.value === auto.current;
      if (!untouched) return;
      auto.current = value?.trim() ?? '';
      field.value = auto.current;
      setHint(value ? 'La del último pedido. Podés cambiarla para esta entrega.' : '');
    };
    if (!deliveryChoices.zoneFromAddress) fill('deliveryDayText', autoZone, setZoneHint);
    fill('deliveryTimeSlot', autoSlot, setSlotHint);
    /*
     * Medio de pago y origen (2026-12-08): se copiaban a mano o con "Repetir". Se completan con los
     * del último pedido al elegir el cliente, con la misma regla que la zona: sólo un campo vacío o
     * uno que se completó solo para otro cliente. No se copia un "sin cargo" (es de aquel pedido) ni
     * un valor que hoy no está entre las opciones (un pago dividido, un origen "web").
     */
    const last = items.find((order) => order.status !== 'CANCELLED');
    const pick = (
      name: 'paymentExpectation' | 'source',
      value: string,
      auto: { current: string },
    ) => {
      const field = formRef.current?.elements.namedItem(name);
      if (!(field instanceof HTMLSelectElement)) return;
      if (field.value && field.value !== auto.current) return;
      const available = [...field.options].some(
        (option) => !option.disabled && option.value === value,
      );
      auto.current = available ? value : '';
      field.value = auto.current;
    };
    const payment = last ? paymentSelectValue(last.paymentExpectation, paymentMethods) : '';
    pick(
      'paymentExpectation',
      payment && payment !== SPLIT_CHOICE && !isNoChargeChoice(payment, paymentMethods)
        ? payment
        : '',
      autoPayment,
    );
    pick('source', last?.source ?? '', autoSource);
  }

  /*
   * Origen, medio de pago y comentario son campos sin estado propio (los recupera el borrador del
   * formulario), así que se completan escribiendo en el campo y no en un estado de React.
   */
  function setFormField(name: string, value: string) {
    const field = formRef.current?.elements.namedItem(name);
    if (
      field instanceof HTMLInputElement ||
      field instanceof HTMLSelectElement ||
      field instanceof HTMLTextAreaElement
    ) {
      field.value = value;
    }
  }

  /**
   * Repetir lo de la última vez.
   *
   * La vianda es semanal y casi todos los pedidos son de clientes que ya pidieron: se recargaba
   * todo a mano cada semana. Se copia lo pedido (emparejado con el menú de esta semana, porque las
   * ofertas cambian de id), la dirección, el medio de pago y el origen. No se copia el comentario
   * para la cocina —es de aquel pedido— ni los platos de un Intuitivo, que son de aquella semana.
   * No es un valor por defecto adivinado: es lo que **este** cliente eligió, y se puede cambiar.
   */
  function repeatLastOrder() {
    if (!lastOrder || !selectedMenu) return;
    const plan = planRepeat(lastOrder.items, selectedMenu.offerings);
    const lines = plan.lines.flatMap(({ offering, quantityUnits }) => {
      const line = pendingCartLine(offering, quantityUnits, [], intuitivoLimits);
      return line && 'line' in line ? [line.line] : [];
    });
    setCart(lines);
    if (plan.composable) {
      setSelectedOfferingId(plan.composable.offering.id);
      setUnits(plan.composable.quantityUnits);
    } else {
      setSelectedOfferingId('');
      setUnits(1);
    }
    setSelectedDishes([]);
    setDeliveryAddress(lastOrder.deliveryAddress);
    setDeliveryAddressLine2(lastOrder.deliveryAddressLine2 ?? '');
    setAddressHint('La dirección del pedido anterior. Podés cambiarla para esta entrega.');
    setFormField(
      'paymentExpectation',
      paymentSelectValue(lastOrder.paymentExpectation, paymentMethods),
    );
    setFormField('source', lastOrder.source);
    if (lastOrder.deliveryDayText) setFormField('deliveryDayText', lastOrder.deliveryDayText);
    if (lastOrder.deliveryTimeSlot) setFormField('deliveryTimeSlot', lastOrder.deliveryTimeSlot);
    const notes = [
      plan.composable ? 'Elegí los platos del Menú especial de esta semana.' : '',
      plan.missing.length > 0
        ? `No está en el menú de esta semana: ${plan.missing.join(', ')}.`
        : '',
    ].filter(Boolean);
    setMessage(notes.join(' '));
    showToast('Pedido anterior cargado. Revisalo antes de guardar.');
  }

  /**
   * Pegar el mensaje del cliente y completar el formulario con lo que propone la IA.
   *
   * Propone y no guarda: completa variedad, tamaño, unidades y —en un Intuitivo— los platos que
   * existan en el menú de esta semana. Si el mensaje trae un teléfono y todavía no hay cliente
   * elegido, lo busca; con un solo resultado lo elige.
   */
  async function fillFromMessage() {
    if (!selectedMenu || !pasteText.trim()) return;
    setPasteBusy(true);
    setMessage('');
    const families = [
      ...new Set(selectedMenu.offerings.map((offering) => offering.familyName)),
    ].map((familyName) => ({
      familyName,
      sizes: selectedMenu.offerings
        .filter((offering) => offering.familyName === familyName)
        .map((offering) => offering.variantName),
    }));
    const response = await apiRequest('/api/v1/orders/extract', {
      body: JSON.stringify({ menu: families, text: pasteText }),
      method: 'POST',
      notify: false,
    });
    setPasteBusy(false);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const body = (await response.json()) as {
      candidate: {
        dishes: string[];
        familyName: string | null;
        quantityUnits: number | null;
        sizeName: string | null;
      };
      phone: string | null;
    };
    const offering = matchMenuOffering(
      body.candidate.familyName,
      body.candidate.sizeName,
      selectedMenu.offerings,
    );
    if (offering) {
      setSelectedOfferingId(offering.id);
      if (body.candidate.quantityUnits) setUnits(Math.max(1, body.candidate.quantityUnits));
      if (offering.composable) {
        /*
         * La IA devuelve nombres. Cada uno se ubica en el menú que lo tiene; si dos menús tienen un
         * plato con ese nombre, queda sin menú y la persona lo elige en el selector.
         */
        const fixed = selectedMenu.offerings.filter((item) => !item.composable);
        setSelectedDishes(
          body.candidate.dishes.flatMap((dish) => {
            const key = menuNameKey(dish);
            const owners = fixed.filter((item) =>
              item.dishes.some((candidate) => menuNameKey(candidate) === key),
            );
            const families = new Set(owners.map((item) => item.familyName));
            const owner = owners[0];
            const dishName = owner?.dishes.find((candidate) => menuNameKey(candidate) === key);
            if (!owner || !dishName) return [];
            return [{ dishName, familyName: families.size === 1 ? owner.familyName : '' }];
          }),
        );
      }
    }
    if (body.phone && !selectedCustomer) {
      setCustomerMode('search');
      const found = await apiRequest(
        `/api/v1/customers?search=${encodeURIComponent(body.phone)}&limit=2`,
        { notify: false },
      );
      const matches = found.ok ? ((await found.json()) as { items: CustomerSummary[] }).items : [];
      const [only] = matches;
      if (matches.length === 1 && only) chooseCustomer(only);
      else setCustomerQuery(body.phone);
    }
    setMessage(
      offering
        ? 'Completé el pedido con el mensaje: revisá variedad, tamaño y unidades antes de guardar.'
        : 'No reconocí la variedad en el mensaje: elegila a mano.',
    );
  }

  async function mutate(path: string, payload?: unknown) {
    setMessage('');
    const response = await apiRequest(path, {
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
      method: 'POST',
    });
    if (!response.ok) throw new Error(await errorMessage(response));
    return response;
  }

  // Live search: fires ~300ms after typing stops, no "Buscar" click needed. Two characters is
  // the floor — searching on one letter would hammer the endpoint for a result set too broad to
  // be useful anyway.
  useEffect(() => {
    if (customerMode !== 'search' || selectedCustomer) return;
    const trimmed = customerQuery.trim();
    if (trimmed.length < 2) {
      setCustomerResults([]);
      setCustomerSearching(false);
      return;
    }
    let active = true;
    setCustomerSearching(true);
    const timer = window.setTimeout(() => {
      void apiRequest(`/api/v1/customers?search=${encodeURIComponent(trimmed)}&limit=10`)
        .then(async (response) => {
          if (!active || !response.ok) return;
          setCustomerResults(((await response.json()) as { items: CustomerSummary[] }).items);
          setCustomerActive(0);
        })
        .finally(() => {
          if (active) setCustomerSearching(false);
        });
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [customerQuery, customerMode, selectedCustomer]);

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    /*
     * Qué botón se apretó. Enter (o Ctrl+Enter) envía con el primer botón, que es "Guardar y
     * confirmar" para quien puede confirmar: lo que se hace casi siempre.
     */
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const confirmNow = canConfirm && submitter?.value !== 'draft';
    const form = new FormData(formEl);

    /*
     * La validación la reporta la pantalla, no el navegador.
     *
     * El formulario lleva `noValidate` justamente para llegar hasta acá: con la validación nativa,
     * el navegador cortaba el envío antes de ejecutar nada y mostraba su globo sobre el primer
     * campo vacío. En un formulario de esta altura ese campo suele estar fuera de la pantalla —y en
     * un teléfono, encima, el globo se va solo—, así que apretar "Registrar borrador" no parecía
     * hacer nada. Los `required` se conservan porque siguen sirviendo para los lectores de
     * pantalla; lo que cambia es quién avisa.
     */
    const missing = [...formEl.elements].filter(
      (element): element is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
        (element instanceof HTMLInputElement ||
          element instanceof HTMLSelectElement ||
          element instanceof HTMLTextAreaElement) &&
        element.willValidate &&
        !element.checkValidity(),
    );
    if (missing.length > 0) {
      const names = missing.map((element) => FIELD_LABELS[element.name] ?? 'un dato');
      setMessage(
        names.length === 1
          ? `Falta completar: ${names[0]}.`
          : `Faltan completar: ${[...new Set(names)].join(', ')}.`,
      );
      // Llevar la vista al primero: el mensaje dice qué falta, esto dice dónde.
      missing[0]?.scrollIntoView({ block: 'center' });
      missing[0]?.focus({ preventScroll: true });
      return;
    }

    /*
     * Lo elegido arriba y no agregado entra como un renglón más.
     *
     * Así el pedido de una sola variedad —que son casi todos— sigue siendo elegir y guardar, sin
     * un paso nuevo en el medio, y el carrito aparece sólo cuando de verdad se usa.
     */
    const armado = linesToSubmit(
      cart,
      pendingCartLine(selectedOffering, units, selectedDishes, intuitivoLimits),
    );
    // Un pedido puede ser sólo de viandas del stock de períodos anteriores.
    const fromLots = stockItemsPayload(stockPicks, stockLots);
    if ('reason' in armado && !(fromLots.length > 0 && armado.reason.startsWith('Agregá'))) {
      setMessage(armado.reason);
      return;
    }
    const lines = 'reason' in armado ? [] : armado.lines;

    let customerId = selectedCustomer?.id ?? '';
    try {
      if (customerMode === 'new') {
        const newDisplayName = formText(form, 'newCustomerDisplayName').trim();
        if (!newDisplayName) {
          setMessage('Ingresá el nombre del cliente nuevo.');
          return;
        }
        const createdCustomer = await mutate('/api/v1/customers', {
          displayName: newDisplayName,
          // "Es cliente nuevo" destildado: ya compraba antes de estar en el sistema.
          ...(form.get('newCustomerIsNew') ? {} : { isNewOverride: false }),
          phone: formText(form, 'newCustomerPhone').trim() || undefined,
        });
        customerId = ((await createdCustomer.json()) as CustomerSummary).id;
      } else if (!customerId) {
        setMessage('Buscá y elegí un cliente antes de continuar.');
        return;
      }

      const noChargeOrder = isNoChargeChoice(formText(form, 'paymentExpectation'), paymentMethods);
      const noChargeReason = formText(form, 'noChargeReason').trim();
      if (noChargeOrder && !noChargeReason) {
        setNoChargeChosen(true);
        setMessage('Escribí el motivo del pedido sin pago.');
        return;
      }
      const noChargeNote = noChargeOrder ? `Sin pago: ${noChargeReason}` : '';
      // Pago dividido (2026-11-17): el monto de la primera parte; la segunda es lo que falta.
      const splitOrder = formText(form, 'paymentExpectation') === SPLIT_CHOICE;
      const splitMethods = defaultSplitMethods(paymentMethods);
      const splitFirstMinor = splitOrder
        ? parseMoneyInput(formText(form, 'splitCashAmount'))
        : null;
      if (splitOrder && (splitFirstMinor === null || splitFirstMinor <= 0)) {
        setMessage(`Escribí cuánto paga en ${splitMethods[0].toLowerCase()}.`);
        return;
      }

      const createdOrder = await mutate('/api/v1/orders', {
        customerId,
        deliveryAddress: formText(form, 'deliveryAddress'),
        ...(formText(form, 'deliveryAddressLine2').trim()
          ? { deliveryAddressLine2: formText(form, 'deliveryAddressLine2').trim() }
          : {}),
        ...(addressZoneId ? { geographicZoneId: addressZoneId } : {}),
        ...(otherDate && customDeliveryDate
          ? { deliveryDate: customDeliveryDate, deliveryDateIsCustom: true }
          : { deliveryDate }),
        // Un solo comentario para la cocina por pedido: no hay indicaciones por plato.
        dietaryInstructions: formText(form, 'dietaryInstructions').trim()
          ? [formText(form, 'dietaryInstructions').trim().replace(/\s+/g, ' ')]
          : [],
        items: [...cartItemsPayload(lines), ...fromLots],
        menuId: formText(form, 'menuId'),
        paymentExpectation: splitOrder
          ? splitMethods.join(' + ')
          : formText(form, 'paymentExpectation'),
        ...(splitOrder && splitFirstMinor !== null
          ? {
              paymentParts: [
                { amountMinor: splitFirstMinor, method: splitMethods[0] },
                { method: splitMethods[1] },
              ],
            }
          : {}),
        ...(formText(form, 'deliveryDayText').trim()
          ? { deliveryDayText: formText(form, 'deliveryDayText').trim() }
          : {}),
        ...(formText(form, 'deliveryTimeSlot').trim()
          ? { deliveryTimeSlot: formText(form, 'deliveryTimeSlot').trim() }
          : {}),
        /*
         * Del stock: el origen pasa a ser "venta de oportunidad" —es lo que descuenta de lo
         * disponible y lo saca de lo que hay que cocinar— y el canal por el que pidió queda en las
         * notas, para no perderlo.
         */
        ...(fromStock
          ? {
              notes: [
                `Del stock · pidió por ${sourceLabel(formText(form, 'source'))}`,
                noChargeNote,
              ]
                .filter(Boolean)
                .join(' · '),
              source: 'opportunity_sale',
            }
          : {
              ...(noChargeNote ? { notes: noChargeNote } : {}),
              source: formText(form, 'source'),
            }),
        ...(confirmNow ? { confirm: true } : {}),
      });
      // The draft is dropped on a successful save, not on unmount: that is what makes "I switched
      // screens and came back" restore, while "I already saved this" does not come back as a ghost.
      draft.discard();
      setOtherDate(false);
      resetCart();
      setFromStock(false);
      setStockPicks(new Map());
      setMessage('');
      showToast(
        confirmNow ? 'Pedido registrado y confirmado.' : 'Pedido registrado como borrador.',
      );
      setSavedConfirmed(confirmNow);
      setLastOrder(null);
      /*
       * El formulario NO se limpia ni se cierra acá: eso lo decide el diálogo.
       *
       * Antes se reseteaba y se cerraba solo, y con la pantalla scrolleada abajo ese cambio pasaba
       * desapercibido: alguien tocó el botón treinta y seis veces en ochenta segundos creyendo que
       * no pasaba nada, y creó treinta y seis pedidos. Un paso que corta y obliga a elegir hace
       * imposible esa confusión.
       */
      const saved = (await createdOrder.json()) as OrderSummary;
      setSavedNumber(saved.publicNumber);
      // Sin ubicación todavía: se ofrece resolverla ahí mismo, antes de cargar el siguiente.
      setSavedToLocate(
        saved.deliveryLatitude === null ? { address: saved.deliveryAddress, id: saved.id } : null,
      );
      await reloadAfterChange();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No pudimos crear el pedido.');
    }
  }

  async function transition(order: OrderSummary, status: OrderSummary['status']) {
    /*
     * Cancelar abre el mismo diálogo que la ficha del pedido, con los motivos ya cargados.
     *
     * Antes era un `window.prompt`: la ventanita gris del navegador, con el dominio arriba, pidiendo
     * texto libre. Además de no parecerse en nada al resto, cada quien escribía el motivo como se le
     * ocurría, así que "cliente ausente" y "no estaba" quedaban como dos motivos distintos y las
     * estadísticas de entregas fallidas no significaban nada.
     */
    if (status === 'CANCELLED') {
      setCancelling(order);
      return;
    }
    try {
      await mutate(`/api/v1/orders/${order.id}/status`, {
        confirmedReversal: false,
        status,
      });
      showToast(
        `Pedido de ${order.customer.displayName} ${orderStatusLabel(status).toLowerCase()}.`,
      );
      await reloadAfterChange();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No pudimos actualizar el pedido.');
    }
  }

  /**
   * Vuelve un pedido al estado anterior, con su motivo.
   *
   * El servidor exige las dos cosas —la confirmación explícita y el motivo— y tiene razón: una
   * vuelta atrás cambia lo que cocina y reparto ya dieron por hecho, y sin motivo el historial no
   * explica nada tres semanas después.
   */
  /**
   * Borrar un pedido de verdad. No es cancelar.
   *
   * Cancelar lo deja a la vista con su motivo, que es lo que corresponde a una venta que existió
   * y no se concretó. Esto saca la fila, y lo único que queda es el evento de auditoría — por eso
   * el motivo es obligatorio y por eso el permiso no viene con ningún rol.
   */
  async function remove(order: OrderSummary, reason: string) {
    setMessage('');
    const response = await apiRequest(`/api/v1/orders/${order.id}`, {
      body: JSON.stringify(reason ? { reason } : {}),
      method: 'DELETE',
      notify: false,
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    setDeleting(null);
    showToast(`Pedido de ${order.customer.displayName} eliminado.`);
    await reloadAfterChange();
  }
  async function revert(order: OrderSummary, reason: string) {
    const previous = 'CONFIRMED';
    try {
      await mutate(`/api/v1/orders/${order.id}/status`, {
        confirmedReversal: true,
        reason,
        status: previous,
      });
      setReverting(null);
      showToast(
        `Pedido de ${order.customer.displayName} vuelto a ${orderStatusLabel(previous).toLowerCase()}.`,
      );
      await reloadAfterChange();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No pudimos revertir el pedido.');
    }
  }

  /** Confirma la cancelación con el motivo elegido en el diálogo. */
  async function cancelOrder(
    order: OrderSummary,
    { notes, reasonId, toStock }: { notes: string; reasonId: string; toStock: boolean },
  ) {
    await mutate(`/api/v1/orders/${order.id}/status`, {
      cancellationNotes: notes || undefined,
      cancellationReasonId: reasonId,
      confirmedReversal: false,
      status: 'CANCELLED',
      toStock,
    });
    setCancelling(null);
    showToast(
      `Pedido de ${order.customer.displayName} cancelado${toStock ? '; sus menús pasaron al stock' : ''}.`,
    );
    await reloadAfterChange();
  }

  /**
   * La planilla del período que se está mirando.
   *
   * No es el CSV de "Ver pedidos": ahí se baja para meter los pedidos en otra herramienta, acá se
   * baja para mirar y reenviar. Trae la lista tal como se ve más las dos consolidaciones que si no
   * hay que hacer a mano: cuántas viandas de cada tipo y cómo se reparten por zona. (Tapar apellidos se
   * sacó el 2026-12-05.)
   */
  async function exportPeriod() {
    setMessage('');
    // Se exporta lo que se está mirando: los mismos filtros que la tabla, no el histórico entero.
    const params = new URLSearchParams({ format: 'xlsx' });
    if (periodId && !search.trim()) params.set('cycleId', periodId);
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter && statusFilter !== PENDING_FILTER) params.set('status', statusFilter);
    const response = await apiRequest(`/api/v1/orders/export?${params.toString()}`);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'verdeo-pedidos.xlsx';
    link.click();
    URL.revokeObjectURL(url);
  }

  /**
   * El informe del período en columnas largas (ORDERS_PERIOD_REPORT_PLAN.md): la planilla que se
   * armaba a mano, con un renglón por vianda, por día y en el orden de la ruta. Es del período
   * entero, no de lo filtrado en la tabla.
   */
  async function exportPeriodReport() {
    setMessage('');
    if (!periodId) {
      setMessage('Elegí un período para sacar el informe.');
      return;
    }
    const response = await apiRequest(
      `/api/v1/orders/period-report?cycleId=${encodeURIComponent(periodId)}`,
    );
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = 'verdeo-informe-pedidos.xlsx';
    link.click();
    URL.revokeObjectURL(url);
  }

  useReturnToCurrentPeriod(() => choosePeriod(currentPeriod(periods)?.id ?? ''));

  // "Nuevo pedido" desde la ficha del cliente: abre el formulario con ese cliente elegido.
  const customerFromLink = searchParams.get('cliente');
  const customerFromLinkDone = useRef(false);
  useEffect(() => {
    if (!customerFromLink || !profile || loading || customerFromLinkDone.current) return;
    customerFromLinkDone.current = true;
    setFormOpen(true);
    void apiRequest(`/api/v1/customers/${customerFromLink}`).then(async (response) => {
      if (response.ok) chooseCustomer((await response.json()) as CustomerSummary);
    });
  }, [customerFromLink, profile, loading]);

  if (failed) return <DashboardFailed label="los pedidos" />;
  if (!profile) return <DashboardLoading />;
  if (loading) return <DashboardLoading />;

  /*
   * El catálogo compartido más los botones. Se arma en el render y no en un `useMemo` porque
   * depende de `transition`, que se redefine en cada render: memorizarlo guardaría una versión
   * vieja de la función y los botones dejarían de recargar la lista.
   */
  /*
   * Los confirmados agrupados por zona, que es como cocina termina de producir.
   *
   * Sólo los CONFIRMED: un borrador todavía no se produjo y uno ya listo no vuelve a marcarse. Sin
   * zona cargada caen juntos en su propio grupo en vez de desaparecer del lote.
   */
  /*
   * Qué dice el botón de filtros cuando está plegado.
   *
   * "Pendientes de acción" es el estado de entrada, así que no cuenta: si contara, el botón diría
   * "1 filtro" siempre y el número dejaría de significar algo. El período ya no está acá: va
   * siempre a la vista, arriba.
   */
  const filtrosPuestos = [
    statusFilter !== PENDING_FILTER,
    visibleColumns.length !== DEFAULT_COLUMNS.length,
  ].filter(Boolean).length;
  const filterSummary =
    filtrosPuestos === 0
      ? 'por defecto'
      : filtrosPuestos === 1
        ? '1 cambiado'
        : `${String(filtrosPuestos)} cambiados`;

  /**
   * Elegir un período. Uno anterior (o todos) ya no tiene nada "pendiente de acción": todo está
   * entregado o cancelado, y con ese filtro la lista salía vacía. Al salir del período actual, el
   * estado pasa a "Todos"; si se vuelve, a "Pendientes de acción".
   */
  function choosePeriod(cycleId: string) {
    setPeriodId(cycleId);
    chooseWorkingPeriod(cycleId, periods);
    const current = currentPeriod(periods)?.id ?? '';
    if (cycleId !== current && statusFilter === PENDING_FILTER) setStatusFilter('');
    else if (cycleId === current && statusFilter === '') setStatusFilter(PENDING_FILTER);
  }

  function runRowAction(order: OrderSummary, key: OrderRowActionKey) {
    if (key === 'confirm') void transition(order, 'CONFIRMED');
    else if (key === 'deliver') void transition(order, 'DELIVERED');
    else if (key === 'cancel') void transition(order, 'CANCELLED');
    else if (key === 'revert') setReverting(order);
    else if (key === 'delete') setDeleting(order);
    // Editar abre la ficha ya en edición (2026-10-28).
    else if (key === 'edit') setEditingOrderId(order.id);
    else setViewing(order);
  }

  const intakeColumns: readonly OrderColumn[] = [
    ...buildOrderColumns({ summary: nextCursor ? listSummary : null }),
    {
      /* Al pie de la tarjeta y sin rótulo: "Acciones" encima de un botón no dice nada. */
      actions: true,
      key: 'acciones',
      label: 'Acciones',
      locked: true,
      /*
       * En la tarjeta, sólo el "⋯" arriba a la derecha, con el paso que sigue primero en la lista.
       * El botón al pie ocupaba un renglón entero de cada pedido.
       */
      cardRender: (order) => {
        const { menu, primary } = orderRowActions(order, permissions);
        const name = order.customer.displayName;
        return (
          <ActionMenu
            items={[...(primary ? [primary] : []), ...menu].map((action) => ({
              key: action.key,
              label: action.label,
              onSelect: () => runRowAction(order, action.key),
              tone: action.tone,
            }))}
            label={`Más acciones para ${name}`}
          />
        );
      },
      render: (order) => {
        const { menu, primary } = orderRowActions(order, permissions);
        const run = (key: OrderRowActionKey) => runRowAction(order, key);
        const name = order.customer.displayName;
        return (
          <div className="row-actions is-compact">
            {primary ? (
              <button
                className={`button ${primary.key === 'confirm' ? 'button-primary' : 'button-secondary'}`}
                onClick={() => run(primary.key)}
                type="button"
              >
                {primary.label}
              </button>
            ) : null}
            <ActionMenu
              items={menu.map((action) => ({
                key: action.key,
                label: action.label,
                onSelect: () => run(action.key),
                tone: action.tone,
              }))}
              label={`Más acciones para ${name}`}
            />
          </div>
        );
      },
    },
  ];

  // Un correo sin pedido: su cliente se da de alta en Clientes, con los datos ya cargados.
  const createCustomerFrom = permissions.includes('customers.create')
    ? (prefill: CustomerPrefill) =>
        void navigate('/app/clientes', { state: { newCustomer: prefill } })
    : undefined;

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <section className="dashboard-panel">
        <header className="orders-page-header flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="dashboard-kicker">Pedidos</p>
            <h1 className="text-2xl font-semibold text-forest">Pedidos</h1>
          </div>
          {/*
           * En el teléfono los filtros se pliegan.
           *
           * Eran siete controles apilados —buscar, período, estado, columnas, exportar, alta, y el
           * orden— que ocupaban una pantalla entera: había que scrollear todo eso antes de ver el
           * primer pedido, cada vez. Lo que queda afuera es lo que se usa a cada rato: buscar y
           * cargar un pedido. El resto entra en "Filtros", que dice cuántos hay puestos para que
           * plegarlos no esconda un recorte activo.
           */}
          <div className="screen-filters">
            <div className="screen-filters-main">
              {/*
               * El período, siempre a la vista (2026-10-27): plegado en "Filtros" no se encontraba y
               * los pedidos de los períodos anteriores parecían no estar. Con "Todos los períodos"
               * incluido: la misma pantalla es la cola de esta semana y el historial completo.
               */}
              <PeriodPicker
                allowAll
                onChange={choosePeriod}
                periods={periods}
                value={periodId ?? ''}
              />
              <label className="field">
                Buscar
                <input
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="N° de pedido o cliente"
                  value={searchInput}
                />
              </label>
              {permissions.includes('orders.create') ? (
                <button
                  className="button button-primary"
                  onClick={() => setFormOpen((current) => !current)}
                  type="button"
                >
                  {formOpen ? 'Cerrar' : '+ Nuevo pedido'}
                </button>
              ) : null}
              {permissions.includes('orders.create') ? (
                <button
                  className="button button-secondary"
                  onClick={() => setImportOpen(true)}
                  type="button"
                >
                  Importar pedidos
                </button>
              ) : null}
            </div>

            {/* Con ancho se abre y el resumen se esconde: el plegado es una respuesta al teléfono, no una
                preferencia. */}
            <details className="screen-filters-more" open={!narrow}>
              <summary>
                Filtros
                <span>{filterSummary}</span>
              </summary>
              <div>
                <label className="field">
                  Estado
                  <select
                    onChange={(event) => setStatusFilter(event.target.value)}
                    value={statusFilter}
                  >
                    {/* Primero el recorte de trabajo: es con el que se entra todos los días. */}
                    <option value={PENDING_FILTER}>Pendientes de acción</option>
                    <option value="">Todos</option>
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {orderStatusLabel(option)}
                      </option>
                    ))}
                  </select>
                </label>
                <ColumnPicker
                  columns={intakeColumns}
                  onChange={(next) => {
                    setVisibleColumns(next);
                    writeStoredColumns(COLUMNS_KEY, next);
                  }}
                  visible={visibleColumns}
                />
                <ActionButton
                  className="button button-secondary"
                  onClick={exportPeriod}
                  pendingLabel="Preparando…"
                >
                  Exportar Excel
                </ActionButton>
                <ActionButton
                  className="button button-secondary"
                  disabled={!periodId}
                  onClick={exportPeriodReport}
                  pendingLabel="Preparando…"
                >
                  Informe del período
                </ActionButton>
              </div>
            </details>
          </div>
        </header>

        {message ? (
          <p className="screen-notice mt-5" role="alert">
            {message}
          </p>
        ) : null}

        {error ? (
          <div className="mt-5">
            <ErrorNotice error={error} onRetry={() => void loadData()} />
          </div>
        ) : null}

        {/* Lo que sale hoy, y lo que falta para que salga. */}
        {permissions.includes('orders.read') ? <DispatchTodayBanner /> : null}
        {/* Lo que se puede vender ya cocinado, sin ir a Cocina. */}
        {permissions.includes('orders.read') ? (
          <StockAvailablePanel
            canRemoveLots={permissions.includes('production.report')}
            canRemovePeriod={permissions.includes('production.adjust_surplus')}
            canSell={permissions.includes('orders.create')}
            menus={publishedMenus}
            onSell={sellFromStock}
            version={stockVersion}
          />
        ) : null}
        {/* Los pedidos que llegaron solos por correo, esperando revisión. */}
        {permissions.includes('orders.create') ? (
          <InboundEmailsPanel
            canConfirm={canConfirm}
            canUseHera={permissions.includes('ai.use')}
            onChanged={() => void reloadAfterChange()}
            onCreateCustomer={createCustomerFrom}
          />
        ) : null}
        {/* Los pedidos repetidos del período, para corregirlos. */}
        {permissions.includes('orders.read') ? (
          <DuplicateOrdersPanel canDelete={canDelete} onChanged={() => void reloadAfterChange()} />
        ) : null}
        {formOpen && permissions.includes('orders.create') ? (
          <IntakeFormFrame
            busy={customerResults.length > 0}
            modal
            onClose={() => setFormOpen(false)}
          >
            <form
              className={`operation-card intake-form intake-form-modal`}
              // El navegador no reporta: cortaba el envío y mostraba su globo sobre un campo que en
              // este formulario suele estar fuera de la pantalla. Lo reporta createOrder.
              noValidate
              onSubmit={(event) => void createOrder(event)}
              ref={formRef}
            >
              {draft.restored ? <DraftNotice onDiscard={draft.dismissNotice} /> : null}
              {/* En pantalla ancha, quién pide y dónde va a la izquierda; qué pide y cómo paga a la
                derecha (2026-10-27, reordenado el 2026-10-29). */}
              <div className="intake-form-side">
                {selectedMenu ? (
                  <details className="paste-message mb-4">
                    <summary>Pegar el mensaje del cliente</summary>
                    <textarea
                      aria-label="Mensaje del cliente"
                      onChange={(event) => setPasteText(event.target.value)}
                      placeholder="Pegá acá el mensaje de WhatsApp: la IA propone el pedido y lo revisás antes de guardar."
                      rows={3}
                      value={pasteText}
                    />
                    <button
                      className="button button-secondary"
                      disabled={pasteBusy || pasteText.trim().length < 3}
                      onClick={() => void fillFromMessage()}
                      type="button"
                    >
                      {pasteBusy ? 'Leyendo el mensaje…' : 'Completar con el mensaje'}
                    </button>
                  </details>
                ) : null}
                <fieldset className="intake-section">
                  <legend>Cliente</legend>
                  <div className="flex gap-2">
                    <button
                      className={`button ${customerMode === 'search' ? 'button-primary' : 'button-secondary'}`}
                      onClick={() => setCustomerMode('search')}
                      type="button"
                    >
                      Buscar cliente
                    </button>
                    <button
                      className={`button ${customerMode === 'new' ? 'button-primary' : 'button-secondary'}`}
                      onClick={() => {
                        setCustomerMode('new');
                        clearCustomerFields();
                      }}
                      type="button"
                    >
                      Nuevo cliente
                    </button>
                  </div>

                  {customerMode === 'search' ? (
                    <div className="mt-3">
                      {selectedCustomer ? (
                        <>
                          <p className="flex items-center gap-2 text-sm">
                            <span className="status-chip">{selectedCustomer.displayName}</span>
                            <button
                              className="button button-secondary"
                              onClick={clearCustomerFields}
                              type="button"
                            >
                              Cambiar
                            </button>
                          </p>
                          {lastOrder ? (
                            <div className="repeat-order">
                              <p>
                                <strong>Última vez</strong>: {orderItemsSummary(lastOrder.items)} ·{' '}
                                {paymentMethodLabel(lastOrder.paymentExpectation, paymentMethods)}
                              </p>
                              <button
                                className="button button-secondary"
                                onClick={repeatLastOrder}
                                type="button"
                              >
                                Repetir lo de la última vez
                              </button>
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <>
                          <div className="relative">
                            <input
                              autoComplete="off"
                              onChange={(event) => setCustomerQuery(event.target.value)}
                              // Flechas para recorrer, Enter para elegir. Enter acá nunca envía el
                              // formulario: guardaría un pedido sin cliente a medio elegir.
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.preventDefault();
                                  const customer = customerResults[customerActive];
                                  if (customer) chooseCustomer(customer);
                                } else if (
                                  event.key === 'ArrowDown' &&
                                  customerResults.length > 0
                                ) {
                                  event.preventDefault();
                                  setCustomerActive((current) =>
                                    Math.min(current + 1, customerResults.length - 1),
                                  );
                                } else if (event.key === 'ArrowUp' && customerResults.length > 0) {
                                  event.preventDefault();
                                  setCustomerActive((current) => Math.max(current - 1, 0));
                                }
                              }}
                              placeholder="Empezá a escribir un nombre o teléfono…"
                              value={customerQuery}
                            />
                            {customerSearching ? (
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-muted">
                                Buscando…
                              </span>
                            ) : null}
                          </div>
                          {customerQuery.trim().length >= 2 &&
                          !customerSearching &&
                          customerResults.length === 0 ? (
                            <p className="mt-2 text-sm text-ink-muted">
                              Sin resultados para “{customerQuery.trim()}”.
                            </p>
                          ) : null}
                          {customerResults.length > 0 ? (
                            <ul className="mt-2 grid gap-1">
                              {customerResults.map((customer, index) => (
                                <li key={customer.id}>
                                  <button
                                    aria-selected={index === customerActive}
                                    className={`customer-result w-full rounded-lg border border-forest/10 px-3 py-2 text-left text-sm hover:bg-forest/5${index === customerActive ? ' is-active' : ''}`}
                                    onClick={() => chooseCustomer(customer)}
                                    type="button"
                                  >
                                    {customer.displayName}
                                    {customer.phone ? ` · ${customer.phone}` : ''}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="form-grid mt-3">
                      <label className="field">
                        Nombre
                        <input name="newCustomerDisplayName" required />
                      </label>
                      <label className="field">
                        Teléfono
                        <input name="newCustomerPhone" />
                      </label>
                      {/* Nuevo de verdad o ya era cliente (2026-10-27): pinta el color de nuevo en el
                    informe y decide a quién van las recomendaciones de la primera compra. */}
                      <NewCustomerIsNewSwitch />
                    </div>
                  )}
                </fieldset>

                {/*
                 * Dónde y cuándo va, al lado de quién pide (2026-10-29): la dirección sale del pedido
                 * anterior del cliente, así que se lee junto a él. En pantalla ancha la columna de la
                 * izquierda dejaba de quedar media vacía.
                 */}
                <fieldset className="intake-section">
                  <legend>Entrega</legend>
                  <div className="intake-section-grid">
                    {deliveryChoices.options.length > 1 && !otherDate ? (
                      <div className="field field-wide">
                        <DeliveryDayPicker
                          onChange={setChosenDeliveryDate}
                          options={deliveryChoices.options}
                          value={deliveryDate}
                        />
                        {selectedMenu ? (
                          <small className="field-hint">{selectedMenu.cycle.alias}</small>
                        ) : null}
                        <button
                          className="locate-retry-open"
                          onClick={() => {
                            setCustomDeliveryDate(deliveryDate);
                            setOtherDate(true);
                          }}
                          type="button"
                        >
                          Otra fecha
                        </button>
                      </div>
                    ) : (
                      /*
                       * Un calendario, como al editar el pedido. Antes, con un solo día de reparto la fecha
                       * era texto fijo en la computadora y no había forma de cambiarla al crear.
                       */
                      <label className="field">
                        Entrega
                        <DateInput
                          onChange={(value) => {
                            setCustomDeliveryDate(value);
                            setOtherDate(true);
                          }}
                          value={otherDate ? customDeliveryDate : deliveryDate}
                        />
                        {selectedMenu ? (
                          <small className="field-hint">
                            {selectedMenu.cycle.alias}
                            {deliveryChoices.options.length > 1 ? (
                              <>
                                {' · '}
                                <button
                                  className="locate-retry-open"
                                  onClick={() => setOtherDate(false)}
                                  type="button"
                                >
                                  Volver a los días de reparto
                                </button>
                              </>
                            ) : null}
                          </small>
                        ) : null}
                      </label>
                    )}
                    <label className="field field-wide">
                      Dirección, línea 1
                      <input
                        minLength={4}
                        name="deliveryAddress"
                        onChange={(event) => setDeliveryAddress(event.target.value)}
                        placeholder="Calle, número y ciudad"
                        required
                        value={deliveryAddress}
                      />
                      <small className="field-hint">
                        {addressHint ||
                          'Sólo calle, número y ciudad: es lo que se busca en el mapa.'}
                      </small>
                    </label>
                    {/*
                     * El domicilio del cliente en el mapa, si está ubicado (pedido 2026-11-07). Sólo
                     * mientras la dirección sea ésa: si se escribe otra, el punto ya no corresponde.
                     */}
                    {addressPoint &&
                    selectedCustomer &&
                    addressPoint.address === deliveryAddress ? (
                      <div className="field field-wide intake-address-map">
                        <AddressMap
                          label={addressPoint.address}
                          latitude={addressPoint.latitude}
                          longitude={addressPoint.longitude}
                        />
                      </div>
                    ) : null}
                    <label className="field field-wide">
                      Dirección, línea 2
                      <input
                        maxLength={300}
                        name="deliveryAddressLine2"
                        onChange={(event) => setDeliveryAddressLine2(event.target.value)}
                        placeholder="Piso, depto, timbre, barrio, detalles"
                        value={deliveryAddressLine2}
                      />
                    </label>
                    {zones.length > 1 ? (
                      <label className="field">
                        Zona del domicilio
                        <select
                          onChange={(event) => {
                            setAddressZoneId(event.target.value);
                            fillZoneFromAddress(event.target.value);
                          }}
                          value={addressZoneId}
                        >
                          <option value="">Elegir zona</option>
                          {zones.map((zone) => (
                            <option key={zone.id} value={zone.id}>
                              {zone.displayName}
                            </option>
                          ))}
                        </select>
                        <small className="field-hint">
                          Si la dirección es nueva, queda en la ficha del cliente en esta zona.
                        </small>
                      </label>
                    ) : null}
                    <label className="field">
                      {/* Se llamaba "Día de reparto"; se usa para anotar la zona que guía el armado. */}
                      Zona
                      <input
                        maxLength={80}
                        name="deliveryDayText"
                        onInput={() => {
                          autoZone.current = '';
                          setZoneHint('');
                        }}
                        placeholder={
                          deliveryChoices.zoneFromAddress ? 'La del domicilio' : 'Ej. Centro'
                        }
                      />
                      {zoneHint ? <small className="field-hint">{zoneHint}</small> : null}
                    </label>
                    <label className="field">
                      Franja horaria
                      <input
                        maxLength={80}
                        name="deliveryTimeSlot"
                        onInput={() => {
                          autoSlot.current = '';
                          setSlotHint('');
                        }}
                        placeholder="Ej. 9 a 12 hs"
                      />
                      {slotHint ? <small className="field-hint">{slotHint}</small> : null}
                    </label>
                  </div>
                </fieldset>
              </div>

              <div className="intake-form-main">
                <fieldset className="intake-section">
                  <legend>Pedido</legend>
                  {/*
                   * El período no se pregunta si hay uno solo publicado. Con varios, un desplegable
                   * con los 8 más recientes, el último arriba (2026-12-08): los botones de largo
                   * desparejo ("DIC 2", "NOVIEMBRE 1") ocupaban dos renglones y no se leía el orden.
                   * El elegido siempre está, aunque sea más viejo.
                   */}
                  {publishedMenus.length > 1 ? (
                    <label className="field intake-period-select">
                      Período
                      <select
                        name="menuId"
                        onChange={(event) => {
                          setSelectedMenuId(event.target.value);
                          setSelectedOfferingId('');
                        }}
                        required
                        value={selectedMenuId}
                      >
                        {intakePeriodChoices.map((menu) => (
                          <option key={menu.id} value={menu.id}>
                            {menu.cycle.alias}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <input name="menuId" type="hidden" value={selectedMenuId} />
                  )}
                  {/*
                   * Un período sin variedades o ya cerrado se dice (2026-12-14). Antes el
                   * desplegable de variedades quedaba vacío sin explicación: el 14/12 la pantalla
                   * se había cargado antes de que DIC 3 tuviera su menú, y no se actualizaba sola.
                   */}
                  {selectedMenu && selectedMenu.offerings.length === 0 ? (
                    <div className="intake-period-notice" role="status">
                      <p>
                        {selectedMenu.cycle.alias} todavía no tiene variedades. Si el menú se
                        publicó recién, volvé a cargarlo.
                      </p>
                      <button
                        className="button button-secondary"
                        onClick={() => void loadData()}
                        type="button"
                      >
                        Volver a cargar el menú
                      </button>
                    </div>
                  ) : selectedMenu && Date.parse(selectedMenu.cycle.closeAt) < Date.now() ? (
                    <p className="field-hint intake-period-notice" role="status">
                      {selectedMenu.cycle.alias} ya cerró (
                      {new Date(selectedMenu.cycle.closeAt).toLocaleString('es-AR', {
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        month: 'numeric',
                        weekday: 'short',
                      })}
                      ): el pedido entra igual en ese período. Si es para el próximo, publicá su
                      menú y volvé a cargar.
                    </p>
                  ) : null}
                  <div className="intake-order-grid">
                    <label className="field">
                      Variedad
                      <select
                        name="offeringFamily"
                        onChange={(event) => chooseIntakeFamily(event.target.value)}
                        // Un pedido sólo con viandas del stock de períodos anteriores no lleva variedad.
                        required={stockPicks.size === 0}
                        value={selectedOffering?.familyName ?? ''}
                      >
                        <option value="">Seleccionar</option>
                        {intakeFamilies.map((familyName) => (
                          <option key={familyName} value={familyName}>
                            {familyName}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      Tamaño
                      {/* El precio va con el tamaño: depende de él y no de la variedad (ADR-030). */}
                      <select
                        disabled={!selectedOffering}
                        name="offeringSize"
                        onChange={(event) => chooseIntakeSize(event.target.value)}
                        required={stockPicks.size === 0}
                        value={selectedOffering?.variantName ?? ''}
                      >
                        <option value="">Seleccionar</option>
                        {intakeSizes.map((size) => {
                          const sized = findIntakeOffering(
                            selectedOffering?.familyName ?? '',
                            size,
                          );
                          return (
                            <option disabled={!sized} key={size} value={size}>
                              {size}
                              {sized
                                ? ` · ${formatMoney(sized.unitPriceMinor, sized.currency)}`
                                : ' · no disponible'}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                    {/* Lo que se envía: la oferta concreta, igual que antes de partir el desplegable. */}
                    <input name="offeringId" type="hidden" value={selectedOfferingId} />
                    <label className="field">
                      Unidades
                      <input
                        min="1"
                        name="quantityUnits"
                        onChange={(event) => setUnits(Math.max(1, Number(event.target.value) || 1))}
                        required
                        type="number"
                        value={units}
                      />
                    </label>
                  </div>
                  <div className="intake-section-grid">
                    {permissions.some((permission) =>
                      ['orders.create', 'production.read'].includes(permission),
                    ) ? (
                      <StockSaleOption
                        checked={fromStock}
                        cycleId={selectedMenu?.cycle.id ?? null}
                        lotsCount={stockLots.reduce((sum, lot) => sum + lot.available, 0)}
                        onChange={setFromStock}
                      />
                    ) : null}
                    <StockLotsPicker
                      menu={selectedMenu}
                      onChange={setStockPicks}
                      onLots={setStockLots}
                      picks={stockPicks}
                    />
                  </div>
                  {selectedOffering?.composable ? (
                    <div className="field field-wide mt-4">
                      Platos del Menú especial
                      <IntuitivoDishPicker
                        allowFewer
                        minDishes={selectedOffering.mealsPerUnit}
                        offerings={selectedMenu?.offerings ?? []}
                        onChange={setSelectedDishes}
                        selected={selectedDishes}
                      />
                    </div>
                  ) : null}

                  {/*
                   * El estado de la regla, al lado del botón y contando en vivo.
                   *
                   * El aviso de "elegí exactamente cinco" se dibuja arriba de todo el formulario, a
                   * doscientas líneas de acá: en un teléfono, con la lista de platos abierta, apretar
                   * "Registrar borrador" parecía no hacer nada porque el mensaje aparecía fuera de la
                   * pantalla. Contar antes de apretar evita llegar a ese punto.
                   */}
                  {selectedOffering?.composable ? (
                    <p
                      className={`intake-rule mt-3 ${selectedDishes.length > 0 ? 'is-ready' : ''}`}
                    >
                      {selectedDishes.length === 0
                        ? 'Elegí los platos del Menú especial.'
                        : `${String(selectedDishes.length)} ${
                            selectedDishes.length === 1 ? 'plato elegido' : 'platos elegidos'
                          }. Ya podés registrar el borrador.`}
                      {bagCount(selectedDishes.length) > 1 ? (
                        <>
                          {' '}
                          Va en {bagCount(selectedDishes.length)} bolsas, con una etiqueta cada una.{' '}
                          <button className="link-button" onClick={splitToCart} type="button">
                            Separar en {bagCount(selectedDishes.length)} menús
                          </button>
                        </>
                      ) : null}
                    </p>
                  ) : null}

                  {/*
                Agregar otra variedad al mismo pedido.
              
                Secundario y no primario: el pedido de una variedad sola es el caso normal y se
                guarda sin pasar por acá. Un botón primario de más al lado del de guardar es una
                invitación a apretar el equivocado.
              */}
                  <div className="intake-cart-add mt-3">
                    <button className="button button-secondary" onClick={addToCart} type="button">
                      + Agregar otra variedad
                    </button>
                    {cart.length > 0 ? (
                      <small>
                        Lo que ya agregaste queda abajo; lo de arriba se suma al guardar.
                      </small>
                    ) : null}
                  </div>

                  {cart.length > 0 ? (
                    <ul className="intake-cart mt-3">
                      {cart.map((line, index) => (
                        // El índice como clave: la misma variedad puede ir dos veces en un pedido, así
                        // que el id de la oferta no identifica el renglón.
                        <li key={`${line.offeringId}-${String(index)}`}>
                          <div>
                            <strong>
                              {line.label}
                              {line.quantityUnits > 1 ? ` ×${String(line.quantityUnits)}` : ''}
                            </strong>
                            {line.selectedDishes.length > 0 ? (
                              <small>{line.selectedDishes.map(dishLabel).join(' · ')}</small>
                            ) : null}
                          </div>
                          <span>
                            {formatMoney(line.unitPriceMinor * line.quantityUnits, line.currency)}
                          </span>
                          <button
                            aria-label={`Quitar ${line.label}`}
                            onClick={() =>
                              setCart((current) =>
                                current.filter((_, position) => position !== index),
                              )
                            }
                            type="button"
                          >
                            ✕
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </fieldset>

                <fieldset className="intake-section">
                  <legend>Pago y origen</legend>
                  <div className="intake-section-grid">
                    <label className="field">
                      Medio de pago
                      {paymentMethods.length > 0 ? (
                        <select
                          defaultValue=""
                          name="paymentExpectation"
                          onChange={(event) => {
                            setNoChargeChosen(isNoChargeChoice(event.target.value, paymentMethods));
                            setSplitChosen(event.target.value === SPLIT_CHOICE);
                          }}
                          required
                        >
                          <option disabled value="">
                            Seleccionar
                          </option>
                          {paymentMethods.map((method) => (
                            <option key={method.code} value={method.displayName}>
                              {method.displayName}
                            </option>
                          ))}
                          <option value={SPLIT_CHOICE}>
                            Dividido: {defaultSplitMethods(paymentMethods).join(' + ')}
                          </option>
                        </select>
                      ) : (
                        <input name="paymentExpectation" placeholder="Transferencia" required />
                      )}
                    </label>
                    {noChargeChosen ? (
                      <label className="field">
                        Motivo (va en las notas)
                        <input name="noChargeReason" placeholder="Prueba, regalo, compensación…" />
                      </label>
                    ) : null}
                    {splitChosen ? (
                      <label className="field">
                        En {defaultSplitMethods(paymentMethods)[0].toLowerCase()} (el resto, en{' '}
                        {defaultSplitMethods(paymentMethods)[1].toLowerCase()})
                        <input
                          inputMode="decimal"
                          name="splitCashAmount"
                          placeholder="Ej. 10000"
                          required
                        />
                      </label>
                    ) : null}
                    <label className="field">
                      Origen
                      {/*
                       * Sin opción por defecto, igual que "Medio de pago" acá al lado. "Manual" era la
                       * primera y la preseleccionada, así que nadie la cambiaba nunca: los 230 pedidos
                       * cargados decían "Manual" y el campo no informaba absolutamente nada. Obligar a
                       * elegir es lo que lo vuelve un dato.
                       */}
                      <select defaultValue="" name="source" required>
                        <option disabled value="">
                          Seleccionar
                        </option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="phone">Teléfono</option>
                        <option value="instagram">Instagram</option>
                        <option value="facebook">Facebook</option>
                        <option value="email">Email</option>
                        <option value="referral">Recomendación</option>
                      </select>
                    </label>
                    {dietaryInstructionsEnabled ? (
                      <label className="field field-wide">
                        Comentario para la cocina
                        <textarea
                          maxLength={200}
                          name="dietaryInstructions"
                          placeholder="Una sola nota para este pedido"
                          rows={2}
                        />
                      </label>
                    ) : null}
                  </div>
                </fieldset>

                {/* El mismo mensaje que arriba, acá abajo, donde está el dedo cuando algo falla. */}
                {message ? (
                  <p className="intake-rule intake-rule-alert mt-3" role="alert">
                    {message}
                  </p>
                ) : null}
              </div>

              {/* En el teléfono queda fija abajo: el formulario es largo y, después de elegir los
                cinco platos de un Intuitivo, guardar quedaba a varias pantallas de distancia. El
                total va acá por lo mismo — era el otro dato que había que ir a buscar. */}
              <div className="form-actions form-actions-sticky mt-4">
                {/* El total del pedido entero: lo agregado más lo que está elegido arriba. */}
                {noChargeChosen ? (
                  <p className="form-actions-total">
                    Total <strong>{formatMoney(0, cartCurrency)}</strong> · sin pago
                  </p>
                ) : totalMinor > 0 ? (
                  <p className="form-actions-total">
                    Total <strong>{formatMoney(totalMinor, cartCurrency)}</strong>
                  </p>
                ) : null}
                {canConfirm ? (
                  <>
                    <button className="button button-primary" type="submit" value="confirm">
                      Guardar y confirmar
                    </button>
                    <button className="button button-secondary" type="submit" value="draft">
                      Guardar como borrador
                    </button>
                  </>
                ) : (
                  <button className="button button-primary" type="submit" value="draft">
                    Registrar borrador
                  </button>
                )}
                <button className="button button-secondary" onClick={clearIntakeForm} type="button">
                  Limpiar
                </button>
              </div>
            </form>
          </IntakeFormFrame>
        ) : null}

        {/*
         * La misma tabla configurable que "Ver pedidos", más la columna de acciones —que no se
         * puede apagar, porque esta pantalla existe para tocar esos botones.
         */}
        <div className="mt-6">
          {/* Cuántos pedidos hay en la cola: una lista sin número no dice si es un rato de
              trabajo o una tarde. */}
          <div className="order-list-head">
            <p className="text-sm text-ink-muted" role="status">
              {orders.length === 1 ? '1 pedido' : String(orders.length) + ' pedidos'}
              {/* Con la lista paginada no se puede contar mirando: si quedan más, se dice, para que
                "30" no se lea como "hay treinta y se terminó". */}
              {nextCursor
                ? listSummary
                  ? ` cargados de ${String(listSummary.orderCount)} · los totales son de todos`
                  : ' cargados · hay más'
                : ''}
              {/* El vacío casi nunca es el estado real: es un filtro puesto de más. */}
              {orders.length === 0 && (statusFilter || search.trim() || periodId) ? (
                <>
                  {' · '}
                  <button
                    className="link-button"
                    onClick={() => {
                      setStatusFilter('');
                      setSearchInput('');
                      setPeriodId('');
                    }}
                    type="button"
                  >
                    Limpiar los filtros
                  </button>
                </>
              ) : null}
            </p>
            {orders.length > 0 ? (
              <label className="order-list-group-check">
                <input
                  checked={byDelivery}
                  onChange={(event) => {
                    setByDelivery(event.target.checked);
                    try {
                      window.localStorage.setItem(
                        BY_DELIVERY_KEY,
                        event.target.checked ? '1' : '0',
                      );
                    } catch {
                      // Sin almacenamiento la elección vale hasta recargar.
                    }
                  }}
                  type="checkbox"
                />
                Ordenar por entrega
              </label>
            ) : null}
          </div>
          {editingDates && dateBatch.size > 0 ? (
            <div aria-label="Pedidos para cambiar de fecha" className="bulk-bar" role="region">
              <strong>
                {dateBatch.size === 1
                  ? '1 pedido tildado para cambiar la fecha'
                  : `${String(dateBatch.size)} pedidos tildados para cambiar la fecha`}
              </strong>
              <span className="text-sm">Elegí la nueva fecha en cualquiera de ellos.</span>
              <button
                className="button button-secondary"
                onClick={() => setDateBatch(new Set())}
                type="button"
              >
                Destildar
              </button>
            </div>
          ) : null}
          {pickedOrders.length > 0 ? (
            <div aria-label="Pedidos tildados" className="bulk-bar" role="region">
              <strong>
                {pickedOrders.length === 1
                  ? '1 pedido tildado'
                  : `${String(pickedOrders.length)} pedidos tildados`}
              </strong>
              <button
                className="button button-danger"
                onClick={() => setBulkDeleting(true)}
                type="button"
              >
                Eliminar
              </button>
              <button
                className="button button-secondary"
                onClick={() => setPicked(new Set())}
                type="button"
              >
                Destildar
              </button>
            </div>
          ) : null}
          <DataTable
            {...(byDelivery
              ? {
                  groupBy: {
                    key: (order: OrderSummary) => order.deliveryDate,
                    label: (day: string, group: readonly OrderSummary[]) => {
                      const sheet = routeSheetLink(day, today, dayRoutes, {
                        canManage: canManageRoutes,
                        canRead: canReadRoutes,
                      });
                      return (
                        <>
                          {day ? formatDayHeading(day) : 'Sin fecha de entrega'}
                          <small>
                            {group.length === 1 ? '1 pedido' : `${String(group.length)} pedidos`}
                          </small>
                          {/* Hoy, a gestionar la hoja; un día pasado, a verla (2026-11-28). */}
                          {sheet ? (
                            <Link className="data-group-link" to={sheet.to}>
                              {sheet.text}
                            </Link>
                          ) : null}
                        </>
                      );
                    },
                    /*
                     * Al final de cada día, la plata del día y cuánto de eso es efectivo: lo que
                     * tiene que volver con quien reparte (pedido 2026-11-07). Los cancelados no
                     * suman, como en el total del pie.
                     */
                    footer: (_day: string, group: readonly OrderSummary[]) => {
                      const vigentes = group.filter((order) => order.status !== 'CANCELLED');
                      const currency = vigentes[0]?.currency ?? 'ARS';
                      const total = vigentes.reduce((sum, order) => sum + order.totalMinor, 0);
                      // Un pago dividido suma sólo su parte en efectivo (2026-11-17).
                      const cash = vigentes.reduce(
                        (sum, order) => sum + cashAmountOf(order, paymentMethods),
                        0,
                      );
                      return (
                        <>
                          Total <strong>{formatMoney(total, currency)}</strong>
                          <span aria-hidden="true"> · </span>
                          Total efectivo <strong>{formatMoney(cash, currency)}</strong>
                        </>
                      );
                    },
                  },
                }
              : {})}
            narrowViewKey="verdeo-intake-view"
            // Tocar la tarjeta abre la ficha del pedido sin salir de la cola: con treinta
            // pedidos cargados, mirar tres seguidos costaba tres viajes de ida y vuelta.
            onRowSelect={setViewing}
            caption="Pedidos"
            columns={intakeColumns
              .filter((column) => visibleColumns.includes(column.key))
              .map(
                // "Cobrado" es un tilde que se puede tocar cuando hay permiso para editar.
                (column) =>
                  column.key === 'editar-fechas' && permissions.includes('orders.edit')
                    ? dateEditColumn(column)
                    : column.key === 'pago'
                      ? {
                          ...column,
                          render: (order: OrderSummary) =>
                            permissions.includes('orders.edit') && paymentMethods.length > 0 ? (
                              <select
                                aria-label={`Medio de pago de ${order.customer.displayName}`}
                                className="inline-select"
                                onChange={(event) => void changePayment(order, event.target.value)}
                                value={paymentSelectValue(order.paymentExpectation, paymentMethods)}
                              >
                                {paymentOptionsWithSplit(
                                  paymentSelectValue(order.paymentExpectation, paymentMethods),
                                  paymentMethods,
                                  Boolean(order.paymentParts?.length),
                                ).map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              paymentMethodLabel(order.paymentExpectation, paymentMethods)
                            ),
                        }
                      : column.key === 'nuevo' && permissions.includes('orders.edit')
                        ? {
                            ...column,
                            render: (order: OrderSummary) => (
                              <label className="paid-check">
                                <input
                                  aria-label={`${order.customer.displayName} es cliente nuevo`}
                                  checked={Boolean(order.customer.isNew)}
                                  onChange={() => void toggleNew(order)}
                                  type="checkbox"
                                />
                              </label>
                            ),
                          }
                        : column.key === 'cobrado' && permissions.includes('orders.edit')
                          ? {
                              ...column,
                              render: (order: OrderSummary) =>
                                isNoCharge(order.paymentExpectation) ? (
                                  '—'
                                ) : order.paymentParts?.length ? (
                                  // Pago dividido (2026-11-17): un tilde por parte.
                                  <div className="paid-parts">
                                    {order.paymentParts.map((part) => (
                                      <label className="paid-check" key={part.position}>
                                        <input
                                          aria-label={`Marcar ${part.method} de ${order.customer.displayName} como cobrado`}
                                          checked={Boolean(part.paidAt)}
                                          onChange={() =>
                                            setPayingPart({ order, part: part.position })
                                          }
                                          type="checkbox"
                                        />
                                        <span>
                                          {part.method}{' '}
                                          {formatMoney(part.amountMinor, order.currency)}
                                        </span>
                                      </label>
                                    ))}
                                  </div>
                                ) : (
                                  <label className="paid-check">
                                    <input
                                      aria-label={`Marcar ${order.customer.displayName} como cobrado`}
                                      checked={Boolean(order.paidAt)}
                                      onChange={() => setPaying(order)}
                                      type="checkbox"
                                    />
                                    <span>{order.paidAt ? 'Cobrado' : 'Pendiente'}</span>
                                  </label>
                                ),
                            }
                          : column,
              )}
            empty={
              <EmptyState
                action={
                  statusFilter || search.trim() || periodId ? (
                    <button
                      className="button button-secondary"
                      onClick={() => {
                        setStatusFilter('');
                        setSearchInput('');
                        setPeriodId('');
                      }}
                      type="button"
                    >
                      Limpiar los filtros
                    </button>
                  ) : permissions.includes('orders.create') ? (
                    <button
                      className="button button-primary"
                      onClick={() => setFormOpen(true)}
                      type="button"
                    >
                      + Nuevo pedido
                    </button>
                  ) : null
                }
                body={
                  statusFilter || search.trim() || periodId
                    ? 'Puede ser el recorte y no la semana: probá con "Todos los períodos" o con el estado en "Todos".'
                    : 'Cuando entre el primero, aparece acá.'
                }
                title={
                  statusFilter || search.trim() || periodId
                    ? 'Ningún pedido coincide con este filtro'
                    : 'Todavía no hay pedidos'
                }
              />
            }
            rowKey={(order) => order.id}
            rowTone={orderRowTone}
            rows={orders}
            {...(canDelete
              ? {
                  selection: {
                    label: (order: OrderSummary) =>
                      `Tildar el pedido de ${order.customer.displayName}`,
                    onToggle: (keys: readonly string[], on: boolean) =>
                      setPicked((current) => {
                        const next = new Set(current);
                        for (const key of keys) {
                          if (on) next.add(key);
                          else next.delete(key);
                        }
                        return next;
                      }),
                    selected: picked,
                  },
                }
              : {})}
          />
          <div aria-hidden="true" ref={listEndRef} />
          {nextCursor ? (
            <button
              className="button button-secondary mt-4"
              disabled={loadingMore}
              onClick={() => void loadMore(nextCursor)}
              type="button"
            >
              {loadingMore ? 'Cargando…' : 'Cargar más'}
            </button>
          ) : null}
          {/*
            Al pie, en una línea, lo que viene después en el día: imprimir las etiquetas y armar el
            reparto. Arriba ocupaba un bloque entero para dos botones.
          */}
          {orders.length > 0 ? (
            <div className="orders-footer-bar">
              <div className="orders-footer-links">
                {permissions.includes('production.read') ? (
                  <Link className="button button-secondary" to="/app/etiquetas">
                    Etiquetas
                  </Link>
                ) : null}
                {permissions.includes('routes.read') ? (
                  <Link className="button button-secondary" to="/app/reparto/rutas">
                    Rutas y repartos
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {noChargeFor ? (
        <ReasonDialog
          confirmLabel="Pasar a Sin pago"
          detail="El total pasa a $0 y queda fuera de lo que hay que cobrar. Se sigue cocinando y entregando. El motivo queda en las notas."
          onCancel={() => setNoChargeFor(null)}
          onConfirm={async (reason) => {
            const order = noChargeFor;
            setNoChargeFor(null);
            await changePayment(order, NO_CHARGE_PAYMENT_CODE, reason);
          }}
          placeholder="Prueba, regalo, compensación…"
          title={`¿El pedido de ${noChargeFor.customer.displayName} va sin pago?`}
        />
      ) : null}

      {paying ? (
        <ConfirmDialog
          confirmLabel={paying.paidAt ? 'Volver a pendiente' : 'Marcar como cobrado'}
          detail={
            paying.paidAt
              ? `El pedido de ${paying.customer.displayName} (${formatMoney(paying.totalMinor, paying.currency)}) figura como cobrado. Va a volver a pendiente de pago.`
              : `El pedido de ${paying.customer.displayName} (${formatMoney(paying.totalMinor, paying.currency)}) pasa de pendiente a cobrado. Confirmalo sólo si el pago ya entró.`
          }
          onCancel={() => setPaying(null)}
          onConfirm={async () => {
            await togglePaid(paying);
            setPaying(null);
          }}
          title={paying.paidAt ? '¿Volver a pendiente?' : '¿Ya pagó?'}
          tone={paying.paidAt ? 'destructivo' : 'normal'}
        />
      ) : null}

      {payingPart && payingPartRow ? (
        <ConfirmDialog
          confirmLabel={payingPartRow.paidAt ? 'Volver a pendiente' : 'Marcar como cobrado'}
          detail={
            payingPartRow.paidAt
              ? `La parte en ${payingPartRow.method} (${formatMoney(payingPartRow.amountMinor, payingPart.order.currency)}) del pedido de ${payingPart.order.customer.displayName} figura como cobrada. Va a volver a pendiente.`
              : `La parte en ${payingPartRow.method} (${formatMoney(payingPartRow.amountMinor, payingPart.order.currency)}) del pedido de ${payingPart.order.customer.displayName} pasa a cobrada. El pedido queda cobrado cuando están todas las partes.`
          }
          onCancel={() => setPayingPart(null)}
          onConfirm={async () => {
            await togglePaid(payingPart.order, payingPart.part);
            setPayingPart(null);
          }}
          title={
            payingPartRow.paidAt
              ? '¿Volver a pendiente?'
              : `¿Ya pagó la parte en ${payingPartRow.method.toLowerCase()}?`
          }
          tone={payingPartRow.paidAt ? 'destructivo' : 'normal'}
        />
      ) : null}

      {splitting ? (
        <SplitPaymentDialog
          currency={splitting.currency}
          current={splitting.paymentParts ?? []}
          customerName={splitting.customer.displayName}
          methods={paymentMethods}
          onCancel={() => setSplitting(null)}
          onSave={(parts) => saveSplit(splitting, parts)}
          totalMinor={splitting.totalMinor}
        />
      ) : null}

      {bulkDeleting ? (
        <ReasonDialog
          confirmLabel={
            pickedOrders.length === 1
              ? 'Eliminar 1 pedido'
              : `Eliminar ${String(pickedOrders.length)} pedidos`
          }
          detail={
            `${pickedOrders.length === 1 ? 'El pedido tildado deja' : `Los ${String(pickedOrders.length)} pedidos tildados dejan`} de existir. Si alguno fue un pedido real que no va, conviene cancelarlo: así queda a la vista. El motivo vale para todos.` +
            (pickedOrders.some(
              (order) => order.paidAt || order.paymentParts?.some((part) => part.paidAt),
            )
              ? ' Hay pedidos que figuran como cobrados: esos cobros también se borran.'
              : '')
          }
          label="Motivo (opcional, vale para todos)"
          onCancel={() => setBulkDeleting(false)}
          onConfirm={(reason) => removePicked(reason)}
          optional
          placeholder="Ej. pedidos de prueba"
          title={
            pickedOrders.length === 1
              ? '¿Eliminar el pedido tildado?'
              : `¿Eliminar ${String(pickedOrders.length)} pedidos?`
          }
        />
      ) : null}

      {reverting ? (
        <ReasonDialog
          confirmLabel="Revertir"
          detail={`Vuelve a ${reverting.status === 'DELIVERED' ? 'listo para entregar' : 'confirmado'}. Queda en el historial del pedido, con el motivo.`}
          onCancel={() => setReverting(null)}
          onConfirm={(reason) => revert(reverting, reason)}
          placeholder="Ej. se marcó listo por error"
          title={`¿Revertir el pedido de ${reverting.customer.displayName}?`}
        />
      ) : null}

      {deleting ? (
        <ReasonDialog
          confirmLabel="Eliminar"
          detail={
            `El pedido de ${deleting.customer.displayName} deja de existir. Si fue un pedido real que ` +
            `no va, conviene cancelarlo: así queda a la vista.` +
            (deleting.paidAt ? ' Figura como cobrado: ese cobro también se borra.' : '')
          }
          label="Motivo (opcional)"
          onCancel={() => setDeleting(null)}
          onConfirm={(reason) => remove(deleting, reason)}
          optional
          placeholder="Ej. pedido de prueba"
          title={`¿Eliminar el pedido de ${deleting.customer.displayName}?`}
        />
      ) : null}
      {cancelling ? (
        <CancelOrderDialog
          cooked={COOKED.includes(cancelling.status)}
          onCancel={() => setCancelling(null)}
          orderId={cancelling.id}
          onConfirm={(input) => cancelOrder(cancelling, input)}
          orderNumber={`el pedido de ${cancelling.customer.displayName}`}
        />
      ) : null}

      {savedNumber ? (
        <AfterSaveDialog
          detail={`Quedó ${savedConfirmed ? 'confirmado' : 'como borrador'}.`}
          keepLabel="Conservar los datos"
          newLabel="Cargar otro pedido"
          onKeep={() => setSavedNumber(null)}
          onNew={() => {
            // Vaciar de verdad: el formulario, lo elegido y el cliente —con su domicilio—. Lo
            // guardado no se pierde, ya está en la base.
            clearIntakeForm();
            setSavedNumber(null);
          }}
          title="Pedido registrado"
        >
          {savedToLocate && permissions.includes('orders.edit') ? (
            <div className="after-save-locate">
              <p>Esta dirección todavía no está ubicada en el mapa.</p>
              <LocateOrderControl
                address={savedToLocate.address}
                onLocated={() => undefined}
                orderId={savedToLocate.id}
              />
            </div>
          ) : null}
        </AfterSaveDialog>
      ) : null}

      {editingOrderId ? (
        <OrderEditDialog
          onClose={() => setEditingOrderId(null)}
          onSaved={() => {
            setEditingOrderId(null);
            void reloadAfterChange();
          }}
          orderId={editingOrderId}
        />
      ) : null}
      {viewing ? (
        <OrderDetailDialog
          onClose={() => setViewing(null)}
          order={viewing}
          paymentMethods={paymentMethods}
        />
      ) : null}
      {importOpen ? (
        <OrderImportDialog
          onClose={() => setImportOpen(false)}
          onCreateCustomer={createCustomerFrom}
          onImported={() => void reloadAfterChange()}
        />
      ) : null}
    </DashboardShell>
  );
}

/**
 * "Es cliente nuevo" al crear un cliente desde Nuevo pedido (2026-10-27).
 *
 * Arranca como cada persona lo eligió en Ajustes → Apariencia ("Al tomar pedidos"); sin elegir,
 * sin marcar. Es un componente aparte porque la preferencia vive en el shell, y la página lo monta
 * desde afuera: sólo un hijo puede leerla. La `key` lo vuelve a armar si la preferencia llega
 * después de abrir el formulario.
 */
function NewCustomerIsNewSwitch() {
  const preferred = useContext(AppearanceContext)?.newCustomerIsNew ?? false;
  return (
    <label className="label-switch field-wide">
      <input
        defaultChecked={preferred}
        key={String(preferred)}
        name="newCustomerIsNew"
        type="checkbox"
      />
      Es cliente nuevo
    </label>
  );
}

/**
 * Nuevo pedido en escritorio, en un modal (2026-12-08).
 *
 * Abajo de la barra el formulario quedaba debajo de los avisos y los paneles: había que bajar hasta
 * encontrarlo y volver a subir para ver la tabla. En primer plano se carga sin perder el lugar. En el
 * teléfono sigue en la página. Cerrar no borra nada: el borrador del formulario lo guarda. No se
 * cierra con un clic afuera, para no perder la carga por un clic de más; sí con Escape, salvo con la
 * lista de clientes abierta (ahí Escape es de la lista).
 */
function IntakeFormFrame({
  busy,
  children,
  modal,
  onClose,
}: {
  busy: boolean;
  children: ReactNode;
  modal: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!modal) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy && !event.defaultPrevented) onClose();
    }
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [busy, modal, onClose]);

  if (!modal) return <>{children}</>;
  return (
    <div
      aria-label="Nuevo pedido"
      aria-modal="true"
      className="modal-backdrop intake-modal"
      role="dialog"
    >
      <div className="intake-modal-panel">
        <header className="intake-modal-head">
          <h2>Nuevo pedido</h2>
          <button
            aria-label="Cerrar"
            className="button button-secondary"
            onClick={onClose}
            type="button"
          >
            Cerrar
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
