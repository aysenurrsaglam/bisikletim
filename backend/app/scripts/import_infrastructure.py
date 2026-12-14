import argparse
import hashlib
import json
from pathlib import Path

from pyproj import Geod, Transformer
from shapely import errors, geometry, transform
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import engine
from app.models import Infrastructure, now

PORTAL = "https://acikveri.bizizmir.com/dataset/e3553de7-c06d-4082-892b-974d2187a234/resource/966cffaa-ccf1-4306-8da9-ac0cffbebb88/download/bisikletyollari.geojson"
OSM = "https://data.bbbike.org/osm/pbf/region/europe/turkey.osm.pbf"
DATA = Path(__file__).resolve().parents[3] / "data"
GEOD = Geod(ellps="WGS84")


def normalize(feature: dict, kind: str, url: str, transformer: Transformer) -> dict:
    if feature["type"] != "Feature" or not isinstance(feature["properties"], dict):
        raise ValueError("Expected Feature")
    props = feature["properties"]
    if kind == "osm":
        kind = {"bicycle_parking": "parking", "bicycle_repair_station": "repair"}[props["amenity"]]
    obj = transform(geometry.shape(feature["geometry"]), transformer.transform, interleaved=False)
    allowed = (
        ["LineString", "MultiLineString"]
        if kind == "path"
        else ["Point", "MultiPoint", "Polygon", "MultiPolygon"]
    )
    if obj.geom_type not in allowed or not obj.is_valid or obj.is_empty:
        raise ValueError("Invalid geometry")
    a, b, c, d = obj.bounds
    if not (25.8 <= a <= c <= 28.6 and 37.7 <= b <= d <= 39.5):
        raise ValueError("Outside İzmir window")
    geo = json.loads(json.dumps(geometry.mapping(obj), allow_nan=False))
    key = feature.get("id", props.get("id"))
    if key is None:
        key = hashlib.sha256(json.dumps(geo, sort_keys=True).encode()).hexdigest()
    name = (
        props.get("adi")
        or props.get("name")
        or {"path": "Bisiklet yolu", "repair": "Tamir istasyonu", "parking": "Bisiklet park alanı"}[
            kind
        ]
    )
    district = props.get("ilce") or props.get("addr:district") or props.get("district")
    return dict(
        external_source_id=f"{kind}:{key}",
        name=str(name),
        infrastructure_type=kind,
        district=district,
        geometry=geo,
        source_properties=props,
        source_url=url,
        length_m=GEOD.geometry_length(obj) if kind == "path" else None,
    )


def ingest(db: Session, path: Path, kind: str, url: str, crs: str | None = None) -> dict:
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if data.get("type") != "FeatureCollection" or not isinstance(data.get("features"), list):
        raise ValueError("Expected GeoJSON FeatureCollection")
    source = crs or data.get("crs", {}).get("properties", {}).get("name", "EPSG:4326")
    transform = Transformer.from_crs(source, "EPSG:4326", always_xy=True)
    counts = dict(imported=0, updated=0, skipped=0, invalid=0)
    for i, feature in enumerate(data["features"]):
        try:
            fields = normalize(feature, kind, url, transform)
        except (
            ValueError,
            KeyError,
            IndexError,
            TypeError,
            AttributeError,
            errors.ShapelyError,
        ) as exc:
            counts["invalid"] += 1
            print(i, exc)
            continue
        row = db.scalar(
            select(Infrastructure).filter_by(external_source_id=fields["external_source_id"])
        )
        if not row:
            db.add(Infrastructure(**fields))
            counts["imported"] += 1
        elif any(getattr(row, k) != v for k, v in fields.items()):
            for k, v in fields.items():
                setattr(row, k, v)
            row.imported_at = now()
            counts["updated"] += 1
        else:
            counts["skipped"] += 1
    print(path, counts)
    return counts


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", type=Path)
    parser.add_argument("--kind", choices=["path", "parking", "repair", "osm"])
    parser.add_argument("--source")
    parser.add_argument("--crs")
    args = parser.parse_args()
    with Session(engine) as db, db.begin():
        if args.file:
            if not args.kind or not args.source:
                parser.error("Use --kind and --source with --file")
            ingest(db, args.file, args.kind, args.source, args.crs)
        else:
            ingest(db, DATA / "raw/bisikletyollari.geojson", "path", PORTAL)
            ingest(db, DATA / "processed/izmir-osm.geojson", "osm", OSM)


if __name__ == "__main__":
    main()
