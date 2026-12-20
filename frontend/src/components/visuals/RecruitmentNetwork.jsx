import { Briefcase, Building2, FileText, Lock, ShieldCheck, UserCheck, Users } from 'lucide-react';

/**
 * Animated SVG + floating node network illustrating multi-tenant isolation
 * across Organization, Admin, Recruiters, Jobs, Applications, and Candidates.
 */
export function RecruitmentNetwork() {
  return (
    <div className="relative mx-auto h-[280px] w-full max-w-[480px] overflow-hidden rounded-2xl border border-white/15 bg-[#0B1020]/95 p-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)] sm:h-[296px] sm:p-4">
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 rounded-2xl opacity-55" />

      {/* Dashed tenant boundary box */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-4 left-3 bottom-4 right-[32%] rounded-xl border border-dashed border-[#3563F6]/50 bg-[#14234A]/35 sm:left-4 sm:right-[30%]"
      >
        <span className="absolute -top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-[#3563F6] px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wider text-white sm:left-3 sm:text-[9px]">
          <Lock className="h-2.5 w-2.5" />
          organizationId Boundary
        </span>
      </div>

      {/* Animated SVG connecting links (percent-aligned viewBox) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 460 290"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <path
          d="M 155 72 L 88 158"
          stroke="#3563F6"
          strokeWidth="1.75"
          strokeDasharray="6 6"
          className="animate-tiq-flow-dash"
        />
        <path
          d="M 155 72 L 228 158"
          stroke="#A7A5FF"
          strokeWidth="1.75"
          strokeDasharray="6 6"
          className="animate-tiq-flow-dash"
        />
        <path
          d="M 228 158 L 155 234"
          stroke="#3563F6"
          strokeWidth="1.75"
          strokeDasharray="6 6"
          className="animate-tiq-flow-dash"
        />
        <path
          d="M 228 158 L 382 158"
          stroke="#A7A5FF"
          strokeWidth="1.75"
          strokeDasharray="6 8"
          className="animate-tiq-flow-dash"
        />
      </svg>

      {/* Responsively positioned nodes */}
      <div className="relative h-full w-full text-[10px] font-semibold text-white sm:text-[11px]">
        <div className="absolute top-[15%] left-[34%] -translate-x-1/2 inline-flex items-center gap-1.5 rounded-xl border border-[#A7A5FF]/40 bg-[#14234A] px-2.5 py-1.5 shadow-lg sm:px-3 sm:py-2">
          <Building2 className="h-3.5 w-3.5 text-[#A7A5FF] sm:h-4 sm:w-4" />
          <span>Organization</span>
        </div>

        <div className="absolute top-[47%] left-[19%] -translate-x-1/2 inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#121B35] px-2 py-1.5 shadow-md sm:gap-1.5 sm:px-2.5 sm:py-2">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
          <span>Admin</span>
        </div>

        <div className="absolute top-[47%] left-[49%] -translate-x-1/2 inline-flex items-center gap-1 rounded-xl border border-[#3563F6]/50 bg-[#14234A] px-2 py-1.5 shadow-md sm:gap-1.5 sm:px-2.5 sm:py-2">
          <Users className="h-3.5 w-3.5 text-[#DDEAFF]" />
          <span>Recruiter</span>
        </div>

        <div className="absolute bottom-[12%] left-[34%] -translate-x-1/2 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#121B35] px-2.5 py-1.5 shadow-md sm:py-2">
          <Briefcase className="h-3.5 w-3.5 text-blue-300" />
          <span>Jobs & Notes</span>
        </div>

        {/* Independent Candidate node outside tenant box */}
        <div className="absolute top-[42%] right-[3%] flex flex-col items-center gap-1 rounded-xl border border-[#DDEAFF]/30 bg-white/[0.08] px-2.5 py-2 text-center shadow-xl backdrop-blur-md sm:right-[4%] sm:px-3 sm:py-2.5">
          <UserCheck className="h-4 w-4 text-[#DDEAFF]" />
          <span>Candidate</span>
          <span className="inline-flex items-center gap-1 text-[8px] font-normal text-slate-300 sm:text-[9px]">
            <FileText className="h-2.5 w-2.5 text-[#A7A5FF]" />
            Own Resume
          </span>
        </div>
      </div>
    </div>
  );
}
