/**
 * Un cliente para dar de alta con datos que ya llegaron (2026-12-08).
 *
 * Un correo del formulario sin pedido trae nombre, teléfono, email y dirección: se abre el alta de
 * Clientes con eso cargado, para revisarlo y elegir la zona. Viaja en el estado de la navegación,
 * nunca en la URL.
 */
export interface CustomerPrefill {
  displayName: string;
  email: string | null;
  internalNotes: string;
  phone: string | null;
  writtenAddress: string | null;
}

export interface InquiryContact {
  customerName: string;
  deliveryAddress?: string | null;
  email: string | null;
  locality?: string | null;
  message: string;
  phone: string | null;
}

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es-AR');

/** "Lainez 549" + "Neuquén" → "Lainez 549, Neuquén"; si la dirección ya nombra la ciudad, no se repite. */
export function inquiryAddress(inquiry: InquiryContact): string | null {
  const address = inquiry.deliveryAddress?.trim() ?? '';
  const locality = inquiry.locality?.trim() ?? '';
  if (!address) return null;
  if (!locality || fold(address).includes(fold(locality))) return address;
  return `${address}, ${locality}`;
}

export function customerFromInquiry(
  inquiry: InquiryContact,
  receivedLabel?: string,
): CustomerPrefill {
  const message = inquiry.message.trim();
  const notes = [
    `Llegó por correo${receivedLabel ? ` el ${receivedLabel}` : ''}, sin pedido.`,
    inquiry.locality?.trim() ? `Ciudad que escribió: ${inquiry.locality.trim()}.` : '',
    message ? `Mensaje: «${message}»` : '',
  ].filter(Boolean);
  return {
    displayName: inquiry.customerName.trim(),
    email: inquiry.email?.trim() || null,
    internalNotes: notes.join('\n'),
    phone: inquiry.phone?.trim() || null,
    writtenAddress: inquiryAddress(inquiry),
  };
}
