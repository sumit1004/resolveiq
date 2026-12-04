import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { CASE_STATUSES } from '../config/caseStatus.js';
import { PERMISSIONS, hasPermission } from '../config/permissions.js';
import { AppError } from '../utils/apiResponse.js';
import { isActionOverdue } from './actionExecutionService.js';
import defaultActivityService from './activityService.js';
import defaultActionPlanService from './actionPlanService.js';
import defaultCaseService from './caseService.js';
import defaultInvestigationService from './investigationService.js';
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

export function createCompliance8dService(
  db = defaultPool,
  caseService = defaultCaseService,
  rcaService = defaultRcaService,
  actionPlanService = defaultActionPlanService,
  investigationService = defaultInvestigationService,
  activityService = defaultActivityService
) {
  async function buildEightDSections(caseId, actorUser) {
    const caseRecord = await caseService.getCaseById(caseId, actorUser);
    const rcaState = await rcaService.getLatestRca(caseId, actorUser);
    const latestRca = rcaState.latestVersion || null;
    const plans = await actionPlanService.listActionPlans(caseId, actorUser);
    const activePlan = plans[0] || null;
    const actions = activePlan?.latestVersion?.actions || [];
    const invState = await investigationService.getInvestigationState(caseId, actorUser);

    const [evidenceRows] = await db.query(
      'SELECT id, original_filename, document_type, processing_status FROM evidence_files WHERE case_id = ? AND archived_at IS NULL',
      [caseId]
    );
    const [completionRows] = await db.query(
      'SELECT action_id, evidence_id, description FROM action_completion_evidence WHERE case_id = ?',
      [caseId]
    );
    const completionCountByAction = new Map();
    for (const r of completionRows) {
      completionCountByAction.set(r.action_id, (completionCountByAction.get(r.action_id) || 0) + 1);
    }

    const containment = actions.filter((a) => ['containment', 'correction'].includes(a.actionType));
    const corrective = actions.filter((a) => a.actionType === 'corrective');
    const preventive = actions.filter((a) => ['preventive', 'escape_prevention'].includes(a.actionType));
    const verifiedActions = actions.filter((a) => a.status === 'verified');
    const verifiedPreventive = preventive.filter(
      (a) => a.status === 'verified' && (completionCountByAction.get(a.id) || 0) > 0
    );

    const sections = [
      {
        code: 'D0',
        title: 'Planning and Preparation',
        status: evidenceRows.length > 0 ? 'complete' : 'incomplete',
        content: {
          caseNumber: caseRecord.case_number,
          severity: caseRecord.severity,
          evidenceCount: evidenceRows.length,
          evidenceFiles: evidenceRows.map((e) => e.original_filename)
        }
      },
      {
        code: 'D1',
        title: 'Team',
        status: caseRecord.assigned_to ? 'complete' : 'incomplete',
        content: {
          creator: caseRecord.creator_name || caseRecord.created_by,
          assignedOwner: caseRecord.assignee_name || caseRecord.assigned_to || null
        }
      },
      {
        code: 'D2',
        title: 'Problem Description',
        status: caseRecord.part_number && caseRecord.defect_description ? 'complete' : 'incomplete',
        content: {
          partNumber: caseRecord.part_number,
          batchNumber: caseRecord.batch_number,
          defectDescription: caseRecord.defect_description,
          rejectedQuantity: caseRecord.rejected_quantity,
          measurement: caseRecord.measurement_value
            ? `${caseRecord.measurement_value} ${caseRecord.measurement_unit || ''}`.trim()
            : null,
          findingsCount: (invState.findings || []).length
        }
      },
      {
        code: 'D3',
        title: 'Containment Actions',
        status: containment.length > 0 && containment.every((a) => a.status === 'verified')
          ? 'complete'
          : 'incomplete',
        content: {
          actions: containment.map((a) => ({ id: a.id, title: a.title, status: a.status }))
        }
      },
      {
        code: 'D4',
        title: 'Root Cause Analysis',
        status: latestRca && latestRca.analysisStatus === 'completed' ? 'complete' : 'incomplete',
        content: latestRca
          ? {
              rcaVersion: latestRca.versionNumber,
              problemStatement: latestRca.problemStatement,
              occurrenceCauses: latestRca.occurrenceCauses.map((c) => ({ id: c.id, title: c.title })),
              escapeCauses: latestRca.escapeCauses.map((c) => ({ id: c.id, title: c.title }))
            }
          : null
      },
      {
        code: 'D5',
        title: 'Corrective Action Selection',
        status:
          corrective.length > 0 &&
          ['approved', 'partially_approved'].includes(activePlan?.planStatus)
            ? 'complete'
            : 'incomplete',
        content: {
          planStatus: activePlan?.planStatus || null,
          proposedCount: actions.filter((a) => a.status === 'draft').length,
          approvedCount: actions.filter((a) => !['draft', 'rejected', 'changes_requested'].includes(a.status)).length,
          actions: corrective.map((a) => ({ id: a.id, title: a.title, status: a.status }))
        }
      },
      {
        code: 'D6',
        title: 'Implementation and Validation',
        status:
          actions.length > 0 && verifiedActions.length === actions.length
            ? 'complete'
            : 'incomplete',
        content: {
          totalActions: actions.length,
          verifiedCount: verifiedActions.length,
          completionEvidenceCount: completionRows.length
        }
      },
      {
        code: 'D7',
        title: 'Recurrence Prevention',
        // D7 must NOT be marked complete without recurrence-prevention evidence and effectiveness verification
        status:
          preventive.length > 0 && verifiedPreventive.length === preventive.length
            ? 'complete'
            : 'incomplete',
        content: {
          preventiveActions: preventive.map((a) => ({
            id: a.id,
            title: a.title,
            status: a.status,
            evidenceCount: completionCountByAction.get(a.id) || 0
          }))
        }
      },
      {
        code: 'D8',
        title: 'Team Recognition and Closure',
        // D8 is NEVER marked complete automatically
        status: caseRecord.status === CASE_STATUSES.CLOSED ? 'complete' : 'incomplete',
        content: {
          caseStatus: caseRecord.status
        }
      }
    ];

    const incompleteSections = sections.filter((s) => s.status !== 'complete').map((s) => s.code);
    return { caseRecord, activePlan, actions, sections, incompleteSections };
  }

  return {
    async getCaseCompliance(caseId, actorUser) {
      const { caseRecord, activePlan, actions, incompleteSections } = await buildEightDSections(
        caseId,
        actorUser
      );

      const [completionRows] = await db.query(
        'SELECT action_id FROM action_completion_evidence WHERE case_id = ?',
        [caseId]
      );
      const evSet = new Set(completionRows.map((r) => r.action_id));

      const overdueActions = actions.filter((a) => isActionOverdue(a)).map((a) => ({
        id: a.id,
        title: a.title,
        targetDate: a.targetDate,
        status: a.status
      }));
      const blockedActions = actions
        .filter((a) => a.latestProgressCategory === 'blocked')
        .map((a) => ({ id: a.id, title: a.title }));
      const missingCompletionEvidence = actions
        .filter((a) => ['in_progress', 'submitted_for_verification'].includes(a.status) && !evSet.has(a.id))
        .map((a) => ({ id: a.id, title: a.title, status: a.status }));
      const pendingVerification = actions
        .filter((a) => a.status === 'submitted_for_verification')
        .map((a) => ({ id: a.id, title: a.title }));
      const failedVerification = actions
        .filter((a) => a.status === 'failed_verification')
        .map((a) => ({ id: a.id, title: a.title }));

      const mandatoryIncompleteActions = actions.filter(
        (a) => !['verified', 'cancelled'].includes(a.status)
      );

      const readyForClosure =
        Boolean(activePlan) &&
        ['approved', 'partially_approved'].includes(activePlan.planStatus) &&
        actions.length > 0 &&
        mandatoryIncompleteActions.length === 0 &&
        failedVerification.length === 0 &&
        incompleteSections.filter((c) => c !== 'D8').length === 0;

      return {
        caseId,
        caseStatus: caseRecord.status,
        planStatus: activePlan?.planStatus || null,
        totalActions: actions.length,
        verifiedCount: actions.filter((a) => a.status === 'verified').length,
        overdueCount: overdueActions.length,
        overdueActions,
        blockedActions,
        missingCompletionEvidence,
        pendingVerification,
        failedVerification,
        incompleteEightDSections: incompleteSections,
        readyForClosure
      };
    },

    async prepareEightDReport(caseId, actorUser) {
      const { sections, incompleteSections } = await buildEightDSections(caseId, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        const [verRows] = await connection.query(
          'SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM eight_d_reports WHERE case_id = ? FOR UPDATE',
          [caseId]
        );
        const versionNumber = Number(verRows[0]?.max_ver || 0) + 1;
        const reportId = crypto.randomUUID();
        const reportStatus =
          incompleteSections.filter((c) => c !== 'D8').length === 0 ? 'ready_for_review' : 'draft';

        await connection.query(
          `INSERT INTO eight_d_reports (
            id, case_id, version_number, report_status, sections_json, incomplete_sections_json, prepared_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            reportId,
            caseId,
            versionNumber,
            reportStatus,
            JSON.stringify(sections),
            JSON.stringify(incompleteSections),
            actorUser.id
          ]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'eight_d_report_prepared',
            description: `8D Report draft v${versionNumber} prepared (${reportStatus}).`,
            metadata: { report_id: reportId, version_number: versionNumber, incompleteSections }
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

      return this.getEightDReport(caseId, actorUser);
    },

    async getEightDReport(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        'SELECT * FROM eight_d_reports WHERE case_id = ? ORDER BY version_number DESC LIMIT 1',
        [caseId]
      );
      if (rows.length === 0) {
        const live = await buildEightDSections(caseId, actorUser);
        return {
          report: null,
          livePreview: {
            reportStatus: 'draft',
            sections: live.sections,
            incompleteSections: live.incompleteSections
          }
        };
      }
      const r = rows[0];
      return {
        report: {
          id: r.id,
          caseId: r.case_id,
          versionNumber: Number(r.version_number),
          reportStatus: r.report_status,
          sections: parseJsonField(r.sections_json, []),
          incompleteSections: parseJsonField(r.incomplete_sections_json, []),
          preparedBy: r.prepared_by,
          approvedBy: r.approved_by,
          approvedAt: r.approved_at,
          createdAt: r.created_at
        },
        livePreview: null
      };
    },

    async closeCase({ caseId, closureJustification, actorUser }) {
      if (!hasPermission(actorUser?.role, PERMISSIONS.CASES_CLOSE)) {
        throw new AppError('You do not have permission to close complaint cases', {
          statusCode: 403,
          code: 'FORBIDDEN'
        });
      }

      const compliance = await this.getCaseCompliance(caseId, actorUser);
      if (compliance.caseStatus === CASE_STATUSES.CLOSED) {
        throw new AppError('Case is already closed', { statusCode: 409, code: 'CASE_ALREADY_CLOSED' });
      }
      if (!compliance.readyForClosure) {
        throw new AppError(
          `Case cannot close until all mandatory actions are approved and verified and D0–D7 are complete. Incomplete 8D: ${compliance.incompleteEightDSections.join(', ')}`,
          { statusCode: 409, code: 'CASE_CLOSURE_GATE_BLOCKED' }
        );
      }

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        await connection.query(
          `UPDATE cases SET status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?`,
          [CASE_STATUSES.CLOSED, caseId]
        );

        await connection.query(
          `UPDATE eight_d_reports
           SET report_status = 'approved', approved_by = ?, approved_at = CURRENT_TIMESTAMP(3)
           WHERE case_id = ?`,
          [actorUser.id, caseId]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'case_closed',
            description: `Case closed after human verification & 8D sign-off: ${closureJustification.trim()}`,
            metadata: { closureJustification: closureJustification.trim() }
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

      return caseService.getCaseById(caseId, actorUser);
    }
  };
}

export default createCompliance8dService();
