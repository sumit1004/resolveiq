# ResolveIQ — Multi-Tenant Security Model

## 1. Tenant Context Resolution (`backend/src/middleware/tenantContext.js`)
- Every tenant-scoped request resolves `req.tenant` from `organization_memberships` joined with `organizations` for the authenticated `req.user.id`.
- Client-supplied `x-organization-id` headers are **never trusted** without verifying an `active` membership row (`TENANT_ACCESS_DENIED` `403`) and an `active` organization status (`TENANT_SUSPENDED` `403`).
- `req.body.organization_id` and `req.query.organization_id` are never used for tenant authorization.

## 2. Tenant-Scoped Authorization & IDOR Prevention
- `cases.organization_id` is `NOT NULL` with FK `fk_cases_organization`.
- `canUserAccessCase(user, caseRecord)` rejects any cross-organization access (`user.organizationId !== caseRecord.organization_id`), even for `admin` or `quality_manager` roles.
- All child resources (evidence upload/download, investigation, RCA, CAPA, approvals, execution, 8D report, closure, case activities, dashboard summary) enforce ownership through `cases.organization_id`.

## 3. Platform Super-Admin Boundary
- Platform admin endpoints (`/api/organizations/platform/all`, `/api/organizations/platform/:orgId/status`) expose only organization metadata, subscription status, and aggregate counts — never customer evidence files, complaint narratives, or 8D documents.
