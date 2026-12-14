import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Camera, Inbox, X, Route, SquareParking, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { labels, priorities, useData, useOptions, type Status, type Priority } from './api'
export function Brand() {
  return (
    <Link className="brand" to="/">
      <img src="/bike.svg" alt="" />
      BİSİKLETİM
    </Link>
  )
}
export function State({ error, empty = false }: { error?: Error | null; empty?: boolean }) {
  return error ? (
    <div role="alert" className="blank">
      {error.message}
      <button className="btn outline" onClick={() => location.reload()}>
        Yeniden dene
      </button>
    </div>
  ) : empty ? (
    <div className="blank">
      <Inbox />
      Kayıt bulunamadı.
    </div>
  ) : (
    <div role="status" aria-label="Yükleniyor" className="skeleton" />
  )
}
export function Badge({ code }: { code: Status | Priority }) {
  return <span className={'badge ' + code}>{{ ...labels, ...priorities }[code]}</span>
}
export const layers = [
  { kind: 'path', name: 'Bisiklet Yolları', Icon: Route },
  { kind: 'parking', name: 'Bisiklet Park Alanları', Icon: SquareParking },
  { kind: 'repair', name: 'Tamir İstasyonları', Icon: Wrench },
] as const
export function Stats() {
  const { data, error } = useData<Record<string, number>>('/infrastructure/summary')
  if (!data) return <State error={error} />
  return (
    <div className="stats panel">
      {layers.map(({ kind, name, Icon }) => (
        <div key={kind}>
          <span className={'symbol ' + kind}>
            <Icon />
          </span>
          <div>
            <strong>
              {kind === 'path' ? (
                <>
                  {data.km.toLocaleString('tr-TR')} <small>km</small>
                </>
              ) : (
                data[kind]
              )}
            </strong>
            <span>{name}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="row between mb-5">
        <h2>{title}</h2>
        <button aria-label="Kapat" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Upload({
  files,
  set,
  multiple = false,
}: {
  files: File[]
  set: (f: File[]) => void
  multiple?: boolean
}) {
  const { data } = useOptions()
  const [urls, update] = useState<string[]>([])
  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f))
    update(urls)
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [files])
  const mb = data?.max_mb || 5
  return (
    <div>
      <label className="upload">
        <Camera />
        Fotoğraf ekle
        <small>
          JPEG, PNG, WebP · En fazla {mb} MB {multiple ? '· 1–5 görsel' : ''}
        </small>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple={multiple}
          className="sr-only"
          onChange={(e) => {
            const next = [...(e.target.files || [])]
            e.target.value = ''
            if (
              next.some(
                (f) =>
                  !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > mb * 1024 ** 2,
              )
            )
              return toast.error('Fotoğraf biçimini ve boyutunu kontrol edin.')
            if (multiple && files.length + next.length > 5)
              return toast.error('En fazla 5 fotoğraf ekleyin.')
            if (next.length) set(multiple ? [...files, ...next] : next)
          }}
        />
      </label>
      <div className="row wrap">
        {urls.map((url, i) => (
          <button
            type="button"
            className="thumb"
            key={url}
            aria-label="Fotoğrafı kaldır"
            onClick={() => set(files.filter((_, j) => j !== i))}
          >
            <img alt="Önizleme" src={url} />
            <X />
          </button>
        ))}
      </div>
    </div>
  )
}
