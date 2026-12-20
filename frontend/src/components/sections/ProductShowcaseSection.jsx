import { useState } from 'react';
import { Briefcase, FileText, LayoutDashboard, Users } from 'lucide-react';
import { Reveal } from '../animations/Reveal';

const TABS = [
  { id: 'recruiter', label: 'Recruiter Dashboard', icon: LayoutDashboard },
  { id: 'candidate', label: 'Candidate Dashboard', icon: FileText },
  { id: 'jobs', label: 'Job Management', icon: Briefcase },
  { id: 'pipeline', label: 'Application Pipeline', icon: Users },
];

function MockChrome({ title, children }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_60px_-20px_rgba(16,23,42,0.16)]">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        </div>
        <span className="text-xs font-medium text-slate-500">{title}</span>
        <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500">
          Illustrative Preview
        </span>
      </div>
      <div className="grid min-h-[320px] sm:grid-cols-[190px_1fr]">
        <div className="hidden border-r border-slate-100 bg-slate-50/70 p-4 sm:block">
          <div className="mb-5 flex items-center gap-2">
            <span className="h-6 w-6 rounded-md bg-[#3563F6]" />
            <span className="text-xs font-bold text-[#10172A]">TalentIQ</span>
          </div>
          <div className="space-y-2 text-xs font-medium text-slate-500">
            <div className="rounded-md bg-blue-50 px-2.5 py-1.5 text-[#3563F6]">Overview</div>
            <div className="px-2.5 py-1.5">Jobs</div>
            <div className="px-2.5 py-1.5">Applications</div>
            <div className="px-2.5 py-1.5">Organization</div>
            <div className="px-2.5 py-1.5">Settings</div>
          </div>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export function ProductShowcaseSection() {
  const [tab, setTab] = useState('recruiter');

  return (
    <section id="showcase" className="scroll-mt-20 light-dot-grid border-y border-slate-200 bg-[#F7F8FC] py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#3563F6]">
              Interface Showcase
            </span>
            <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-[#10172A] sm:text-4xl">
              Clean interfaces built for focused work.
            </h2>
            <p className="mt-3 text-sm text-slate-600 sm:text-base">
              Preview the layout of each TalentIQ module below. Sample labels are illustrative; sign
              in to work with live MongoDB Atlas data.
            </p>
          </div>
        </Reveal>

        <div className="mt-9 flex flex-wrap justify-center gap-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-all ${
                  active
                    ? 'border-[#3563F6] bg-[#3563F6] text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-[#10172A]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        <Reveal delay={80} className="mt-8">
          {tab === 'recruiter' && (
            <MockChrome title="talent-iq / recruiter / dashboard">
              <div className="grid gap-3 sm:grid-cols-4">
                {[
                  ['Total Jobs', '—', 'Live count'],
                  ['Published', '—', 'Open roles'],
                  ['Awaiting Review', '—', 'New queue'],
                  ['Shortlisted', '—', 'Active pipeline'],
                ].map(([label, val, sub]) => (
                  <div key={label} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                    <p className="mt-1.5 text-xl font-bold text-[#10172A]">{val}</p>
                    <p className="text-[11px] text-slate-400">{sub}</p>
                  </div>
                ))}
              </div>
              <div className="mt-5 rounded-lg border border-slate-200">
                <div className="border-b border-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700">
                  Recent Organization Activity (populated after sign in)
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {['Senior Backend Engineer', 'Product Designer', 'DevOps Specialist'].map((role) => (
                    <div key={role} className="flex items-center justify-between px-4 py-3">
                      <span className="font-medium text-slate-800">{role}</span>
                      <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-[#3563F6]">
                        Review Queue
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </MockChrome>
          )}

          {tab === 'candidate' && (
            <MockChrome title="talent-iq / candidate / dashboard">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Profile Readiness</p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full w-4/5 rounded-full bg-[#3563F6]" />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Computed server-side from profile fields</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Resume File</p>
                  <p className="mt-2 text-sm font-semibold text-[#10172A]">PDF / DOCX Verified</p>
                  <p className="mt-1 text-xs text-slate-500">Private download & replace support</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Applications</p>
                  <p className="mt-2 text-sm font-semibold text-[#10172A]">Tracked End-to-End</p>
                  <p className="mt-1 text-xs text-slate-500">Private recruiter notes never exposed</p>
                </div>
              </div>
              <div className="mt-5 rounded-lg border border-slate-200 p-4 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">Timeline Preview</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['Submitted', 'Under Review', 'Shortlisted', 'Interview'].map((s, idx) => (
                    <span
                      key={s}
                      className={`rounded-full px-3 py-1 font-medium ${
                        idx < 2 ? 'bg-[#3563F6] text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </MockChrome>
          )}

          {tab === 'jobs' && (
            <MockChrome title="talent-iq / recruiter / jobs">
              <div className="mb-4 flex items-center justify-between">
                <p className="text-sm font-semibold text-[#10172A]">Organization Requisitions</p>
                <span className="rounded-lg bg-[#3563F6] px-3 py-1.5 text-xs font-medium text-white">
                  + Create Job
                </span>
              </div>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
                {[
                  ['Backend Engineer', 'Remote · Full-time', 'Published', 'bg-emerald-50 text-emerald-700'],
                  ['ML Systems Engineer', 'Hybrid · Full-time', 'Draft', 'bg-amber-50 text-amber-800'],
                  ['Frontend Developer', 'Onsite · Contract', 'Closed', 'bg-rose-50 text-rose-700'],
                ].map(([title, meta, status, tone]) => (
                  <div key={title} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
                    <div>
                      <p className="font-semibold text-slate-900">{title}</p>
                      <p className="text-slate-500">{meta}</p>
                    </div>
                    <span className={`rounded-md px-2 py-0.5 font-medium ${tone}`}>{status}</span>
                  </div>
                ))}
              </div>
            </MockChrome>
          )}

          {tab === 'pipeline' && (
            <MockChrome title="talent-iq / recruiter / pipeline">
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { col: 'Submitted', cards: ['Profile Ready', 'Resume Attached'] },
                  { col: 'Under Review', cards: ['Screening Notes'] },
                  { col: 'Shortlisted', cards: ['Ready for Interview'] },
                ].map((lane) => (
                  <div key={lane.col} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-xs font-semibold text-slate-700">{lane.col}</p>
                    <div className="mt-2.5 space-y-2">
                      {lane.cards.map((card) => (
                        <div key={card} className="rounded-md border border-slate-200 bg-white p-2.5 text-xs font-medium text-slate-700 shadow-2xs">
                          {card}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </MockChrome>
          )}
        </Reveal>
      </div>
    </section>
  );
}
