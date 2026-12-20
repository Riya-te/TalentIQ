import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { HeroSection } from '../../components/hero/HeroSection';
import { ProductExperienceSection } from '../../components/sections/ProductExperienceSection';
import { WorkflowSection } from '../../components/sections/WorkflowSection';
import { TwoSidesSection } from '../../components/sections/TwoSidesSection';
import { ProductShowcaseSection } from '../../components/sections/ProductShowcaseSection';
import { FinalCtaSection } from '../../components/sections/FinalCtaSection';

export function LandingPage() {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const id = hash.slice(1);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash]);

  return (
    <div className="bg-[#F7F8FC]">
      <HeroSection />
      <ProductExperienceSection />
      <WorkflowSection />
      <TwoSidesSection />
      <ProductShowcaseSection />
      <FinalCtaSection />
    </div>
  );
}
