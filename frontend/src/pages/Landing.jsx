import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  FileSpreadsheet,
  GitBranch,
  Lock,
  ShieldCheck,
  Users
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import '../styles/landing.css';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Structured Complaint Intake',
    body: 'Log part numbers, batch identifiers, tolerances, rejected quantities, and upload inspection CSVs or complaint PDFs.'
  },
  {
    step: '02',
    title: 'Evidence-Linked Investigation',
    body: 'Deterministic extraction parses dimensional readings and flags contradictions or missing shop-floor records.'
  },
  {
    step: '03',
    title: 'Root Cause & Validation',
    body: 'Separate occurrence causes from escape causes across 5-Why and 6M Fishbone with Quality Manager review.'
  },
  {
    step: '04',
    title: 'Human-Approved CAPA & 8D',
    body: 'Assign corrective actions, collect completion evidence, verify effectiveness, and compile traceable D0–D8 reports.'
  }
];

const CORE_FEATURES = [
  {
    icon: ClipboardCheck,
    title: 'Complaint Investigation',
    body: 'Standardized intake, severity triage, and stage progression from new complaint to verified closure.'
  },
  {
    icon: FileSearch,
    title: 'Evidence Analysis',
    body: 'Chunk-level citations from CSV and text-based PDFs so findings trace back to uploaded source files.'
  },
  {
    icon: GitBranch,
    title: 'Root Cause Analysis',
    body: 'Structured 5-Why chains and 6M Fishbone analysis distinguishing why defects occurred vs. why inspection missed them.'
  },
  {
    icon: CheckCircle2,
    title: 'CAPA Management',
    body: 'Containment, corrective, preventive, and escape-prevention actions with owner assignment and verification.'
  },
  {
    icon: FileSpreadsheet,
    title: '8D Reporting',
    body: 'Review-ready D0–D8 documentation with missing-information warnings and immutable audit history.'
  },
  {
    icon: ShieldCheck,
    title: 'Human Approval Gates',
    body: 'AI drafts and organizes evidence; qualified Quality Managers retain sole authority to approve, verify, and close.'
  }
];

const USE_CASES = [
  {
    title: 'Automotive Component Suppliers',
    body: 'Tier-2 and Tier-3 precision machined, stamped, or molded part suppliers responding to OEM 8D deadlines.'
  },
  {
    title: 'Precision Engineering & CNC Shops',
    body: 'Job shops managing bore, concentricity, and surface-finish non-conformances across batch production runs.'
  },
  {
    title: 'Electronics & EMS Manufacturers',
    body: 'Assembly plants coordinating supplier containment, incoming inspection evidence, and repeat-defect CAPAs.'
  },
  {
    title: 'Industrial Equipment Suppliers',
    body: 'Valve, pump, casting, and fastener manufacturers replacing scattered WhatsApp and Excel complaint threads.'
  }
];

const PROPOSED_PLANS = [
  {
    tier: 'Starter',
    price: '₹1,999',
    period: 'per month (proposed hypothesis)',
    items: ['Up to 5 active users', 'Up to 15 cases / month', '60 AI runs / month', '500 MB evidence storage'],
    featured: false
  },
  {
    tier: 'Growth',
    price: '₹5,999',
    period: 'per month (proposed hypothesis)',
    items: ['Up to 15 active users', 'Up to 75 cases / month', '300 AI runs / month', '2 GB evidence storage'],
    featured: true
  },
  {
    tier: 'Professional',
    price: '₹12,999',
    period: 'per month (proposed hypothesis)',
    items: ['Up to 50 active users', 'Up to 300 cases / month', '1,500 AI runs / month', '10 GB evidence storage'],
    featured: false
  },
  {
    tier: 'Enterprise',
    price: 'Custom',
    period: 'tailored deployment',
    items: ['Custom user & case volume', 'Dedicated environment options', 'Custom retention policies', 'Priority onboarding'],
    featured: false
  }
];

const FAQS = [
  {
    q: 'Does ResolveIQ replace our Quality Manager or auto-approve 8Ds?',
    a: 'No. ResolveIQ structures evidence and drafts 5-Why, Fishbone, and CAPA recommendations. Only authorized human reviewers can approve root causes, approve action plans, verify effectiveness, or close cases.'
  },
  {
    q: 'Can we run a pilot without uploading sensitive customer drawings?',
    a: 'Yes. You can start a 2–4 week controlled pilot using masked or sanitized historical cases before deciding whether to use live production documents.'
  },
  {
    q: 'How are scanned image-only PDFs handled?',
    a: 'Text-based PDFs and CSVs are extracted deterministically. Scanned image-only PDFs without embedded text are flagged as requiring manual review.'
  },
  {
    q: 'How is organization data isolated?',
    a: 'Cases, evidence files, RCA records, CAPA plans, and audit logs are scoped per organization with role-based access control and CSRF-protected sessions.'
  },
  {
    q: 'Are the listed plans final commercial prices?',
    a: 'No. The Starter, Growth, and Professional tiers shown are proposed pricing hypotheses being validated with early design-partner manufacturers.'
  }
];

