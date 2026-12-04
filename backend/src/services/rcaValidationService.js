import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { AI_VALIDATION_STATUSES } from '../agents/schemas/rcaValidationSchemas.js';
import { AppError } from '../utils/apiResponse.js';
import defaultActivityService from './activityService.js';
import defaultCaseService from './caseService.js';
import defaultRcaService from './rcaService.js';

function parseJsonField(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  return value;
}

export function calibrateCandidateAssessment(item) {
  if (!AI_VALIDATION_STATUSES.includes(item.validationStatus)) {
    throw new AppError(
      `AI validation cannot assign status "${item.validationStatus}"`,
      { statusCode: 400, code: 'INVALID_AI_VALIDATION_STATUS' }
    );
  }

  const supporting = Array.isArray(item.supportingEvidence) ? item.supportingEvidence : [];
  const contradicting = Array.isArray(item.contradictingEvidence) ? item.contradictingEvidence : [];
  const missing = Array.isArray(item.missingEvidence) ? item.missingEvidence : [];

  let status = item.validationStatus;
  let confidence = item.confidence;

  // Guardrail 1: Without any supporting or contradicting evidence, status cannot be 'supported' and confidence must stay 'low'
  if (supporting.length === 0 && contradicting.length === 0) {
    if (status === 'supported') {
      status = 'inconclusive';
    }
    confidence = 'low';
  }

  // Guardrail 2: Contradicting evidence must reduce high confidence
  if (contradicting.length > 0 && confidence === 'high') {
    confidence = 'medium';
  }

  // Guardrail 3: Contradicting evidence with zero supporting evidence cannot remain 'supported'
  if (contradicting.length > 0 && supporting.length === 0 && status === 'supported') {
    status = 'contradicted';
  }

  return {
    ...item,
    validationStatus: status,
    confidence,
    supportingEvidenceCount: supporting.length,
    contradictingEvidenceCount: contradicting.length,
    missingEvidenceCount: missing.length,
    supportingEvidence: supporting,
    contradictingEvidence: contradicting,
    missingEvidence: missing
  };
}

