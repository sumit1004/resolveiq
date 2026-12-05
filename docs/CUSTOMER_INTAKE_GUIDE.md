# ResolveIQ V2 — Customer & Unified Complaint Intake Guide

## Overview

ResolveIQ V2 unifies external customer complaint submissions and internal staff intake through a shared service (`backend/src/services/intakeService.js`) backed by Migration `014` (`database/migrations/014_v2_participants_intake_notifications.sql`).

---

## 1. Public Customer Complaint Portal

- **Public Info Endpoint:** `GET /api/portal/:orgSlug/info`
  - Returns safe organization metadata for rendering the public form without authentication.
- **Public Submission Endpoint:** `POST /api/portal/:orgSlug/complaints`
  - Frontend page: `/portal/:orgSlug` (`frontend/src/pages/CustomerPortal.jsx`)
  - Creates the complaint case with `intake_source = 'customer_portal'`, stores customer contact fields (`customer_contact_name`, `customer_contact_email`, `customer_contact_phone`, `shipment_reference`), generates a `customer_portal_tokens` record, and triggers autonomous triage.
  - Returns a tracking token for `/portal/status/:token`.
- **Sanitized Public Status Endpoint:** `GET /api/portal/status/:token`
  - Frontend page: `/portal/status/:token` (`frontend/src/pages/CustomerStatus.jsx`)
  - Returns sanitized case status and timeline milestones only. Invalid or unknown tokens return HTTP `404` (`PORTAL_TOKEN_NOT_FOUND`).
  - Internal investigation notes, internal user details, and internal agent logs are never exposed.

---

## 2. Internal Unified Intake

- **Endpoint:** `POST /api/cases/intake`
- **Validation:** `createCaseSchema` (`backend/src/validators/caseValidators.js`) accepts standard complaint fields plus optional V2 intake fields:
  - `intake_source` (e.g., `internal_email`, `internal_phone`, `internal_manual`, `customer_portal`, `other`)
  - `customer_contact_name`
  - `customer_contact_email`
  - `customer_contact_phone`
  - `shipment_reference`
- **Duplicate Detection:**
  - `intakeService.submitUnifiedComplaint` checks for existing active cases in the same organization matching `part_number` and `batch_number` (and `complaint_reference` if supplied) to prevent accidental duplicate complaint creation while allowing intentional creation when appropriate.
- **Autonomous Follow-up:**
  - After case creation, the orchestrator runs asynchronously (`runFullWorkflow`) and notifies relevant quality staff via in-app `notifications`.
