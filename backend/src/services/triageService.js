import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import defaultActivityService from './activityService.js';
import defaultCaseService from './caseService.js';

export function createTriageService(
  db = defaultPool,
  caseService = defaultCaseService,
  activityService = defaultActivityService
) {
  return {
    async saveTriageResult(
      {
        caseId,
        agentRunId = null,
        originalFields,
        normalizedFields,
        missingFields = [],
        contradictions = [],
        recommendedSeverity,
        severityReason,
        riskIndicators = [],
        ruleIndicators = [],
        suggestedRole,
        routingReason,
        aiConfidence,
        promptVersion,
        sourceReferences = [],
        actorUser
      }
    ) {
      await caseService.getCaseById(caseId, actorUser);

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();

        const [verRows] = await connection.query(
          'SELECT COALESCE(MAX(version), 0) AS max_ver FROM case_triage_results WHERE case_id = ? FOR UPDATE',
          [caseId]
        );
        const nextVersion = Number(verRows[0]?.max_ver || 0) + 1;
        const id = crypto.randomUUID();

        await connection.query(
          `INSERT INTO case_triage_results (
            id, case_id, agent_run_id, version,
            original_fields_json, normalized_fields_json, missing_fields_json, contradictions_json,
            recommended_severity, severity_reason, risk_indicators_json, rule_indicators_json,
            suggested_role, routing_reason, ai_confidence, prompt_version, source_references_json,
            review_status, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?)`,
          [
            id,
            caseId,
            agentRunId,
            nextVersion,
            JSON.stringify(originalFields),
            JSON.stringify(normalizedFields),
            JSON.stringify(missingFields),
            JSON.stringify(contradictions),
            recommendedSeverity,
            severityReason,
            JSON.stringify(riskIndicators),
            JSON.stringify(ruleIndicators),
            suggestedRole,
            routingReason,
            aiConfidence,
            promptVersion,
            JSON.stringify(sourceReferences),
            actorUser.id
          ]
        );

        await activityService.recordActivity(
          {
            caseId,
            actorUserId: actorUser.id,
            eventType: 'triage_completed',
            description: `Intake & Triage v${nextVersion} completed (recommended severity: ${recommendedSeverity}, routing: ${suggestedRole}).`,
            metadata: { triage_id: id, version: nextVersion, recommendedSeverity, suggestedRole }
          },
          connection
        );

        await connection.commit();
        return this.getLatestTriage(caseId, actorUser);
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    async getLatestTriage(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        `SELECT * FROM case_triage_results
         WHERE case_id = ?
         ORDER BY version DESC
         LIMIT 1`,
        [caseId]
      );
      return rows[0] || null;
    },

    async listTriageHistory(caseId, actorUser) {
      await caseService.getCaseById(caseId, actorUser);
      const [rows] = await db.query(
        `SELECT * FROM case_triage_results
         WHERE case_id = ?
         ORDER BY version DESC`,
        [caseId]
      );
      return rows;
    }
  };
}

export default createTriageService();
