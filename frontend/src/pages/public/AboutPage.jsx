import { Link } from 'react-router-dom';
import { Code2, Database, Layers, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { TalentIQSphere } from '../../components/visuals/TalentIQSphere';
import { Reveal } from '../../components/animations/Reveal';

const PRINCIPLES = [
  {
    icon: ShieldCheck,
    title: 'Clear Role Separation',
    text: 'Dedicated portals and API authorization rules for Candidates, Recruiters, and Organization Administrators.',
  },
  {
    icon: Layers,
    title: 'Modular Architecture',
    text: 'Decoupled React frontend, Express 5 REST backend, pluggable resume storage, and planned FastAPI ML service.',
  },
  {
    icon: Lock,
    title: 'Security First',
    text: 'HttpOnly rotating refresh tokens, in-memory access tokens, CSRF protection, and binary resume signature validation.',
  },
  {
    icon: Database,
    title: 'Strict Tenant Isolation',
    text: 'Every organization query is scoped server-side to the authenticated user’s organizationId.',
  },
];

export function AboutPage() {
  return (
    <div>
      <section className="surface-midnight relative overflow-hidden py-16 text-white sm:py-20">
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:px-8">
          <div>
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C7C5FF]">
              About TalentIQ
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Built for structured, transparent recruitment.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
              TalentIQ is a full-stack recruitment and candidate intelligence platform focused on
              clean workflows, data privacy, and real API-backed operations. Organizations hire
              inside isolated multi-tenant workspaces while candidates own their profile and resume.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/jobs">
                <Button className="bg-[#3563F6] text-white hover:bg-[#2952DC]">Browse Open Roles</Button>
              </Link>
              <Link to="/register/recruiter">
                <Button variant="secondary" className="border-white/20 bg-white/10 text-white hover:bg-white/20">
                  Register Organization
                </Button>
              </Link>
            </div>
          </div>
          <div className="hidden lg:flex lg:justify-center">
            <TalentIQSphere size="md" showNodes />
          </div>
        </div>
      </section>

      <section className="surface-ice py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {PRINCIPLES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#3563F6]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h2 className="mt-4 text-base font-semibold text-[#0B1020]">{item.title}</h2>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{item.text}</p>
                  </div>
                );
              })}
            </div>
          </Reveal>

          <Reveal delay={80}>
            <div className="mt-12 grid items-center gap-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-2">
              <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 lg:aspect-auto lg:h-full">
                <img
                  src="/images/recruiter-team.jpg"
                  alt="Recruiting team collaborating around a laptop"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-8 sm:p-10">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#3563F6]">
                  Roadmap Transparency
                </span>
                <h2 className="mt-2 text-2xl font-bold text-[#0B1020]">
                  Real APIs today. Explainable intelligence next.
                </h2>
                <p className="mt-3 text-sm leading-7 text-slate-600">
                  Authentication, multi-tenant organization management, jobs, candidate profiles,
                  applications, and binary-verified local resume storage are live today. Resume text
                  extraction, TF-IDF cosine similarity scoring, and backend-proxied AI assistants
                  are scheduled for upcoming phases—and are intentionally not mocked in the UI.
                </p>
              </div>
            </div>
          </Reveal>

          {/* Subtle project attribution & contact */}
          <Reveal delay={120}>
            <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#DDEAFF] bg-white/90 px-6 py-5 shadow-2xs sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#3563F6]">
                  <Code2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#0B1020]">
                    Designed and developed by Riya Kumari
                  </p>
                  <p className="text-xs text-slate-500">
                    B.Tech Computer Science &amp; Engineering — TalentIQ Project
                  </p>
                </div>
              </div>
              <a
                href="mailto:riyakumari1011.2006@gmail.com"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F5F7FC] px-3.5 py-2 text-xs font-medium text-[#14234A] transition hover:border-[#3563F6]/40 hover:bg-[#EEF3FF] hover:text-[#3563F6]"
              >
                <Mail className="h-3.5 w-3.5" />
                riyakumari1011.2006@gmail.com
              </a>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
