export const MATCH_CLASSIFICATIONS = Object.freeze({
  EXACT_MATCH: 'exact_match',
  NORMALIZED_MATCH: 'normalized_match',
  PARTIAL_MATCH: 'partial_match',
  NO_MATCH: 'no_match'
});

function normalizeId(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s\-_]+/g, '');
}

export function classifyIdentifierMatch(target, candidate) {
  if (!target || !candidate) {
    return MATCH_CLASSIFICATIONS.NO_MATCH;
  }

  const tRaw = String(target).trim();
  const cRaw = String(candidate).trim();
  if (!tRaw || !cRaw) {
    return MATCH_CLASSIFICATIONS.NO_MATCH;
  }

  if (tRaw === cRaw) {
    return MATCH_CLASSIFICATIONS.EXACT_MATCH;
  }

  const tNorm = normalizeId(tRaw);
  const cNorm = normalizeId(cRaw);
  if (tNorm && cNorm && tNorm === cNorm) {
    return MATCH_CLASSIFICATIONS.NORMALIZED_MATCH;
  }

  if (tNorm && cNorm && (tNorm.includes(cNorm) || cNorm.includes(tNorm))) {
    return MATCH_CLASSIFICATIONS.PARTIAL_MATCH;
  }

  return MATCH_CLASSIFICATIONS.NO_MATCH;
}

export function matchDocumentToCase(caseRecord, extractedDoc) {
  let bestPartMatch = MATCH_CLASSIFICATIONS.NO_MATCH;
  let bestBatchMatch = MATCH_CLASSIFICATIONS.NO_MATCH;
  const matchedReferences = [];

  const rank = {
    exact_match: 4,
    normalized_match: 3,
    partial_match: 2,
    no_match: 1
  };

  for (const chunk of extractedDoc.chunks || []) {
    const nv = chunk.structuredData?.normalizedValues;
    let chunkMatched = false;

    if (nv) {
      const pMatch = classifyIdentifierMatch(caseRecord.part_number, nv.part_number);
      const bMatch = classifyIdentifierMatch(
        caseRecord.batch_number,
        nv.batch_number || nv.lot_number
      );
      if (rank[pMatch] > rank[bestPartMatch]) bestPartMatch = pMatch;
      if (rank[bMatch] > rank[bestBatchMatch]) bestBatchMatch = bMatch;
      if (pMatch !== 'no_match' || bMatch !== 'no_match') chunkMatched = true;
    } else if (typeof chunk.text === 'string') {
      const textUpper = chunk.text.toUpperCase();
      if (caseRecord.part_number && textUpper.includes(caseRecord.part_number.toUpperCase())) {
        if (rank.normalized_match > rank[bestPartMatch]) bestPartMatch = 'normalized_match';
        chunkMatched = true;
      }
      if (caseRecord.batch_number && textUpper.includes(caseRecord.batch_number.toUpperCase())) {
        if (rank.normalized_match > rank[bestBatchMatch]) bestBatchMatch = 'normalized_match';
        chunkMatched = true;
      }
    }

    if (chunkMatched) {
      matchedReferences.push({
        evidenceId: extractedDoc.evidenceId,
        referenceType: chunk.type,
        referenceNumber: chunk.referenceNumber
      });
    }
  }

  return {
    evidenceId: extractedDoc.evidenceId,
    originalFilename: extractedDoc.originalFilename,
    partMatch: bestPartMatch,
    batchMatch: bestBatchMatch,
    matchedReferencesCount: matchedReferences.length,
    matchedReferences: matchedReferences.slice(0, 10)
  };
}

