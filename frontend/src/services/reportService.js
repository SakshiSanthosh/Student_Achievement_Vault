import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { INITIAL_REPORT_LOGS, COORDINATOR_NAME } from '../data/mockData';
import { apiClient } from './apiClient';

export const reportService = {
  getReportLogs: () => {
    // Sync with live report logs
    apiClient.get('/reports/logs').then((serverLogs) => {
      if (Array.isArray(serverLogs)) {
        saveToStorage(STORAGE_KEYS.REPORTS, serverLogs);
      }
    }).catch(() => {});

    let logs = getFromStorage(STORAGE_KEYS.REPORTS, null);
    let changed = false;
    if (logs === null) {
      logs = [...INITIAL_REPORT_LOGS];
      changed = true;
    }
    logs = logs.map(l => {
      if (l.faculty_name === 'Prof. Sandesh Kumar' || l.generated_by === 'USR_FAC_01') {
        if (l.faculty_name !== COORDINATOR_NAME) {
          changed = true;
          return { ...l, faculty_name: COORDINATOR_NAME };
        }
      }
      return l;
    });
    if (changed) {
      saveToStorage(STORAGE_KEYS.REPORTS, logs);
    }
    return logs;
  },

  logReport: (reportData, user) => {
    // Send to live API
    apiClient.post('/reports/log', {
      reportType: reportData.format ? `${reportData.format}_EXPORT` : 'ACHIEVEMENT_REPORT',
      filtersApplied: reportData.filters || {},
    }).catch(err => {
      console.warn('Report audit log sync notice:', err.message);
    });

    const list = reportService.getReportLogs();
    const newLog = {
      report_id: `REP_${Date.now()}`,
      generated_by: user.user_id,
      faculty_name: user.name,
      filters_used: reportData.filters,
      format: reportData.format,
      record_count: reportData.record_count,
      generated_at: new Date().toISOString(),
    };
    const updated = [newLog, ...list];
    saveToStorage(STORAGE_KEYS.REPORTS, updated);
    return newLog;
  },
};
