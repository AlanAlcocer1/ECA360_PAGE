import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Download, Upload, AlertTriangle } from 'lucide-react'
import { importExportApi } from '../../services/api'

function filenameFromDisposition(header) {
  if (!header) return null
  const match = /filename\*?=(?:UTF-8''|")?([^\";]+)/i.exec(header)
  if (!match) return null
  try {
    return decodeURIComponent(match[1].replace(/"/g, '').trim())
  } catch {
    return match[1].replace(/"/g, '').trim()
  }
}

export default function AdminImportExportPage() {
  const fileRef = useRef(null)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [pendingFile, setPendingFile] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [result, setResult] = useState(null)

  const handleExport = async () => {
    setExporting(true)
    try {
      const res = await importExportApi.export()
      const blob = res.data
      const name =
        filenameFromDisposition(res.headers?.['content-disposition']) ||
        `eca360-export-${new Date().toISOString().slice(0, 10)}.json`
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success('Export descargado')
    } catch {
      toast.error('No se pudo exportar')
    } finally {
      setExporting(false)
    }
  }

  const onFilePicked = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.json')) {
      toast.error('Selecciona un archivo .json')
      return
    }
    setPendingFile(file)
    setConfirmOpen(true)
  }

  const runImport = async () => {
    if (!pendingFile) return
    setConfirmOpen(false)
    setImporting(true)
    setResult(null)
    try {
      const { data } = await importExportApi.import(pendingFile, 'merge')
      setResult(data)
      const errs = data.errors?.length || 0
      if (errs) {
        toast.error(`Importado con ${errs} aviso(s)`)
      } else {
        toast.success('Importación completada')
      }
    } catch (err) {
      const detail = err?.response?.data?.detail
      toast.error(typeof detail === 'string' ? detail : 'No se pudo importar')
    } finally {
      setImporting(false)
      setPendingFile(null)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-ink">Importar / Exportar</h1>
        <p className="mt-1 text-sm text-muted">
          Descarga o restaura la estructura del CMS (eventos, bloques, códigos ingest, media_files,
          comentarios y configuración). La media permanece en R2; el JSON solo guarda URLs y
          relaciones.
        </p>
      </div>

      <section className="border border-line bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3 rounded-none border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <p>
            Asegúrate de que el nuevo servidor use el mismo bucket R2 (mismas URLs públicas). Este
            export no copia archivos binarios.
          </p>
        </div>
      </section>

      <section className="border border-line bg-white p-5 sm:p-6">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Exportar</h2>
        <p className="mt-2 text-sm text-muted">
          Genera un JSON con todo el contenido de la base de datos (sin dump SQL).
        </p>
        <button
          type="button"
          disabled={exporting}
          onClick={handleExport}
          className="mt-4 inline-flex items-center gap-2 bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          <Download size={16} />
          {exporting ? 'Generando…' : 'Descargar JSON'}
        </button>
      </section>

      <section className="border border-line bg-white p-5 sm:p-6">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Importar</h2>
        <p className="mt-2 text-sm text-muted">
          Fusiona por slug (eventos) y por URL (media). Si un evento ya existe, se reemplazan sus
          bloques y comentarios con los del archivo.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={onFilePicked}
        />
        <button
          type="button"
          disabled={importing}
          onClick={() => fileRef.current?.click()}
          className="mt-4 inline-flex items-center gap-2 border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-surface disabled:opacity-60"
        >
          <Upload size={16} />
          {importing ? 'Importando…' : 'Seleccionar JSON'}
        </button>

        {result && (
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Resultado</h3>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">Eventos creados</dt>
                <dd className="font-medium text-ink">{result.created ?? 0}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Eventos actualizados</dt>
                <dd className="font-medium text-ink">{result.updated ?? 0}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Media upsert</dt>
                <dd className="font-medium text-ink">{result.media_upserted ?? 0}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Comentarios</dt>
                <dd className="font-medium text-ink">{result.comments ?? 0}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Site config</dt>
                <dd className="font-medium text-ink">
                  {result.site_config_updated ? 'Actualizada' : 'Sin cambios'}
                </dd>
              </div>
            </dl>
            {result.errors?.length > 0 && (
              <ul className="mt-4 max-h-40 space-y-1 overflow-y-auto border border-line bg-surface p-3 font-mono text-[11px] text-red-700">
                {result.errors.map((line, idx) => (
                  <li key={`${idx}-${line}`}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {confirmOpen && pendingFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
          <div className="w-full max-w-md border border-line bg-white p-5 shadow-lg">
            <h3 className="font-display text-xl font-semibold text-ink">Confirmar importación</h3>
            <p className="mt-2 text-sm text-muted">
              Se importará <span className="font-medium text-ink">{pendingFile.name}</span> en modo
              merge. Los eventos con el mismo slug actualizarán bloques y comentarios.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false)
                  setPendingFile(null)
                }}
                className="border border-line px-4 py-2 text-sm hover:bg-surface"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={runImport}
                className="bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
              >
                Importar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
