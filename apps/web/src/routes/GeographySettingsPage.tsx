import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ActionButton } from '../components/ActionButton.js';
import { DeskWorkNotice } from '../components/DeskWorkNotice.js';
import { DashboardShell, type DashboardProfile } from '../components/DashboardShell.js';
import { SettingsTabs } from '../components/SettingsTabs.js';
import { BrandLoading } from '../components/BrandLoading.js';
import { apiRequest } from '../lib/api.js';
import { foldText } from '../lib/text.js';
import { cachedProfile, rememberProfile } from '../lib/useDashboardProfile.js';
import { showToast } from '../lib/toast.js';

export interface OperatingSite {
  active: boolean;
  coverImageUrl: string | null;
  createdAt: string;
  displayName: string;
  id: string;
  orderPrefix: string;
  publicEmail: string | null;
  publicPhone: string | null;
  publicWhatsapp: string | null;
  slug: string;
  sortOrder: number;
  timezone: string;
  updatedAt: string;
  zoneCount: number;
}

export interface GeographicZone {
  active: boolean;
  coverImageUrl: string | null;
  coverageDescription: string | null;
  createdAt: string;
  displayName: string;
  id: string;
  managerName: string | null;
  operatingSiteId: string;
  publicPhoneOverride: string | null;
  publicWhatsappOverride: string | null;
  /** Nombre corto para el equipo (2026-12-05); null: se ve el completo. */
  shortName: string | null;
  slug: string;
  sortOrder: number;
  updatedAt: string;
}

interface ApiError {
  error?: { message?: string };
}

const emptySiteDraft = {
  displayName: '',
  orderPrefix: '',
  slug: '',
  timezone: 'America/Argentina/Buenos_Aires',
};

const emptyZoneDraft = {
  coverageDescription: '',
  displayName: '',
  slug: '',
};

async function readError(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as ApiError | null;
  return body?.error?.message ?? fallback;
}

