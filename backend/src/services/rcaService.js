import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { CASE_STATUSES } from '../config/caseStatus.js';
import { FISHBONE_CATEGORIES } from '../agents/schemas/rcaSchemas.js';
import { AppError } from '../utils/apiResponse.js';
import defaultActivityService from './activityService.js';
import defaultCaseService from './caseService.js';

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

function collectAllSourceRefs(rcaOutput) {
  const refs = [];
  for (const why of rcaOutput.fiveWhys || []) {
    for (const r of why.supportingEvidence || []) refs.push(r);
    for (const r of why.contradictingEvidence || []) refs.push(r);
  }
  for (const cat of FISHBONE_CATEGORIES) {
    for (const cause of rcaOutput.fishbone?.[cat] || []) {
      for (const r of cause.supportingEvidence || []) refs.push(r);
      for (const r of cause.contradictingEvidence || []) refs.push(r);
    }
  }
  for (const cand of [...(rcaOutput.occurrenceCauses || []), ...(rcaOutput.escapeCauses || [])]) {
    for (const r of cand.supportingEvidence || []) refs.push(r);
    for (const r of cand.contradictingEvidence || []) refs.push(r);
  }
  return refs;
}

function normalizeValidationStatus(status, supportingEvidence) {
  if (status === 'supported' && (!Array.isArray(supportingEvidence) || supportingEvidence.length === 0)) {
    return 'unverified';
  }
  return status || 'unverified';
}

