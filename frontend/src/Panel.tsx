import { lazy, Suspense, useState, useEffect } from 'react'
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  useLocation,
  useMatch,
  useOutletContext,
  useSearchParams,
  useNavigate,
} from 'react-router-dom'
import {
  BarChart3,
  LayoutDashboard,
  Map,
  ClipboardList,
  Wrench,
  History,
  Users,
  LogOut,
  Menu,
  X,
  ArrowUpRight,
  Clock,
  Inbox,
  CheckCircle2,
  Timer,
  Plus,
  Pencil,
  Trash2,
  AlertCircle,
  ChevronDown,
} from 'lucide-react'

import { toast } from 'sonner'
import {
  api,
  client,
  date,
  labels,
  roles,
  useOptions,
  query,
  useData,
  type Metrics,
  type Page,
  type User,
} from './api'
import { Brand, Dialog, State, Stats } from './ui'
import { Records, Toolbar } from './Records'
import CityMap from './Map'
const links = [
  ['', 'Genel Bakış', LayoutDashboard],
  ['map', 'Altyapı Haritası', Map],
  ['reports', 'Arıza Bildirimleri', ClipboardList],
  ['tasks', 'Görev Yönetimi', Wrench],
  ['history', 'Bakım Geçmişi', History],
  ['users', 'Personel Yönetimi', Users],
  ['analytics', 'Raporlar ve Analizler', BarChart3],
] as const
export function Panel() {
  const { data: user, error, isPending } = useData<User | null>('/auth/me')
  const options = useOptions()
  const [open, set] = useState(false)
  const location = useLocation()
  const creatingReport = useMatch('/panel/reports/new')
  const navigate = useNavigate()
  useEffect(() => {
    set(false)
    window.scrollTo(0, 0)
  }, [location.pathname])
  if (isPending || error) return <State error={error} />
  if (!user) return <Navigate to="/giris" replace />
  const worker = user.role === 'field_worker'
  const allowed = links.filter(([path], i) =>
    worker ? ['', 'tasks', 'history'].includes(path) : user.role === 'admin' || i < 5,
  )
  const [, , key, id] = location.pathname.split('/')
  const selected = allowed.find(([path]) => path === (key || ''))
  if (!selected || (creatingReport && user.role !== 'supervisor'))
    return <Navigate to="/panel" replace />
  const title = (k: string, s: string) =>
    worker && k === 'tasks' ? 'Görevlerim' : worker && k === 'history' ? 'Görev Geçmişi' : s
  async function logout() {
    try {
      await api('/auth/logout', {})
      client.clear()
      navigate('/giris', { replace: true })
    } catch (err) {
      toast.error((err as Error).message)
    }
  }
  return (
    <div className="shell">
      {open && <button className="shade" aria-label="Menüyü kapat" onClick={() => set(false)} />}
      <aside className={open ? 'open' : ''}>
        <div className="row between">
          <Brand />
          <button className="mobile" aria-label="Kapat" onClick={() => set(false)}>
            <X />
          </button>
        </div>
        <small>ÇALIŞMA ALANI</small>
        <nav>
          {allowed.map(([path, label, Icon]) => (
            <NavLink end={!path} to={'/panel' + (path ? '/' + path : '')} key={path}>
              <Icon />
              {title(path, label)}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto stack">
          <small>{roles[user.role]}</small>
          <b>{user.full_name}</b>
          <button className="row" onClick={logout}>
            <LogOut />
            Çıkış Yap
          </button>
        </div>
      </aside>
      <main>
        <header className="topbar row between">
          <div className="row">
            <button className="mobile" aria-label="Menü" onClick={() => set(!open)}>
              <Menu />
            </button>
            <h1>
              {creatingReport
                ? 'Yeni Arıza Kaydı'
                : id
                  ? key === 'tasks'
                    ? 'Görev Detayı'
                    : 'Bildirim Detayı'
                  : title(selected[0], selected[1])}
            </h1>
          </div>
          <div className="row">
            {options.data?.demo && <span className="badge demo">Demo Verileri</span>}
            <details>
              <summary className="row" aria-label="Kullanıcı menüsü">
                <span className="avatar">
                  {user.full_name
                    .split(' ')
                    .map((w) => w[0])
                    .join('')
                    .slice(0, 2)}
                </span>
                <ChevronDown />
              </summary>
              <div className="panel stack">
                <b>{user.full_name}</b>
                {roles[user.role]}
                <button className="row" onClick={logout}>
                  <LogOut />
                  Çıkış Yap
                </button>
              </div>
            </details>
          </div>
        </header>
        <div className="workspace stack">
          {user.role === 'supervisor' && !id && (!key || key === 'reports' || key === 'tasks') && (
            <Link className="btn self-end" to="/panel/reports/new">
              <Plus /> Arıza Kaydı Oluştur
            </Link>
          )}
          <Outlet context={user} />
        </div>
      </main>
    </div>
  )
}
const Chart = lazy(() => import('./Chart'))
function Activity() {
  const { data, error } = useData<Page>('/reports?sort=activity&size=6')
  return (
    <section className="panel stack">
      <h2>Son hareketler</h2>
      {data?.items.length ? (
        data.items.map((r) => (
          <Link key={r.id} to={'/panel/reports/' + r.id}>
            <div>
              #{r.id} · {r.district}
              <small>{date(r.updated_at)}</small>
            </div>
            <span className={'badge ' + r.status}>{labels[r.status]}</span>
          </Link>
        ))
      ) : (
        <State empty={!!data} error={error} />
      )}
    </section>
  )
}
export function Dashboard({ analysis = false }: { analysis?: boolean }) {
  const { role } = useOutletContext<User>()
  const [params, write] = useSearchParams()
  const { data: m, error } = useData<Metrics>('/analytics/overview' + (analysis ? '?' + params : ''))
  const count = (key: string) => m?.status.find((s) => s.name === key)?.value || 0
  const worker = role === 'field_worker',
    admin = role === 'admin'
  const hours = (v: number | null) => (v !== null ? Number(v).toLocaleString('tr-TR') + ' sa' : '—')
  const metrics = worker
    ? [
        ['Atanan Görevler', 'ASSIGNED'],
        ['Devam Eden', 'IN_PROGRESS'],
        ['Kontrol Bekleyen', 'PENDING_VERIFICATION'],
        ['Tamamlanan', 'RESOLVED'],
      ]
    : admin
      ? [
          ['Toplam Bildirim', 'total'],
          ['Bekleyen Bildirim', 'pending'],
          ['Devam Eden Bakım', 'IN_PROGRESS'],
          ['Tamamlanan Bakım', 'RESOLVED'],
          ['Ort. Müdahale Süresi', 'response'],
          ...(analysis
            ? [
                ['İncelenen', 'UNDER_REVIEW'],
                ['Atanan', 'ASSIGNED'],
                ['Kontrol Bekleyen', 'PENDING_VERIFICATION'],
                ['Reddedilen', 'REJECTED'],
                ['Ort. Çözüm Süresi', 'resolution'],
              ]
            : []),
        ]
      : [
          ['Yeni Bildirimler', 'NEW'],
          ['İncelemede', 'UNDER_REVIEW'],
          ['Atama Bekleyen', 'APPROVED'],
          ['Devam Eden', 'IN_PROGRESS'],
          ['Onay Bekleyen', 'PENDING_VERIFICATION'],
        ]
  return (
    <>
      {analysis && <Toolbar analysis values={Object.fromEntries(params)} set={(v) => write(query(v))} />}
      {!m ? (
        <State error={error} />
      ) : (
        <>
          <div className={analysis ? 'metrics analysis' : 'metrics'}>
            {metrics.map(([title, key], i) => {
              const Icon = [Inbox, Clock, Wrench, CheckCircle2, Timer, AlertCircle][i % 6]
              const value =
                key === 'total'
                  ? m.total
                  : key === 'pending'
                    ? m.pending
                    : key === 'response' || key === 'resolution'
                      ? hours(m[key])
                      : count(key)
              const item = (
                <>
                  <Icon />
                  <strong>{value}</strong>
                  <span>{title}</span>
                </>
              )
              return analysis || key === 'response' ? (
                <article key={key}>{item}</article>
              ) : (
                <Link
                  key={key}
                  to={
                    '/panel/' +
                    (worker ? 'tasks' : 'reports') +
                    (key === 'total' ? '' : key === 'pending' ? '?pending=true' : '?status=' + key)
                  }
                >
                  {item}
                </Link>
              )
            })}
          </div>
          {worker ? (
            <>
              <div className="row between">
                <h2>Aktif görevlerim</h2>
                <Link className="textlink" to="/panel/tasks">
                  Tümü
                  <ArrowUpRight />
                </Link>
              </div>
              <Records mode="tasks" compact extra={{ pending: 'true' }} />
            </>
          ) : (
            <>
              {admin && (
                <Suspense fallback={<State />}>
                  <div className="charts">
                    <Chart title="Zaman İçinde Bildirim Sayısı" type="line" rows={m.trends} />
                    <Chart title="Bildirim Durumları" type="pie" rows={m.status} />
                  </div>
                </Suspense>
              )}
              {!analysis && (
                <>
                  <div className="row between">
                    <h2>Öncelikli bildirimler</h2>
                    <Link className="textlink" to="/panel/reports?priority=HIGH&pending=true">
                      Tümü
                      <ArrowUpRight />
                    </Link>
                  </div>
                  <Records compact extra={{ priority: 'HIGH', pending: 'true' }} />
                </>
              )}
              {!admin && (
                <div className="activity">
                  <Activity />
                  <section className="panel stack">
                    <h2>Personel iş yükü</h2>
                    {m.personnel.map((d) => (
                      <div className="row between" key={d.name}>
                        <b>{d.name}</b>
                        <span>
                          {d.active} aktif · {d.value} tamamlandı
                        </span>
                      </div>
                    ))}
                  </section>
                </div>
              )}
              {!analysis && (
                <>
                  <h2>Son bildirimler</h2>
                  <Records compact />
                </>
              )}
              {admin && (
                <>
                  <Suspense fallback={<State />}>
                    <div className="charts">
                      <Chart title="İlçelere Göre Arıza Dağılımı" rows={m.district} />
                      <Chart title="Arıza Türlerine Göre Dağılım" rows={m.category} type="pie" />
                      <Chart title="Personel Performansı · Tamamlanan" rows={m.personnel} />
                      <Chart title="Öncelik Dağılımı" rows={m.priority} type="pie" />
                    </div>
                  </Suspense>
                  <h2>Bildirimlerin coğrafi dağılımı</h2>
                  {m.locations.length ? (
                    <CityMap mode="analytics" locations={m.locations} />
                  ) : (
                    <State empty />
                  )}
                  {!analysis && <Stats />}
                </>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}
export function Personnel() {
  const currentUser = useOutletContext<User>()
  const { data, error } = useData<User[]>('/users')
  const { data: options } = useOptions()
  const [editing, edit] = useState<Partial<User>>()
  const [deleting, setDeleting] = useState<User>()
  const [failure, fail] = useState('')
  const [busy, wait] = useState(false)
  const open = (u: Partial<User>) => {
    edit(u)
    fail('')
  }
  async function removeEmployee() {
    if (!deleting || busy) return
    wait(true)
    fail('')
    try {
      await api<void>('/users/' + deleting.id, undefined, 'DELETE')
      setDeleting(undefined)
      toast.success(deleting.full_name + ' personel listesinden silindi.')
      await client.invalidateQueries()
    } catch (err) {
      fail((err as Error).message)
    } finally {
      wait(false)
    }
  }
  if (!data) return <State error={error} />
  return (
    <>
      <div className="row between">
        <b>{data.length} personel</b>
        <button className="btn" onClick={() => open({})}>
          <Plus />
          Personel Ekle
        </button>
      </div>
      <div className="taskgrid">
        {data.map((u) => (
          <article key={u.id} className="panel stack">
            <div className="row between">
              <h3>{u.full_name}</h3>
              <div className="personnel-actions">
                <button
                  aria-label={u.full_name + ' düzenle'}
                  title="Personeli düzenle"
                  onClick={() => open(u)}
                >
                  <Pencil />
                </button>
                <button
                  className="danger"
                  aria-label={u.full_name + ' sil'}
                  title={u.id === currentUser.id ? 'Kendi hesabınızı silemezsiniz.' : 'Personeli sil'}
                  disabled={u.id === currentUser.id}
                  onClick={() => {
                    fail('')
                    setDeleting(u)
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
            <p>{u.email}</p>
            <div className="row between">
              {roles[u.role]}
              <span className={'badge ' + (u.is_active ? 'RESOLVED' : 'REJECTED')}>
                {u.is_active ? 'Etkin' : 'Pasif'}
              </span>
            </div>
          </article>
        ))}
      </div>
      {deleting && (
        <Dialog
          title="Personeli silmek istiyor musunuz?"
          close={() => {
            if (!busy) setDeleting(undefined)
          }}
        >
          <div className="stack delete-personnel">
            <div>
              <b>{deleting.full_name}</b>
              <p>{deleting.email}</p>
            </div>
            <p>
              Bu hesap silinecek ve tüm oturumları kapatılacak. Personelin adı geçmiş görev ve bakım
              kayıtlarında kalacak. Bu işlem geri alınamaz.
            </p>
            {failure && <span role="alert">{failure}</span>}
            <div className="row wrap justify-end">
              <button className="btn outline" disabled={busy} onClick={() => setDeleting(undefined)}>
                Vazgeç
              </button>
              <button className="btn delete-confirm" disabled={busy} onClick={removeEmployee}>
                <Trash2 />
                {busy ? 'Siliniyor…' : 'Personeli Sil'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
      {editing && (
        <Dialog title={editing.id ? 'Personeli Düzenle' : 'Personel Ekle'} close={() => edit(undefined)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              wait(true)
              const values = Object.fromEntries(new FormData(e.currentTarget))
              try {
                await api(
                  '/users' + (editing.id ? '/' + editing.id : ''),
                  {
                    ...values,
                    is_active: !!values.is_active,
                    district: values.district || null,
                    password: values.password || null,
                  },
                  editing.id ? 'PATCH' : 'POST',
                )
                edit(undefined)
                toast.success('Personel kaydedildi.')
                await client.invalidateQueries()
              } catch (err) {
                fail((err as Error).message)
              } finally {
                wait(false)
              }
            }}
          >
            <label>
              Ad soyad
              <input required name="full_name" defaultValue={editing.full_name} minLength={2} />
            </label>
            <label>
              E-posta
              <input type="email" required name="email" defaultValue={editing.email} />
            </label>
            <label>
              Parola {editing.id ? '(değiştirmek için)' : ''}
              <input
                type="password"
                autoComplete="new-password"
                placeholder="En az 10 karakter"
                required={!editing.id}
                name="password"
                minLength={10}
              />
            </label>
            <label>
              Rol
              <select name="role" defaultValue={editing.role || 'field_worker'}>
                {Object.entries(roles).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              İlçe
              <select name="district" defaultValue={editing.district || ''}>
                <option value="">Belirtilmedi</option>
                {options?.districts.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
            <label className="row">
              <input type="checkbox" name="is_active" defaultChecked={editing.is_active ?? true} />
              Etkin
            </label>
            {failure && <span role="alert">{failure}</span>}
            <button className="btn" disabled={busy}>
              Kaydet
            </button>
          </form>
        </Dialog>
      )}
    </>
  )
}
