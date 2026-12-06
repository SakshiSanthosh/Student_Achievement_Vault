import { apiClient } from './apiClient';

function notifyUpdate() {
  window.dispatchEvent(new CustomEvent('vault_storage_update', { detail: { key: 'API_SYNC' } }));
}

export const templateService = {
  getTemplates: async (includeInactive = true) => {
    const list = await apiClient.get('/posters/templates');
    if (!Array.isArray(list)) return [];
    if (!includeInactive) {
      return list.filter(t => t.is_active !== false);
    }
    return list;
  },

  getTemplateById: async (templateId) => {
    const list = await templateService.getTemplates(true);
    return list.find(t => String(t.template_id) === String(templateId)) || null;
  },

  createTemplate: async (templateData) => {
    const created = await apiClient.post('/posters/templates', templateData);
    notifyUpdate();
    return created;
  },

  updateTemplate: async (templateId, updates) => {
    const updated = await apiClient.put(`/posters/templates/${templateId}`, updates);
    notifyUpdate();
    return updated;
  },

  toggleTemplateStatus: async (templateId) => {
    const toggled = await apiClient.patch(`/posters/templates/${templateId}/toggle`);
    notifyUpdate();
    return toggled;
  },

  deleteTemplate: async (templateId) => {
    const res = await apiClient.delete(`/posters/templates/${templateId}`);
    notifyUpdate();
    return res;
  },
};
