import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';

import { DashboardShell, type DashboardProfile } from '../components/DashboardShell.js';
import { DashboardFailed, DashboardLoading } from '../components/DashboardStatus.js';
import { ChangePasswordForm } from '../components/ChangePasswordForm.js';
import { daysBetween, joinedLabel, signInOptions, timeSince } from '../lib/account.js';
import { apiRequest } from '../lib/api.js';
import { formatMoment } from '../lib/dates.js';
import { errorMessage } from '../lib/operations.js';
import { showToast } from '../lib/toast.js';
import { useDashboardProfile } from '../lib/useDashboardProfile.js';

const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const AVATAR_ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

interface AccountSummary {
  actions: { last30Days: number; total: number };
  firstActionAt: string | null;
  joinedAt: string;
  lastActionAt: string | null;
  messagesSent: number;
  ordersCreated: number;
  roles: string[];
  signInMethods: string[];
}

interface OpenSession {
  createdAt: string;
  current: boolean;
  expiresAt: string;
  id: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

/**
 * "Mi perfil" (rehecho el 2026-12-05).
 *
 * Eran dos formularios sueltos. Ahora arriba está la cuenta —foto, nombre, roles, desde cuándo— y
 * lo que se hizo con ella; abajo, a la izquierda los datos que se pueden cambiar y a la derecha la
 * seguridad, en el orden en que se la necesita: el correo para recuperar el acceso, la contraseña,
 * las formas de entrar y las sesiones abiertas. Sólo hace falta la sesión, no un permiso.
 */
export function ProfilePage() {
  const { failed, logout, profile: loadedProfile } = useDashboardProfile();
  const [profile, setProfile] = useState<DashboardProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [sessions, setSessions] = useState<OpenSession[] | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (loadedProfile) {
      setProfile(loadedProfile);
      setDisplayName(loadedProfile.user.displayName);
    }
  }, [loadedProfile]);

  const loadSessions = useCallback(async () => {
    const response = await apiRequest('/api/v1/sessions');
    if (!response.ok) {
      setSessions([]);
      return;
    }
    const now = Date.now();
    const { items } = (await response.json()) as { items: OpenSession[] };
    setSessions(
      items
        .filter((item) => !item.revokedAt && new Date(item.expiresAt).getTime() > now)
        .sort(
          (a, b) => Number(b.current) - Number(a.current) || (a.lastSeenAt < b.lastSeenAt ? 1 : -1),
        ),
    );
  }, []);

  useEffect(() => {
    if (!loadedProfile) return;
    void apiRequest('/api/v1/me/summary')
      .then(async (response) =>
        setSummary(response.ok ? ((await response.json()) as AccountSummary) : null),
      )
      .catch(() => setSummary(null));
    void loadSessions();
  }, [loadSessions, loadedProfile]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    const trimmed = displayName.trim();
    if (!trimmed) {
      setMessage('El nombre no puede estar vacío.');
      return;
    }
    setSaving(true);
    setMessage('');
    const response = await apiRequest('/api/v1/me', {
      body: JSON.stringify({ displayName: trimmed }),
      method: 'PATCH',
    });
    setSaving(false);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const user = (await response.json()) as DashboardProfile['user'];
    setProfile((current) => (current ? { ...current, user } : current));
    showToast('Perfil actualizado.');
  }

  async function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!AVATAR_ALLOWED_TYPES.has(file.type)) {
      setMessage('La imagen debe ser JPEG, PNG o WebP.');
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setMessage('La imagen no puede superar los 5 MB.');
      return;
    }
    setUploading(true);
    setMessage('');
    const response = await apiRequest('/api/v1/me/avatar', {
      body: file,
      headers: { 'content-type': file.type },
      method: 'POST',
    });
    setUploading(false);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const user = (await response.json()) as DashboardProfile['user'];
    setProfile((current) => (current ? { ...current, user } : current));
    showToast('Foto de perfil actualizada.');
  }

  // El mismo enlace que "¿Olvidaste tu contraseña?", a la casilla de la cuenta.
  async function sendRecoveryLink(email: string) {
    setSendingLink(true);
    setMessage('');
    const response = await apiRequest('/api/v1/public/auth/password/request', {
      body: JSON.stringify({ email }),
      method: 'POST',
    });
    setSendingLink(false);
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    setLinkSent(true);
    showToast('Te mandamos el enlace por correo.');
  }

  async function closeSession(id: string) {
    const response = await apiRequest(`/api/v1/sessions/${id}`, { method: 'DELETE' });
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    showToast('Sesión cerrada.');
    await loadSessions();
  }

  if (failed) return <DashboardFailed label="tu perfil" />;
  if (!profile) return <DashboardLoading />;

  const initial = profile.user.displayName.trim().slice(0, 1).toLocaleUpperCase('es-AR') || 'V';
  const now = new Date();
  const email = profile.user.email;
  const others = (sessions ?? []).filter((session) => !session.current);

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <section className="dashboard-panel account-page">
        <header>
          <p className="dashboard-kicker">Cuenta</p>
          <h1 className="text-2xl font-semibold text-forest">Mi perfil</h1>
        </header>

        {message ? (
          <p className="screen-notice mt-5" role="alert">
            {message}
          </p>
        ) : null}

        <div className="account-hero mt-6">
          <div className="account-hero-photo">
            <div className="profile-avatar account-avatar" aria-hidden="true">
              {profile.user.avatarUrl ? <img alt="" src={profile.user.avatarUrl} /> : initial}
            </div>
            <input
              accept="image/jpeg,image/png,image/webp"
              aria-label="Elegir una foto de perfil"
              className="sr-only"
              onChange={(event) => void uploadAvatar(event)}
              ref={fileInputRef}
              type="file"
            />
            <button
              className="link-button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              {uploading ? 'Subiendo…' : profile.user.avatarUrl ? 'Cambiar foto' : 'Subir foto'}
            </button>
          </div>
          <div className="account-hero-text">
            <h2>{profile.user.displayName}</h2>
            <p>{email ?? 'Sin correo verificado'}</p>
            {summary ? (
              <>
                <p className="account-since">
                  En Verdeo desde {joinedLabel(summary.joinedAt)} ·{' '}
                  {timeSince(summary.joinedAt, now)}
                </p>
                {summary.roles.length > 0 ? (
                  <ul className="account-roles" aria-label="Roles">
                    {summary.roles.map((role) => (
                      <li key={role}>{role}</li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
          </div>
        </div>

        {summary ? (
          <dl className="account-stats mt-4">
            <div>
              <dt>Días en Verdeo</dt>
              <dd>{daysBetween(summary.joinedAt, now)}</dd>
            </div>
            <div>
              <dt>Acciones, últimos 30 días</dt>
              <dd>{summary.actions.last30Days}</dd>
              <small>{summary.actions.total} en total</small>
            </div>
            <div>
              <dt>Pedidos cargados</dt>
              <dd>{summary.ordersCreated}</dd>
            </div>
            <div>
              <dt>Mensajes en el chat</dt>
              <dd>{summary.messagesSent}</dd>
            </div>
            <div>
              <dt>Última actividad</dt>
              <dd className="is-text">
                {summary.lastActionAt ? timeSince(summary.lastActionAt, now) : '—'}
              </dd>
              {summary.lastActionAt ? <small>{formatMoment(summary.lastActionAt)}</small> : null}
            </div>
          </dl>
        ) : null}

        <div className="account-columns mt-6">
          <article className="operation-card">
            <h2 className="account-card-title">Tus datos</h2>
            <form className="mt-4 grid gap-4" onSubmit={(event) => void save(event)}>
              <label className="field">
                Nombre a mostrar
                <input
                  maxLength={120}
                  onChange={(event) => setDisplayName(event.target.value)}
                  required
                  value={displayName}
                />
              </label>
              <label className="field">
                Correo
                <input disabled value={email ?? 'Sin verificar'} />
              </label>
              <p className="text-xs text-ink-muted">
                El correo lo cambia un administrador desde Usuarios. La foto: JPEG, PNG o WebP,
                hasta 5 MB; se recorta al centro.
              </p>
              <button
                className="button button-primary justify-self-start"
                disabled={saving || displayName.trim() === profile.user.displayName}
                type="submit"
              >
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </form>
          </article>

          <article className="operation-card">
            <h2 className="account-card-title">Seguridad y recuperación</h2>
            <ol className="account-security">
              <li>
                <div>
                  <strong>Correo de recuperación</strong>
                  <small>
                    {email
                      ? `Si te olvidás la contraseña, el enlace llega a ${email}.`
                      : 'Sin correo no hay cómo recuperar la contraseña: pedile a un administrador que lo cargue.'}
                  </small>
                </div>
                {email ? (
                  <button
                    className="button button-secondary"
                    disabled={sendingLink || linkSent}
                    onClick={() => void sendRecoveryLink(email)}
                    type="button"
                  >
                    {linkSent ? 'Enlace enviado' : sendingLink ? 'Enviando…' : 'Mandarme el enlace'}
                  </button>
                ) : null}
              </li>
              <li className={changingPassword ? 'is-open' : ''}>
                <div>
                  <strong>Contraseña</strong>
                  <small>
                    Al cambiarla se cierran tus otras sesiones. Esta pantalla sigue funcionando.
                  </small>
                </div>
                <button
                  aria-expanded={changingPassword}
                  className="button button-secondary"
                  onClick={() => setChangingPassword((current) => !current)}
                  type="button"
                >
                  {changingPassword ? 'Cancelar' : 'Cambiar contraseña'}
                </button>
                {changingPassword ? (
                  <div className="account-security-form">
                    <ChangePasswordForm />
                  </div>
                ) : null}
              </li>
              <li>
                <div>
                  <strong>Formas de entrar</strong>
                  <ul className="account-sign-in">
                    {signInOptions(summary?.signInMethods ?? []).map((option) => (
                      <li className={option.linked ? 'is-linked' : ''} key={option.label}>
                        {option.label}: {option.linked ? 'vinculada' : 'sin vincular'}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
              <li>
                <div>
                  <strong>Sesiones abiertas</strong>
                  <small>
                    {sessions === null
                      ? 'Buscando…'
                      : `${String(sessions.length)} ${sessions.length === 1 ? 'abierta' : 'abiertas'}. Si no reconocés una, cerrala.`}
                  </small>
                  {sessions && sessions.length > 0 ? (
                    <ul className="account-sessions">
                      {sessions.map((session) => (
                        <li key={session.id}>
                          <span>
                            {session.current ? 'Esta sesión' : 'Otra sesión'} · abierta{' '}
                            {formatMoment(session.createdAt)} · último uso{' '}
                            {formatMoment(session.lastSeenAt)}
                          </span>
                          {session.current ? null : (
                            <button
                              className="link-button"
                              onClick={() => void closeSession(session.id)}
                              type="button"
                            >
                              Cerrar
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                {others.length > 1 ? (
                  <button
                    className="button button-secondary"
                    onClick={() =>
                      void Promise.all(
                        others.map((session) =>
                          apiRequest(`/api/v1/sessions/${session.id}`, { method: 'DELETE' }),
                        ),
                      ).then(async () => {
                        showToast('Se cerraron las otras sesiones.');
                        await loadSessions();
                      })
                    }
                    type="button"
                  >
                    Cerrar las otras
                  </button>
                ) : null}
              </li>
            </ol>
          </article>
        </div>
      </section>
    </DashboardShell>
  );
}
