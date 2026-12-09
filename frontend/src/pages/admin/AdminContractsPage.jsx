import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FilePlus2, FileSignature, PenLine, Upload, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { contractsApi } from '../../services/api'
import { CONTRACT_STATUS, apiError, fmtDateTime } from '../../lib/contracts'
import SignaturePad from '../../components/contracts/SignaturePad'

const inputCls = 'w-full border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand'

export default function AdminContractsPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [showNew, setShowNew] = useState(false)
  const [showSignature, setShowSignature] = useState(false)
  const [settings, setSettings] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const [{ data }, { data: s }] = await Promise.all([contractsApi.list(), contractsApi.getSettings()])
      setItems(data)
      setSettings(s)
    } catch {
      toast.error('Error al cargar contratos')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const visible = items.filter((c) => {
    if (filter === 'all') return true
    if (filter === 'pending') return ['sent', 'viewed'].includes(c.status)
    return c.status === filter
  })

  const counts = {
    pending: items.filter((c) => ['sent', 'viewed'].includes(c.status)).length,
    signed: items.filter((c) => c.status === 'signed').length,
    draft: items.filter((c) => c.status === 'draft').length,
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold">Contratos</h1>
          <p className="mt-1 text-sm text-muted">Sube un PDF, marca dónde firman y envíalo por correo.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowSignature(true)}
            className="inline-flex items-center gap-2 border border-line bg-white px-4 py-2.5 text-sm font-medium hover:bg-surface"
          >
            <PenLine size={16} /> Mi firma
          </button>
          <button
            type="button"
            onClick={() => setShowNew(true)}
            className="inline-flex items-center gap-2 bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            <FilePlus2 size={16} /> Nuevo contrato
          </button>
        </div>
      </div>

      {settings && (!settings.owner_signature || !settings.notify_email || !settings.email_configured) && (
        <div className="mt-6 border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">Antes de enviar tu primer contrato:</p>
          <ul className="mt-1 list-disc pl-5">
            {!settings.owner_signature && <li>Guarda tu firma en <b>Mi firma</b>.</li>}
            {!settings.notify_email && <li>Define en <b>Mi firma</b> el correo donde quieres recibir los contratos firmados.</li>}
            {!settings.email_configured && <li>Falta configurar <code>RESEND_API_KEY</code> en el servidor (los correos no saldrán).</li>}
          </ul>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {[
          ['all', `Todos (${items.length})`],
          ['pending', `Por firmar (${counts.pending})`],
          ['signed', `Firmados (${counts.signed})`],
          ['draft', `Borradores (${counts.draft})`],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ${
              filter === key ? 'bg-ink text-white' : 'bg-white text-muted ring-1 ring-line'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 overflow-x-auto border border-line bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line bg-surface text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3">Contrato</th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Última actividad</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={4} className="p-4">
                  <div className="skeleton h-10" />
                </td>
              </tr>
            )}
            {!loading && visible.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-muted">
                  <FileSignature className="mx-auto mb-2 text-zinc-300" size={32} />
                  No hay contratos aquí todavía.
                </td>
              </tr>
            )}
            {visible.map((c) => {
              const st = CONTRACT_STATUS[c.status] || CONTRACT_STATUS.draft
              const last = c.signed_at || c.viewed_at || c.sent_at || c.created_at
              return (
                <tr key={c.id} className="border-b border-line last:border-0 hover:bg-surface/60">
                  <td className="px-4 py-3">
                    <Link to={`/admin/contratos/${c.id}`} className="font-medium hover:text-brand">
                      {c.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <p>{c.signer_name}</p>
                    <p className="text-xs text-muted">{c.signer_email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${st.className}`}>{st.label}</span>
                  </td>
                  <td className="px-4 py-3 text-muted">{fmtDateTime(last)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {showNew && <NewContractModal onClose={() => setShowNew(false)} />}
      {showSignature && settings && (
        <MySignatureModal
          settings={settings}
          onClose={() => setShowSignature(false)}
          onSaved={(s) => {
            setSettings(s)
            setShowSignature(false)
          }}
        />
      )}
    </div>
  )
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
      <div className="w-full max-w-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="text-muted hover:text-ink" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

function NewContractModal({ onClose }) {
  const navigate = useNavigate()
  const fileRef = useRef(null)
  const [file, setFile] = useState(null)
  const [form, setForm] = useState({ title: '', signer_name: '', signer_email: '', message: '' })
  const [saving, setSaving] = useState(false)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const pick = (f) => {
    if (!f) return
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) {
      toast.error('El archivo debe ser PDF')
      return
    }
    setFile(f)
    if (!form.title) setForm((prev) => ({ ...prev, title: f.name.replace(/\.pdf$/i, '') }))
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!file) return toast.error('Sube el PDF del contrato')
    setSaving(true)
    try {
      const { data } = await contractsApi.create({ file, ...form })
      toast.success('Contrato creado. Ahora marca dónde se firma.')
      navigate(`/admin/contratos/${data.id}`)
    } catch (err) {
      toast.error(apiError(err, 'No se pudo crear el contrato'))
      setSaving(false)
    }
  }

  return (
    <Modal title="Nuevo contrato" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            pick(e.dataTransfer.files?.[0])
          }}
          className="flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed border-line px-4 py-8 text-center hover:border-brand"
        >
          <Upload className="text-muted" />
          {file ? (
            <p className="text-sm font-medium">{file.name}</p>
          ) : (
            <p className="text-sm text-muted">Arrastra el PDF aquí o haz clic para elegirlo</p>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Título del contrato</span>
          <input required value={form.title} onChange={set('title')} className={inputCls} placeholder="Contrato Boda Ana y Luis" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Nombre del cliente</span>
            <input required value={form.signer_name} onChange={set('signer_name')} className={inputCls} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Correo del cliente</span>
            <input required type="email" value={form.signer_email} onChange={set('signer_email')} className={inputCls} />
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Mensaje (opcional)</span>
          <textarea
            rows={3}
            value={form.message}
            onChange={set('message')}
            className={inputCls}
            placeholder="Hola, te comparto el contrato de tu evento…"
          />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="w-full bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {saving ? 'Subiendo…' : 'Continuar: marcar firmas'}
        </button>
      </form>
    </Modal>
  )
}

function MySignatureModal({ settings, onClose, onSaved }) {
  const [ownerName, setOwnerName] = useState(settings.owner_name || '')
  const [notifyEmail, setNotifyEmail] = useState(settings.notify_email || '')
  const [drawn, setDrawn] = useState(null)
  const [redraw, setRedraw] = useState(!settings.owner_signature)
  const [saving, setSaving] = useState(false)

  const save = async () => {
    if (redraw && !drawn && !settings.owner_signature) return toast.error('Dibuja tu firma')
    setSaving(true)
    try {
      const payload = { owner_name: ownerName, notify_email: notifyEmail || null }
      if (redraw && drawn) payload.owner_signature = drawn
      const { data } = await contractsApi.updateSettings(payload)
      toast.success('Guardado')
      onSaved(data)
    } catch (err) {
      toast.error(apiError(err, 'No se pudo guardar'))
      setSaving(false)
    }
  }

  return (
    <Modal title="Mi firma" onClose={onClose}>
      <div className="space-y-4">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Nombre que aparece en los contratos</span>
          <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={inputCls} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Correo donde recibo los contratos firmados</span>
          <input
            type="email"
            value={notifyEmail}
            onChange={(e) => setNotifyEmail(e.target.value)}
            className={inputCls}
            placeholder="contacto@eca360.com.mx"
          />
        </label>
        <div className="text-sm">
          <span className="mb-1 block font-medium">Firma</span>
          {!redraw && settings.owner_signature ? (
            <div>
              <div className="flex h-32 items-center justify-center border border-line bg-white">
                <img src={settings.owner_signature} alt="Mi firma" className="max-h-28 max-w-full" />
              </div>
              <button type="button" onClick={() => setRedraw(true)} className="mt-2 text-xs font-medium text-brand">
                Cambiar firma
              </button>
            </div>
          ) : (
            <SignaturePad onChange={setDrawn} height={170} />
          )}
        </div>
        <p className="text-xs text-muted">
          Tu firma se coloca sola en los contratos donde pongas el campo “Mi firma”.
        </p>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="w-full bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </Modal>
  )
}
