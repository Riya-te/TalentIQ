import { Link } from 'react-router-dom';
import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { Button } from '../ui/Button';
import { HeroVideoFrame } from './HeroVideoFrame';

const CAPABILITIES = [
  'Multi-tenant workspaces',
  'Verified PDF & DOCX resumes',
  'Role-based access control',
];

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-[#10172A] pt-[108px] pb-20 sm:pt-[128px] sm:pb-28">
      {/* Atmospheric lighting layers */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/4 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-[#3563F6]/20 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 h-[440px] w-[440px] rounded-full bg-[#A7A5FF]/15 blur-[130px]"
      />
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_1.08fr] lg:gap-14">
          {/* Left column — editorial typography & clear CTAs */}
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C7C5FF] backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5 text-[#A7A5FF]" />
              AI-Powered Recruitment Intelligence System
            </span>

            <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
              Recruitment, reimagined around{' '}
              <span className="bg-gradient-to-r from-[#A7A5FF] via-blue-200 to-white bg-clip-text text-transparent">
                people and intelligence.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              TalentIQ brings candidates and hiring teams together through structured recruitment
              workflows, secure resume management and intelligent candidates insights .
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/jobs">
                <Button
                  size="lg"
                  className="bg-[#3563F6] px-6 text-white shadow-[0_10px_30px_-10px_rgba(53,99,246,0.75)] hover:bg-[#2952DC]"
                >
                  Explore Opportunities
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#product">
                <Button
                  variant="secondary"
                  size="lg"
                  className="border-white/20 bg-white/[0.07] text-white hover:bg-white/[0.14]"
                >
                  Discover TalentIQ
                </Button>
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-white/10 pt-6">
              {CAPABILITIES.map((item) => (
                <span key={item} className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 sm:text-sm">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#3563F6]/25 text-[#A7A5FF]">
                    <Check className="h-3 w-3" />
                  </span>
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* Right column — actual user video inside cinematic floating frame */}
          <div className="lg:pl-2">
            <HeroVideoFrame />
          </div>
        </div>
      </div>

      {/* Smooth architectural horizon divider */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent"
      />
    </section>
  );
}
