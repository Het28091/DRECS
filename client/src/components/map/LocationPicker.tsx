'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from './mapUtils';
import 'leaflet/dist/leaflet.css';

export default function LocationPicker({ value, onChange, readOnly = false }: {
  value: [number, number] | null;
  onChange: (point: [number, number]) => void;
  readOnly?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.CircleMarker | null>(null);
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current).setView(DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(instance);
    if (!readOnly) instance.on('click', event => callback.current([event.latlng.lat, event.latlng.wrap().lng]));
    const observer = new ResizeObserver(() => instance.invalidateSize({ pan: false }));
    observer.observe(container.current);
    map.current = instance;
    return () => { observer.disconnect(); instance.remove(); map.current = null; marker.current = null; };
  }, [readOnly]);
  useEffect(() => {
    if (!map.current) return;
    if (!value) { marker.current?.remove(); marker.current = null; return; }
    if (marker.current) marker.current.setLatLng(value);
    else marker.current = L.circleMarker(value, { radius: 10, color: '#fff', fillColor: '#f97316', fillOpacity: 1 }).addTo(map.current);
    if (readOnly || map.current.getZoom() < 10 || !map.current.getBounds().contains(value)) map.current.setView(value, 15);
  }, [value?.[0], value?.[1], readOnly]);
  return <div className="space-y-2">
    <div ref={container} tabIndex={0} className="h-72 rounded-xl relative z-0" aria-label={readOnly ? 'Reported location' : 'Select location by clicking the map or using the map center'} />
    {!readOnly && <>
    <p role="status" className="text-sm text-slate-700">{value ? 'Location selected. Click another point to change it.' : 'No location selected. Click the map or choose its center.'}</p>
    <p className="text-xs text-slate-600">Keyboard: focus the map and use arrow keys to pan, then select its center below.</p>
    <button type="button" className="rounded-lg border border-slate-400 px-3 py-2 text-sm hover:bg-slate-100" onClick={() => { const center = map.current?.getCenter(); if (center) onChange([center.lat, center.wrap().lng]); }}>Use map center</button>
    </>}
  </div>;
}
