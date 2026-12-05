import { Router } from 'express';
import { z } from 'zod';
import { handleEvidenceUpload } from '../middleware/upload.js';
import { uploadRateLimiter } from '../middleware/rateLimiters.js';
import defaultIntakeService from '../services/intakeService.js';
import { sendSuccess } from '../utils/apiResponse.js';

const portalSubmissionSchema = z.object({
  customer_name: z.string().trim().min(2).max(150),
  customer_contact_name: z.string().trim().min(2).max(150).optional(),
  customer_contact_email: z.string().trim().email().max(255),
  customer_contact_phone: z.string().trim().max(40).optional(),
  part_number: z.string().trim().min(1).max(120),
  batch_number: z.string().trim().min(1).max(120),
  defect_category: z.string().trim().max(120).optional(),
  defect_description: z.string().trim().min(5).max(4000),
  rejected_quantity: z.coerce.number().int().min(0).max(1000000).optional(),
  measurement_value: z.coerce.number().finite().optional(),
  measurement_unit: z.string().trim().max(30).optional(),
  tolerance_min: z.coerce.number().finite().optional(),
  tolerance_max: z.coerce.number().finite().optional(),
  complaint_date: z.string().trim().max(40).optional(),
  shipment_reference: z.string().trim().max(120).optional()
});

export function createPortalRoutes({
  intakeService = defaultIntakeService,
  uploadMiddleware = handleEvidenceUpload
} = {}) {
  const router = Router();

  router.get('/:orgSlug/info', async (req, res, next) => {
    try {
      const organization = await intakeService.getPublicOrganizationBySlug(req.params.orgSlug);
      return sendSuccess(res, { data: { organization } });
    } catch (err) {
      return next(err);
    }
  });

  router.post(
    '/:orgSlug/complaints',
    uploadRateLimiter,
    uploadMiddleware,
    async (req, res, next) => {
      try {
        const parsed = portalSubmissionSchema.parse(req.body || {});
        const files = req.file ? [req.file] : Array.isArray(req.files) ? req.files : [];
        const result = await intakeService.submitUnifiedComplaint({
          orgSlug: req.params.orgSlug,
          payload: parsed,
          files,
          intakeSource: 'customer_portal',
          actorUser: null,
          createPortalToken: true,
          triggerAutonomousTriage: false
        });

        // Never expose internal case UUID or potentialDuplicates to external portal callers
        return sendSuccess(res, {
          statusCode: 201,
          message: 'Complaint submitted successfully',
          data: {
            complaintReference: result.caseNumber,
            portalStatusToken: result.portalStatusToken,
            statusUrl: `/portal/status/${result.portalStatusToken}`,
            attachmentsReceived: result.uploadedEvidenceCount
          }
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.get('/status/:token', async (req, res, next) => {
    try {
      const status = await intakeService.getCustomerPortalStatus(req.params.token);
      return sendSuccess(res, { data: { complaint: status } });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

export default createPortalRoutes();