export function createRcaService(
  db = defaultPool,
  caseService = defaultCaseService,
  activityService = defaultActivityService
) {
  async function validateSourceReferences(caseId, rcaOutput) {
    const refs = collectAllSourceRefs(rcaOutput);
    const uniqueEvidenceIds = [...new Set(refs.map((r) => r.evidenceId))];

    for (const evidenceId of uniqueEvidenceIds) {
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

  async function hydrateRcaVersion(versionRow) {
    if (!versionRow) return null;

    const [whyRows] = await db.query(
      `SELECT id, path_label, sequence_number, question, proposed_answer, explanation,
              confidence, validation_status, is_hypothesis, missing_information_json,
              supporting_evidence_json, contradicting_evidence_json, created_at
       FROM rca_five_whys
       WHERE rca_version_id = ?
       ORDER BY path_label ASC, sequence_number ASC`,
      [versionRow.id]
    );

    const [fishboneRows] = await db.query(
      `SELECT id, category, cause_description, reasoning, confidence, validation_status,
              is_direct_evidence, supporting_evidence_json, contradicting_evidence_json,
              required_additional_evidence_json, created_at
       FROM rca_fishbone_causes
       WHERE rca_version_id = ?
       ORDER BY category ASC, created_at ASC`,
      [versionRow.id]
    );

    const [candidateRows] = await db.query(
      `SELECT id, cause_track, title, description, reasoning, grounding_type, confidence,
              validation_status, supporting_evidence_json, contradicting_evidence_json,
              evidence_gaps_json, created_at
       FROM rca_cause_candidates
       WHERE rca_version_id = ?
       ORDER BY cause_track ASC, created_at ASC`,
      [versionRow.id]
    );

    const fishbone = {
      Man: [],
      Machine: [],
      Method: [],
      Material: [],
      Measurement: [],
      Environment: []
    };

    for (const row of fishboneRows) {
      if (fishbone[row.category]) {
        fishbone[row.category].push({
          id: row.id,
          category: row.category,
          causeDescription: row.cause_description,
          reasoning: row.reasoning,
          confidence: row.confidence,
          validationStatus: row.validation_status,
          isDirectEvidence: Boolean(row.is_direct_evidence),
          supportingEvidence: parseJsonField(row.supporting_evidence_json, []),
          contradictingEvidence: parseJsonField(row.contradicting_evidence_json, []),
          requiredAdditionalEvidence: parseJsonField(row.required_additional_evidence_json, [])
        });
      }
    }

    const occurrenceCauses = [];
    const escapeCauses = [];

    for (const row of candidateRows) {
      const mapped = {
        id: row.id,
        causeTrack: row.cause_track,
        title: row.title,
        description: row.description,
        reasoning: row.reasoning,
        groundingType: row.grounding_type,
        confidence: row.confidence,
        validationStatus: row.validation_status,
        supportingEvidence: parseJsonField(row.supporting_evidence_json, []),
        contradictingEvidence: parseJsonField(row.contradicting_evidence_json, []),
        evidenceGaps: parseJsonField(row.evidence_gaps_json, [])
      };
      if (row.cause_track === 'occurrence') {
        occurrenceCauses.push(mapped);
      } else {
        escapeCauses.push(mapped);
      }
    }

    return {
      id: versionRow.id,
      caseId: versionRow.case_id,
      investigationVersionId: versionRow.investigation_version_id,
      agentRunId: versionRow.agent_run_id,
      versionNumber: Number(versionRow.version_number),
      triggerType: versionRow.trigger_type,
      analysisStatus: versionRow.analysis_status,
      problemStatement: versionRow.problem_statement,
      summary: versionRow.summary,
      overallConfidence: versionRow.overall_confidence,
      observedFacts: parseJsonField(versionRow.observed_facts_json, []),
      assumptions: parseJsonField(versionRow.assumptions_json, []),
      missingInformation: parseJsonField(versionRow.missing_information_json, []),
      causalPaths: parseJsonField(versionRow.causal_paths_json, []),
      fiveWhys: whyRows.map((w) => ({
        id: w.id,
        pathLabel: w.path_label,
        sequenceNumber: Number(w.sequence_number),
        question: w.question,
        proposedAnswer: w.proposed_answer,
        explanation: w.explanation,
        confidence: w.confidence,
        status: w.validation_status,
        isHypothesis: Boolean(w.is_hypothesis),
        missingInformation: parseJsonField(w.missing_information_json, []),
        supportingEvidence: parseJsonField(w.supporting_evidence_json, []),
        contradictingEvidence: parseJsonField(w.contradicting_evidence_json, [])
      })),
      fishbone,
      occurrenceCauses,
      escapeCauses,
      createdBy: versionRow.created_by,
      createdAt: versionRow.created_at
    };
  }

  async function insertEvidenceRefs(connection, { rcaVersionId, caseId, entityType, entityId, supporting, contradicting }) {
    const rows = [
      ...(supporting || []).map((ref) => ({ stance: 'supporting', ref })),
      ...(contradicting || []).map((ref) => ({ stance: 'contradicting', ref }))
    ];
    for (const { stance, ref } of rows) {
      await connection.query(
        `INSERT INTO rca_evidence_references (
          id, rca_version_id, case_id, entity_type, entity_id, stance,
          evidence_id, reference_type, reference_number, excerpt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          rcaVersionId,
          caseId,
          entityType,
          entityId,
          stance,
          ref.evidenceId,
          ref.referenceType,
          ref.referenceNumber ?? null,
          ref.excerpt ? String(ref.excerpt).slice(0, 500) : null
        ]
      );
    }
  }

  return {
    async assertEligibleCaseForRca(caseId, actorUser) {
      const caseRecord = await caseService.getCaseById(caseId, actorUser);
      if (caseRecord.status === CASE_STATUSES.CLOSED) {
        throw new AppError('Cannot generate Root Cause Analysis for a closed case', {
          statusCode: 409,
          code: 'CASE_NOT_ELIGIBLE_FOR_RCA'
        });
      }
      return caseRecord;
    },

    async saveRcaVersion({
      caseId,
      investigationVersionId = null,
      agentRunId = null,
      triggerType = 'initial',
      rcaOutput,
      actorUser
    }) {
      await this.assertEligibleCaseForRca(caseId, actorUser);
      await validateSourceReferences(caseId, rcaOutput);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const [verRows] = await connection.query(
          'SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM rca_versions WHERE case_id = ? FOR UPDATE',
          [caseId]
        );
        const versionNumber = Number(verRows[0]?.max_ver || 0) + 1;
        const rcaVersionId = crypto.randomUUID();

        await connection.query(
          `INSERT INTO rca_versions (
            id, case_id, investigation_version_id, agent_run_id, version_number, trigger_type,
            analysis_status, problem_statement, summary, overall_confidence,
            observed_facts_json, assumptions_json, missing_information_json, causal_paths_json, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rcaVersionId,
            caseId,
            investigationVersionId,
            agentRunId,
            versionNumber,
            triggerType,
            rcaOutput.analysisStatus || 'completed',
            rcaOutput.problemStatement,
            rcaOutput.summary,
            rcaOutput.overallConfidence || 'low',
            JSON.stringify(rcaOutput.observedFacts || []),
            JSON.stringify(rcaOutput.assumptions || []),
            JSON.stringify(rcaOutput.missingInformation || []),
            JSON.stringify(rcaOutput.causalPaths || []),
            actorUser.id
          ]
        );

        for (const why of rcaOutput.fiveWhys || []) {
          const whyId = crypto.randomUUID();
          const status = normalizeValidationStatus(why.status, why.supportingEvidence);
          await connection.query(
            `INSERT INTO rca_five_whys (
              id, rca_version_id, case_id, path_label, sequence_number, question,
              proposed_answer, explanation, confidence, validation_status, is_hypothesis,
              missing_information_json, supporting_evidence_json, contradicting_evidence_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              whyId,
              rcaVersionId,
              caseId,
              why.pathLabel || 'Primary Path',
              why.sequenceNumber,
              why.question,
              why.proposedAnswer ?? null,
              why.explanation,
              why.confidence,
              status,
              why.isHypothesis !== false,
              JSON.stringify(why.missingInformation || []),
              JSON.stringify(why.supportingEvidence || []),
              JSON.stringify(why.contradictingEvidence || [])
            ]
          );
          await insertEvidenceRefs(connection, {
            rcaVersionId,
            caseId,
            entityType: 'five_why',
            entityId: whyId,
            supporting: why.supportingEvidence,
            contradicting: why.contradictingEvidence
          });
        }

        for (const category of FISHBONE_CATEGORIES) {
          for (const cause of rcaOutput.fishbone?.[category] || []) {
            const causeId = crypto.randomUUID();
            const validationStatus = normalizeValidationStatus(
              cause.validationStatus,
              cause.supportingEvidence
            );
            await connection.query(
              `INSERT INTO rca_fishbone_causes (
                id, rca_version_id, case_id, category, cause_description, reasoning,
                confidence, validation_status, is_direct_evidence,
                supporting_evidence_json, contradicting_evidence_json, required_additional_evidence_json
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                causeId,
                rcaVersionId,
                caseId,
                category,
                cause.causeDescription,
                cause.reasoning,
                cause.confidence,
                validationStatus,
                Boolean(cause.isDirectEvidence),
                JSON.stringify(cause.supportingEvidence || []),
                JSON.stringify(cause.contradictingEvidence || []),
                JSON.stringify(cause.requiredAdditionalEvidence || [])
              ]
            );
            await insertEvidenceRefs(connection, {
              rcaVersionId,
              caseId,
              entityType: 'fishbone',
              entityId: causeId,
              supporting: cause.supportingEvidence,
              contradicting: cause.contradictingEvidence
            });
          }
        }

        const candidateTracks = [
          ...(rcaOutput.occurrenceCauses || []).map((c) => ({ track: 'occurrence', item: c })),
          ...(rcaOutput.escapeCauses || []).map((c) => ({ track: 'escape', item: c }))
        ];

        for (const { track, item } of candidateTracks) {
          const candId = crypto.randomUUID();
          const validationStatus = normalizeValidationStatus(
            item.validationStatus,
            item.supportingEvidence
          );
          await connection.query(
            `INSERT INTO rca_cause_candidates (
              id, rca_version_id, case_id, cause_track, title, description, reasoning,
              grounding_type, confidence, validation_status,
              supporting_evidence_json, contradicting_evidence_json, evidence_gaps_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              candId,
              rcaVersionId,
              caseId,
              track,
              item.title,
              item.description,
              item.reasoning,
              item.groundingType || 'hypothesis',
              item.confidence,
              validationStatus,
              JSON.stringify(item.supportingEvidence || []),
              JSON.stringify(item.contradictingEvidence || []),
              JSON.stringify(item.evidenceGaps || [])
            ]
          );
          await insertEvidenceRefs(connection, {
            rcaVersionId,
            caseId,
            entityType: track === 'occurrence' ? 'occurrence_cause' : 'escape_cause',
            entityId: candId,
            supporting: item.supportingEvidence,
            contradicting: item.contradictingEvidence
          });
        }

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'rca_version_created',
            description: `Root Cause Analysis v${versionNumber} (${rcaOutput.analysisStatus}) generated.`,
            metadata: {
              rca_version_id: rcaVersionId,
              version_number: versionNumber,
              triggerType,
              analysisStatus: rcaOutput.analysisStatus
            }
          },
          connection
        );

        await connection.commit();
        return this.getRcaVersion(caseId, versionNumber, actorUser);
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async listRcaVersions(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        `SELECT id, case_id, investigation_version_id, agent_run_id, version_number,
                trigger_type, analysis_status, overall_confidence, summary, created_by, created_at
         FROM rca_versions
         WHERE case_id = ?
         ORDER BY version_number DESC`,
        [caseId]
      );
      return rows.map((r) => ({
        id: r.id,
        caseId: r.case_id,
        investigationVersionId: r.investigation_version_id,
        agentRunId: r.agent_run_id,
        versionNumber: Number(r.version_number),
        triggerType: r.trigger_type,
        analysisStatus: r.analysis_status,
        overallConfidence: r.overall_confidence,
        summary: r.summary,
        createdBy: r.created_by,
        createdAt: r.created_at
      }));
    },

    async getRcaVersion(caseId, versionNumber, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        `SELECT * FROM rca_versions
         WHERE case_id = ? AND version_number = ?
         LIMIT 1`,
        [caseId, Number(versionNumber)]
      );
      if (rows.length === 0) {
        throw new AppError(`RCA version ${versionNumber} not found for this case`, {
          statusCode: 404,
          code: 'RCA_VERSION_NOT_FOUND'
        });
      }
      return hydrateRcaVersion(rows[0]);
    },

    async getLatestRca(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const versions = await this.listRcaVersions(caseId, actorUser);
      if (versions.length === 0) {
        return { latestVersion: null, versions: [] };
      }
      const latestVersion = await this.getRcaVersion(caseId, versions[0].versionNumber, actorUser);
      return { latestVersion, versions };
    }
  };
}

export default createRcaService();
