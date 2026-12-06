import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';

import { AnalysisTabs } from '../components/AnalysisTabs.js';
import { DashboardShell } from '../components/DashboardShell.js';
import { DashboardFailed, DashboardLoading } from '../components/DashboardStatus.js';
import { DateInput } from '../components/DateInputs.js';
import { apiRequest } from '../lib/api.js';
import { formatMoment } from '../lib/dates.js';
import { errorMessage } from '../lib/operations.js';
import { parseReport, type ReportSpan } from '../lib/reportText.js';
import { showToast } from '../lib/toast.js';
import { useDashboardProfile } from '../lib/useDashboardProfile.js';

type Focus = 'ciudades' | 'cobros' | 'general' | 'menu' | 'ventas';

const FOCUSES: readonly { label: string; value: Focus }[] = [
  { label: 'Panorama general', value: 'general' },
  { label: 'Ventas', value: 'ventas' },
  { label: 'Cobros', value: 'cobros' },
  { label: 'Ciudades', value: 'ciudades' },
  { label: 'Menú', value: 'menu' },
];

interface Report {
  focus: Focus;
  generatedAt: string;
  model: string;
  providerKey: string;
  report: string;
  scope: string;
}

const STORAGE_KEY = 'verdeo-reporte-inteligente';

function Spans({ spans }: { spans: ReportSpan[] }) {
  return (
    <>
      {spans.map((span, index) =>
        span.bold ? <strong key={index}>{span.text}</strong> : <span key={index}>{span.text}</span>,
      )}
    </>
  );
}

/** El último reporte, para no perderlo al cambiar de pestaña. Sólo en esta pestaña del navegador. */
function storedReport(): Report | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Report) : null;
  } catch {
    return null;
  }
}

/**
 * Reportes inteligentes (2026-12-05): una subsección de Estadísticas.
 *
 * Se elige el rango, la ciudad y qué mirar (o se escribe una pregunta), y la IA configurada —la
 * misma de las otras secciones— redacta un reporte. Los números los calcula el servidor con las
 * mismas consultas de Estadísticas; la IA no hace cuentas.
 */
