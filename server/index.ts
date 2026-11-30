import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { analyze } from './analyze';
import { render } from './render';
import { getCatalog } from './catalog';

const app = express();
app.use(express.json({ limit: '30mb' }));

const IMAGE_HOSTS = new Set(['ik.imagekit.io', 'inspirationfurniture.ca', 'www.inspirationfurniture.ca']);

app.get('/api/health', (_req, res) => {
  res.json({ analyze: Boolean(process.env.ANTHROPIC_API_KEY), render: Boolean(process.env.GEMINI_API_KEY) });
});

app.get('/api/catalog', async (_req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=300');
    res.json(await getCatalog());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Catalog unavailable' });
  }
});

/** Same-origin image proxy, locked to the catalog's image hosts, so the browser can composite and export. */
app.get('/api/img', async (req, res) => {
  try {
    const url = new URL(String(req.query.url || ''));
    if (url.protocol !== 'https:' || !IMAGE_HOSTS.has(url.hostname)) {
      return res.status(400).json({ error: 'Image host not allowed' });
    }
    const upstream = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!upstream.ok) return res.status(upstream.status).end();
    const type = upstream.headers.get('content-type') || 'image/jpeg';
    if (!type.startsWith('image/')) return res.status(415).end();
    res.set('Content-Type', type);
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.status(400).json({ error: 'Bad image URL' });
  }
});

app.post('/api/analyze', analyze);
app.post('/api/render', render);

const dist = path.resolve('dist');
if (process.env.NODE_ENV === 'production' && existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const port = Number(process.env.PORT) || 8787;
app.listen(port, () => {
  console.log(`Room Studio API on http://localhost:${port}`);
});
