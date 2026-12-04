import { PERMISSIONS } from '../config/permissions.js';
import { baseAgentResultSchema } from './schemas/commonSchemas.js';
import { evidenceInvestigatorOutputSchema } from './schemas/investigationSchemas.js';
import { actionPlannerOutputSchema } from './schemas/actionPlanSchemas.js';
import { rcaOutputSchema } from './schemas/rcaSchemas.js';
import { rcaValidationOutputSchema } from './schemas/rcaValidationSchemas.js';
import { intakeTriageOutputSchema } from './schemas/triageSchemas.js';

export const AGENT_NAMES = Object.freeze({
  INTAKE_TRIAGE: 'intake_triage',
  EVIDENCE_INVESTIGATOR: 'evidence_investigator',
  ROOT_CAUSE_PLANNER: 'root_cause_planner',
  ROOT_CAUSE_VALIDATOR: 'root_cause_validator',
  ACTION_PLANNER: 'action_planner',
  EXECUTION_COMPLIANCE: 'execution_compliance'
});

const REGISTERED_AGENTS = new Map([
  [
    AGENT_NAMES.INTAKE_TRIAGE,
    {
      name: AGENT_NAMES.INTAKE_TRIAGE,
      displayName: 'Intake & Triage Agent',
      promptId: 'intake_triage_specialist',
      outputSchema: intakeTriageOutputSchema,
      requiredPermission: PERMISSIONS.INVESTIGATION_RUN,
      allowedTools: [
        'get_case_details',
        'get_case_evidence',
        'get_extracted_document',
        'validate_complaint_fields',
        'get_case_history',
        'classify_severity',
        'suggest_case_routing',
        'save_triage_result'
      ]
    }
  ],
  [
    AGENT_NAMES.EVIDENCE_INVESTIGATOR,
    {
      name: AGENT_NAMES.EVIDENCE_INVESTIGATOR,
      displayName: 'Evidence Investigator Agent',
      promptId: 'evidence_investigator_specialist',
      outputSchema: evidenceInvestigatorOutputSchema,
      requiredPermission: PERMISSIONS.INVESTIGATION_RUN,
      allowedTools: [
        'get_case_details',
        'get_case_evidence',
        'search_evidence',
        'extract_file_data',
        'match_batch_records',
        'search_part_records',
        'search_inspection_records',
        'find_similar_cases',
        'get_case_history',
        'save_evidence_finding',
        'create_evidence_request'
      ]
    }
  ],
  [
    AGENT_NAMES.ROOT_CAUSE_PLANNER,
    {
      name: AGENT_NAMES.ROOT_CAUSE_PLANNER,
      displayName: 'Root Cause Analysis Agent',
      promptId: 'root_cause_analysis',
      outputSchema: rcaOutputSchema,
      requiredPermission: PERMISSIONS.INVESTIGATION_RUN,
      allowedTools: ['get_case_details', 'get_case_evidence', 'extract_file_data']
    }
  ],
  [
    AGENT_NAMES.ROOT_CAUSE_VALIDATOR,
    {
      name: AGENT_NAMES.ROOT_CAUSE_VALIDATOR,
      displayName: 'Root Cause Validation Agent',
      promptId: 'root_cause_validation',
      outputSchema: rcaValidationOutputSchema,
      requiredPermission: PERMISSIONS.INVESTIGATION_RUN,
      allowedTools: ['get_case_details', 'get_case_evidence', 'extract_file_data']
    }
  ],
  [
    AGENT_NAMES.ACTION_PLANNER,
    {
      name: AGENT_NAMES.ACTION_PLANNER,
      displayName: 'Action Planner Agent',
      promptId: 'action_planner',
      outputSchema: actionPlannerOutputSchema,
      requiredPermission: PERMISSIONS.ACTIONS_CREATE,
      allowedTools: ['get_case_details', 'get_case_evidence', 'extract_file_data']
    }
  ],
  [
    AGENT_NAMES.EXECUTION_COMPLIANCE,
    {
      name: AGENT_NAMES.EXECUTION_COMPLIANCE,
      displayName: 'Execution & Compliance Agent',
      promptId: 'missing_information_detection',
      outputSchema: baseAgentResultSchema,
      requiredPermission: PERMISSIONS.INVESTIGATION_RUN,
      allowedTools: ['get_case_snapshot', 'list_case_evidence_metadata']
    }
  ]
]);

export function getAgentDefinition(agentName) {
  return REGISTERED_AGENTS.get(agentName) || null;
}

export function listRegisteredAgents() {
  return [...REGISTERED_AGENTS.values()].map((a) => ({
    name: a.name,
    displayName: a.displayName,
    promptId: a.promptId,
    requiredPermission: a.requiredPermission,
    allowedTools: [...a.allowedTools]
  }));
}