export function StatsReportsPage() {
  const { failed, logout, profile } = useDashboardProfile();
  const [sites, setSites] = useState<{ displayName: string; id: string }[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [operatingSiteId, setOperatingSiteId] = useState('');
  const [focus, setFocus] = useState<Focus>('general');
  const [question, setQuestion] = useState('');
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');
  const [report, setReport] = useState<Report | null>(storedReport);

  const canRead = profile?.permissions.includes('stats.read') ?? false;

  useEffect(() => {
    if (!profile?.permissions.includes('sites.read')) return;
    void apiRequest('/api/v1/operating-sites')
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as {
          items: { active: boolean; displayName: string; id: string }[];
        };
        setSites(body.items.filter((site) => site.active));
      })
      .catch(() => setSites([]));
  }, [profile?.permissions]);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRunning(true);
    setMessage('');
    const response = await apiRequest('/api/v1/stats/report', {
      body: JSON.stringify({
        focus,
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(operatingSiteId ? { operatingSiteId } : {}),
        ...(question.trim() ? { question: question.trim() } : {}),
      }),
      method: 'POST',
    }).catch(() => null);
    setRunning(false);
    if (!response) {
      setMessage('No se pudo pedir el reporte. Revisá la conexión.');
      return;
    }
    if (!response.ok) {
      setMessage(await errorMessage(response));
      return;
    }
    const body = (await response.json()) as Omit<Report, 'focus' | 'scope'>;
    const siteName = sites.find((site) => site.id === operatingSiteId)?.displayName;
    const next: Report = {
      ...body,
      focus,
      scope: [
        siteName ?? 'Todas las ciudades',
        from || to ? `del ${from || 'inicio'} al ${to || 'hoy'}` : 'todo el historial',
      ].join(' · '),
    };
    setReport(next);
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Sin almacenamiento, el reporte vale mientras no se cambie de pantalla.
    }
  }

  async function copy() {
    if (!report) return;
    await navigator.clipboard.writeText(report.report).catch(() => undefined);
    showToast('Reporte copiado.');
  }

  if (failed) return <DashboardFailed label="los reportes" />;
  if (!profile) return <DashboardLoading />;
  if (!canRead) return <Navigate replace to="/app/estadisticas" />;

  return (
    <DashboardShell profile={profile} onLogout={() => void logout()}>
      <AnalysisTabs permissions={profile.permissions} />
      <section className="dashboard-panel">
        <header>
          <p className="dashboard-kicker">Decisiones</p>
          <h1 className="text-2xl font-semibold text-forest">Reportes inteligentes</h1>
          <p className="mt-2 max-w-3xl text-sm text-ink-muted">
            Elegí qué mirar y la IA lo cuenta en limpio. Los números salen del sistema, con el mismo
            criterio que Estadísticas (sin cancelados); la IA sólo los ordena y los explica.
          </p>
        </header>

        <form className="stats-reports-form mt-6" onSubmit={(event) => void generate(event)}>
          <div className="stats-reports-focus" role="group" aria-label="Qué mirar">
            {FOCUSES.map((item) => (
              <button
                aria-pressed={focus === item.value}
                key={item.value}
                onClick={() => setFocus(item.value)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="field">
              Desde
              <DateInput max={to || undefined} onChange={setFrom} value={from} />
            </label>
            <label className="field">
              Hasta
              <DateInput min={from || undefined} onChange={setTo} value={to} />
            </label>
            {sites.length > 0 ? (
              <label className="field">
                Ciudad
                <select
                  onChange={(event) => setOperatingSiteId(event.target.value)}
                  value={operatingSiteId}
                >
                  <option value="">Todas</option>
                  {sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.displayName}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
          <label className="field">
            Una pregunta en particular (opcional)
            <textarea
              maxLength={500}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Por ejemplo: ¿qué ciudad creció más? ¿Qué medio de pago queda más sin cobrar?"
              rows={2}
              value={question}
            />
          </label>
          <p className="text-xs text-ink-muted">
            Con "Desde" y "Hasta" compara contra el mismo tiempo justo antes. Sin fechas mira todo
            el historial.
          </p>
          <button
            className="button button-primary justify-self-start"
            disabled={running}
            type="submit"
          >
            {running ? 'Escribiendo el reporte…' : 'Generar reporte'}
          </button>
        </form>

        {message ? (
          <p className="screen-notice mt-5" role="alert">
            {message}
          </p>
        ) : null}

        {report ? (
          <article className="operation-card stats-report mt-6" aria-live="polite">
            <header className="stats-report-head">
              <div>
                <h2>{FOCUSES.find((item) => item.value === report.focus)?.label ?? 'Reporte'}</h2>
                <small>
                  {report.scope} · {formatMoment(report.generatedAt)} · {report.providerKey} (
                  {report.model})
                </small>
              </div>
              <button className="button button-secondary" onClick={() => void copy()} type="button">
                Copiar
              </button>
            </header>
            <div className="stats-report-body">
              {parseReport(report.report).map((block, index) =>
                block.kind === 'heading' ? (
                  <h3 key={index}>
                    <Spans spans={block.spans} />
                  </h3>
                ) : block.kind === 'list' ? (
                  <ul key={index}>
                    {block.items.map((item, itemIndex) => (
                      <li key={itemIndex}>
                        <Spans spans={item} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p key={index}>
                    <Spans spans={block.spans} />
                  </p>
                ),
              )}
            </div>
            <p className="stats-report-note">
              Lo redactó una IA a partir de los números del sistema. Si algo no cierra, la fuente es
              Estadísticas.
            </p>
          </article>
        ) : null}
      </section>
    </DashboardShell>
  );
}
