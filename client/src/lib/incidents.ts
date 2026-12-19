import { readPages } from './pages';
import api from '@/lib/api';
import {
  CreateIncidentData,
  Incident,
  IncidentResponse,
  IncidentStatus,
} from '@/types';

export async function createIncident(data: CreateIncidentData): Promise<Incident> {
  const response = await api.post<IncidentResponse>('/incidents', data);
  return response.data.incident;
}

export async function fetchMyIncidents(): Promise<Incident[]> {
  const incidents = await readPages<Incident>('/incidents/my', 'incidents');
  return incidents;
}

export async function fetchAllIncidents(filters?: {
  status?: string;
  category?: string;
  severity?: string;
}): Promise<Incident[]> {
  const incidents = await readPages<Incident>('/incidents', 'incidents', filters);
  return incidents;
}

export async function getAllIncidents(filters?: {
  status?: string;
  category?: string;
  severity?: string;
}): Promise<{ success: boolean; count: number; incidents: Incident[] }> {
  const incidents = await readPages<Incident>('/incidents', 'incidents', filters);
  return { success:true, count: incidents.length, incidents };
}

export async function fetchPublicIncidents(filters?: {
  status?: string;
  category?: string;
  severity?: string;
}): Promise<Incident[]> {
  const incidents = await readPages<Incident>('/incidents/public', 'incidents', filters);
  return incidents;
}

export async function fetchIncidentById(id: string): Promise<Incident> {
  const response = await api.get<IncidentResponse>(`/incidents/${id}`);
  return response.data.incident;
}

export async function updateIncidentStatus(
  id: string,
  status: IncidentStatus,
  note?: string,
): Promise<Incident> {
  const response = await api.patch<IncidentResponse>(`/incidents/${id}/status`, {
    status, note,
  });
  return response.data.incident;
}

export async function reviewIncident(id: string, status: 'APPROVED' | 'REJECTED'): Promise<Incident> {
  const response = await api.patch<IncidentResponse>(`/incidents/${id}/review`, { status });
  return response.data.incident;
}
