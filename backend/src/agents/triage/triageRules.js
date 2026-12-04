export const SEVERITY_CONFIG = Object.freeze({
  HIGH_REJECTION_RATIO: 0.1,
  HIGH_REJECTED_QUANTITY: 100,
  SAFETY_KEYWORDS: ['safety', 'brake', 'steering', 'airbag', 'fire', 'injury', 'recall', 'crack'],
  LINE_STOP_KEYWORDS: ['line stop', 'line down', 'shutdown', 'production halt', 'stopped line']
});

export function normalizeIdentifier(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toUpperCase().replace(/\s+/g, '');
  return trimmed.length > 0 ? trimmed : null;
}

export function validateComplaintConsistency(caseRecord) {
  const issues = [];
  const missingFields = [];

  if (!caseRecord.customer_name) missingFields.push('customer_name');
  if (!caseRecord.supplier_name) missingFields.push('supplier_name');
  if (!caseRecord.part_number) missingFields.push('part_number');
  if (!caseRecord.batch_number) missingFields.push('batch_number');
  if (!caseRecord.complaint_date) missingFields.push('complaint_date');
  if (caseRecord.inspected_quantity === null || caseRecord.inspected_quantity === undefined) {
    missingFields.push('inspected_quantity');
  }
  if (caseRecord.measurement_value === null || caseRecord.measurement_value === undefined) {
    missingFields.push('measurement_value');
  }

  const rejected = Number(caseRecord.rejected_quantity ?? 0);
  const inspected =
    caseRecord.inspected_quantity !== null && caseRecord.inspected_quantity !== undefined
      ? Number(caseRecord.inspected_quantity)
      : null;

  if (rejected < 0) {
    issues.push('Rejected quantity cannot be negative.');
  }
  if (inspected !== null && rejected > inspected) {
    issues.push(`Rejected quantity (${rejected}) exceeds inspected quantity (${inspected}).`);
  }

  const tolMin =
    caseRecord.tolerance_min !== null && caseRecord.tolerance_min !== undefined
      ? Number(caseRecord.tolerance_min)
      : null;
  const tolMax =
    caseRecord.tolerance_max !== null && caseRecord.tolerance_max !== undefined
      ? Number(caseRecord.tolerance_max)
      : null;

  if (tolMin !== null && tolMax !== null && tolMin > tolMax) {
    issues.push(`Tolerance minimum (${tolMin}) exceeds tolerance maximum (${tolMax}).`);
  }

  const normalizedFields = {
    customer_name: caseRecord.customer_name?.trim() || null,
    supplier_name: caseRecord.supplier_name?.trim() || null,
    part_number: normalizeIdentifier(caseRecord.part_number),
    batch_number: normalizeIdentifier(caseRecord.batch_number),
    defect_category: caseRecord.defect_category?.trim() || null,
    rejected_quantity: rejected,
    inspected_quantity: inspected,
    measurement_value:
      caseRecord.measurement_value !== null && caseRecord.measurement_value !== undefined
        ? Number(caseRecord.measurement_value)
        : null,
    measurement_unit: caseRecord.measurement_unit?.trim() || null,
    tolerance_min: tolMin,
    tolerance_max: tolMax
  };

  return {
    isValid: issues.length === 0,
    issues,
    missingFields,
    normalizedFields
  };
}

export function detectComplaintContradictions(caseRecord, extractedDocs = []) {
  const contradictions = [];
  const caseMeasurement =
    caseRecord.measurement_value !== null && caseRecord.measurement_value !== undefined
      ? Number(caseRecord.measurement_value)
      : null;

  for (const doc of extractedDocs) {
    for (const chunk of doc.chunks || []) {
      const nv = chunk.structuredData?.normalizedValues;
      if (!nv) continue;

      const docRef = `${doc.originalFilename} (Row ${chunk.referenceNumber})`;
      if (
        nv.part_number &&
        caseRecord.part_number &&
        normalizeIdentifier(nv.part_number) !== normalizeIdentifier(caseRecord.part_number)
      ) {
        contradictions.push({
          field: 'part_number',
          sourceA: `Complaint Form (${caseRecord.case_number})`,
          valueA: caseRecord.part_number,
          sourceB: docRef,
          valueB: String(nv.part_number),
          description: `Complaint part number "${caseRecord.part_number}" differs from extracted record "${nv.part_number}".`
        });
      }

      if (nv.measurement !== null && nv.measurement !== undefined && caseMeasurement !== null) {
        const docVal = Number(nv.measurement);
        if (!Number.isNaN(docVal) && Math.abs(docVal - caseMeasurement) > 0.0001) {
          contradictions.push({
            field: 'measurement_value',
            sourceA: `Complaint Form (${caseRecord.case_number})`,
            valueA: String(caseMeasurement),
            sourceB: docRef,
            valueB: String(docVal),
            description: `Complaint measurement (${caseMeasurement}) differs from ${docRef} (${docVal}).`
          });
        }
      }
    }
  }

  return contradictions;
}

