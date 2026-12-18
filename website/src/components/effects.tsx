import { useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react';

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
