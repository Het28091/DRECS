'use client';
import { isValidContact, normalizeContact } from '@/lib/phone';
import ShelterLocation from '@/components/map/ShelterLocation';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  Home,
  MapPin,
  Phone,
  Plus,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';
import { Card, CardTitle } from '@/components/ui/Card';
import { ErrorNotice } from '@/components/ui/ErrorNotice';
import { Badge } from '@/components/ui/Badge';
import {
  createShelter,
  deleteShelter,
  fetchShelters,
  updateShelter,
} from '@/lib/shelters';
import { SHELTER_STATUSES } from '@/lib/constants';
import { Shelter, ShelterStatus } from '@/types';

const inputClass =
  'w-full px-3.5 py-2.5 bg-white/80 border border-slate-300 rounded-xl text-slate-950 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 text-sm transition-all';

const labelClass =
  'block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5';

function statusVariant(
  status: ShelterStatus,
): 'success' | 'warning' | 'default' | 'info' {
  if (status === 'ACTIVE') return 'success';
  if (status === 'FULL') return 'warning';
  return 'default';
}

function occupancyPercent(shelter: Shelter): number {
  if (shelter.capacity <= 0) return 0;
  return Math.min(100, Math.floor((shelter.currentOccupancy / shelter.capacity) * 100));
}

