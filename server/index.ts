/**
 * Local / self-hosted server. On Vercel the same handlers run as functions in /api instead.
 */
import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { analyze } from './analyze.js';
import { render } from './render.js';
import { catalog, health, img } from './handlers.js';
import type { Handler } from './http.js';

const app = express();
app.use(express.json({ limit: '30mb' }));

const wrap = (h: Handler) => (req: express.Request, res: express.Response) =>
  h(req as never, res as never);

app.get('/api/health', wrap(health));
app.get('/api/catalog', wrap(catalog));
app.get('/api/img', wrap(img));
app.post('/api/analyze', wrap(analyze));
app.post('/api/render', wrap(render));

const dist = path.resolve('dist');
if (process.env.NODE_ENV === 'production' && existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const port = Number(process.env.PORT) || 8787;
app.listen(port, () => {
  console.log(`Room Studio API on http://localhost:${port}`);
});
