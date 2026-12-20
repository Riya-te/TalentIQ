import { UserCheck } from 'lucide-react';

export function FloatingProfileCard({ className = '' }) {
  return (
    <div
      className={`animate-tiq-float rounded-2xl border border-white/15 bg-[#0B1020]/88 p-3.5 text-left shadow-[0_20px_50px_-15px_rgba(0,0,0,0.65)] backdrop-blur-md ${className}`}
      aria-hidden="true"
    >
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3563F6]/25 text-[#DDEAFF]">
          <UserCheck className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-white">Candidate Profile</p>
          <p className="text-[10px] text-[#C7C5FF]">Preview · Independent</p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1">
        {['React', 'Node.js', 'MongoDB'].map((s) => (
          <span
            key={s}
            className="rounded border border-white/10 bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-medium text-slate-200"
          >
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}
