# Western India service directory

The bundled `western-india.json.gz` is a derived database © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Source files come from [Geofabrik Western Zone](https://download.geofabrik.de/asia/india/western-zone.html). The included data timestamp is 2026-12-18 21:21 UTC. Retain the licence and attribution when distributing the data.

The importer selects service tags on nodes and ways and retains the OSM object identifiers, names, addresses and coordinates. Ways use the bounding box centre. Relations, live staffing, occupancy and opening hours are outside the dataset. Updates are manual. A search cannot establish that a facility is open or accessible.

## Refresh procedure

Download the current Western Zone PBF and matching polygon from Geofabrik. In an isolated Python environment install `osmium` and run the following command from the repository root.

```sh
python server/scripts/import-facilities.py western-zone-latest.osm.pbf western-zone.poly
```

Review the timestamp, coverage and row count. Calculate the SHA-256 digest of the reviewed gzip file and update the expected digest in [serviceDirectory.ts](../src/utils/serviceDirectory.ts). Run the server tests and restart the API. Include this data folder alongside the compiled server. The runtime only needs Node.js. The server indexes coordinates in memory and checks geographic distance before sorting the closest 1,000 results. Searches outside the polygon use the configured Overpass endpoint. An unavailable directory also triggers remote fallback.
