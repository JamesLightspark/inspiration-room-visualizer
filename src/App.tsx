import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Placed, Product, Recommendation, Room } from './types';
import { api } from './lib/api';
import { readPhoto, shrinkDataUrl } from './lib/images';
import { composeRoom, download } from './lib/compose';
import { clamp, uid } from './lib/util';
import { CatalogPanel } from './components/CatalogPanel';
import { RoomStage } from './components/RoomStage';
import { Inspector } from './components/Inspector';
import { AgentPanel } from './components/AgentPanel';
import { Quote } from './components/Quote';
import { RenderView } from './components/RenderView';

const FLAT = new Set(['Rugs']);
/** Rough guess at how many inches of room a typical phone photo spans at mid-depth. */
const PHOTO_SPAN_IN = 190;

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [caps, setCaps] = useState({ analyze: false, render: false });
  const [busy, setBusy] = useState<{ analyze?: boolean; render?: boolean; export?: boolean }>({});
  const [error, setError] = useState<string | null>(null);
  const [showRender, setShowRender] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.catalog().then((c) => setProducts(c.products)).catch((e) => setLoadError(String(e.message || e)));
    api.health().then(setCaps).catch(() => undefined);
  }, []);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const room = rooms.find((r) => r.id === activeId) ?? null;
  const selItem = room?.items.find((i) => i.uid === selected) ?? null;

  const updateRoom = useCallback((id: string, fn: (r: Room) => Room) => {
    setRooms((rs) => rs.map((r) => (r.id === id ? fn(r) : r)));
  }, []);

  const addPhotos = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    const added: Room[] = [];
    for (const f of list) {
      try {
        const { src, w, h } = await readPhoto(f);
        const base = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        added.push({ id: uid(), name: base || `Room ${rooms.length + added.length + 1}`, src, natW: w, natH: h, items: [] });
      } catch {
        setError(`Couldn't read ${f.name}. HEIC photos need converting to JPEG first.`);
      }
    }
    if (added.length) {
      setRooms((rs) => [...rs, ...added]);
      setActiveId(added[0].id);
      setSelected(null);
    }
  };

  /** Nearer pieces (lower in the photo) draw in front; rugs always sit underneath. */
  const depthZ = (productId: string, y: number) => (FLAT.has(byId.get(productId)?.category ?? '') ? -1000 : 0) + y * 100;

  const makeItem = (p: Product, at: Partial<Placed>): Placed => {
    const flat = FLAT.has(p.category);
    const w = p.dims?.w ? clamp(p.dims.w / PHOTO_SPAN_IN, 0.08, 0.75) : 0.28;
    const item: Placed = {
      uid: uid(),
      productId: p.id,
      x: 0.5,
      y: flat ? 0.82 : 0.68,
      w,
      rot: 0,
      flip: false,
      squash: flat ? 0.42 : 1,
      cutout: true,
      shadow: !flat,
      z: 0,
      ...at,
    };
    item.z = depthZ(p.id, item.y);
    return item;
  };

  const addProduct = (productId: string, x?: number, y?: number) => {
    if (!room) return;
    const p = byId.get(productId);
    if (!p) return;
    const item = makeItem(p, x != null && y != null ? { x, y } : {});
    updateRoom(room.id, (r) => ({ ...r, items: [...r.items, item] }));
    setSelected(item.uid);
  };

  const changeItem = useCallback(
    (itemUid: string, patch: Partial<Placed>) => {
      if (!activeId) return;
      updateRoom(activeId, (r) => ({
        ...r,
        items: r.items.map((i) => {
          if (i.uid !== itemUid) return i;
          const next = { ...i, ...patch };
          if (patch.y !== undefined && !next.zLock) next.z = depthZ(next.productId, next.y);
          return next;
        }),
      }));
    },
    [activeId, updateRoom, byId],
  );

  const removeItem = (itemUid: string) => {
    if (!room) return;
    updateRoom(room.id, (r) => ({ ...r, items: r.items.filter((i) => i.uid !== itemUid) }));
    setSelected(null);
  };

  const duplicateItem = (it: Placed) => {
    if (!room) return;
    const y = clamp(it.y + 0.02, 0, 1);
    const copy = { ...it, uid: uid(), x: clamp(it.x + 0.04, 0, 1), y, z: it.zLock ? it.z + 0.5 : depthZ(it.productId, y) };
    updateRoom(room.id, (r) => ({ ...r, items: [...r.items, copy] }));
    setSelected(copy.uid);
  };

  const layer = (it: Placed, dir: 1 | -1) => {
    if (!room) return;
    const zs = room.items.map((i) => i.z);
    changeItem(it.uid, { z: dir > 0 ? Math.max(...zs) + 1 : Math.min(...zs) - 1, zLock: true });
  };

  const placeRecs = (recs: Recommendation[]) => {
    if (!room) return;
    const items = recs
      .map((r) => {
        const p = byId.get(r.id);
        return p ? makeItem(p, { x: r.x, y: r.y, w: r.width }) : null;
      })
      .filter((x): x is Placed => Boolean(x));
    updateRoom(room.id, (rm) => ({ ...rm, items: [...rm.items, ...items] }));
  };

  const analyze = async () => {
    if (!room) return;
    setBusy((b) => ({ ...b, analyze: true }));
    setError(null);
    try {
      const image = await shrinkDataUrl(room.src, 1400);
      const analysis = await api.analyze(image, room.name);
      updateRoom(room.id, (r) => ({ ...r, analysis }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy((b) => ({ ...b, analyze: false }));
    }
  };

  const renderRoom = async (notes: string) => {
    if (!room) return;
    setBusy((b) => ({ ...b, render: true }));
    setError(null);
    try {
      const [photo, layout] = await Promise.all([
        shrinkDataUrl(room.src, 1536),
        composeRoom(room, byId, { max: 1536, type: 'image/jpeg' }),
      ]);
      const { image } = await api.render({ room: photo, layout, productIds: room.items.map((i) => i.productId), notes });
      updateRoom(room.id, (r) => ({ ...r, render: image }));
      setShowRender(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy((b) => ({ ...b, render: false }));
    }
  };

  const exportLayout = async () => {
    if (!room) return;
    setBusy((b) => ({ ...b, export: true }));
    try {
      const url = await composeRoom(room, byId);
      download(url, `${room.name.replace(/\W+/g, '-').toLowerCase() || 'room'}-layout.png`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy((b) => ({ ...b, export: false }));
    }
  };

  const removeRoom = (id: string) => {
    const next = rooms.filter((r) => r.id !== id);
    setRooms(next);
    if (activeId === id) setActiveId(next[0]?.id ?? null);
    setSelected(null);
  };

  // Keyboard: delete, nudge, deselect
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea')) return;
      if (!selItem) return;
      const step = e.shiftKey ? 0.02 : 0.004;
      const moves: Record<string, Partial<Placed>> = {
        ArrowLeft: { x: selItem.x - step },
        ArrowRight: { x: selItem.x + step },
        ArrowUp: { y: selItem.y - step },
        ArrowDown: { y: selItem.y + step },
      };
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeItem(selItem.uid);
      } else if (e.key === 'Escape') setSelected(null);
      else if (moves[e.key]) {
        e.preventDefault();
        changeItem(selItem.uid, moves[e.key]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div
      className="app"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          addPhotos(e.dataTransfer.files);
        }
      }}
    >
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">Room Studio</span>
          <span className="brand-sub">with the INspiration Furniture catalog</span>
        </div>
        <nav className="rooms">
          {rooms.map((r) => (
            <div key={r.id} className={`room-tab${r.id === activeId ? ' is-on' : ''}`}>
              <div
                className="room-tab-main"
                onClick={() => {
                  setActiveId(r.id);
                  setSelected(null);
                }}
              >
                <img src={r.src} alt="" />
                <input
                  value={r.name}
                  onChange={(e) => updateRoom(r.id, (x) => ({ ...x, name: e.target.value }))}
                  aria-label="Room name"
                />
              </div>
              <button className="room-tab-x" onClick={() => removeRoom(r.id)} title="Remove room">
                ×
              </button>
            </div>
          ))}
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>
            + Add room photo
          </button>
        </nav>
        <div className="actions">
          <button className="btn" disabled={!room || !room.items.length || busy.export} onClick={exportLayout}>
            {busy.export ? 'Exporting…' : 'Download layout'}
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addPhotos(e.target.files);
            e.target.value = '';
          }}
        />
      </header>

      <main className="layout">
        <CatalogPanel products={products} disabled={!room} onAdd={(id) => addProduct(id)} />

        <section className="center">
          {loadError && <p className="error">Catalog failed to load: {loadError}</p>}
          {room ? (
            <>
              <RoomStage
                room={room}
                products={byId}
                selected={selected}
                onSelect={setSelected}
                onChangeItem={changeItem}
                onDropProduct={(id, x, y) => addProduct(id, x, y)}
              />
              <p className="hint">
                Drag pieces from the catalog into the photo · drag to move · corner to resize · top dot to rotate · arrows nudge · Delete removes
              </p>
            </>
          ) : (
            <Empty onPick={() => fileRef.current?.click()} />
          )}
        </section>

        <aside className="panel side">
          {room ? (
            <>
              {selItem && byId.get(selItem.productId) && (
                <Inspector
                  item={selItem}
                  product={byId.get(selItem.productId)!}
                  onChange={(patch) => changeItem(selItem.uid, patch)}
                  onRemove={() => removeItem(selItem.uid)}
                  onDuplicate={() => duplicateItem(selItem)}
                  onLayer={(d) => layer(selItem, d)}
                />
              )}
              <AgentPanel
                room={room}
                products={byId}
                caps={caps}
                analyzing={!!busy.analyze}
                rendering={!!busy.render}
                error={error}
                onAnalyze={analyze}
                onPlace={placeRecs}
                onRender={renderRoom}
                onShowRender={() => setShowRender(true)}
              />
              <Quote room={room} products={byId} />
            </>
          ) : (
            <section className="block">
              <h3>How it works</h3>
              <ol className="steps">
                <li><strong>Upload</strong> a photo of each room — straight-on, good daylight, floor visible.</li>
                <li><strong>Place</strong> pieces yourself, or let the design agent suggest and position them.</li>
                <li><strong>Render</strong> a photoreal version, download it, and see the total.</li>
              </ol>
              {error && <p className="error">{error}</p>}
            </section>
          )}
        </aside>
      </main>

      {showRender && room?.render && (
        <RenderView before={room.src} after={room.render} name={room.name} onClose={() => setShowRender(false)} />
      )}
    </div>
  );
}

function Empty({ onPick }: { onPick: () => void }) {
  return (
    <div className="empty" onClick={onPick} role="button" tabIndex={0}>
      <div className="empty-inner">
        <h1>See it in your home before it arrives.</h1>
        <p>Drop photos of your rooms here, or click to choose. Your photos stay in your browser unless you ask the AI to analyse or render them.</p>
        <span className="btn primary">Upload room photos</span>
        <span className="muted small">JPEG or PNG · several rooms at once is fine</span>
      </div>
    </div>
  );
}
