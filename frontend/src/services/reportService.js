import { apiClient } from './apiClient';

function notifyUpdate() {
  window.dispatchEvent(new CustomEvent('vault_storage_update', { detail: { key: 'API_SYNC' } }));
}

export const reportService = {
  getDashboardStats: async () => {
    return await apiClient.get('/reports/dashboard');
  },

  getReportLogs: async () => {
    const list = await apiClient.get('/reports/logs');
    return Array.isArray(list) ? list : [];
  },

  logReport: async (reportData) => {
    const res = await apiClient.post('/reports/log', {
      format: reportData.format || 'PDF',
      report_type: reportData.format ? `${reportData.format}_EXPORT` : 'ACHIEVEMENT_REPORT',
      filters_used: reportData.filters || {},
    });
    notifyUpdate();
    return res;
  },
};
