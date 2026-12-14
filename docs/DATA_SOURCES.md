# Infrastructure source manifest

Snapshot retrieved on 14 December 2026. The two collections are independent. The public counters describe imported features and the sum of path geometry lengths. They do not measure complete city coverage.

## Municipal bicycle paths

| Field | Value |
|---|---|
| Publisher | İzmir Büyükşehir Belediyesi, Ulaşım Planlama Şube Müdürlüğü |
| Dataset | [Bisiklet Altyapı Haritası](https://acikveri.bizizmir.com/tr/dataset/bisiklet-altyapi-haritasi) |
| Resource | [Bisiklet Yolları GeoJSON](https://acikveri.bizizmir.com/dataset/e3553de7-c06d-4082-892b-974d2187a234/resource/966cffaa-ccf1-4306-8da9-ac0cffbebb88/download/bisikletyollari.geojson) |
| License | [İzmir Büyükşehir Belediyesi Açık Veri Lisansı](https://acikveri.bizizmir.com/tr/license), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Local file | `data/raw/bisikletyollari.geojson`, 96,896 bytes, original download |
| SHA-256 | `674af8f35ddce3542f3aa06788580df1266f45f80bb729780b0e3dd126b0ea2a` |
| Coverage | 50 MultiLineStrings. The portal lists an irregular update schedule and a dataset update on 18 August 2023. |
| Coordinates | No explicit CRS. GeoJSON longitude then latitude, consistent with WGS84 degrees and İzmir. |
| Processing | Map `adi` to name and `ilce` to district. Preserve `yoltipi`, `uzunluk` and other attributes. Hash normalized geometry when no ID exists. |

The service sums ellipsoidal segment lengths with pyproj Geod WGS84, then rounds to 0.1 km. This snapshot rounds to 108.0 km. Parallel lines and overlapping segments count as supplied. This is neither a deduplicated centerline measurement nor a current official network estimate.

The [linked city viewer](https://cbs.izmir.bel.tr/cbsuygulamalar/SehirPortaliCbsApi/BisikletYollari.aspx) describes more layers than the download contains. The [public map metadata request](https://cbs.izmir.bel.tr/ArcGIS/rest/services/CbsBisikletYollari/MapServer?f=json) returned ArcGIS code 499, Token Required. The portal offered no separate point download in this dataset. A public Overpass query was also refused. No credentials or municipal point coordinates were inferred.

## Parking and repair nodes

| Field | Value |
|---|---|
| Dataset | © OpenStreetMap contributors, [Türkiye extract by BBBike](https://data.bbbike.org/osm/region/europe/turkey/) |
| Resource | [Weekly PBF](https://data.bbbike.org/osm/pbf/region/europe/turkey.osm.pbf), retrieved 14 December 2026 |
| License | [OpenStreetMap copyright and attribution](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The derived OSM collection remains available here under ODbL. |
| Local file | `data/processed/izmir-osm.geojson` |
| SHA-256 | `51971fc560902ce0bd8c3c7b8b797b405c98c7db2540828d627a61e05763d0d4` |
| Geometry | WGS84 Point. Keep OSM node IDs and selected descriptive tags. |
| Transformation | Select nodes in 26.85–27.32 E and 38.29–38.57 N with amenity bicycle_parking (25) or bicycle_repair_station (1). |

This is a partial urban bay window. Ways, relations, other districts and unrecorded assets are omitted. Unnamed points receive category labels. District filters exclude features without a matching district property. The sources provide no assurance of current operability.

## Reproduction

Use the checked-in files for a repeatable classroom demonstration. From the root, a refresh from the changing upstream resources can be performed with the following commands. Inspect resulting diffs before loading changes.

```sh
curl -fL 'https://acikveri.bizizmir.com/dataset/e3553de7-c06d-4082-892b-974d2187a234/resource/966cffaa-ccf1-4306-8da9-ac0cffbebb88/download/bisikletyollari.geojson' -o data/raw/bisikletyollari.geojson
curl -fL https://data.bbbike.org/osm/pbf/region/europe/turkey.osm.pbf -o /tmp/turkey.osm.pbf
cd backend
uv run python -m app.scripts.extract_points /tmp/turkey.osm.pbf
uv run python -m app.scripts.import_infrastructure
```

To load another licensed FeatureCollection, supply the real source URL and the input CRS when absent or overridden. For example, from backend, this reimports the path snapshot.

```sh
uv run python -m app.scripts.import_infrastructure --file ../data/raw/bisikletyollari.geojson --kind path --source 'https://acikveri.bizizmir.com/dataset/e3553de7-c06d-4082-892b-974d2187a234/resource/966cffaa-ccf1-4306-8da9-ac0cffbebb88/download/bisikletyollari.geojson' --crs EPSG:4326
```

Supported kinds are path, parking, repair and osm. Path accepts line and multiline features. Point layers also accept multipoints and polygons. The loader uses always-XY transforms, validates geometry and bounds, and logs imported, updated, skipped and invalid counts. No pruning occurs. Changed geometry without a stable source ID creates a new record. Review superseded records manually. Keep IDs unique within a kind and update attribution when adding a source.

## Basemap and illustrations

The client requests visible [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles with Leaflet attribution. See the [OSMF tile policy](https://operations.osmfoundation.org/policies/tiles/). No offline prefetch or bulk tile download is implemented. Choose a provider appropriate for traffic before deployment. The Kordon illustration was generated for this project and is stored locally. The SVG wordmark is original. Demo completion images carry a synthetic DEMO label. Browser tests use the illustration as a sample upload.