export function analyzeOutOfTolerance(caseRecord, extractedDocs = []) {
  const tolMin =
    caseRecord.tolerance_min !== null && caseRecord.tolerance_min !== undefined
      ? Number(caseRecord.tolerance_min)
      : null;
  const tolMax =
    caseRecord.tolerance_max !== null && caseRecord.tolerance_max !== undefined
      ? Number(caseRecord.tolerance_max)
      : null;

  const deviations = [];

  for (const doc of extractedDocs) {
    for (const chunk of doc.chunks || []) {
      const nv = chunk.structuredData?.normalizedValues;
      if (!nv || nv.measurement === null || nv.measurement === undefined) continue;
      const val = Number(nv.measurement);
      if (Number.isNaN(val)) continue;

      const rowMin = nv.tolerance_min !== undefined && nv.tolerance_min !== null ? Number(nv.tolerance_min) : tolMin;
      const rowMax = nv.tolerance_max !== undefined && nv.tolerance_max !== null ? Number(nv.tolerance_max) : tolMax;

      if (rowMin !== null && val < rowMin) {
        deviations.push({
          evidenceId: doc.evidenceId,
          documentName: doc.originalFilename,
          referenceType: chunk.type,
          referenceNumber: chunk.referenceNumber,
          measuredValue: val,
          limitType: 'below_min',
          limitValue: rowMin,
          delta: Number((val - rowMin).toFixed(5))
        });
      } else if (rowMax !== null && val > rowMax) {
        deviations.push({
          evidenceId: doc.evidenceId,
          documentName: doc.originalFilename,
          referenceType: chunk.type,
          referenceNumber: chunk.referenceNumber,
          measuredValue: val,
          limitType: 'above_max',
          limitValue: rowMax,
          delta: Number((val - rowMax).toFixed(5))
        });
      }
    }
  }

  return {
    outOfToleranceCount: deviations.length,
    deviations: deviations.slice(0, 20)
  };
}

export function analyzeRejectionTrends(extractedDocs = []) {
  let totalInspected = 0;
  let totalRejected = 0;
  let rowsWithQuantities = 0;

  for (const doc of extractedDocs) {
    for (const chunk of doc.chunks || []) {
      const nv = chunk.structuredData?.normalizedValues;
      if (!nv) continue;
      const insp = nv.inspected_quantity !== undefined && nv.inspected_quantity !== null ? Number(nv.inspected_quantity) : null;
      const rej = nv.rejected_quantity !== undefined && nv.rejected_quantity !== null ? Number(nv.rejected_quantity) : null;
      if (insp !== null && !Number.isNaN(insp)) {
        totalInspected += insp;
        rowsWithQuantities += 1;
      }
      if (rej !== null && !Number.isNaN(rej)) {
        totalRejected += rej;
      }
    }
  }

  return {
    rowsWithQuantities,
    totalInspected,
    totalRejected,
    rejectionRatePercent:
      totalInspected > 0 ? Number(((totalRejected / totalInspected) * 100).toFixed(2)) : null
  };
}

export function detectMissingEvidenceGaps(caseRecord, evidenceFiles = []) {
  const gaps = [];
  const namesAndTypes = evidenceFiles
    .map((f) => `${f.original_filename || ''} ${f.document_type || ''}`.toLowerCase())
    .join(' ');

  if (!namesAndTypes.includes('calibration')) {
    gaps.push({
      requestedInformation: 'Metrology / Gauge Calibration Certificate',
      reason: `Verify measurement equipment accuracy for part ${caseRecord.part_number} (batch ${caseRecord.batch_number}).`,
      relevantPartBatch: `${caseRecord.part_number} / ${caseRecord.batch_number}`,
      priority: 'high'
    });
  }

  if (!namesAndTypes.includes('production')) {
    gaps.push({
      requestedInformation: 'Batch Production & Machine Run Log',
      reason: `Check machine, shift, and operator parameters for batch ${caseRecord.batch_number}.`,
      relevantPartBatch: `${caseRecord.part_number} / ${caseRecord.batch_number}`,
      priority: 'medium'
    });
  }

  if (!namesAndTypes.includes('inspection') && evidenceFiles.filter((f) => f.file_extension === 'csv').length === 0) {
    gaps.push({
      requestedInformation: 'Dimensional Inspection CSV / Lot Log',
      reason: 'Required to evaluate batch-wide measurement distribution and rejection rate.',
      relevantPartBatch: `${caseRecord.part_number} / ${caseRecord.batch_number}`,
      priority: 'high'
    });
  }

  return gaps;
}
