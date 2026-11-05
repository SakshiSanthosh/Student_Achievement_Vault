import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { INITIAL_POSTER_TEMPLATES } from '../data/mockData';

export const templateService = {
  getTemplates: (includeInactive = true) => {
    const list = getFromStorage(STORAGE_KEYS.TEMPLATES, INITIAL_POSTER_TEMPLATES);
    if (!includeInactive) {
      return list.filter(t => t.is_active);
    }
    return list;
  },

  getTemplateById: (templateId) => {
    const list = templateService.getTemplates();
    return list.find(t => t.template_id === templateId) || null;
  },

  createTemplate: (templateData) => {
    const list = templateService.getTemplates();
    const newTemplate = {
      template_id: `TMPL_${Date.now()}`,
      is_active: true,
      layout_config: {
        titleSize: 28,
        nameSize: 32,
        photoSize: 180,
        photoShape: 'circle',
        headerText: 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
        subHeaderText: 'SMVITM, BANTAKAL',
        congratsText: 'HEARTY CONGRATULATIONS',
        ...(templateData.layout_config || {}),
      },
      theme: {
        bgColor: '#FAF5F5',
        primaryColor: '#8B1A3A',
        accentColor: '#D4AF37',
        textColor: '#1A181B',
        cardBg: '#FFFFFF',
        badgeBg: '#8B1A3A',
        badgeText: '#FFFFFF',
        fontHeading: 'Outfit',
        fontBody: 'Inter',
        ...(templateData.theme || {}),
      },
      ...templateData,
    };
    const updated = [newTemplate, ...list];
    saveToStorage(STORAGE_KEYS.TEMPLATES, updated);
    return newTemplate;
  },

  updateTemplate: (templateId, updates) => {
    const list = templateService.getTemplates();
    const updated = list.map(t => (t.template_id === templateId ? { ...t, ...updates } : t));
    saveToStorage(STORAGE_KEYS.TEMPLATES, updated);
    return updated.find(t => t.template_id === templateId);
  },

  toggleTemplateStatus: (templateId) => {
    const list = templateService.getTemplates();
    const updated = list.map(t => (t.template_id === templateId ? { ...t, is_active: !t.is_active } : t));
    saveToStorage(STORAGE_KEYS.TEMPLATES, updated);
    return updated.find(t => t.template_id === templateId);
  },

  deleteTemplate: (templateId) => {
    const list = templateService.getTemplates();
    const updated = list.filter(t => t.template_id !== templateId);
    saveToStorage(STORAGE_KEYS.TEMPLATES, updated);
    return true;
  },
};
