import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { distanceKm } from './logisticsPolicy';

type Row = ['node' | 'way', number, number, number, string, string, string];
type Directory = {stamp: string; ring: [number, number][]; rows: Row[]};
type Area = { lat: number; lon: number; radius: number };
function loadDirectory(): Directory {
  try {
    const bytes = readFileSync(join(__dirname, '../../data/western-india.json.gz'));
    const expected = 'dd17014da2fe137fbda23e6da79c9475bee28eda8b6199d660dfb8d3bc1ed7eb';
    if (createHash('sha256').update(bytes).digest('hex') !== expected) throw Error('Invalid directory checksum');
    return JSON.parse(gunzipSync(
      bytes,
      { maxOutputLength: 32 * 1024 * 1024 },
    ).toString('utf8'));
  } catch {
    console.warn('Service directory unavailable. Using the remote map provider.');
    return {stamp:'', ring:[], rows:[]};
  }
}
const directory = loadDirectory();

// Bucket by tenths of a degree. Check the actual distance before ordering or limiting.
const cells = new Map<number, Row[]>();
for (const row of directory.rows) {
  const key = Math.floor(row[2]*10)*10000 + Math.floor(row[3]*10);
  const cell = cells.get(key);
  if (cell) cell.push(row);
  else cells.set(key, [row]);
}

function covered(lat: number, lon: number) {
  const {ring} = directory;
  let inside = false;
  for (let i = 0, j = ring.length-1; i < ring.length; j = i++) {
    const [x,y] = ring[i], [u,v] = ring[j];
    if ((y > lat) !== (v > lat) && lon < (u-x)*(lat-y)/(v-y)+x) inside = !inside;
  }
  return inside;
}

export function searchDirectory({ lat, lon, radius }: Area) {
  if (!covered(lat, lon)) return null;
  const dy = radius/110, dx = dy/Math.cos((Math.abs(lat)+dy)*Math.PI/180);
  const origin = {latitude:lat, longitude:lon};
  const matches: {row:Row; distance:number}[] = [];
  for (let y=Math.floor((lat-dy)*10); y<=Math.floor((lat+dy)*10); y++) {
    for (let x=Math.floor((lon-dx)*10); x<=Math.floor((lon+dx)*10); x++) {
      for (const row of cells.get(y*10000+x) || []) {
        const distance = distanceKm(origin,{latitude:row[2], longitude:row[3]},3);
        if (distance <= radius) matches.push({row,distance});
      }
    }
  }
  const elements = matches.sort((a,b)=>a.distance-b.distance).slice(0,1001).map(
    ({row:[type,id,lat,lon,amenity,name,address]}) =>
      ({type,id,lat,lon,tags:{amenity,name,'addr:full':address}}));
  const edge = [lat-dy,lat+dy].some(y=>[lon-dx,lon+dx].some(x=>!covered(y,x)));
  return {elements, asOf:directory.stamp, edge};
}
