import { searchDirectory } from '../utils/serviceDirectory';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { authenticate } from '../middleware/authMiddleware';
import { asyncHandler } from '../utils/asyncHandler';
import { distanceKm } from '../utils/logisticsPolicy';

const point = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });
export const area = point.extend({ radius: z.union([z.literal(2), z.literal(5), z.literal(10)]) }).strict();
type Area = z.infer<typeof area>;
const element = z.object({
  type: z.enum(['node', 'way', 'relation']), id: z.number().int().positive().safe(),
  lat: z.number().optional(), lon: z.number().optional(), center: point.optional(),
  tags: z.record(z.string(), z.string()),
});
const responseSchema = z.object({ elements: z.array(z.unknown()).max(1001), remark: z.never().optional() });
const categories = new Map([
  ['hospital', 'Hospital'], ['fire_station', 'Fire station'], ['clinic', 'Clinic'],
  ['pharmacy', 'Pharmacy'], ['ambulance_station', 'Ambulance station'],
  ['emergency_ward_entrance', 'Emergency entrance'], ['first_aid', 'First aid'],
  ['police', 'Police station'], ['doctors', 'Medical practice'],
]);
export function parseFacilities(raw: unknown, origin: Area) {
  const { elements } = responseSchema.parse(raw);
  const seen = new Set<string>();
  const facilities = elements.flatMap(row => {
    const parsed = element.safeParse(row);
    if (!parsed.success) return [];
    const e = parsed.data;
    const coords = point.safeParse(e.center ?? e);
    if (!coords.success) return [];
    const {lat, lon} = coords.data;
    const t = e.tags;
    const kind = categories.get(t.amenity) || categories.get(t.healthcare) || categories.get(t.emergency);
    const id = e.type + '/' + e.id;
    if (!kind || seen.has(id)) return [];
    seen.add(id);
    const distance = distanceKm({latitude:origin.lat, longitude:origin.lon}, {latitude:lat,longitude:lon}, 3);
    if (distance > origin.radius) return [];
    const name = (t['name:en'] || t.name || kind).trim().slice(0,150);
    const address = (t['addr:full'] || [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(' ')).slice(0,220);
    return [{id, name, kind, address, lat, lon, distance}];
  }).sort((a,b) => a.distance - b.distance);
  return { facilities: facilities.slice(0,1000), limited: elements.length > 1000, asOf: new Date().toISOString() };
}

type Result = ReturnType<typeof parseFacilities>;
const cache = new Map<string, Result>();
const pending = new Map<string, Promise<Result>>();
let nextLookup = 0;
export function facilityQuery(origin: Area) {
  // Use an indexed rectangle, then check the actual distance in parseFacilities.
  // Around handles searches spanning a pole or the antimeridian.
  const dy = origin.radius / 110;
  const dx = dy / Math.cos((Math.abs(origin.lat) + dy) * Math.PI / 180);
  const rectangular = Math.abs(origin.lat) + dy < 90 && Math.abs(origin.lon) + dx < 180;
  const bounds = [origin.lat-dy, origin.lon-dx, origin.lat+dy, origin.lon+dx];
  const bbox = rectangular ? '[bbox:' + bounds.map(n => n.toFixed(6)).join(',') + ']' : '';
  const around = rectangular ? '' : '(around:' + origin.radius * 1000 + ',' + origin.lat + ',' + origin.lon + ')';
  return '[out:json][timeout:20]' + bbox + ';(' +
    'nwr["amenity"~"^(hospital|fire_station|clinic|pharmacy|doctors|police)$"]' + around + ';' +
    'nwr["healthcare"~"^(hospital|clinic|pharmacy|doctors)$"]' + around + ';' +
    'nwr["emergency"~"^(ambulance_station|emergency_ward_entrance|first_aid)$"]' + around + ';);out center 1001;';
}

export async function lookup(origin: Area, send = fetch) {
  const query = facilityQuery(origin);
  const signal = AbortSignal.timeout(24000);
  const request = () => send(process.env.OVERPASS_URL || 'https://maps.vk.com/osm/tools/overpass/api/interpreter', {
    method:'POST', redirect:'error', signal,
    headers:{'User-Agent':'DRECS/1.0 (https://github.com/Het28091/DRECS)'},
    body:new URLSearchParams({data:query}),
  });
  let response = await request();
  // One retry for transient gateway errors, inside the original time budget.
  if ([502, 503, 504].includes(response.status) && !response.headers.has('retry-after')) {
    await response.body?.cancel();
    await new Promise(resolve => setTimeout(resolve, 1000));
    signal.throwIfAborted();
    response = await request();
  }
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw Error('Provider unavailable');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 3000000) { await reader.cancel(); throw Error('Response too large'); }
    chunks.push(value);
  }
  return parseFacilities(JSON.parse(Buffer.concat(chunks).toString('utf8')), origin);
}
const router = Router();
router.post('/facilities', authenticate, rateLimit({windowMs:60000, limit:15, standardHeaders:true, legacyHeaders:false,
  message:{message:'Too many area searches. Please wait a minute.'}}), asyncHandler(async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  const parsed = area.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({message:'Choose a valid map centre and search radius.'}); return; }
  const local = searchDirectory(parsed.data);
  if (local) {
    const result = parseFacilities(local, parsed.data);
    res.json({...result, origin: parsed.data, asOf: local.asOf, source: 'directory',
      limited: result.limited || local.edge});
    return;
  }
  const origin = {lat:+parsed.data.lat.toFixed(3), lon:+parsed.data.lon.toFixed(3), radius:parsed.data.radius};
  const key = JSON.stringify(origin);
  const cached = cache.get(key);
  if (cached && Date.now()-Date.parse(cached.asOf)<900000) { res.json({...cached,origin}); return; }
  let work = pending.get(key);
  if (!work) {
    if (pending.size >= 2 || Date.now() < nextLookup) {
      res.setHeader('Retry-After','3');
      res.status(429).json({message:'Please wait a few seconds before searching again.'}); return;
    }
    nextLookup = Date.now()+1500;
    work = lookup(origin).then(data => {
      if (cache.size >= 40) cache.delete(cache.keys().next().value!);
      cache.set(key,data);
      return data;
    }).finally(() => pending.delete(key));
    pending.set(key,work);
  }
  try { res.json({...await work,origin}); }
  catch { res.status(503).json({message:'Facility search is temporarily unavailable. Try again or choose a smaller area.'}); }
}));
export default router;
