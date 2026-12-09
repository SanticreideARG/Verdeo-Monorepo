import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { apiRequest, storeOperatingSiteId, storedOperatingSiteId } from '../lib/api.js';
import { AppearanceContext, type AppearanceState } from '../lib/appearanceContext.js';
import { ANALYSIS_TAB_PERMISSIONS } from './AnalysisTabs.js';
import { useNarrowViewport } from '../lib/useNarrowViewport.js';
import {
  AppearanceMenu,
  FONT_OPTIONS,
  SCALE_OPTIONS,
  type SeasonControl,
} from './AppearanceMenu.js';
import { HalloweenDecor } from './HalloweenDecor.js';
import {
  activeSeason,
  seasonTurnedOff,
  seasonUntilLabel,
  setSeasonTurnedOff,
} from '../lib/seasonalTheme.js';
import { THEMES } from '../lib/themes.js';
import { ChatDock } from './ChatDock.js';
import { HoverTip } from './HoverTip.js';
import { OperatorAssistant } from './OperatorAssistant.js';
import { bottomNavLayout } from '../lib/bottomNav.js';
import { PresenceControl } from './PresenceControl.js';
import { SystemStatusButton } from './SystemStatusButton.js';
import { SETTINGS_ACCESS_PERMISSION } from './SettingsGate.js';
import { isSettingsPath, SETTINGS_HOME } from '../lib/settingsCatalog.js';
import { useFeedUnread } from '../lib/feedUnread.js';
import { RequestProgressBar } from './RequestProgressBar.js';
import { ToastHost } from './ToastHost.js';
import { WeatherWidget } from './WeatherWidget.js';
import { WorkingPeriodBanner } from './WorkingPeriodBanner.js';

export interface DashboardProfile {
  permissions: string[];
  session: { expiresAt: string; id: string };
  user: { avatarUrl: string | null; displayName: string; email: string | null; id: string };
}

interface ScopeSite {
  active: boolean;
  displayName: string;
  id: string;
  orderPrefix: string;
  slug: string;
  timezone: string;
}

interface ScopeResponse {
  canSelectGlobal: boolean;
  defaultSiteId: string | null;
  sites: ScopeSite[];
}

const GLOBAL_OPTION = 'global';

type IconName =
  | 'ai'
  | 'audit'
  | 'chat'
  | 'content'
  | 'customers'
  | 'help'
  | 'ordersNew'
  | 'menusNew'
  | 'payments'
  | 'stats'
  | 'survey'
  | 'whatsapp'
  | 'dashboard'
  | 'delivery'
  | 'kitchen'
  | 'menus'
  | 'orders'
  | 'settings'
  | 'users';

interface NavigationItem {
  href: string;
  icon: IconName;
  label: string;
  permission?: string;
  // Any-of: for an item that fans out to several permission-gated sub-pages (e.g. the "Ajustes"
  // tab strip) rather than a single one. Mutually exclusive with `permission` in practice, but
  // both are checked if both are set.
  permissions?: readonly string[];
  /** Se esconde si se tiene este permiso: la misma pantalla ya está a mano en otra entrada. */
  unlessPermission?: string;
}

/**
 * Los consejos al pasar el mouse por el menú lateral (2026-12-05): una línea de qué hay en cada
 * sección. Breves: los lee quien duda, no quien ya sabe adónde va.
 */
const NAV_TIPS: Readonly<Record<string, string>> = {
  '/app': 'El inicio: novedades del equipo, alertas y lo que hay para hoy.',
  '/app/clientes': 'Fichas, domicilios, deuda y el historial de cada cliente.',
  '/app/cocina': 'Qué cocinar en el período, especiales, stock y planillas para cocina.',
  '/app/estadisticas': 'Contabilidad: ventas, cobros, ciudades y menús, período contra período.',
  '/app/encuestas': 'Lo que contestaron los clientes en las encuestas.',
  '/app/etiquetas': 'Las etiquetas de platos y menús para imprimir.',
  '/app/ia/workbench': 'Hera: preguntale por los datos o pedile una tarea armada.',
  '/app/menus': 'Los períodos: fechas, cierre y el menú de cada semana.',
  '/app/pedidos': 'Cargar, confirmar, cobrar y buscar pedidos.',
  '/app/por-cobrar': 'Quién debe, por período. Cobrar o dar de baja deudas.',
  '/app/reparto/rutas': 'Armar repartos, hojas de ruta y seguir la entrega.',
  [SETTINGS_HOME]: 'Configuración, usuarios, auditoría y respaldos.',
};

