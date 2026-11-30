export const uid = () => Math.random().toString(36).slice(2, 10);

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const fmt = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
export const money = (n: number) => fmt.format(n);

/** Track a pointer drag on window until release. */
export function dragWith(
  e: React.PointerEvent,
  onMove: (ev: PointerEvent) => void,
  onEnd?: () => void,
) {
  e.preventDefault();
  e.stopPropagation();
  const move = (ev: PointerEvent) => onMove(ev);
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    onEnd?.();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}
