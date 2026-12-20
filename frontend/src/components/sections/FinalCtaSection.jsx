import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '../ui/Button';
import { EcosystemOrb3D } from '../hero/EcosystemOrb3D';
import { Reveal } from '../animations/Reveal';

export function FinalCtaSection() {
  return (
    <section className="relative overflow-hidden bg-[#10172A] py-20 text-white">
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-1/2 h-[380px] w-[380px] -translate-y-1/2 rounded-full bg-[#3563F6]/20 blur-[120px]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.2fr_0.8fr] lg:px-8">
        <Reveal>
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#A7A5FF]">
            Start With TalentIQ
          </span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]">
            Build better hiring experiences with TalentIQ.
          </h2>
          <p className="mt-4 max-w-xl text-base leading-7 text-slate-300">
            Browse live published opportunities as a candidate or launch your isolated organization
            workspace to publish roles and review applicants securely.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/jobs">
              <Button
                variant="secondary"
                size="lg"
                className="border-white/20 bg-white text-[#10172A] hover:bg-slate-100"
              >
                Explore Opportunities
              </Button>
            </Link>
            <Link to="/register/recruiter">
              <Button
                size="lg"
                className="bg-[#3563F6] text-white shadow-[0_10px_28px_-10px_rgba(53,99,246,0.75)] hover:bg-[#2952DC]"
              >
                Get Started as an Employer
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </Reveal>

        <Reveal delay={100} className="hidden lg:block">
          <EcosystemOrb3D compact />
        </Reveal>
      </div>
    </section>
  );
}
