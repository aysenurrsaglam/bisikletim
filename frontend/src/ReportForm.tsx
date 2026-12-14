import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { api, client, priorities, useData, useOptions, type User, type Report } from './api'
import { State, Upload } from './ui'
import CityMap from './Map'

const schema = z.object({
  category: z.string().min(1, 'Kategori seçin.'),
  district: z.string().min(1, 'İlçe seçin.'),
  description: z.string().trim().min(10, 'En az 10 karakter yazın.').max(2000),
  latitude: z
    .number('Konum seçin.')
    .min(37.7, 'İzmir içinde bir yer seçin.')
    .max(39.5, 'İzmir içinde bir yer seçin.'),
  longitude: z.number('Konum seçin.').min(25.8, 'Boylam geçersiz.').max(28.6, 'Boylam geçersiz.'),
  severity: z.enum(['minor', 'partial', 'blocked'], 'Hasar düzeyini seçin.').optional(),
  priority: z.string().optional(),
  worker_id: z.string().optional(),
  instructions: z.string().trim().max(1000).optional(),
})

export function ReportForm({ supervisor = false }: { supervisor?: boolean }) {
  const navigate = useNavigate()
  const workers = useData<User[]>('/users', supervisor)
  const { data, error } = useOptions()
  const [files, setFiles] = useState<File[]>([])
  const [success, done] = useState(false)
  const {
    register,
    watch,
    setValue,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) })
  const [latitude, longitude, description] = watch(['latitude', 'longitude', 'description'])
  const workerId = watch('worker_id')
  const worker = workers.data?.find((w) => String(w.id) === workerId)
  if (!data) return <State error={error} />
  const message = (field: keyof typeof errors) =>
    errors[field] && <small role="alert">{errors[field]?.message}</small>
  if (success)
    return (
      <div className="container page">
        <div className="panel loginform stack">
          <CheckCircle2 size={44} />
          <h1>Bildiriminiz başarıyla alındı.</h1>
          <p>Duyarlılığınız için teşekkür ederiz.</p>
          <Link className="btn" to="/">
            Ana Sayfa
          </Link>
          <button
            onClick={() => {
              reset()
              setFiles([])
              done(false)
            }}
          >
            Yeni bildirim oluştur
          </button>
        </div>
      </div>
    )
  return (
    <div className={supervisor ? 'supervisor-report' : 'container page citizen'}>
      {supervisor ? (
        <Link className="textlink" to="/panel/reports">
          <ArrowLeft /> Arıza bildirimlerine dön
        </Link>
      ) : (
        <>
          <h1>Arıza Bildir</h1>
          <p>Sorunu tarif et ve haritada işaretle. Hesap oluşturman gerekmez.</p>
        </>
      )}
      <form
        noValidate
        className="form-grid"
        onSubmit={handleSubmit(async (values) => {
          if (!data.districts.includes(values.district))
            return setError('district', { message: 'Listeden geçerli bir ilçe seçin.' })
          if (values.worker_id && !worker)
            return setError('worker_id', { message: 'Etkin bir saha personeli seçin.' })
          const body = new FormData()
          for (const [k, v] of Object.entries(values)) {
            if (v === '' || v === undefined || (k === 'instructions' && !values.worker_id)) continue
            body.append(k, String(v))
          }
          files.forEach((f) => body.append('photo', f))
          try {
            if (supervisor) {
              const report = await api<Report>('/reports/supervisor', body)
              await client.invalidateQueries()
              toast.success(
                report.task
                  ? 'Arıza kaydedildi. Görevi üstlenen personel: ' + report.task.worker.full_name
                  : 'Arıza kaydedildi. Kayıt atama bekliyor.',
              )
              navigate('/panel/reports/' + report.id, { replace: true })
              return
            }
            await api('/reports', body)
            await client.invalidateQueries()
            done(true)
            window.scrollTo(0, 0)
          } catch (err) {
            setError('root', { message: (err as Error).message })
          }
        })}
      >
        <section className="panel stack">
          <h2>
            <span>1</span>Arıza bilgileri
          </h2>
          <label>
            Arıza Kategorisi
            <select {...register('category')}>
              <option value="">Kategori seçin</option>
              {data.categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            {message('category')}
          </label>
          <label>
            İlçe
            <input list="districts" placeholder="İlçe ara veya seç" {...register('district')} />
            <datalist id="districts">
              {data.districts.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
            {message('district')}
          </label>
          <label>
            Açıklama
            <textarea
              {...register('description')}
              maxLength={2000}
              rows={4}
              placeholder="Sorunu ve yakınındaki belirgin bir yeri anlatın."
            />
            <small className="float-right">{description?.length || 0} / 2000</small>
            {message('description')}
          </label>
          <div>
            <b>Fotoğraf</b> <small>(isteğe bağlı)</small>
            <Upload files={files} set={setFiles} />
          </div>
        </section>
        <section className="panel stack">
          <h2>
            <span>2</span>Konum
          </h2>
          <p>Haritaya dokunarak konumu seç veya koordinat gir.</p>
          <CityMap
            mode="picker"
            point={
              latitude >= 37.7 && latitude <= 39.5 && longitude >= 25.8 && longitude <= 28.6
                ? { latitude, longitude }
                : undefined
            }
            set={(p) => {
              setValue('latitude', p.latitude, { shouldValidate: true })
              setValue('longitude', p.longitude, { shouldValidate: true })
            }}
          />
          <div className="two">
            <label>
              Enlem
              <input type="number" step="any" {...register('latitude', { valueAsNumber: true })} />
              {message('latitude')}
            </label>
            <label>
              Boylam
              <input type="number" step="any" {...register('longitude', { valueAsNumber: true })} />
              {message('longitude')}
            </label>
          </div>
          {!supervisor && (
            <>
              {message('root')}
              <button className="btn mt-auto" disabled={isSubmitting}>
                <Send />
                {isSubmitting ? 'Gönderiliyor…' : 'Bildirimi Gönder'}
              </button>
            </>
          )}
        </section>
        {supervisor && (
          <section className="panel stack assignment">
            <h2>
              <span>3</span>Öncelik ve görev atama
            </h2>
            <div className="assignment-fields">
              <label>
                Hasar düzeyi
                <select {...register('severity')} required>
                  <option value="">Durumu seçin</option>
                  <option value="minor">Hafif hasar</option>
                  <option value="partial">Kısmi hasar</option>
                  <option value="blocked">Kullanılamıyor</option>
                </select>
                {message('severity')}
              </label>
              <label>
                Son öncelik
                <select {...register('priority')}>
                  <option value="">Sistem önerisini kullan</option>
                  {Object.entries(priorities).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Saha personeli
                <select {...register('worker_id')} disabled={!workers.data?.length}>
                  <option value="">
                    {workers.isPending ? 'Personel yükleniyor…' : 'Daha sonra ata'}
                  </option>
                  {workers.data?.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.full_name}
                    </option>
                  ))}
                </select>
                {message('worker_id')}
              </label>
              {workers.error && (
                <small role="alert">
                  Personel listesi yüklenemedi.{' '}
                  <button type="button" className="textlink" onClick={() => workers.refetch()}>
                    Yeniden dene
                  </button>
                </small>
              )}
              {workers.data?.length === 0 && <small>Etkin saha personeli bulunamadı.</small>}
            </div>
            {worker && (
              <label>
                Talimat (isteğe bağlı)
                <textarea
                  {...register('instructions')}
                  maxLength={1000}
                  rows={2}
                  placeholder="Saha personeline iletmek istediğiniz notu yazın."
                />
              </label>
            )}
            {message('root')}
            <div className="row between wrap">
              <p>
                {worker
                  ? 'Kayıt onaylanır ve görev seçtiğiniz personele atanır.'
                  : 'Kayıt onaylanır ve Atama Bekleyen listesine eklenir.'}
              </p>
              <button className="btn" disabled={isSubmitting || workers.isPending}>
                <Send />
                {isSubmitting ? 'Kaydediliyor…' : worker ? 'Kaydet ve Ata' : 'Arızayı Kaydet'}
              </button>
            </div>
          </section>
        )}
      </form>
    </div>
  )
}
