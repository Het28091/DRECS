import { readPages } from './pages';
import { MapIncident } from '@/types';

export async function fetchMapIncidents(): Promise<MapIncident[]> {
  return readPages<MapIncident>('/map/incidents', 'incidents');
}
