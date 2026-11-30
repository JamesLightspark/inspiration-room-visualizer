import type { Analysis, Catalog } from '../types';

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error || `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  catalog: () => fetch('/api/catalog').then((r) => json<Catalog>(r)),

  health: () => fetch('/api/health').then((r) => json<{ analyze: boolean; render: boolean }>(r)),

  analyze: (image: string, roomName: string) =>
    fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image, roomName }),
    }).then((r) => json<Analysis>(r)),

  render: (body: { room: string; layout: string; productIds: string[]; notes?: string }) =>
    fetch('/api/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((r) => json<{ image: string }>(r)),
};
