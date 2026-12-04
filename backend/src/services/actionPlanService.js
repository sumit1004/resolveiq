import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { CASE_STATUSES } from '../config/caseStatus.js';
import { AppError } from '../utils/apiResponse.js';
import { isActionOverdue } from './actionExecutionService.js';
import defaultActivityService from './activityService.js';
import defaultCaseService from './caseService.js';
import defaultRcaService from './rcaService.js';
import defaultRcaValidationService from './rcaValidationService.js';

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

export function createActionPlanService(
  db = defaultPool,
  caseService = defaultCaseService,
  rcaService = defaultRcaService,
  rcaValidationService = defaultRcaValidationService,
  activityService = defaultActivityService
) {
  async function validateSourceReferences(caseId, actions) {
    const refs = [];
    for (const a of actions) {
      for (const r of a.supportingEvidence || []) refs.push(r);
      for (const r of a.contradictingEvidence || []) refs.push(r);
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

  function validateCauseReferences(actions, candidateMap) {
    for (const a of actions) {
      const cand = candidateMap.get(a.sourceCauseId);
      if (!cand || cand.causeTrack !== a.causeTrack) {
        throw new AppError(
          `Invalid cause reference: sourceCauseId "${a.sourceCauseId}" does not match an eligible ${a.causeTrack} cause in this RCA version`,
          { statusCode: 400, code: 'INVALID_CAUSE_REFERENCE' }
        );
      }
      if (cand.effectiveStatus === 'contradicted' || cand.effectiveStatus === 'human_rejected') {
        throw new AppError(
          `Cannot base an action on contradicted or rejected cause "${a.sourceCauseId}"`,
          { statusCode: 400, code: 'INVALID_CAUSE_REFERENCE' }
        );
      }
    }
  }

  async function hydratePlanVersion(versionRow) {
    if (!versionRow) return null;

    const [actionRows] = await db.query(
      `SELECT * FROM corrective_actions
       WHERE plan_version_id = ?
       ORDER BY action_type ASC, priority DESC, created_at ASC`,
      [versionRow.id]
    );

    const actionIds = actionRows.map((a) => a.id);
    const evidenceByAction = new Map();
    const verificationByAction = new Map();

    if (actionIds.length > 0) {
      const placeholders = actionIds.map(() => '?').join(',');
      const [evRows] = await db.query(
        `SELECT * FROM action_evidence WHERE action_id IN (${placeholders})`,
        actionIds
      );
      for (const ev of evRows) {
        if (!evidenceByAction.has(ev.action_id)) {
          evidenceByAction.set(ev.action_id, { supporting: [], contradicting: [] });
        }
        const bucket = evidenceByAction.get(ev.action_id);
        const mapped = {
          evidenceId: ev.evidence_id,
          referenceType: ev.reference_type,
          referenceNumber: ev.reference_number,
          excerpt: ev.excerpt
        };
        if (ev.stance === 'contradicting') {
          bucket.contradicting.push(mapped);
        } else {
          bucket.supporting.push(mapped);
        }
      }

      const [verRows] = await db.query(
        `SELECT * FROM action_verifications WHERE plan_version_id = ?`,
        [versionRow.id]
      );
      for (const vr of verRows) {
        verificationByAction.set(vr.action_id, {
          id: vr.id,
          verificationMethod: vr.verification_method,
          requiredRecord: vr.required_record,
          acceptanceCriteria: vr.acceptance_criteria,
          observationPeriodOrSample: vr.observation_period_or_sample,
          verificationOwnerRole: vr.verification_owner_role,
          failureCondition: vr.failure_condition,
          escalationRecommendation: vr.escalation_recommendation
        });
      }
    }

    const actions = actionRows.map((row) => {
      const ev = evidenceByAction.get(row.id) || { supporting: [], contradicting: [] };
      return {
        id: row.id,
        actionPlanId: row.action_plan_id,
        planVersionId: row.plan_version_id,
        sourceCauseId: row.source_cause_id,
        causeTrack: row.cause_track,
        actionType: row.action_type,
        title: row.title,
        description: row.description,
        causeRelationship: row.cause_relationship,
        expectedOutcome: row.expected_outcome,
        priority: row.priority,
        suggestedOwnerRole: row.suggested_owner_role,
        assignedUserId: row.assigned_user_id,
        suggestedDurationDays: row.suggested_duration_days !== null ? Number(row.suggested_duration_days) : null,
        targetDate: row.target_date,
        isOverdue: isActionOverdue(row),
        latestProgressNote: row.latest_progress_note || null,
        latestProgressCategory: row.latest_progress_category || null,
        selfReportedProgressPct:
          row.self_reported_progress_pct !== null && row.self_reported_progress_pct !== undefined
            ? Number(row.self_reported_progress_pct)
            : null,
        completionCriteria: row.completion_criteria,
        requiredEvidence: row.required_evidence,
        status: row.status,
        evidenceBackedFlag: Boolean(row.evidence_backed_flag),
        supportingEvidence: ev.supporting,
        contradictingEvidence: ev.contradicting,
        missingEvidence: parseJsonField(row.missing_evidence_json, []),
        limitations: parseJsonField(row.limitations_json, []),
        verification: verificationByAction.get(row.id) || null
      };
    });

    return {
      id: versionRow.id,
      actionPlanId: versionRow.action_plan_id,
      caseId: versionRow.case_id,
      rcaVersionId: versionRow.rca_version_id,
      versionNumber: Number(versionRow.version_number),
      agentRunId: versionRow.agent_run_id,
      planStatus: versionRow.plan_status,
      isDraftOnly: Boolean(versionRow.is_draft_only),
      eligibility: parseJsonField(versionRow.eligibility_json, { eligible: false, reason: '' }),
      planSummary: versionRow.plan_summary,
      missingInformation: parseJsonField(versionRow.missing_information_json, []),
      assumptions: parseJsonField(versionRow.assumptions_json, []),
      limitations: parseJsonField(versionRow.limitations_json, []),
      changeSummary: versionRow.change_summary || null,
      actions,
      createdBy: versionRow.created_by,
      createdAt: versionRow.created_at
    };
  }

  return {
    async evaluatePlanningEligibility({ caseId, rcaVersionNumber = null, actorUser }) {
      const caseRecord = await caseService.getCaseById(caseId, actorUser);
      if (caseRecord.status === CASE_STATUSES.CLOSED) {
        throw new AppError('Cannot generate an action plan for a closed case', {
          statusCode: 409,
          code: 'CASE_NOT_ELIGIBLE_FOR_PLANNING'
        });
      }

      let rcaVersion = null;
      if (rcaVersionNumber) {
        rcaVersion = await rcaService.getRcaVersion(caseId, rcaVersionNumber, actorUser);
      } else {
        const rcaState = await rcaService.getLatestRca(caseId, actorUser);
        rcaVersion = rcaState.latestVersion;
      }

      if (!rcaVersion) {
        throw new AppError('Root Cause Analysis must exist before generating an action plan', {
          statusCode: 409,
          code: 'RCA_REQUIRED_FOR_PLANNING'
        });
      }

      const validationState = await rcaValidationService.getLatestValidation(
        caseId,
        rcaVersion.versionNumber,
        actorUser
      );
      const latestValidation = validationState.latestValidation || null;
      const humanReviews = validationState.humanReviews || [];

      const aiValByCand = new Map();
      for (const cv of latestValidation?.candidateValidations || []) {
        aiValByCand.set(cv.candidateId, cv);
      }

      const latestHumanByCand = new Map();
      for (const rev of humanReviews) {
        if (!latestHumanByCand.has(rev.candidateId)) {
          latestHumanByCand.set(rev.candidateId, rev);
        }
      }

      const candidateMap = new Map();
      const allCandidates = [
        ...(rcaVersion.occurrenceCauses || []),
        ...(rcaVersion.escapeCauses || [])
      ];

      for (const cand of allCandidates) {
        const hRev = latestHumanByCand.get(cand.id);
        const aiVal = aiValByCand.get(cand.id);
        const effectiveStatus = hRev?.decision || aiVal?.validationStatus || cand.validationStatus || 'unverified';
        candidateMap.set(cand.id, {
          ...cand,
          effectiveStatus,
          isHumanVerified: effectiveStatus === 'human_verified',
          aiValidation: aiVal || null,
          humanReview: hRev || null
        });
      }

      const eligibleCandidates = [...candidateMap.values()].filter(
        (c) => !['contradicted', 'human_rejected', 'inconclusive'].includes(c.effectiveStatus)
      );
      const hasHumanVerified = eligibleCandidates.some((c) => c.isHumanVerified);

      const missingCaseFields = [];
      if (!caseRecord.part_number) missingCaseFields.push('part_number');
      if (!caseRecord.defect_description) missingCaseFields.push('defect_description');

      let eligible = true;
      let reason = 'RCA candidates are eligible for draft action planning.';

      if (missingCaseFields.length > 0) {
        eligible = false;
        reason = `Required case information missing: ${missingCaseFields.join(', ')}.`;
      } else if (allCandidates.length === 0) {
        eligible = false;
        reason = 'No occurrence or escape cause candidates exist in this RCA version.';
      } else if (rcaVersion.analysisStatus === 'insufficient_evidence' && eligibleCandidates.length === 0) {
        eligible = false;
        reason = 'RCA analysis status is insufficient_evidence with no defensible candidate causes.';
      } else if (eligibleCandidates.length === 0) {
        eligible = false;
        reason = 'All candidate causes are contradicted, human-rejected, or inconclusive.';
      } else if (!hasHumanVerified) {
        reason = 'Supported/unverified causes are not yet human-verified; generating DRAFT recommendations only.';
      }

      return {
        caseRecord,
        rcaVersion,
        latestValidation,
        candidateMap,
        eligibleCandidates,
        hasHumanVerified,
        isDraftOnly: !hasHumanVerified,
        eligibility: { eligible, reason }
      };
    },

    async saveActionPlanVersion({
      caseId,
      rcaVersion,
      validationVersionId = null,
      agentRunId = null,
      eligibilityContext,
      plannerOutput,
      actorUser
    }) {
      const effectiveEligible =
        Boolean(eligibilityContext.eligibility.eligible) && Boolean(plannerOutput.eligibility?.eligible);

      const allActions = effectiveEligible
        ? [
            ...(plannerOutput.containmentRecommendations || []),
            ...(plannerOutput.correctiveActions || []),
            ...(plannerOutput.preventiveActions || []),
            ...(plannerOutput.escapePreventionActions || [])
          ]
        : [];

      if (allActions.length > 0) {
        validateCauseReferences(allActions, eligibilityContext.candidateMap);
        await validateSourceReferences(caseId, allActions);
      }

      const planStatus = effectiveEligible ? 'draft' : 'insufficient_evidence';
      const isDraftOnly = effectiveEligible ? true : true; // AI-generated plans are always draft until human approval
      const finalEligibility = {
        eligible: effectiveEligible,
        reason: plannerOutput.eligibility?.reason || eligibilityContext.eligibility.reason
      };

      const verificationByTitle = new Map();
      for (const v of plannerOutput.verificationPlan || []) {
        verificationByTitle.set(v.actionTitle.toLowerCase(), v);
      }

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const [existingPlans] = await connection.query(
          `SELECT * FROM action_plans
           WHERE case_id = ? AND rca_version_id = ?
           FOR UPDATE`,
          [caseId, rcaVersion.id]
        );

        let actionPlanId;
        let nextVersionNumber;

        if (existingPlans.length > 0) {
          actionPlanId = existingPlans[0].id;
          nextVersionNumber = Number(existingPlans[0].current_version_number) + 1;
          await connection.query(
            `UPDATE action_plans
             SET validation_version_id = ?, current_version_number = ?, plan_status = ?,
                 is_draft_only = ?, eligibility_json = ?, generation_summary = ?
             WHERE id = ?`,
            [
              validationVersionId,
              nextVersionNumber,
              planStatus,
              isDraftOnly,
              JSON.stringify(finalEligibility),
              plannerOutput.planSummary,
              actionPlanId
            ]
          );
        } else {
          actionPlanId = crypto.randomUUID();
          nextVersionNumber = 1;
          await connection.query(
            `INSERT INTO action_plans (
              id, case_id, rca_version_id, rca_version_number, validation_version_id,
              current_version_number, plan_status, is_draft_only, eligibility_json,
              generation_summary, generated_by_agent, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              actionPlanId,
              caseId,
              rcaVersion.id,
              rcaVersion.versionNumber,
              validationVersionId,
              nextVersionNumber,
              planStatus,
              isDraftOnly,
              JSON.stringify(finalEligibility),
              plannerOutput.planSummary,
              'action_planner',
              actorUser.id
            ]
          );
        }

        const planVersionId = crypto.randomUUID();
        await connection.query(
          `INSERT INTO action_plan_versions (
            id, action_plan_id, case_id, rca_version_id, version_number, agent_run_id,
            plan_status, is_draft_only, eligibility_json, plan_summary,
            missing_information_json, assumptions_json, limitations_json, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            planVersionId,
            actionPlanId,
            caseId,
            rcaVersion.id,
            nextVersionNumber,
            agentRunId,
            planStatus,
            isDraftOnly,
            JSON.stringify(finalEligibility),
            plannerOutput.planSummary,
            JSON.stringify(plannerOutput.missingInformation || []),
            JSON.stringify(plannerOutput.assumptions || []),
            JSON.stringify(plannerOutput.limitations || []),
            actorUser.id
          ]
        );

        for (const action of allActions) {
          const actionId = crypto.randomUUID();
          const supporting = Array.isArray(action.supportingEvidence) ? action.supportingEvidence : [];
          const contradicting = Array.isArray(action.contradictingEvidence) ? action.contradictingEvidence : [];
          const evidenceBacked = supporting.length > 0;

          // AI-generated actions ALWAYS start in 'draft' status
          await connection.query(
            `INSERT INTO corrective_actions (
              id, action_plan_id, plan_version_id, case_id, source_cause_id, cause_track,
              action_type, title, description, cause_relationship, expected_outcome,
              priority, suggested_owner_role, assigned_user_id, suggested_duration_days,
              target_date, completion_criteria, required_evidence, status,
              evidence_backed_flag, missing_evidence_json, limitations_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?, 'draft', ?, ?, ?)`,
            [
              actionId,
              actionPlanId,
              planVersionId,
              caseId,
              action.sourceCauseId,
              action.causeTrack,
              action.actionType,
              action.title,
              action.description,
              action.causeRelationship,
              action.expectedOutcome,
              action.priority || 'medium',
              action.suggestedOwnerRole,
              action.suggestedDurationDays ?? null,
              action.completionCriteria,
              action.requiredEvidence,
              evidenceBacked,
              JSON.stringify(action.missingEvidence || []),
              JSON.stringify(action.limitations || [])
            ]
          );

          for (const ref of supporting) {
            await connection.query(
              `INSERT INTO action_evidence (
                id, action_id, case_id, stance, evidence_id, reference_type, reference_number, excerpt
              ) VALUES (?, ?, ?, 'supporting', ?, ?, ?, ?)`,
              [
                crypto.randomUUID(),
                actionId,
                caseId,
                ref.evidenceId,
                ref.referenceType,
                ref.referenceNumber ?? null,
                ref.excerpt ? String(ref.excerpt).slice(0, 500) : null
              ]
            );
          }

          for (const ref of contradicting) {
            await connection.query(
              `INSERT INTO action_evidence (
                id, action_id, case_id, stance, evidence_id, reference_type, reference_number, excerpt
              ) VALUES (?, ?, ?, 'contradicting', ?, ?, ?, ?)`,
              [
                crypto.randomUUID(),
                actionId,
                caseId,
                ref.evidenceId,
                ref.referenceType,
                ref.referenceNumber ?? null,
                ref.excerpt ? String(ref.excerpt).slice(0, 500) : null
              ]
            );
          }

          const verSpec = verificationByTitle.get(action.title.toLowerCase());
          if (verSpec) {
            await connection.query(
              `INSERT INTO action_verifications (
                id, action_id, plan_version_id, case_id, verification_method, required_record,
                acceptance_criteria, observation_period_or_sample, verification_owner_role,
                failure_condition, escalation_recommendation
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                crypto.randomUUID(),
                actionId,
                planVersionId,
                caseId,
                verSpec.verificationMethod,
                verSpec.requiredRecord,
                verSpec.acceptanceCriteria,
                verSpec.observationPeriodOrSample ?? null,
                verSpec.verificationOwnerRole,
                verSpec.failureCondition,
                verSpec.escalationRecommendation
              ]
            );
          }
        }

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'action_plan_version_created',
            description: `Action plan v${nextVersionNumber} (${planStatus}) generated for RCA v${rcaVersion.versionNumber}.`,
            metadata: {
              action_plan_id: actionPlanId,
              plan_version_id: planVersionId,
              version_number: nextVersionNumber,
              plan_status: planStatus
            }
          },
          connection
        );

        await connection.commit();
        return this.getActionPlanById(caseId, actionPlanId, actorUser);
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async listActionPlans(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        `SELECT * FROM action_plans
         WHERE case_id = ?
         ORDER BY created_at DESC`,
        [caseId]
      );

      const rcaState = await rcaService.getLatestRca(caseId, actorUser);
      const latestRcaVersionNumber = rcaState.latestVersion?.versionNumber || 0;

      const plans = [];
      for (const row of rows) {
        const [verRows] = await db.query(
          `SELECT * FROM action_plan_versions
           WHERE action_plan_id = ? AND version_number = ?
           LIMIT 1`,
          [row.id, row.current_version_number]
        );
        const latestVersion = verRows.length > 0 ? await hydratePlanVersion(verRows[0]) : null;
        plans.push({
          id: row.id,
          caseId: row.case_id,
          rcaVersionId: row.rca_version_id,
          rcaVersionNumber: Number(row.rca_version_number),
          isRcaOutdated:
            latestRcaVersionNumber > 0 && Number(row.rca_version_number) < latestRcaVersionNumber,
          validationVersionId: row.validation_version_id,
          currentVersionNumber: Number(row.current_version_number),
          planStatus: row.plan_status,
          isDraftOnly: Boolean(row.is_draft_only),
          eligibility: parseJsonField(row.eligibility_json, {}),
          generationSummary: row.generation_summary,
          createdBy: row.created_by,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          latestVersion
        });
      }
      return plans;
    },

    async getActionPlanById(caseId, planId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        `SELECT * FROM action_plans
         WHERE id = ? AND case_id = ?
         LIMIT 1`,
        [planId, caseId]
      );
      if (rows.length === 0) {
        throw new AppError('Action plan not found for this case', {
          statusCode: 404,
          code: 'ACTION_PLAN_NOT_FOUND'
        });
      }
      const row = rows[0];
      const rcaState = await rcaService.getLatestRca(caseId, actorUser);
      const latestRcaVersionNumber = rcaState.latestVersion?.versionNumber || 0;
      const versions = await this.listPlanVersions(caseId, planId, actorUser);
      const latestVersion = await this.getPlanVersion(
        caseId,
        planId,
        row.current_version_number,
        actorUser
      );
      return {
        id: row.id,
        caseId: row.case_id,
        rcaVersionId: row.rca_version_id,
        rcaVersionNumber: Number(row.rca_version_number),
        isRcaOutdated:
          latestRcaVersionNumber > 0 && Number(row.rca_version_number) < latestRcaVersionNumber,
        validationVersionId: row.validation_version_id,
        currentVersionNumber: Number(row.current_version_number),
        planStatus: row.plan_status,
        isDraftOnly: Boolean(row.is_draft_only),
        eligibility: parseJsonField(row.eligibility_json, {}),
        generationSummary: row.generation_summary,
        createdBy: row.created_by,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        latestVersion,
        versions
      };
    },

    async listPlanVersions(caseId, planId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        `SELECT id, action_plan_id, case_id, rca_version_id, version_number, agent_run_id,
                plan_status, is_draft_only, eligibility_json, plan_summary, created_by, created_at
         FROM action_plan_versions
         WHERE action_plan_id = ? AND case_id = ?
         ORDER BY version_number DESC`,
        [planId, caseId]
      );
      return rows.map((r) => ({
        id: r.id,
        actionPlanId: r.action_plan_id,
        versionNumber: Number(r.version_number),
        planStatus: r.plan_status,
        isDraftOnly: Boolean(r.is_draft_only),
        eligibility: parseJsonField(r.eligibility_json, {}),
        planSummary: r.plan_summary,
        createdBy: r.created_by,
        createdAt: r.created_at
      }));
    },

    async getPlanVersion(caseId, planId, versionNumber, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        `SELECT * FROM action_plan_versions
         WHERE action_plan_id = ? AND case_id = ? AND version_number = ?
         LIMIT 1`,
        [planId, caseId, Number(versionNumber)]
      );
      if (rows.length === 0) {
        throw new AppError(`Action plan version ${versionNumber} not found`, {
          statusCode: 404,
          code: 'ACTION_PLAN_VERSION_NOT_FOUND'
        });
      }
      return hydratePlanVersion(rows[0]);
    }
  };
}

export default createActionPlanService();
