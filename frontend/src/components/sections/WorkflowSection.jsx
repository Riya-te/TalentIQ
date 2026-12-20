import { useState } from 'react';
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
  },
  {
    id: 2,
    title: 'Create Profile',
    short: 'Structured data',
    icon: UserCircle2,
    outcome: 'Auto completion score',
    detail:
      'Candidates maintain skills, education, work history, projects, and portfolio links with automatic server-side completion tracking.',
  },
  {
    id: 3,
    title: 'Upload Resume',
    short: 'Signature checked',
    icon: FileUp,
    outcome: 'PDF / DOCX verified',
    detail:
      'Binary content signatures are checked before files are saved with randomized keys outside any public static root.',
  },
  {
    id: 4,
    title: 'Apply Directly',
    short: 'Duplicate safe',
    icon: Send,
    outcome: 'Atomic submission',
    detail:
      'Candidates attach a resume and optional cover letter. Partial unique indexes prevent duplicate active submissions.',
  },
  {
    id: 5,
    title: 'Recruiter Reviews',
    short: 'Tenant isolated',
    icon: Briefcase,
    outcome: 'Org-scoped access',
    detail:
      'Recruiters in the owning organization inspect authorized profiles, download resumes securely, and save private notes.',
  },
  {
    id: 6,
    title: 'Advance Stages',
    short: 'Audited history',
    icon: CheckCircle2,
    outcome: 'Immutable trail',
    detail:
      'Applications transition cleanly through submitted, review, shortlisted, interview, and hired—recording actor, role, and timestamp.',
  },
];

export function WorkflowSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = WORKFLOW_STEPS[activeIndex];
  const ActiveIcon = current.icon;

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
        <div className="relative mt-14">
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

          <div className="relative grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {WORKFLOW_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isActive = idx === activeIndex;
              const isPassed = idx < activeIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className="group flex flex-col items-center text-center focus:outline-none"
                >
                  <span
                    className={`relative flex h-16 w-16 items-center justify-center rounded-2xl border transition-all duration-300 ${
                      isActive
                        ? 'scale-110 border-[#A7A5FF] bg-gradient-to-br from-[#3563F6] to-[#6D6BFF] text-white shadow-[0_0_38px_-6px_rgba(53,99,246,0.95)]'
                        : isPassed
                          ? 'border-[#3563F6]/50 bg-[#121B35] text-[#DDEAFF]'
                          : 'border-white/15 bg-white/[0.05] text-slate-300 hover:border-[#A7A5FF]/50 hover:bg-white/[0.1] hover:text-white'
                    }`}
                  >
                    <Icon className="h-6 w-6" />
                    <span
                      className={`absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold tabular-nums ${
                        isActive ? 'bg-white text-[#0B1020]' : 'bg-[#1B284C] text-[#C7C5FF] ring-1 ring-white/15'
                      }`}
                    >
                      {step.id}
                    </span>
                  </span>
                  <span
                    className={`mt-4 text-sm font-semibold transition-colors ${
                      isActive ? 'text-white' : 'text-slate-300 group-hover:text-white'
                    }`}
                  >
                    {step.title}
                  </span>
                  <span className="mt-0.5 text-xs text-slate-400">{step.short}</span>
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
