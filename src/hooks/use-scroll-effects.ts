import { useEffect } from 'react';

/**
 * Scroll-driven effects for the landing page:
 *  - [data-reveal]      fades/slides in once when entering the viewport (stagger with --reveal-delay)
 *  - [data-count]       counts up to its target value when revealed
 *  - --scroll-y/--hero-progress on <html> drive parallax and the top progress bar
 * Everything is skipped when the user prefers reduced motion.
 */
export function useScrollEffects() {
  useEffect(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.classList.add('js-motion');

    const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#.(@%';
    const scramble = (el: HTMLElement) => {
      if (el.dataset.scrambled) return;
      el.dataset.scrambled = '1';
      const finalText = el.dataset.scramble ?? el.textContent ?? '';
      if (reduce) { el.textContent = finalText; return; }
      const frames = 22;
      let frame = 0;
      const step = () => {
        frame += 1;
        const out = finalText.split('').map((ch, i) => {
          if (ch === ' ') return ch;
          return frame > 6 + (i / finalText.length) * (frames - 6) ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }).join('');
        el.textContent = out;
        if (frame < frames) setTimeout(step, 36);
        else el.textContent = finalText;
      };
      step();
    };

    const revealed = (el: Element) => {
      el.classList.add('is-visible');
      el.querySelectorAll<HTMLElement>('[data-scramble]').forEach(scramble);
      el.querySelectorAll<HTMLElement>('[data-count]').forEach(animateCount);
      if (el instanceof HTMLElement && el.dataset.count !== undefined) animateCount(el);
    };

    const animateCount = (el: HTMLElement) => {
      if (el.dataset.counted) return;
      el.dataset.counted = '1';
      const target = Number(el.dataset.count);
      const decimals = Number(el.dataset.decimals ?? 0);
      const suffix = el.dataset.suffix ?? '';
      if (reduce || Number.isNaN(target)) {
        el.textContent = `${target.toFixed(decimals)}${suffix}`;
        return;
      }
      const start = performance.now();
      const duration = 1200;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = `${(target * eased).toFixed(decimals)}${suffix}`;
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    const targets = Array.from(document.querySelectorAll('[data-reveal]'));
    let observer: IntersectionObserver | undefined;
    if (reduce || !('IntersectionObserver' in window)) {
      targets.forEach(revealed);
    } else {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            revealed(entry.target);
            observer?.unobserve(entry.target);
          }
        },
        { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
      );
      targets.forEach((el) => observer!.observe(el));
    }

    // Shadow zone: a pinned dark dimension below the hero. Scrolling falls in, dives through a vortex, then climbs out.
    const zone = document.querySelector<HTMLElement>('.shadow-zone');
    const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
    const ease = (t: number) => t * t * (3 - 2 * t);
    const updateZone = () => {
      if (!zone) return;
      const set = (k: string, v: string) => root.style.setProperty(k, v);
      if (reduce) {
        ['--sz-enter', '--sz-cards', '--sz-c1'].forEach((k) => set(k, '1'));
        ['--sz-exit', '--sz-dive', '--sz-c2', '--sz-out', '--sz-rx'].forEach((k) => set(k, '0'));
        set('--sz-r', '4000px');
        return;
      }
      const rect = zone.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const reach = Math.hypot(vw / 2, Math.min(rect.height, vh * 1.2)) * 1.08;
      const enter = ease(clamp01((vh - rect.top) / (vh * 0.95)));
      const exit = ease(clamp01((vh * 0.98 - rect.bottom) / (vh * 0.85)));
      // Progress while the dark stage is pinned: 0 when it locks to the top, 1 when it lets go.
      const p = clamp01(-rect.top / Math.max(1, rect.height - vh));
      const win = (a: number, b: number) => ease(clamp01((p - a) / (b - a)));
      set('--sz-enter', enter.toFixed(4));
      set('--sz-exit', exit.toFixed(4));
      set('--sz-r', enter >= 0.999 ? '30000px' : `${(enter * reach).toFixed(1)}px`);
      set('--sz-rx', `${(exit * reach).toFixed(1)}px`);
      set('--sz-p', p.toFixed(4));
      set('--sz-c1', (enter * (1 - win(0.26, 0.38))).toFixed(4));
      set('--sz-cards', (win(0.02, 0.2) * (1 - win(0.26, 0.4))).toFixed(4));
      set('--sz-dive', win(0.26, 0.7).toFixed(4));
      set('--sz-c2', (win(0.5, 0.62) * (1 - win(0.8, 0.9))).toFixed(4));
      set('--sz-out', win(0.82, 1).toFixed(4));
    };

    let frame = 0;
    const update = () => {
      frame = 0;
      updateZone();
      const y = window.scrollY;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      root.style.setProperty('--scroll-y', String(Math.round(y)));
      root.style.setProperty('--page-progress', (y / max).toFixed(4));
      root.style.setProperty('--hero-progress', Math.min(1, y / Math.max(1, window.innerHeight)).toFixed(4));
      root.classList.toggle('is-scrolled', y > 24);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    if (!reduce) {
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll);
    }

    // Spotlight that follows the cursor over [data-spotlight] cards.
    const onMove = (event: PointerEvent) => {
      const card = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-spotlight]');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      card.style.setProperty('--my', `${event.clientY - rect.top}px`);
    };
    if (!reduce) document.addEventListener('pointermove', onMove, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      document.removeEventListener('pointermove', onMove);
      root.classList.remove('js-motion', 'is-scrolled');
      ['--scroll-y', '--page-progress', '--hero-progress', '--sz-enter', '--sz-exit', '--sz-r', '--sz-rx', '--sz-p', '--sz-c1', '--sz-c2', '--sz-cards', '--sz-dive', '--sz-out'].forEach((name) => root.style.removeProperty(name));
    };
  }, []);
}