export function evaluateDeterministicSeverity(caseRecord) {
  const ruleIndicators = [];
  let severityRank = 1; // 1=low, 2=medium, 3=high, 4=critical
  const text = `${caseRecord.defect_category || ''} ${caseRecord.defect_description || ''} ${
    caseRecord.additional_notes || ''
  }`.toLowerCase();

  if (SEVERITY_CONFIG.SAFETY_KEYWORDS.some((kw) => text.includes(kw))) {
    severityRank = Math.max(severityRank, 4);
    ruleIndicators.push('Safety-related defect keyword detected in complaint description');
  }

  if (SEVERITY_CONFIG.LINE_STOP_KEYWORDS.some((kw) => text.includes(kw))) {
    severityRank = Math.max(severityRank, 4);
    ruleIndicators.push('Customer line-stop / production disruption indicator detected');
  }

  const rejected = Number(caseRecord.rejected_quantity ?? 0);
  const inspected =
    caseRecord.inspected_quantity !== null && caseRecord.inspected_quantity !== undefined
      ? Number(caseRecord.inspected_quantity)
      : null;

  if (rejected >= SEVERITY_CONFIG.HIGH_REJECTED_QUANTITY) {
    severityRank = Math.max(severityRank, 3);
    ruleIndicators.push(`Large rejected quantity (${rejected} units)`);
  }

  if (inspected && inspected > 0 && rejected / inspected >= SEVERITY_CONFIG.HIGH_REJECTION_RATIO) {
    severityRank = Math.max(severityRank, 3);
    ruleIndicators.push(
      `High rejection ratio (${((rejected / inspected) * 100).toFixed(1)}%)`
    );
  }

  const val =
    caseRecord.measurement_value !== null && caseRecord.measurement_value !== undefined
      ? Number(caseRecord.measurement_value)
      : null;
  const min =
    caseRecord.tolerance_min !== null && caseRecord.tolerance_min !== undefined
      ? Number(caseRecord.tolerance_min)
      : null;
  const max =
    caseRecord.tolerance_max !== null && caseRecord.tolerance_max !== undefined
      ? Number(caseRecord.tolerance_max)
      : null;

  if (val !== null && ((min !== null && val < min) || (max !== null && val > max))) {
    severityRank = Math.max(severityRank, 3);
    ruleIndicators.push('Observed measurement is outside specification tolerance limits');
  }

  const rankToSeverity = { 1: 'low', 2: 'medium', 3: 'high', 4: 'critical' };
  if (ruleIndicators.length === 0) {
    severityRank = 2;
    ruleIndicators.push('No critical/high rule triggers; default medium baseline applied');
  }

  return {
    ruleRecommendedSeverity: rankToSeverity[severityRank],
    ruleIndicators
  };
}

export function suggestDeterministicRouting(caseRecord, evidenceList = []) {
  const text = `${caseRecord.defect_category || ''} ${caseRecord.defect_description || ''}`.toLowerCase();

  if (
    evidenceList.length === 0 ||
    text.includes('measurement') ||
    text.includes('dimension') ||
    text.includes('tolerance') ||
    text.includes('calibration')
  ) {
    return {
      suggestedRole: 'inspection_engineer',
      routingReason:
        'Dimensional/inspection verification or missing metrology evidence requires Inspection Engineer review.'
    };
  }

  if (text.includes('machine') || text.includes('tooling') || text.includes('process')) {
    return {
      suggestedRole: 'production_manager',
      routingReason: 'Process/machining defect indicators align with Production Manager review.'
    };
  }

  return {
    suggestedRole: 'quality_manager',
    routingReason: 'Default supplier quality governance routing to Quality Manager.'
  };
}
