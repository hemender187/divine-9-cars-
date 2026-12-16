import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Adds "is-visible" to every [data-reveal] element when it scrolls into view (fade/slide-up effect).
 * Watches the page for elements added later (e.g. cars that load after the page).
 */
export function useScrollReveal() {
  const { pathname } = useLocation();
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) {
      document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-visible'));
      return;
    }
    // Toggle every time: fade in when an element enters the screen, reset when it leaves,
    // so the effect plays again whether the visitor scrolls down or back up.
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const el = e.target;
        if (e.isIntersecting) { el.classList.add('is-visible'); continue; }
        el.classList.remove('is-visible', 'reveal-instant');
        // Left through the top (visitor scrolled down past it) → it will come back from above.
        el.classList.toggle('reveal-above', e.boundingClientRect.top < 0);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    const seen = new WeakSet<Element>();
    // For the first moment after a page opens, anything already on screen is shown instantly (no fade).
    const openedAt = performance.now();
    const scan = () => document.querySelectorAll('[data-reveal]').forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      if (performance.now() - openedAt < 1200) {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('reveal-instant', 'is-visible');
      }
      io.observe(el);
    });
    scan();
    const mo = new MutationObserver(() => scan());
    mo.observe(document.body, { childList: true, subtree: true });
    // Safety net: never leave content hidden.
    const t = window.setTimeout(() => document.querySelectorAll('[data-reveal]').forEach((el) => {
      const r = el.getBoundingClientRect(); if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('is-visible');
    }), 1500);
    return () => { io.disconnect(); mo.disconnect(); window.clearTimeout(t); };
  }, [pathname]);
}
