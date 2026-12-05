# ResolveIQ V2 — New Case Workspace Guide

## Overview

`frontend/src/pages/CaseDetails.jsx` is refactored into a single unified 6-tab **Case Workspace** so users no longer jump across fragmented sub-dashboards to resolve a complaint.

---

## Workspace Structure (`/cases/:id`)

### Header & Case Context
- Case number, severity, current lifecycle status, intake source, part/batch metadata, and active **Case Participants** (`case_participants`) card.

### 6 Unified Tabs

1. **`Summary`**
   - Complaint overview, customer/supplier details, defect description, measurement/tolerance summary, and next required human action.
2. **`Evidence`**
   - Upload inspection/lot evidence files, inspect extracted evidence summaries, and review evidence completeness.
3. **`Investigation & RCA`**
   - Trigger or review AI investigation outputs, 5-Why / 6M root cause drafts, and submit/review RCA decisions.
4. **`Actions & Approvals`**
   - View CAPA action plans, assign action owners (automatically adding them to `case_participants`), submit completion evidence, verify effectiveness, and perform human approvals.
5. **`8D Report`**
   - Review D0–D8 sections, check closure readiness gates, and generate/export review-ready 8D documentation.
6. **`Activity`**
   - Chronological audit trail of human actions, status transitions, and AI orchestrator activity.
