import { apiRequest } from './api.js';

export function getDashboardSummaryRequest() {
  return apiRequest('/dashboard');
}
