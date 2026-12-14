"""Extract OSM node amenities for the urban İzmir bay window from BBBike Türkiye."""

import json
import sys
from pathlib import Path

import osmium


def main(source: str):
    features = []
    reader = osmium.FileProcessor(source, osmium.osm.NODE).with_filter(
        osmium.filter.TagFilter(
            ("amenity", "bicycle_parking"), ("amenity", "bicycle_repair_station")
        )
    )
    for node in reader:
        lon, lat = node.location.lon, node.location.lat
        if 26.85 <= lon <= 27.32 and 38.29 <= lat <= 38.57:
            features.append(
                dict(
                    type="Feature",
                    id=f"node/{node.id}",
                    properties={
                        k: v
                        for k, v in node.tags
                        if k
                        in (
                            "name",
                            "amenity",
                            "capacity",
                            "covered",
                            "bicycle_parking",
                            "operator",
                            "addr:district",
                        )
                    },
                    geometry=dict(type="Point", coordinates=[lon, lat]),
                )
            )
    print(len(features), "points")
    Path("../data/processed/izmir-osm.geojson").write_text(
        json.dumps(dict(type="FeatureCollection", features=features), ensure_ascii=False, indent=1)
    )


if __name__ == "__main__":
    main(sys.argv[1])
