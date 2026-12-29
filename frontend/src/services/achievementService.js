import { apiClient } from './apiClient';
import { matchesAchievementYear, matchesDepartmentFilter } from '../utils/authSessionHelpers';

function notifyUpdate() {
  window.dispatchEvent(new CustomEvent('vault_storage_update', { detail: { key: 'API_SYNC' } }));
}

export const achievementService = {
  getAchievements: async (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.status && filters.status !== 'All') params.set('status', filters.status);
    if (filters.category_id) params.set('category_id', String(filters.category_id));
    if (filters.dept_id) params.set('dept_id', String(filters.dept_id));
    if (filters.department && filters.department !== 'All') params.set('department', filters.department);
    if (filters.level && filters.level !== 'All') params.set('level', filters.level);
    if (filters.student_id) params.set('student_id', String(filters.student_id));
    const rawYr = filters.achievement_year !== undefined ? filters.achievement_year : filters.year;
    if (rawYr && rawYr !== 'All') params.set('achievement_year', String(rawYr));

    const qs = params.toString();
    let list = await apiClient.get(`/achievements${qs ? `?${qs}` : ''}`);
    if (!Array.isArray(list)) list = [];

    if (filters.category && filters.category !== 'All') {
      list = list.filter(a => (a.category || '').toLowerCase() === filters.category.toLowerCase());
    }
    if (filters.department && filters.department !== 'All') {
      list = list.filter(a => matchesDepartmentFilter(a, filters.department));
    }
    if (rawYr && rawYr !== 'All') {
      list = list.filter(a => matchesAchievementYear(a, rawYr));
    }
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(a => {
        const matchMembers = Array.isArray(a.members) && a.members.some(m =>
          (m.name && m.name.toLowerCase().includes(q)) ||
          ((m.usn || m.usn_or_emp_id) && (m.usn || m.usn_or_emp_id).toLowerCase().includes(q))
        );
        return (
          (a.title && a.title.toLowerCase().includes(q)) ||
          (a.student_name && a.student_name.toLowerCase().includes(q)) ||
          (a.student_usn && a.student_usn.toLowerCase().includes(q)) ||
          (a.team_name && a.team_name.toLowerCase().includes(q)) ||
          (a.description && a.description.toLowerCase().includes(q)) ||
          matchMembers
        );
      });
    }

    return list;
  },

  getAchievementById: async (id) => {
    return await apiClient.get(`/achievements/${id}`);
  },

  getAchievementsByStudent: async (studentId) => {
    return await achievementService.getAchievements({ student_id: studentId });
  },

  uploadCertificateFile: async (file, achievementId = null) => {
    const extra = achievementId ? { achievement_id: achievementId } : {};
    return await apiClient.uploadFile('/files/certificate', file, extra);
  },

  uploadEventPhotoFile: async (file, achievementId = null) => {
    const extra = achievementId ? { achievement_id: achievementId } : {};
    return await apiClient.uploadFile('/files/event-photo', file, extra);
  },

  addAchievement: async (achievementData) => {
    let certificateFileId = achievementData.certificate_file_id || null;
    if (Array.isArray(achievementData._certificateFiles) && achievementData._certificateFiles[0] instanceof File) {
      const uploadedCert = await achievementService.uploadCertificateFile(achievementData._certificateFiles[0]);
      certificateFileId = uploadedCert?.fileId || uploadedCert?.file_id || certificateFileId;
    }

    let stagePhotoFileId = achievementData.stage_photo_file_id || null;
    if (Array.isArray(achievementData._eventPhotoFiles) && achievementData._eventPhotoFiles[0] instanceof File) {
      const uploadedPhoto = await achievementService.uploadEventPhotoFile(achievementData._eventPhotoFiles[0]);
      stagePhotoFileId = uploadedPhoto?.fileId || uploadedPhoto?.file_id || stagePhotoFileId;
    }

    const payload = {
      title: achievementData.title,
      category: achievementData.category,
      level: achievementData.level,
      position: achievementData.position,
      achievement_date: achievementData.achievement_date,
      description: achievementData.description || '',
      type: achievementData.type || 'Individual',
      team_name: achievementData.type === 'Team' ? (achievementData.team_name || '') : '',
      members: achievementData.members || [],
      certificate_file_id: certificateFileId,
      certificate_url: certificateFileId || achievementData.certificate_url || null,
      stage_photo_file_id: stagePhotoFileId,
      event_photo_url: stagePhotoFileId || achievementData.event_photo_url || null,
    };

    const created = await apiClient.post('/achievements', payload);
    notifyUpdate();
    return created;
  },

  updatePendingAchievement: async (id, updates) => {
    let certificateFileId = updates.certificate_file_id;
    if (Array.isArray(updates._certificateFiles) && updates._certificateFiles[0] instanceof File) {
      const uploadedCert = await achievementService.uploadCertificateFile(updates._certificateFiles[0], id);
      certificateFileId = uploadedCert?.fileId || uploadedCert?.file_id || certificateFileId;
    }

    let stagePhotoFileId = updates.stage_photo_file_id;
    if (Array.isArray(updates._eventPhotoFiles) && updates._eventPhotoFiles[0] instanceof File) {
      const uploadedPhoto = await achievementService.uploadEventPhotoFile(updates._eventPhotoFiles[0], id);
      stagePhotoFileId = uploadedPhoto?.fileId || uploadedPhoto?.file_id || stagePhotoFileId;
    }

    const payload = {
      title: updates.title,
      ...(updates.category !== undefined ? { category: updates.category } : {}),
      level: updates.level,
      position: updates.position,
      achievement_date: updates.achievement_date,
      description: updates.description !== undefined ? updates.description : '',
      ...(updates.type !== undefined ? { type: updates.type } : {}),
      ...(updates.team_name !== undefined ? { team_name: updates.team_name } : {}),
      ...(Array.isArray(updates.members) ? { members: updates.members } : {}),
      ...(certificateFileId ? { certificate_file_id: certificateFileId } : {}),
      ...(stagePhotoFileId ? { stage_photo_file_id: stagePhotoFileId } : {}),
    };

    const updated = await apiClient.put(`/achievements/${id}`, payload);
    notifyUpdate();
    return updated;
  },

  resubmitAchievement: async (id, updatedData) => {
    let certificateFileId = updatedData.certificate_file_id || null;
    if (Array.isArray(updatedData._certificateFiles) && updatedData._certificateFiles[0] instanceof File) {
      const uploadedCert = await achievementService.uploadCertificateFile(updatedData._certificateFiles[0]);
      certificateFileId = uploadedCert?.fileId || uploadedCert?.file_id || certificateFileId;
    }

    let stagePhotoFileId = updatedData.stage_photo_file_id || null;
    if (Array.isArray(updatedData._eventPhotoFiles) && updatedData._eventPhotoFiles[0] instanceof File) {
      const uploadedPhoto = await achievementService.uploadEventPhotoFile(updatedData._eventPhotoFiles[0]);
      stagePhotoFileId = uploadedPhoto?.fileId || uploadedPhoto?.file_id || stagePhotoFileId;
    }

    const payload = {
      title: updatedData.title,
      ...(updatedData.category !== undefined ? { category: updatedData.category } : {}),
      level: updatedData.level,
      position: updatedData.position,
      achievement_date: updatedData.achievement_date,
      description: updatedData.description || '',
      ...(updatedData.type !== undefined ? { type: updatedData.type } : {}),
      ...(updatedData.team_name !== undefined ? { team_name: updatedData.team_name } : {}),
      ...(Array.isArray(updatedData.members) ? { members: updatedData.members } : {}),
      ...(certificateFileId ? { certificate_file_id: certificateFileId } : {}),
      ...(stagePhotoFileId ? { stage_photo_file_id: stagePhotoFileId } : {}),
    };

    const res = await apiClient.post(`/achievements/${id}/resubmit`, payload);
    notifyUpdate();
    return res;
  },

  verifyAchievement: async (achievementId, _facultyUser, decision, remarks) => {
    if (!['Verified', 'Rejected'].includes(decision)) {
      throw new Error('Decision must be either Verified or Rejected.');
    }
    if (decision === 'Rejected' && (!remarks || remarks.trim() === '')) {
      throw new Error('Coordinator remarks are MANDATORY when rejecting an achievement.');
    }

    const result = await apiClient.post(`/verification/${achievementId}/decide`, {
      decision,
      remarks: remarks ? remarks.trim() : (decision === 'Verified' ? 'Approved by coordinator.' : ''),
    });
    notifyUpdate();
    return result;
  },

  getVerifications: async (achievementId) => {
    if (!achievementId) return [];
    const list = await apiClient.get(`/verification/${achievementId}/history`);
    return Array.isArray(list) ? list : [];
  },
};