export function createRcaValidationService(
  db = defaultPool,
  caseService = defaultCaseService,
  rcaService = defaultRcaService,
  activityService = defaultActivityService
) {
  async function validateSourceReferences(caseId, validationOutput) {
    const refs = [];
    for (const cv of validationOutput.candidateValidations || []) {
      for (const r of cv.supportingEvidence || []) refs.push(r);
      for (const r of cv.contradictingEvidence || []) refs.push(r);
    }
    const uniqueIds = [...new Set(refs.map((r) => r.evidenceId))];

    for (const evidenceId of uniqueIds) {
      const [rows] = await db.query(
        `SELECT id FROM evidence_files
         WHERE id = ? AND case_id = ? AND archived_at IS NULL
         LIMIT 1`,
        [evidenceId, caseId]
      );
      if (rows.length === 0) {
        throw new AppError(
          `Invalid source reference: evidenceId "${evidenceId}" does not exist for this case`,
          { statusCode: 400, code: 'INVALID_SOURCE_REFERENCE' }
        );
      }
    }
  }

  function validateCandidateOwnership(rcaVersion, validationOutput) {
    const candidateMap = new Map();
    for (const c of rcaVersion.occurrenceCauses || []) {
      candidateMap.set(c.id, 'occurrence');
    }
    for (const c of rcaVersion.escapeCauses || []) {
      candidateMap.set(c.id, 'escape');
    }

    for (const cv of validationOutput.candidateValidations || []) {
      const expectedTrack = candidateMap.get(cv.candidateId);
      if (!expectedTrack || expectedTrack !== cv.causeTrack) {
        throw new AppError(
          `Invalid candidate reference: candidateId "${cv.candidateId}" does not match RCA version ${rcaVersion.versionNumber}`,
          { statusCode: 400, code: 'INVALID_CANDIDATE_REFERENCE' }
        );
      }
    }
  }

  async function hydrateValidationVersion(versionRow) {
    if (!versionRow) return null;

    const [candRows] = await db.query(
      `SELECT * FROM rca_candidate_validations
       WHERE validation_version_id = ?
       ORDER BY cause_track ASC, created_at ASC`,
      [versionRow.id]
    );

    return {
      id: versionRow.id,
      caseId: versionRow.case_id,
      rcaVersionId: versionRow.rca_version_id,
      rcaVersionNumber: Number(versionRow.rca_version_number),
      validationVersionNumber: Number(versionRow.validation_version_number),
      agentRunId: versionRow.agent_run_id,
      overallStatus: versionRow.overall_status,
      summary: versionRow.summary,
      createdBy: versionRow.created_by,
      createdAt: versionRow.created_at,
      candidateValidations: candRows.map((row) => ({
        id: row.id,
        candidateId: row.candidate_id,
        causeTrack: row.cause_track,
        validationStatus: row.validation_status,
        confidence: row.confidence,
        confidenceReasoning: row.confidence_reasoning,
        supportingEvidenceCount: Number(row.supporting_evidence_count),
        contradictingEvidenceCount: Number(row.contradicting_evidence_count),
        missingEvidenceCount: Number(row.missing_evidence_count),
        majorUncertainty: row.major_uncertainty,
        evidenceCoverage: row.evidence_coverage,
        validationReasoning: row.validation_reasoning,
        evaluationDimensions: parseJsonField(row.evaluation_dimensions_json, {}),
        supportingEvidence: parseJsonField(row.supporting_evidence_json, []),
        contradictingEvidence: parseJsonField(row.contradicting_evidence_json, []),
        missingEvidence: parseJsonField(row.missing_evidence_json, []),
        requiredInvestigation: parseJsonField(row.required_investigation_json, []),
        createdAt: row.created_at
      }))
    };
  }

  async function listHumanReviewsForRca(rcaVersionId) {
    const [rows] = await db.query(
      `SELECT r.*, u.full_name AS reviewer_name, u.role AS reviewer_role
       FROM rca_human_reviews r
       LEFT JOIN users u ON u.id = r.reviewed_by
       WHERE r.rca_version_id = ?
       ORDER BY r.reviewed_at DESC`,
      [rcaVersionId]
    );
    return rows.map((r) => ({
      id: r.id,
      caseId: r.case_id,
      rcaVersionId: r.rca_version_id,
      candidateId: r.candidate_id,
      validationVersionId: r.validation_version_id,
      decision: r.decision,
      justification: r.justification,
      reviewedBy: r.reviewed_by,
      reviewerName: r.reviewer_name || null,
      reviewerRole: r.reviewer_role || null,
      reviewedAt: r.reviewed_at
    }));
  }

  return {
    async saveValidationVersion({
      caseId,
      rcaVersion,
      agentRunId = null,
      validationOutput,
      actorUser
    }) {
      await rcaService.assertEligibleCaseForRca(caseId, actorUser);
      await validateSourceReferences(caseId, validationOutput);
      validateCandidateOwnership(rcaVersion, validationOutput);

      const calibratedCandidates = (validationOutput.candidateValidations || []).map(
        calibrateCandidateAssessment
      );

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const [verRows] = await connection.query(
          'SELECT COALESCE(MAX(validation_version_number), 0) AS max_ver FROM rca_validation_versions WHERE rca_version_id = ? FOR UPDATE',
          [rcaVersion.id]
        );
        const validationVersionNumber = Number(verRows[0]?.max_ver || 0) + 1;
        const validationVersionId = crypto.randomUUID();

        await connection.query(
          `INSERT INTO rca_validation_versions (
            id, case_id, rca_version_id, rca_version_number, validation_version_number,
            agent_run_id, overall_status, summary, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            validationVersionId,
            caseId,
            rcaVersion.id,
            rcaVersion.versionNumber,
            validationVersionNumber,
            agentRunId,
            validationOutput.overallStatus || 'completed',
            validationOutput.summary,
            actorUser.id
          ]
        );

        for (const cv of calibratedCandidates) {
          await connection.query(
            `INSERT INTO rca_candidate_validations (
              id, validation_version_id, case_id, rca_version_id, candidate_id, cause_track,
              validation_status, confidence, confidence_reasoning,
              supporting_evidence_count, contradicting_evidence_count, missing_evidence_count,
              major_uncertainty, evidence_coverage, validation_reasoning,
              evaluation_dimensions_json, supporting_evidence_json, contradicting_evidence_json,
              missing_evidence_json, required_investigation_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              crypto.randomUUID(),
              validationVersionId,
              caseId,
              rcaVersion.id,
              cv.candidateId,
              cv.causeTrack,
              cv.validationStatus,
              cv.confidence,
              cv.confidenceReasoning,
              cv.supportingEvidenceCount,
              cv.contradictingEvidenceCount,
              cv.missingEvidenceCount,
              cv.majorUncertainty,
              cv.evidenceCoverage,
              cv.validationReasoning,
              JSON.stringify(cv.evaluationDimensions),
              JSON.stringify(cv.supportingEvidence),
              JSON.stringify(cv.contradictingEvidence),
              JSON.stringify(cv.missingEvidence),
              JSON.stringify(cv.requiredInvestigation || [])
            ]
          );
        }

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'rca_validation_created',
            description: `RCA v${rcaVersion.versionNumber} validation v${validationVersionNumber} (${validationOutput.overallStatus}) recorded.`,
            metadata: {
              rca_version_id: rcaVersion.id,
              rca_version_number: rcaVersion.versionNumber,
              validation_version_id: validationVersionId,
              validation_version_number: validationVersionNumber
            }
          },
          connection
        );

        await connection.commit();

        const [savedRows] = await db.query(
          'SELECT * FROM rca_validation_versions WHERE id = ? LIMIT 1',
          [validationVersionId]
        );
        return hydrateValidationVersion(savedRows[0]);
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async getLatestValidation(caseId, rcaVersionNumber, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const rcaVersion = await rcaService.getRcaVersion(caseId, rcaVersionNumber, actorUser);

      const [verRows] = await db.query(
        `SELECT * FROM rca_validation_versions
         WHERE rca_version_id = ?
         ORDER BY validation_version_number DESC`,
        [rcaVersion.id]
      );

      const latestValidation =
        verRows.length > 0 ? await hydrateValidationVersion(verRows[0]) : null;
      const humanReviews = await listHumanReviewsForRca(rcaVersion.id);

      return {
        rcaVersionId: rcaVersion.id,
        rcaVersionNumber: rcaVersion.versionNumber,
        latestValidation,
        validationVersions: verRows.map((v) => ({
          id: v.id,
          validationVersionNumber: Number(v.validation_version_number),
          overallStatus: v.overall_status,
          summary: v.summary,
          createdBy: v.created_by,
          createdAt: v.created_at
        })),
        humanReviews
      };
    },

    async getValidationHistory(caseId, rcaVersionNumber, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const rcaVersion = await rcaService.getRcaVersion(caseId, rcaVersionNumber, actorUser);

      const [verRows] = await db.query(
        `SELECT * FROM rca_validation_versions
         WHERE rca_version_id = ?
         ORDER BY validation_version_number DESC`,
        [rcaVersion.id]
      );

      const versions = [];
      for (const row of verRows) {
        versions.push(await hydrateValidationVersion(row));
      }
      const humanReviews = await listHumanReviewsForRca(rcaVersion.id);

      return {
        rcaVersionId: rcaVersion.id,
        rcaVersionNumber: rcaVersion.versionNumber,
        versions,
        humanReviews
      };
    },

    async submitHumanReview({
      caseId,
      rcaVersionNumber,
      causeId,
      decision,
      justification,
      validationVersionId = null,
      actorUser
    }) {
      if (!hasPermission(actorUser?.role, PERMISSIONS.RCA_REVIEW)) {
        throw new AppError('You do not have permission to review or verify root causes', {
          statusCode: 403,
          code: 'FORBIDDEN'
        });
      }

      await caseService.getCaseById(caseId, actorUser);
      const rcaVersion = await rcaService.getRcaVersion(caseId, rcaVersionNumber, actorUser);

      const allCandidates = [
        ...(rcaVersion.occurrenceCauses || []),
        ...(rcaVersion.escapeCauses || [])
      ];
      const candidate = allCandidates.find((c) => c.id === causeId);
      if (!candidate) {
        throw new AppError(
          `Cause candidate "${causeId}" not found in RCA version ${rcaVersion.versionNumber}`,
          { statusCode: 404, code: 'CAUSE_CANDIDATE_NOT_FOUND' }
        );
      }

      if (validationVersionId) {
        const [valRows] = await db.query(
          `SELECT id FROM rca_validation_versions
           WHERE id = ? AND rca_version_id = ?
           LIMIT 1`,
          [validationVersionId, rcaVersion.id]
        );
        if (valRows.length === 0) {
          throw new AppError('Referenced validation version does not belong to this RCA version', {
            statusCode: 400,
            code: 'INVALID_VALIDATION_VERSION'
          });
        }
      }

      const reviewId = crypto.randomUUID();
      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        await connection.query(
          `INSERT INTO rca_human_reviews (
            id, case_id, rca_version_id, candidate_id, validation_version_id,
            decision, justification, reviewed_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            reviewId,
            caseId,
            rcaVersion.id,
            causeId,
            validationVersionId,
            decision,
            justification.trim(),
            actorUser.id
          ]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'rca_human_review_recorded',
            description: `Quality Manager marked "${candidate.title}" as ${decision} (RCA v${rcaVersion.versionNumber}).`,
            metadata: {
              review_id: reviewId,
              rca_version_id: rcaVersion.id,
              candidate_id: causeId,
              decision
            }
          },
          connection
        );

        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }

      const humanReviews = await listHumanReviewsForRca(rcaVersion.id);
      const review = humanReviews.find((r) => r.id === reviewId) || null;
      return {
        review,
        humanReviews
      };
    }
  };
}

export default createRcaValidationService();
