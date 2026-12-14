import { useState, useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Map,
  MapPin,
  Menu,
  X,
  UserRound,
  CirclePlus,
  ArrowUpRight,
  ScanEye,
  Camera,
  Handshake,
  ArrowRight,
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
} from 'lucide-react'
import { api, client, type User } from './api'
import { Brand, Stats } from './ui'
import CityMap from './Map'

export function PublicLayout() {
  const [open, toggle] = useState(false)
  const { pathname, hash, key } = useLocation()
  useEffect(() => {
    toggle(false)
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [pathname, hash, key])
  return (
    <>
      <header className="header">
        <div className="container row between">
          <Brand />
          <nav className={open ? 'open' : ''}>
            <NavLink to="/" end>
              Ana Sayfa
            </NavLink>
            <NavLink to="/harita">Altyapı Haritası</NavLink>
            <Link to="/#nasil">Nasıl Çalışır?</Link>
            <Link className="mobile" to="/giris">
              <UserRound />
              Personel Girişi
            </Link>
          </nav>
          <div className="row">
            <Link className="login" to="/giris">
              <UserRound />
              Personel Girişi
            </Link>
            <Link className="btn" to="/bildir">
              <CirclePlus />
              Arıza Bildir
            </Link>
            <button
              className="mobile"
              aria-expanded={open}
              aria-label="Menü"
              onClick={() => toggle(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer>
        <div className="container">
          <div className="row wrap between">
            <Brand />
            <Link to="/harita">Altyapı Haritası</Link>
            <Link to="/bildir">Arıza Bildir</Link>
            <Link to="/giris">Personel Girişi</Link>
          </div>
          <div className="source">
            Veri kaynakları ·{' '}
            <a href="https://acikveri.bizizmir.com/tr/dataset/bisiklet-altyapi-haritasi">
              İzmir Büyükşehir Belediyesi Açık Veri Portalı
            </a>{' '}
            · <a href="https://acikveri.bizizmir.com/tr/license">CC BY 4.0</a> ·{' '}
            <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap katkıcıları</a>
          </div>
          <p>
            BİSİKLETİM, eğitim amacıyla geliştirilmiş bağımsız bir akademik proje olup İzmir Büyükşehir
            Belediyesi’nin resmî hizmeti değildir.
          </p>
        </div>
      </footer>
    </>
  )
}
function Accent({ children }: { children: string }) {
  return (
    <span className="title-accent">
      {children}
      <svg viewBox="0 0 160 14" aria-hidden="true">
        <path fill="#eda476" d="M2 9Q75 -6 155 6Q162 8 154 10Q89 6 4 14Z" />
      </svg>
    </span>
  )
}

export function Home() {
  return (
    <>
      <section className="hero">
        <div className="container">
          <div className="copy">
            <span className="eyebrow">
              <MapPin />
              İzmir, Türkiye
            </span>
            <h1>
              Daha güvenli yollar,
              <br />
              daha yaşanabilir
              <br />
              bir <Accent>İzmir.</Accent>
            </h1>
            <p>
              Bisiklet altyapısındaki sorunları bildir, sürdürülebilir ulaşımın gelişmesine katkıda
              bulun.
            </p>
            <div className="row">
              <Link className="btn" to="/bildir">
                <CirclePlus />
                Arıza Bildir
              </Link>
              <Link className="btn outline" to="/harita">
                <Map />
                Haritayı Keşfet
              </Link>
            </div>
          </div>
        </div>
        <img
          className="art"
          src="/kordon.jpg"
          alt="İzmir Körfezi ve Saat Kulesi önünde bisiklete binen bir kadın"
        />
      </section>
      <div className="container landing">
        <Stats />
        <section>
          <div className="row between section-head">
            <h2>Altyapı Haritası</h2>
            <Link className="textlink" to="/harita">
              Tam haritayı aç <ArrowUpRight />
            </Link>
          </div>
          <CityMap mode="preview" />
        </section>
        <section id="nasil">
          <h2>Nasıl Çalışır?</h2>
          <div className="steps">
            {(
              [
                [
                  ScanEye,
                  'Sorunu fark et',
                  'Bisiklet yolunda, park alanında veya tamir istasyonunda gördüğün sorunu seç.',
                ],
                [
                  Camera,
                  'Konumu ve fotoğrafı paylaş',
                  'Haritada yerini işaretle. Dilersen bir fotoğraf ekle.',
                ],
                [
                  Handshake,
                  'Bakım sürecine katkıda bulun',
                  'Bakım ekibi bildirimi inceler, çalışmayı planlar ve sonucu kontrol eder.',
                ],
              ] as const
            ).map(([Icon, title, text], i) => (
              <article className="panel" key={title}>
                <div className="row between">
                  <Icon />0{i + 1}
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
export function MapPage() {
  return (
    <div className="container page">
      <div className="row between wrap">
        <h1>Altyapı Haritası</h1>
        <Link className="textlink" to="/bildir">
          Arıza Bildir
          <ArrowRight />
        </Link>
      </div>
      <CityMap />
    </div>
  )
}
export function Login() {
  const navigate = useNavigate()
  const [error, fail] = useState('')
  const [busy, set] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  return (
    <div className="container signin-page">
      <div className="signin-card">
        <div className="signin-art">
          <img src="/kordon.jpg" alt="" />
        </div>
        <form
          className="signin-form"
          onSubmit={async (e) => {
            e.preventDefault()
            set(true)
            fail('')
            try {
              const user = await api<User>(
                '/auth/login',
                Object.fromEntries(new FormData(e.currentTarget)),
              )
              client.clear()
              client.setQueryData(['/auth/me'], user)
              navigate('/panel')
            } catch (err) {
              fail((err as Error).message)
            } finally {
              set(false)
            }
          }}
        >
          <div className="signin-intro">
            <h1>Personel Girişi</h1>
            <p>Bakım ve yönetim paneline giriş yapın.</p>
          </div>
          <div>
            <label htmlFor="login-email">E-posta</label>
            <div className="signin-field">
              <Mail aria-hidden="true" />
              <input
                id="login-email"
                type="email"
                required
                name="email"
                autoComplete="username"
                placeholder="E-posta adresiniz"
              />
            </div>
          </div>
          <div>
            <label htmlFor="login-password">Parola</label>
            <div className="signin-field">
              <LockKeyhole aria-hidden="true" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                name="password"
                autoComplete="current-password"
                placeholder="Parolanız"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                aria-controls="login-password"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </div>
          {error && <span role="alert">{error}</span>}
          <button className="btn" disabled={busy}>
            {busy ? 'Giriş yapılıyor…' : 'Giriş Yap'}
            <ArrowRight />
          </button>
          <Link className="textlink" to="/bildir">
            Giriş yapmadan arıza bildir <ArrowUpRight />
          </Link>
        </form>
      </div>
    </div>
  )
}
