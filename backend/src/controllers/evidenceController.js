import defaultEvidenceService from '../services/evidenceService.js';
import defaultExtractionService from '../services/extractionService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createEvidenceController(
  evidenceService = defaultEvidenceService,
  extractionService = defaultExtractionService
) {
  return {
    async uploadCaseEvidence(req, res, next) {
      try {
        const evidence = await evidenceService.uploadEvidence({
          caseId: req.params.id,
          file: req.file,
          documentType: req.body?.document_type || null,
          actorUser: req.user
        });

        // Automatically run deterministic extraction; if parsing fails, upload remains persisted as 'failed'
        try {
          await extractionService.processEvidence(evidence.id, req.user);
        } catch {
          // Status & extraction_error are persisted on evidence_files for retry
        }

        const latestEvidence = await evidenceService.getEvidenceById(evidence.id, req.user);

        return sendSuccess(res, {
          statusCode: 201,
          message: 'Evidence file uploaded successfully',
          data: { evidence: latestEvidence }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listCaseEvidence(req, res, next) {
      try {
        const files = await evidenceService.listCaseEvidence(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case evidence files retrieved',
          data: { files }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listAllEvidence(req, res, next) {
      try {
        const files = await evidenceService.listAllEvidence(req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Evidence files retrieved',
          data: { files }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getEvidenceById(req, res, next) {
      try {
        const evidence = await evidenceService.getEvidenceById(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Evidence metadata retrieved',
          data: { evidence }
        });
      } catch (error) {
        return next(error);
      }
    },

    async downloadEvidence(req, res, next) {
      try {
        const fileInfo = await evidenceService.getDownloadableFile(req.params.id, req.user);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', fileInfo.mimeType);
        return res.download(fileInfo.absolutePath, fileInfo.filename);
      } catch (error) {
        return next(error);
      }
    },

    async archiveEvidence(req, res, next) {
      try {
        const result = await evidenceService.archiveEvidence(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Evidence file archived',
          data: result
        });
      } catch (error) {
        return next(error);
      }
    },

    async processEvidence(req, res, next) {
      try {
        const forceRetry = req.body?.retry === true;
        const extraction = await extractionService.processEvidence(req.params.id, req.user, {
          forceRetry
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Evidence processed successfully',
          data: { extraction }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getEvidenceExtraction(req, res, next) {
      try {
        const extraction = await extractionService.getExtractionByEvidenceId(
          req.params.id,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Extraction results retrieved',
          data: { extraction }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listCaseExtractedContent(req, res, next) {
      try {
        const extractions = await extractionService.listCaseExtractedContent(
          req.params.id,
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Case extracted content retrieved',
          data: { extractions }
        });
      } catch (error) {
        return next(error);
      }
    },

    async searchCaseEvidence(req, res, next) {
      try {
        const matches = await extractionService.searchCaseEvidence(
          req.params.id,
          { q: req.query.q, limit: req.query.limit },
          req.user
        );
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Evidence search completed',
          data: { matches }
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}

export default createEvidenceController();
