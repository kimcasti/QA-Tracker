import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePublicDocumentTitle } from '../../hooks/usePublicDocumentTitle';
import { PublicShell } from '../PublicShell';
import { AiSection } from './AiSection';
import { ClosingCta } from './ClosingCta';
import { ExplainerModal } from './ExplainerModal';
import { FlowSection } from './FlowSection';
import { HeroTrace } from './HeroTrace';
import { navItems } from './landingContent';
import { PricingSection } from './PricingSection';
import { ProblemSection } from './ProblemSection';
import { TestimonialsSection } from './TestimonialsSection';

export default function LandingPage() {
  usePublicDocumentTitle('QA Tracker: operación QA con trazabilidad real');
  const navigate = useNavigate();
  const [isExplainerOpen, setIsExplainerOpen] = useState(false);

  const onLogin = () => navigate('/auth?mode=login');
  const onSignup = () => navigate('/auth?mode=signup');

  return (
    <PublicShell navItems={navItems} onLogin={onLogin} onSignup={onSignup}>
      <div className="qa-view-enter">
        <HeroTrace onSignup={onSignup} onOpenExplainer={() => setIsExplainerOpen(true)} />
        <ProblemSection />
        <FlowSection />
        <AiSection onSignup={onSignup} />
        <PricingSection onSignup={onSignup} />
        <TestimonialsSection />
        <ClosingCta onSignup={onSignup} onLogin={onLogin} />
      </div>
      <ExplainerModal open={isExplainerOpen} onClose={() => setIsExplainerOpen(false)} />
    </PublicShell>
  );
}
