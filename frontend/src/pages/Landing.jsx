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

const CORE_CAPABILITIES = [
  {
    icon: ClipboardCheck,
    title: 'Complaint Investigation',
    body: 'Track intake, defect severity, batch tolerances, and case status from new complaint to verified closure.'
  },
  {
    icon: FileSearch,
    title: 'Evidence Analysis',
    body: 'Extract dimensional rows from CSV and text-based PDFs with chunk citations and contradiction flags.'
  },
  {
    icon: GitBranch,
    title: 'Root Cause Analysis',
    body: 'Build 5-Why and 6M Fishbone trees separating why defects occurred from why inspection missed them.'
  },
  {
    icon: CheckCircle2,
    title: 'CAPA Management',
    body: 'Draft containment, corrective, preventive, and escape-prevention actions with owner due dates.'
  },
  {
    icon: FileSpreadsheet,
    title: '8D Reporting',
    body: 'Compile D0–D8 documentation with missing-information warnings and immutable audit history.'
  },
  {
    icon: ShieldCheck,
    title: 'Human Approval Gates',
    body: 'AI drafts and organizes evidence; qualified Quality Managers approve, verify, and close cases.'
  }
];

const TARGET_SEGMENTS = [
  {
    title: 'Automotive Component Suppliers',
    body: 'Tier-2 and Tier-3 precision machined, stamped, or molded part suppliers meeting OEM 8D deadlines.'
  },
  {
    title: 'Precision Engineering & CNC Shops',
    body: 'Job shops managing bore, concentricity, and surface-finish non-conformances across batch runs.'
  },
  {
    title: 'Electronics & EMS Manufacturers',
    body: 'Assembly plants coordinating incoming inspection logs, supplier containment, and repeat-defect CAPAs.'
  },
  {
    title: 'Industrial Equipment Suppliers',
    body: 'Valve, pump, casting, and fastener plants replacing scattered WhatsApp and Excel complaint threads.'
  }
];

const PROPOSED_PLANS = [
  {
    tier: 'Starter',
    price: '₹1,999',
    period: 'per month (proposed)',
    items: ['Up to 5 active users', '15 cases / month', '60 AI runs / month', '500 MB storage'],
    featured: false
  },
  {
    tier: 'Growth',
    price: '₹5,999',
    period: 'per month (proposed)',
    items: ['Up to 15 active users', '75 cases / month', '300 AI runs / month', '2 GB storage'],
    featured: true
  },
  {
    tier: 'Professional',
    price: '₹12,999',
    period: 'per month (proposed)',
    items: ['Up to 50 active users', '300 cases / month', '1,500 AI runs / month', '10 GB storage'],
    featured: false
  },
  {
    tier: 'Enterprise',
    price: 'Custom',
    period: 'tailored deployment',
    items: ['Custom volume limits', 'Dedicated isolation', 'Custom retention', 'Priority onboarding'],
    featured: false
  }
];

