import { CheckCircle2, FileText, GraduationCap, Sparkles } from 'lucide-react';
import { AnimatedProgressRing } from '../ui/MotionPrimitives';
import { FloatingResumePanel } from './FloatingResumePanel';

const SKILLS = [
  { name: 'Node.js & Express', level: '88%' },
  { name: 'React & Tailwind', level: '82%' },
  { name: 'MongoDB & Schemas', level: '76%' },
];

/**
 * Complete Tab 1 Product Experience composition: Candidate Intelligence.
 * Clearly labeled as illustrative preview data.
 */
export function Candidate3DPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[560px] perspective-1200">
      {/* Subtle layered back card for 3D depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-3 -right-3 bottom-4 left-5 rounded-3xl border border-[#DDEAFF] bg-gradient-to-br from-[#DDEAFF]/60 to-[#A7A5FF]/20"
      />

      <div className="relative rounded-3xl border border-slate-200/90 bg-white p-6 shadow-[0_28px_70px_-28px_rgba(11,16,32,0.28)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3563F6] to-[#14234A] text-sm font-bold text-white shadow-md">
              RS
            </div>
            <div>
              <p className="text-sm font-bold text-[#0B1020]">Candidate Workspace</p>
              <p className="text-xs text-slate-500">Full-Stack Engineer · Independent Profile</p>
              <div className="mt-1 flex items-center gap-1.5 text-[10px] font-medium text-[#3563F6]">
                <Sparkles className="h-3 w-3" />
                Skills & Resume Linked
              </div>
            </div>
          </div>

          <AnimatedProgressRing value={88} size={86} strokeWidth={7} label="Ready" />
        </div>

        {/* Skills visualization bars */}
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Profile Skill Coverage
            </p>
            <div className="mt-3 space-y-2.5">
              {SKILLS.map((skill) => (
                <div key={skill.name}>
                  <div className="flex justify-between text-[11px] font-medium text-slate-700">
                    <span>{skill.name}</span>
                    <span className="text-slate-400 tabular-nums">{skill.level}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#3563F6] to-[#A7A5FF]"
                      style={{ width: skill.level }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Education & Experience
            </p>
            <div className="rounded-xl border border-slate-100 bg-[#F5F7FC] p-3 text-xs">
              <p className="inline-flex items-center gap-1.5 font-semibold text-[#0B1020]">
                <GraduationCap className="h-3.5 w-3.5 text-[#3563F6]" />
                B.Tech Computer Science
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Projects & Certifications synced</p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-[#F5F7FC] p-3 text-xs">
              <p className="inline-flex items-center gap-1.5 font-semibold text-[#0B1020]">
                <FileText className="h-3.5 w-3.5 text-[#3563F6]" />
                PDF Resume Vault
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">Downloadable & replaceable anytime</p>
            </div>
          </div>
        </div>

        {/* Application tracking row */}
        <div className="mt-5 grid gap-2 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
          {[
            { role: 'Backend Engineer', stage: 'Interview', tone: 'bg-[#EEF3FF] text-[#3563F6]' },
            { role: 'Software Developer', stage: 'Shortlisted', tone: 'bg-emerald-50 text-emerald-700' },
          ].map((item) => (
            <div
              key={item.role}
              className="flex items-center justify-between rounded-xl border border-slate-100 bg-white px-3 py-2 shadow-2xs"
            >
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#3563F6]" />
                {item.role}
              </span>
              <span className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${item.tone}`}>
                {item.stage}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Floating verified resume panel */}
      <FloatingResumePanel className="hidden w-52 sm:block md:absolute md:-bottom-5 md:-left-6" />
    </div>
  );
}
