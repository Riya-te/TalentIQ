import { CheckCircle2, Lock } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { TalentIQSphere } from '../visuals/TalentIQSphere';
import { FloatingProfileCard } from '../visuals/FloatingProfileCard';
import { FloatingResumePanel } from '../visuals/FloatingResumePanel';

const DEFAULT_HIGHLIGHTS = [
  'Isolated multi-tenant organization workspaces',
  'HttpOnly rotating sessions with CSRF protection',
  'Verified PDF & DOCX resume management',
];

export function AuthLayout({
  eyebrow = 'TALENTIQ PLATFORM',
  headline = 'Hire and grow with clarity and security.',
  description = 'Structured recruitment workflows connecting candidates, recruiters, and organization administrators on one trusted platform.',
  highlights = DEFAULT_HIGHLIGHTS,
  formTitle,
  formSubtitle,
  children,
  footer,
}) {
  return (
    <div className="relative min-h-[calc(100vh-72px)] overflow-hidden bg-[linear-gradient(135deg,#eef3ff_0%,#f5f7fc_52%,#e9edff_100%)]">
      {/* Subtle architectural background glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-[-6%] h-96 w-96 rounded-full bg-[radial-gradient(circle,rgba(53,99,246,0.16),transparent_68%)] blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-[42%] h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(167,165,255,0.22),transparent_68%)] blur-2xl"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="grid overflow-hidden rounded-[2rem] border border-white/80 bg-white/75 shadow-[0_32px_90px_-30px_rgba(11,16,32,0.28)] backdrop-blur-md lg:grid-cols-[1.08fr_1fr]">
          {/* Left: Signature Midnight-Blue 3D Brand Panel */}
          <div className="surface-midnight relative flex flex-col justify-between overflow-hidden p-7 text-white sm:p-10 lg:p-12">
            <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(53,99,246,0.38),transparent_65%)] blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 -left-16 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(167,165,255,0.28),transparent_65%)] blur-3xl"
            />

            {/* Top brand + messaging */}
            <div className="relative animate-tiq-panel-in">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <BrandLogo dark />
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C7C5FF] backdrop-blur-sm">
                  <Lock className="h-3 w-3 text-[#A7A5FF]" />
                  {eyebrow}
                </span>
              </div>

              <h2 className="mt-6 text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
                {headline}
              </h2>
              <p className="mt-3 max-w-md text-sm leading-6 text-slate-300">{description}</p>
            </div>

            {/* Center: 3D Intelligence Sphere + Floating Glass Previews */}
            <div className="relative my-6 flex items-center justify-center sm:my-8">
              {/* Compact simplified sphere on small screens keeps full brand identity */}
              <div className="sm:hidden">
                <TalentIQSphere size="sm" />
              </div>

              <div className="relative hidden w-full max-w-[440px] items-center justify-center py-4 sm:flex">
                <TalentIQSphere size="md" showNodes />
                <FloatingProfileCard className="hidden w-44 xl:block xl:absolute xl:top-3 xl:-left-6" />
                <FloatingResumePanel className="hidden w-44 xl:block xl:absolute xl:right-0 xl:-bottom-2" />
              </div>
            </div>

            {/* Bottom security highlights */}
            <div className="relative">
              <ul className="space-y-2.5 text-sm text-slate-200">
                {highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#A7A5FF]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right: Softly Tinted Canvas + Glowing Elevated Form Surface */}
          <div className="relative flex flex-col justify-center overflow-hidden bg-[linear-gradient(160deg,#f5f7fc_0%,#eef3ff_55%,#f7f8fc_100%)] p-5 sm:p-9 lg:p-12">
            <div
              aria-hidden="true"
              className="light-dot-grid pointer-events-none absolute inset-0 opacity-45"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(53,99,246,0.14)_0%,rgba(167,165,255,0.12)_42%,transparent_72%)] blur-2xl"
            />

            <div className="animate-tiq-panel-in relative mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-white/95 bg-white/92 p-6 shadow-[0_24px_60px_-24px_rgba(11,16,32,0.22),0_0_0_1px_rgba(221,234,255,0.9)] backdrop-blur-md sm:p-8">
              {/* Top brand gradient hairline */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#3563F6] via-[#6D6BFF] to-[#A7A5FF]"
              />

              <div className="mb-6">
                <span className="inline-flex items-center rounded-full border border-[#DDEAFF] bg-[#EEF3FF] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#3563F6]">
                  TalentIQ Access
                </span>
                <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#0B1020]">
                  {formTitle}
                </h1>
                {formSubtitle && (
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">{formSubtitle}</p>
                )}
              </div>

              {children}

              {footer && (
                <div className="mt-6 border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
                  {footer}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