const FAQS = [
  {
    q: 'Does ResolveIQ replace our Quality Manager or auto-approve 8Ds',
    a: 'No. ResolveIQ extracts evidence and drafts 5-Why, Fishbone, and CAPA recommendations. Only authorized human reviewers can approve root causes, approve CAPA plans, verify effectiveness, or close cases.'
  },
  {
    q: 'Can we run a pilot without uploading confidential drawings',
    a: 'Yes. Start a 2–4 week controlled pilot using masked or sanitized historical cases before deciding whether to use live production documents.'
  },
  {
    q: 'How are scanned image-only PDFs handled',
    a: 'Text-based PDFs and CSVs are extracted deterministically. Scanned image-only PDFs without embedded text are flagged as requiring manual review.'
  },
  {
    q: 'How is organization data isolated',
    a: 'Cases, evidence files, RCA records, CAPAs, and audit logs are scoped per organization with role-based access control and CSRF-protected sessions.'
  },
  {
    q: 'Are the listed plans final commercial prices',
    a: 'No. Starter, Growth, and Professional are proposed pricing hypotheses being validated with early design-partner manufacturers.'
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
            <a href="#features">Features</a>
            <a href="#use-cases">Use cases</a>
            <a href="#trust">Trust</a>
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
        {/* One-View Hero */}
        <section className="landing-hero">
          <div className="landing-container landing-hero__grid">
            <div>
              <span className="landing-eyebrow">Supplier quality recovery platform</span>
              <h1 className="landing-hero__title">
                Turn supplier quality complaints into traceable 8D reports
              </h1>
              <p className="landing-hero__subtitle">
                Built for SME manufacturing quality teams. Upload inspection CSVs and complaint PDFs,
                trace 5-Why and Fishbone causes, enforce human CAPA approvals, and close D0–D8 audits
                in one workspace.
              </p>
              <div className="landing-hero__cta">
                <a href="#demo-request" className="btn btn-primary">
                  Book a Demo
                </a>
                <Link to={isAuthenticated ? '/dashboard' : '/login'} className="btn btn-secondary">
                  Get Started
                </Link>
              </div>

              <div className="hero-flow" aria-label="How ResolveIQ works">
                <div className="hero-flow__item">
                  <div className="hero-flow__num">01</div>
                  <div className="hero-flow__label">Complaint intake</div>
                </div>
                <div className="hero-flow__item">
                  <div className="hero-flow__num">02</div>
                  <div className="hero-flow__label">Evidence citations</div>
                </div>
                <div className="hero-flow__item">
                  <div className="hero-flow__num">03</div>
                  <div className="hero-flow__label">RCA &amp; CAPA approval</div>
                </div>
                <div className="hero-flow__item">
                  <div className="hero-flow__num">04</div>
                  <div className="hero-flow__label">Verified D0–D8 closure</div>
                </div>
              </div>
            </div>

            <div className="spec-sheet" aria-label="Synthetic MB-204 traceability preview">
              <div className="spec-sheet__bar">
                <span className="spec-sheet__title">CASE MB-204 · BATCH B-204</span>
                <span className="spec-sheet__badge">Synthetic Demo Data</span>
              </div>
              <div className="spec-sheet__metrics">
                <div className="spec-metric">
                  <div className="spec-metric__k">Specification</div>
                  <div className="spec-metric__v">10.00 ± 0.10 mm</div>
                </div>
                <div className="spec-metric">
                  <div className="spec-metric__k">Observed</div>
                  <div className="spec-metric__v spec-metric__v--warn">10.24 mm</div>
                </div>
                <div className="spec-metric">
                  <div className="spec-metric__k">Rejected qty</div>
                  <div className="spec-metric__v">120 pcs</div>
                </div>
              </div>
              <div className="spec-sheet__rows">
                <div className="spec-row">
                  <span className="spec-row__tag">D2–D3</span>
                  <div>
                    <div className="spec-row__main">Evidence &amp; containment</div>
                    <div className="spec-row__sub">Cited from inspection.csv · Batch B-204 quarantined</div>
                  </div>
                </div>
                <div className="spec-row">
                  <span className="spec-row__tag">D4</span>
                  <div>
                    <div className="spec-row__main">Occurrence vs escape causes</div>
                    <div className="spec-row__sub">CNC offset drift + gauge interval gap · QM verified</div>
                  </div>
                </div>
                <div className="spec-row">
                  <span className="spec-row__tag">D5–D8</span>
                  <div>
                    <div className="spec-row__main">Human-approved CAPA &amp; 8D</div>
                    <div className="spec-row__sub">Admin approved · Completion proof verified · Closed</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities */}
        <section id="features" className="landing-section">
          <div className="landing-container">
            <div className="landing-section__header">
              <h2 className="landing-section__title">Everything required from intake to 8D closure</h2>
              <p className="landing-section__subtitle">
                Replace scattered WhatsApp threads and manual Excel templates with one traceable
                quality recovery workflow.
              </p>
            </div>
            <div className="landing-grid-3">
              {CORE_CAPABILITIES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="landing-card">
                    <div className="landing-card__head">
                      <span className="landing-card__icon">
                        <Icon size={16} strokeWidth={1.5} />
                      </span>
                      <h3 className="landing-card__title">{feat.title}</h3>
                    </div>
                    <p className="landing-card__body">{feat.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Target Segments & Trust */}
        <section id="use-cases" className="landing-section landing-section--surface">
          <div className="landing-container">
            <div className="landing-grid-2" style={{ gap: '32px' }}>
              <div>
                <h2 className="landing-section__title" style={{ marginBottom: '16px' }}>
                  Built for SME manufacturing suppliers
                </h2>
                <div style={{ display: 'grid', gap: '12px' }}>
                  {TARGET_SEGMENTS.map((seg) => (
                    <div key={seg.title} className="landing-card">
                      <h3 className="landing-card__title" style={{ marginBottom: '4px' }}>
                        {seg.title}
                      </h3>
                      <p className="landing-card__body">{seg.body}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div id="trust">
                <h2 className="landing-section__title" style={{ marginBottom: '16px' }}>
                  Governance and security boundaries
                </h2>
                <div style={{ display: 'grid', gap: '12px' }}>
                  <div className="landing-card">
                    <div className="landing-card__head">
                      <span className="landing-card__icon">
                        <Users size={16} strokeWidth={1.5} />
                      </span>
                      <h3 className="landing-card__title">No autonomous approvals</h3>
                    </div>
                    <p className="landing-card__body">
                      AI drafts root causes and CAPA plans; self-approval is blocked and human
                      reviewers control every approval, verification, and closure gate.
                    </p>
                  </div>
                  <div className="landing-card">
                    <div className="landing-card__head">
                      <span className="landing-card__icon">
                        <Lock size={16} strokeWidth={1.5} />
                      </span>
                      <h3 className="landing-card__title">Tenant isolation and RBAC</h3>
                    </div>
                    <p className="landing-card__body">
                      Four-role RBAC, organization-scoped data isolation, HttpOnly cookies, CSRF
                      tokens, and private UUID file storage.
                    </p>
                  </div>
                  <div className="landing-card">
                    <div className="landing-card__head">
                      <span className="landing-card__icon">
                        <ShieldCheck size={16} strokeWidth={1.5} />
                      </span>
                      <h3 className="landing-card__title">Sanitized-data pilot option</h3>
                    </div>
                    <p className="landing-card__body">
                      Test the full workflow on masked or synthetic cases for 2–4 weeks with full
                      customer data ownership.
                    </p>
                  </div>
                </div>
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
                Proposed pricing hypotheses for validation during our design-partner program, not
                final commercial quotes.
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
                <details key={item.q} className="faq-item">
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Demo CTA */}
        <section id="demo-request" className="landing-section">
          <div className="landing-container">
            <div className="landing-cta-box">
              <div>
                <h2 className="landing-section__title">Walk through the synthetic MB-204 case</h2>
                <p className="landing-section__subtitle">
                  See evidence-linked RCA, human CAPA approval, and D0–D8 closure in 5 minutes, or
                  sign in to your workspace.
                </p>
              </div>
              <div className="landing-hero__cta" style={{ marginBottom: 0 }}>
                <Link to={isAuthenticated ? '/dashboard' : '/login'} className="btn btn-primary">
                  Get Started
                </Link>
                <a
                  href="mailto:founders@resolveiq.in?subject=ResolveIQ%20Demo%20Request"
                  className="btn btn-secondary"
                >
                  Book a Demo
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
            <a href="#features">Features</a>
            <a href="#use-cases">Use cases</a>
            <a href="#trust">Trust</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <Link to="/login">Sign In</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