const navigationClusters: Array<{ items: NavigationItem[]; label: string }> = [
  {
    label: 'General',
    items: [
      { href: '/app', icon: 'dashboard', label: 'Dashboard' },
      {
        /*
         * "Contabilidad" (2026-12-08, antes "Estadísticas"): los números del negocio, sólo para
         * superusuarios (`stats.read`). Encuestas cuelga de acá como pestaña; quien no tiene
         * Contabilidad ve Encuestas como entrada propia, abajo.
         */
        href: '/app/estadisticas',
        icon: 'stats',
        label: 'Contabilidad',
        permissions: ANALYSIS_TAB_PERMISSIONS.filter((permission) => permission === 'stats.read'),
      },
      {
        href: '/app/encuestas',
        icon: 'stats',
        label: 'Encuestas',
        permission: 'surveys.read',
        unlessPermission: 'stats.read',
      },
    ],
  },
  {
    label: 'Pedidos',
    items: [
      // Una sola entrada: tomar, confirmar, buscar y cobrar pasaron a ser la misma pantalla.
      { href: '/app/pedidos', icon: 'orders', label: 'Pedidos', permission: 'orders.read' },
      // Lo impago de los períodos cerrados, por cliente.
      {
        href: '/app/por-cobrar',
        icon: 'payments',
        label: 'Por cobrar',
        permission: 'payments.read',
      },
    ],
  },
  {
    label: 'Menús',
    items: [
      // Sin entrada a "Configurar la semana": el botón para armarla vive dentro de Períodos, que es
      // donde se mira qué semanas hay antes de crear una nueva. Dos accesos a lo mismo, uno al lado
      // del otro, sólo obligan a elegir.
      { href: '/app/menus', icon: 'menus', label: 'Períodos', permission: 'production.read' },
    ],
  },
  // "Operación" used to be one seven-item cluster — everything from Clientes to Mensajes.
  // Unlike the Ajustes settings pages (small, rarely visited, safe to hide behind a tab click),
  // these are the tools staff live in during a shift and need one click away at all times, so
  // splitting into three smaller, independently-collapsible clusters by workflow — instead of
  // consolidating into tabs — is what actually reduces clutter without hiding daily-use pages.
  {
    label: 'Clientes',
    items: [
      {
        href: '/app/clientes',
        icon: 'customers',
        label: 'Clientes',
        permission: 'customers.read',
      },
    ],
  },
  {
    label: 'Producción y reparto',
    items: [
      {
        href: '/app/cocina',
        icon: 'kitchen',
        label: 'Cocina',
        permission: 'production.read',
      },
      {
        href: '/app/etiquetas',
        icon: 'menusNew',
        label: 'Etiquetas',
        permission: 'production.read',
      },
      {
        href: '/app/reparto/rutas',
        icon: 'delivery',
        label: 'Rutas y repartos',
        permission: 'routes.read',
      },
    ],
  },
  /*
   * "Mensajería" (Mensajes y Avisos) salió del menú el 2026-11-25: por ahora no se usa. Las
   * pantallas siguen en /app/mensajes y /app/avisos; para volver a mostrarlas, reponer la sección.
   */
  {
    label: 'Inteligencia',
    items: [
      {
        href: '/app/ia/workbench',
        icon: 'ai',
        label: 'Hera IA',
        // Lo usan todos los que tienen permiso de IA (BUHO_WORKBENCH_PLAN.md).
        permission: 'ai.use',
      },
    ],
  },
  {
    label: 'Administración',
    items: [
      /*
       * Una entrada para todo lo que se configura o se audita.
       *
       * Eran cuatro —Usuarios, Ajustes, Auditoría, Respaldos— para cosas que se tocan en el mismo
       * momento y casi nunca. El menú lateral es de lo que se usa todos los días; esto se usa una
       * vez por mes y adentro tiene su propia navegación.
       */
      {
        href: SETTINGS_HOME,
        icon: 'settings',
        label: 'Panel de control',
        // Una sola llave para todo el panel; adentro, cada sección pide además la suya.
        permission: SETTINGS_ACCESS_PERMISSION,
      },
    ],
  },
];

