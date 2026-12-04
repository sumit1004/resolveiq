import defaultCaseService from '../services/caseService.js';
import defaultEvidenceService from '../services/evidenceService.js';

export function createAgentContextLoader({
  caseService = defaultCaseService,
  evidenceService = defaultEvidenceService
} = {}) {
  return {
    async loadCaseContext(caseId, actorUser) {
      const caseRecord = await caseService.getCaseById(caseId, actorUser);
      const evidenceFiles = await evidenceService.listCaseEvidence(caseId, actorUser);

      return {
        caseSummary: {
          id: caseRecord.id,
          case_number: caseRecord.case_number,
          customer_name: caseRecord.customer_name,
          supplier_name: caseRecord.supplier_name,
          part_number: caseRecord.part_number,
          batch_number: caseRecord.batch_number,
          defect_category: caseRecord.defect_category,
          defect_description: caseRecord.defect_description,
          rejected_quantity: caseRecord.rejected_quantity,
          inspected_quantity: caseRecord.inspected_quantity,
          measurement_value: caseRecord.measurement_value,
          measurement_unit: caseRecord.measurement_unit,
          tolerance_min: caseRecord.tolerance_min,
          tolerance_max: caseRecord.tolerance_max,
          severity: caseRecord.severity,
          status: caseRecord.status
        },
        evidenceSummary: evidenceFiles.map((f) => ({
          id: f.id,
          original_filename: f.original_filename,
          file_extension: f.file_extension,
          document_type: f.document_type,
          processing_status: f.processing_status
        }))
      };
    }
  };
}

export default createAgentContextLoader();
