# Room Studio — INspiration Furniture room visualiser

Homeowners upload photos of their rooms, then place pieces from the [INspiration Furniture](https://inspirationfurniture.ca/en/) catalog into them — by hand, or with an AI design agent that reads the room and picks and positions pieces. One click turns the layout into a photoreal render.

## What it does

| Step | How |
|---|---|
| **Upload** | Drag in one or more room photos (JPEG/PNG). Photos are downscaled and kept in the browser; they only leave it when the user asks the AI to analyse or render. |
| **Browse** | Catalog panel with search and category filters, live CAD pricing, links back to each product page. |
| **Place** | Click or drag a piece into the photo. Studio white backgrounds are removed automatically (edge flood-fill, so white inside the product survives). Move, resize, rotate (Shift snaps 15°), mirror, drop shadow, and *floor depth* to flatten rugs and tables onto the floor. Nearer pieces stack in front automatically. |
| **Design agent** | Claude (vision) reads the photo — room type, style, palette, light, free floor space — and recommends 2–6 catalog pieces with reasons and placements. *Place all* drops them in. |
| **Photoreal render** | Sends the original photo, the layout, and the clean product shots to Gemini's image model, which redraws the room with those exact pieces, matched perspective and shadows. Before/after slider + download. |
| **Quote** | Running list of placed pieces with total, per room. |
| **Download** | Flattened PNG of the layout at full resolution. |

## Run it

```bash
npm install
cp .env.example .env     # add ANTHROPIC_API_KEY and (optionally) GEMINI_API_KEY
npm run dev              # web on http://localhost:5173, API on :8787
```

Production (single Node process serving API + built site):

```bash
npm run build && npm start   # http://localhost:8787
```

## Deploy to Vercel + custom domain

The repo is Vercel-ready: Vite builds the site to `dist/`, and each endpoint in `/api` runs as a serverless function (`vercel.json` sets timeouts and bundles `data/`).

1. **vercel.com/new** → Import `JamesLightspark/inspiration-room-visualizer`. Framework preset auto-detects **Vite**; leave build settings as they are.
2. **Environment Variables** (before the first deploy): `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`; optionally `ANTHROPIC_MODEL`, `GEMINI_IMAGE_MODEL`.
3. **Deploy**. You get a `*.vercel.app` URL.
4. **Settings → Domains → Add** your domain, e.g. `rooms.example.com`.
5. At your DNS provider:
   - Subdomain → `CNAME` record, name `rooms`, value = the target Vercel shows (e.g. `cname.vercel-dns.com`).
   - Apex domain (`example.com`) → `A` record `76.76.21.21` (CNAMEs aren't allowed on an apex).
6. Vercel issues the SSL certificate automatically once DNS resolves (usually minutes).

Every push to `main` redeploys. Vercel limits request and response bodies to 4.5 MB; the app downsizes photos before sending them to stay under that.

Also runs as one Node process anywhere else (Render, Railway, Fly.io): `npm run build && npm start`.

Without keys the placement tool works fully; the agent and render buttons show what to configure.

## Catalog

`data/catalog.json` ships with 14 hand-captured seed products. Pull the full catalog:

```bash
npm run scrape                     # all furniture + decor categories
npm run scrape -- sofas rugs       # specific category slugs
npm run scrape -- --limit 10       # quick test
```

The store runs **nopCommerce**; product images live on **ImageKit** (`ik.imagekit.io/fftgnqsnx/…`). The scraper crawls category pages (`?pagenumber=N`), then each product page for name, price, sale price, SKU, brand, breadcrumbs, og:image and dimensions. It's polite (sequential, ~700 ms apart) and leans on Open Graph/schema.org tags first. The API re-reads the catalog every 60 s, so a fresh scrape goes live without a restart.

> The scraper's HTML selectors were written against the live page structure but not run end-to-end from the build environment. Run `npm run scrape -- --limit 5` first and check the summary line (products written, how many lack dimensions). For production, a direct feed or nopCommerce Web API export from INspiration would be more reliable than scraping — swap it in by writing the same JSON shape (`src/types.ts → Catalog`).

## Architecture

```
src/                     React + Vite front end
  App.tsx                rooms, placement state, agent + render orchestration
  components/RoomStage   photo canvas: drag / resize / rotate / drop target
  components/CatalogPanel, Inspector, AgentPanel, Quote, RenderView
  lib/images.ts          same-origin proxying, background removal, photo downscale
  lib/compose.ts         flattens a room to PNG (download + render layout guide)
server/                  Express API
  index.ts               /api/catalog, /api/img (image proxy, host allow-listed), /api/health
  analyze.ts             POST /api/analyze → Claude vision → JSON analysis + placements
  render.ts              POST /api/render → Gemini image model → photoreal PNG
scripts/scrape-catalog.ts
data/catalog.json
```

Env vars: `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`), `GEMINI_API_KEY`, `GEMINI_IMAGE_MODEL` (default `gemini-2.5-flash-image`), `PORT`, `CATALOG_PATH`.

## Roadmap ideas

- Better cut-outs: run a segmentation model (e.g. `@imgly/background-removal`) for products shot on non-white backgrounds.
- Room geometry: estimate the floor plane/vanishing point from the photo so placed pieces get true perspective and real-world scale from catalog dimensions.
- Save and share: persist rooms (IndexedDB or user accounts) and generate a shareable link for the showroom team.
- Lead capture: "Send this room to a designer" with the render and quote attached.
- French and Chinese catalog variants (the store already has `/fr/` and `/zh/`).
