"""Generate the bundled local service directory from a Geofabrik PBF and .poly."""
import gzip
import json
from pathlib import Path
import sys
import osmium

source, polygon = map(Path, sys.argv[1:])
outline = polygon.read_text().splitlines()[2:]
assert outline.count('END') == 2, 'Expected one coverage ring'
ring = [list(map(float, row.split())) for row in outline if row.strip() != 'END']
services = {'hospital', 'fire_station', 'clinic', 'pharmacy', 'doctors', 'police',
            'ambulance_station', 'emergency_ward_entrance', 'first_aid'}
fields = ['name:en', 'name', 'addr:full', 'addr:housenumber', 'addr:street', 'addr:city']
reader = osmium.io.Reader(str(source))
stamp = reader.header().get('osmosis_replication_timestamp')
reader.close()
assert stamp, 'Missing source date'
rows = []
stream = (osmium.FileProcessor(str(source)).with_locations('sparse_mem_array')
          .with_filter(osmium.filter.TagFilter(*[(k, v) for k in ['amenity','emergency','healthcare'] for v in services])))
for feature in stream:
    if feature.is_node() and feature.location.valid():
        lat, lon = feature.location.lat, feature.location.lon
        kind = 'node'
    elif feature.is_way():
        coords = [(n.lat, n.lon) for n in feature.nodes if n.location.valid()]
        if not coords:
            continue
        lat, lon = [(min(v) + max(v))/2 for v in zip(*coords)]
        kind = 'way'
    else:
        continue
    tags = feature.tags
    category = next(tags[k] for k in ['amenity','healthcare','emergency'] if tags.get(k) in services)
    name = tags.get('name:en') or tags.get('name') or ''
    address = tags.get('addr:full') or ' '.join(tags[k] for k in fields[3:] if tags.get(k))
    rows.append([kind, feature.id, round(lat, 6), round(lon, 6), category, name[:150], address[:220]])
assert rows, 'No facilities imported'
out = Path(__file__).resolve().parents[1] / 'data' / 'western-india.json.gz'
out.parent.mkdir(exist_ok=True)
payload = json.dumps(dict(stamp=stamp, ring=ring, rows=rows), ensure_ascii=False, separators=(',', ':'))
out.write_bytes(gzip.compress(payload.encode(), mtime=0))
print(stamp, len(rows), out.stat().st_size)