export function Landing() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="landing-page">
      <header className="landing-nav">
        <div className="landing-container landing-nav__inner">
          <a href="#top" className="landing-brand">
            <span className="landing-brand__mark">RQ</span>
            <span>ResolveIQ</span>
          </a>

          <nav className="landing-nav__links" aria-label="Primary navigation">
            <a href="#how-it-works">How It Works</a>
            <a href="#features">Features</a>
            <a href="#use-cases">Use Cases</a>
            <a href="#trust">Trust & Security</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </nav>

          <div className="landing-nav__actions">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary">
                Open Workspace
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary">
                  Sign In
                </Link>
                <a href="#demo-request" className="btn btn-primary">
                  Book a Demo
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section className="landing-hero">
          <div className="landing-container landing-hero__grid">
            <div>
              <span className="landing-kicker">Supplier Quality Recovery Platform</span>
              <h1 className="landing-hero__title">
                Resolve supplier quality complaints with traceable evidence and review-ready 8D reports
              </h1>
              <p className="landing-hero__subtitle">
                Built for SME manufacturing quality teams. Turn scattered inspection CSVs and complaint
                PDFs into evidence-linked 5-Why and Fishbone analysis, human-approved CAPAs, and
                auditable D0–D8 documentation.
              </p>
              <div className="landing-hero__cta">
                <a href="#demo-request" className="btn btn-primary">
                  Book a Demo
                </a>
                <Link to={isAuthenticated ? '/dashboard' : '/login'} className="btn btn-secondary">
                  Get Started
                </Link>
              </div>
              <p className="landing-hero__note">
                Mandatory human sign-off on every root cause, CAPA approval, and effectiveness verification.
              </p>
            </div>

            <div className="trace-card" aria-label="Synthetic MB-204 workflow preview">
              <div className="trace-card__header">
                <span className="trace-card__id">CASE MB-204 · BATCH B-204</span>
                <span className="trace-card__tag">Synthetic Demo Data</span>
              </div>
              <div className="trace-step">
                <span className="trace-step__code">D2</span>
                <div>
                  <div className="trace-step__title">Out-of-Spec Bore Measurement</div>
                  <div className="trace-step__meta">10.24 mm observed vs 10.00 ± 0.10 mm (120 rejected)</div>
                </div>
              </div>
              <div className="trace-step">
                <span className="trace-step__code">D4</span>
                <div>
                  <div className="trace-step__title">Occurrence &amp; Escape Causes</div>
                  <div className="trace-step__meta">Cited from inspection.csv · QM human review required</div>
                </div>
              </div>
              <div className="trace-step">
                <span className="trace-step__code">D5–D6</span>
                <div>
                  <div className="trace-step__title">CAPA Plan &amp; Execution</div>
                  <div className="trace-step__meta">Drafted by system · Approved &amp; verified by Quality Manager</div>
                </div>
              </div>
              <div className="trace-step">
                <span className="trace-step__code">D0–D8</span>
                <div>
                  <div className="trace-step__title">Traceable 8D Closure</div>
                  <div className="trace-step__meta">Full audit trail linking evidence, actions, and sign-offs</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Problem & How It Works */}
        <section id="how-it-works" className="landing-section">
          <div className="landing-container">
            <div className="landing-section__header">
              <h2 className="landing-section__title">From scattered spreadsheets to structured recovery</h2>
              <p className="landing-section__subtitle">
                Quality engineers lose hours chasing inspection sheets across WhatsApp and formatting
                8D reports manually. ResolveIQ keeps every step in one governed workflow.
              </p>
            </div>
            <div className="landing-grid-4">
              {HOW_IT_WORKS.map((item) => (
                <div key={item.step} className="landing-card">
                  <div className="landing-kicker" style={{ marginBottom: '10px' }}>
                    Step {item.step}
                  </div>
                  <h3 className="landing-card__title">{item.title}</h3>
                  <p className="landing-card__body">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Core Features */}
        <section id="features" className="landing-section landing-section--surface">
          <div className="landing-container">
            <div className="landing-section__header">
              <h2 className="landing-section__title">Core capabilities built for quality teams</h2>
              <p className="landing-section__subtitle">
                Every stage preserves version history, source citations, and clear separation between
                AI-drafted analysis and human-verified decisions.
              </p>
            </div>
            <div className="landing-grid-3">
              {CORE_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="landing-card">
                    <div className="landing-card__icon">
                      <Icon size={18} strokeWidth={1.5} />
                    </div>
                    <h3 className="landing-card__title">{feat.title}</h3>
                    <p className="landing-card__body">{feat.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Target Customers & Use Cases */}
        <section id="use-cases" className="landing-section">
          <div className="landing-container">
            <div className="landing-section__header">
              <h2 className="landing-section__title">Built for SME manufacturing suppliers</h2>
              <p className="landing-section__subtitle">
                Designed for Quality Managers, Supplier Quality Engineers, and Plant Heads managing
                recurring customer or supplier non-conformances.
              </p>
            </div>
            <div className="landing-grid-2">
              {USE_CASES.map((uc) => (
                <div key={uc.title} className="landing-card">
                  <h3 className="landing-card__title">{uc.title}</h3>
                  <p className="landing-card__body">{uc.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Trust, Security & Human Governance */}
        <section id="trust" className="landing-section landing-section--surface">
          <div className="landing-container">
            <div className="landing-section__header">
              <h2 className="landing-section__title">Trust, security, and human-approval principles</h2>
              <p className="landing-section__subtitle">
                AI assists with evidence organization and drafting. Accountability and sign-off always
                remain with your team.
              </p>
            </div>
            <div className="landing-grid-3">
              <div className="landing-card">
                <div className="landing-card__icon">
                  <Users size={18} strokeWidth={1.5} />
                </div>
                <h3 className="landing-card__title">No Autonomous Approvals</h3>
                <p className="landing-card__body">
                  AI-generated root causes and CAPA drafts cannot become active or close a case without
                  explicit human review and justification.
                </p>
              </div>
              <div className="landing-card">
                <div className="landing-card__icon">
                  <Lock size={18} strokeWidth={1.5} />
                </div>
                <h3 className="landing-card__title">Tenant Isolation &amp; RBAC</h3>
                <p className="landing-card__body">
                  Organization-scoped data access, HttpOnly cookie sessions, CSRF protection, and
                  UUID-based private evidence storage.
                </p>
              </div>
              <div className="landing-card">
                <div className="landing-card__icon">
                  <ShieldCheck size={18} strokeWidth={1.5} />
                </div>
                <h3 className="landing-card__title">Sanitized Pilot Option</h3>
                <p className="landing-card__body">
                  Evaluate ResolveIQ in a 2–4 week controlled pilot using masked or synthetic cases
                  with full customer data ownership.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Proposed Pricing */}
        <section id="pricing" className="landing-section">
          <div className="landing-container">
            <div className="landing-section__header">
              <h2 className="landing-section__title">Proposed plans for SME design partners</h2>
              <p className="landing-section__subtitle">
                These tiers are proposed pricing hypotheses for validation during our design-partner
                program, not final commercial quotes.
              </p>
            </div>
            <div className="landing-grid-4">
              {PROPOSED_PLANS.map((plan) => (
                <div
                  key={plan.tier}
                  className={`pricing-card ${plan.featured ? 'pricing-card--featured' : ''}`}
                >
                  <div>
                    <h3 className="landing-card__title">{plan.tier}</h3>
                    <div className="pricing-card__price">{plan.price}</div>
                    <div className="pricing-card__period">{plan.period}</div>
                    <ul className="pricing-card__list">
                      {plan.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <a
                    href="#demo-request"
                    className={`btn ${plan.featured ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    Apply for Pilot
                  </a>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="landing-section landing-section--surface">
          <div className="landing-container">
            <div className="landing-section__header">
              <h2 className="landing-section__title">Frequently asked questions</h2>
            </div>
            <div className="faq-list">
              {FAQS.map((item) => (
                <div key={item.q} className="faq-item">
                  <h3 className="faq-item__q">{item.q}</h3>
                  <p className="faq-item__a">{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Demo CTA */}
        <section id="demo-request" className="landing-section">
          <div className="landing-container">
            <div className="landing-cta-box">
              <div>
                <h2 className="landing-section__title">See the synthetic MB-204 walkthrough</h2>
                <p className="landing-section__subtitle">
                  Walk through complaint intake, evidence citations, 5-Why/Fishbone RCA, human CAPA
                  approval, and D0–D8 closure in 5 minutes, or sign in to your workspace.
                </p>
              </div>
              <div className="landing-hero__cta" style={{ marginBottom: 0 }}>
                <Link to={isAuthenticated ? '/dashboard' : '/login'} className="btn btn-primary">
                  Get Started
                </Link>
                <a href="mailto:founders@resolveiq.in?subject=ResolveIQ%20Demo%20Request" className="btn btn-secondary">
                  Request Demo by Email
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer__inner">
          <div>ResolveIQ · Supplier Quality Complaint Investigation &amp; 8D Recovery Platform</div>
          <div className="landing-footer__links">
            <a href="#how-it-works">How It Works</a>
            <a href="#features">Features</a>
            <a href="#trust">Trust &amp; Security</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <Link to="/login">Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
