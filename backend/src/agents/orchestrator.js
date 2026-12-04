/**
 * ResolveIQ Central Agent Orchestrator (Phase 1A Foundation Placeholder)
 *
 * Planned Specialist Roles (to be implemented in later phases):
 * 1. Intake & Triage Agent
 * 2. Evidence Investigator Agent
 * 3. Root Cause & Action Planner Agent
 * 4. Execution & Compliance Agent
 *
 * Design rules:
 * - Bounded sequential state machine (no open-ended loops).
 * - Every run is persisted in `agent_runs` and traced in `agent_logs`.
 * - Human approval gates remain mandatory for root cause acceptance,
 *   real-world containment, action execution, and final 8D report approval.
 */

export const SPECIALIST_ROLES = Object.freeze({
  INTAKE_TRIAGE: 'intake_triage',
  EVIDENCE_INVESTIGATOR: 'evidence_investigator',
  ROOT_CAUSE_PLANNER: 'root_cause_planner',
  EXECUTION_COMPLIANCE: 'execution_compliance'
});

export class AgentOrchestrator {
  async startCaseInvestigation(_caseId, _options = {}) {
    throw new Error('AgentOrchestrator.startCaseInvestigation is not implemented in Phase 1A.');
  }
}

export default new AgentOrchestrator();
