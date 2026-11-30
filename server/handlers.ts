import { getCatalog } from './catalog.js';
import { allow, type Handler } from './http.js';

const IMAGE_HOSTS = new Set(['ik.imagekit.io', 'inspirationfurniture.ca', 'www.inspirationfurniture.ca']);

export const health: Handler = (_req, res) => {
  res.json({ analyze: Boolean(process.env.ANTHROPIC_API_KEY), render: Boolean(process.env.GEMINI_API_KEY) });
};

export const catalog: Handler = async (req, res) => {
  if (!allow(req, res, 'GET')) return;
  try {
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
    res.json(await getCatalog());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Catalog unavailable' });
  }
};

/** Same-origin image proxy, locked to the catalog's image hosts, so the browser can composite and export. */
export const img: Handler = async (req, res) => {
  if (!allow(req, res, 'GET')) return;
  try {
    const url = new URL(String(req.query.url || ''));
    if (url.protocol !== 'https:' || !IMAGE_HOSTS.has(url.hostname)) {
      return res.status(400).json({ error: 'Image host not allowed' });
    }
    const upstream = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!upstream.ok) return res.status(upstream.status).end();
    const type = upstream.headers.get('content-type') || 'image/jpeg';
    if (!type.startsWith('image/')) return res.status(415).end();
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.status(400).json({ error: 'Bad image URL' });
  }
};
