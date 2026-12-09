import { useCallback, useMemo, useEffect, useState, type FormEvent } from 'react';

import { ActionButton } from '../components/ActionButton.js';
import { DeskWorkNotice } from '../components/DeskWorkNotice.js';
import { DashboardShell } from '../components/DashboardShell.js';
import { EmptyState } from '../components/EmptyState.js';
import { DashboardFailed, DashboardLoading } from '../components/DashboardStatus.js';
import { SettingsTabs } from '../components/SettingsTabs.js';
import { fetchAllUsers } from '../lib/allUsers.js';
import { foldText } from '../lib/text.js';
import { apiRequest } from '../lib/api.js';
import { errorMessage } from '../lib/operations.js';
import { showToast } from '../lib/toast.js';
import { useDashboardProfile } from '../lib/useDashboardProfile.js';
import { formatDateTimeNumeric } from '../lib/dates.js';

interface UserRow {
  avatarUrl?: string | null;
  createdAt: string;
  displayName: string;
  id: string;
  roles: { displayName: string; key: string }[];
  status: string;
}

const UNASSIGNED_GROUP = 'Sin rol asignado';

function shortDate(iso: string): string {
  return new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' }).format(
    new Date(iso),
  );
}

/**
 * Groups the directory by role, filtered by the search box.
 *
 * A user with several roles appears under each of them: the question this list answers is "who are
 * the repartidores", and hiding someone from that group because they are also an admin would be
 * the wrong answer. Users with no role at all get their own group rather than disappearing.
 */
function groupUsersByRole(users: readonly UserRow[], search: string): [string, UserRow[]][] {
  const needle = foldText(search);
  const matching = needle
    ? users.filter((user) => foldText(user.displayName).includes(needle))
    : users;

  const groups = new Map<string, UserRow[]>();
  for (const user of matching) {
    const names =
      user.roles.length > 0 ? user.roles.map((role) => role.displayName) : [UNASSIGNED_GROUP];
    for (const name of names) {
      const bucket = groups.get(name);
      if (bucket) bucket.push(user);
      else groups.set(name, [user]);
    }
  }

  return [...groups.entries()].sort(([a], [b]) => {
    // "Sin rol asignado" last: it is a gap to fix, not a category to browse.
    if (a === UNASSIGNED_GROUP) return 1;
    if (b === UNASSIGNED_GROUP) return -1;
    return a.localeCompare(b, 'es-AR');
  });
}

interface RoleSummary {
  active: boolean;
  description: string | null;
  /** Si el rol ve todas las ciudades por sí mismo; lo dice el servidor, por permiso y no por nombre. */
  grantsAllSites: boolean;
  id: string;
  key: string;
  name: string;
}

interface ScopeSite {
  displayName: string;
  id: string;
}

interface PermissionCatalogEntry {
  description: string;
  group: string;
  id: string;
  key: string;
}

interface PermissionOverride {
  effect: 'allow' | 'deny';
  permissionId: string;
  permissionKey: string;
  reason: string | null;
}

interface UserDetail {
  avatarUrl: string | null;
  displayName: string;
  effectivePermissions: string[];
  email: string | null;
  id: string;
  overrides: PermissionOverride[];
  roles: RoleSummary[];
  status: string;
}

interface AccessTokenSummary {
  boundUserDisplayName: string | null;
  createdAt: string;
  createdByDisplayName: string | null;
  expiresAt: string;
  id: string;
  kind: 'repartidor_access' | 'user_invite';
  label: string;
  lastUsedAt: string | null;
  operatingSiteName: string | null;
  redeemedAt: string | null;
  revokedAt: string | null;
  roleKey: string | null;
  useCount: number;
}

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

function timeLabel(value: string): string {
  return formatDateTimeNumeric(value);
}

/** "Usuarios" (Administración): view, deactivate, and manage privileges — roles and individual
 * permission overrides — plus generating access tokens ("Acceder con token" on /login): a reusable
 * bearer credential bound to an existing repartidor, or a single-use invite that creates a new
 * user with a preset role. */
