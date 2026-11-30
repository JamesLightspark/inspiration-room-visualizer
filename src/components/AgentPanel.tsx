import { useState } from 'react';
import type { Product, Recommendation, Room } from '../types';
import { thumb } from '../lib/images';
import { money } from '../lib/util';

type Props = {
  room: Room;
  products: Map<string, Product>;
  caps: { analyze: boolean; render: boolean };
  analyzing: boolean;
  rendering: boolean;
  error: string | null;
  onAnalyze: () => void;
  onPlace: (recs: Recommendation[]) => void;
  onRender: (notes: string) => void;
  onShowRender: () => void;
};

export function AgentPanel(p: Props) {
  const [notes, setNotes] = useState('');
  const a = p.room.analysis;

  return (
    <section className="block agent">
      <div className="block-head">
        <h3>Design agent</h3>
        <span className="badge">AI</span>
      </div>

      {!a && (
        <p className="muted small">
          The agent studies your photo — style, palette, light and free floor space — then picks pieces from the catalog and
          places them for you.
        </p>
      )}

      <button className="btn primary wide" disabled={p.analyzing || !p.caps.analyze} onClick={p.onAnalyze}>
        {p.analyzing ? 'Studying your room…' : a ? 'Re-analyse room' : 'Analyse my room'}
      </button>
      {!p.caps.analyze && <p className="note">Add ANTHROPIC_API_KEY to .env to enable.</p>}

      {a && (
        <div className="analysis">
          <div className="facts">
            <div>
              <span className="muted small">Room</span>
              <strong>{a.roomType}</strong>
            </div>
            <div>
              <span className="muted small">Style</span>
              <strong>{a.style}</strong>
            </div>
          </div>
          {a.palette.length > 0 && (
            <div className="palette">
              {a.palette.map((c) => (
                <span key={c} style={{ background: c }} title={c} />
              ))}
            </div>
          )}
          <p className="small">{a.summary}</p>

          <div className="recs">
            {a.recommendations.map((r) => {
              const prod = p.products.get(r.id);
              if (!prod) return null;
              return (
                <div className="rec" key={r.id}>
                  <img src={thumb(prod.image, 120)} alt="" />
                  <div>
                    <div className="rec-name">{prod.name}</div>
                    <div className="muted small">{money(prod.price)}</div>
                    <div className="small">{r.reason}</div>
                  </div>
                  <button className="btn ghost tiny" onClick={() => p.onPlace([r])}>
                    Place
                  </button>
                </div>
              );
            })}
          </div>
          {a.recommendations.length > 1 && (
            <button className="btn wide" onClick={() => p.onPlace(a.recommendations)}>
              Place all {a.recommendations.length}
            </button>
          )}
        </div>
      )}

      <hr />

      <div className="block-head">
        <h3>Photoreal render</h3>
      </div>
      <p className="muted small">Turns your layout into a realistic photo: perspective, lighting and shadows matched to your room.</p>
      <textarea
        placeholder="Optional notes, e.g. “evening light, keep the plants”"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
      />
      <button
        className="btn primary wide"
        disabled={p.rendering || !p.caps.render || p.room.items.length === 0}
        onClick={() => p.onRender(notes)}
      >
        {p.rendering ? 'Rendering… (20–40s)' : 'Render my room'}
      </button>
      {!p.caps.render && <p className="note">Add GEMINI_API_KEY to .env to enable.</p>}
      {p.room.items.length === 0 && p.caps.render && <p className="note">Place at least one piece first.</p>}
      {p.room.render && (
        <button className="btn wide" onClick={p.onShowRender}>
          View latest render
        </button>
      )}
      {p.error && <p className="error">{p.error}</p>}
    </section>
  );
}
