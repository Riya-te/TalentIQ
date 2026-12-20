import { useEffect, useState } from 'react';

/**
 * Animated SVG progress ring using TalentIQ's electric blue → soft lavender gradient.
 */
export function AnimatedProgressRing({ value = 0, size = 116, strokeWidth = 9, label = 'Ready', dark = false }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(() => setDisplayValue(clamped), prefersReduced ? 0 : 80);
    return () => window.clearTimeout(id);
  }, [clamped]);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (displayValue / 100) * circumference;
  const gradId = `tiq-ring-grad-${size}`;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3563F6" />
            <stop offset="100%" stopColor="#A7A5FF" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(18, 27, 53, 0.08)'}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.85s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`text-xl font-bold tabular-nums ${dark ? 'text-white' : 'text-[#0B1020]'}`}>{clamped}%</span>
        <span className={`text-[10px] font-medium uppercase tracking-wider ${dark ? 'text-[#C7C5FF]' : 'text-slate-500'}`}>
          {label}
        </span>
      </div>
    </div>
  );
}

/**
 * Smoothly animates integer KPI values on mount/update.
 */
export function AnimatedCounter({ value }) {
  const isNumber = typeof value === 'number' && Number.isFinite(value);
  const [displayed, setDisplayed] = useState(isNumber ? 0 : value);

  useEffect(() => {
    if (!isNumber) {
      const id = window.setTimeout(() => setDisplayed(value), 0);
      return () => window.clearTimeout(id);
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || value === 0) {
      const id = window.setTimeout(() => setDisplayed(value), 0);
      return () => window.clearTimeout(id);
    }

    let rafId = null;
    const duration = 550;
    const start = performance.now();

    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(value * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [value, isNumber]);

  return <span className="tabular-nums">{isNumber ? displayed : value}</span>;
}

/**
 * Deep-navy layered command banner used across dashboard overviews and inner pages
 * so pages share one cohesive visual identity rather than plain black text on white.
 */
export function PageBanner({ eyebrow, title, description, action, children }) {
  return (
    <div className="surface-midnight relative overflow-hidden rounded-2xl border border-[#1B284C] px-6 py-7 text-white shadow-[0_18px_45px_-22px_rgba(11,16,32,0.7)] sm:px-8">
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-70" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-12 h-56 w-56 rounded-full bg-[#3563F6]/25 blur-3xl"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-2xl">
          {eyebrow && (
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C7C5FF]">
              {eyebrow}
            </span>
          )}
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 text-sm leading-6 text-slate-300">{description}</p>
          )}
        </div>
        {action && <div className="relative shrink-0">{action}</div>}
      </div>
      {children && <div className="relative mt-6">{children}</div>}
    </div>
  );
}
