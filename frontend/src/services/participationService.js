import { apiClient } from './apiClient';

function notifyUpdate() {
  window.dispatchEvent(new CustomEvent('vault_storage_update', { detail: { key: 'API_SYNC' } }));
}

export const participationService = {
  getMyParticipations: async (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.category_id) params.set('category_id', String(filters.category_id));
    if (filters.level && filters.level !== 'All') params.set('level', filters.level);

    const qs = params.toString();
    let list = await apiClient.get(`/participations${qs ? `?${qs}` : ''}`);
    if (!Array.isArray(list)) list = [];

    if (filters.category && filters.category !== 'All') {
      list = list.filter((p) => (p.category || '').toLowerCase() === filters.category.toLowerCase());
    }

    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter((p) =>
        (p.event_name || '').toLowerCase().includes(q) ||
        (p.organizer_name || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.place || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    }

    return list;
  },

  getParticipationById: async (id) => {
    return await apiClient.get(`/participations/${id}`);
  },

  uploadCertificateFile: async (file) => {
    return await apiClient.uploadFile('/files/certificate', file);
  },

  createParticipation: async (data) => {
    let certificateFileId = data.certificate_file_id || null;
    if (data._certificateFile instanceof File) {
      const uploaded = await participationService.uploadCertificateFile(data._certificateFile);
      certificateFileId = uploaded?.fileId || uploaded?.file_id || certificateFileId;
    }

    const payload = {
      event_name: data.event_name,
      category: data.category,
      category_id: data.category_id,
      organizer_name: data.organizer_name,
      event_date: data.event_date,
      level: data.level || 'College',
      participation_type: data.participation_type || 'Individual',
      team_name: data.participation_type === 'Team' ? (data.team_name || '') : '',
      members: data.participation_type === 'Team' ? (data.members || []) : [],
      place: data.place || '',
      description: data.description || '',
      certificate_file_id: certificateFileId,
    };

    const created = await apiClient.post('/participations', payload);
    notifyUpdate();
    return created;
  },

  updateParticipation: async (id, updates) => {
    let certificateFileId = updates.certificate_file_id;
    if (updates._certificateFile instanceof File) {
      const uploaded = await participationService.uploadCertificateFile(updates._certificateFile);
      certificateFileId = uploaded?.fileId || uploaded?.file_id || certificateFileId;
    }

    const payload = {
      event_name: updates.event_name,
      category: updates.category,
      organizer_name: updates.organizer_name,
      event_date: updates.event_date,
      level: updates.level,
      participation_type: updates.participation_type,
      team_name: updates.participation_type === 'Team' ? (updates.team_name || '') : null,
      ...(updates.participation_type === 'Team' && Array.isArray(updates.members) ? { members: updates.members } : {}),
      place: updates.place,
      description: updates.description,
      ...(certificateFileId ? { certificate_file_id: certificateFileId } : {}),
    };

    const updated = await apiClient.put(`/participations/${id}`, payload);
    notifyUpdate();
    return updated;
  },

  deleteParticipation: async (id) => {
    const res = await apiClient.delete(`/participations/${id}`);
    notifyUpdate();
    return res;
  },
};
