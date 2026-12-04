import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import env from '../config/env.js';
import { AppError } from '../utils/apiResponse.js';

export const PDF_PARSER_VERSION = 'pdf-v1.0.0';
export const MAX_PDF_PAGES = 100;

/**
 * Deterministic PDF text extractor using Mozilla pdfjs-dist.
 * Preserves page numbers and flags scanned/image-only PDFs as requires_manual_review.
 */
export async function parsePdfBuffer(
  buffer,
  { maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024, maxPages = MAX_PDF_PAGES } = {}
) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('PDF buffer is empty', { statusCode: 400, code: 'EMPTY_FILE' });
  }

  if (buffer.length > maxBytes) {
    throw new AppError(`PDF exceeds maximum parser size limit (${maxBytes} bytes)`, {
      statusCode: 413,
      code: 'FILE_TOO_LARGE'
    });
  }

  let pdfDocument = null;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      verbosity: 0,
      useWorkerFetch: false,
      isEvalSupported: false
    });
    pdfDocument = await loadingTask.promise;

    const totalPages = pdfDocument.numPages;
    if (!totalPages || totalPages === 0) {
      throw new AppError('PDF contains zero pages', {
        statusCode: 400,
        code: 'PDF_PARSE_FAILED'
      });
    }

    if (totalPages > maxPages) {
      throw new AppError(`PDF exceeds maximum allowed page limit (${maxPages} pages)`, {
        statusCode: 400,
        code: 'PDF_PAGE_LIMIT_EXCEEDED'
      });
    }

    const pages = [];
    let hasExtractableText = false;

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
      const page = await pdfDocument.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const text = textContent.items
        .map((item) => (typeof item.str === 'string' ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (text.length > 0) {
        hasExtractableText = true;
      }

      pages.push({
        pageNumber,
        text
      });
    }

    return {
      documentType: 'pdf',
      parserVersion: PDF_PARSER_VERSION,
      pages,
      totalPages,
      extractionStatus: hasExtractableText ? 'processed' : 'requires_manual_review'
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(`Failed to parse PDF document: ${error?.message || 'corrupted PDF'}`, {
      statusCode: 400,
      code: 'PDF_PARSE_FAILED'
    });
  } finally {
    if (pdfDocument && typeof pdfDocument.destroy === 'function') {
      await pdfDocument.destroy().catch(() => {});
    }
  }
}
