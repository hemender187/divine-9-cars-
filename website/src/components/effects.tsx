import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { logoUrl } from '@/components/Logo';

const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

/** Thin gold bar at the very top showing how far down the page you are. */
export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const h = document.documentElement.scrollHeight - window.innerHeight;
        if (bar.current) bar.current.style.transform = `scaleX(${h > 0 ? Math.min(1, window.scrollY / h) : 0})`;
      });
    };
    on(); window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf); };
  }, []);
  return <div ref={bar} aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px] origin-left scale-x-0 bg-gradient-to-r from-[#A8823C] via-[#F3D98B] to-[#A8823C] shadow-[0_0_12px_rgba(217,188,120,0.8)]" />;
}

/** Floating gold dust particles (canvas), for dark sections. Pauses when off screen. */
export function GoldDust({ className = '', density = 70 }: { className?: string; density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c || reduceMotion()) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0, h = 0, raf = 0, visible = true;
    const count = window.innerWidth < 640 ? Math.round(density / 2) : density;
    const P = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, s: 0.08 + Math.random() * 0.35, a: Math.random() * Math.PI * 2, tw: 0.5 + Math.random() * 1.5 }));
    const size = () => { const b = c.getBoundingClientRect(); w = b.width; h = b.height; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size();
    const ro = new ResizeObserver(size); ro.observe(c);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } }); io.observe(c);
    let t = 0;
    function draw() {
      if (!visible) return;
      t += 1 / 60;
      ctx!.clearRect(0, 0, w, h);
      for (const p of P) {
        p.y -= p.s / h * 1.2; p.x += Math.sin(t * 0.6 + p.a) * 0.0004;
        if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        const alpha = 0.35 + 0.45 * Math.abs(Math.sin(t * p.tw + p.a));
        const g = ctx!.createRadialGradient(p.x * w, p.y * h, 0, p.x * w, p.y * h, p.r * 4);
        g.addColorStop(0, `rgba(243,217,139,${alpha})`); g.addColorStop(1, 'rgba(243,217,139,0)');
        ctx!.fillStyle = g; ctx!.beginPath(); ctx!.arc(p.x * w, p.y * h, p.r * 4, 0, Math.PI * 2); ctx!.fill();
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [density]);
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}

/** Soft spotlight that follows the mouse inside its parent (desktop only). */
export function CursorGlow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; const parent = el?.parentElement;
    if (!el || !parent || !finePointer() || reduceMotion()) return;
    const move = (e: PointerEvent) => {
      const b = parent.getBoundingClientRect();
      el.style.opacity = '1';
      el.style.background = `radial-gradient(520px circle at ${e.clientX - b.left}px ${e.clientY - b.top}px, rgba(217,188,120,0.16), transparent 60%)`;
    };
    const leave = () => { el.style.opacity = '0'; };
    parent.addEventListener('pointermove', move); parent.addEventListener('pointerleave', leave);
    return () => { parent.removeEventListener('pointermove', move); parent.removeEventListener('pointerleave', leave); };
  }, []);
  return <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 -z-[5] opacity-0 transition-opacity duration-500" />;
}

/** 3D tilt + light glare that follows the mouse (desktop only). */
export function Tilt({ children, className = '', max = 7, style }: { children: ReactNode; className?: string; max?: number; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const enabled = useRef(false);
  useEffect(() => { enabled.current = finePointer() && !reduceMotion(); }, []);
  const move = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current; if (!el || !enabled.current) return;
    const b = el.getBoundingClientRect();
    const px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
    el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * max}deg) rotateY(${(px - 0.5) * max}deg) translateY(-6px)`;
    el.style.setProperty('--gx', `${px * 100}%`); el.style.setProperty('--gy', `${py * 100}%`); el.style.setProperty('--go', '1');
  };
  const leave = () => { const el = ref.current; if (!el) return; el.style.transform = ''; el.style.setProperty('--go', '0'); };
  return (
    <div ref={ref} onMouseMove={move} onMouseLeave={leave} style={style}
      className={`tilt relative transition-transform duration-300 ease-out will-change-transform [transform-style:preserve-3d] ${className}`}>
      {children}
      <span aria-hidden className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] opacity-[var(--go,0)] transition-opacity duration-300 [background:radial-gradient(400px_circle_at_var(--gx,50%)_var(--gy,50%),rgba(255,255,255,0.28),transparent_45%)]" />
    </div>
  );
}

/** Big outlined words scrolling sideways — a luxury divider strip. */
export function WordStrip({ words }: { words: string[] }) {
  const row = [...words, ...words, ...words, ...words];
  return (
    <div aria-hidden className="relative overflow-hidden border-y border-[#D9BC78]/20 bg-[#070D24] py-6">
      <div className="marquee-track gap-10 [animation-duration:45s]">
        {row.map((w, i) => (
          <span key={i} className="flex shrink-0 items-center gap-10 whitespace-nowrap text-4xl font-extrabold uppercase tracking-tight sm:text-6xl">
            <span className={i % 2 ? 'text-outline-gold' : 'bg-gradient-to-r from-[#F3E9CF] via-[#D9BC78] to-[#A8823C] bg-clip-text text-transparent'}>{w}</span>
            <span className="text-2xl text-[#D9BC78]">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ───────────── Christmas & New Year (shows automatically 1 Dec – 6 Jan) ───────────── */
export function isFestiveSeason(d = new Date()) {
  const m = d.getMonth(), day = d.getDate();
  return (m === 11 && day >= 1) || (m === 0 && day <= 6);
}

/** Gentle snowfall over the whole page. Never blocks clicks. */
export function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c || reduceMotion()) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0, h = 0, raf = 0;
    const n = window.innerWidth < 640 ? 45 : 110;
    const F = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3, s: 0.4 + Math.random() * 1.1, sway: Math.random() * Math.PI * 2, o: 0.5 + Math.random() * 0.5 }));
    const size = () => { w = window.innerWidth; h = window.innerHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); window.addEventListener('resize', size);
    let t = 0;
    const draw = () => {
      if (document.hidden) { raf = requestAnimationFrame(draw); return; }
      t += 0.016; ctx.clearRect(0, 0, w, h);
      for (const f of F) {
        f.y += f.s / h; f.x += Math.sin(t + f.sway) * 0.0006;
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        ctx.beginPath(); ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${f.o})`; ctx.shadowColor = 'rgba(90,120,190,0.9)'; ctx.shadowBlur = 6; ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[85] h-screen w-screen" />;
}

