import { useEffect, useId, useRef, type CSSProperties } from 'react';

const R = 50;
const BASE_EYE = { w: 9, h: 15, r: 4.5 };
const GAP = 0.19;
const TILT = 64;
const CUBE_PATH =
  'M30 6 H70 A24 24 0 0 1 94 30 V70 A24 24 0 0 1 70 94 H30 A24 24 0 0 1 6 70 V30 A24 24 0 0 1 30 6 Z';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface EyeTrackerProps {
  follow?: number;
  bounce?: number;
  size?: number;
  eyeScale?: number;
  within?: string;
}

function EyeTracker({
  follow = 60,
  bounce = 30,
  size = 100,
  eyeScale = 1,
  within,
}: EyeTrackerProps = {}) {
  const box = useRef<HTMLSpanElement>(null);
  const eyes = useRef<(SVGGElement | null)[]>([]);
  const knobs = useRef({ follow, bounce, eyeScale });
  knobs.current = { follow, bounce, eyeScale };
  const eye = {
    w: BASE_EYE.w * eyeScale,
    h: BASE_EYE.h * eyeScale,
    r: BASE_EYE.r * eyeScale,
  };
  const eyeNow = useRef(eye);
  eyeNow.current = eye;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const t = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };
    let raf = 0;
    let prev = 0;
    let blink = -1000;
    let nextBlink = performance.now() + 2200;

    const draw = (now: number) => {
      let lid = 1;
      if (now > nextBlink) {
        blink = now;
        nextBlink = now + 2600 + Math.random() * 3200;
      }
      const since = now - blink;
      if (since < 160) lid = 1 - 0.9 * Math.sin((since / 160) * Math.PI);

      const as = (v: number) => Math.asin(clamp(v, -0.92, 0.92));
      const yaw = as(t.x);
      const pitch = -as(t.y);
      const cy = Math.cos(yaw),
        sy = Math.sin(yaw);
      const cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      const tilt = TILT * t.x * t.y;
      const g0 = GAP * Math.max(1, knobs.current.eyeScale * 0.8);

      [-g0, g0].forEach((x0, i) => {
        const g = eyes.current[i];
        if (!g) return;
        const z0 = Math.sqrt(1 - x0 * x0);
        const x1 = x0 * cy + z0 * sy;
        const z1 = -x0 * sy + z0 * cy;
        const y2 = -z1 * sp;
        const z2 = z1 * cp;
        const near = clamp(z2, 0, 1);
        const k = 0.45 + 0.55 * near;
        const sx = k * (0.7 + 0.3 * near);
        const e0 = eyeNow.current;
        const w = e0.w * sx;
        const h = Math.max(0.6, e0.h * k * lid);
        const rect = g.firstElementChild as SVGRectElement | null;
        if (rect) {
          rect.setAttribute('x', (-w / 2).toFixed(2));
          rect.setAttribute('y', (-h / 2).toFixed(2));
          rect.setAttribute('width', w.toFixed(2));
          rect.setAttribute('height', h.toFixed(2));
          rect.setAttribute('rx', Math.min(e0.r, w / 2, h / 2).toFixed(2));
        }
        g.setAttribute(
          'transform',
          `translate(${(50 + x1 * R).toFixed(2)} ${(50 + y2 * R).toFixed(2)}) rotate(${tilt.toFixed(2)})`,
        );
        g.style.opacity = z2 < 0.05 ? '0' : '1';
      });
    };

    let seen = true;
    let blinkTimer = 0;

    const scheduleBlinkWake = (now: number) => {
      window.clearTimeout(blinkTimer);
      if (!seen || document.hidden || preference.matches) return;
      const delay = Math.max(16, nextBlink - now);
      blinkTimer = window.setTimeout(() => {
        if (seen && !document.hidden) resume();
      }, delay);
    };

    const tick = (now: number) => {
      if (!seen || document.hidden || preference.matches) {
        raf = 0;
        prev = 0;
        return;
      }
      const dt = prev ? Math.min(2.5, (now - prev) / 16.67) : 1;
      prev = now;
      {
        const k = 0.06;
        const d = 0.34 - (clamp(knobs.current.bounce, 0, 100) / 100) * 0.22;
        t.vx += ((t.tx - t.x) * k - t.vx * d) * dt;
        t.vy += ((t.ty - t.y) * k - t.vy * d) * dt;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        if (
          Math.abs(t.tx - t.x) < 0.001 &&
          Math.abs(t.vx) < 0.001 &&
          Math.abs(t.ty - t.y) < 0.001 &&
          Math.abs(t.vy) < 0.001
        ) {
          t.x = t.tx;
          t.y = t.ty;
          t.vx = 0;
          t.vy = 0;
        }
      }
      draw(now);
      const isBlinking = now - blink < 160;
      const isMoving = t.x !== t.tx || t.y !== t.ty || t.vx !== 0 || t.vy !== 0;
      if (isMoving || isBlinking) {
        raf = requestAnimationFrame(tick);
      } else {
        raf = 0;
        prev = 0;
        scheduleBlinkWake(now);
      }
    };
    const resume = () => {
      if (!raf && seen && !document.hidden && !preference.matches) {
        prev = 0;
        raf = requestAnimationFrame(tick);
      }
    };
    function pause() {
      cancelAnimationFrame(raf);
      raf = 0;
      prev = 0;
      window.clearTimeout(blinkTimer);
    }
    function visibility() {
      if (document.hidden) pause();
      else resume();
    }
    function motionPreference() {
      if (preference.matches) {
        pause();
        t.x = t.y = t.tx = t.ty = t.vx = t.vy = 0;
        blink = -1000;
        nextBlink = Infinity;
        draw(performance.now());
      } else {
        nextBlink = performance.now() + 2200;
        resume();
      }
    }
    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) resume();
      else pause();
    }) : null;
    io?.observe(el);
    preference.addEventListener('change', motionPreference);
    document.addEventListener('visibilitychange', visibility);
    motionPreference();
    const unwatch = () => {
      pause();
      io?.disconnect();
      preference.removeEventListener('change', motionPreference);
      document.removeEventListener('visibilitychange', visibility);
    };

    const frame = (within ? el.closest<HTMLElement>(within) : null) ?? document.body;
    const frameIsBody = frame === document.body;
    const aim = (e: PointerEvent) => {
      if (!seen || document.hidden || preference.matches || e.pointerType === 'touch') return;
      let reachBase: number;
      if (frameIsBody) {
        reachBase = Math.min(window.innerWidth, window.innerHeight);
      } else {
        const f = frame.getBoundingClientRect();
        if (e.clientX < f.left || e.clientX > f.right || e.clientY < f.top || e.clientY > f.bottom) {
          if (t.tx !== 0 || t.ty !== 0) {
            t.tx = 0;
            t.ty = 0;
            resume();
          }
          return;
        }
        reachBase = Math.min(f.width, f.height);
      }
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const reach = Math.max(60, reachBase * 0.28);
      const far = Math.min(
        0.85,
        Math.tanh(d / reach) * (clamp(knobs.current.follow, 0, 100) / 100) * 1.5,
      );
      t.tx = (dx / d) * far;
      t.ty = (dy / d) * far;
      resume();
    };
    const rest = () => {
      t.tx = 0;
      t.ty = 0;
      resume();
    };

    window.addEventListener('pointermove', aim, { passive: true });
    document.documentElement.addEventListener('pointerleave', rest);
    return () => {
      unwatch();
      window.removeEventListener('pointermove', aim);
      document.documentElement.removeEventListener('pointerleave', rest);
    };
  }, [within]);

  const s = clamp(size, 16, 180);
  const clip = `eyt-clip-${useId().replace(/:/g, '')}`;

  return (
    <span
      className="eyt"
      ref={box}
      style={{ '--eyt-size': `${s}px` } as CSSProperties}
      aria-hidden="true"
    >
      <svg className="eyt-ball" viewBox="0 0 100 100">
        <defs>
          <clipPath id={clip}>
            <path d={CUBE_PATH} />
          </clipPath>
        </defs>
        <path className="eyt-body" d={CUBE_PATH} />
        <g clipPath={`url(#${clip})`}>
          {[0, 1].map((i) => (
            <g
              key={i}
              transform={`translate(${50 + (i === 0 ? -1 : 1) * GAP * Math.max(1, eyeScale * 0.8) * R} 50)`}
              ref={(n) => {
                eyes.current[i] = n;
              }}
            >
              <rect
                className="eyt-eye"
                x={-eye.w / 2}
                y={-eye.h / 2}
                width={eye.w}
                height={eye.h}
                rx={eye.r}
              />
            </g>
          ))}
        </g>
      </svg>
    </span>
  );
}

export default EyeTracker;
