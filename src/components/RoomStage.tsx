import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Placed, Product, Room } from '../types';
import { prepareProductImage, type Prepared } from '../lib/images';
import { clamp, dragWith } from '../lib/util';

type Props = {
  room: Room;
  products: Map<string, Product>;
  selected: string | null;
  onSelect: (uid: string | null) => void;
  onChangeItem: (uid: string, patch: Partial<Placed>) => void;
  onDropProduct: (productId: string, x: number, y: number) => void;
};

export function RoomStage({ room, products, selected, onSelect, onChangeItem, onDropProduct }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [dropping, setDropping] = useState(false);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      const aspect = room.natW / room.natH;
      let w = width;
      let h = w / aspect;
      if (h > height) {
        h = height;
        w = h * aspect;
      }
      setSize({ w: Math.floor(w), h: Math.floor(h) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [room.natW, room.natH]);

  const items = [...room.items].sort((a, b) => a.z - b.z);

  return (
    <div
      className={`stage-wrap${dropping ? ' is-dropping' : ''}`}
      ref={wrapRef}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('text/product-id')) {
          e.preventDefault();
          setDropping(true);
        }
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        setDropping(false);
        const id = e.dataTransfer.getData('text/product-id');
        const rect = stageRef.current?.getBoundingClientRect();
        if (!id || !rect) return;
        e.preventDefault();
        onDropProduct(
          id,
          clamp((e.clientX - rect.left) / rect.width, 0.05, 0.95),
          clamp((e.clientY - rect.top) / rect.height, 0.05, 0.95),
        );
      }}
    >
      <div
        className="stage"
        ref={stageRef}
        style={{ width: size.w, height: size.h }}
        onPointerDown={() => onSelect(null)}
      >
        <img className="stage-photo" src={room.src} alt={room.name} draggable={false} />
        {size.w > 0 &&
          items.map((it) => {
            const p = products.get(it.productId);
            if (!p) return null;
            return (
              <StageItem
                key={it.uid}
                item={it}
                product={p}
                stage={size}
                stageRef={stageRef}
                selected={selected === it.uid}
                onSelect={() => onSelect(it.uid)}
                onChange={(patch) => onChangeItem(it.uid, patch)}
              />
            );
          })}
      </div>
    </div>
  );
}

function usePrepared(url: string, cutout: boolean) {
  const [prepared, setPrepared] = useState<Prepared | 'failed' | null>(null);
  useEffect(() => {
    let alive = true;
    prepareProductImage(url, cutout)
      .then((p) => alive && setPrepared(p))
      .catch(() => alive && setPrepared('failed'));
    return () => {
      alive = false;
    };
  }, [url, cutout]);
  return prepared;
}

type ItemProps = {
  item: Placed;
  product: Product;
  stage: { w: number; h: number };
  stageRef: React.RefObject<HTMLDivElement>;
  selected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<Placed>) => void;
};

function StageItem({ item, product, stage, stageRef, selected, onSelect, onChange }: ItemProps) {
  const state = usePrepared(product.image, item.cutout);
  const prepared = state && state !== 'failed' ? state : null;
  const wPx = item.w * stage.w;
  const hPx = (prepared ? wPx / prepared.aspect : wPx * 0.6) * item.squash;

  const centre = () => {
    const r = stageRef.current!.getBoundingClientRect();
    return { cx: r.left + item.x * r.width, cy: r.top + item.y * r.height };
  };

  const startMove = (e: React.PointerEvent) => {
    onSelect();
    const sx = e.clientX, sy = e.clientY, x0 = item.x, y0 = item.y;
    dragWith(e, (ev) =>
      onChange({
        x: clamp(x0 + (ev.clientX - sx) / stage.w, -0.2, 1.2),
        y: clamp(y0 + (ev.clientY - sy) / stage.h, -0.2, 1.2),
      }),
    );
  };

  const startResize = (e: React.PointerEvent) => {
    const { cx, cy } = centre();
    const d0 = Math.hypot(e.clientX - cx, e.clientY - cy) || 1;
    const w0 = item.w;
    dragWith(e, (ev) => onChange({ w: clamp((w0 * Math.hypot(ev.clientX - cx, ev.clientY - cy)) / d0, 0.03, 1.6) }));
  };

  const startRotate = (e: React.PointerEvent) => {
    const { cx, cy } = centre();
    const a0 = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
    const r0 = item.rot;
    dragWith(e, (ev) => {
      let r = r0 + (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI - a0;
      if (ev.shiftKey) r = Math.round(r / 15) * 15;
      onChange({ rot: ((r + 540) % 360) - 180 });
    });
  };

  return (
    <div
      className={`item${selected ? ' is-selected' : ''}`}
      style={{
        left: item.x * stage.w - wPx / 2,
        top: item.y * stage.h - hPx / 2,
        width: wPx,
        height: hPx,
        transform: `rotate(${item.rot}deg)`,
      }}
      onPointerDown={startMove}
      title={product.name}
    >
      {prepared ? (
        <img
          src={prepared.src}
          alt={product.name}
          draggable={false}
          style={{
            transform: item.flip ? 'scaleX(-1)' : undefined,
            filter: item.shadow
              ? `drop-shadow(0 ${Math.max(3, hPx * 0.04)}px ${Math.max(5, wPx * 0.035)}px rgba(0,0,0,.38))`
              : undefined,
          }}
        />
      ) : (
        <div className="item-loading">{state === 'failed' ? `${product.name} — image unavailable` : 'Preparing…'}</div>
      )}
      {selected && (
        <>
          <span className="handle handle-resize" onPointerDown={startResize} title="Drag to resize" />
          <span className="handle handle-rotate" onPointerDown={startRotate} title="Drag to rotate (Shift snaps)" />
        </>
      )}
    </div>
  );
}
