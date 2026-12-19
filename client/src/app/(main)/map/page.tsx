'use client';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';

import { useCallback, useEffect, useState } from 'react';
import { NearbyFacilities } from '@/components/map/NearbyFacilities';
import dynamic from 'next/dynamic';
import { MapPin, LocateFixed, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { fetchMapIncidents } from '@/lib/map';
import { fetchShelters } from '@/lib/shelters';
import {
  SEVERITY_COLORS,
  SHELTER_STATUS_COLORS,
} from '@/components/map/mapUtils';
import { IncidentSeverity, MapIncident, Shelter, ShelterStatus } from '@/types';

const IncidentMap = dynamic(
  () => import('@/components/map/MapContainer').then((m) => m.MapContainer),
  {
    ssr: false,
    loading: () => (
      <div className="h-full w-full flex items-center justify-center bg-slate-100 rounded-xl">
        <p className="text-slate-600 text-sm">Loading map…</p>
      </div>
    ),
  },
);

const SEVERITY_LEGEND: { severity: IncidentSeverity; label: string }[] = [
  { severity: 'LOW', label: 'Low' },
  { severity: 'MEDIUM', label: 'Medium' },
  { severity: 'HIGH', label: 'High' },
  { severity: 'CRITICAL', label: 'Critical' },
];

const SHELTER_LEGEND: { status: ShelterStatus; label: string }[] = [
  { status: 'ACTIVE', label: 'Shelter active' },
  { status: 'FULL', label: 'Shelter full' },
  { status: 'INACTIVE', label: 'Shelter inactive' },
];

export default function MapPage() {
  const [map, setMap] = useState<import("leaflet").Map | null>(null);
  const [incidents, setIncidents] = useState<MapIncident[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fitToken, setFitToken] = useState(0);

  const load = useCallback(async (silent = false) => {
    if (!silent) { setIsLoading(true); setError(null); }
    try {
      const [incidentData, shelterData] = await Promise.all([
        fetchMapIncidents(),
        fetchShelters(),
      ]);
      setIncidents(incidentData);
      setShelters(shelterData);
      if (!silent) setFitToken((t) => t + 1);
      setError(null);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(
        axiosErr.response?.data?.message ||
          axiosErr.message ||
          'Failed to load map data.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useLiveRefresh(() => load(true), true);

  useEffect(() => {
    load();
  }, [load]);

  const markerCount = incidents.length + shelters.length;

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <MapPin className="text-orange-800" size={28} />
          <div>
            <h1 className="text-2xl font-bold text-slate-950">Emergency map</h1>
            <p className="text-slate-600 text-sm">
              {isLoading
                ? 'Loading map data…'
                : `${incidents.length} incident${incidents.length === 1 ? '' : 's'} · ${shelters.length} shelter${shelters.length === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFitToken((t) => t + 1)}
            disabled={markerCount === 0}
            title="Center map on all markers"
          >
            <LocateFixed size={14} />
            Recenter
          </Button>
          <Button variant="outline" size="sm" onClick={() => load()} loading={isLoading}>
            <RefreshCw size={14} />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="mb-3 px-4 py-3 rounded-xl bg-red-100/30 border border-red-300/60 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem] xl:h-[max(39rem,calc(100dvh-15rem))]">
      <div className="relative h-[48dvh] min-h-80 xl:h-full xl:min-h-0 bg-slate-100 border border-slate-300 rounded-xl overflow-hidden">
        <IncidentMap
          onReady={setMap}
          incidents={incidents}
          shelters={shelters}
          fitToken={fitToken}
        />

        <details className="absolute bottom-4 left-4 z-10 max-h-[85%] overflow-y-auto bg-white/90 border border-slate-300 rounded-lg px-3 py-2.5 shadow-lg backdrop-blur-sm max-w-[200px]">
          <summary className="py-0 text-xs">Map legend</summary>
          <p className="text-xs uppercase tracking-wider text-slate-600 mb-1.5 font-semibold">
            Incidents
          </p>
          <ul className="space-y-1 mb-3">
            {SEVERITY_LEGEND.map(({ severity, label }) => (
              <li key={severity} className="flex items-center gap-2 text-xs text-slate-700">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-slate-300"
                  style={{ backgroundColor: SEVERITY_COLORS[severity] }}
                />
                {label}
              </li>
            ))}
          </ul>
          <p className="text-xs uppercase tracking-wider text-slate-600 mb-1.5 font-semibold">
            Shelters
          </p>
          <ul className="space-y-1">
            {SHELTER_LEGEND.map(({ status, label }) => (
              <li key={status} className="flex items-center gap-2 text-xs text-slate-700">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-slate-300"
                  style={{ backgroundColor: SHELTER_STATUS_COLORS[status] }}
                />
                {label}
              </li>
            ))}
          </ul>
          <p className="mt-3 mb-1.5 text-xs uppercase tracking-wider font-semibold text-slate-600">
            Nearby services
          </p>
          <ul className="space-y-1 text-xs text-slate-800">
            <li>H · Hospital</li>
            <li>F · Fire station</li>
            <li>P · Police station</li>
            <li>+ · Other medical services</li>
          </ul>
        </details>
      </div>
      <NearbyFacilities map={map} />
      </div>
    </div>
  );
}
