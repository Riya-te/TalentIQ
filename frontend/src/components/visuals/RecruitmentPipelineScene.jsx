import { Briefcase, Lock, TrendingUp } from 'lucide-react';

const LANES = [
  {
    title: 'Submitted',
    count: 4,
    barWidth: 'w-4/5',
    barColor: 'bg-[#3563F6]',
    items: ['Applicant A · PDF', 'Applicant B · DOCX'],
  },
  {
    title: 'Shortlisted',
    count: 2,
    barWidth: 'w-2/5',
    barColor: 'bg-[#A7A5FF]',
    items: ['Applicant C · Node.js'],
  },
  {
    title: 'Interview',
    count: 1,
    barWidth: 'w-1/4',
    barColor: 'bg-emerald-400',
    items: ['Applicant D · Full-Stack'],
  },
];

/**
 * Complete Tab 2 Product Experience composition: Recruitment Workspace.
 * Distinct dark-navy command-center visual with animated pipeline cards & status bars.
 */
export function RecruitmentPipelineScene() {
  return (
    <div className="relative mx-auto w-full max-w-[580px]">
      <div className="rounded-3xl border border-white/15 bg-[#0B1020]/90 p-5 text-white shadow-[0_30px_80px_-24px_rgba(0,0,0,0.75)] backdrop-blur-md sm:p-6">
        {/* Top requisition header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3563F6] text-white shadow-md">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Senior Backend Engineer</p>
              <p className="text-[11px] text-slate-400">Remote · Full-time · Published Requisition</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
            <TrendingUp className="h-3 w-3" />
            Active Pipeline
          </span>
        </div>

        {/* Status distribution bars */}
        <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          {LANES.map((lane) => (
            <div key={lane.title}>
              <div className="flex items-center justify-between text-[10px] text-slate-300">
                <span>{lane.title}</span>
                <span className="font-semibold text-white tabular-nums">{lane.count}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className={`h-full rounded-full ${lane.barColor} ${lane.barWidth}`} />
              </div>
            </div>
          ))}
        </div>

        {/* 3-lane pipeline preview */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {LANES.map((lane, laneIdx) => (
            <div key={lane.title} className="rounded-xl border border-white/10 bg-[#14234A]/55 p-3">
              <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#C7C5FF]">
                {lane.title}
              </p>
              <div className="space-y-2">
                {lane.items.map((label, cardIdx) => (
                  <div
                    key={label}
                    className={`rounded-lg border border-white/10 bg-[#0B1020]/85 px-2.5 py-2 text-[11px] font-medium text-slate-200 shadow-sm ${
                      laneIdx === 1 && cardIdx === 0 ? 'animate-tiq-float ring-1 ring-[#A7A5FF]/40' : ''
                    }`}
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Private note preview bar */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#A7A5FF]/25 bg-[#14234A]/70 px-3.5 py-2.5 text-[11px]">
          <span className="inline-flex items-center gap-2 text-[#DDEAFF]">
            <Lock className="h-3.5 w-3.5 shrink-0 text-[#A7A5FF]" />
            Private Recruiter Note: Verified backend system design & API security.
          </span>
          <span className="shrink-0 rounded bg-white/10 px-2 py-0.5 text-[10px] text-slate-300">
            Org Only
          </span>
        </div>
      </div>
    </div>
  );
}
