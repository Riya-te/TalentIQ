import { useEffect, useRef, useState } from 'react';
import { Briefcase, FileText, Pause, Play, UserCheck, Volume2, VolumeX } from 'lucide-react';
import { useInViewPause } from '../animations/Reveal';

export function HeroVideoFrame() {
  const videoRef = useRef(null);
  const frameRef = useRef(null);
  const { ref: viewRef, inView } = useInViewPause();

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [videoError, setVideoError] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [allowAutoplay, setAllowAutoplay] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const saveData = Boolean(
      typeof navigator !== 'undefined' && navigator.connection?.saveData
    );
    const id = window.setTimeout(() => {
      setAllowAutoplay(!prefersReduced && !saveData);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || videoError) return;

    if (!allowAutoplay || !inView) {
      el.pause();
      return;
    }

    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  }, [allowAutoplay, inView, videoError]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    const next = !isMuted;
    el.muted = next;
    setIsMuted(next);
  };

  const handleMouseMove = (e) => {
    if (!allowAutoplay || window.innerWidth < 1024) return;
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 4.5, ry: x * 5.5 });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      ref={viewRef}
      className={`relative mx-auto w-full max-w-[640px] perspective-1200 ${
        inView ? '' : 'motion-paused'
      }`}
    >
      {/* Ambient electric blue & soft lavender glow behind video */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-[36px] bg-gradient-to-tr from-[#3563F6]/30 via-[#A7A5FF]/20 to-transparent blur-3xl animate-tiq-pulse-soft"
      />

      {/* Cinematic video frame with gentle desktop pointer tilt */}
      <div
        ref={frameRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transition: tilt.rx === 0 && tilt.ry === 0 ? 'transform 0.55s ease-out' : 'transform 0.12s ease-out',
        }}
        className="relative preserve-3d rounded-2xl border border-white/15 bg-[#0A0F1D]/90 p-2 shadow-[0_28px_80px_-20px_rgba(16,23,42,0.85)] backdrop-blur-md"
      >
        {/* Subtle browser window chrome bar */}
        <div className="mb-2 flex items-center justify-between px-2.5 pt-1">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
          </div>
          <span className="text-[11px] font-medium tracking-wide text-slate-400">
            TalentIQ Platform Walkthrough
          </span>
          <div className="w-8" />
        </div>

        {/* 16:9 locked container prevents layout shifts */}
        <div className="group relative aspect-video w-full overflow-hidden rounded-xl bg-[#0B1220] ring-1 ring-white/10">
          {videoError ? (
            <img
              src="/images/hero-video-poster.jpg"
              alt="TalentIQ recruitment workspace preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <video
              ref={videoRef}
              src="/TalentIQ_video.mp4"
              poster="/images/hero-video-poster.jpg"
              muted={isMuted}
              loop
              playsInline
              preload="metadata"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onError={() => setVideoError(true)}
              className="h-full w-full object-cover"
            />
          )}

          {/* Subtle bottom vignette + accessible playback controls */}
          {!videoError && (
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#0A0F1D]/80 via-[#0A0F1D]/25 to-transparent px-3 pb-3 pt-8 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-[#10172A]/80 text-white backdrop-blur-sm transition hover:bg-[#3563F6]"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-[1px]" />}
              </button>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-[#10172A]/80 text-white backdrop-blur-sm transition hover:bg-[#3563F6]"
              >
                {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          )}

          {/* Centered play button if autoplay paused (e.g. reduced motion / data saver) */}
          {!videoError && !isPlaying && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label="Play TalentIQ walkthrough video"
              className="absolute inset-0 flex items-center justify-center bg-[#0A0F1D]/25 transition hover:bg-[#0A0F1D]/15"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/30 bg-[#3563F6]/90 text-white shadow-lg backdrop-blur-sm">
                <Play className="h-6 w-6 translate-x-[1px]" />
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Floating UI Preview #1: Candidate Profile card (clearly decorative preview) */}
      <div
        aria-hidden="true"
        className="animate-tiq-float hidden w-56 rounded-xl border border-white/15 bg-[#10172A]/88 p-3.5 text-left shadow-2xl backdrop-blur-md sm:block md:absolute md:-bottom-7 md:-left-8"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3563F6]/20 text-[#A7A5FF]">
            <UserCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">Candidate Profile</p>
            <p className="text-[10px] text-slate-400">Preview · Verified Resume</p>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1">
          {['React', 'Node.js', 'MongoDB'].map((skill) => (
            <span
              key={skill}
              className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-slate-200"
            >
              {skill}
            </span>
          ))}
        </div>
      </div>

      {/* Floating UI Preview #2: Job & Application Workflow card */}
      <div
        aria-hidden="true"
        className="animate-tiq-float-slow hidden w-56 rounded-xl border border-white/15 bg-[#10172A]/88 p-3.5 text-left shadow-2xl backdrop-blur-md sm:block md:absolute md:-top-7 md:-right-6"
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#A7A5FF]/20 text-[#A7A5FF]">
            <Briefcase className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">Pipeline Stage</p>
            <p className="text-[10px] text-slate-400">Preview · Audit History</p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-between text-[10px] text-slate-300">
          <span className="inline-flex items-center gap-1">
            <FileText className="h-3 w-3 text-[#3563F6]" />
            PDF Verified
          </span>
          <span className="rounded-full bg-[#3563F6]/20 px-2 py-0.5 font-medium text-[#C7C5FF]">
            Shortlisted
          </span>
        </div>
      </div>
    </div>
  );
}
