import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Ban, Copy, Download, Send, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import clsx from 'clsx'
import { contractsApi } from '../../services/api'
import { CONTRACT_STATUS, FIELD_TYPES, apiError, fmtDateTime, newFieldId } from '../../lib/contracts'
import PdfPages from '../../components/contracts/PdfPages'

const ACTION_LABELS = {
  created: 'Contrato creado',
  sent: 'Enviado al cliente',
  resent: 'Reenviado',
  viewed: 'El cliente lo abrió',
  signed: 'El cliente firmó',
  completed: 'PDF final generado',
  cancelled: 'Cancelado',
}

const clamp = (v, min, max) => Math.min(Math.max(v, min), max)

export default function AdminContractEditorPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [contract, setContract] = useState(null)
  const [pdf, setPdf] = useState(null)
  const [fields, setFields] = useState([])
  const [settings, setSettings] = useState(null)
  const [tool, setTool] = useState(null)
  const [selected, setSelected] = useState(null)
  const [busy, setBusy] = useState(false)
  const dirty = useRef(false)

  const editable = contract?.status === 'draft'

  useEffect(() => {
    let alive = true
    Promise.all([contractsApi.get(id), contractsApi.originalPdf(id), contractsApi.getSettings()])
      .then(([c, p, s]) => {
        if (!alive) return
        setContract(c.data)
        setFields(c.data.fields || [])
        setPdf(p.data)
        setSettings(s.data)
      })
      .catch(() => {
        toast.error('No se encontró el contrato')
        navigate('/admin/contratos')
      })
    return () => {
      alive = false
    }
  }, [id, navigate])

  // Autoguardado de campos
  useEffect(() => {
    if (!editable || !dirty.current) return
    const t = setTimeout(async () => {
      try {
        await contractsApi.update(id, { fields })
        dirty.current = false
      } catch (err) {
        toast.error(apiError(err, 'No se guardaron los campos'))
      }
    }, 500)
    return () => clearTimeout(t)
  }, [fields, editable, id])

  const changeFields = useCallback((updater) => {
    dirty.current = true
    setFields(updater)
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (!editable || !selected) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && !/input|textarea/i.test(e.target.tagName)) {
        changeFields((fs) => fs.filter((f) => f.id !== selected))
        setSelected(null)
      }
      if (e.key === 'Escape') setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editable, selected, changeFields])

  const placeField = (page, e) => {
    if (!editable || !tool) return
    const rect = e.currentTarget.getBoundingClientRect()
    const def = FIELD_TYPES[tool]
    const x = clamp((e.clientX - rect.left) / rect.width - def.w / 2, 0, 1 - def.w)
    const y = clamp((e.clientY - rect.top) / rect.height - def.h / 2, 0, 1 - def.h)
    const field = { id: newFieldId(), type: tool, page, x, y, w: def.w, h: def.h }
    changeFields((fs) => [...fs, field])
    setSelected(field.id)
    setTool(null)
  }

  const send = async () => {
    setBusy(true)
    try {
      if (dirty.current) {
        await contractsApi.update(id, { fields })
        dirty.current = false
      }
      const { data } = await contractsApi.send(id)
      setContract(data)
      toast.success(contract.status === 'draft' ? `Enviado a ${data.signer_email}` : 'Correo reenviado')
    } catch (err) {
      toast.error(apiError(err, 'No se pudo enviar'))
    } finally {
      setBusy(false)
    }
  }

  const cancel = async () => {
    if (!confirm('¿Cancelar este contrato? El enlace del cliente dejará de funcionar.')) return
    try {
      const { data } = await contractsApi.cancel(id)
      setContract(data)
      toast.success('Contrato cancelado')
    } catch (err) {
      toast.error(apiError(err))
    }
  }

  const remove = async () => {
    if (!confirm('¿Eliminar este contrato y su PDF? No se puede deshacer.')) return
    try {
      await contractsApi.remove(id)
      toast.success('Eliminado')
      navigate('/admin/contratos')
    } catch (err) {
      toast.error(apiError(err))
    }
  }

  const downloadSigned = async () => {
    try {
      const { data } = await contractsApi.signedPdf(id)
      const url = URL.createObjectURL(data)
      const a = document.createElement('a')
      a.href = url
      a.download = `${contract.title} - firmado.pdf`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch {
      toast.error('No se pudo descargar')
    }
  }

  if (!contract) return <div className="skeleton h-96" />

  const st = CONTRACT_STATUS[contract.status] || CONTRACT_STATUS.draft
  const hasClientSig = fields.some((f) => f.type === 'signature')

  return (
    <div>
      <Link to="/admin/contratos" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft size={15} /> Contratos
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-3xl font-semibold">{contract.title}</h1>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${st.className}`}>{st.label}</span>
      </div>
      <p className="mt-1 text-sm text-muted">
        Para {contract.signer_name} · {contract.signer_email}
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className={clsx('min-w-0', tool && 'cursor-crosshair')}>
          {editable && (
            <p className="mb-3 text-xs text-muted">
              {tool
                ? `Haz clic en el documento para colocar: ${FIELD_TYPES[tool].label}`
                : 'Elige un campo a la derecha y haz clic en el documento. Arrastra para moverlo y usa la esquina para cambiar el tamaño.'}
            </p>
          )}
          <PdfPages
            data={pdf}
            renderOverlay={(page) => (
              <div
                className="absolute inset-0"
                onPointerDown={(e) => {
                  if (e.target === e.currentTarget) {
                    if (tool) placeField(page, e)
                    else setSelected(null)
                  }
                }}
              >
                {fields
                  .filter((f) => f.page === page)
                  .map((f) => (
                    <FieldBox
                      key={f.id}
                      field={f}
                      editable={editable}
                      selected={selected === f.id}
                      ownerSignature={settings?.owner_signature}
                      onSelect={() => setSelected(f.id)}
                      onChange={(patch) =>
                        changeFields((fs) => fs.map((x) => (x.id === f.id ? { ...x, ...patch } : x)))
                      }
                      onDelete={() => {
                        changeFields((fs) => fs.filter((x) => x.id !== f.id))
                        setSelected(null)
                      }}
                    />
                  ))}
              </div>
            )}
          />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          {editable && (
            <section className="border border-line bg-white p-4">
              <h2 className="text-sm font-semibold">Campos del cliente</h2>
              <div className="mt-2 grid gap-2">
                {['signature', 'name', 'date'].map((t) => (
                  <ToolButton key={t} type={t} active={tool === t} onClick={() => setTool(tool === t ? null : t)} />
                ))}
              </div>
              <h2 className="mt-4 text-sm font-semibold">Mis campos (ECA)</h2>
              <div className="mt-2 grid gap-2">
                {['owner_signature', 'owner_name', 'owner_date'].map((t) => (
                  <ToolButton key={t} type={t} active={tool === t} onClick={() => setTool(tool === t ? null : t)} />
                ))}
              </div>
              {!settings?.owner_signature && fields.some((f) => f.type === 'owner_signature') && (
                <p className="mt-3 text-xs text-amber-700">
                  Aún no guardas tu firma. Ve a Contratos → Mi firma.
                </p>
              )}
            </section>
          )}

          <section className="space-y-2 border border-line bg-white p-4">
            {editable && (
              <>
                <button
                  type="button"
                  onClick={send}
                  disabled={busy || !hasClientSig}
                  className="inline-flex w-full items-center justify-center gap-2 bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
                >
                  <Send size={16} /> {busy ? 'Enviando…' : 'Enviar a firmar'}
                </button>
                {!hasClientSig && (
                  <p className="text-xs text-muted">Coloca al menos una “Firma del cliente” para poder enviarlo.</p>
                )}
              </>
            )}
            {['sent', 'viewed'].includes(contract.status) && (
              <>
                <button
                  type="button"
                  onClick={send}
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 border border-line py-2.5 text-sm font-medium hover:bg-surface disabled:opacity-50"
                >
                  <Send size={15} /> {busy ? 'Enviando…' : 'Reenviar correo'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    // mismo dominio desde el que se envió el correo
                    navigator.clipboard.writeText(window.location.origin + new URL(contract.sign_url).pathname)
                    toast.success('Enlace copiado. Puedes mandarlo por WhatsApp.')
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 border border-line py-2.5 text-sm font-medium hover:bg-surface"
                >
                  <Copy size={15} /> Copiar enlace de firma
                </button>
              </>
            )}
            {contract.status === 'signed' && (
              <button
                type="button"
                onClick={downloadSigned}
                className="inline-flex w-full items-center justify-center gap-2 bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Download size={16} /> Descargar PDF firmado
              </button>
            )}
            {!['signed', 'cancelled', 'draft'].includes(contract.status) && (
              <button
                type="button"
                onClick={cancel}
                className="inline-flex w-full items-center justify-center gap-2 py-2 text-xs font-medium text-muted hover:text-brand"
              >
                <Ban size={13} /> Cancelar contrato
              </button>
            )}
            {contract.status !== 'signed' && (
              <button
                type="button"
                onClick={remove}
                className="inline-flex w-full items-center justify-center gap-2 py-2 text-xs font-medium text-muted hover:text-brand"
              >
                <Trash2 size={13} /> Eliminar
              </button>
            )}
          </section>

          <section className="border border-line bg-white p-4">
            <h2 className="text-sm font-semibold">Historial</h2>
            <ol className="mt-3 space-y-3">
              {(contract.audit || []).map((a, i) => (
                <li key={i} className="border-l-2 border-line pl-3 text-xs">
                  <p className="font-medium text-ink">{ACTION_LABELS[a.action] || a.action}</p>
                  <p className="text-muted">
                    {fmtDateTime(a.at)}
                    {a.ip ? ` · IP ${a.ip}` : ''}
                  </p>
                  {a.detail && <p className="text-muted">{a.detail}</p>}
                </li>
              ))}
            </ol>
            {contract.signed_sha256 && (
              <p className="mt-4 break-all text-[11px] text-muted">
                Huella SHA-256 del PDF firmado: {contract.signed_sha256}
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}

function ToolButton({ type, active, onClick }) {
  const def = FIELD_TYPES[type]
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'flex items-center gap-2 border px-3 py-2 text-left text-sm transition',
        active ? 'border-brand bg-brand/10 text-brand' : 'border-line hover:bg-surface',
      )}
    >
      <span
        className={clsx('h-3 w-3 rounded-sm', def.who === 'owner' ? 'bg-sky-500' : 'bg-amber-400')}
        aria-hidden
      />
      {def.label}
    </button>
  )
}

function FieldBox({ field, editable, selected, ownerSignature, onSelect, onChange, onDelete }) {
  const def = FIELD_TYPES[field.type]
  const owner = def.who === 'owner'

  const startDrag = (e, mode) => {
    if (!editable) return
    e.stopPropagation()
    e.preventDefault()
    onSelect()
    const pageEl = e.currentTarget.closest('[data-page]')
    const rect = pageEl.getBoundingClientRect()
    const startX = e.clientX
    const startY = e.clientY
    const orig = { ...field }
    const move = (ev) => {
      const dx = (ev.clientX - startX) / rect.width
      const dy = (ev.clientY - startY) / rect.height
      if (mode === 'move') {
        onChange({ x: clamp(orig.x + dx, 0, 1 - orig.w), y: clamp(orig.y + dy, 0, 1 - orig.h) })
      } else {
        onChange({ w: clamp(orig.w + dx, 0.04, 1 - orig.x), h: clamp(orig.h + dy, 0.015, 1 - orig.y) })
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div
      onPointerDown={(e) => startDrag(e, 'move')}
      className={clsx(
        'absolute flex select-none items-center justify-center overflow-visible border text-[11px] font-medium',
        owner ? 'border-sky-500 bg-sky-100/70 text-sky-800' : 'border-amber-500 bg-amber-100/70 text-amber-900',
        editable && 'cursor-move',
        selected && 'ring-2 ring-brand ring-offset-1',
      )}
      style={{
        left: `${field.x * 100}%`,
        top: `${field.y * 100}%`,
        width: `${field.w * 100}%`,
        height: `${field.h * 100}%`,
      }}
    >
      {field.type === 'owner_signature' && ownerSignature ? (
        <img src={ownerSignature} alt="" className="pointer-events-none h-full w-full object-contain" />
      ) : (
        <span className="truncate px-1">{def.short}</span>
      )}
      {editable && selected && (
        <>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onDelete}
            className="absolute -right-2.5 -top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-white shadow"
            aria-label="Quitar campo"
          >
            <X size={12} />
          </button>
          <span
            onPointerDown={(e) => startDrag(e, 'resize')}
            className="absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-se-resize border border-white bg-brand"
          />
        </>
      )}
    </div>
  )
}
