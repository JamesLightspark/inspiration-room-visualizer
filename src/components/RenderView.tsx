import { useState } from 'react';
import { download } from '../lib/compose';

/** Before/after comparison of the original photo and the photoreal render. */
export function RenderView({ before, after, name, onClose }: { before: string; after: string; name: string; onClose: () => void }) {
  const [pos, setPos] = useState(50);
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>{name} — photoreal render</h3>
          <div className="row">
            <button className="btn" onClick={() => download(after, `${name.replace(/\W+/g, '-').toLowerCase()}-render.png`)}>
              Download
            </button>
            <button className="btn ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        <div className="compare">
          <img src={after} alt="Render" />
          <div className="compare-before" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
            <img src={before} alt="Original" />
          </div>
          <div className="compare-line" style={{ left: `${pos}%` }} />
          <span className="compare-tag left">Before</span>
          <span className="compare-tag right">After</span>
          <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} />
        </div>
      </div>
    </div>
  );
}
