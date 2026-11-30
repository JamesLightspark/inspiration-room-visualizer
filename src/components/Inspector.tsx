import type { Placed, Product } from '../types';
import { money } from '../lib/util';

type Props = {
  item: Placed;
  product: Product;
  onChange: (patch: Partial<Placed>) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onLayer: (dir: 1 | -1) => void;
};

export function Inspector({ item, product, onChange, onRemove, onDuplicate, onLayer }: Props) {
  const d = product.dims;
  return (
    <section className="block">
      <div className="block-head">
        <h3>{product.name}</h3>
        <a href={product.url} target="_blank" rel="noreferrer" className="link">
          View ↗
        </a>
      </div>
      <p className="muted small">
        {[product.brand, money(product.price), d && [d.w && `${d.w}″W`, d.d && `${d.d}″D`, d.h && `${d.h}″H`].filter(Boolean).join(' × ')]
          .filter(Boolean)
          .join(' · ')}
      </p>

      <Slider label="Size" value={item.w} min={0.03} max={1.2} step={0.005} onChange={(w) => onChange({ w })} fmt={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Rotate" value={item.rot} min={-180} max={180} step={1} onChange={(rot) => onChange({ rot })} fmt={(v) => `${Math.round(v)}°`} />
      <Slider
        label="Floor depth"
        hint="Flatten rugs and tables onto the floor"
        value={item.squash}
        min={0.25}
        max={1}
        step={0.01}
        onChange={(squash) => onChange({ squash })}
        fmt={(v) => `${Math.round(v * 100)}%`}
      />

      <div className="toggles">
        <Toggle label="Remove background" on={item.cutout} onChange={(cutout) => onChange({ cutout })} />
        <Toggle label="Shadow" on={item.shadow} onChange={(shadow) => onChange({ shadow })} />
        <Toggle label="Mirror" on={item.flip} onChange={(flip) => onChange({ flip })} />
      </div>

      <div className="row">
        <button className="btn ghost" onClick={() => onLayer(-1)}>Send back</button>
        <button className="btn ghost" onClick={() => onLayer(1)}>Bring forward</button>
      </div>
      <div className="row">
        <button className="btn ghost" onClick={onDuplicate}>Duplicate</button>
        <button className="btn danger" onClick={onRemove}>Remove</button>
      </div>
    </section>
  );
}

function Slider(props: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  fmt: (v: number) => string;
}) {
  return (
    <label className="slider" title={props.hint}>
      <span>
        {props.label} <em>{props.fmt(props.value)}</em>
      </span>
      <input type="range" min={props.min} max={props.max} step={props.step} value={props.value} onChange={(e) => props.onChange(Number(e.target.value))} />
    </label>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className={`toggle${on ? ' is-on' : ''}`} onClick={() => onChange(!on)} aria-pressed={on}>
      <span className="dot" /> {label}
    </button>
  );
}
