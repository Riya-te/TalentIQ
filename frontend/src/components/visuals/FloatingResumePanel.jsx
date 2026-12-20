import { FileText, ShieldCheck } from 'lucide-react';

export function FloatingResumePanel({ className = '' }) {
  return (
    <div
      className={`animate-tiq-float-slow rounded-2xl border border-white/15 bg-[#0B1020]/88 p-3.5 text-left shadow-[0_20px_50px_-15px_rgba(0,0,0,0.65)] backdrop-blur-md ${className}`}
      aria-hidden="true"
    >
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#A7A5FF]/20 text-[#A7A5FF]">
          <FileText className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-white">resume.pdf</p>
          <p className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
            <ShieldCheck className="h-3 w-3" />
            Signature Verified
          </p>
        </div>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-[#3563F6] to-[#A7A5FF]" />
      </div>
    </div>
  );
}
