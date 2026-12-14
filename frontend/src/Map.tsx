import { useEffect, useMemo, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Marker,
  Popup,
  useMapEvents,
  useMap,
  CircleMarker,
} from 'react-leaflet'
import L from 'leaflet'
import type { FeatureCollection, Geometry } from 'geojson'
import { Link } from 'react-router-dom'
import { LocateFixed, MapPin, Search } from 'lucide-react'
import { renderToStaticMarkup } from 'react-dom/server'
import { labels, priorities, useData, type Point, type Location } from './api'
import { layers, State } from './ui'
import 'leaflet/dist/leaflet.css'

type Props = {
  kind: string
  district: string | null
  name: string
  details: Record<string, string>
  source: string
  length: number | null
}
type Collection = FeatureCollection<Geometry, Props>
const icon = (kind: string) => {
  const Icon = layers.find((l) => l.kind === kind)?.Icon || MapPin
  return L.divIcon({
    className: 'pin ' + kind,
    html: renderToStaticMarkup(<Icon size={17} />),
    iconSize: [30, 30],
  })
}
const center: L.LatLngTuple = [38.42, 27.14]
const coords = (p: Point): L.LatLngTuple => [p.latitude, p.longitude]
function Picker({ set, point }: { set?: (p: Point) => void; point?: Point }) {
  const map = useMapEvents({
    click(e) {
      set?.({ latitude: +e.latlng.lat.toFixed(6), longitude: +e.latlng.lng.toFixed(6) })
    },
  })
  useEffect(() => {
    if (point && !map.getBounds().contains(coords(point))) map.panTo(coords(point))
  }, [point, map])
  return point ? <Marker position={coords(point)} icon={icon('selected')} title="Seçilen konum" /> : null
}
function Fit({ collection, active }: { collection: Collection; active: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (active && collection.features.length)
      map.fitBounds(L.geoJSON(collection).getBounds(), { padding: [26, 26], maxZoom: 16 })
    else if (!active) map.setView(center, 12)
  }, [active, collection, map])
  return null
}
export default function CityMap({
  mode = 'full',
  point,
  set,
  locations,
}: {
  mode?: 'full' | 'preview' | 'picker' | 'detail' | 'analytics'
  point?: Point
  set?: (p: Point) => void
  locations?: Location[]
}) {
  const inventory = mode === 'full' || mode === 'preview'
  const { data, error } = useData<Collection>('/infrastructure/geojson', inventory || mode === 'picker')
  const [hidden, hide] = useState<string[]>([])
  const [q, search] = useState('')
  const [district, filter] = useState('')
  const [failed, fail] = useState(false)
  const collection = useMemo<Collection>(
    () => ({
      type: 'FeatureCollection',
      features: (data?.features || []).filter(
        ({ properties: p }) =>
          !hidden.includes(p.kind) &&
          (!district || district === p.district) &&
          [p.name, p.district, p.details.yoltipi]
            .join(' ')
            .toLocaleLowerCase('tr')
            .includes(q.trim().toLocaleLowerCase('tr')),
      ),
    }),
    [data, hidden, q, district],
  )
  const districts = Array.from(
    new Set(data?.features.map((f) => f.properties.district).filter(Boolean)),
  ).sort()
  return (
    <div className={'mapbox ' + mode}>
      {mode === 'full' && (
        <div className="toolbar">
          <label className="search">
            <Search />
            <input
              aria-label="Altyapı ara"
              placeholder="Yol, ilçe veya tesis ara"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select aria-label="İlçe" value={district} onChange={(e) => filter(e.target.value)}>
            <option value="">Tüm ilçeler</option>
            {districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <span>{collection.features.length} kayıt</span>
          <button
            className="btn outline"
            onClick={() => {
              filter('')
              search('')
              hide([])
            }}
          >
            <LocateFixed />
            Sıfırla
          </button>
        </div>
      )}
      {inventory && (
        <div className="legend">
          {layers.map(({ kind, Icon, name }) => (
            <button
              type="button"
              key={kind}
              className={kind}
              aria-pressed={!hidden.includes(kind)}
              onClick={() =>
                hide(hidden.includes(kind) ? hidden.filter((h) => h !== kind) : [...hidden, kind])
              }
            >
              <Icon />
              {name}
            </button>
          ))}
        </div>
      )}
      {error && <State error={error} />}
      <MapContainer
        center={point ? coords(point) : center}
        zoom={point ? 15 : 12}
        scrollWheelZoom={mode === 'full'}
        attributionControl
        className="map"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları'
          eventHandlers={{ tileerror: () => fail(true), tileload: () => fail(false) }}
        />
        {data && (
          <GeoJSON
            key={JSON.stringify([hidden, q, district])}
            data={collection}
            interactive={inventory}
            style={(f) => ({ color: f?.properties.kind === 'path' ? '#29865d' : '#675797', weight: 4 })}
            pointToLayer={(f, p) =>
              L.marker(p, {
                icon: icon(f.properties.kind),
                interactive: inventory,
                title: f.properties.name,
              })
            }
            onEachFeature={(f, layer) => {
              const p: Props = f.properties
              const content = document.createElement('div')
              content.textContent = [
                p.name,
                p.district,
                p.details.yoltipi,
                p.length ? Math.round(p.length) + ' m' : '',
                p.details.capacity ? 'Kapasite ' + p.details.capacity : '',
                p.source.includes('bbbike')
                  ? '© OpenStreetMap'
                  : p.source.includes('bizizmir')
                    ? 'İzBB Açık Veri'
                    : p.source,
              ]
                .filter(Boolean)
                .join(' · ')
              if (inventory) layer.bindPopup(content)
            }}
          />
        )}
        {mode === 'full' && <Fit collection={collection} active={!!(q || district || hidden.length)} />}
        <Picker point={point} set={set} />
        {locations?.map((p) => (
          <CircleMarker
            key={p.id}
            center={coords(p)}
            radius={8}
            pathOptions={{
              fillColor: p.priority === 'HIGH' ? '#ab4035' : '#315c4c',
              fillOpacity: 0.9,
              color: 'white',
              weight: 2,
            }}
          >
            <Popup>
              <Link to={'/panel/reports/' + p.id}>
                #{p.id} · {labels[p.status]} · {priorities[p.priority]}
              </Link>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      {failed && (
        <small role="status">Harita altlığı yüklenemedi. İnternet bağlantınızı kontrol edin.</small>
      )}
      {inventory && (
        <small className="source">
          Yollar ·{' '}
          <a href="https://acikveri.bizizmir.com/tr/dataset/bisiklet-altyapi-haritasi">
            İzmir Büyükşehir Belediyesi Açık Veri Portalı
          </a>{' '}
          · <a href="https://acikveri.bizizmir.com/tr/license">CC BY 4.0</a> · Park ve tamir noktaları ·{' '}
          <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap katkıcıları</a> (Körfez
          çevresi, kısmi kapsam)
        </small>
      )}
    </div>
  )
}
