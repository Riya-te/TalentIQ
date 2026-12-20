import { useState } from 'react';
import { Briefcase, Building2, FileText, Sparkles, UserCheck } from 'lucide-react';
import { useInViewPause } from '../animations/Reveal';

const NODES = [
  {
    id: 'candidates',
    label: 'Candidates',
    icon: UserCheck,
    className: 'top-3 left-1/2 -translate-x-1/2',
    accent: 'text-[#C7C5FF]',
  },
  {
    id: 'jobs',
    label: 'Jobs',
    icon: Briefcase,
    className: 'top-1/2 right-1 -translate-y-1/2',
    accent: 'text-blue-300',
  },
  {
    id: 'applications',
    label: 'Applications',
    icon: FileText,
    className: 'bottom-3 left-1/2 -translate-x-1/2',
    accent: 'text-[#A7A5FF]',
  },
  {
    id: 'recruiters',
    label: 'Recruiters',
    icon: Building2,
    className: 'top-1/2 left-1 -translate-y-1/2',
    accent: 'text-blue-200',
  },
];

/**
 * Lightweight 3D-inspired ecosystem visual using CSS 3D perspective rings,
 * SVG connecting geometry, and subtle pointer parallax — zero WebGL overhead,
 * auto-pauses when offscreen, and degrades gracefully on mobile & reduced motion.
 */
export function EcosystemOrb3D({ compact = false }) {
  const { ref, inView } = useInViewPause();
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMove = (e) => {
    if (compact || window.innerWidth < 1024) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    setOffset({
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 16,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * 12,
    });
  };

  const sizeClass = compact ? 'h-64 w-64 sm:h-72 sm:w-72' : 'h-[320px] w-[320px] sm:h-[400px] sm:w-[400px]';

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={() => setOffset({ x: 0, y: 0 })}
      className={`relative mx-auto flex items-center justify-center perspective-1200 ${sizeClass} ${
        inView ? '' : 'motion-paused'
      }`}
      aria-hidden="true"
    >
      {/* Ambient radial lighting */}
      <div className="pointer-events-none absolute inset-6 rounded-full bg-gradient-to-tr from-[#3563F6]/35 via-[#A7A5FF]/20 to-transparent blur-3xl animate-tiq-pulse-soft" />

      {/* Subtle particle dots */}
      <span className="absolute top-[16%] left-[18%] h-1.5 w-1.5 rounded-full bg-[#A7A5FF]/70 animate-tiq-float" />
      <span className="absolute bottom-[20%] right-[16%] h-1.5 w-1.5 rounded-full bg-[#3563F6]/80 animate-tiq-float-slow" />
      <span className="absolute top-[28%] right-[22%] h-1 w-1 rounded-full bg-white/60" />
      <span className="absolute bottom-[28%] left-[22%] h-1 w-1 rounded-full bg-[#C7C5FF]/70" />

      {/* Fine connecting SVG rings */}
      <svg
        viewBox="0 0 400 400"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-50"
      >
        <defs>
          <linearGradient id="tiq-ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3563F6" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#A7A5FF" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#3563F6" stopOpacity="0.1" />
          </linearGradient>
        </defs>
        <circle cx="200" cy="200" r="165" fill="none" stroke="url(#tiq-ring-grad)" strokeWidth="1" strokeDasharray="4 8" />
        <line x1="200" y1="45" x2="200" y2="355" stroke="rgba(167,165,255,0.14)" strokeWidth="1" />
        <line x1="45" y1="200" x2="355" y2="200" stroke="rgba(53,99,246,0.14)" strokeWidth="1" />
      </svg>

      {/* Tilted 3D Orbital Planes */}
      <div
        className="relative preserve-3d flex h-full w-full items-center justify-center transition-transform duration-300 ease-out"
        style={{
          transform: `rotateX(${offset.y * -0.5}deg) rotateY(${offset.x * 0.5}deg)`,
        }}
      >
        {/* Outer tilted 3D ring */}
        <div
          className="absolute h-[84%] w-[84%] rounded-full border border-[#A7A5FF]/25 animate-tiq-orbit"
          style={{ transform: 'rotateX(62deg) rotateY(-18deg)' }}
        >
          <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[#A7A5FF] shadow-[0_0_16px_rgba(167,165,255,0.9)]" />
        </div>

        {/* Inner tilted 3D ring */}
        <div
          className="absolute h-[64%] w-[64%] rounded-full border border-[#3563F6]/40 animate-tiq-orbit-reverse"
          style={{ transform: 'rotateX(68deg) rotateY(22deg)' }}
        >
          <span className="absolute top-1/2 -right-1.5 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[#3563F6] shadow-[0_0_14px_rgba(53,99,246,0.95)]" />
        </div>

        {/* Central glowing intelligence sphere */}
        <div
          className={`relative flex items-center justify-center rounded-full border border-white/25 bg-gradient-to-br from-[#3563F6] via-[#2748c9] to-[#10172A] shadow-[0_0_70px_-8px_rgba(53,99,246,0.75),inset_0_0_32px_rgba(167,165,255,0.4)] ${
            compact ? 'h-24 w-24' : 'h-32 w-32 sm:h-36 sm:w-36'
          }`}
        >
          <div className="absolute inset-2 rounded-full border border-white/15 bg-gradient-to-t from-transparent to-white/10" />
          <div className="relative flex flex-col items-center text-white">
            <Sparkles className={compact ? 'h-6 w-6 text-white' : 'h-8 w-8 text-white'} />
            {!compact && (
              <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#C7C5FF]">
                TalentIQ
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Orbiting semantic label nodes (desktop/tablet full variant) */}
      {!compact &&
        NODES.map((node) => {
          const Icon = node.icon;
          return (
            <div
              key={node.id}
              className={`absolute ${node.className} inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#10172A]/88 px-3 py-1.5 text-xs font-medium text-white shadow-xl backdrop-blur-md`}
            >
              <Icon className={`h-3.5 w-3.5 ${node.accent}`} />
              <span>{node.label}</span>
            </div>
          );
        })}
    </div>
  );
}
