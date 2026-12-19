'use client';

import LocationField from '@/components/map/ShelterLocation';
import { useState, useEffect, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, AlertTriangle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { createIncident } from '@/lib/incidents';
import { INCIDENT_CATEGORIES, INCIDENT_SEVERITIES } from '@/lib/constants';
import { IncidentSeverity } from '@/types';

const inputClass =
  'w-full px-3.5 py-2.5 bg-white/80 border border-slate-300 rounded-xl text-slate-950 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 text-sm transition-all';

const labelClass =
  'block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5';

export default function ReportIncidentPage() {
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<(typeof INCIDENT_CATEGORIES)[number]>('Flood');
  const [severity, setSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Revalidate location after map, GPS, or address edits; retain unrelated errors.
  useEffect(() => {
    if (!latitude || !longitude || !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude)) || Math.abs(Number(latitude)) > 90 || Math.abs(Number(longitude)) > 180 || address.trim().length > 300) return;
    setFieldErrors(previous => {
      if (!previous.location) return previous;
      const { location: _location, ...remaining } = previous;
      return remaining;
    });
  }, [latitude, longitude, address]);

  useEffect(() => {
    if (Object.keys(fieldErrors).length === 0) {
      setError(previous => previous === 'Please correct the highlighted validation errors.' || previous === 'Validation failed' ? null : previous);
    }
  }, [fieldErrors]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setFieldErrors({});

    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    const cleanAddress = address.trim();

    const lat = Number(latitude);
    const lng = Number(longitude);

    const errors: Record<string, string[]> = {};
    const addError = (field: string, message: string) => {
      errors[field] = [...(errors[field] ?? []), message];
    };

    if (cleanTitle.length < 3) {
      addError('title', 'Title must be at least 3 characters long (cannot be whitespace-only).');
    }
    if (cleanTitle.length > 120) {
      addError('title', 'Title must be at most 120 characters long.');
    }

    if (cleanDesc.length < 10) {
      addError('description', 'Description must be at least 10 characters long (cannot be whitespace-only).');
    }
    if (cleanDesc.length > 2000) {
      addError('description', 'Description must be at most 2000 characters long.');
    }

    if (cleanTitle.toLowerCase() === cleanDesc.toLowerCase() && cleanTitle.length > 0) {
      addError('description', 'Title and description cannot be identical.');
    }

    if (latitude === '') addError('location', 'Select the incident location on the map.');
    if (longitude === '') addError('location', 'Select the incident location on the map.');
    if (latitude !== '' && (Number.isNaN(lat) || lat < -90 || lat > 90)) {
      addError('location', 'Latitude must be between -90 and 90.');
    }
    if (longitude !== '' && (Number.isNaN(lng) || lng < -180 || lng > 180)) {
      addError('location', 'Longitude must be between -180 and 180.');
    }
    if (cleanAddress.length > 300) {
      addError('location', 'Address must be at most 300 characters long.');
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError('Please correct the highlighted validation errors.');
      return;
    }

    setIsSubmitting(true);
    try {
      await createIncident({
        title: cleanTitle,
        description: cleanDesc,
        category,
        severity,
        location: {
          latitude: lat,
          longitude: lng,
          address: cleanAddress || undefined,
        },
      });
      router.push('/dashboard');
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: { data?: { message?: string; errors?: Record<string, string[]> } };
        message?: string;
      };
      const serverFieldErrors = axiosErr.response?.data?.errors;
      if (serverFieldErrors) setFieldErrors(serverFieldErrors);
      setError(
        axiosErr.response?.data?.message ||
          axiosErr.message ||
          'Failed to report incident. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-8">
        <AlertTriangle className="text-orange-800" size={28} />
        <div>
          <h1 className="text-2xl font-bold text-slate-950">Report incident</h1>
          <p className="text-slate-600 text-sm">
            Share the incident details and location.
          </p>
        </div>
      </div>

      <Card>
        <div className="mb-5 p-3 bg-white/90 rounded-xl border border-slate-300/80 flex flex-col sm:flex-row items-start sm:items-center gap-2.5 text-xs text-slate-700">
          <span className="p-1 bg-orange-50 text-orange-800 rounded-lg shrink-0 font-bold flex items-center gap-1">
            <ShieldCheck size={14} /> Management verification
          </span>
          <p className="text-xs text-slate-600">
            Reports are public after verification. Up to 5 reports per day.
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-100/30 border border-red-300/60 text-red-700 text-sm flex items-start gap-2.5">
            <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label htmlFor="title" className={labelClass}>
                Title <span className="text-orange-800">*</span>
              </label>
              <span className={`text-xs ${title.length > 120 ? 'text-red-700 font-bold' : 'text-slate-600'}`}>
                {title.length}/120
              </span>
            </div>
            <input
              id="title" aria-invalid={!!fieldErrors.title?.length} aria-describedby={fieldErrors.title?.length ? "title-error" : undefined}
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => { setTitle(e.target.value); setFieldErrors(previous => { const { title: _title, ...rest } = previous; return rest; }); }}
              placeholder="Brief summary of emergency (e.g. Flash Flood near MG Road)"
              className={inputClass}
            />
            {fieldErrors.title && <p id="title-error" role="alert" className="text-xs text-red-700 mt-1">{fieldErrors.title[0]}</p>}
          </div>

          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label htmlFor="description" className={labelClass}>
                Description <span className="text-orange-800">*</span>
              </label>
              <span className={`text-xs ${description.length > 2000 ? 'text-red-700 font-bold' : 'text-slate-600'}`}>
                {description.length}/2000
              </span>
            </div>
            <textarea
              id="description" aria-invalid={!!fieldErrors.description?.length} aria-describedby={fieldErrors.description?.length ? "description-error" : undefined}
              required
              rows={4}
              maxLength={2000}
              value={description}
              onChange={(e) => { setDescription(e.target.value); setFieldErrors(previous => { const { description: _description, ...rest } = previous; return rest; }); }}
              placeholder="Describe the emergency situation, immediate hazards, trapped individuals, or medical urgency in detail…"
              className={`${inputClass} resize-y min-h-[100px]`}
            />
            {fieldErrors.description && <p id="description-error" role="alert" className="text-xs text-red-700 mt-1">{fieldErrors.description[0]}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="category" className={labelClass}>
                Category <span className="text-orange-800">*</span>
              </label>
              <select
                id="category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as (typeof INCIDENT_CATEGORIES)[number])
                }
                className={inputClass}
              >
                {INCIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="severity" className={labelClass}>
                Severity <span className="text-orange-800">*</span>
              </label>
              <select
                id="severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                className={inputClass}
              >
                {INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-300/60">
            <div className="my-4">
              <LocationField
                value={latitude && longitude ? [Number(latitude), Number(longitude)] : null}
                onChange={([lat, lng], place) => {
                  setLatitude(String(lat));
                  setLongitude(String(lng));
                  setAddress(place);
                }}
              />
              {fieldErrors.location && <p role="alert" className="text-xs text-red-700">{fieldErrors.location[0]}</p>}
            </div>
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label htmlFor="address" className={labelClass}>
                  Landmark / Street Address <span className="text-slate-600 normal-case font-normal">(optional)</span>
                </label>
                <span className={`text-xs ${address.length > 300 ? 'text-red-700 font-bold' : 'text-slate-600'}`}>
                  {address.length}/300
                </span>
              </div>
              <input
                id="address"
                type="text"
                maxLength={300}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Nearby landmark or street address (e.g. Near City Hospital, MG Road & Park Street)"
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2 [&>button]:w-full sm:[&>button]:w-auto">
            <Button type="submit" variant="primary" size="lg" loading={isSubmitting}>
              Submit report
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => router.push('/dashboard')}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
