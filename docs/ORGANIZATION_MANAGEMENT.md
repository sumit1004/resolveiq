# ResolveIQ — Organization Management & Invitations

## 1. Roles & Permissions (`backend/src/config/plans.js`)
- `org_owner` → maps to `admin` (full org management + ownership protection; last active owner cannot be removed)
- `org_admin` → maps to `admin` (manage org settings, members, invitations; cannot invite/promote `org_owner`)
- `quality_manager` → maps to `quality_manager` (RCA review, CAPA approval, effectiveness verification, closure)
- `quality_engineer` → maps to `inspection_engineer` (intake, evidence upload, investigation/RCA drafting)
- `action_owner` → maps to `production_manager` (execute assigned actions, submit completion evidence)
- `viewer` → read-only inspection role

## 2. Secure Invitations (`backend/src/services/organizationService.js`)
- Generates 32-byte cryptographically random token; stores only SHA-256 `token_hash` in `organization_invitations`.
- Enforces 7-day expiry, single-use acceptance, email match, and role-escalation checks.
- **Email Limitation:** Email delivery is not wired; `POST /api/organizations/current/invitations` returns `manualInviteToken` once with `emailDeliveryStatus: 'manual_delivery_required'` for out-of-band sharing.
