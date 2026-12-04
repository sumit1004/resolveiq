import defaultEvidenceService from '../services/evidenceService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createEvidenceController(evidenceService = defaultEvidenceService) {
  return {
    async uploadCaseEvidence(req, res, next) {
      try {
        const evidence = await evidenceService.uploadEvidence({
          caseId: req.params.id,
          file: req.file,
          documentType: req.body?.document_type || null,
          actorUser: req.user
        });

        return sendSuccess(res, {
          statusCode: 201,
          message: 'Evidence file uploaded successfully',
          data: { evidence }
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
    }
  };
}

export default createEvidenceController();
