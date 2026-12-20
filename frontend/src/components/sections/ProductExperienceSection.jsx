import { useState } from 'react';
import { Briefcase, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { Reveal } from '../animations/Reveal';
import { TalentIQSphere } from '../visuals/TalentIQSphere';
import { Candidate3DPreview } from '../visuals/Candidate3DPreview';
import { RecruitmentPipelineScene } from '../visuals/RecruitmentPipelineScene';
import { SecureWorkspaceScene } from '../visuals/SecureWorkspaceScene';

const SCENES = [
  {
    id: 'candidate',
    label: 'Candidate Intelligence',
    icon: Sparkles,
    eyebrow: 'SCENE 01 · CANDIDATE EXPERIENCE',
    title: 'One structured profile across every opportunity',
    description:
      'Candidates build a comprehensive profile once—skills, work history, education, projects, and verified resumes—then apply independently across organizations.',
    points: [
      'Server-calculated profile completion percentage',
      'PDF & DOCX uploads validated by binary file signature',
      'Transparent status history on every submitted application',
    ],
    surface: 'from-[#EEF3FF] via-[#F5F7FC] to-white border-[#DDEAFF]',
    dark: false,
    previewLabel: 'Illustrative Preview · Candidate Workspace',
  },
  {
    id: 'recruiter',
    label: 'Recruitment Workspace',
    icon: Briefcase,
    eyebrow: 'SCENE 02 · HIRING COMMAND CENTER',
    title: 'Review applicants with precision and audit clarity',
    description:
      'Manage every stage from draft requisition to hired offer. Keep private recruiter notes separated from candidate views and enforce valid status transitions.',
    points: [
      'Draft, publish, close, and archive job lifecycles',
      'Private organization-scoped recruiter notes',
      'Immutable audit trail recording every stage change',
    ],
    surface: 'surface-midnight border-[#1B284C] text-white',
    dark: true,
    previewLabel: 'Illustrative Preview · Hiring Pipeline',
  },
  {
    id: 'security',
    label: 'Secure Hiring Operations',
    icon: ShieldCheck,
    eyebrow: 'SCENE 03 · TENANT ARCHITECTURE',
    title: 'Enterprise isolation built into every query',
    description:
      'Each organization operates inside a strict tenant boundary. Role-based permissions ensure admins, recruiters, and candidates only see what belongs to them.',
    points: [
      'Server-derived organizationId scoping on every route',
      'Single-use hashed invitations for recruiter onboarding',
      'Rotating HttpOnly refresh cookies with reuse detection',
    ],
    surface: 'from-[#F5F7FC] via-[#EEF3FF]/80 to-[#E8EBFF]/75 border-[#C7C5FF]/70',
    dark: false,
    previewLabel: 'Illustrative Preview · Tenant Network',
  },
];

function SceneComposition({ id }) {
  if (id === 'candidate') {
    return <Candidate3DPreview />;
  }
  if (id === 'recruiter') {
    return <RecruitmentPipelineScene />;
  }
  return <SecureWorkspaceScene />;
}

export function ProductExperienceSection() {
  const [activeId, setActiveId] = useState('candidate');
  const active = SCENES.find((s) => s.id === activeId) || SCENES[0];

  return (
    <section id="product" className="scroll-mt-20">
      {/* Part 1: Three Complete, Visually Distinct Product Experiences */}
      <div className="surface-ice relative border-b border-slate-200/80 py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DDEAFF] bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#3563F6] shadow-2xs">
                  Product Experience
                </span>
                <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#0B1020] sm:text-4xl">
                  Three distinct workspaces,{' '}
                  <span className="bg-gradient-to-r from-[#3563F6] to-[#6D6BFF] bg-clip-text text-transparent">
                    one unified platform.
                  </span>
                </h2>
                <p className="mt-3 text-base leading-7 text-slate-600">
                  Switch tabs to explore how TalentIQ transforms the experience for candidates,
                  recruiting teams, and security-conscious organizations.
                </p>
              </div>

              {/* Elevated segmented tab switcher */}
              <div
                role="tablist"
                aria-label="TalentIQ product workspaces"
                className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-[0_12px_30px_-18px_rgba(11,16,32,0.2)]"
              >
                {SCENES.map((scene) => {
                  const Icon = scene.icon;
                  const isSelected = scene.id === activeId;
                  return (
                    <button
                      key={scene.id}
                      role="tab"
                      aria-selected={isSelected}
                      type="button"
                      onClick={() => setActiveId(scene.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all sm:text-sm ${
                        isSelected
                          ? 'bg-[#0B1020] text-white shadow-sm'
                          : 'text-slate-600 hover:bg-[#EEF3FF] hover:text-[#0B1020]'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${isSelected ? 'text-[#A7A5FF]' : 'text-slate-400'}`} />
                      {scene.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </Reveal>

          <div
            key={active.id}
            role="tabpanel"
            className={`animate-tiq-panel-in relative mt-10 grid items-center gap-10 overflow-hidden rounded-[2rem] border bg-gradient-to-br p-6 shadow-[0_28px_80px_-32px_rgba(11,16,32,0.26)] sm:p-10 lg:grid-cols-[0.88fr_1.12fr] lg:p-12 ${active.surface}`}
          >
            {active.dark && (
              <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-60" />
            )}

            {/* Subtle radial accent matched to each tab */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full blur-3xl ${
                active.dark
                  ? 'bg-[#3563F6]/25'
                  : active.id === 'security'
                    ? 'bg-[#A7A5FF]/25'
                    : 'bg-[#DDEAFF]/70'
              }`}
            />

            <div className="relative">
              <span
                className={`text-[11px] font-semibold uppercase tracking-[0.18em] ${
                  active.dark ? 'text-[#A7A5FF]' : 'text-[#3563F6]'
                }`}
              >
                {active.eyebrow}
              </span>
              <h3
                className={`mt-2.5 text-2xl font-bold tracking-tight sm:text-3xl ${
                  active.dark ? 'text-white' : 'text-[#0B1020]'
                }`}
              >
                {active.title}
              </h3>
              <p
                className={`mt-3.5 text-sm leading-7 sm:text-base ${
                  active.dark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {active.description}
              </p>
              <ul className="mt-6 space-y-3">
                {active.points.map((point) => (
                  <li
                    key={point}
                    className={`flex items-start gap-2.5 text-sm ${
                      active.dark ? 'text-slate-200' : 'text-slate-700'
                    }`}
                  >
                    <CheckCircle2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        active.dark ? 'text-[#A7A5FF]' : 'text-[#3563F6]'
                      }`}
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative">
              <div className="mb-3 flex items-center justify-end">
                <span
                  className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                    active.dark
                      ? 'border border-white/15 bg-white/10 text-[#C7C5FF]'
                      : 'border border-slate-200 bg-white/95 text-slate-600 shadow-2xs'
                  }`}
                >
                  {active.previewLabel}
                </span>
              </div>
              <SceneComposition id={active.id} />
            </div>
          </div>
        </div>
      </div>

      {/* Part 2: Deep-navy 3D Recruitment Ecosystem */}
      <div className="surface-midnight relative overflow-hidden py-24 text-white">
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <Reveal>
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C7C5FF]">
              Connected Ecosystem
            </span>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Four core entities, synchronized in one intelligent architecture.
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-300">
              TalentIQ links independent candidate profiles, organization-owned jobs, verified
              applications, and recruiting teams—forming the clean data foundation for planned
              explainable TF-IDF matching in our Python FastAPI ML service.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                { label: 'Candidates', desc: 'Independent profile & resume ownership' },
                { label: 'Jobs', desc: 'Structured skills, salary & deadlines' },
                { label: 'Applications', desc: 'Validated stages & full status history' },
                { label: 'Recruiters', desc: 'Org-isolated review & private notes' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-white/12 bg-white/[0.05] p-4 backdrop-blur-sm transition hover:border-[#A7A5FF]/40"
                >
                  <p className="text-sm font-semibold text-white">{item.label}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-300/85">{item.desc}</p>
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal delay={120}>
            <TalentIQSphere size="lg" showNodes />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