/** Festive greeting strip at the very top; visitors can close it. */
export function FestiveBar() {
  const key = `d9-xmas-${new Date().getFullYear()}`;
  const [show, setShow] = useState(() => { try { return localStorage.getItem(key) !== '1'; } catch { return true; } });
  if (!show) return null;
  const year = new Date().getMonth() === 0 ? new Date().getFullYear() : new Date().getFullYear() + 1;
  return (
    <div className="festive-bar relative overflow-hidden bg-gradient-to-r from-[#7A0F1B] via-[#B3122A] to-[#7A0F1B] px-10 py-2 text-center text-[13px] font-semibold text-white sm:text-sm">
      <span className="mr-2">🎄</span>Merry Christmas &amp; Happy New Year {year} from <span className="text-[#F3D98B]">The Divine 9 Cars</span><span className="ml-2">✨</span>
      <button type="button" aria-label="Close" onClick={() => { setShow(false); try { localStorage.setItem(key, '1'); } catch { /* ignore */ } }}
        className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-white/80 hover:bg-white/15 hover:text-white">✕</button>
    </div>
  );
}

/** Twinkling fairy lights hanging along the bottom edge of the header. */
export function FairyLights() {
  const colors = ['#FF4D4D', '#FFD54A', '#4DD27A', '#4DA6FF', '#FF7AD9'];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 -bottom-[9px] flex h-[12px] justify-between overflow-hidden px-2">
      {Array.from({ length: 40 }, (_, i) => (
        <span key={i} className={`fairy-bulb mt-[3px] h-[8px] w-[8px] rounded-full ${i % 2 ? "hidden sm:block" : ""}`} style={{ background: colors[i % colors.length], color: colors[i % colors.length], animationDelay: `${(i % 5) * 0.35}s` }} />
      ))}
    </div>
  );
}

/** Small Santa hat that sits on the logo. */
export function SantaHat() {
  return (
    <svg aria-hidden viewBox="0 0 64 48" className="pointer-events-none absolute -left-2 -top-4 h-7 w-9 -rotate-[18deg] drop-shadow">
      <path d="M8 38 C14 14 34 2 50 10 C56 13 58 22 54 30 C48 24 40 22 34 26 Z" fill="#C8102E" />
      <rect x="4" y="34" width="40" height="10" rx="5" fill="#fff" />
      <circle cx="55" cy="32" r="6" fill="#fff" />
    </svg>
  );
}

/** Spinning 3D gold coin with the logo on both faces. */
export function Coin3D({ size = 140, className = '' }: { size?: number; className?: string }) {
  const edge = 14; // coin thickness in px, built from stacked rings
  const logo = (
    <span className="absolute inset-[6%] overflow-hidden rounded-full bg-white">
      <img src={logoUrl} alt="" className="h-full w-full object-cover" draggable={false} />
    </span>
  );
  return (
    <div aria-hidden className={`coin3d-stage pointer-events-none select-none ${className}`} style={{ width: size, height: size }}>
      <div className="coin3d h-full w-full">
        {Array.from({ length: edge }, (_, i) => (
          <span key={i} style={{ transform: `translateZ(${i - edge / 2}px)`, background: i % 2 ? '#B8913F' : '#A8823C' }} />
        ))}
        <span className="coin3d-face bg-gradient-to-br from-[#F3E9CF] via-[#D9BC78] to-[#8C6A2C]" style={{ transform: `translateZ(${edge / 2}px)` }}>{logo}</span>
        <span className="coin3d-face bg-gradient-to-br from-[#F3E9CF] via-[#D9BC78] to-[#8C6A2C]" style={{ transform: `rotateY(180deg) translateZ(${edge / 2}px)` }}>{logo}</span>
      </div>
      <div className="mx-auto mt-4 h-3 w-3/4 rounded-full bg-black/30 blur-md" />
    </div>
  );
}
