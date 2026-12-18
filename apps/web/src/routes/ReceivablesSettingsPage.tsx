import { useCallback, useEffect, useState, type FormEvent } from 'react';

import { DashboardShell } from '../components/DashboardShell.js';
import { DashboardFailed, DashboardLoading } from '../components/DashboardStatus.js';
import type { WriteoffReason } from '../components/ReceivableWriteoffDialog.js';
import { SettingsTabs } from '../components/SettingsTabs.js';
import { apiRequest } from '../lib/api.js';
import { errorMessage } from '../lib/operations.js';
import { showToast } from '../lib/toast.js';
import { useDashboardProfile } from '../lib/useDashboardProfile.js';

interface Settings {
  alertDaysBeforeClose: number;
  alertIncludesCash: boolean;
  countFromCycleId: string | null;
  debtAfterDays: number | null;
  oldDebtWeeks: number;
  reminderTemplate: string | null;
}

interface Cycle {
  alias: string;
  id: string;
  openAt: string;
}

/** Los períodos, sin repetir y del más nuevo al más viejo, de la lista de menús. */
export function cyclesFromMenus(menus: readonly { cycle: Cycle }[]): Cycle[] {
  const byId = new Map<string, Cycle>();
  for (const menu of menus) byId.set(menu.cycle.id, menu.cycle);
  return [...byId.values()].sort((left, right) => right.openAt.localeCompare(left.openAt));
}

const TEMPLATE_HINT = `¡Hola {nombre}! Te escribimos de Verdeo: nos figura pendiente de pago:
{detalle}
Total: {total}.
Si ya lo pagaste, avisanos así lo registramos. ¡Gracias!`;

/**
 * Panel de control → Cobros (NO_COBRADOS_PLAN.md §4, 2026-12-05): desde cuándo y cuándo un pedido
 * sin cobrar es deuda, el aviso del inicio, la deuda vieja, el mensaje de WhatsApp y los motivos de
 * baja. De la ciudad elegida arriba, o de todas a la vez.
 */
