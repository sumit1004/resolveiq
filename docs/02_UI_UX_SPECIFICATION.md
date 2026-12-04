# ResolveIQ — UI/UX Specification
**Version 1.0 · Desktop-first industrial SaaS · React + standard CSS**

## 1. Experience goals
The interface must make a complex quality investigation understandable to a quality manager in seconds. It should feel like a credible industrial operations product—not a chatbot. Prioritize case status, evidence provenance, human review and next actions.

## 2. Information architecture
- Overview
- Cases
  - All Cases
  - New Complaint
  - Case Workspace
- Evidence
- Root Cause Analysis
- Corrective Actions
- 8D Reports
- Agent Activity
- Settings (minimal/demo)

Primary navigation: persistent left sidebar; top bar contains workspace, global search placeholder (nonfunctional in MVP), notifications placeholder and user menu. Case detail pages use tabs or anchored sections without excessive navigation.

## 3. Design system tokens
| Token | Value / direction |
|---|---|
| App background | #F5F7FA |
| Surface | #FFFFFF |
| Primary text | #17212F |
| Secondary text | #667085 |
| Border | #E4E8EF |
| Primary accent | #245B8F (industrial blue) |
| Secondary accent | #167C80 (teal) |
| Success | #16845B |
| Warning | #B7791F |
| Danger | #C34242 |
| Info | #3478B8 |
| Font | Inter/system sans-serif |
| Base spacing | 4px scale: 4, 8, 12, 16, 24, 32 |
| Radius | 8px controls; 12px cards |
| Shadows | Subtle, used sparingly |

Use standard CSS variables. No Tailwind. Typography: 12–13px metadata, 14px body, 16px section heading, 22–28px page title. Ensure contrast and visible keyboard focus.

## 4. Shared components
- AppShell, Sidebar, Topbar, Breadcrumbs
- PageHeader, MetricCard, StatusBadge, SeverityBadge
- DataTable, FilterBar, EmptyState, ErrorState, Skeleton
- FileUploader, FileRow, EvidenceReference
- CaseStatusStepper, ActivityTimeline, AgentRunCard
- FindingCard, HypothesisCard, ApprovalPanel
- ActionTaskCard, OwnerAvatar/Initials
- EightDSection, ReportPreview, ConfirmationDialog
- Toast/InlineAlert, Pagination

Every async component needs loading, empty, error and success states. Destructive/review actions require confirmation or clear undo path.

## 5. Page specifications
### 5.1 Dashboard
Layout: page title + “New complaint” primary action; KPI row (Open cases, Investigating, Pending approvals, Overdue actions); case table; recent agent activity panel.
Table columns: Case ID, Customer, Part, Batch, Severity, Status, Due date, Updated.
Filters: status, severity, due date. Empty state directs user to create first case.
MVP metrics are calculated from persisted records; no fabricated values.

### 5.2 Complaint Intake
Two-column form: complaint source (paste text / upload PDF) and extracted fields. Fields: customer, complaint reference, received date, part number, batch number, defect description, specification, observed measurement, rejected quantity, due date, priority. Show confidence/needs-review per extracted field. User confirms before creating.
Upload rules and file limits displayed. Unknown extraction is blank/“Needs review”, never guessed.

### 5.3 Investigation Workspace (primary demo)
Header: case number, part/batch, severity, status, due date.
Main 3-column desktop layout:
- Left: complaint summary, case status, documents.
- Center: chronological activity timeline (specialist, tool, result, timestamp).
- Right: findings, missing evidence, hypotheses and pending approvals.
Bottom/secondary tab: corrective actions and report preview.
Must distinguish “AI proposed”, “Human approved”, “In progress”, “Evidence submitted”, “Verified by reviewer”.
New evidence button remains visible.

### 5.4 Evidence Vault
List file name, type, upload time, parse status, part/batch match, finding count. Detail drawer shows extracted text/rows and source references. Missing-evidence requests shown separately. Conflicts display both source values and references.

### 5.5 Root Cause Analysis
Defect statement; 5-Why chain; Fishbone categories (Machine, Method, Material, Measurement, Manpower, Environment); hypothesis cards with status, confidence label (qualitative unless calibrated), supporting evidence, counter-evidence and missing proof. Review controls: approve hypothesis, reject, request more evidence. Never label “verified” from model confidence alone.

### 5.6 Corrective Actions
Table/cards with action, type (containment/corrective/preventive), owner, due date, approval, status, required proof. Proposed actions have Approve/Reject. Approved actions can be assigned and tracked. Completion requires evidence submission and reviewer verification; no automatic completion from AI text.

### 5.7 8D Report
D0–D8 accordion/sections; status per discipline; source references; pending information; report version and reviewer state. Export/print action. Draft watermark until approved. D7 effectiveness and D8 closure must remain pending unless evidence/time window and reviewer decision exist.

### 5.8 Agent Activity
Filter by case/specialist/status. Show run, tool name, start/end, safe input/output summary, result and error. Do not expose API keys, raw secrets or unnecessary personal data.

### 5.9 Login/Landing
Hackathon: seeded demo login or minimal sign-in. No elaborate marketing site. Production: authentication, password reset and workspace selection.

## 6. Responsive behavior
Desktop-first (1440px target). At 1024px collapse sidebar. At tablet stack investigation columns. At mobile convert tables to cards, keep case status and primary actions visible, make evidence references tappable. Avoid horizontal overflow.

## 7. Interaction rules
- Every state-changing action has visible feedback.
- Approval/rejection asks for optional mandatory reason according to policy.
- Upload shows progress and parse result.
- Long agent runs show step progress and allow safe refresh; do not imply cancellation if not implemented.
- Poll run status at bounded interval; stop polling on terminal state.
- Empty/error states include recovery action.
- Never show a success state before server confirmation.

## 8. Design handoff checklist
- Figma/Stitch frames: Dashboard, Complaint Intake, Investigation Workspace, RCA, Corrective Actions, 8D Report.
- Components and tokens documented.
- Desktop 1440, tablet 768, mobile 390 frames.
- Include empty/loading/error/approval states.
- Use synthetic MB-204 content only.
- All text and numbers must match data fixtures and backend contracts.
