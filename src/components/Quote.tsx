import type { Product, Room } from '../types';
import { money } from '../lib/util';

export function Quote({ room, products }: { room: Room; products: Map<string, Product> }) {
  const counts = new Map<string, number>();
  room.items.forEach((i) => counts.set(i.productId, (counts.get(i.productId) || 0) + 1));
  const lines = [...counts.entries()]
    .map(([id, qty]) => ({ p: products.get(id)!, qty }))
    .filter((l) => l.p);
  const total = lines.reduce((s, l) => s + l.p.price * l.qty, 0);

  return (
    <section className="block">
      <div className="block-head">
        <h3>In this room</h3>
        <span className="muted small">{room.items.length} pieces</span>
      </div>
      {lines.length === 0 ? (
        <p className="muted small">Nothing placed yet.</p>
      ) : (
        <>
          <ul className="quote">
            {lines.map(({ p, qty }) => (
              <li key={p.id}>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {p.name}
                </a>
                <span>
                  {qty > 1 && <em>{qty} × </em>}
                  {money(p.price * qty)}
                </span>
              </li>
            ))}
          </ul>
          <div className="total">
            <span>Estimated total</span>
            <strong>{money(total)}</strong>
          </div>
          <p className="muted small">Prices in CAD from inspirationfurniture.ca; taxes and delivery extra.</p>
        </>
      )}
    </section>
  );
}