export function ReceivablesSettingsPage() {
  const { failed, logout, profile } = useDashboardProfile();
  const canManage = profile?.permissions.includes('settings.access') ?? false;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [reasons, setReasons] = useState<WriteoffReason[]>([]);
  const [allSites, setAllSites] = useState(false);
  const [newReason, setNewReason] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [settingsResponse, menus, reasonList] = await Promise.all([
      apiRequest('/api/v1/receivables/settings', { notify: false }),
      apiRequest('/api/v1/menus', { notify: false }),
      apiRequest('/api/v1/receivables/reasons?all=true', { notify: false }),
    ]);
    if (settingsResponse.ok) setSettings((await settingsResponse.json()) as Settings);
    else setMessage(await errorMessage(settingsResponse));
    if (menus.ok) {
      setCycles(cyclesFromMenus(((await menus.json()) as { items: { cycle: Cycle }[] }).items));
    }
    if (reasonList.ok) {
      setReasons(((await reasonList.json()) as { items: WriteoffReason[] }).items);
    }
  }, []);

  useEffect(() => {
    if (canManage) void load();
  }, [canManage, load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings) return;
    setSaving(true);
    const response = await apiRequest('/api/v1/receivables/settings', {
      body: JSON.stringify({ ...settings, allSites }),
      method: 'PUT',
      notify: false,
    });
    setSaving(false);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    setMessage('');
    showToast(allSites ? 'Cobros guardado en todas las ciudades.' : 'Cobros guardado.');
  }

  async function saveReason(id: string | null, label: string, active = true) {
    const response = await apiRequest(
      id ? `/api/v1/receivables/reasons/${id}` : '/api/v1/receivables/reasons',
      { body: JSON.stringify({ active, label }), method: id ? 'PUT' : 'POST', notify: false },
    );
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return false;
    }
    setMessage('');
    await load();
    return true;
  }

  if (failed) return <DashboardFailed label="los cobros" />;
  if (!profile) return <DashboardLoading />;

  if (!canManage) {
    return (
      <DashboardShell profile={profile} onLogout={() => void logout()}>
        <section className="dashboard-panel">
          <h1 className="text-2xl font-semibold text-forest">Cobros</h1>
          <p className="mt-3 text-ink-muted">Tu usuario no tiene permiso para ver esto.</p>
        </section>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <section className="dashboard-panel">
        <SettingsTabs permissions={profile.permissions} />
        <header>
          <p className="dashboard-kicker">Panel de control</p>
          <h1 className="text-2xl font-semibold text-forest">Cobros</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Cuándo un pedido sin cobrar pasa a ser deuda y figura en Por cobrar, en la deuda de cada
            cliente y en el inicio. De la ciudad elegida arriba.
          </p>
        </header>

        {message ? (
          <p className="screen-notice mt-4" role="alert">
            {message}
          </p>
        ) : null}

        {settings ? (
          <form className="settings-form mt-6 grid gap-5" onSubmit={(event) => void save(event)}>
            <fieldset className="delivery-days">
              <legend>Contar la deuda desde</legend>
              <label className="field">
                Período
                <select
                  onChange={(event) =>
                    setSettings({ ...settings, countFromCycleId: event.target.value || null })
                  }
                  value={settings.countFromCycleId ?? ''}
                >
                  <option value="">Desde siempre</option>
                  {cycles.map((cycle) => (
                    <option key={cycle.id} value={cycle.id}>
                      {cycle.alias}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-sm text-ink-muted">
                Lo de los períodos anteriores no figura como deuda: por ejemplo, los períodos de
                prueba. No se borra ni se da de baja nada; volviendo a &quot;Desde siempre&quot;,
                reaparece. Para sacar pedidos puntuales con un motivo, &quot;Dar de baja&quot; en
                Por cobrar.
              </p>
            </fieldset>

            <fieldset className="delivery-days">
              <legend>Cuándo un pedido pasa a ser deuda</legend>
              <label className="check-field">
                <input
                  checked={settings.debtAfterDays === null}
                  name="debtWhen"
                  onChange={() => setSettings({ ...settings, debtAfterDays: null })}
                  type="radio"
                />
                Con el período cerrado, pasado el día de entrega
              </label>
              <label className="check-field">
                <input
                  checked={settings.debtAfterDays !== null}
                  name="debtWhen"
                  onChange={() => setSettings({ ...settings, debtAfterDays: 7 })}
                  type="radio"
                />
                Unos días después de la entrega
              </label>
              {settings.debtAfterDays !== null ? (
                <label className="field">
                  Días después de la entrega
                  <input
                    max={120}
                    min={0}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        debtAfterDays: Math.min(120, Math.max(0, Number(event.target.value) || 0)),
                      })
                    }
                    type="number"
                    value={settings.debtAfterDays}
                  />
                </label>
              ) : null}
            </fieldset>

            <fieldset className="delivery-days">
              <legend>Aviso en el inicio</legend>
              <label className="field">
                Días antes del cierre
                <input
                  max={14}
                  min={0}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      alertDaysBeforeClose: Math.min(
                        14,
                        Math.max(0, Number(event.target.value) || 0),
                      ),
                    })
                  }
                  type="number"
                  value={settings.alertDaysBeforeClose}
                />
              </label>
              <label className="check-field">
                <input
                  checked={settings.alertIncludesCash}
                  onChange={(event) =>
                    setSettings({ ...settings, alertIncludesCash: event.target.checked })
                  }
                  type="checkbox"
                />
                Contar también los pedidos en efectivo
              </label>
              <p className="text-sm text-ink-muted">
                El aviso &quot;N pedidos siguen sin cobrar&quot; del período en curso. El efectivo
                se cobra en la entrega; por eso, apagado, no cuenta.
              </p>
            </fieldset>

            <fieldset className="delivery-days">
              <legend>Deuda vieja</legend>
              <label className="field">
                Semanas
                <input
                  max={104}
                  min={1}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      oldDebtWeeks: Math.min(104, Math.max(1, Number(event.target.value) || 1)),
                    })
                  }
                  type="number"
                  value={settings.oldDebtWeeks}
                />
              </label>
              <p className="text-sm text-ink-muted">
                Desde cuántas semanas de la entrega una deuda se marca en rojo en Por cobrar. Sólo
                la marca: no da de baja nada.
              </p>
            </fieldset>

            <fieldset className="delivery-days">
              <legend>Mensaje de WhatsApp</legend>
              <label className="field">
                Texto del recordatorio
                <textarea
                  maxLength={1000}
                  onChange={(event) =>
                    setSettings({ ...settings, reminderTemplate: event.target.value || null })
                  }
                  placeholder={TEMPLATE_HINT}
                  rows={5}
                  value={settings.reminderTemplate ?? ''}
                />
              </label>
              <p className="text-sm text-ink-muted">
                {'{nombre}'} es el nombre del cliente, {'{detalle}'} cada pedido adeudado y{' '}
                {'{total}'} lo que debe. Vacío: el texto de siempre.
              </p>
            </fieldset>

            <label className="check-field">
              <input
                checked={allSites}
                onChange={(event) => setAllSites(event.target.checked)}
                type="checkbox"
              />
              Guardar lo mismo en todas las ciudades
            </label>
            <div>
              <button className="button button-primary" disabled={saving} type="submit">
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        ) : null}

        <section className="mt-8">
          <h2 className="text-lg font-semibold text-forest">Motivos de baja</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Lo que se elige al dar de baja una deuda. Valen para todas las ciudades. Un motivo
            desactivado no se ofrece más, pero las bajas que lo usaron lo siguen nombrando.
          </p>
          <ul className="receivable-reasons mt-3">
            {reasons.map((reason) => (
              <ReasonRow key={reason.id} onSave={saveReason} reason={reason} />
            ))}
          </ul>
          <form
            className="receivable-reasons-add mt-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!newReason.trim()) return;
              void saveReason(null, newReason.trim()).then((ok) => {
                if (ok) setNewReason('');
              });
            }}
          >
            <input
              aria-label="Motivo nuevo"
              maxLength={60}
              onChange={(event) => setNewReason(event.target.value)}
              placeholder="Motivo nuevo"
              value={newReason}
            />
            <button className="button button-secondary" type="submit">
              Agregar
            </button>
          </form>
        </section>
      </section>
    </DashboardShell>
  );
}

function ReasonRow({
  onSave,
  reason,
}: {
  onSave: (id: string, label: string, active?: boolean) => Promise<boolean>;
  reason: WriteoffReason;
}) {
  const [label, setLabel] = useState(reason.label);
  const changed = label.trim() !== reason.label && label.trim().length > 0;
  return (
    <li className={reason.active ? '' : 'is-inactive'}>
      <input
        aria-label={`Nombre del motivo ${reason.label}`}
        maxLength={60}
        onChange={(event) => setLabel(event.target.value)}
        value={label}
      />
      {changed ? (
        <button
          className="link-button"
          onClick={() => void onSave(reason.id, label.trim(), reason.active)}
          type="button"
        >
          Guardar
        </button>
      ) : null}
      <button
        className="link-button"
        onClick={() => void onSave(reason.id, reason.label, !reason.active)}
        type="button"
      >
        {reason.active ? 'Desactivar' : 'Activar'}
      </button>
    </li>
  );
}
