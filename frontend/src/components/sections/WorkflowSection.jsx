import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  FileUp,
  Search,
  Send,
  UserCircle2,
} from 'lucide-react';
import { Reveal } from '../animations/Reveal';

const WORKFLOW_STEPS = [
  {
    id: 1,
    title: 'Discover a Job',
    short: 'Live search',
    icon: Search,
    outcome: 'Published listings only',
    detail:
      'Candidates search published openings by keyword, skills, location, employment type, workplace mode, and experience level.',
    mobileOrder: 'order-1 lg:order-none',
  },
  {
    id: 2,
    title: 'Create Profile',
    short: 'Structured data',
    icon: UserCircle2,
    outcome: 'Auto completion score',
    detail:
      'Candidates maintain skills, education, work history, projects, and portfolio links with automatic server-side completion tracking.',
    mobileOrder: 'order-2 lg:order-none',
  },
  {
    id: 3,
    title: 'Upload Resume',
    short: 'Signature checked',
    icon: FileUp,
    outcome: 'PDF / DOCX verified',
    detail:
      'Binary content signatures are checked before files are saved with randomized keys outside any public static root.',
    mobileOrder: 'order-3 lg:order-none',
  },
  {
    id: 4,
    title: 'Apply Directly',
    short: 'Duplicate safe',
    icon: Send,
    outcome: 'Atomic submission',
    detail:
      'Candidates attach a resume and optional cover letter. Partial unique indexes prevent duplicate active submissions.',
    mobileOrder: 'order-6 lg:order-none',
  },
  {
    id: 5,
    title: 'Recruiter Reviews',
    short: 'Tenant isolated',
    icon: Briefcase,
    outcome: 'Org-scoped access',
    detail:
      'Recruiters in the owning organization inspect authorized profiles, download resumes securely, and save private notes.',
    mobileOrder: 'order-5 lg:order-none',
  },
  {
    id: 6,
    title: 'Advance Stages',
    short: 'Audited history',
    icon: CheckCircle2,
    outcome: 'Immutable trail',
    detail:
      'Applications transition cleanly through submitted, review, shortlisted, interview, and hired—recording actor, role, and timestamp.',
    mobileOrder: 'order-4 lg:order-none',
  },
];

function buildMobileSerpentinePath(trackEl, iconEls) {
  if (!trackEl || iconEls.length !== 6 || iconEls.some((el) => !el)) {
    return null;
  }

  const trackRect = trackEl.getBoundingClientRect();
  if (trackRect.width <= 0 || trackRect.height <= 0) {
    return null;
  }

  const centers = iconEls.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      x: r.left - trackRect.left + r.width / 2,
      y: r.top - trackRect.top + r.height / 2,
      halfW: r.width / 2,
    };
  });

  const [c1, c2, c3, c4, c5, c6] = centers;
  const wave = 8;
  // Right-side connector bows cleanly outside Stage 3 & Stage 4 icons without overflowing container
  const exitX3 = c3.x + c3.halfW - 2;
  const exitX4 = c4.x + c4.halfW - 2;
  const turnX = Math.min(trackRect.width - 3, Math.max(exitX3, exitX4) + 18);

  const d = [
    `M ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}`,
    `Q ${((c1.x + c2.x) / 2).toFixed(1)} ${(c1.y - wave).toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}`,
    `Q ${((c2.x + c3.x) / 2).toFixed(1)} ${(c2.y + wave).toFixed(1)} ${c3.x.toFixed(1)} ${c3.y.toFixed(1)}`,
    `L ${exitX3.toFixed(1)} ${c3.y.toFixed(1)}`,
    `C ${turnX.toFixed(1)} ${c3.y.toFixed(1)}, ${turnX.toFixed(1)} ${c4.y.toFixed(1)}, ${exitX4.toFixed(1)} ${c4.y.toFixed(1)}`,
    `L ${c4.x.toFixed(1)} ${c4.y.toFixed(1)}`,
    `Q ${((c4.x + c5.x) / 2).toFixed(1)} ${(c4.y + wave).toFixed(1)} ${c5.x.toFixed(1)} ${c5.y.toFixed(1)}`,
    `Q ${((c5.x + c6.x) / 2).toFixed(1)} ${(c5.y - wave).toFixed(1)} ${c6.x.toFixed(1)} ${c6.y.toFixed(1)}`,
  ].join(' ');

  return {
    d,
    width: trackRect.width,
    height: trackRect.height,
  };
}

