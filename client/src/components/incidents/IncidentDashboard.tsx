'use client';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, MapPin, Filter, Siren, Clock3 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge, SeverityBadge } from '@/components/incidents/IncidentBadges';
import {
  fetchAllIncidents,
  fetchMyIncidents,
  fetchPublicIncidents,
} from '@/lib/incidents';
import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '@/lib/constants';
import { formatDate } from '@/lib/utils';
import { Incident } from '@/types';

const selectClass =
  'px-3 py-2 bg-white/80 border border-slate-300 rounded-lg text-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/50';

const isAuthorityRole = (role: string | undefined) =>
  role === 'authority' || role === 'admin';

const getUserId = (value: Incident['reportedBy']): string | null =>
  typeof value === 'object' && value !== null ? value.id : value || null;

function IncidentCard({ incident, isAuthority }: { incident: Incident; isAuthority: boolean }) {
  const reporterName = (inc: Incident) => {
    if (typeof inc.reportedBy === 'object' && inc.reportedBy !== null) {
      return inc.reportedBy.name;
    }
    return 'Private';
  };

  return (
    <Card className="!p-5">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <h2 className="text-base font-semibold text-slate-950">{incident.title}</h2>
            <StatusBadge status={incident.status} />
            {incident.approvalStatus !== 'APPROVED' && <span className="text-xs rounded-full px-2 py-1 bg-orange-500/10 text-orange-800">{incident.approvalStatus === 'REJECTED' ? 'Report rejected' : 'Awaiting verification'}</span>}
            <SeverityBadge severity={incident.severity} />
          </div>
          <p className="text-sm text-slate-600 mb-2 line-clamp-2">{incident.description}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            <span>{incident.category}</span>
            {isAuthority && <span>By <bdi className="record-name">{reporterName(incident)}</bdi></span>}
            <span>{formatDate(incident.createdAt)}</span>
            <span className="inline-flex items-center gap-1">
              <MapPin size={12} />
              {incident.location.address ||
                `${incident.location.latitude.toFixed(4)}, ${incident.location.longitude.toFixed(4)}`}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link href={`/incidents/${incident.id}`} className="inline-flex items-center gap-2 rounded-lg border border-slate-400 px-3 py-2 text-sm text-slate-950 hover:bg-slate-100">
              View details
            </Link>
        </div>
      </div>
    </Card>
  );
}