export function GeographySettingsPage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<DashboardProfile | null>(cachedProfile);
  const [failed, setFailed] = useState(false);
  const [sites, setSites] = useState<OperatingSite[]>([]);
  const [zones, setZones] = useState<GeographicZone[]>([]);
  const [deletingZone, setDeletingZone] = useState<GeographicZone | null>(null);
  const [moveToZoneId, setMoveToZoneId] = useState('');
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [siteFormOpen, setSiteFormOpen] = useState(false);
  const [siteDraft, setSiteDraft] = useState(emptySiteDraft);
  const [zoneDraft, setZoneDraft] = useState(emptyZoneDraft);
  const [renamingSite, setRenamingSite] = useState<{ id: string; name: string } | null>(null);
  const [zoneEdit, setZoneEdit] = useState({
    coverageDescription: '',
    displayName: '',
    managerName: '',
    publicPhoneOverride: '',
    shortName: '',
  });

  const canManageSites = profile?.permissions.includes('sites.manage') ?? false;
  const canManageZones = profile?.permissions.includes('zones.manage') ?? false;

  useEffect(() => {
    let active = true;
    void apiRequest('/api/v1/me')
      .then(async (response) => {
        if (response.status === 401) {
          await navigate('/login', { replace: true });
          return;
        }
        if (!response.ok) throw new Error('Could not load session');
        const body = (await response.json()) as DashboardProfile;
        rememberProfile(body);
        if (active) setProfile(body);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  const loadSites = useCallback(async () => {
    const response = await apiRequest('/api/v1/operating-sites');
    if (!response.ok) {
      setMessage(await readError(response, 'No pudimos cargar las operaciones.'));
      return;
    }
    const body = (await response.json()) as { items: OperatingSite[] };
    setSites(body.items);
    setSelectedSiteId((current) => current ?? body.items[0]?.id ?? null);
  }, []);

  useEffect(() => {
    if (!profile?.permissions.includes('sites.read')) return;
    void loadSites();
  }, [loadSites, profile?.permissions]);

  useEffect(() => {
    if (!selectedSiteId) {
      setZones([]);
      return;
    }
    let active = true;
    void apiRequest(`/api/v1/operating-sites/${selectedSiteId}/zones`)
      .then(async (response) => {
        if (!response.ok) throw new Error('zones');
        const body = (await response.json()) as { items: GeographicZone[] };
        if (active) setZones(body.items);
      })
      .catch(() => {
        if (active) setZones([]);
      });
    return () => {
      active = false;
    };
  }, [selectedSiteId]);

  const selectedSite = useMemo(
    () => sites.find((site) => site.id === selectedSiteId) ?? null,
    [selectedSiteId, sites],
  );

  const selectedZone = useMemo(
    () => zones.find((zone) => zone.id === selectedZoneId) ?? null,
    [selectedZoneId, zones],
  );

  useEffect(() => {
    if (!selectedZone) return;
    setZoneEdit({
      coverageDescription: selectedZone.coverageDescription ?? '',
      displayName: selectedZone.displayName,
      managerName: selectedZone.managerName ?? '',
      publicPhoneOverride: selectedZone.publicPhoneOverride ?? '',
      shortName: selectedZone.shortName ?? '',
    });
  }, [selectedZone]);

  async function saveZoneDetails() {
    if (!selectedZone) return;
    /*
     * Renombrar (2026-11-06): el nombre es lo que se ve y con lo que el importador reconoce la
     * columna Zona; el identificador (slug) no cambia, así no se rompen enlaces ni URLs públicas.
     */
    const name = zoneEdit.displayName.trim();
    if (name.length < 2) {
      setMessage('El nombre de la zona necesita al menos 2 letras.');
      return;
    }
    const taken = zones.some(
      (zone) => zone.id !== selectedZone.id && foldText(zone.displayName) === foldText(name),
    );
    if (taken) {
      setMessage(`Ya hay otra zona "${name}" en esta operación.`);
      return;
    }
    /*
     * El nombre corto (2026-12-05) es lo que lee el equipo en Pedidos y en las hojas de ruta: dos
     * zonas con el mismo corto serían la misma en la lista.
     */
    const short = zoneEdit.shortName.trim();
    const shortTaken =
      short &&
      zones.some(
        (zone) =>
          zone.id !== selectedZone.id &&
          foldText(zone.shortName?.trim() || zone.displayName) === foldText(short),
      );
    if (shortTaken) {
      setMessage(`Ya hay otra zona que se ve como "${short}" en esta operación.`);
      return;
    }
    setBusy(true);
    setMessage(null);
    const response = await apiRequest(`/api/v1/zones/${selectedZone.id}`, {
      body: JSON.stringify({
        coverageDescription: zoneEdit.coverageDescription.trim() || undefined,
        ...(name === selectedZone.displayName ? {} : { displayName: name }),
        managerName: zoneEdit.managerName.trim() || undefined,
        publicPhoneOverride: zoneEdit.publicPhoneOverride.trim() || undefined,
        shortName: short || null,
      }),
      method: 'PATCH',
    });
    setBusy(false);
    if (!response.ok) {
      setMessage(await readError(response, 'No pudimos actualizar la zona.'));
      return;
    }
    const updated = (await response.json()) as GeographicZone;
    setZones((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    showToast('Datos de la zona actualizados.');
  }

  async function logout() {
    await apiRequest('/api/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
    await navigate('/login', { replace: true });
  }

  async function createSite() {
    if (!siteDraft.displayName.trim() || !siteDraft.slug.trim() || !siteDraft.orderPrefix.trim()) {
      setMessage('Completá nombre, identificador y prefijo de pedidos.');
      return;
    }
    setBusy(true);
    setMessage(null);
    const response = await apiRequest('/api/v1/operating-sites', {
      body: JSON.stringify({
        displayName: siteDraft.displayName.trim(),
        orderPrefix: siteDraft.orderPrefix.trim().toUpperCase(),
        slug: siteDraft.slug.trim(),
        timezone: siteDraft.timezone.trim(),
      }),
      method: 'POST',
    });
    setBusy(false);
    if (!response.ok) {
      setMessage(await readError(response, 'No pudimos crear la operación.'));
      return;
    }
    const created = (await response.json()) as OperatingSite;
    setSiteDraft(emptySiteDraft);
    setSelectedSiteId(created.id);
    showToast(`Operación "${created.displayName}" creada.`);
    await loadSites();
  }

  /** Cambia sólo el nombre visible; el prefijo de pedidos y el identificador quedan. */
  async function renameSite() {
    if (!renamingSite) return;
    const name = renamingSite.name.trim();
    if (name.length < 2) {
      setMessage('El nombre de la operación necesita al menos 2 letras.');
      return;
    }
    setBusy(true);
    setMessage(null);
    const response = await apiRequest(`/api/v1/operating-sites/${renamingSite.id}`, {
      body: JSON.stringify({ displayName: name }),
      method: 'PATCH',
    });
    setBusy(false);
    if (!response.ok) {
      setMessage(await readError(response, 'No pudimos renombrar la operación.'));
      return;
    }
    setRenamingSite(null);
    showToast(`Operación renombrada a "${name}".`);
    await loadSites();
  }

  async function toggleSiteActive(site: OperatingSite) {
    setBusy(true);
    setMessage(null);
    const response = await apiRequest(`/api/v1/operating-sites/${site.id}`, {
      body: JSON.stringify({ active: !site.active }),
      method: 'PATCH',
    });
    setBusy(false);
    if (!response.ok) {
      setMessage(await readError(response, 'No pudimos actualizar la operación.'));
      return;
    }
    setMessage(
      site.active
        ? `"${site.displayName}" quedó inactiva. Sus datos históricos se conservan.`
        : `"${site.displayName}" quedó activa.`,
    );
    await loadSites();
  }

  async function createZone() {
    if (!selectedSiteId) return;
    if (!zoneDraft.displayName.trim() || !zoneDraft.slug.trim()) {
      setMessage('Completá nombre e identificador de la zona.');
      return;
    }
    setBusy(true);
    setMessage(null);
    const response = await apiRequest(`/api/v1/operating-sites/${selectedSiteId}/zones`, {
      body: JSON.stringify({
        ...(zoneDraft.coverageDescription.trim()
          ? { coverageDescription: zoneDraft.coverageDescription.trim() }
          : {}),
        displayName: zoneDraft.displayName.trim(),
        slug: zoneDraft.slug.trim(),
      }),
      method: 'POST',
    });
    setBusy(false);
    if (!response.ok) {
      setMessage(await readError(response, 'No pudimos crear la zona.'));
      return;
    }
    const created = (await response.json()) as GeographicZone;
    setZones((current) => [...current, created]);
    setZoneDraft(emptyZoneDraft);
    showToast(`Zona "${created.displayName}" creada.`);
    await loadSites();
  }

  /** Eliminar una zona desactivada, pasando lo que tenga a otra zona activa. */
  async function deleteZone(zone: GeographicZone, moveToZoneId: string) {
    setBusy(true);
    setMessage(null);
    const response = await apiRequest(`/api/v1/zones/${zone.id}`, {
      body: JSON.stringify(moveToZoneId ? { moveToZoneId } : {}),
      method: 'DELETE',
    });
    setBusy(false);
    setDeletingZone(null);
    if (!response.ok) {
      setMessage(await readError(response, 'No pudimos eliminar la zona.'));
      return;
    }
    const moved = (await response.json()) as { movedAddresses: number; movedOrders: number };
    setZones((current) => current.filter((item) => item.id !== zone.id));
    if (selectedZoneId === zone.id) setSelectedZoneId(null);
    showToast(
      moved.movedAddresses + moved.movedOrders > 0
        ? `Zona "${zone.displayName}" eliminada. Pasaron ${String(moved.movedAddresses)} domicilios y ${String(moved.movedOrders)} pedidos a la otra zona.`
        : `Zona "${zone.displayName}" eliminada.`,
    );
    await loadSites();
  }

  async function toggleZoneActive(zone: GeographicZone) {
    setBusy(true);
    setMessage(null);
    const response = await apiRequest(`/api/v1/zones/${zone.id}`, {
      body: JSON.stringify({ active: !zone.active }),
      method: 'PATCH',
    });
    setBusy(false);
    if (!response.ok) {
      setMessage(await readError(response, 'No pudimos actualizar la zona.'));
      return;
    }
    const updated = (await response.json()) as GeographicZone;
    setZones((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    showToast(`Zona "${updated.displayName}" ${updated.active ? 'activada' : 'desactivada'}.`);
  }

  if (failed) {
    return (
      <main className="grid min-h-screen place-items-center bg-cream px-5 text-center">
        <div>
          <p className="eyebrow">Verdeo SCA</p>
          <h1 className="mt-4 text-3xl font-semibold text-forest">
            No pudimos cargar los ajustes.
          </h1>
          <button className="button button-primary mt-7" onClick={() => window.location.reload()}>
            Reintentar
          </button>
        </div>
      </main>
    );
  }

  if (!profile) {
    return <BrandLoading message="Cargando tu espacio…" />;
  }

  if (!profile.permissions.includes('sites.read')) {
    return (
      <DashboardShell profile={profile} onLogout={() => void logout()}>
        <section className="dashboard-panel">
          <h1 className="text-2xl font-semibold text-forest">Zonas geográficas</h1>
          <p className="mt-3 text-ink-muted">
            Tu usuario no tiene permiso para ver la configuración de operaciones y zonas.
          </p>
        </section>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <DeskWorkNotice can="podés consultar zonas y ajustes; cambiarlos conviene con la grilla entera a la vista." />
      <section className="dashboard-panel">
        <SettingsTabs permissions={profile.permissions} />
        <header>
          <p className="dashboard-kicker">Panel de control</p>
          <h1 className="text-2xl font-semibold text-forest">Zonas geográficas</h1>
          <p className="mt-2 max-w-3xl text-ink-muted">
            Una operación es el límite de pedidos, cocina y reparto. Cada operación cubre un área
            que puede incluir localidades vecinas, organizadas como zonas. Las operaciones y zonas
            se desactivan; nunca se eliminan, para conservar el historial.
          </p>
        </header>

        {message ? (
          <p className="screen-notice mt-5" role="alert">
            {message}
          </p>
        ) : null}

        <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div>
            <h2 className="text-lg font-semibold text-forest">Operaciones</h2>
            <ul className="mt-4 space-y-2">
              {sites.map((site) => (
                <li key={site.id}>
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                      site.id === selectedSiteId
                        ? 'border-forest bg-forest/5'
                        : 'border-[var(--db-border)] bg-[var(--db-surface)]'
                    }`}
                  >
                    {renamingSite?.id === site.id ? (
                      <form
                        className="flex flex-1 flex-wrap items-center gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void renameSite();
                        }}
                      >
                        <input
                          aria-label={`Nuevo nombre de ${site.displayName}`}
                          autoFocus
                          className="min-w-0 flex-1 rounded-lg border border-forest/10 px-3 py-2"
                          maxLength={120}
                          onChange={(event) =>
                            setRenamingSite({ id: site.id, name: event.target.value })
                          }
                          value={renamingSite.name}
                        />
                        <button className="button button-primary" disabled={busy} type="submit">
                          Guardar
                        </button>
                        <button
                          className="button button-secondary"
                          onClick={() => setRenamingSite(null)}
                          type="button"
                        >
                          Cancelar
                        </button>
                      </form>
                    ) : (
                      <button
                        className="min-w-[9rem] flex-1 text-left"
                        onClick={() => setSelectedSiteId(site.id)}
                        type="button"
                      >
                        <strong className="block text-forest">{site.displayName}</strong>
                        <small className="text-ink-muted">
                          {site.orderPrefix} · {site.zoneCount}{' '}
                          {site.zoneCount === 1 ? 'zona' : 'zonas'} ·{' '}
                          {site.active ? 'activa' : 'inactiva'}
                        </small>
                      </button>
                    )}
                    {canManageSites && renamingSite?.id !== site.id ? (
                      <button
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => setRenamingSite({ id: site.id, name: site.displayName })}
                        type="button"
                      >
                        Renombrar
                      </button>
                    ) : null}
                    {canManageSites ? (
                      <button
                        className="button button-secondary"
                        disabled={busy}
                        onClick={() => void toggleSiteActive(site)}
                        type="button"
                      >
                        {site.active ? 'Desactivar' : 'Activar'}
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
              {sites.length === 0 ? (
                <li className="rounded-xl border border-dashed border-forest/10 px-4 py-6 text-center text-ink-muted">
                  Todavía no hay operaciones configuradas.
                </li>
              ) : null}
            </ul>

            {canManageSites ? (
              <>
                <button
                  className="button button-secondary mt-6"
                  onClick={() => setSiteFormOpen((current) => !current)}
                  type="button"
                >
                  {siteFormOpen ? 'Cerrar' : '+ Nueva operación'}
                </button>
                {siteFormOpen ? (
                  <form
                    className="mt-4 space-y-3 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void createSite().then(() => setSiteFormOpen(false));
                    }}
                  >
                    <h3 className="font-semibold text-forest">Nueva operación</h3>
                    <label className="block text-sm">
                      Nombre
                      <input
                        className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                        onChange={(event) =>
                          setSiteDraft((current) => ({
                            ...current,
                            displayName: event.target.value,
                          }))
                        }
                        value={siteDraft.displayName}
                      />
                    </label>
                    <label className="block text-sm">
                      Identificador (slug)
                      <input
                        className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                        onChange={(event) =>
                          setSiteDraft((current) => ({ ...current, slug: event.target.value }))
                        }
                        placeholder="neuquen"
                        value={siteDraft.slug}
                      />
                    </label>
                    <label className="block text-sm">
                      Prefijo de pedidos
                      <input
                        className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                        onChange={(event) =>
                          setSiteDraft((current) => ({
                            ...current,
                            orderPrefix: event.target.value,
                          }))
                        }
                        placeholder="NQN"
                        value={siteDraft.orderPrefix}
                      />
                    </label>
                    <label className="block text-sm">
                      Zona horaria
                      <input
                        className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                        onChange={(event) =>
                          setSiteDraft((current) => ({ ...current, timezone: event.target.value }))
                        }
                        value={siteDraft.timezone}
                      />
                    </label>
                    <p className="text-xs text-ink-muted">
                      El prefijo queda fijo una vez que la operación emitió pedidos.
                    </p>
                    <button className="button button-primary" disabled={busy} type="submit">
                      Crear operación
                    </button>
                  </form>
                ) : null}
              </>
            ) : null}
          </div>

          <div>
            <h2 className="text-lg font-semibold text-forest">
              {selectedSite ? `Zonas de ${selectedSite.displayName}` : 'Zonas'}
            </h2>

            {!selectedSite ? (
              <p className="mt-4 text-ink-muted">Elegí una operación para ver sus zonas.</p>
            ) : (
              <>
                <ul className="mt-4 space-y-2">
                  {zones.map((zone) => (
                    <li
                      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                        zone.id === selectedZoneId
                          ? 'border-forest bg-forest/5'
                          : 'border-[var(--db-border)] bg-[var(--db-surface)]'
                      }`}
                      key={zone.id}
                    >
                      <button
                        className="flex-1 text-left"
                        onClick={() => setSelectedZoneId(zone.id)}
                        type="button"
                      >
                        <strong className="block text-forest">{zone.displayName}</strong>
                        <small className="text-ink-muted">
                          {zone.shortName ? `En el equipo: ${zone.shortName} · ` : ''}
                          {zone.slug} · {zone.active ? 'activa' : 'inactiva'}
                          {zone.managerName ? ` · Responsable: ${zone.managerName}` : ''}
                        </small>
                        {zone.coverageDescription ? (
                          <p className="mt-1 text-sm text-ink-muted">{zone.coverageDescription}</p>
                        ) : null}
                      </button>
                      {canManageZones ? (
                        <button
                          className="button button-secondary"
                          disabled={busy}
                          onClick={() => void toggleZoneActive(zone)}
                          type="button"
                        >
                          {zone.active ? 'Desactivar' : 'Activar'}
                        </button>
                      ) : null}
                      {/* Sólo una zona desactivada se elimina: la activa todavía se usa. */}
                      {canManageZones && !zone.active ? (
                        <button
                          className="button button-danger"
                          disabled={busy}
                          onClick={() => {
                            setMoveToZoneId(zones.find((other) => other.active)?.id ?? '');
                            setDeletingZone(zone);
                          }}
                          type="button"
                        >
                          Eliminar
                        </button>
                      ) : null}
                    </li>
                  ))}
                  {zones.length === 0 ? (
                    <li className="rounded-xl border border-dashed border-forest/10 px-4 py-6 text-center text-ink-muted">
                      Esta operación todavía no tiene zonas.
                    </li>
                  ) : null}

                  {selectedZone ? (
                    <li className="rounded-xl border border-forest/10 bg-forest/5 p-4">
                      <h3 className="font-semibold text-forest">{selectedZone.displayName}</h3>
                      <div className="mt-3 grid gap-3">
                        <label className="block text-sm">
                          Nombre
                          <input
                            className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                            disabled={!canManageZones}
                            maxLength={120}
                            onChange={(event) =>
                              setZoneEdit((current) => ({
                                ...current,
                                displayName: event.target.value,
                              }))
                            }
                            value={zoneEdit.displayName}
                          />
                          <small className="mt-1 block text-ink-muted">
                            El que ven los clientes y el que se busca en el mapa.
                          </small>
                        </label>
                        <label className="block text-sm">
                          Nombre corto (opcional)
                          <input
                            className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                            disabled={!canManageZones}
                            maxLength={40}
                            onChange={(event) =>
                              setZoneEdit((current) => ({
                                ...current,
                                shortName: event.target.value,
                              }))
                            }
                            placeholder={selectedZone.displayName}
                            value={zoneEdit.shortName}
                          />
                          <small className="mt-1 block text-ink-muted">
                            Lo que lee el equipo en Pedidos, las hojas de ruta, Por cobrar y
                            Clientes. Por ejemplo, &quot;SUR&quot; en vez de &quot;Neuquén
                            Sur&quot;. Vacío: se ve el nombre completo.
                          </small>
                        </label>
                        <label className="block text-sm">
                          Número de teléfono
                          <input
                            className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                            disabled={!canManageZones}
                            onChange={(event) =>
                              setZoneEdit((current) => ({
                                ...current,
                                publicPhoneOverride: event.target.value,
                              }))
                            }
                            value={zoneEdit.publicPhoneOverride}
                          />
                        </label>
                        <label className="block text-sm">
                          Área de cobertura
                          <textarea
                            className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                            disabled={!canManageZones}
                            onChange={(event) =>
                              setZoneEdit((current) => ({
                                ...current,
                                coverageDescription: event.target.value,
                              }))
                            }
                            rows={2}
                            value={zoneEdit.coverageDescription}
                          />
                        </label>
                        <label className="block text-sm">
                          Responsable
                          <input
                            className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                            disabled={!canManageZones}
                            onChange={(event) =>
                              setZoneEdit((current) => ({
                                ...current,
                                managerName: event.target.value,
                              }))
                            }
                            value={zoneEdit.managerName}
                          />
                        </label>
                        {canManageZones ? (
                          <ActionButton
                            className="button button-secondary justify-self-start"
                            disabled={busy}
                            onClick={saveZoneDetails}
                            pendingLabel="Guardando…"
                          >
                            Guardar
                          </ActionButton>
                        ) : null}
                      </div>
                    </li>
                  ) : null}
                </ul>

                {canManageZones ? (
                  <form
                    className="mt-6 space-y-3 rounded-xl border border-[var(--db-border)] bg-[var(--db-surface)] p-4"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void createZone();
                    }}
                  >
                    <h3 className="font-semibold text-forest">Nueva zona</h3>
                    <label className="block text-sm">
                      Nombre
                      <input
                        className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                        onChange={(event) =>
                          setZoneDraft((current) => ({
                            ...current,
                            displayName: event.target.value,
                          }))
                        }
                        value={zoneDraft.displayName}
                      />
                    </label>
                    <label className="block text-sm">
                      Identificador (slug)
                      <input
                        className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                        onChange={(event) =>
                          setZoneDraft((current) => ({ ...current, slug: event.target.value }))
                        }
                        placeholder="centro"
                        value={zoneDraft.slug}
                      />
                    </label>
                    <label className="block text-sm">
                      Cobertura
                      <textarea
                        className="mt-1 w-full rounded-lg border border-forest/10 px-3 py-2"
                        onChange={(event) =>
                          setZoneDraft((current) => ({
                            ...current,
                            coverageDescription: event.target.value,
                          }))
                        }
                        placeholder="Localidades y barrios que cubre esta zona."
                        rows={3}
                        value={zoneDraft.coverageDescription}
                      />
                    </label>
                    <button className="button button-primary" disabled={busy} type="submit">
                      Crear zona
                    </button>
                  </form>
                ) : null}
              </>
            )}
          </div>
        </div>
      </section>
      {deletingZone ? (
        <div
          aria-label={`Eliminar la zona ${deletingZone.displayName}`}
          aria-modal="true"
          className="modal-backdrop"
          role="dialog"
        >
          <div className="modal-panel grid gap-3">
            <h2 className="text-lg font-semibold text-forest">
              ¿Eliminar la zona {deletingZone.displayName}?
            </h2>
            <p className="text-sm text-ink-muted">
              Sus domicilios, sus pedidos y los clientes que la tenían como preferida pasan a la
              zona que elijas. Los barrios se juntan con los de esa zona.
            </p>
            <label className="field">
              Pasar todo a
              <select
                onChange={(event) => setMoveToZoneId(event.target.value)}
                value={moveToZoneId}
              >
                <option value="">Ninguna (sólo si la zona no tiene nada)</option>
                {zones
                  .filter((other) => other.active && other.id !== deletingZone.id)
                  .map((other) => (
                    <option key={other.id} value={other.id}>
                      {other.displayName}
                    </option>
                  ))}
              </select>
            </label>
            <div className="form-actions justify-end">
              <button
                className="button button-secondary"
                onClick={() => setDeletingZone(null)}
                type="button"
              >
                Volver
              </button>
              <button
                className="button button-danger"
                disabled={busy}
                onClick={() => void deleteZone(deletingZone, moveToZoneId)}
                type="button"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
