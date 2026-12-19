import api from './api';

// Advance only to a strictly older server cursor. New writes appear on refresh.
export async function readPages<T>(path: string, key: string, params?: object): Promise<T[]> {
  const rows: T[] = [];
  let before: string | undefined;
  do {
    const response = await api.get(path, { params: { ...params, before, limit: 100 } });
    const chunk = response.data[key] as T[];
    const next = response.data.nextCursor;
    if (next && (!/^[a-f0-9]{24}$/.test(next) || !chunk.length || (before && next >= before)))
      throw Error('Invalid page response.');
    rows.push(...chunk);
    before = next;
  } while (before);
  return rows;
}
