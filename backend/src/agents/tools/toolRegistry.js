import { z } from 'zod';
import { PERMISSIONS } from '../../config/permissions.js';
import defaultActivityService from '../../services/activityService.js';
import defaultCaseService from '../../services/caseService.js';
import defaultEvidenceService from '../../services/evidenceService.js';
import defaultExtractionService from '../../services/extractionService.js';
import defaultInvestigationService from '../../services/investigationService.js';
import defaultTriageService from '../../services/triageService.js';
import { matchDocumentToCase } from '../investigation/evidenceAnalyzer.js';
import { findingItemSchema } from '../schemas/investigationSchemas.js';
import {
  evaluateDeterministicSeverity,
  suggestDeterministicRouting,
  validateComplaintConsistency
} from '../triage/triageRules.js';
import {
  getCaseSnapshotInputSchema,
  getCaseSnapshotOutputSchema,
  listCaseEvidenceInputSchema,
  listCaseEvidenceOutputSchema
} from './toolSchemas.js';

export function createToolRegistry({
  caseService = defaultCaseService,
  evidenceService = defaultEvidenceService,
  extractionService = defaultExtractionService,
  activityService = defaultActivityService,
  triageService = defaultTriageService,
  investigationService = defaultInvestigationService
} = {}) {
  const tools = new Map();

  function registerTool({
    name,
    description,
    inputSchema,
    outputSchema,
    requiredPermission,
    handler
  }) {
    if (!name || typeof handler !== 'function') {
      throw new Error('Tool registration requires a unique name and handler function');
    }
    if (tools.has(name)) {
      throw new Error(`Tool "${name}" is already registered`);
    }
    tools.set(name, {
      name,
      description,
      inputSchema,
      outputSchema,
      requiredPermission,
      handler
    });
  }

  // Phase 2A foundation tools
  registerTool({
    name: 'get_case_snapshot',
    description: 'Fetches sanitized case metadata, quantities, and tolerances for an authorized case.',
    inputSchema: getCaseSnapshotInputSchema,
    outputSchema: getCaseSnapshotOutputSchema,
    requiredPermission: PERMISSIONS.CASES_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      const c = await caseService.getCaseById(caseId, actorUser);
      return {
        id: c.id,
        case_number: c.case_number,
        part_number: c.part_number,
        batch_number: c.batch_number,
        defect_description: c.defect_description,
        severity: c.severity,
        status: c.status,
        rejected_quantity: Number(c.rejected_quantity ?? 0),
        inspected_quantity: c.inspected_quantity !== null ? Number(c.inspected_quantity) : null,
        measurement_value: c.measurement_value,
        measurement_unit: c.measurement_unit,
        tolerance_min: c.tolerance_min,
        tolerance_max: c.tolerance_max
      };
    }
  });

  registerTool({
    name: 'list_case_evidence_metadata',
    description: 'Lists active uploaded evidence file metadata for an authorized case.',
    inputSchema: listCaseEvidenceInputSchema,
    outputSchema: listCaseEvidenceOutputSchema,
    requiredPermission: PERMISSIONS.EVIDENCE_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      const rows = await evidenceService.listCaseEvidence(caseId, actorUser);
      return {
        files: rows.map((r) => ({
          id: r.id,
          original_filename: r.original_filename,
          file_extension: r.file_extension,
          document_type: r.document_type,
          processing_status: r.processing_status
        }))
      };
    }
  });

  // Phase 2C Intake & Triage tools
  registerTool({
    name: 'get_case_details',
    description: 'Retrieves full complaint case details for Intake & Triage.',
    inputSchema: z.object({ caseId: z.string().uuid() }),
    outputSchema: z.object({ caseRecord: z.record(z.any()) }),
    requiredPermission: PERMISSIONS.CASES_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      const caseRecord = await caseService.getCaseById(caseId, actorUser);
      return { caseRecord };
    }
  });

  registerTool({
    name: 'get_case_evidence',
    description: 'Retrieves uploaded evidence file metadata for a case.',
    inputSchema: z.object({ caseId: z.string().uuid() }),
    outputSchema: listCaseEvidenceOutputSchema,
    requiredPermission: PERMISSIONS.EVIDENCE_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      const rows = await evidenceService.listCaseEvidence(caseId, actorUser);
      return {
        files: rows.map((r) => ({
          id: r.id,
          original_filename: r.original_filename,
          file_extension: r.file_extension,
          document_type: r.document_type,
          processing_status: r.processing_status
        }))
      };
    }
  });

  registerTool({
    name: 'get_extracted_document',
    description: 'Retrieves parsed pages/rows for a specific evidence file.',
    inputSchema: z.object({ evidenceId: z.string().uuid() }),
    outputSchema: z.object({ extraction: z.record(z.any()) }),
    requiredPermission: PERMISSIONS.EVIDENCE_VIEW,
    handler: async ({ evidenceId }, { actorUser }) => {
      const extraction = await extractionService.getExtractionByEvidenceId(evidenceId, actorUser);
      return { extraction };
    }
  });

  registerTool({
    name: 'validate_complaint_fields',
    description: 'Runs deterministic complaint field consistency, quantity, and tolerance checks.',
    inputSchema: z.object({ caseId: z.string().uuid() }),
    outputSchema: z.object({
      isValid: z.boolean(),
      issues: z.array(z.string()),
      missingFields: z.array(z.string()),
      normalizedFields: z.record(z.any())
    }),
    requiredPermission: PERMISSIONS.CASES_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      const c = await caseService.getCaseById(caseId, actorUser);
      return validateComplaintConsistency(c);
    }
  });

  registerTool({
    name: 'get_case_history',
    description: 'Retrieves chronological case activity logs.',
    inputSchema: z.object({ caseId: z.string().uuid() }),
    outputSchema: z.object({ logs: z.array(z.record(z.any())) }),
    requiredPermission: PERMISSIONS.CASES_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      await caseService.getCaseById(caseId, actorUser);
      const logs = await activityService.listCaseActivities(caseId);
      return { logs };
    }
  });

  registerTool({
    name: 'classify_severity',
    description: 'Evaluates deterministic manufacturing severity rules.',
    inputSchema: z.object({ caseId: z.string().uuid() }),
    outputSchema: z.object({
      ruleRecommendedSeverity: z.enum(['low', 'medium', 'high', 'critical']),
      ruleIndicators: z.array(z.string())
    }),
    requiredPermission: PERMISSIONS.CASES_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      const c = await caseService.getCaseById(caseId, actorUser);
      return evaluateDeterministicSeverity(c);
    }
  });

  registerTool({
    name: 'suggest_case_routing',
    description: 'Suggests responsible department/role based on defect and evidence context.',
    inputSchema: z.object({ caseId: z.string().uuid() }),
    outputSchema: z.object({
      suggestedRole: z.enum([
        'quality_manager',
        'production_manager',
        'inspection_engineer',
        'pending_review'
      ]),
      routingReason: z.string()
    }),
    requiredPermission: PERMISSIONS.CASES_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      const c = await caseService.getCaseById(caseId, actorUser);
      const files = await evidenceService.listCaseEvidence(caseId, actorUser);
      return suggestDeterministicRouting(c, files);
    }
  });

  registerTool({
    name: 'save_triage_result',
    description: 'Persists a versioned Intake & Triage result in MySQL.',
    inputSchema: z.object({
      caseId: z.string().uuid(),
      originalFields: z.record(z.any()),
      normalizedFields: z.record(z.any()),
      missingFields: z.array(z.string()),
      contradictions: z.array(z.record(z.any())),
      recommendedSeverity: z.enum(['low', 'medium', 'high', 'critical']),
      severityReason: z.string(),
      riskIndicators: z.array(z.string()),
      ruleIndicators: z.array(z.string()),
      suggestedRole: z.enum([
        'quality_manager',
        'production_manager',
        'inspection_engineer',
        'pending_review'
      ]),
      routingReason: z.string(),
      aiConfidence: z.enum(['low', 'medium', 'high']),
      promptVersion: z.string(),
      sourceReferences: z.array(z.record(z.any()))
    }),
    outputSchema: z.object({ triageResult: z.record(z.any()) }),
    requiredPermission: PERMISSIONS.INVESTIGATION_RUN,
    handler: async (input, { runId, actorUser }) => {
      const triageResult = await triageService.saveTriageResult({
        ...input,
        agentRunId: runId,
        actorUser
      });
      return { triageResult };
    }
  });

  // Phase 2D Evidence Investigator tools
  registerTool({
    name: 'search_evidence',
    description: 'Searches extracted PDF/CSV content within the authorized case.',
    inputSchema: z.object({ caseId: z.string().uuid(), query: z.string().trim().min(1) }),
    outputSchema: z.object({ matches: z.array(z.record(z.any())) }),
    requiredPermission: PERMISSIONS.EVIDENCE_VIEW,
    handler: async ({ caseId, query }, { actorUser }) => {
      const matches = await extractionService.searchCaseEvidence(caseId, { q: query, limit: 25 }, actorUser);
      return { matches };
    }
  });

  registerTool({
    name: 'extract_file_data',
    description: 'Retrieves parsed pages/rows for an authorized evidence file.',
    inputSchema: z.object({ evidenceId: z.string().uuid() }),
    outputSchema: z.object({ extraction: z.record(z.any()) }),
    requiredPermission: PERMISSIONS.EVIDENCE_VIEW,
    handler: async ({ evidenceId }, { actorUser }) => {
      const extraction = await extractionService.getExtractionByEvidenceId(evidenceId, actorUser);
      return { extraction };
    }
  });

  registerTool({
    name: 'match_batch_records',
    description: 'Deterministically matches extracted evidence documents against case part and batch.',
    inputSchema: z.object({ caseId: z.string().uuid() }),
    outputSchema: z.object({ matches: z.array(z.record(z.any())) }),
    requiredPermission: PERMISSIONS.EVIDENCE_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      const caseRecord = await caseService.getCaseById(caseId, actorUser);
      const files = await evidenceService.listCaseEvidence(caseId, actorUser);
      const matches = [];
      for (const f of files.filter((x) => x.processing_status === 'processed')) {
        const doc = await extractionService.getExtractionByEvidenceId(f.id, actorUser);
        matches.push(matchDocumentToCase(caseRecord, doc));
      }
      return { matches };
    }
  });

  registerTool({
    name: 'search_part_records',
    description: 'Searches extracted case evidence for occurrences of the case part number.',
    inputSchema: z.object({ caseId: z.string().uuid(), partNumber: z.string().trim().min(1) }),
    outputSchema: z.object({ matches: z.array(z.record(z.any())) }),
    requiredPermission: PERMISSIONS.EVIDENCE_VIEW,
    handler: async ({ caseId, partNumber }, { actorUser }) => {
      const matches = await extractionService.searchCaseEvidence(caseId, { q: partNumber, limit: 25 }, actorUser);
      return { matches };
    }
  });

  registerTool({
    name: 'search_inspection_records',
    description: 'Searches extracted inspection CSV/PDF chunks for measurement or defect keywords.',
    inputSchema: z.object({ caseId: z.string().uuid(), keyword: z.string().trim().min(1) }),
    outputSchema: z.object({ matches: z.array(z.record(z.any())) }),
    requiredPermission: PERMISSIONS.EVIDENCE_VIEW,
    handler: async ({ caseId, keyword }, { actorUser }) => {
      const matches = await extractionService.searchCaseEvidence(caseId, { q: keyword, limit: 25 }, actorUser);
      return { matches };
    }
  });

  registerTool({
    name: 'find_similar_cases',
    description: 'Finds historical cases with the same part number within the user access scope.',
    inputSchema: z.object({ caseId: z.string().uuid() }),
    outputSchema: z.object({ similarCases: z.array(z.record(z.any())) }),
    requiredPermission: PERMISSIONS.CASES_VIEW,
    handler: async ({ caseId }, { actorUser }) => {
      const similarCases = await investigationService.findSimilarCases(caseId, actorUser);
      return { similarCases };
    }
  });

  registerTool({
    name: 'save_evidence_finding',
    description: 'Persists an evidence finding with referentially validated source references.',
    inputSchema: z.object({
      caseId: z.string().uuid(),
      investigationVersionId: z.string().uuid().nullable().optional(),
      finding: findingItemSchema
    }),
    outputSchema: z.object({ savedFinding: z.record(z.any()) }),
    requiredPermission: PERMISSIONS.INVESTIGATION_RUN,
    handler: async ({ caseId, investigationVersionId, finding }, { runId, actorUser }) => {
      const savedFinding = await investigationService.saveEvidenceFinding({
        caseId,
        investigationVersionId: investigationVersionId || null,
        agentRunId: runId,
        finding,
        actorUser
      });
      return { savedFinding };
    }
  });

  registerTool({
    name: 'create_evidence_request',
    description: 'Creates a missing-evidence request record for human follow-up.',
    inputSchema: z.object({
      caseId: z.string().uuid(),
      investigationVersionId: z.string().uuid().nullable().optional(),
      requestedInformation: z.string().trim().min(1).max(255),
      reason: z.string().trim().min(1),
      relevantPartBatch: z.string().nullable().optional(),
      priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
      reviewedEvidence: z.array(z.string()).default([])
    }),
    outputSchema: z.object({ request: z.record(z.any()) }),
    requiredPermission: PERMISSIONS.INVESTIGATION_RUN,
    handler: async (input, { actorUser }) => {
      const request = await investigationService.createEvidenceRequest({
        ...input,
        actorUser
      });
      return { request };
    }
  });

  return {
    registerTool,
    getTool(name) {
      return tools.get(name) || null;
    },
    hasTool(name) {
      return tools.has(name);
    },
    listTools() {
      return [...tools.values()].map((t) => ({
        name: t.name,
        description: t.description,
        requiredPermission: t.requiredPermission
      }));
    }
  };
}

export default createToolRegistry();
