'use client';

import { useEffect, useRef, useState } from 'react';
import type { Map as LeafletMap } from 'leaflet';
import { LocateFixed, MapPin, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import api from '@/lib/api';

export interface Facility {
  id: string; name: string; kind: string; address: string;
  lat: number; lon: number; distance: number;
}
interface Place { latitude:number; longitude:number; address:string }
interface Results {
  facilities: Facility[];
  origin: { lat: number; lon: number; radius: number };
  limited: boolean;
  asOf: string;
  source?: 'directory';
}

export function NearbyFacilities({ map }: { map: LeafletMap | null }) {
  const [radius, setRadius] = useState(2);
  const [filter, setFilter] = useState('');
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const markers = useRef(new Map<string, import('leaflet').Marker>());
  useEffect(() => () => request.current?.abort(), []);

  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  async function findPlace() {
    if (busy || !map) return;
    if (query.trim().length < 3) { setError('Enter at least three characters.'); return; }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setPlaces([]);
    try {
      const {data} = await api.post<{results: Place[]}>('/locations/search', {q:query.trim()}, {
        timeout:12000, signal:controller.signal,
      });
      setPlaces(data.results);
      if (!data.results.length) setError('No places found. Include the city and country.');
    } catch {
      if (!controller.signal.aborted) setError('Place search unavailable. Choose the map centre or your location.');
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }

  async function search(device: boolean, place?: Place) {
    if (!map || busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setResults(null);
    setPlaces([]);
    setFilter('');
    try {
      const point = map.getCenter().wrap();
      if (place) {
        point.lat = place.latitude;
        point.lng = place.longitude;
        setQuery(place.address.slice(0,200));
        map.setView([point.lat,point.lng],13);
      } else if (!device && map.getZoom() < 7) {
        setError('Zoom in on a town or search for a place first.');
        return;
      }
      if (device) {
        if (!navigator.geolocation) throw Error('Location unavailable');
        const pos = await new Promise<GeolocationPosition>((resolve,reject) =>
          navigator.geolocation.getCurrentPosition(resolve,reject,{timeout:10000,maximumAge:30000}));
        point.lat = pos.coords.latitude;
        point.lng = pos.coords.longitude;
      }
      if (controller.signal.aborted) return;
      const { data } = await api.post<Results>('/map/facilities',
        {lat:point.lat, lon:point.lng, radius}, {timeout:27000,signal:controller.signal});
      if (controller.signal.aborted) return;
      const { latLng } = await import('leaflet');
      if (controller.signal.aborted) return;
      map.fitBounds(latLng(data.origin.lat, data.origin.lon).toBounds(radius * 2000), {
        padding: [12, 12], animate: false,
      });
      setResults(data);
    } catch (e: unknown) {
      const failure = e as {response?: {data?: {message?:string}}; code?:number};
      if (!controller.signal.aborted) setError(failure.response?.data?.message ||
        (device && (typeof failure.code === 'number' || !navigator.geolocation)
          ? 'Location unavailable. Move the map and search this area.'
          : 'Unable to search for facilities. Please retry.'));
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }

  useEffect(() => {
    if (!map || !results) return;
    let cancelled = false;
    let layer: import('leaflet').LayerGroup | undefined;
    void import('leaflet').then(L => {
      if (cancelled) return;
      layer = L.layerGroup().addTo(map);
      const {lat,lon,radius} = results.origin;
      L.circle([lat,lon],{radius:radius*1000,color:'#c2410c',weight:2,fillOpacity:0.04,interactive:false}).addTo(layer);
      L.circleMarker([lat,lon],{radius:5,color:'#fff',fillColor:'#c2410c',fillOpacity:1}).bindTooltip('Search centre').addTo(layer);
      for (const f of results.facilities) {
        if (filter && filter !== f.kind) continue;
        const symbol = document.createElement('span');
        symbol.className = 'facility-pin';
        symbol.textContent = f.kind === 'Fire station' ? 'F' : f.kind === 'Police station' ? 'P' : f.kind === 'Hospital' ? 'H' : '+';
        symbol.style.background = ({F:'#b91c1c', P:'#44403c', H:'#c2410c'} as Record<string,string>)[symbol.textContent] || '#047857';
        const marker = L.marker([f.lat,f.lon],{
          icon:L.divIcon({html:symbol,className:'',iconSize:[26,26]}),title:f.name,alt:f.name,
        });
        const content = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = f.name;
        content.append(title);
        const detail = document.createElement('p');
        detail.textContent = [f.kind, f.distance.toFixed(2)+' km', f.address].filter(Boolean).join(' · ');
        content.append(detail);
        const link = document.createElement('a');
        link.href = 'https://www.openstreetmap.org/'+f.id;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'View on OpenStreetMap';
        content.append(link);
        marker.bindPopup(content).addTo(layer);
        markers.current.set(f.id,marker);
      }
    });
    return () => { cancelled = true; layer?.remove(); markers.current.clear(); };
  }, [map,results,filter]);

  const visible = results?.facilities.filter(f => !filter || f.kind === filter) || [];
  return <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-xl border border-slate-300 bg-white p-4">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-semibold">Nearby services</h2>
      {results && <button aria-label="Clear facilities" onClick={() => { setResults(null); setFilter(''); }}><X size={18}/></button>}
    </div>
    <form className="flex gap-2" onSubmit={event=>{event.preventDefault();void findPlace();}}>
      <input type="search" aria-label="City, address or landmark" placeholder="City, address or landmark"
        className="flex-1 min-w-0 px-2" maxLength={200} value={query} disabled={busy}
        onChange={event=>{setQuery(event.target.value);setPlaces([]);setError('');}}/>
      <Button variant="outline" type="submit" disabled={busy || !map}>Find</Button>
    </form>
    {places.length > 0 && <ul className="shrink-0 max-h-44 overflow-y-auto divide-y">
      {places.map((place,i)=><li key={i}>
        <button className="w-full py-2 text-left text-xs text-orange-800 hover:bg-orange-50" type="button"
          onClick={()=>void search(false,place)}>{place.address}</button>
      </li>)}
    </ul>}
    <div className="flex flex-wrap gap-2">
      <select aria-label="Search radius" disabled={busy} className="rounded-lg border border-slate-400 bg-slate-50 px-2 text-sm" value={radius}
        onChange={e => { setRadius(Number(e.target.value)); setResults(null); setFilter(''); }}>
        {[2,5,10].map(n => <option key={n} value={n}>{n} km</option>)}
      </select>
      <Button className="flex-1" disabled={!map || busy} onClick={() => search(false)}><MapPin size={15}/>Search area</Button>
      <Button className="w-full" variant="outline" disabled={!map || busy} onClick={() => search(true)}><LocateFixed size={16}/>Use my location</Button>
    </div>
    <p className="text-xs text-slate-600">Place names and remote search areas go to map providers. Distances are straight-line estimates. Availability is unverified.</p>
    {busy && <p role="status">Finding nearby services…</p>}
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {results && <>
      <select aria-label="Facility type" className="w-full rounded-lg border border-slate-400 bg-slate-50 px-2 text-sm" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All services ({results.facilities.length})</option>
        {Array.from(new Set(results.facilities.map(f => f.kind))).sort().map(kind => <option key={kind}>{kind}</option>)}
      </select>
      <p role="status" className="text-xs text-slate-700">{visible.length ? visible.length+' results' : 'No mapped services found'} · {results.source === 'directory' ? 'OSM data · ' + new Date(results.asOf).toLocaleDateString('en-GB') : 'Retrieved ' + new Date(results.asOf).toLocaleTimeString()}
        {results.limited && ' · Partial coverage.'}</p>
      <ul className="max-h-80 min-h-0 divide-y divide-slate-300 overflow-y-auto xl:max-h-none xl:flex-1 xl:min-h-32">
        {visible.map(f => <li key={f.id}><button type="button" className="w-full rounded-lg p-2 text-left text-sm hover:bg-slate-100" onClick={() => {
          map?.setView([f.lat,f.lon],16,{animate:false});
          markers.current.get(f.id)?.openPopup();
          map?.getContainer().scrollIntoView({block:'nearest'});
        }}>
          <strong className="block break-words record-name">{f.name}</strong>
          <span className="text-xs text-orange-700">{f.kind} · {f.distance.toFixed(2)} km</span>
          {f.address && <span className="block text-xs text-slate-600">{f.address}</span>}
        </button></li>)}
      </ul>
    </>}
  </aside>;
}
