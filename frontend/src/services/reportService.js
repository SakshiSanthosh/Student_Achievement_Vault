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
    const filtersPayload = { ...(reportData.filters || {}) };
    if (reportData.record_count !== undefined && reportData.record_count !== null) {
      filtersPayload.record_count = Number(reportData.record_count);
    }
    const res = await apiClient.post('/reports/log', {
      format: reportData.format || 'PDF',
      report_type: reportData.format ? `${reportData.format}_EXPORT` : 'ACHIEVEMENT_REPORT',
      filters_used: filtersPayload,
      record_count: reportData.record_count !== undefined ? Number(reportData.record_count) : undefined,
    });
    notifyUpdate();
    return res;
  },
};