const themes = THEMES;

const FONT_KEYS = new Set(FONT_OPTIONS.map((item) => item.value as string));
const SCALE_KEYS = new Set(SCALE_OPTIONS.map((item) => item.value as string));

/** Un valor que el catálogo no conoce cae al de por defecto en vez de romper la pantalla. */
function known(value: string | null | undefined, allowed: Set<string>, fallback: string): string {
  return value && allowed.has(value) ? value : fallback;
}

/**
 * Las cuatro pantallas de un turno, para la barra inferior del teléfono.
 *
 * No son las cuatro "más importantes" en abstracto: son a las que se vuelve una y otra vez durante
 * el día. Configurar la semana o repartir permisos importan más y no están acá, porque se hacen una
 * vez y desde un escritorio. Lo que no entra se alcanza por "Más", que abre el mismo cajón.
 */
const shiftNavigation: readonly NavigationItem[] = [
  { href: '/app/pedidos', icon: 'ordersNew', label: 'Pedidos', permission: 'orders.read' },
  { href: '/app/cocina', icon: 'kitchen', label: 'Cocina', permission: 'production.read' },
  { href: '/app/reparto/rutas', icon: 'delivery', label: 'Rutas', permission: 'routes.read' },
  { href: '/app/clientes', icon: 'customers', label: 'Clientes', permission: 'customers.read' },
];

/**
 * The count that belongs on a nav item, or nothing.
 *
 * Deliberadamente uno solo con número: los pedidos que nadie confirmó. Un número en cada entrada es
 * un número que nadie lee. El de mensajes sin leer se mudó al ícono de la barra, junto al chat. El
 * tablero lleva un punto, sin número, cuando hay publicaciones que no viste.
 */
function navBadge(href: string, pendingOrders: number, feedUnread = 0): ReactNode {
  if (href === '/app' && feedUnread > 0) {
    return <b aria-label="Novedades sin ver" className="nav-dot" title="Novedades sin ver" />;
  }
  const count = href === '/app/pedidos' ? pendingOrders : 0;
  if (count <= 0) return null;
  return (
    <b className="nav-badge" title={`${count} sin ver`}>
      {/* Past ten the exact number does not change what you do about it. */}
      {count > 10 ? '+10' : count}
    </b>
  );
}

function NavIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    ai: (
      <>
        <path d="M9.8 16.1 9 19l-.8-2.9a4.6 4.6 0 0 0-3.2-3.2L2 12l3-.9a4.6 4.6 0 0 0 3.2-3.2L9 5l.8 2.9a4.6 4.6 0 0 0 3.2 3.2l3 .9-3 .9a4.6 4.6 0 0 0-3.2 3.2Z" />
        <path d="m18 3 .4 1.4A2.3 2.3 0 0 0 20 6l1.5.4-1.5.4a2.3 2.3 0 0 0-1.6 1.6L18 10l-.4-1.6A2.3 2.3 0 0 0 16 6.8l-1.5-.4L16 6a2.3 2.3 0 0 0 1.6-1.6L18 3Z" />
      </>
    ),
    chat: (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.6 9.6 0 0 1-2.8-.4L3 21l1.6-4.6A8.2 8.2 0 0 1 3.6 11.5 8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z" />
      </>
    ),
    customers: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
      </>
    ),
    audit: (
      <>
        <path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H14l5 5v12.5a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 20.5Z" />
        <path d="M14 3v5h5" />
        <path d="m9 14 2 2 4-4" />
      </>
    ),
    content: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 9h18M8 20V9" />
      </>
    ),
    help: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.5 9.5a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.1-2.5 3.8" />
        <path d="M12 17.6h.01" />
      </>
    ),
    ordersNew: (
      <>
        <path d="M4 6h10M4 11h7M4 16h5" />
        <path d="M17 12v7M13.5 15.5h7" />
      </>
    ),
    menusNew: (
      <>
        <path d="M5 4h9l4 4v3" />
        <path d="M14 4v4h4" />
        <path d="M5 4v16h6" />
        <path d="M17 14v7M13.5 17.5h7" />
      </>
    ),
    payments: (
      <>
        <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
        <path d="M2.5 10h19" />
        <path d="M6 14.5h3" />
      </>
    ),
    survey: (
      <>
        <path d="M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21.5H8A1.5 1.5 0 0 1 6.5 20V5A1.5 1.5 0 0 1 8 3.5Z" />
        <path d="M9.5 9h5M9.5 12.5h5M9.5 16h3" />
      </>
    ),
    whatsapp: (
      <>
        <path d="M20.5 11.7a8.4 8.4 0 0 1-12.2 7.5L3.5 20.5l1.4-4.7A8.4 8.4 0 1 1 20.5 11.7Z" />
        <path d="M8.8 9.2c0 3.2 2.8 6 6 6" />
      </>
    ),
    stats: (
      <>
        <path d="M3 3v16a2 2 0 0 0 2 2h16" />
        <rect x="7" y="12" width="3" height="5" rx="1" />
        <rect x="12.5" y="8" width="3" height="9" rx="1" />
        <rect x="18" y="4.5" width="3" height="12.5" rx="1" />
      </>
    ),
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="3" width="7" height="7" rx="2" />
        <rect x="3" y="14" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
      </>
    ),
    delivery: (
      <>
        <path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z" />
        <circle cx="7" cy="19" r="2" />
        <circle cx="18" cy="19" r="2" />
      </>
    ),
    kitchen: (
      <>
        <path d="M8 3v7a4 4 0 0 1-4 4V3M6 3v18M15 3v18M15 3c3 0 5 2.2 5 5s-2 5-5 5" />
      </>
    ),
    menus: (
      <>
        <path d="M4 5h16M4 12h16M4 19h10" />
        <circle cx="2" cy="5" r=".5" />
        <circle cx="2" cy="12" r=".5" />
        <circle cx="2" cy="19" r=".5" />
      </>
    ),
    orders: (
      <>
        <path d="M7 3h10v4H7z" />
        <path d="M5 5H3v16h18V5h-2M8 12h8M8 16h5" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="8.5" cy="7" r="4" />
        <path d="M20 8v6M23 11h-6" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className="dashboard-nav-icon"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function isNavigationActive(pathname: string, hash: string, href: string): boolean {
  const [targetPath, targetHash = ''] = href.split('#');
  if (targetPath !== pathname) return false;
  // A plain route (no hash in href) is only active with no hash in the URL either — otherwise
  // e.g. '/app' would read as active while viewing '/app#usuarios'.
  return targetHash ? hash === `#${targetHash}` : hash === '';
}

export function DashboardShell({
  children,
  onLogout,
  profile,
}: {
  children: ReactNode;
  onLogout: () => void;
  profile: DashboardProfile;
}) {
  const location = useLocation();
  const narrow = useNarrowViewport();
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingOrders, setPendingOrders] = useState(0);
  const feedUnread = useFeedUnread(profile.permissions.includes('feed.post'));
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => window.localStorage.getItem('verdeo-sidebar-collapsed') === 'true',
  );
  const [now, setNow] = useState(() => new Date());
  const [scope, setScope] = useState<ScopeResponse | null>(null);
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(() =>
    storedOperatingSiteId(),
  );
  // localStorage es el arranque, no la fuente de verdad: pinta bien en el primer frame y evita el
  // parpadeo mientras llega la preferencia guardada en la cuenta, que es la que manda.
  const [theme, setTheme] = useState<string>(() =>
    known(
      window.localStorage.getItem('verdeo-dashboard-theme'),
      new Set(themes.map((item) => item.value)),
      'natural',
    ),
  );
  /*
   * El tema de temporada (HALLOWEEN_THEME_PLAN.md): entre sus fechas se pone solo, encima del tema
   * elegido, y quien no lo quiera lo saca en Apariencia (se recuerda en este equipo, esa temporada).
   * Se relee en cada render: a medianoche puede empezar otra temporada, que no viene sacada.
   */
  const season = activeSeason(now);
  const [, setSeasonOffChanged] = useState(0);
  const seasonOn = season !== null && !seasonTurnedOff(season, now);
  const seasonControl: SeasonControl | null = season
    ? {
        label: season.label,
        on: seasonOn,
        onChange: (on) => {
          setSeasonTurnedOff(season, new Date(), !on);
          setSeasonOffChanged((count) => count + 1);
        },
        until: seasonUntilLabel(season),
      }
    : null;
  const [uiFont, setUiFont] = useState<string>(() =>
    known(window.localStorage.getItem('verdeo-ui-font'), FONT_KEYS, 'barlow'),
  );
  const [textScale, setTextScale] = useState<string>(() =>
    known(window.localStorage.getItem('verdeo-text-scale'), SCALE_KEYS, 'normal'),
  );
  // Vive sólo en la cuenta: hasta que llega, "Es cliente nuevo" arranca sin marcar.
  const [newCustomerIsNew, setNewCustomerIsNew] = useState(false);

  useEffect(() => {
    // Sin segundero alcanza con mirar cada tanto: no vale la pena repintar el panel cada segundo.
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => setMenuOpen(false), [location.pathname, location.hash]);

  // Client-side navigation does not scroll to an anchor on its own, which the browser used to do
  // for us. Retried on the next frame so the target exists even when the screen just mounted.
  useEffect(() => {
    if (!location.hash) return;
    const target = location.hash.slice(1);
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.hash, location.pathname]);

  useEffect(() => {
    if (!profile.permissions.includes('orders.confirm')) return;
    let active = true;
    void apiRequest('/api/v1/orders?status=DRAFT&limit=11')
      .then(async (response) => {
        if (!response.ok || !active) return;
        const body = (await response.json()) as { items: unknown[] };
        if (active) setPendingOrders(body.items.length);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [profile.permissions]);

  useEffect(() => {
    window.localStorage.setItem('verdeo-dashboard-theme', theme);
  }, [theme]);

  /**
   * La escala va en `html` y no en el shell porque la hoja está escrita en `rem`, que es relativa a
   * la raíz: puesta en cualquier otro nodo no movería nada.
   */
  useEffect(() => {
    const root = document.documentElement;
    root.dataset['uiFont'] = uiFont;
    root.dataset['textScale'] = textScale;
    window.localStorage.setItem('verdeo-ui-font', uiFont);
    window.localStorage.setItem('verdeo-text-scale', textScale);
  }, [textScale, uiFont]);

  // La preferencia guardada en la cuenta pisa la del navegador: es la que viaja entre máquinas.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const response = await apiRequest('/api/v1/me/appearance');
      if (!response.ok || cancelled) return;
      const saved = (await response.json()) as {
        fontKey: string | null;
        newCustomerIsNew: boolean | null;
        textScale: string | null;
        theme: string | null;
      };
      if (cancelled) return;
      setNewCustomerIsNew(saved.newCustomerIsNew === true);
      if (saved.theme) setTheme(known(saved.theme, new Set(themes.map((i) => i.value)), 'natural'));
      if (saved.fontKey) setUiFont(known(saved.fontKey, FONT_KEYS, 'barlow'));
      if (saved.textScale) setTextScale(known(saved.textScale, SCALE_KEYS, 'normal'));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const saveAppearance = useCallback((patch: Record<string, boolean | string>) => {
    // Sin await ni toast: si la preferencia no llega a guardarse, el cambio local ya se ve y la
    // próxima vez se vuelve a intentar. Interrumpir a alguien por esto sería peor que el fallo.
    void apiRequest('/api/v1/me/appearance', {
      body: JSON.stringify(patch),
      method: 'PATCH',
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    window.localStorage.setItem('verdeo-sidebar-collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  // The stored selection is validated against the server on every mount: a user who lost access to
  // an operation falls back to their default instead of sending a header that would answer 403.
  useEffect(() => {
    let active = true;
    void apiRequest('/api/v1/scope')
      .then(async (response) => {
        if (!response.ok) throw new Error('scope');
        const body = (await response.json()) as ScopeResponse;
        if (!active) return;

        setScope(body);

        const stored = storedOperatingSiteId();
        if (stored && body.sites.some((site) => site.id === stored)) {
          setSelectedSiteId(stored);
          return;
        }
        const fallback = body.canSelectGlobal ? null : body.defaultSiteId;
        storeOperatingSiteId(fallback);
        setSelectedSiteId(fallback);
      })
      .catch(() => {
        if (active) setScope(null);
      });
    return () => {
      active = false;
    };
  }, []);

  function selectScope(value: string) {
    const next = value === GLOBAL_OPTION ? null : value;
    setSelectedSiteId(next);
    /*
     * Guardar avisa, y la pantalla en curso se vuelve a montar sola (ver App.tsx).
     *
     * Sigue vigente la razón por la que antes esto recargaba: cada vista abierta tiene datos de la
     * ciudad anterior, y mostrarlos bajo el rótulo de otra es peor que perderlos. Lo que cambia es
     * el precio: volver a montar la pantalla vuelve a pedir sus datos sin volver a bajar la
     * aplicación, sin pasar por el login y sin la pantalla en blanco.
     */
    storeOperatingSiteId(next);
  }

  const visibleClusters = useMemo(
    () =>
      navigationClusters
        .map((cluster) => ({
          ...cluster,
          items: cluster.items.filter((item) => {
            if (item.permission && !profile.permissions.includes(item.permission)) return false;
            if (item.permissions && !item.permissions.some((p) => profile.permissions.includes(p)))
              return false;
            if (item.unlessPermission && profile.permissions.includes(item.unlessPermission))
              return false;
            return true;
          }),
        }))
        .filter((cluster) => cluster.items.length > 0),
    [profile.permissions],
  );

  const dateLabel = new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  })
    .format(now)
    // Sólo la primera letra: con text-transform salía «6 De Noviembre».
    .replace(/^./, (letter) => letter.toLocaleUpperCase('es-AR'));
  const timeLabel = new Intl.DateTimeFormat('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  const initial = profile.user.displayName.trim().slice(0, 1).toLocaleUpperCase('es-AR') || 'V';
  // The selected operation drives the weather city; with no selection (global view or nothing
  // loaded yet) it falls back to the first site the session can reach.
  const weatherCityName =
    scope?.sites.find((site) => site.id === selectedSiteId)?.displayName ??
    scope?.sites[0]?.displayName ??
    null;

  /**
   * Estado, calendario y apariencia: tres controles que se tocan una vez por día o menos, y que en
   * escritorio viven en la barra. En un teléfono la barra sólo tiene lugar para lo que se usa a cada
   * rato — el menú y la ciudad — así que estos bajan al cajón. Es el mismo nodo montado en otro
   * padre, no una segunda copia.
   */
  const secondaryTools = (
    <>
      <PresenceControl enabled={profile.permissions.includes('chat.use')} />
      {profile.permissions.includes('audit.read') ? <SystemStatusButton /> : null}
      {profile.permissions.includes('calendar.use') ? (
        <Link
          aria-label="Calendario"
          className="dashboard-topbar-icon"
          title="Calendario"
          to="/app/calendario"
        >
          <svg
            aria-hidden="true"
            fill="none"
            height="18"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
            width="18"
          >
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
        </Link>
      ) : null}
      <AppearanceMenu
        font={uiFont}
        onFont={(value) => {
          setUiFont(value);
          saveAppearance({ fontKey: value });
        }}
        onScale={(value) => {
          setTextScale(value);
          saveAppearance({ textScale: value });
        }}
        onTheme={(value) => {
          setTheme(value);
          saveAppearance({ theme: value });
        }}
        scale={textScale}
        season={seasonControl}
        theme={theme}
        themes={themes}
      />
    </>
  );

  /*
   * Se expone para que Ajustes → Apariencia monte los mismos controles. Es el mismo estado, no una
   * copia: dos copias terminarían discrepando sobre qué tema está puesto.
   */
  const appearance: AppearanceState = {
    font: uiFont,
    newCustomerIsNew,
    scale: textScale,
    setFont: (value) => {
      setUiFont(value);
      saveAppearance({ fontKey: value });
    },
    setNewCustomerIsNew: (value) => {
      setNewCustomerIsNew(value);
      saveAppearance({ newCustomerIsNew: value });
    },
    setScale: (value) => {
      setTextScale(value);
      saveAppearance({ textScale: value });
    },
    season: seasonControl,
    setTheme: (value) => {
      setTheme(value);
      saveAppearance({ theme: value });
    },
    theme,
  };

  const shiftEntries = shiftNavigation.filter(
    (item) => !item.permission || profile.permissions.includes(item.permission),
  );
  // Mismos botones a cada lado del logo, para que quede en el centro exacto (arriba del botón de
  // inicio de Android). "Más" sólo aparece cuando hace falta para emparejar: ver `bottomNavLayout`.
  const { left: middle, showMore } = bottomNavLayout(shiftEntries.length);
  const renderShiftLink = (item: NavigationItem) => (
    <Link
      aria-current={location.pathname === item.href ? 'page' : undefined}
      key={item.href}
      to={item.href}
    >
      <NavIcon name={item.icon} />
      <span>{item.label}</span>
      {navBadge(item.href, pendingOrders, feedUnread)}
    </Link>
  );
  return (
    <AppearanceContext.Provider value={appearance}>
      <div
        className={`dashboard-shell ${sidebarCollapsed ? 'has-collapsed-sidebar' : ''}`}
        data-theme={seasonOn && season ? season.key : theme}
      >
        {seasonOn && season?.key === 'halloween' ? <HalloweenDecor /> : null}
        <button
          aria-label="Cerrar navegación"
          className={`dashboard-sidebar-backdrop ${menuOpen ? 'is-visible' : ''}`}
          onClick={() => setMenuOpen(false)}
          type="button"
        />
        <aside className={`dashboard-sidebar ${menuOpen ? 'is-open' : ''}`}>
          <Link className="dashboard-brand" to="/app" aria-label="Verdeo, inicio">
            <img src="/brand/verdeo-icon-128.webp" alt="" width="38" height="38" />
            {seasonOn && season?.key === 'halloween' ? (
              <img
                alt=""
                className="halloween-pumpkin"
                height="30"
                src="/seasonal/halloween/halloween-pumpkin.png"
                width="30"
              />
            ) : null}
            <span>
              verdeo<strong>.</strong>
            </span>
          </Link>

          <nav className="dashboard-navigation" aria-label="Navegación del dashboard">
            {/*
             * Los grupos ya no llevan título ni se pliegan: con el nombre de cada pantalla a la
             * vista, el rótulo en gris ("GENERAL", "PEDIDOS") era una palabra más para saltear en
             * cada mirada. Queda la línea que los separa, que es lo que agrupaba de verdad. El
             * `aria-label` de cada grupo conserva esa agrupación para los lectores de pantalla.
             */}
            {visibleClusters.map((cluster) => {
              return (
                <section
                  aria-label={cluster.label}
                  className="dashboard-nav-cluster"
                  key={cluster.label}
                >
                  {cluster.items.map((item) => {
                    // "Panel de control" está activo en el inicio y en cada una de sus secciones.
                    const active =
                      item.href === SETTINGS_HOME
                        ? isSettingsPath(location.pathname)
                        : isNavigationActive(location.pathname, location.hash, item.href);
                    return (
                      <Link
                        className={active ? 'is-active' : ''}
                        data-tip={NAV_TIPS[item.href]}
                        key={item.label}
                        title={item.label}
                        to={item.href}
                      >
                        <NavIcon name={item.icon} />
                        <span>{item.label}</span>
                        {navBadge(item.href, pendingOrders, feedUnread)}
                        {active ? <i aria-hidden="true" /> : null}
                      </Link>
                    );
                  })}
                </section>
              );
            })}
          </nav>

          <button
            className="dashboard-sidebar-collapse"
            onClick={() => setSidebarCollapsed((current) => !current)}
            title={sidebarCollapsed ? 'Expandir menú' : 'Contraer menú'}
            type="button"
          >
            <svg
              aria-hidden="true"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5 3 12l6 7M3 12h18" />
            </svg>
            <span>Contraer menú</span>
          </button>

          {narrow ? <div className="dashboard-drawer-tools">{secondaryTools}</div> : null}

          <div className="dashboard-sidebar-footer">
            <Link className="dashboard-sidebar-user" to="/app/perfil">
              {profile.user.avatarUrl ? (
                <img alt="" src={profile.user.avatarUrl} />
              ) : (
                <span>{initial}</span>
              )}
              <div>
                <strong>{profile.user.displayName}</strong>
                <small>Equipo Verdeo</small>
              </div>
            </Link>
            <button
              aria-label="Cerrar sesión"
              onClick={onLogout}
              title="Cerrar sesión"
              type="button"
            >
              <svg
                aria-hidden="true"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 8V5a2 2 0 0 1 2-2h8v18h-8a2 2 0 0 1-2-2v-3M15 12H3m0 0 3-3m-3 3 3 3"
                />
              </svg>
            </button>
          </div>
        </aside>

        <div className="dashboard-workspace">
          <header className="dashboard-topbar">
            <button
              className="dashboard-menu-button"
              onClick={() => setMenuOpen(true)}
              type="button"
              aria-label="Abrir navegación"
            >
              <svg
                aria-hidden="true"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
            <div className="dashboard-topbar-welcome">
              <span>Buen día,</span>
              <strong>{profile.user.displayName}</strong>
            </div>
            <div className="dashboard-topbar-tools">
              {narrow ? null : secondaryTools}
              {scope && (scope.sites.length > 0 || scope.canSelectGlobal) ? (
                <label className="dashboard-scope">
                  <span>Ciudad</span>
                  <select
                    onChange={(event) => selectScope(event.target.value)}
                    value={selectedSiteId ?? GLOBAL_OPTION}
                  >
                    {scope.canSelectGlobal ? (
                      <option value={GLOBAL_OPTION}>Todas las ciudades</option>
                    ) : null}
                    {scope.sites.map((site) => (
                      <option key={site.id} value={site.id}>
                        {site.displayName}
                      </option>
                    ))}
                  </select>
                </label>
              ) : scope ? (
                // Sin ciudad asignada (2026-12-08): el selector desaparecía sin decir por qué.
                <span
                  className="dashboard-scope dashboard-scope-missing"
                  title="Pedile a un administrador que te asigne una ciudad en Panel de control → Usuarios."
                >
                  <span>Ciudad</span>
                  <strong>Sin ciudad asignada</strong>
                </span>
              ) : null}
              {profile.permissions.includes('chat.use') ? (
                <ChatDock
                  canSeePresence={profile.permissions.includes('chat.presence.read')}
                  canShareReference={profile.permissions.includes('chat.share_reference')}
                  narrow={narrow}
                  viewerUserId={profile.user.id}
                />
              ) : null}
              <WeatherWidget cityName={weatherCityName} />
              {profile.permissions.includes('calendar.use') ? (
                <Link className="dashboard-clock" title="Abrir el calendario" to="/app/calendario">
                  <span>{timeLabel}</span>
                  <small>{dateLabel}</small>
                </Link>
              ) : (
                <div className="dashboard-clock">
                  <span>{timeLabel}</span>
                  <small>{dateLabel}</small>
                </div>
              )}
              <Link
                aria-label="Mi perfil"
                className="dashboard-topbar-avatar"
                title="Mi perfil"
                to="/app/perfil"
              >
                {profile.user.avatarUrl ? <img alt="" src={profile.user.avatarUrl} /> : initial}
              </Link>
            </div>
          </header>
          <RequestProgressBar />
          <WorkingPeriodBanner />
          <main className="dashboard-content">{children}</main>
          <OperatorAssistant
            canAskOwl={profile.permissions.includes('ai.use')}
            canManage={profile.permissions.includes('help.manage')}
            displayName={profile.user.displayName}
          />
          <HoverTip />
          {narrow ? (
            <nav aria-label="Accesos del turno" className="dashboard-bottom-nav">
              {shiftEntries.slice(0, middle).map(renderShiftLink)}
              {/*
                El búho en el medio, y además el acceso al tablero.
                
                Una marca que sólo decora ocupa el lugar más cómodo de la barra sin dar nada a
                cambio. El tablero no estaba en ningún lado del teléfono —se llegaba por "Más"—,
                así que el lugar donde la vista cae sola es justo el que le corresponde.
              */}
              <Link
                aria-current={location.pathname === '/app' ? 'page' : undefined}
                aria-label="Tablero"
                className="bottom-nav-brand"
                to="/app"
              >
                <img alt="" height="44" src="/brand/verdeo-icon-128.webp" width="44" />
                {feedUnread > 0 ? <b aria-label="Novedades sin ver" className="nav-dot" /> : null}
              </Link>
              {shiftEntries.slice(middle).map(renderShiftLink)}
              {showMore ? (
                <button aria-label="Más secciones" onClick={() => setMenuOpen(true)} type="button">
                  <NavIcon name="settings" />
                  <span>Más</span>
                </button>
              ) : null}
            </nav>
          ) : null}
        </div>
        <ToastHost />
      </div>
    </AppearanceContext.Provider>
  );
}
