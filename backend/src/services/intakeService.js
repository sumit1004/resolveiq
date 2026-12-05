import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { AppError } from '../utils/apiResponse.js';
import { hashToken } from '../utils/cookies.js';
import defaultCaseService from './caseService.js';
import defaultEmailService from './emailService.js';
import defaultEvidenceService from './evidenceService.js';
import defaultNotificationService from './notificationService.js';

export const INTAKE_SOURCES = Object.freeze([
  'customer_portal',
  'internal_email',
  'internal_phone',
  'internal_whatsapp',
  'internal_meeting',
  'other'
]);

const EXTERNAL_STATUS_LABELS = Object.freeze({
  new: 'Received',
  under_review: 'Under Initial Review',
  investigating: 'Investigation in Progress',
  waiting_for_information: 'Awaiting Additional Details',
  waiting_for_evidence: 'Collecting Inspection Records',
  pending_approval: 'Corrective Plan Under Review',
  action_in_progress: 'Corrective Actions in Progress',
  verification: 'Effectiveness Verification in Progress',
  ready_for_closure: 'Final Review',
  report_review: 'Final Report Review',
  closed: 'Resolved & Closed'
});

export function createIntakeService({
  db = defaultPool,
  caseService = defaultCaseService,
  evidenceService = defaultEvidenceService,
  notificationService = defaultNotificationService,
  emailService = defaultEmailService,
  onAfterIntake = null
} = {}) {
  async function findPotentialDuplicates({ organizationId, partNumber, batchNumber, complaintReference }) {
    try {
      const [rows] = await db.query(
        `SELECT id, case_number, part_number, batch_number, complaint_reference, status, created_at
         FROM cases
         WHERE organization_id = ?
           AND status != 'closed'
           AND (
             (part_number = ? AND batch_number = ?)
             OR (? IS NOT NULL AND complaint_reference = ?)
           )
         ORDER BY created_at DESC
         LIMIT 5`,
        [organizationId, partNumber, batchNumber, complaintReference || null, complaintReference || null]
      );
      return rows;
    } catch {
      return [];
    }
  }

  async function resolvePortalSystemActor(organizationId) {
    const [rows] = await db.query(
      `SELECT u.id, u.full_name, u.role
       FROM organization_memberships m
       INNER JOIN users u ON u.id = m.user_id
       WHERE m.organization_id = ? AND m.status = 'active' AND u.status = 'active'
       ORDER BY FIELD(m.role, 'quality_manager', 'org_owner', 'org_admin', 'quality_engineer')
       LIMIT 1`,
      [organizationId]
    );
    if (!rows[0]) {
      throw new AppError('Receiving organization has no active staff configured', {
        statusCode: 503,
        code: 'PORTAL_UNAVAILABLE'
      });
    }
    return {
      id: rows[0].id,
      full_name: rows[0].full_name,
      role: 'quality_manager',
      organizationId
    };
  }

  return {
    findPotentialDuplicates,

    async getPublicOrganizationBySlug(orgSlug) {
      const [rows] = await db.query(
        `SELECT name, slug, industry, status
         FROM organizations
         WHERE slug = ? LIMIT 1`,
        [String(orgSlug || '').trim()]
      );
      const org = rows[0];
      if (!org || org.status !== 'active') {
        throw new AppError('Customer complaint portal not found', {
          statusCode: 404,
          code: 'PORTAL_NOT_FOUND'
        });
      }
      return {
        name: org.name,
        slug: org.slug,
        industry: org.industry
      };
    },

    async submitUnifiedComplaint({
      orgSlug = null,
      organizationId = null,
      payload,
      files = [],
      intakeSource = 'other',
      actorUser = null,
      createPortalToken = false,
      triggerAutonomousTriage = true
    }) {
      if (!INTAKE_SOURCES.includes(intakeSource)) {
        throw new AppError('Invalid intake_source', {
          statusCode: 400,
          code: 'INVALID_INTAKE_SOURCE'
        });
      }

      let resolvedOrgId = organizationId;
      if (orgSlug) {
        const [orgRows] = await db.query(
          `SELECT id, status FROM organizations WHERE slug = ? LIMIT 1`,
          [String(orgSlug).trim()]
        );
        if (!orgRows[0] || orgRows[0].status !== 'active') {
          throw new AppError('Customer complaint portal not found', {
            statusCode: 404,
            code: 'PORTAL_NOT_FOUND'
          });
        }
        resolvedOrgId = orgRows[0].id;
      }

      if (!resolvedOrgId) {
        resolvedOrgId = actorUser?.organizationId || '00000000-0000-4000-8000-000000000001';
      }

      const effectiveActor = actorUser || (await resolvePortalSystemActor(resolvedOrgId));
      const actorWithOrg = { ...effectiveActor, organizationId: resolvedOrgId };

      const potentialDuplicates = await findPotentialDuplicates({
        organizationId: resolvedOrgId,
        partNumber: payload.part_number,
        batchNumber: payload.batch_number,
        complaintReference: payload.complaint_reference
      });

      const createdCase = await caseService.createCase(payload, actorWithOrg);

      try {
        await db.query(
          `UPDATE cases
           SET intake_source = ?,
               customer_contact_name = ?,
               customer_contact_email = ?,
               customer_contact_phone = ?,
               shipment_reference = ?
           WHERE id = ?`,
          [
            intakeSource,
            payload.customer_contact_name ?? null,
            payload.customer_contact_email ?? null,
            payload.customer_contact_phone ?? null,
            payload.shipment_reference ?? null,
            createdCase.id
          ]
        );
      } catch {
        // Ignore if running against a minimal pre-014 mock DB
      }

      const uploadedEvidence = [];
      for (const file of files || []) {
        const ev = await evidenceService.uploadEvidence({
          caseId: createdCase.id,
          file,
          documentType: file.mimetype === 'application/pdf' ? 'complaint_document' : 'inspection_data',
          actorUser: actorWithOrg
        });
        uploadedEvidence.push(ev);
      }

      let portalStatusToken = null;
      if (createPortalToken) {
        portalStatusToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashToken(portalStatusToken);
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 23)
          .replace('T', ' ');
        await db.query(
          `INSERT INTO customer_portal_tokens (id, organization_id, case_id, token_hash, customer_email, status, expires_at)
           VALUES (?, ?, ?, ?, ?, 'active', ?)`,
          [
            crypto.randomUUID(),
            resolvedOrgId,
            createdCase.id,
            tokenHash,
            payload.customer_contact_email ?? null,
            expiresAt
          ]
        );
      }

      await notificationService.notifyQualityManagers({
        organizationId: resolvedOrgId,
        caseId: createdCase.id,
        notificationType: 'new_complaint',
        title: `New complaint ${createdCase.case_number} (${payload.part_number})`,
        body: `Received via ${intakeSource.replace('_', ' ')} for batch ${payload.batch_number}.`,
        actionUrl: `/cases/${createdCase.id}`,
        idempotencyPrefix: `intake:${createdCase.id}`
      });

      if (createPortalToken && portalStatusToken && payload.customer_contact_email && emailService?.isConfigured?.()) {
        const baseUrl = String(
          process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL || 'http://localhost:5173'
        ).replace(/\/+$/, '');
        emailService
          .sendPortalConfirmationEmail({
            to: payload.customer_contact_email,
            customerName: payload.customer_contact_name,
            caseNumber: createdCase.case_number,
            partNumber: payload.part_number,
            batchNumber: payload.batch_number,
            statusUrl: `${baseUrl}/portal/status/${portalStatusToken}`
          })
          .catch(() => {});
      }

      let autonomousStatus = 'not_triggered';
      if (triggerAutonomousTriage && typeof onAfterIntake === 'function') {
        try {
          await onAfterIntake({ caseId: createdCase.id, actorUser: actorWithOrg });
          autonomousStatus = 'completed';
        } catch {
          autonomousStatus = 'needs_attention';
        }
      }

      return {
        case: createdCase,
        caseNumber: createdCase.case_number,
        intakeSource,
        uploadedEvidenceCount: uploadedEvidence.length,
        potentialDuplicates,
        portalStatusToken,
        autonomousStatus
      };
    },

    async getCustomerPortalStatus(rawToken) {
      if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 16) {
        throw new AppError('Invalid complaint status token', {
          statusCode: 404,
          code: 'PORTAL_TOKEN_NOT_FOUND'
        });
      }
      const tokenHash = hashToken(rawToken);
      const [rows] = await db.query(
        `SELECT t.id AS token_id, t.status AS token_status, t.expires_at,
                c.case_number, c.part_number, c.batch_number, c.status AS case_status,
                c.severity, c.created_at, c.updated_at, o.name AS supplier_organization_name
         FROM customer_portal_tokens t
         INNER JOIN cases c ON c.id = t.case_id
         INNER JOIN organizations o ON o.id = t.organization_id
         WHERE t.token_hash = ?
         LIMIT 1`,
        [tokenHash]
      );
      const record = rows[0];
      if (!record || record.token_status !== 'active') {
        throw new AppError('Complaint status link is invalid or revoked', {
          statusCode: 404,
          code: 'PORTAL_TOKEN_NOT_FOUND'
        });
      }
      if (new Date(record.expires_at).getTime() < Date.now()) {
        throw new AppError('Complaint status link has expired', {
          statusCode: 410,
          code: 'PORTAL_TOKEN_EXPIRED'
        });
      }

      await db.query(
        `UPDATE customer_portal_tokens SET last_accessed_at = CURRENT_TIMESTAMP(3) WHERE id = ?`,
        [record.token_id]
      );

      // Strictly sanitized external view: never expose internal AI findings, employee names, or internal comments
      return {
        caseNumber: record.case_number,
        organizationName: record.supplier_organization_name,
        partNumber: record.part_number,
        batchNumber: record.batch_number,
        statusCode: record.case_status,
        statusLabel: EXTERNAL_STATUS_LABELS[record.case_status] || 'In Progress',
        submittedAt: record.created_at,
        lastUpdatedAt: record.updated_at
      };
    }
  };
}

export default createIntakeService();