export function UsersAdminPage() {
  const { failed, logout, profile } = useDashboardProfile();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [sites, setSites] = useState<ScopeSite[]>([]);
  /* El rol elegido en el alta: de él depende si la ciudad hace falta y qué explica el formulario. */
  const [newRoleKey, setNewRoleKey] = useState('');
  /*
   * Generar la contraseña es el valor por defecto, y el campo manual ni se dibuja hasta pedirlo.
   *
   * Antes era un input suelto con "vacío = la generamos" de ayuda, y el navegador lo rellenaba con
   * la contraseña guardada de quien estaba creando la cuenta: se daba de alta a alguien con la
   * clave del administrador sin que nadie lo viera.
   */
  const [choosePassword, setChoosePassword] = useState(false);
  const [search, setSearch] = useState('');
  const [provisioning, setProvisioning] = useState(false);
  const [creating, setCreating] = useState(false);
  const [issued, setIssued] = useState<{ email: string; password: string } | null>(null);
  const [resetLink, setResetLink] = useState<{
    displayName: string;
    expiresAt: string;
    url: string;
  } | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalogEntry[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(new Set());
  // Las ciudades de la persona elegida (2026-12-08): antes sólo se elegía una al crear la cuenta.
  const [userSiteIds, setUserSiteIds] = useState<Set<string>>(new Set());
  const [userDefaultSiteId, setUserDefaultSiteId] = useState<string | null>(null);
  const [overrideEffects, setOverrideEffects] = useState<Map<string, 'allow' | 'deny' | 'none'>>(
    new Map(),
  );
  const [tokens, setTokens] = useState<AccessTokenSummary[]>([]);
  const [issuedToken, setIssuedToken] = useState<{ expiresAt: string; token: string } | null>(null);
  /*
   * Sólo queda la invitación.
   *
   * El "acceso de repartidor" era un token atado a una cuenta de repartidor, y esas cuentas ya no
   * existen: el reparto se hace con el enlace de la ruta del día (Rutas → "Enlace para el
   * repartidor"), que no es un usuario del sistema. El tipo sigue siendo válido del lado del
   * servidor para que los tokens ya entregados no dejen de andar antes de vencer, pero no se emiten
   * más.
   */
  const tokenKind = 'user_invite' as const;
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const canManage = profile?.permissions.includes('roles.manage') ?? false;
  const canCreate = profile?.permissions.includes('users.create') ?? false;
  const canResetPassword = profile?.permissions.includes('users.edit') ?? false;
  const groupedUsers = useMemo(() => groupUsersByRole(users, search), [search, users]);
  const newRole = roles.find((role) => role.key === newRoleKey);
  /* Un rol con `sites.access_all` trabaja sin ciudad; para el resto es obligatoria. */
  const siteOptional = newRole?.grantsAllSites ?? false;

  /*
   * Los permisos que este usuario tiene de verdad, agrupados y descritos con el catálogo.
   *
   * Una clave que el catálogo no conozca se muestra igual, con su nombre crudo y bajo "Otros": es
   * un permiso que existe en la base y no en el código, y esconderlo sería justo lo contrario de
   * lo que esta lista tiene que hacer.
   */
  const effectiveByGroup = useMemo(() => {
    const porClave = new Map(catalog.map((entry) => [entry.key, entry]));
    const grupos = new Map<string, { description: string; key: string }[]>();
    for (const key of detail?.effectivePermissions ?? []) {
      const entrada = porClave.get(key);
      const grupo = entrada?.group ?? 'Otros';
      const bucket = grupos.get(grupo) ?? [];
      bucket.push({ description: entrada?.description ?? key, key });
      grupos.set(grupo, bucket);
    }
    for (const bucket of grupos.values()) {
      bucket.sort((left, right) => left.description.localeCompare(right.description, 'es-AR'));
    }
    return [...grupos.entries()].sort(([left], [right]) => left.localeCompare(right, 'es-AR'));
  }, [catalog, detail]);
  const canOverride = profile?.permissions.includes('permissions.override') ?? false;
  const canDisable = profile?.permissions.includes('users.disable') ?? false;
  const canIssueTokens = profile?.permissions.includes('access_tokens.manage') ?? false;

  const loadUsers = useCallback(async () => {
    const all = await fetchAllUsers<UserRow>();
    if (all) setUsers(all);
  }, []);

  const loadTokens = useCallback(async () => {
    if (!canIssueTokens) return;
    const response = await apiRequest('/api/v1/access-tokens');
    if (response.ok) {
      setTokens(((await response.json()) as { items: AccessTokenSummary[] }).items);
    }
  }, [canIssueTokens]);

  useEffect(() => {
    if (!profile?.permissions.includes('users.read')) {
      setLoading(false);
      return;
    }
    void Promise.all([
      loadUsers(),
      apiRequest('/api/v1/roles').then(async (response) => {
        if (response.ok) setRoles(((await response.json()) as { items: RoleSummary[] }).items);
      }),
      apiRequest('/api/v1/permissions').then(async (response) => {
        if (response.ok) {
          setCatalog(((await response.json()) as { items: PermissionCatalogEntry[] }).items);
        }
      }),
      loadTokens(),
      // Las ciudades que esta sesión puede repartir: las mismas que ofrece el selector de la barra.
      apiRequest('/api/v1/scope').then(async (response) => {
        if (response.ok) setSites(((await response.json()) as { sites: ScopeSite[] }).sites);
      }),
    ]).finally(() => setLoading(false));
  }, [loadTokens, loadUsers, profile]);

  const loadDetail = useCallback(async (userId: string) => {
    setMessage('');
    const response = await apiRequest(`/api/v1/users/${userId}`);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const loaded = (await response.json()) as UserDetail;
    setDetail(loaded);
    setSelectedRoleIds(new Set(loaded.roles.map((role) => role.id)));
    void apiRequest(`/api/v1/users/${userId}/sites`, { notify: false }).then(
      async (sitesResponse) => {
        if (!sitesResponse.ok) return;
        const assigned = (await sitesResponse.json()) as {
          defaultSiteId: string | null;
          operatingSiteIds: string[];
        };
        setUserSiteIds(new Set(assigned.operatingSiteIds));
        setUserDefaultSiteId(assigned.defaultSiteId);
      },
    );
    setOverrideEffects(
      new Map(loaded.overrides.map((override) => [override.permissionId, override.effect])),
    );
  }, []);

  async function provisionUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = formText(form, 'password');
    const operatingSiteId = formText(form, 'operatingSiteId');
    setProvisioning(true);
    setMessage('');
    setIssued(null);
    try {
      const response = await apiRequest('/api/v1/users', {
        body: JSON.stringify({
          displayName: formText(form, 'displayName'),
          email: formText(form, 'email'),
          ...(operatingSiteId ? { operatingSiteId } : {}),
          // Omitted rather than empty: blank means "generate one", and an empty string would fail
          // the minimum-length rule instead.
          ...(password ? { password } : {}),
          roleKey: formText(form, 'roleKey'),
        }),
        method: 'POST',
      });
      if (!response.ok) {
        setMessage(await errorMessage(response));
        return;
      }
      const created = (await response.json()) as { email: string; password: string };
      setIssued(created);
      event.currentTarget.reset();
      setNewRoleKey('');
      setChoosePassword(false);
      // Se cierra al crear: la contraseña recién generada se muestra en la pantalla de atrás, y
      // dejar el formulario abierto encima la taparía justo cuando hay que copiarla.
      setCreating(false);
      showToast('Usuario creado.');
      await loadUsers();
    } finally {
      setProvisioning(false);
    }
  }

  async function resetPassword(user: { displayName: string; id: string }) {
    if (
      !window.confirm(
        `¿Generar una contraseña nueva para ${user.displayName}? La actual deja de servir.`,
      )
    ) {
      return;
    }
    const response = await apiRequest(`/api/v1/users/${user.id}/password`, {
      body: JSON.stringify({}),
      method: 'POST',
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const result = (await response.json()) as { password: string };
    setIssued({ email: user.displayName, password: result.password });
    showToast('Contraseña restablecida.');
  }

  /**
   * Un enlace de un solo uso para que la persona elija su propia contraseña.
   *
   * Preferible a generarle una: nadie más que ella termina sabiéndola, y el enlace se pasa por
   * donde haga falta —no depende de que el correo esté andando ni de que la cuenta tenga
   * dirección cargada—.
   */
  async function issueResetLink(user: { displayName: string; id: string }) {
    setMessage('');
    const response = await apiRequest(`/api/v1/users/${user.id}/password-reset-link`, {
      body: JSON.stringify({}),
      method: 'POST',
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const result = (await response.json()) as { expiresAt: string; url: string };
    setResetLink({ displayName: user.displayName, expiresAt: result.expiresAt, url: result.url });
    showToast('Enlace generado.');
  }

  async function selectUser(userId: string) {
    setSelectedUserId(userId);
    await loadDetail(userId);
  }

  async function toggleStatus() {
    if (!detail) return;
    const response = await apiRequest(`/api/v1/users/${detail.id}/status`, {
      body: JSON.stringify({ active: detail.status !== 'active' }),
      method: 'PATCH',
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    showToast('Estado actualizado.');
    await loadDetail(detail.id);
    await loadUsers();
  }

  async function saveRoles() {
    if (!detail) return;
    const response = await apiRequest(`/api/v1/users/${detail.id}/roles`, {
      body: JSON.stringify({ roleIds: [...selectedRoleIds] }),
      method: 'PUT',
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    showToast('Roles actualizados.');
    await loadDetail(detail.id);
  }

  async function saveSites() {
    if (!detail) return;
    const response = await apiRequest(`/api/v1/users/${detail.id}/sites`, {
      body: JSON.stringify({
        defaultSiteId: userDefaultSiteId,
        operatingSiteIds: [...userSiteIds],
      }),
      method: 'PUT',
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    showToast('Ciudades actualizadas. La persona las ve al volver a cargar la página.');
    await loadDetail(detail.id);
  }

  async function saveOverrides() {
    if (!detail) return;
    const overrides = [...overrideEffects.entries()]
      .filter(([, effect]) => effect !== 'none')
      .map(([permissionId, effect]) => ({ effect: effect as 'allow' | 'deny', permissionId }));
    const response = await apiRequest(`/api/v1/users/${detail.id}/permissions`, {
      body: JSON.stringify({ overrides }),
      method: 'PUT',
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    showToast('Excepciones de permisos actualizadas.');
    await loadDetail(detail.id);
  }

  async function issueToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const label = formText(form, 'label').trim();
    const ttlHours = Number(formText(form, 'ttlHours'));
    const boundUserId = formText(form, 'boundUserId');
    const roleId = formText(form, 'roleId');
    const operatingSiteId = formText(form, 'operatingSiteId');
    if (!label || !ttlHours) return;
    setMessage('');
    const response = await apiRequest('/api/v1/access-tokens', {
      body: JSON.stringify({
        ...(boundUserId ? { boundUserId } : {}),
        kind: tokenKind,
        label,
        ...(operatingSiteId ? { operatingSiteId } : {}),
        ...(roleId ? { roleId } : {}),
        ttlHours,
      }),
      method: 'POST',
    });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const created = (await response.json()) as { expiresAt: string; token: string };
    setIssuedToken(created);
    event.currentTarget.reset();
    await loadTokens();
  }

  async function revokeToken(id: string) {
    const response = await apiRequest(`/api/v1/access-tokens/${id}`, { method: 'DELETE' });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    await loadTokens();
  }

  if (failed) return <DashboardFailed label="los usuarios" />;
  if (!profile) return <DashboardLoading />;

  if (!profile.permissions.includes('users.read')) {
    return (
      <DashboardShell profile={profile} onLogout={() => void logout()}>
        <section className="dashboard-panel">
          <h1 className="text-2xl font-semibold text-forest">Usuarios</h1>
          <p className="mt-3 text-ink-muted">Tu usuario no tiene permiso para ver usuarios.</p>
        </section>
      </DashboardShell>
    );
  }

  const groupedCatalog = catalog.reduce<Map<string, PermissionCatalogEntry[]>>((groups, entry) => {
    const bucket = groups.get(entry.group) ?? [];
    bucket.push(entry);
    groups.set(entry.group, bucket);
    return groups;
  }, new Map());

  /* Cuántas excepciones tiene puestas este usuario, para poder decirlo con la lista cerrada. */
  const overrideCount = [...overrideEffects.values()].filter((effect) => effect !== 'none').length;

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <DeskWorkNotice can="podés consultar quién es quién; repartir permisos conviene con la grilla entera a la vista." />
      <section className="dashboard-panel">
        <SettingsTabs permissions={profile.permissions} />
        <header className="users-head">
          <div>
            <p className="dashboard-kicker">Panel de control</p>
            <h1 className="text-2xl font-semibold text-forest">Usuarios</h1>
          </div>
          {/*
           * El alta es una acción, no una sección de la pantalla.
           *
           * Era un desplegable en el medio: ocupaba lugar permanentemente para algo que se hace
           * una vez por mes, y con el desplegable cerrado —que es como está casi siempre— el
           * formulario quedaba a dos toques de distancia sin que nada lo anunciara. Como botón
           * está siempre visible y no cuesta nada cuando no se usa.
           */}
          {canCreate ? (
            <button
              className="button button-primary"
              onClick={() => setCreating(true)}
              type="button"
            >
              + Crear usuario
            </button>
          ) : null}
        </header>

        {message ? (
          <p className="screen-notice mt-5" role="alert">
            {message}
          </p>
        ) : null}

        {creating && canCreate ? (
          <div
            aria-label="Dar de alta un usuario"
            aria-modal="true"
            className="modal-backdrop"
            role="dialog"
          >
            <div className="modal-panel user-create-modal">
              <header>
                <h2>Dar de alta un usuario</h2>
                <button aria-label="Cerrar" onClick={() => setCreating(false)} type="button">
                  ✕
                </button>
              </header>
              <p className="mt-2 text-sm text-ink-muted">
                Queda activo al instante, sin invitación ni verificación. La contraseña se muestra
                una sola vez — se guarda cifrada y no hay forma de volver a verla.
              </p>
              {/* `autoComplete="off"` en el formulario entero: el navegador ve campos de alta de
                cuenta y ofrece rellenarlos con los datos de quien está sentado ahí. */}
              <form
                autoComplete="off"
                className="mt-4 user-create"
                onSubmit={(event) => void provisionUser(event)}
              >
                <div className="form-grid">
                  <label className="field">
                    Nombre
                    <input autoComplete="off" name="displayName" required />
                  </label>
                  <label className="field">
                    Correo
                    <input autoComplete="off" name="email" required type="email" />
                  </label>
                  <label className="field">
                    Rol
                    <select
                      name="roleKey"
                      onChange={(event) => setNewRoleKey(event.target.value)}
                      required
                      value={newRoleKey}
                    >
                      <option disabled value="">
                        Elegir
                      </option>
                      {roles
                        .filter((role) => role.active)
                        .map((role) => (
                          <option key={role.key} value={role.key}>
                            {role.name}
                          </option>
                        ))}
                    </select>
                    {newRole?.description ? <small>{newRole.description}</small> : null}
                  </label>
                  <label className="field">
                    Ciudad
                    <select name="operatingSiteId" required={!siteOptional} defaultValue="">
                      <option value="">{siteOptional ? 'Todas' : 'Elegir'}</option>
                      {sites.map((site) => (
                        <option key={site.id} value={site.id}>
                          {site.displayName}
                        </option>
                      ))}
                    </select>
                    {/* La ciudad no es un dato administrativo: es lo que decide si al entrar ven la
                      operación o una pantalla vacía. */}
                    <small>
                      {siteOptional
                        ? 'Este rol ve todas las ciudades, así que puede quedar sin asignar.'
                        : 'Sin ciudad, esta persona entra al panel y no ve nada.'}
                    </small>
                  </label>
                </div>

                <fieldset className="user-create-password">
                  <legend>Contraseña</legend>
                  <label>
                    <input
                      checked={!choosePassword}
                      name="passwordMode"
                      onChange={() => setChoosePassword(false)}
                      type="radio"
                    />
                    <span>
                      Generarla y mostrarla una vez
                      <small>
                        Se muestra acá al crear la cuenta y no hay forma de volver a verla.
                      </small>
                    </span>
                  </label>
                  <label>
                    <input
                      checked={choosePassword}
                      name="passwordMode"
                      onChange={() => setChoosePassword(true)}
                      type="radio"
                    />
                    <span>
                      Escribirla yo
                      <small>Al menos 12 caracteres. Igual hay que hacerla llegar.</small>
                    </span>
                  </label>
                  {choosePassword ? (
                    <input
                      aria-label="Contraseña"
                      autoComplete="new-password"
                      minLength={12}
                      name="password"
                      required
                      type="password"
                    />
                  ) : null}
                </fieldset>

                <button
                  className="button button-primary mt-4"
                  disabled={provisioning}
                  type="submit"
                >
                  {provisioning ? 'Creando…' : 'Crear usuario'}
                </button>
              </form>
            </div>
          </div>
        ) : null}

        {/*
         * Fuera del formulario de alta, y a propósito: restablecer la contraseña de alguien se hace
         * desde la ficha de la persona, más abajo, y este panel vivía adentro del desplegable de
         * "Crear usuario". Con el desplegable cerrado —que es como está siempre que no se esté
         * creando a alguien— la contraseña se generaba y no se veía en ningún lado.
         *
         * Se muestra una sola vez y sólo en la memoria de esta pestaña: no hay endpoint que la
         * pueda devolver de nuevo.
         */}
        {issued ? (
          <div className="credential-handoff mt-4">
            <p>
              Contraseña nueva de <b>{issued.email}</b>. Pasásela — no vas a poder verla de nuevo.
            </p>
            <code>{issued.password}</code>
            <button
              onClick={() => void navigator.clipboard.writeText(issued.password)}
              type="button"
            >
              Copiar
            </button>
            <button onClick={() => setIssued(null)} type="button">
              Listo
            </button>
          </div>
        ) : null}

        {resetLink ? (
          <div className="credential-handoff mt-4">
            <p>
              Enlace para <b>{resetLink.displayName}</b>. Pasáselo por donde quieras: al abrirlo
              elige su propia contraseña, y vos no la vas a saber. Vence{' '}
              {new Intl.DateTimeFormat('es-AR', { timeStyle: 'short' }).format(
                new Date(resetLink.expiresAt),
              )}{' '}
              y sirve una sola vez.
            </p>
            <code>{resetLink.url}</code>
            <button onClick={() => void navigator.clipboard.writeText(resetLink.url)} type="button">
              Copiar
            </button>
            <button onClick={() => setResetLink(null)} type="button">
              Listo
            </button>
          </div>
        ) : null}

        {loading ? (
          <p className="mt-6 text-ink-muted">Cargando…</p>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div className="user-directory">
              <input
                aria-label="Buscar usuario"
                className="user-directory-search"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por nombre"
                type="search"
                value={search}
              />
              <div className="user-directory-list">
                {groupedUsers.map(([roleName, groupUsers]) => {
                  const collapsed = collapsedGroups.includes(roleName);
                  return (
                    <section key={roleName}>
                      <button
                        aria-expanded={!collapsed}
                        className="user-group-header"
                        onClick={() =>
                          setCollapsedGroups((current) =>
                            current.includes(roleName)
                              ? current.filter((name) => name !== roleName)
                              : [...current, roleName],
                          )
                        }
                        type="button"
                      >
                        <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span>
                        {roleName}
                        <small>{groupUsers.length}</small>
                      </button>
                      {collapsed
                        ? null
                        : groupUsers.map((user) => (
                            <button
                              className={`user-row ${user.id === selectedUserId ? 'is-active' : ''}`}
                              key={user.id}
                              onClick={() => void selectUser(user.id)}
                              type="button"
                            >
                              <strong>{user.displayName}</strong>
                              <span>
                                <i
                                  className={
                                    user.status === 'active'
                                      ? 'user-status is-on'
                                      : 'user-status is-off'
                                  }
                                >
                                  {user.status === 'active' ? 'Activo' : user.status}
                                </i>
                                {' · desde '}
                                {shortDate(user.createdAt)}
                              </span>
                            </button>
                          ))}
                    </section>
                  );
                })}
                {users.length === 0 ? <p className="empty-state">Sin usuarios.</p> : null}
                {groupedUsers.length === 0 && users.length > 0 ? (
                  <EmptyState
                    action={
                      <button
                        className="button button-secondary"
                        onClick={() => setSearch('')}
                        type="button"
                      >
                        Limpiar la búsqueda
                      </button>
                    }
                    title="Ningún usuario coincide con la búsqueda"
                  />
                ) : null}
              </div>
            </div>

            <div className="grid gap-6">
              {detail ? (
                <>
                  <article className="operation-card">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-semibold text-forest">{detail.displayName}</h2>
                        <p className="text-sm text-ink-muted">
                          {detail.email ?? 'Sin email'} · {detail.status}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {canResetPassword ? (
                          <>
                            {/* Primero el enlace: es el camino bueno. Generar una contraseña deja
                                a dos personas sabiéndola y hay que hacerla llegar igual. */}
                            <button
                              className="button button-primary"
                              onClick={() => void issueResetLink(detail)}
                              type="button"
                            >
                              Enlace para que elija su contraseña
                            </button>
                            <button
                              className="button button-secondary"
                              onClick={() => void resetPassword(detail)}
                              type="button"
                            >
                              Generar una contraseña
                            </button>
                          </>
                        ) : null}
                        {canDisable ? (
                          <button
                            className="button button-secondary"
                            onClick={() => void toggleStatus()}
                            type="button"
                          >
                            {detail.status === 'active' ? 'Desactivar' : 'Activar'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {/*
                     * Los permisos efectivos eran una línea de sesenta claves separadas por comas,
                     * en `snake_case`: para saber si alguien podía confirmar un pedido había que
                     * leerla entera buscando `orders.confirm`. Van agrupados como el catálogo y
                     * dichos en castellano, y cerrados de entrada porque la pregunta habitual es
                     * "¿qué rol tiene?", no "¿qué sesenta permisos tiene?".
                     */}
                    <details className="effective-permissions mt-3">
                      <summary>
                        <span>Permisos efectivos</span>
                        <small>
                          {detail.effectivePermissions.length === 0
                            ? 'ninguno'
                            : detail.effectivePermissions.length === 1
                              ? '1 permiso'
                              : String(detail.effectivePermissions.length) + ' permisos'}
                        </small>
                      </summary>
                      {effectiveByGroup.length === 0 ? (
                        <p className="text-sm text-ink-muted">
                          Sin permisos. Esta persona entra y no puede hacer nada: revisá sus roles.
                        </p>
                      ) : (
                        <div className="effective-permissions-groups">
                          {effectiveByGroup.map(([group, entries]) => (
                            <section key={group}>
                              <h4>{group}</h4>
                              <ul>
                                {entries.map((entry) => (
                                  <li key={entry.key} title={entry.key}>
                                    {entry.description}
                                  </li>
                                ))}
                              </ul>
                            </section>
                          ))}
                        </div>
                      )}
                    </details>
                  </article>

                  <article className="operation-card">
                    <h3 className="font-semibold text-forest">Roles</h3>
                    <div className="mt-3 grid gap-2">
                      {roles.map((role) => (
                        <label className="flex items-center gap-2 text-sm" key={role.id}>
                          <input
                            checked={selectedRoleIds.has(role.id)}
                            disabled={!canManage}
                            onChange={(event) =>
                              setSelectedRoleIds((current) => {
                                const next = new Set(current);
                                if (event.target.checked) next.add(role.id);
                                else next.delete(role.id);
                                return next;
                              })
                            }
                            type="checkbox"
                          />
                          {role.name}
                        </label>
                      ))}
                    </div>
                    {canManage ? (
                      <ActionButton
                        className="button button-secondary mt-3"
                        onClick={saveRoles}
                        pendingLabel="Guardando…"
                      >
                        Guardar roles
                      </ActionButton>
                    ) : null}
                  </article>

                  <article className="operation-card">
                    <h3 className="font-semibold text-forest">Ciudades</h3>
                    <p className="mt-1 text-xs text-ink-muted">
                      {detail.roles.some((role) => role.grantsAllSites)
                        ? 'Su rol ve todas las ciudades; esto define con cuál entra.'
                        : 'Las ciudades que ve en el selector de la barra. Sin ninguna, no entra a los datos.'}
                    </p>
                    <div className="mt-3 grid gap-2">
                      {sites.map((site) => (
                        <div className="flex items-center gap-3 text-sm" key={site.id}>
                          <label className="flex items-center gap-2">
                            <input
                              checked={userSiteIds.has(site.id)}
                              disabled={!canResetPassword}
                              onChange={(event) =>
                                setUserSiteIds((current) => {
                                  const next = new Set(current);
                                  if (event.target.checked) next.add(site.id);
                                  else next.delete(site.id);
                                  return next;
                                })
                              }
                              type="checkbox"
                            />
                            {site.displayName}
                          </label>
                          {userSiteIds.has(site.id) ? (
                            <label className="flex items-center gap-1 text-xs text-ink-muted">
                              <input
                                checked={userDefaultSiteId === site.id}
                                disabled={!canResetPassword}
                                name="userDefaultSite"
                                onChange={() => setUserDefaultSiteId(site.id)}
                                type="radio"
                              />
                              Entra con esta
                            </label>
                          ) : null}
                        </div>
                      ))}
                    </div>
                    {canResetPassword ? (
                      <ActionButton
                        className="button button-secondary mt-3"
                        onClick={saveSites}
                        pendingLabel="Guardando…"
                      >
                        Guardar ciudades
                      </ActionButton>
                    ) : null}
                  </article>

                  <article className="operation-card">
                    {/*
                     * Colapsable, y cerrada de entrada.
                     *
                     * Son casi cincuenta permisos en ocho grupos, y la enorme mayoría de las veces
                     * un usuario no tiene ninguna excepción: la lista entera abierta empujaba fuera
                     * de la pantalla todo lo que sí se mira. Cada grupo abre por separado, así que
                     * tocar un permiso de Pedidos no obliga a scrollear los de Producción.
                     */}
                    <details className="permission-overrides">
                      <summary>
                        <h3 className="font-semibold text-forest">Excepciones de permisos</h3>
                        {/* Cuántas hay puestas: si no, cerrarla escondería que este usuario tiene
                            una excepción y nadie se enteraría hasta que algo no funcione. */}
                        <span className="text-xs text-ink-muted">
                          {overrideCount === 0
                            ? 'Sin excepciones'
                            : overrideCount === 1
                              ? '1 excepción'
                              : String(overrideCount) + ' excepciones'}
                        </span>
                      </summary>
                      <div className="mt-3 grid gap-2">
                        {[...groupedCatalog.entries()].map(([group, entries]) => (
                          <details key={group}>
                            <summary className="text-xs font-semibold uppercase text-ink-muted">
                              {group}
                            </summary>
                            {entries.map((entry) => (
                              <div
                                className="mt-1 flex flex-wrap items-center justify-between gap-3 text-sm"
                                key={entry.id}
                              >
                                <span className="min-w-0 flex-1 break-words">
                                  {entry.description}
                                </span>
                                <select
                                  className="shrink-0"
                                  disabled={!canOverride}
                                  onChange={(event) =>
                                    setOverrideEffects((current) => {
                                      const next = new Map(current);
                                      next.set(
                                        entry.id,
                                        event.target.value as 'allow' | 'deny' | 'none',
                                      );
                                      return next;
                                    })
                                  }
                                  value={overrideEffects.get(entry.id) ?? 'none'}
                                >
                                  <option value="none">Sin excepción</option>
                                  <option value="allow">Permitir</option>
                                  <option value="deny">Denegar</option>
                                </select>
                              </div>
                            ))}
                          </details>
                        ))}
                      </div>
                      {canOverride ? (
                        <ActionButton
                          className="button button-secondary mt-3"
                          onClick={saveOverrides}
                          pendingLabel="Guardando…"
                        >
                          Guardar excepciones
                        </ActionButton>
                      ) : null}
                    </details>
                  </article>
                </>
              ) : (
                <p className="empty-state">Elegí un usuario para ver sus privilegios.</p>
              )}

              {canIssueTokens ? (
                <article className="operation-card">
                  <h3 className="font-semibold text-forest">Tokens de acceso</h3>
                  <p className="mt-1 text-sm text-ink-muted">
                    Una invitación crea el usuario la primera vez que se usa, con el rol y la ciudad
                    que elijas acá. Para el reparto no hace falta: va con el enlace de la ruta.
                  </p>

                  {issuedToken ? (
                    <div className="mt-3 rounded-xl border border-forest/10 bg-forest/5 p-3 text-sm">
                      <p className="font-semibold text-forest">
                        Copiá este token ahora: no se puede volver a mostrar.
                      </p>
                      <code className="mt-1 block break-all">{issuedToken.token}</code>
                      <p className="mt-1 text-ink-muted">
                        Vence: {timeLabel(issuedToken.expiresAt)}
                      </p>
                    </div>
                  ) : null}

                  <form className="mt-4 grid gap-3" onSubmit={(event) => void issueToken(event)}>
                    <label className="field">
                      Etiqueta
                      <input name="label" placeholder="Repartidor turno tarde" required />
                    </label>
                    <>
                      <label className="field">
                        Rol a asignar
                        <select name="roleId" required>
                          <option value="">Seleccionar</option>
                          {roles.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        Ciudad
                        <select name="operatingSiteId" defaultValue="">
                          <option value="">Sin asignar</option>
                          {sites.map((site) => (
                            <option key={site.id} value={site.id}>
                              {site.displayName}
                            </option>
                          ))}
                        </select>
                        <small>
                          La cuenta que se cree con esta invitación queda en esa ciudad. Sin asignar
                          sólo sirve para un rol que vea todas.
                        </small>
                      </label>
                    </>
                    <label className="field">
                      Duración (horas)
                      <input defaultValue={48} min="1" name="ttlHours" required type="number" />
                    </label>
                    <button className="button button-primary justify-self-start" type="submit">
                      Generar token
                    </button>
                  </form>

                  <div className="mt-5 grid gap-2">
                    {tokens.map((tokenItem) => (
                      <div
                        className="flex items-center justify-between gap-3 rounded-xl border border-forest/10 p-3 text-sm"
                        key={tokenItem.id}
                      >
                        <div>
                          <strong>{tokenItem.label}</strong>
                          <p className="text-ink-muted">
                            {tokenItem.kind === 'repartidor_access'
                              ? `Repartidor: ${tokenItem.boundUserDisplayName ?? '—'}`
                              : `Invitación · rol ${tokenItem.roleKey ?? '—'}`}{' '}
                            · vence {timeLabel(tokenItem.expiresAt)} · usos {tokenItem.useCount}
                          </p>
                        </div>
                        {tokenItem.revokedAt ? (
                          <span className="status-chip">Revocado</span>
                        ) : (
                          <button
                            className="button button-secondary"
                            onClick={() => void revokeToken(tokenItem.id)}
                            type="button"
                          >
                            Revocar
                          </button>
                        )}
                      </div>
                    ))}
                    {tokens.length === 0 ? (
                      <p className="text-sm text-ink-muted">Sin tokens generados.</p>
                    ) : null}
                  </div>
                </article>
              ) : null}
            </div>
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
