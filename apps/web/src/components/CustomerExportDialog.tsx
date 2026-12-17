import { ColumnExportDialog } from './ColumnExportDialog.js';

/** Exportar clientes, con los filtros del directorio. */
export function CustomerExportDialog({
  onClose,
  search,
  status,
}: {
  onClose: () => void;
  search: string;
  status?: string | undefined;
}) {
  return (
    <ColumnExportDialog
      endpoint="/api/v1/customers/export"
      fileName="verdeo-clientes.xlsx"
      filters={{ search, status }}
      intro={`Se exportan los clientes que coinciden con el filtro actual${search ? ` ("${search}")` : ''}.`}
      onClose={onClose}
      title="Exportar clientes a Excel"
    />
  );
}
