export const CONTRACT_STATUS = {
  draft: { label: 'Borrador', className: 'bg-zinc-100 text-zinc-700' },
  sent: { label: 'Enviado', className: 'bg-sky-50 text-sky-700' },
  viewed: { label: 'Abierto', className: 'bg-amber-50 text-amber-700' },
  signed: { label: 'Firmado', className: 'bg-emerald-50 text-emerald-700' },
  cancelled: { label: 'Cancelado', className: 'bg-red-50 text-red-700' },
}

/** Tipos de campo que se colocan sobre el PDF. Tamaños por defecto en fracción de la página. */
export const FIELD_TYPES = {
  signature: { label: 'Firma del cliente', short: 'Firma cliente', who: 'client', w: 0.3, h: 0.065 },
  name: { label: 'Nombre del cliente', short: 'Nombre cliente', who: 'client', w: 0.3, h: 0.028 },
  date: { label: 'Fecha de firma', short: 'Fecha', who: 'client', w: 0.18, h: 0.028 },
  owner_signature: { label: 'Mi firma (ECA)', short: 'Mi firma', who: 'owner', w: 0.3, h: 0.065 },
  owner_name: { label: 'Mi nombre', short: 'Mi nombre', who: 'owner', w: 0.3, h: 0.028 },
  owner_date: { label: 'Fecha (mi firma)', short: 'Fecha ECA', who: 'owner', w: 0.18, h: 0.028 },
}

/** El backend guarda fechas en UTC sin zona: las marcamos como UTC antes de mostrarlas. */
export function parseUtc(value) {
  if (!value) return null
  const s = String(value)
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

export function fmtDateTime(value) {
  const d = parseUtc(value)
  if (!d) return '—'
  return d.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function apiError(err, fallback = 'Ocurrió un error') {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg.replace(/^Value error, /, '')
  return fallback
}

export function newFieldId() {
  return Math.random().toString(36).slice(2, 10)
}