export default function IncidentsPage() {
  const { user, isLoading: isAuthLoading } = useAuth();

  const [myIncidents, setMyIncidents] = useState<Incident[]>([]);
  const [otherIncidents, setOtherIncidents] = useState<Incident[]>([]);
  const [authorityIncidents, setAuthorityIncidents] = useState<Incident[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [approvalFilter, setApprovalFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');

  const isAuthority = isAuthorityRole(user?.role);

  const filters = {
    status: statusFilter || undefined,
    category: categoryFilter || undefined,
    severity: severityFilter || undefined,
  };

  const load = useCallback(async (silent = false) => {
    if (!user) return;
    if (!silent) { setIsLoading(true); setError(null); }
    try {
      if (isAuthority) {
        const data = await fetchAllIncidents(filters);
        setAuthorityIncidents(data.filter(i => !approvalFilter || i.approvalStatus === approvalFilter));
        setMyIncidents([]);
        setOtherIncidents([]);
      } else {
        const [mine, publicIncidents] = await Promise.all([
          fetchMyIncidents(),
          fetchPublicIncidents(filters),
        ]);
        setMyIncidents(mine.filter(i => (!statusFilter || i.status === statusFilter) && (!categoryFilter || i.category === categoryFilter) && (!severityFilter || i.severity === severityFilter)));
        setOtherIncidents(
          publicIncidents.filter(
            (incident) =>
              getUserId(incident.reportedBy) !== user.id && (Boolean(statusFilter) || !['CLOSED', 'RESOLVED'].includes(incident.status)),
          ),
        );
        setAuthorityIncidents([]);
      }
      setError(null);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
      setError(
        axiosErr.response?.data?.message ||
          axiosErr.message ||
          'Failed to load incidents.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [user, isAuthority, statusFilter, categoryFilter, severityFilter, approvalFilter]);

  useLiveRefresh(() => load(true), Boolean(user));

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) return;
    load();
  }, [isAuthLoading, user, load]);

  if (isAuthLoading || isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 bg-slate-100 border border-slate-300 rounded-xl animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Card role="alert" className="border-red-300/60 text-red-700 text-sm">{error}<Button className="ml-3" onClick={() => void load()}>Retry</Button></Card>
    );
  }

  const visible = isAuthority ? authorityIncidents : [...myIncidents, ...otherIncidents];
  const active = visible.filter(i => !['CLOSED', 'RESOLVED'].includes(i.status) && i.approvalStatus !== 'REJECTED');
  const critical = active.filter(i => i.severity === 'CRITICAL');
  const reviewing = active.filter(i => i.approvalStatus === 'PENDING');
  const filtered = Boolean(statusFilter || categoryFilter || severityFilter || approvalFilter);

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-5 flex-wrap">
        <div>
          <h1 className="font-bold text-orange-800">{isAuthority ? 'Incident overview' : 'Community alerts'}</h1>
          <p className="text-slate-600 mt-1">{filtered ? 'Showing filtered reports' : isAuthority ? 'Review reports and coordinate the response.' : 'Local incident reports and updates from management.'}</p>
        </div>
        <Link href={isAuthority ? '/volunteer-requests' : '/map'} className="font-semibold inline-flex items-center gap-2 text-orange-800 hover:underline">
          <MapPin size={18}/>{isAuthority ? 'View help offers' : 'Find nearby services'}
        </Link>
      </div>
      <div role="status" className="grid grid-cols-3 gap-2 sm:gap-4 mb-5">
        {[
          {label:'Active', count:active.length, icon:Activity},
          {label:'Critical', count:critical.length, icon:Siren},
          {label:'Pending', count:reviewing.length, icon:Clock3},
        ].map(({label,count,icon:Icon}) => <div key={label} className="rounded-xl bg-white border p-3 sm:p-5">
          <div className="flex items-center justify-between text-xs sm:text-base text-slate-700 font-medium">
            {label}<Icon size={19} className="hidden sm:block" aria-hidden="true"/>
          </div>
          <strong className={'block mt-1 text-2xl sm:text-3xl ' + (label === 'Critical' && count ? 'text-red-700' : 'text-orange-800')}>{count}</strong>
        </div>)}
      </div>
      {critical.length > 0 && <Link className="block mb-4 bg-red-50 border border-red-200 text-red-800 p-4 rounded-lg font-semibold" href={'/incidents/'+critical[0].id}>Critical report · {critical[0].title}</Link>}
      <Card className="!p-4 mb-6">
        <div className="flex items-center gap-2 mb-3 text-slate-700 font-semibold">
          <Filter size={16} /> Filters
          {filtered && <button className="ml-auto text-orange-800" onClick={() => {
            setApprovalFilter(''); setStatusFilter(''); setCategoryFilter(''); setSeverityFilter('');
          }}>Clear filters</button>}
        </div>
        <div className={'grid gap-3 grid-cols-1 sm:grid-cols-2 ' + (isAuthority ? 'xl:grid-cols-4' : 'lg:grid-cols-3')}>
          {isAuthority && <select aria-label="Filter by approval" value={approvalFilter} onChange={e => setApprovalFilter(e.target.value)} className={selectClass}>
            <option value="">All reviews</option><option value="PENDING">Awaiting verification</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option>
          </select>}
          <select
            aria-label="Filter incidents by status" value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={selectClass}
          >
            <option value="">All statuses</option>
            {INCIDENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'IN_PROGRESS' ? 'Response ongoing' : s === 'ASSIGNED' ? 'Under review' : s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter incidents by category" value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={selectClass}
          >
            <option value="">All categories</option>
            {INCIDENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter incidents by severity" value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className={selectClass}
          >
            <option value="">All severities</option>
            {INCIDENT_SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {isAuthority ? (
        <>
          {authorityIncidents.length === 0 ? (
            <Card className="text-center py-12 text-slate-600">
              {filtered ? 'No incidents match the current filters.' : 'No incidents have been reported.'}
            </Card>
          ) : (
            <div className="space-y-3">
              {authorityIncidents.map((incident) => (
                <IncidentCard key={incident.id} incident={incident} isAuthority />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-8">
          {myIncidents.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold text-slate-950 mb-3">My reported incidents</h2>
              <div className="space-y-3">
                {myIncidents.map((incident) => (
                  <IncidentCard key={incident.id} incident={incident} isAuthority={false} />
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="text-lg font-semibold text-slate-950 mb-3">{statusFilter ? 'Community incidents' : 'Other active incidents'}</h2>
            {otherIncidents.length === 0 ? (
              <Card className="text-center py-8 text-slate-600">
                No other incidents reported by the community right now.
              </Card>
            ) : (
              <div className="space-y-3">
                {otherIncidents.map((incident) => (
                  <IncidentCard key={incident.id} incident={incident} isAuthority={false} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
