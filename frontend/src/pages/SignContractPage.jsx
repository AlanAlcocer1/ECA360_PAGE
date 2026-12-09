import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CheckCircle2, Download, FileSignature, PenLine, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { contractsApi } from '../services/api'
import { apiError, fmtDateTime } from '../lib/contracts'
import PdfPages from '../components/contracts/PdfPages'
import SignaturePad from '../components/contracts/SignaturePad'

export default function SignContractPage() {
  const { token } = useParams()
  const [info, setInfo] = useState(null)
  const [pdf, setPdf] = useState(null)
  const [error, setError] = useState('')
  const [signature, setSignature] = useState(null)
  const [padOpen, setPadOpen] = useState(false)
  const [typedName, setTypedName] = useState('')
  const [accept, setAccept] = useState(false)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const firstSigRef = useRef(null)

  useEffect(() => {
    document.title = 'Firmar documento · ECA360'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  useEffect(() => {
    let alive = true
    contractsApi
      .publicGet(token)
      .then(async ({ data }) => {
        if (!alive) return
        setInfo(data)
        setTypedName(data.signer_name || '')
        if (data.status === 'signed') setDone(true)
        if (data.status !== 'cancelled' && data.status !== 'signed') {
          const { data: bytes } = await contractsApi.publicPdf(token)
          if (alive) setPdf(bytes)
        }
      })
      .catch((err) => alive && setError(apiError(err, 'Este enlace no es válido')))
    return () => {
      alive = false
    }
  }, [token])

  const submit = async () => {
    if (!signature) {
      firstSigRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return toast.error('Primero dibuja tu firma')
    }
    if (typedName.trim().length < 2) return toast.error('Escribe tu nombre completo')
    if (!accept) return toast.error('Marca la casilla para aceptar')
    setSending(true)
    try {
      await contractsApi.publicSign(token, { signature, typed_name: typedName.trim(), accept })
      setDone(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      toast.error(apiError(err, 'No se pudo firmar. Intenta de nuevo.'))
    } finally {
      setSending(false)
    }
  }

  const header = (
    <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
        <p className="font-display text-2xl font-semibold">
          ECA<span className="text-brand">360</span>
        </p>
        {info && <p className="truncate pl-4 text-xs text-muted">{info.owner_name}</p>}
      </div>
    </header>
  )

  if (error) {
    return (
      <div className="min-h-screen bg-surface">
        {header}
        <Centered icon={<FileSignature size={40} className="text-zinc-300" />} title="Enlace no disponible">
          {error}
        </Centered>
      </div>
    )
  }

  if (!info) {
    return (
      <div className="min-h-screen bg-surface">
        {header}
        <div className="mx-auto max-w-4xl p-4">
          <div className="skeleton h-[70vh]" />
        </div>
      </div>
    )
  }

  if (info.status === 'cancelled') {
    return (
      <div className="min-h-screen bg-surface">
        {header}
        <Centered icon={<X size={40} className="text-zinc-300" />} title="Este documento fue cancelado">
          Si crees que es un error, contacta a {info.owner_name}.
        </Centered>
      </div>
    )
  }

  if (done) {
    return (
      <div className="min-h-screen bg-surface">
        {header}
        <Centered icon={<CheckCircle2 size={48} className="text-emerald-600" />} title="¡Documento firmado!">
          <p>
            Gracias, {info.signer_name}. Te enviamos una copia de <b>{info.title}</b> a tu correo.
          </p>
          {info.signed_at && <p className="mt-1 text-xs">Firmado el {fmtDateTime(info.signed_at)}</p>}
          <a
            href={contractsApi.publicPdfUrl(token)}
            className="mt-6 inline-flex items-center gap-2 bg-ink px-5 py-3 text-sm font-semibold text-white hover:bg-black"
          >
            <Download size={16} /> Descargar PDF firmado
          </a>
        </Centered>
      </div>
    )
  }

  const sigFields = info.fields.filter((f) => f.type === 'signature')
  const firstSig = sigFields.reduce(
    (a, f) => (!a || f.page < a.page || (f.page === a.page && f.y < a.y) ? f : a),
    null,
  )

  return (
    <div className="min-h-screen bg-surface pb-72 sm:pb-56">
      {header}
      <div className="mx-auto max-w-4xl px-3 pt-5 sm:px-4">
        <h1 className="font-display text-2xl font-semibold sm:text-3xl">{info.title}</h1>
        <p className="mt-1 text-sm text-muted">
          {info.owner_name} te pide revisar y firmar este documento.
        </p>
        {info.message && (
          <p className="mt-3 whitespace-pre-wrap border-l-4 border-brand bg-white p-3 text-sm">{info.message}</p>
        )}
        <p className="mt-4 text-xs text-muted">
          Lee el documento completo. Toca los recuadros amarillos “Firmar aquí” para firmar.
        </p>

        <div className="mt-4">
          <PdfPages
            data={pdf}
            renderOverlay={(page) =>
              info.fields
                .filter((f) => f.page === page)
                .map((f) => (
                  <SignerField
                    key={f.id}
                    field={f}
                    info={info}
                    signature={signature}
                    typedName={typedName}
                    refEl={firstSig?.id === f.id ? firstSigRef : null}
                    onSign={() => setPadOpen(true)}
                  />
                ))
            }
          />
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white shadow-[0_-8px_24px_rgba(0,0,0,0.06)]">
        <div className="mx-auto max-w-4xl space-y-3 px-4 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block flex-1 text-sm">
              <span className="mb-1 block font-medium">Tu nombre completo</span>
              <input
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                className="w-full border border-line px-3 py-2.5 text-sm outline-none focus:border-brand"
              />
            </label>
            <button
              type="button"
              onClick={() => setPadOpen(true)}
              className="inline-flex items-center justify-center gap-2 border border-line px-4 py-2.5 text-sm font-medium hover:bg-surface"
            >
              {signature ? (
                <img src={signature} alt="Tu firma" className="h-6 max-w-[120px] object-contain" />
              ) : (
                <PenLine size={16} />
              )}
              {signature ? 'Cambiar firma' : 'Dibujar firma'}
            </button>
          </div>
          <label className="flex items-start gap-2 text-xs text-ink/80">
            <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#C1121F]" />
            <span>
              Leí el documento y acepto firmarlo electrónicamente. Entiendo que mi firma electrónica tiene la misma
              validez que mi firma autógrafa.
            </span>
          </label>
          <button
            type="button"
            onClick={submit}
            disabled={sending}
            className="w-full bg-brand py-3.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {sending ? 'Firmando…' : 'Firmar documento'}
          </button>
        </div>
      </div>

      {padOpen && (
        <SignatureModal
          onClose={() => setPadOpen(false)}
          onDone={(img) => {
            setSignature(img)
            setPadOpen(false)
          }}
        />
      )}
    </div>
  )
}

function Centered({ icon, title, children }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
      {icon}
      <h1 className="mt-4 font-display text-3xl font-semibold">{title}</h1>
      <div className="mt-2 text-sm text-muted">{children}</div>
    </div>
  )
}

function SignerField({ field, info, signature, typedName, refEl, onSign }) {
  const style = {
    left: `${field.x * 100}%`,
    top: `${field.y * 100}%`,
    width: `${field.w * 100}%`,
    height: `${field.h * 100}%`,
  }
  const text = 'absolute flex items-center overflow-hidden whitespace-nowrap px-0.5 text-[clamp(8px,1.6vw,13px)] text-ink'

  switch (field.type) {
    case 'signature':
      return (
        <button
          ref={refEl}
          type="button"
          onClick={onSign}
          style={style}
          className={`absolute flex items-center justify-center border-2 ${
            signature ? 'border-transparent bg-transparent' : 'animate-pulse border-amber-500 bg-amber-200/80'
          }`}
        >
          {signature ? (
            <img src={signature} alt="Tu firma" className="h-full w-full object-contain" />
          ) : (
            <span className="text-[clamp(9px,1.8vw,13px)] font-semibold text-amber-900">Firmar aquí</span>
          )}
        </button>
      )
    case 'name':
      return (
        <div style={style} className={`${text} bg-amber-50/70`}>
          {typedName}
        </div>
      )
    case 'date':
      return (
        <div style={style} className={`${text} bg-amber-50/70`}>
          {info.today}
        </div>
      )
    case 'owner_signature':
      return info.owner_signature ? (
        <div style={style} className="absolute">
          <img src={info.owner_signature} alt="" className="h-full w-full object-contain" />
        </div>
      ) : null
    case 'owner_name':
      return (
        <div style={style} className={text}>
          {info.owner_name}
        </div>
      )
    case 'owner_date':
      return (
        <div style={style} className={text}>
          {info.today}
        </div>
      )
    default:
      return null
  }
}

function SignatureModal({ onClose, onDone }) {
  const [img, setImg] = useState(null)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
      <div className="w-full max-w-lg bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold">Dibuja tu firma</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="text-muted">
            <X size={22} />
          </button>
        </div>
        <SignaturePad onChange={setImg} height={210} />
        <button
          type="button"
          disabled={!img}
          onClick={() => onDone(img)}
          className="mt-4 w-full bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          Usar esta firma
        </button>
      </div>
    </div>
  )
}
