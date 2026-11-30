import Anthropic from '@anthropic-ai/sdk';
import type { Analysis } from '../src/types';
import { catalogForPrompt, getCatalog, parseDataUrl } from './catalog.js';
import { allow, type Req, type Res } from './http.js';

const SYSTEM = `You are the in-store interior design agent for INspiration Furniture, a Vancouver showroom of contemporary European furniture.
A homeowner has uploaded a photo of one of their rooms. Study it like a designer: room type, architectural style, existing finishes and colour palette, light, scale, and where furniture could realistically go.
Then recommend pieces ONLY from the catalog provided, and propose where each would sit in the photo.

Placement coordinates are fractions of the photo: x and y are the CENTRE of the piece (0,0 = top-left, 1,1 = bottom-right); width is the piece's apparent width as a fraction of photo width, accounting for perspective (pieces further back look smaller). Keep pieces on the floor plane, not floating, and avoid doorways and windows.

Return ONLY a JSON object, no prose, matching:
{
  "roomType": string,            // e.g. "Living room"
  "style": string,               // e.g. "Warm minimalist with mid-century notes"
  "palette": string[],           // 3–6 hex colours sampled from the room
  "lighting": string,            // one short phrase
  "summary": string,             // 2 sentences max: what the room needs
  "recommendations": [
    { "id": string, "reason": string, "x": number, "y": number, "width": number }
  ]                              // 2–6 items, ids must come from the catalog, ordered back-to-front
}`;

export async function analyze(req: Req, res: Res) {
  if (!allow(req, res, 'POST')) return;
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(501).json({ error: 'ANTHROPIC_API_KEY is not set on the server.' });
  }
  try {
    const { image, roomName } = req.body as { image: string; roomName?: string };
    const { mediaType, data } = parseDataUrl(image);
    const { products } = await getCatalog();

    const client = new Anthropic();
    const msg = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
      max_tokens: 2000,
      system: SYSTEM,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mediaType as 'image/jpeg', data },
            },
            {
              type: 'text',
              text: `Room label from the homeowner: ${roomName || 'unlabelled'}\n\nCATALOG (id | name | department › category | brand | price CAD | dimensions):\n${catalogForPrompt(products)}`,
            },
          ],
        },
      ],
    });

    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    const parsed = extractJson(text) as Analysis;
    const ids = new Set(products.map((p) => p.id));
    const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(n) || 0));
    parsed.recommendations = (parsed.recommendations || [])
      .filter((r) => ids.has(r.id))
      .map((r) => ({
        ...r,
        x: clamp(r.x, 0.05, 0.95),
        y: clamp(r.y, 0.05, 0.95),
        width: clamp(r.width, 0.05, 0.9),
      }));
    parsed.palette = (parsed.palette || []).filter((c) => /^#[0-9a-f]{3,8}$/i.test(c)).slice(0, 6);
    res.json(parsed);
  } catch (err) {
    console.error('[analyze]', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Analysis failed' });
  }
}

function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const body = fenced ? fenced[1] : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  return JSON.parse(body);
}