export default function SheltersPage() {
  const { user } = useAuth();
  const isAuthority = user?.role === 'authority' || user?.role === 'admin';

  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const mutationLock = useRef(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [capacity, setCapacity] = useState('');
  const [occupancy, setOccupancy] = useState('0');
  const [facilities, setFacilities] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [status, setStatus] = useState<ShelterStatus>('ACTIVE');

  const load = useCallback(async (silent = false) => {
    if (!silent) { setIsLoading(true); setLoadError(null); }
    try {
      const data = await fetchShelters();
      setShelters(data); setLoadError(null);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
      setLoadError(
        axiosErr.response?.data?.message ||
          axiosErr.message ||
          'Failed to load shelters.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useLiveRefresh(() => load(true), Boolean(user));

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setName('');
    setAddress('');
    setLatitude('');
    setLongitude('');
    setCapacity('');
    setOccupancy('0');
    setFacilities('');
    setContactInfo('');
    setStatus('ACTIVE');
    setEditingId(null);
    setShowForm(false);
  };

  const startEdit = (shelter: Shelter) => {
    if (mutationLock.current) return;
    setError(null);
    setEditingId(shelter.id);
    setShowForm(true);
    setName(shelter.name);
    setAddress(shelter.location.address ?? '');
    setLatitude(String(shelter.location.latitude));
    setLongitude(String(shelter.location.longitude));
    setCapacity(String(shelter.capacity));
    setOccupancy(String(shelter.currentOccupancy));
    setFacilities(shelter.facilities.join(', '));
    setContactInfo(shelter.contactInfo);
    setStatus(shelter.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (mutationLock.current) return;
    setError(null);

    const lat = Number(latitude);
    const lng = Number(longitude);
    const cap = Number(capacity);
    const occ = Number(occupancy);

    if (!name.trim() || !contactInfo.trim() || latitude === '' || longitude === '' || capacity === '') {
      setError('Fill the required fields and select the shelter location on the map.');
      return;
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !Number.isSafeInteger(cap) || cap < 1 || cap > 1000000 || !Number.isSafeInteger(occ) || occ < 0 || occupancy.trim() === '') {
      setError('Select a valid location and enter whole-number capacity and occupancy within the allowed limits.');
      return;
    }

    if (occ > cap) {
      setError('Occupancy cannot exceed capacity.');
      return;
    }

    if (!isValidContact(contactInfo)) { setError('Enter a valid international phone number starting with + or an email address.'); return; }

    const listed = facilities.split(',').map(item => item.trim()).filter(Boolean);
    if (listed.length > 20 || listed.some(item => item.length > 80)) {
      setError('Enter up to 20 facilities, each with at most 80 characters.'); return;
    }
    const payload = {
      name: name.trim(),
      location: {
        latitude: lat,
        longitude: lng,
        address: address.trim() || undefined,
      },
      capacity: cap,
      currentOccupancy: occ,
      facilities: listed,
      contactInfo: normalizeContact(contactInfo),
      status,
    };

    mutationLock.current = true; setIsSaving(true);
    try {
      if (editingId) {
        const updated = await updateShelter(editingId, payload);
        setShelters((prev) => prev.map((s) => (s.id === editingId ? updated : s)));
      } else {
        const created = await createShelter(payload);
        setShelters((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      }
      resetForm();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(
        Object.values((axiosErr.response?.data as { errors?: Record<string, string[]> })?.errors || {}).flat().join(' ') || axiosErr.response?.data?.message || axiosErr.message || 'Failed to save shelter.',
      );
    } finally {
      mutationLock.current = false; setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (mutationLock.current || !window.confirm('Delete this shelter?')) return;
    mutationLock.current = true; setIsSaving(true);
    setError(null);
    try {
      await deleteShelter(id);
      setShelters((prev) => prev.filter((s) => s.id !== id));
      if (editingId === id) resetForm();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(
        axiosErr.response?.data?.message ||
          axiosErr.message ||
          'Failed to delete shelter.',
      );
    } finally { mutationLock.current = false; setIsSaving(false); }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <Home className="text-orange-800" size={28} />
          <div>
            <h1 className="text-2xl font-bold text-slate-950">Shelters</h1>
            <p className="text-slate-600 text-sm">
              {isAuthority
                ? 'Manage emergency shelter capacity and occupancy'
                : 'View available emergency shelters near you'}
            </p>
          </div>
        </div>

        {isAuthority && (
          <Button
            disabled={isSaving}
            variant={showForm ? 'outline' : 'primary'}
            size="md"
            onClick={() => {
              if (showForm) resetForm();
              else {
                setEditingId(null);
                setShowForm(true);
              }
            }}
          >
            {showForm ? (
              <>
                <X size={16} /> Cancel
              </>
            ) : (
              <>
                <Plus size={16} /> Add Shelter
              </>
            )}
          </Button>
        )}
      </div>

      {loadError && <div className="mb-4"><ErrorNotice message={loadError} onRetry={() => void load()}/></div>}
      {error && (
        <div className="mb-4"><ErrorNotice message={error}/></div>
      )}

      {isAuthority && showForm && (
        <Card className="mb-6">
          <CardTitle className="mb-4">
            {editingId ? 'Edit Shelter' : 'Create Shelter'}
          </CardTitle>
          <form onSubmit={handleSubmit} onChange={() => setError(null)} className="space-y-4"><fieldset disabled={isSaving} className="space-y-4"><legend className="sr-only">Shelter details</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="shelter-name" className={labelClass}>
                  Name
                </label>
                <input
                  id="shelter-name"
                  minLength={2} maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                  placeholder="Community Hall Shelter"
                  required
                />
              </div>

              <div>
                <label htmlFor="shelter-capacity" className={labelClass}>
                  Capacity
                </label>
                <input
                  id="shelter-capacity"
                  type="number" inputMode="numeric" step={1} max={1000000}
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label htmlFor="shelter-occupancy" className={labelClass}>
                  Current Occupancy
                </label>
                <input
                  id="shelter-occupancy"
                  type="number" inputMode="numeric" step={1} max={1000000}
                  min={0}
                  value={occupancy}
                  onChange={(e) => setOccupancy(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>

              <div className="sm:col-span-2"><ShelterLocation key={editingId || 'new'} value={latitude !== '' && longitude !== '' ? [Number(latitude), Number(longitude)] : null} onChange={(point, selectedAddress) => { setLatitude(String(point[0])); setLongitude(String(point[1])); setAddress(selectedAddress); setError(null); }}/></div>

              <div className="sm:col-span-2">
                <label htmlFor="shelter-address" className={labelClass}>
                  Address <span className="text-slate-600 normal-case">(optional)</span>
                </label>
                <input
                  id="shelter-address"
                  maxLength={300}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={inputClass}
                  placeholder="Street / landmark"
                />
              </div>

              <div>
                <label htmlFor="shelter-contact" className={labelClass}>
                  International phone or email
                </label>
                <input
                  id="shelter-contact"
                  minLength={3} maxLength={200}
                  autoComplete="off" value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  className={inputClass}
                  placeholder="+ country code and number, or email"
                  required
                />
              </div>

              <div>
                <label htmlFor="shelter-status" className={labelClass}>
                  Status
                </label>
                <select
                  id="shelter-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ShelterStatus)}
                  className={inputClass}
                >
                  {SHELTER_STATUSES.filter(s => s !== 'FULL').map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-600 mt-1">Active shelters become full automatically when occupancy reaches capacity.</p>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="shelter-facilities" className={labelClass}>
                  Facilities <span className="text-slate-600 normal-case">(comma-separated)</span>
                </label>
                <input
                  id="shelter-facilities"
                  maxLength={1620} value={facilities}
                  onChange={(e) => setFacilities(e.target.value)}
                  className={inputClass}
                  placeholder="Food, Medical, Bedding, Washrooms"
                />
              </div>
            </div>

            <Button type="submit" variant="primary" loading={isSaving}>
              {editingId ? 'Save Changes' : 'Create Shelter'}
            </Button>
          </fieldset></form>
        </Card>
      )}

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-48 bg-slate-100 border border-slate-300 rounded-xl animate-pulse"
            />
          ))}
        </div>
      )}

      {!isLoading && !loadError && shelters.length === 0 && (
        <Card className="text-center py-12 text-slate-600">
          No shelters available yet.
          {isAuthority && ' Create the first shelter to get started.'}
        </Card>
      )}

      {!isLoading && shelters.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shelters.map((shelter) => {
            const percent = occupancyPercent(shelter);
            return (
              <Card key={shelter.id} className="!p-5 flex flex-col">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <h2 className="text-base font-semibold text-slate-950 record-name">{shelter.name}</h2>
                  <Badge variant={statusVariant(shelter.status)}>{shelter.status}</Badge>
                </div>

                <div className="space-y-2 text-sm text-slate-600 mb-4 flex-1">
                  <p className="inline-flex items-start gap-1.5">
                    <MapPin size={14} className="mt-0.5 shrink-0 text-orange-800" />
                    <span>
                      {shelter.location.address ||
                        `${shelter.location.latitude.toFixed(4)}, ${shelter.location.longitude.toFixed(4)}`}
                    </span>
                  </p>
                  <p className="inline-flex items-center gap-1.5">
                    <Phone size={14} className="text-orange-800" />
                    {shelter.contactInfo}
                  </p>
                </div>

                <div className="mb-3">
                  <div className="flex justify-between text-xs text-slate-600 mb-1.5">
                    <span>Occupancy</span>
                    <span>
                      {shelter.currentOccupancy} / {shelter.capacity} ({percent}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        percent >= 100
                          ? 'bg-red-500'
                          : percent >= 75
                            ? 'bg-orange-700'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>

                {shelter.facilities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {shelter.facilities.map((facility) => (
                      <span
                        key={facility}
                        className="px-2 py-0.5 rounded-md bg-white/80 border border-slate-300 text-xs text-slate-700"
                      >
                        {facility}
                      </span>
                    ))}
                  </div>
                )}

                {isAuthority && (
                  <div className="pt-3 border-t border-slate-300/60 space-y-2">
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        disabled={isSaving} onClick={() => startEdit(shelter)}
                      >
                        <Pencil size={13} /> Edit
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={isSaving} aria-label={`Delete ${shelter.name}`}
                        onClick={() => handleDelete(shelter.id)}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
