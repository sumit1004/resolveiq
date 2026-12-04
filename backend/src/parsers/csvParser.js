import { parse } from 'csv-parse/sync';
import env from '../config/env.js';
import { AppError } from '../utils/apiResponse.js';

export const CSV_PARSER_VERSION = 'csv-v1.0.0';
export const MAX_CSV_ROWS = 5000;

const HEADER_ALIASES = new Map([
  ['part_number', 'part_number'],
  ['part_no', 'part_number'],
  ['part', 'part_number'],
  ['batch_number', 'batch_number'],
  ['batch_no', 'batch_number'],
  ['batch', 'batch_number'],
  ['lot_number', 'lot_number'],
  ['lot_no', 'lot_number'],
  ['lot', 'lot_number'],
  ['inspection_date', 'inspection_date'],
  ['inspected_at', 'inspection_date'],
  ['production_date', 'production_date'],
  ['prod_date', 'production_date'],
  ['machine_id', 'machine_id'],
  ['machine', 'machine_id'],
  ['shift', 'shift'],
  ['operator_id', 'operator_id'],
  ['operator', 'operator_id'],
  ['measurement', 'measurement'],
  ['measured_value', 'measurement'],
  ['observed_value', 'measurement'],
  ['tolerance_min', 'tolerance_min'],
  ['lower_limit', 'tolerance_min'],
  ['min_tolerance', 'tolerance_min'],
  ['tolerance_max', 'tolerance_max'],
  ['upper_limit', 'tolerance_max'],
  ['max_tolerance', 'tolerance_max'],
  ['inspected_quantity', 'inspected_quantity'],
  ['inspected_qty', 'inspected_quantity'],
  ['rejected_quantity', 'rejected_quantity'],
  ['rejected_qty', 'rejected_quantity'],
  ['defect_type', 'defect_type'],
  ['defect', 'defect_type']
]);

export function normalizeHeaderName(rawHeader) {
  const slug = String(rawHeader || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return HEADER_ALIASES.get(slug) || slug || 'unnamed_column';
}

/**
 * Deterministic CSV parser that preserves original columns, normalizes known
 * manufacturing fields, handles quoted commas, and rejects malformed rows.
 */
export function parseCsvBuffer(
  buffer,
  { maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024, maxRows = MAX_CSV_ROWS } = {}
) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('CSV buffer is empty', { statusCode: 400, code: 'EMPTY_FILE' });
  }

  if (buffer.length > maxBytes) {
    throw new AppError(`CSV exceeds maximum parser size limit (${maxBytes} bytes)`, {
      statusCode: 413,
      code: 'FILE_TOO_LARGE'
    });
  }

  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  if (text.trim().length === 0) {
    throw new AppError('CSV file contains no data', { statusCode: 400, code: 'EMPTY_FILE' });
  }

  let records;
  try {
    records = parse(text, {
      bom: true,
      skip_empty_lines: true,
      trim: false,
      relax_column_count: false
    });
  } catch (error) {
    throw new AppError(`Malformed CSV structure: ${error?.message || 'parse error'}`, {
      statusCode: 400,
      code: 'CSV_PARSE_FAILED'
    });
  }

  if (!Array.isArray(records) || records.length < 2) {
    throw new AppError('CSV must include a header row and at least one data row', {
      statusCode: 400,
      code: 'CSV_PARSE_FAILED'
    });
  }

  const rawHeaders = records[0].map((h) => String(h ?? '').trim());
  if (rawHeaders.length === 0 || rawHeaders.every((h) => h === '')) {
    throw new AppError('CSV header row is empty', { statusCode: 400, code: 'CSV_PARSE_FAILED' });
  }

  const dataRows = records.slice(1);
  if (dataRows.length > maxRows) {
    throw new AppError(`CSV exceeds maximum allowed row limit (${maxRows} rows)`, {
      statusCode: 400,
      code: 'CSV_ROW_LIMIT_EXCEEDED'
    });
  }

  const normalizedColumns = rawHeaders.map(normalizeHeaderName);

  const rows = dataRows.map((cells, idx) => {
    const rowNumber = idx + 2; // Header is row 1
    const values = {};
    const normalizedValues = {};

    rawHeaders.forEach((colName, colIdx) => {
      const cellVal = cells[colIdx] !== undefined ? String(cells[colIdx]).trim() : '';
      const val = cellVal === '' ? null : cellVal;
      values[colName] = val;
      const normKey = normalizedColumns[colIdx];
      normalizedValues[normKey] = val;
    });

    return {
      rowNumber,
      values,
      normalizedValues
    };
  });

  return {
    documentType: 'csv',
    parserVersion: CSV_PARSER_VERSION,
    columns: rawHeaders,
    normalizedColumns,
    rows,
    totalRows: rows.length,
    extractionStatus: 'processed'
  };
}
