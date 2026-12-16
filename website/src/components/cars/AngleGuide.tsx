import { AlertTriangle, Armchair, DoorOpen, Footprints, Gauge, LifeBuoy, PanelTop, Sofa, Sun } from 'lucide-react';
import type { PhotoView } from '@/lib/constants';

/**
 * Small picture showing which angle/part to photograph.
 * Exterior: car seen from above (front at the top) with a camera where the seller should stand,
 * or the part to shoot highlighted in gold. Interior: an icon of the part.
 */
const GOLD = '#C9A24E';
const CAM: Partial<Record<PhotoView, [number, number]>> = {
  front: [60, 7], front_right: [101, 12], right: [111, 60], rear_right: [101, 108],
  rear: [60, 113], rear_left: [19, 108], left: [9, 60], front_left: [19, 12],
  tyre_rf: [100, 34], tyre_rr: [100, 86], tyre_lr: [20, 86], tyre_lf: [20, 34],
};
const WHEEL: Partial<Record<PhotoView, [number, number]>> = { tyre_rf: [79, 27], tyre_rr: [79, 79], tyre_lr: [35, 79], tyre_lf: [35, 27] };
const ICON: Partial<Record<PhotoView, typeof Gauge>> = {
  steering: LifeBuoy, odometer: Gauge, pedals: Footprints, driver_seat: Armchair, dashboard: PanelTop,
  rear_seat: Sofa, sunroof: Sun, door_trims: DoorOpen, damage: AlertTriangle,
};

function Camera({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <line x1={x} y1={y} x2={60 + (x - 60) * 0.42} y2={60 + (y - 60) * 0.42} stroke={GOLD} strokeWidth="1.6" strokeDasharray="3 2.5" />
      <g transform={`translate(${x - 7} ${y - 5})`}>
        <rect width="14" height="10" rx="2.5" fill="#1E2D5C" />
        <rect x="4" y="-2" width="5" height="3" rx="1" fill="#1E2D5C" />
        <circle cx="7" cy="5" r="2.8" fill={GOLD} />
      </g>
    </g>
  );
}

export function AngleGuide({ view, className }: { view: PhotoView; className?: string }) {
  const Icon = ICON[view];
  if (Icon) {
    return (
      <div className={className}>
        <div className="grid h-full w-full place-items-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-[#1E2D5C]/10 ring-2 ring-[#C9A24E]/60"><Icon className="h-8 w-8 text-[#1E2D5C]" aria-hidden /></span>
        </div>
      </div>
    );
  }
  const hi = (v: PhotoView[]) => (v.includes(view) ? GOLD : 'none');
  const cam = CAM[view];
  const wheel = WHEEL[view];
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      {/* wheels */}
      {[[35, 27], [79, 27], [35, 79], [79, 79]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="6" height="14" rx="2" fill={wheel && wheel[0] === x && wheel[1] === y ? GOLD : '#1E2D5C'} />
      ))}
      {/* body */}
      <rect x="40" y="16" width="40" height="88" rx="15" fill="#fff" stroke="#1E2D5C" strokeWidth="2" />
      {/* bonnet, roof, boot zones */}
      <path d="M43 40 L77 40 L77 30 Q77 19 60 19 Q43 19 43 30 Z" fill={hi(['bonnet', 'bonnet_open', 'engine'])} opacity="0.85" />
      <rect x="45" y="48" width="30" height="28" rx="4" fill={hi(['roof'])} stroke="#1E2D5C" strokeWidth="1.2" opacity="0.9" />
      <path d="M43 84 L77 84 L77 91 Q77 101 60 101 Q43 101 43 91 Z" fill={hi(['dicky_door', 'boot_open', 'boot_floor', 'spare_tyre'])} opacity="0.85" />
      {/* windscreen and rear glass */}
      <path d="M45 46 Q60 38 75 46" fill="none" stroke="#1E2D5C" strokeWidth="1.6" />
      <path d="M45 79 Q60 85 75 79" fill="none" stroke="#1E2D5C" strokeWidth="1.6" />
      {/* lights so the front is obvious */}
      <rect x="45" y="18" width="7" height="2.5" rx="1" fill="#F4D58D" /><rect x="68" y="18" width="7" height="2.5" rx="1" fill="#F4D58D" />
      <rect x="45" y="100" width="7" height="2.5" rx="1" fill="#E05555" /><rect x="68" y="100" width="7" height="2.5" rx="1" fill="#E05555" />
      {/* opened lids */}
      {view === 'bonnet_open' && <path d="M42 19 L60 4 L78 19" fill="none" stroke={GOLD} strokeWidth="2" />}
      {view === 'boot_open' && <path d="M42 101 L60 116 L78 101" fill="none" stroke={GOLD} strokeWidth="2" />}
      {view === 'engine' && <g transform="translate(60 30)"><circle r="6" fill="#1E2D5C" /><circle r="2.4" fill={GOLD} /></g>}
      {view === 'spare_tyre' && <circle cx="60" cy="92" r="6" fill="#1E2D5C" stroke="#fff" strokeWidth="1.5" />}
      {view === 'boot_floor' && <path d="M47 87 L73 87 M47 91 L73 91 M49 95 L71 95" stroke="#1E2D5C" strokeWidth="1.2" />}
      {/* labels */}
      {cam && <Camera x={cam[0]} y={cam[1]} />}
    </svg>
  );
}
