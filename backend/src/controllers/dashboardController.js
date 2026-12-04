import defaultDashboardService from '../services/dashboardService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createDashboardController(dashboardService = defaultDashboardService) {
  return {
    async getDashboard(req, res, next) {
      try {
        const summary = await dashboardService.getSummary(req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Dashboard summary retrieved',
          data: summary
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}

export default createDashboardController();
