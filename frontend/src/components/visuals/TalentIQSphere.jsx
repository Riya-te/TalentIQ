import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useInViewPause } from '../animations/Reveal';

/**
 * Reusable layered 3D glowing TalentIQ intelligence sphere.
 * Built with CSS 3D perspective planes, soft specular lighting, orbiting nodes,
 * and automatic offscreen pause. Zero WebGL fragility.
 */
export function TalentIQSphere({ size = 'md', showNodes = false, className = '' }) {
  const { ref, inView } = useInViewPause();
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const dim =
    size === 'sm'
      ? 'h-48 w-48'
      : size === 'lg'
        ? 'h-80 w-80 sm:h-96 sm:w-96'
        : 'h-60 w-60 sm:h-72 sm:w-72';

  const core =
    size === 'sm'
      ? 'h-20 w-20'
      : size === 'lg'
        ? 'h-32 w-32 sm:h-36 sm:w-36'
        : 'h-24 w-24 sm:h-28 sm:w-28';

  const handleMove = (e) => {
    if (window.innerWidth < 1024) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    setTilt({
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 14,
      y: ((e.clientY - rect.top) / rect.height - 0.5) * 12,
    });
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className={`relative mx-auto flex items-center justify-center perspective-1200 ${dim} ${
        inView ? '' : 'motion-paused'
      } ${className}`}
      aria-hidden="true"
    >
      {/* Atmospheric multi-stop glow */}
      <div className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(53,99,246,0.45)_0%,rgba(167,165,255,0.22)_42%,transparent_72%)] blur-2xl animate-tiq-pulse-soft" />

      {/* Subtle orbiting particles */}
      <span className="absolute top-[14%] left-[18%] h-1.5 w-1.5 rounded-full bg-[#A7A5FF] shadow-[0_0_10px_#A7A5FF] animate-tiq-float" />
      <span className="absolute right-[16%] bottom-[18%] h-1.5 w-1.5 rounded-full bg-[#3563F6] shadow-[0_0_10px_#3563F6] animate-tiq-float-slow" />
      <span className="absolute top-[24%] right-[22%] h-1 w-1 rounded-full bg-white/80" />
      <span className="absolute bottom-[26%] left-[20%] h-1 w-1 rounded-full bg-[#DDEAFF]/75" />

      {/* Rotating 3D orbital planes */}
      <div
        className="relative preserve-3d flex h-full w-full items-center justify-center transition-transform duration-300 ease-out"
        style={{ transform: `rotateX(${-tilt.y * 0.6}deg) rotateY(${tilt.x * 0.6}deg)` }}
      >
        <div className="absolute h-[90%] w-[90%] rounded-full border border-[#DDEAFF]/20 animate-tiq-orbit">
          <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[#A7A5FF] shadow-[0_0_16px_#A7A5FF]" />
        </div>

        <div className="absolute h-[70%] w-[70%] rounded-full border border-[#3563F6]/45 animate-tiq-orbit-reverse">
          <span className="absolute top-1/2 -right-1.5 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-[#3563F6] shadow-[0_0_14px_#3563F6]" />
        </div>

        {/* Fine latitude halo */}
        <div className="absolute h-[52%] w-[52%] rounded-full border border-white/10" />

        {/* Central glass intelligence sphere */}
        <div
          className={`relative flex items-center justify-center rounded-full border border-white/30 bg-[radial-gradient(circle_at_30%_25%,#6D8BFF_0%,#3563F6_38%,#14234A_78%,#0B1020_100%)] shadow-[0_0_72px_-6px_rgba(53,99,246,0.85),inset_0_2px_22px_rgba(221,234,255,0.55),inset_0_-12px_24px_rgba(11,16,32,0.8)] ${core}`}
        >
          <div className="absolute top-2.5 left-4 h-1/4 w-1/3 rounded-full bg-white/25 blur-md" />
          <Sparkles className={size === 'sm' ? 'relative h-6 w-6 text-white' : 'relative h-8 w-8 text-white'} />
        </div>
      </div>

      {showNodes && (
        <>
          <span className="absolute top-2 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-[#0B1020]/90 px-2.5 py-1 text-[10px] font-semibold text-[#DDEAFF] shadow-lg backdrop-blur-md">
            Candidates
          </span>
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-[#0B1020]/90 px-2.5 py-1 text-[10px] font-semibold text-[#C7C5FF] shadow-lg backdrop-blur-md">
            Applications
          </span>
          <span className="absolute top-1/2 -left-2 -translate-y-1/2 rounded-full border border-white/15 bg-[#0B1020]/90 px-2.5 py-1 text-[10px] font-semibold text-blue-200 shadow-lg backdrop-blur-md">
            Recruiters
          </span>
          <span className="absolute top-1/2 -right-1 -translate-y-1/2 rounded-full border border-white/15 bg-[#0B1020]/90 px-2.5 py-1 text-[10px] font-semibold text-white shadow-lg backdrop-blur-md">
            Jobs
          </span>
        </>
      )}
    </div>
  );
}
