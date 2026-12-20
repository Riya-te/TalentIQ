import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Reveal } from '../animations/Reveal';

const CANDIDATE_ITEMS = [
  'Discover relevant published opportunities',
  'Maintain structured skills, projects & experience',
  'Manage verified PDF and DOCX resumes',
  'Track every application and withdraw when eligible',
];

const RECRUITER_ITEMS = [
  'Publish, edit, close, and archive role listings',
  'Manage applicants inside an isolated workspace',
  'Review authorized candidate profiles & resumes',
  'Keep notes private and audit every status change',
];

export function TwoSidesSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <Reveal>
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#3563F6]">
            Built for Two Sides
          </span>
          <h2 className="mt-2.5 text-3xl font-bold tracking-tight text-[#10172A] sm:text-4xl">
            Dedicated experiences for candidates and hiring teams.
          </h2>
        </div>
      </Reveal>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        {/* Candidates panel */}
        <Reveal>
          <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
              <img
                src="/images/candidate-workspace.jpg"
                alt="Candidate working calmly at a laptop in a modern workspace"
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
              />
              <span className="absolute top-4 left-4 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#10172A] shadow-xs backdrop-blur-xs">
                For Candidates
              </span>
            </div>
            <div className="flex flex-1 flex-col p-7">
              <h3 className="text-xl font-bold text-[#10172A]">
                Apply with confidence and full visibility.
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Own your profile and resume independently while applying to roles across organizations.
              </p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-700">
                {CANDIDATE_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3563F6]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-7">
                <Link to="/register/candidate">
                  <Button variant="secondary">
                    Create Candidate Account
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </article>
        </Reveal>

        {/* Recruiters panel */}
        <Reveal delay={100}>
          <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
              <img
                src="/images/recruiter-team.jpg"
                alt="Recruiters and hiring team collaborating around a laptop in a modern office"
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
              />
              <span className="absolute top-4 left-4 rounded-full bg-[#10172A]/90 px-3 py-1 text-xs font-semibold text-white shadow-xs backdrop-blur-xs">
                For Recruiters & Admins
              </span>
            </div>
            <div className="flex flex-1 flex-col p-7">
              <h3 className="text-xl font-bold text-[#10172A]">
                Run structured hiring without clutter.
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Keep requisitions, applicant reviews, and team invitations isolated inside your workspace.
              </p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-700">
                {RECRUITER_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3563F6]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-7">
                <Link to="/register/recruiter">
                  <Button className="bg-[#3563F6] text-white hover:bg-[#2952DC]">
                    Register Organization
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </article>
        </Reveal>
      </div>
    </section>
  );
}
