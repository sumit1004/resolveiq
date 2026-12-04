import { PERMISSIONS } from '../../config/permissions.js';
import defaultCaseService from '../../services/caseService.js';
import defaultEvidenceService from '../../services/evidenceService.js';
import {
  getCaseSnapshotInputSchema,
  getCaseSnapshotOutputSchema,
  listCaseEvidenceInputSchema,
  listCaseEvidenceOutputSchema
} from './toolSchemas.js';

export function createToolRegistry({
  caseService = defaultCaseService,
  evidenceService = defaultEvidenceService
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

  // Register Phase 2A foundation read-only tools (all DB access via services, never raw SQL)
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