export function WorkflowSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const trackRef = useRef(null);
  const iconRefs = useRef([]);
  const [mobilePath, setMobilePath] = useState(null);

  const current = WORKFLOW_STEPS[activeIndex];
  const ActiveIcon = current.icon;

  useEffect(() => {
    const trackEl = trackRef.current;
    if (!trackEl) return undefined;

    const updatePath = () => {
      // Only measure when mobile/tablet serpentine track is active (< lg = 1024px)
      if (window.innerWidth >= 1024) {
        setMobilePath(null);
        return;
      }
      const next = buildMobileSerpentinePath(trackEl, iconRefs.current);
      if (next) setMobilePath(next);
    };

    const rafId = window.requestAnimationFrame(updatePath);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updatePath) : null;
    if (ro) ro.observe(trackEl);
    window.addEventListener('resize', updatePath);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updatePath);
    };
  }, []);

  return (
    <section id="workflow" className="scroll-mt-20 relative overflow-hidden bg-[#0B1020] py-24 text-white">
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-[420px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#3563F6]/15 blur-[130px]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C7C5FF]">
              Interactive Workflow
            </span>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              From discovery to hiring decision
            </h2>
            <p className="mt-3 text-base text-slate-300">
              Select any node on the recruitment path to inspect how TalentIQ enforces clarity and
              security at each stage.
            </p>
          </div>
        </Reveal>

        {/* Interactive orbital stage track */}
        <div ref={trackRef} className="relative mt-14">
          {/* Desktop 6-stage horizontal animated path (unchanged) */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute top-9 right-10 left-10 hidden h-6 w-[calc(100%-5rem)] lg:block"
            preserveAspectRatio="none"
            viewBox="0 0 1000 24"
          >
            <path
              d="M 0 12 Q 250 2 500 12 T 1000 12"
              fill="none"
              stroke="rgba(221,234,255,0.16)"
              strokeWidth="2"
            />
            <path
              d="M 0 12 Q 250 2 500 12 T 1000 12"
              fill="none"
              stroke="#3563F6"
              strokeWidth="2.5"
              strokeDasharray="12 16"
              className="animate-tiq-flow-dash"
            />
          </svg>

          {/* Mobile / tablet continuous serpentine path: Row 1 (1→2→3), U-turn down right, Row 2 (4→5→6) */}
          {mobilePath && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 overflow-visible lg:hidden"
              width={mobilePath.width}
              height={mobilePath.height}
              viewBox={`0 0 ${mobilePath.width} ${mobilePath.height}`}
            >
              <defs>
                <filter id="tiq-mobile-path-glow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              {/* Base track */}
              <path
                d={mobilePath.d}
                fill="none"
                stroke="rgba(221,234,255,0.16)"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* Animated moving blue dotted path */}
              <path
                d={mobilePath.d}
                fill="none"
                stroke="#3563F6"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="10 14"
                className="animate-tiq-flow-dash"
              />
              {/* Subtle travelling highlight glow along the full path */}
              <path
                d={mobilePath.d}
                fill="none"
                stroke="#A7A5FF"
                strokeWidth="3"
                strokeLinecap="round"
                strokeOpacity="0.85"
                pathLength="100"
                strokeDasharray="14 86"
                filter="url(#tiq-mobile-path-glow)"
                className="animate-tiq-flow-glow"
              />
            </svg>
          )}

          <div className="relative z-10 grid grid-cols-3 gap-x-2 gap-y-9 pr-2 sm:gap-x-6 sm:gap-y-11 sm:pr-4 lg:grid-cols-6 lg:gap-4 lg:pr-0">
            {WORKFLOW_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isActive = idx === activeIndex;
              const isPassed = idx < activeIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`group flex flex-col items-center px-0.5 text-center focus:outline-none ${step.mobileOrder}`}
                >
                  <span
                    ref={(el) => {
                      iconRefs.current[idx] = el;
                    }}
                    className={`relative flex h-14 w-14 items-center justify-center rounded-2xl border transition-all duration-300 sm:h-16 sm:w-16 ${
                      isActive
                        ? 'scale-105 border-[#A7A5FF] bg-gradient-to-br from-[#3563F6] to-[#6D6BFF] text-white shadow-[0_0_38px_-6px_rgba(53,99,246,0.95)] lg:scale-110'
                        : isPassed
                          ? 'border-[#3563F6]/50 bg-[#121B35] text-[#DDEAFF]'
                          : 'border-white/15 bg-[#161B2B] text-slate-300 hover:border-[#A7A5FF]/50 hover:bg-[#1E2438] hover:text-white lg:bg-white/[0.05] lg:hover:bg-white/[0.1]'
                    }`}
                  >
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                    <span
                      className={`absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                        isActive ? 'bg-white text-[#0B1020]' : 'bg-[#1B284C] text-[#C7C5FF] ring-1 ring-white/15'
                      }`}
                    >
                      {step.id}
                    </span>
                  </span>
                  <span
                    className={`mt-3 text-[12px] leading-tight font-semibold transition-colors sm:mt-4 sm:text-sm ${
                      isActive ? 'text-white' : 'text-slate-300 group-hover:text-white'
                    }`}
                  >
                    {step.title}
                  </span>
                  <span className="mt-0.5 text-[10px] leading-tight text-slate-400 sm:text-xs">
                    {step.short}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Animated Stage Inspector Panel */}
        <div
          key={current.id}
          className="animate-tiq-panel-in mx-auto mt-12 flex max-w-4xl flex-col items-start gap-5 rounded-2xl border border-white/15 bg-white/[0.06] p-6 backdrop-blur-md sm:flex-row sm:items-center sm:p-8"
        >
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3563F6] to-[#A7A5FF] text-white shadow-lg">
            <ActiveIcon className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A7A5FF]">
                Stage 0{current.id} of 06
              </span>
              <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#DDEAFF]">
                {current.outcome}
              </span>
            </div>
            <h3 className="mt-1.5 text-xl font-bold text-white">{current.title}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-300">{current.detail}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
