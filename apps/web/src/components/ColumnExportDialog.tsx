import { useEffect, useState } from 'react';

import { apiRequest } from '../lib/api.js';
import { errorMessage } from '../lib/operations.js';
import { showToast } from '../lib/toast.js';

interface ExportColumn {
  group: string;
  key: string;
  label: string;
}

interface ColumnExportDialogProps {
  /** La ruta de la exportación; sus columnas están en `${endpoint}/columns`. */
  endpoint: string;
  fileName: string;
  /** Los filtros de la pantalla, para que salga lo que se está mirando. */
  filters: Readonly<Record<string, string | undefined>>;
  intro: string;
  onClose: () => void;
  title: string;
}

/**
 * "Exportar a Excel" with a column picker. The column catalog comes from the API rather than being
 * listed here, so the dashboard can never offer a column the export does not know how to render.
 *
 * The file is fetched as a blob instead of navigating to the URL: the export endpoint needs the
 * session cookie *and* the operator's scope header, which a plain link navigation would not carry.
 */
export function ColumnExportDialog({
  endpoint,
  fileName,
  filters,
  intro,
  onClose,
  title,
}: ColumnExportDialogProps) {
  const [columns, setColumns] = useState<ExportColumn[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    void apiRequest(`${endpoint}/columns`)
      .then(async (response) => {
        if (!response.ok) throw new Error(await errorMessage(response));
        const body = (await response.json()) as { defaults: string[]; items: ExportColumn[] };
        setColumns(body.items);
        setSelected(body.defaults);
      })
      .catch((error: unknown) =>
        setMessage(error instanceof Error ? error.message : 'No pudimos cargar las columnas.'),
      )
      .finally(() => setLoading(false));
  }, [endpoint]);

  async function runExport() {
    if (selected.length === 0) {
      setMessage('Elegí al menos una columna.');
      return;
    }
    setExporting(true);
    setMessage('');
    try {
      const params = new URLSearchParams({ columns: selected.join(',') });
      for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
      const response = await apiRequest(`${endpoint}?${params.toString()}`);
      if (!response.ok) throw new Error(await errorMessage(response));

      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      link.click();
      // Revoking immediately would race the download in some browsers; a tick is enough.
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1_000);

      showToast('Exportación lista.');
      onClose();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No pudimos generar el archivo.');
    } finally {
      setExporting(false);
    }
  }

  const groups = [...new Set(columns.map((column) => column.group))];

  return (
    <div className="crm-import-backdrop" onClick={onClose} role="presentation">
      <div
        aria-labelledby="column-export-title"
        aria-modal="true"
        className="crm-import-dialog"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <h2 id="column-export-title">{title}</h2>
        <p className="crm-import-intro">{intro} Elegí las columnas que querés incluir.</p>

        {loading ? (
          <p className="mt-4 text-ink-muted">Cargando columnas…</p>
        ) : (
          <div className="export-columns">
            {groups.map((group) => (
              <fieldset key={group}>
                <legend>{group}</legend>
                {columns
                  .filter((column) => column.group === group)
                  .map((column) => (
                    <label key={column.key}>
                      <input
                        checked={selected.includes(column.key)}
                        onChange={(event) =>
                          setSelected((current) =>
                            event.target.checked
                              ? [...current, column.key]
                              : current.filter((key) => key !== column.key),
                          )
                        }
                        type="checkbox"
                      />
                      {column.label}
                    </label>
                  ))}
              </fieldset>
            ))}
          </div>
        )}

        {message ? (
          <p className="crm-message mt-4" role="alert">
            {message}
          </p>
        ) : null}

        <div className="export-actions">
          <button
            className="button button-secondary"
            onClick={() => setSelected(columns.map((column) => column.key))}
            type="button"
          >
            Todas
          </button>
          <button className="button button-secondary" onClick={onClose} type="button">
            Cancelar
          </button>
          <button
            className="button button-primary"
            disabled={exporting || loading}
            onClick={() => void runExport()}
            type="button"
          >
            {exporting ? 'Generando…' : 'Descargar .xlsx'}
          </button>
        </div>
      </div>
    </div>
  );
}
