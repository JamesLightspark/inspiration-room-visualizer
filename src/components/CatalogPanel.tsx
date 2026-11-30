import { useMemo, useState } from 'react';
import type { Product } from '../types';
import { thumb } from '../lib/images';
import { money } from '../lib/util';

type Props = {
  products: Product[];
  disabled: boolean;
  onAdd: (productId: string) => void;
};

export function CatalogPanel({ products, disabled, onAdd }: Props) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');

  const categories = useMemo(() => ['All', ...Array.from(new Set(products.map((p) => p.category))).sort()], [products]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return products.filter(
      (p) =>
        (cat === 'All' || p.category === cat) &&
        (!needle || `${p.name} ${p.brand ?? ''} ${p.category}`.toLowerCase().includes(needle)),
    );
  }, [products, q, cat]);

  return (
    <aside className="panel catalog">
      <div className="panel-head">
        <h2>Catalog</h2>
        <span className="muted">{products.length} pieces</span>
      </div>
      <input className="search" placeholder="Search sofas, marble, Natuzzi…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">
        {categories.map((c) => (
          <button key={c} className={`chip${c === cat ? ' is-on' : ''}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="grid">
        {shown.map((p) => (
          <div
            key={p.id}
            className={`card${disabled ? ' is-disabled' : ''}`}
            draggable={!disabled}
            onDragStart={(e) => {
              e.dataTransfer.setData('text/product-id', p.id);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => !disabled && onAdd(p.id)}
            title={disabled ? 'Upload a room photo first' : 'Click or drag into your room'}
          >
            <div className="card-img">
              <img src={thumb(p.image)} alt={p.name} loading="lazy" />
            </div>
            <div className="card-body">
              <div className="card-name">{p.name}</div>
              <div className="card-meta">
                <span className="price">{money(p.price)}</span>
                {p.wasPrice && <s className="muted">{money(p.wasPrice)}</s>}
              </div>
              {p.brand && <div className="muted small">{p.brand}</div>}
            </div>
          </div>
        ))}
        {shown.length === 0 && <p className="muted">No matches.</p>}
      </div>
    </aside>
  );
}
