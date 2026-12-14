import { useState, type FormEvent } from 'react'
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
  useSearchParams,
} from 'react-router-dom'
import {
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Search,
  MapPin,
  CalendarDays,
  UserRound,
  ClipboardCheck,
  Lightbulb,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  api,
  client,
  date,
  labels,
  priorities,
  query,
  useData,
  useOptions,
  type Event,
  type Page,
  type Photo,
  type Report,
  type User,
} from './api'
import { Badge, Dialog, State, Upload } from './ui'
import CityMap from './Map'
type Filters = Record<string, string>
export function Toolbar({
  values,
  set,
  history = false,
  analysis = false,
  tasks = false,
}: {
  values: Filters
  set: (f: Filters) => void
  history?: boolean
  analysis?: boolean
  tasks?: boolean
}) {
  const { data } = useOptions()
  const workers = useData<User[]>('/users', analysis)
  function update(k: string, v: string) {
    set({ ...values, [k]: v, page: '1' })
  }
  function select(key: string, label: string, options: Record<string, string> | string[]) {
    return (
      <select
        key={key}
        aria-label={label}
        value={values[key] || ''}
        onChange={(e) => update(key, e.target.value)}
      >
        <option value="">{label}</option>
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={Array.isArray(options) ? v : k}>
            {v}
          </option>
        ))}
      </select>
    )
  }
  return (
    <div className="panel filters">
      {!analysis && (
        <label className="search">
          <Search />
          <input
            aria-label="Ara"
            placeholder="Kayıt ara"
            value={values.q || ''}
            onChange={(e) => update('q', e.target.value)}
          />
        </label>
      )}
      {select('district', 'Tüm ilçeler', data?.districts || [])}
      {select('category', 'Tüm kategoriler', data?.categories || [])}
      {!history &&
        select(
          'status',
          'Tüm durumlar',
          tasks ? Object.fromEntries(Object.entries(labels).slice(3, 7)) : labels,
        )}
      {select('priority', 'Tüm öncelikler', priorities)}
      {analysis
        ? select(
            'worker_id',
            'Saha personeli',
            Object.fromEntries(
              (workers.data || [])
                .filter((w) => w.role === 'field_worker')
                .map((w) => [w.id, w.full_name]),
            ),
          )
        : select('sort', 'Sıralama', {
            newest: 'En yeni',
            oldest: 'En eski',
            priority: 'Yüksek öncelik',
            district: 'İlçe',
          })}
      <label>
        Başlangıç
        <input
          type="date"
          value={values.start || ''}
          onChange={(e) => update('start', e.target.value)}
        />
      </label>
      <label>
        Bitiş
        <input type="date" value={values.end || ''} onChange={(e) => update('end', e.target.value)} />
      </label>
      <button className="textlink" onClick={() => set({})}>
        Filtreleri temizle
      </button>
    </div>
  )
}
export function Rows({ items, tasks = false }: { items: Report[]; tasks?: boolean }) {
  const navigate = useNavigate()
  if (!items.length) return <State empty />
  return (
    <div className="tablebox">
      <table>
        <thead>
          <tr>
            {['No', 'Kategori', 'İlçe', 'Tarih', 'Öncelik', 'Durum', 'Personel', 'İşlem'].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((r) => {
            const link = tasks ? '/panel/tasks/' + r.task?.id : '/panel/reports/' + r.id
            return (
              <tr key={r.id} onClick={() => navigate(link)}>
                <td>
                  #{r.id}
                  {r.is_demo && <small>Demo</small>}
                </td>
                <td>
                  <b>{r.category}</b>
                </td>
                <td>{r.district}</td>
                <td>{date(tasks && r.task ? r.task.assigned_at : r.created_at)}</td>
                <td>
                  <Badge code={r.final_priority || r.suggested_priority} />
                </td>
                <td>
                  <Badge code={r.status} />
                </td>
                <td>{r.task?.worker.full_name || '—'}</td>
                <td>
                  <Link aria-label={'Detay #' + r.id} to={link} onClick={(e) => e.stopPropagation()}>
                    <ChevronRight />
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
export function Records({
  mode = 'reports',
  compact = false,
  extra = {},
}: {
  mode?: 'reports' | 'tasks' | 'history'
  compact?: boolean
  extra?: Filters
}) {
  const user = useOutletContext<User>()
  const worker = user.role === 'field_worker'
  const history = mode === 'history'
  const tasks = mode !== 'reports'
  const [params, write] = useSearchParams()
  const values = compact ? {} : Object.fromEntries(params)
  const path =
    (tasks ? '/tasks' : '/reports') +
    query({
      ...values,
      size: compact ? '5' : worker ? '6' : '10',
      ...extra,
      ...(history ? { status: 'RESOLVED' } : {}),
    })
  const { data, error } = useData<Page>(path)
  return (
    <>
      {!compact && values.pending && (
        <div className="notice">
          Yalnızca açık kayıtlar
          <button
            className="textlink"
            onClick={() => write(query({ ...values, pending: '', page: '1' }))}
          >
            Tümünü göster
          </button>
        </div>
      )}
      {!compact && (
        <Toolbar
          tasks={tasks}
          values={values}
          set={(v) => write(query(v.status ? { ...v, pending: '' } : v), { replace: true })}
          history={history}
        />
      )}
      {!data ? (
        <State error={error} />
      ) : (
        <>
          {worker && data.items.length ? (
            <div className="taskgrid">
              {data.items.map((r) => (
                <article key={r.id} className="panel stack">
                  <div className="row between">
                    <small>
                      #{r.id} {r.is_demo && '· Demo'}
                    </small>
                    <Badge code={r.final_priority || r.suggested_priority} />
                  </div>
                  <h3>{r.category}</h3>
                  <div className="row">
                    <MapPin />
                    {r.district}
                    <Badge code={r.status} />
                  </div>
                  <small className="row">
                    <CalendarDays />
                    {date(r.task!.assigned_at)}
                  </small>
                  <CityMap mode="detail" point={r} />
                  <Link className="btn" to={'/panel/tasks/' + r.task!.id}>
                    {r.status === 'ASSIGNED'
                      ? 'Görevi Aç'
                      : r.status === 'IN_PROGRESS'
                        ? 'Bakıma Devam Et'
                        : 'Görevi Gör'}
                    <ChevronRight />
                  </Link>
                </article>
              ))}
            </div>
          ) : (
            <Rows items={data.items} tasks={tasks} />
          )}
          {!compact && (
            <div className="row between">
              <small>{data.total} kayıt</small>
              <div className="row">
                <button
                  className="btn outline"
                  aria-label="Önceki"
                  disabled={data.page === 1}
                  onClick={() => write(query({ ...values, page: String(data.page - 1) }))}
                >
                  <ChevronLeft />
                </button>
                {data.page} / {Math.max(1, Math.ceil(data.total / data.size))}
                <button
                  aria-label="Sonraki"
                  className="btn outline"
                  disabled={data.page * data.size >= data.total}
                  onClick={() => write(query({ ...values, page: String(data.page + 1) }))}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  )
}
function Gallery({ photos }: { photos: Photo[] }) {
  return (
    <div className="row wrap">
      {photos.map((p) => (
        <a key={p.id} target="_blank" rel="noreferrer" className="thumb" href={'/api/v1/photos/' + p.id}>
          <img alt="Kayıt fotoğrafı" src={'/api/v1/photos/' + p.id} />
        </a>
      ))}
    </div>
  )
}
function Actions({ r }: { r: Report }) {
  const { role } = useOutletContext<User>()
  const supervisor = role === 'supervisor'
  const { data } = useData<User[]>('/users', supervisor && r.status === 'APPROVED')
  const [files, setFiles] = useState<File[]>([])
  const [pending, set] = useState<{ action: string; body: unknown; title: string }>()
  const [busy, wait] = useState(false)
  const [failure, fail] = useState('')
  const action = supervisor
    ? (
        {
          NEW: 'review',
          UNDER_REVIEW: 'approve',
          APPROVED: 'assign',
          PENDING_VERIFICATION: 'verify',
        } as Record<string, string>
      )[r.status]
    : role === 'field_worker'
      ? ({ ASSIGNED: 'start', IN_PROGRESS: 'submit' } as Record<string, string>)[r.status]
      : null
  if (!action) return null
  const title: Record<string, string> = {
    review: 'İncelemeyi Başlat',
    approve: 'Bildirimi Onayla',
    reject: 'Reddet',
    assign: 'Görevi Ata',
    start: 'Göreve Başla',
    submit: 'Kontrole Gönder',
    verify: 'Bakımı Onayla',
    return: 'Düzeltme İste',
  }
  function prepare(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    if (!action) return
    if (action === 'submit' && !files.length) return fail('En az bir bakım fotoğrafı gerekli.')
    files.forEach((f) => form.append('photos', f))
    fail('')
    set({ action, title: title[action], body: action === 'submit' ? form : Object.fromEntries(form) })
  }
  async function send() {
    if (!pending) return
    wait(true)
    try {
      await api(
        (['start', 'submit', 'verify', 'return'].includes(pending.action)
          ? '/tasks/' + r.task?.id
          : '/reports/' + r.id) +
          '/' +
          pending.action,
        pending.body,
      )
      set(undefined)
      toast.success('Kayıt güncellendi.')
      await client.invalidateQueries()
    } catch (e) {
      fail((e as Error).message)
      set(undefined)
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel stack actions">
      <h2>
        <ClipboardCheck />
        İşlemler
      </h2>
      <form className="stack" onSubmit={prepare}>
        {action === 'review' && (
          <label>
            Hasar düzeyi
            <select name="severity" required defaultValue="">
              <option disabled value="">
                Durumu seçin
              </option>
              <option value="minor">Hafif hasar</option>
              <option value="partial">Kısmi hasar</option>
              <option value="blocked">Kullanılamıyor</option>
            </select>
          </label>
        )}
        {action === 'approve' && (
          <label>
            Son öncelik
            <select name="priority" defaultValue={r.suggested_priority}>
              {Object.entries(priorities).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        )}
        {action === 'assign' && (
          <>
            <label>
              Saha personeli
              <select name="worker_id" required defaultValue="">
                <option disabled value="">
                  Personel seçin
                </option>
                {data?.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Talimat (isteğe bağlı)
              <textarea name="instructions" maxLength={1000} />
            </label>
          </>
        )}
        {action === 'submit' && (
          <>
            <label>
              Bakım açıklaması
              <textarea name="description" required minLength={10} maxLength={2000} rows={4} />
            </label>
            <Upload files={files} set={setFiles} multiple />
          </>
        )}
        <button className="btn" disabled={busy}>
          {title[action]}
        </button>
      </form>
      {(action === 'approve' || action === 'verify') && (
        <button
          className="textlink danger"
          onClick={() => {
            const a = action === 'approve' ? 'reject' : 'return'
            set({ action: a, title: title[a], body: {} })
          }}
        >
          {action === 'approve' ? 'Reddet' : 'Düzeltme İste'}
        </button>
      )}
      {failure && <span role="alert">{failure}</span>}
      {pending && (
        <Dialog close={() => set(undefined)} title={pending.title}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            {['reject', 'return'].includes(pending.action) ? (
              <label>
                Gerekçe
                <textarea
                  required
                  minLength={3}
                  maxLength={1000}
                  onChange={(e) => set({ ...pending, body: { reason: e.target.value } })}
                />
              </label>
            ) : (
              <p>#{r.id} numaralı kayıt için işlemi onaylıyor musunuz?</p>
            )}
            <button disabled={busy} className="btn">
              {busy ? 'Kaydediliyor…' : 'Onayla'}
            </button>
          </form>
        </Dialog>
      )}
    </section>
  )
}
export function Details() {
  const { pathname } = useLocation()
  const { id } = useParams()
  const tasks = pathname.includes('tasks')
  const { data: r, error } = useData<Report>((tasks ? '/tasks/' : '/reports/') + id)
  const timeline = useData<Event[]>('/reports/' + r?.id + '/history', !!r)
  const history = useData<{ id: number; approved_by: number; completed_at: string }[]>(
    '/maintenance?report_id=' + r?.id,
    r?.status === 'RESOLVED',
  )
  if (!r) return <State error={error} />
  return (
    <>
      <Link className="textlink" to={tasks ? '/panel/tasks' : '/panel/reports'}>
        <ArrowLeft />
        Listeye dön
      </Link>
      <div className="detail-grid">
        <div className="stack">
          <article className="panel stack">
            <div className="row between">
              <small>
                #{r.id} {r.is_demo && '· Demo'} · {date(r.created_at)}
              </small>
              <Badge code={r.status} />
            </div>
            <h2>{r.category}</h2>
            <p>{r.description}</p>
            <Gallery photos={r.photos} />
            <div className="row">
              <MapPin />
              {r.district}{' '}
              <small>
                {r.latitude.toFixed(5)}, {r.longitude.toFixed(5)}
              </small>
            </div>
            <CityMap mode="detail" point={r} />
          </article>
          {r.task && (
            <article className="panel stack">
              <h2>Bakım görevi #{r.task.id}</h2>
              <div className="row">
                <UserRound />
                {r.task.worker.full_name} · {date(r.task.assigned_at)}
              </div>
              <p>{r.task.instructions}</p>
              {r.task.maintenance_description && (
                <>
                  <h3>Bakım açıklaması</h3>
                  <p>{r.task.maintenance_description}</p>
                  <Gallery photos={r.task.photos} />
                </>
              )}
              {history.data?.map((h) => (
                <div className="notice" key={h.id}>
                  Bakım kaydı #{h.id} · {date(h.completed_at)} · Onaylayan personel #{h.approved_by}
                </div>
              ))}
            </article>
          )}
        </div>
        <div className="stack">
          <section className="panel stack">
            <h2>
              <Lightbulb />
              Öncelik önerisi
            </h2>
            <div className="row">
              <Badge code={r.suggested_priority} />
              {r.priority_score} puan
            </div>
            <p>{r.priority_factors.reasons.join(' · ')}</p>
            {r.final_priority && (
              <div className="row">
                Son öncelik <Badge code={r.final_priority} />
              </div>
            )}
          </section>
          <Actions key={r.status} r={r} />
          <section className="panel stack">
            <h2>Durum geçmişi</h2>
            {timeline.data ? (
              [...timeline.data].reverse().map((event, i) => (
                <div className="event" key={i}>
                  <b>{labels[event.new_status]}</b>
                  <small>{date(event.created_at)}</small>
                  <p>{event.notes}</p>
                </div>
              ))
            ) : (
              <State error={timeline.error} />
            )}
          </section>
        </div>
      </div>
    </>
  )
}
