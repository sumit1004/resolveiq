import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { ROLES } from '../config/permissions.js';
import { AppError } from '../utils/apiResponse.js';
import defaultActivityService from './activityService.js';
import defaultCaseService from './caseService.js';

export function createInvestigationService(
  db = defaultPool,
  caseService = defaultCaseService,
  activityService = defaultActivityService
) {
  return {
    async createInvestigationVersion({
      caseId,
      agentRunId = null,
      triggerType = 'initial',
      summary,
      evidenceInventory = [],
      contradictions = [],
      observations = [],
      actorUser
    }) {
      await caseService.getCaseById(caseId, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const [verRows] = await connection.query(
          'SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM investigation_versions WHERE case_id = ? FOR UPDATE',
          [caseId]
        );
        const versionNumber = Number(verRows[0]?.max_ver || 0) + 1;
        const id = crypto.randomUUID();

        await connection.query(
          `INSERT INTO investigation_versions (
            id, case_id, agent_run_id, version_number, trigger_type, summary,
            evidence_inventory_json, contradictions_json, observations_json, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            caseId,
            agentRunId,
            versionNumber,
            triggerType,
            summary,
            JSON.stringify(evidenceInventory),
            JSON.stringify(contradictions),
            JSON.stringify(observations),
            actorUser.id
          ]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'investigation_version_created',
            description: `Evidence investigation v${versionNumber} (${triggerType}) recorded.`,
            metadata: { investigation_version_id: id, version_number: versionNumber, triggerType }
          },
          connection
        );

        await connection.commit();
        return { id, caseId, versionNumber, triggerType };
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async saveEvidenceFinding({
      caseId,
      investigationVersionId = null,
      agentRunId = null,
      finding,
      actorUser
    }) {
      await caseService.getCaseById(caseId, actorUser);

      const sources = Array.isArray(finding.sources) ? finding.sources : [];
      if (finding.findingStatus === 'supported' && sources.length === 0) {
        throw new AppError(
          'A supported finding requires at least one valid evidence source reference',
          { statusCode: 400, code: 'INVALID_SOURCE_REFERENCE' }
        );
      }

      // Referential validation: verify all referenced evidenceIds belong to this case
      for (const src of sources) {
        const [evRows] = await db.query(
          `SELECT id FROM evidence_files
           WHERE id = ? AND case_id = ? AND archived_at IS NULL
           LIMIT 1`,
          [src.evidenceId, caseId]
        );
        if (evRows.length === 0) {
          throw new AppError(
            `Invalid source reference: evidenceId "${src.evidenceId}" does not exist for this case`,
            { statusCode: 400, code: 'INVALID_SOURCE_REFERENCE' }
          );
        }
      }

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const findingId = crypto.randomUUID();
        await connection.query(
          `INSERT INTO evidence_findings (
            id, case_id, investigation_version_id, agent_run_id,
            finding_title, finding_description, finding_category, finding_status,
            classification, extracted_values_json, confidence, supersedes_finding_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            findingId,
            caseId,
            investigationVersionId,
            agentRunId,
            finding.findingTitle,
            finding.findingDescription,
            finding.findingCategory,
            finding.findingStatus,
            finding.classification,
            finding.extractedValues ? JSON.stringify(finding.extractedValues) : null,
            finding.confidence,
            finding.supersedesFindingId || null
          ]
        );

        for (const src of sources) {
          await connection.query(
            `INSERT INTO finding_sources (
              id, finding_id, evidence_id, reference_type, reference_number, excerpt
            ) VALUES (?, ?, ?, ?, ?, ?)`,
            [
              crypto.randomUUID(),
              findingId,
              src.evidenceId,
              src.referenceType,
              src.referenceNumber ?? null,
              src.excerpt ?? null
            ]
          );
        }

        await connection.commit();
        return {
          id: findingId,
          caseId,
          findingTitle: finding.findingTitle,
          findingStatus: finding.findingStatus
        };
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async createEvidenceRequest({
      caseId,
      investigationVersionId = null,
      requestedInformation,
      reason,
      relevantPartBatch = null,
      priority = 'medium',
      reviewedEvidence = [],
      actorUser
    }) {
      await caseService.getCaseById(caseId, actorUser);

      const id = crypto.randomUUID();
      await db.query(
        `INSERT INTO evidence_requests (
          id, case_id, investigation_version_id, requested_information, reason,
          relevant_part_batch, priority, reviewed_evidence_json, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
        [
          id,
          caseId,
          investigationVersionId,
          requestedInformation,
          reason,
          relevantPartBatch,
          priority,
          JSON.stringify(reviewedEvidence)
        ]
      );

      return { id, caseId, requestedInformation, priority, status: 'open' };
    },

    async getInvestigationState(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);

      const [versions] = await db.query(
        `SELECT * FROM investigation_versions
         WHERE case_id = ?
         ORDER BY version_number DESC`,
        [caseId]
      );

      const [findings] = await db.query(
        `SELECT * FROM evidence_findings
         WHERE case_id = ?
         ORDER BY created_at DESC`,
        [caseId]
      );

      const [sources] = await db.query(
        `SELECT fs.*, ef.original_filename
         FROM finding_sources fs
         INNER JOIN evidence_findings f ON f.id = fs.finding_id
         INNER JOIN evidence_files ef ON ef.id = fs.evidence_id
         WHERE f.case_id = ?`,
        [caseId]
      );

      const sourcesByFinding = new Map();
      for (const s of sources) {
        if (!sourcesByFinding.has(s.finding_id)) {
          sourcesByFinding.set(s.finding_id, []);
        }
        sourcesByFinding.get(s.finding_id).push(s);
      }

      const [evidenceRequests] = await db.query(
        `SELECT * FROM evidence_requests
         WHERE case_id = ?
         ORDER BY created_at DESC`,
        [caseId]
      );

      return {
        latestVersion: versions[0] || null,
        versions,
        findings: findings.map((f) => ({
          ...f,
          sources: sourcesByFinding.get(f.id) || []
        })),
        evidenceRequests
      };
    },

    async findSimilarCases(caseId, actorUser) {
      const target = await caseService.getCaseById(caseId, actorUser);
      const isPrivileged =
        actorUser.role === ROLES.ADMIN || actorUser.role === ROLES.QUALITY_MANAGER;

      const scopeFilter = isPrivileged ? '' : 'AND (assigned_to = ? OR created_by = ?)';
      const params = isPrivileged
        ? [caseId, target.part_number]
        : [caseId, target.part_number, actorUser.id, actorUser.id];

      const [rows] = await db.query(
        `SELECT id, case_number, part_number, batch_number, defect_category, defect_description, severity, status, created_at
         FROM cases
         WHERE id <> ? AND part_number = ? ${scopeFilter}
         ORDER BY created_at DESC
         LIMIT 5`,
        params
      );

      return rows;
    }
  };
}

export default createInvestigationService();
