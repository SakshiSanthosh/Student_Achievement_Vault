import React, { useState, useEffect } from 'react';
import { templateService } from '../../services/templateService';
import { userService } from '../../services/userService';
import { useToast } from '../../context/ToastContext';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import {
  LayoutTemplate,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Palette,
  Type,
  X,
  Sparkles,
  Layers,
  RefreshCw,
} from 'lucide-react';

export const PosterTemplatesPage = () => {
  const { success, error: toastError } = useToast();
  const [templates, setTemplates] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Delete modal
  const [deleteConfirm, setDeleteConfirm] = useState({
    isOpen: false,
    templateId: null,
    templateName: '',
  });

  // Template form state
  const [formData, setFormData] = useState({
    template_name: '',
    category: 'Technical',
    primaryColor: '#8B1A3A',
    accentColor: '#D4AF37',
    bgColor: '#FAF5F5',
    textColor: '#1A181B',
    fontHeading: 'Outfit',
    headerText: 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
    subHeaderText: 'SMVITM, BANTAKAL',
    congratsText: 'HEARTY CONGRATULATIONS',
    photoShape: 'circle',
    hasEventPhotoPlaceholder: false,
    eventPhotoX: 400,
    eventPhotoY: 380,
    eventPhotoWidth: 280,
    eventPhotoHeight: 180,
    is_active: true,
  });

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [tmpls, cats] = await Promise.all([
        templateService.getTemplates(true),
        userService.getCategories(),
      ]);
      setTemplates(Array.isArray(tmpls) ? tmpls : []);
      setCategories(Array.isArray(cats) ? cats : []);
    } catch (err) {
      const message = err?.message || 'Unable to load templates.';
      setLoadError(message);
      toastError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    window.addEventListener('vault_storage_update', loadData);
    return () => window.removeEventListener('vault_storage_update', loadData);
  }, []);

  const handleOpenCreate = () => {
    setEditingTemplate(null);
    setFormData({
      template_name: '',
      category: 'Technical',
      primaryColor: '#8B1A3A',
      accentColor: '#D4AF37',
      bgColor: '#FAF5F5',
      textColor: '#1A181B',
      fontHeading: 'Outfit',
      headerText: 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
      subHeaderText: 'SMVITM, BANTAKAL',
      congratsText: 'HEARTY CONGRATULATIONS',
      photoShape: 'circle',
      hasEventPhotoPlaceholder: false,
      eventPhotoX: 400,
      eventPhotoY: 380,
      eventPhotoWidth: 280,
      eventPhotoHeight: 180,
      is_active: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (tmpl) => {
    setEditingTemplate(tmpl);
    setFormData({
      template_name: tmpl.template_name,
      category: tmpl.category,
      primaryColor: tmpl.theme?.primaryColor || '#8B1A3A',
      accentColor: tmpl.theme?.accentColor || '#D4AF37',
      bgColor: tmpl.theme?.bgColor || '#FAF5F5',
      textColor: tmpl.theme?.textColor || '#1A181B',
      fontHeading: tmpl.theme?.fontHeading || 'Outfit',
      headerText: tmpl.layout_config?.headerText || '',
      subHeaderText: tmpl.layout_config?.subHeaderText || '',
      congratsText: tmpl.layout_config?.congratsText || '',
      photoShape: tmpl.layout_config?.photoShape || 'circle',
      hasEventPhotoPlaceholder: Boolean(tmpl.layout_config?.eventPhoto),
      eventPhotoX: tmpl.layout_config?.eventPhoto?.x ?? 400,
      eventPhotoY: tmpl.layout_config?.eventPhoto?.y ?? 380,
      eventPhotoWidth: tmpl.layout_config?.eventPhoto?.width ?? 280,
      eventPhotoHeight: tmpl.layout_config?.eventPhoto?.height ?? 180,
      is_active: tmpl.is_active,
    });
    setIsModalOpen(true);
  };

  const handleToggleStatus = async (templateId) => {
    try {
      await templateService.toggleTemplateStatus(templateId);
      success('Template status toggled.');
      await loadData();
    } catch (err) {
      toastError(err.message || 'Action failed.');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.template_name.trim()) {
      toastError('Template Name is required.');
      return;
    }

    try {
      const layout_config = {
        headerText: formData.headerText,
        subHeaderText: formData.subHeaderText,
        congratsText: formData.congratsText,
        photoShape: formData.photoShape,
        eventPhoto: formData.hasEventPhotoPlaceholder ? {
          x: parseInt(formData.eventPhotoX, 10) || 400,
          y: parseInt(formData.eventPhotoY, 10) || 380,
          width: parseInt(formData.eventPhotoWidth, 10) || 280,
          height: parseInt(formData.eventPhotoHeight, 10) || 180,
        } : null,
      };

      if (editingTemplate) {
        await templateService.updateTemplate(editingTemplate.template_id, {
          template_name: formData.template_name.trim(),
          category: formData.category,
          is_active: formData.is_active,
          theme: {
            primaryColor: formData.primaryColor,
            accentColor: formData.accentColor,
            bgColor: formData.bgColor,
            textColor: formData.textColor,
            fontHeading: formData.fontHeading,
          },
          layout_config,
        });
        success('Template updated successfully!');
      } else {
        await templateService.createTemplate({
          template_name: formData.template_name.trim(),
          category: formData.category,
          is_active: formData.is_active,
          theme: {
            primaryColor: formData.primaryColor,
            accentColor: formData.accentColor,
            bgColor: formData.bgColor,
            textColor: formData.textColor,
            fontHeading: formData.fontHeading,
          },
          layout_config,
        });
        success('New poster template created successfully!');
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      toastError(err.message || 'Operation failed.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm.templateId) return;
    try {
      await templateService.deleteTemplate(deleteConfirm.templateId);
      success(`Template "${deleteConfirm.templateName}" deleted.`);
      setDeleteConfirm({ isOpen: false, templateId: null, templateName: '' });
      await loadData();
    } catch (err) {
      toastError(err.message || 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
            Poster Templates Management
          </h2>
          <p className="text-xs text-slate-500">
            Configure institutional themes, brand accents, and category-tailored victory layouts
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Custom Template</span>
        </button>
      </div>

      {/* Grid of Templates */}
      {loadError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-xs text-rose-800">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-rose-200 font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="p-8 rounded-3xl bg-white border border-slate-200 text-xs text-slate-600 flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-maroon-700" />
          <span>Loading poster templates...</span>
        </div>
      ) : templates.length === 0 ? (
        <div className="p-8 rounded-3xl bg-white border border-slate-200 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800">No Poster Templates Found</p>
          <p className="text-xs text-slate-500">Create a custom poster template to get started.</p>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {templates.map((tmpl) => (
          <div
            key={tmpl.template_id}
            className={`bg-white border rounded-3xl p-6 shadow-card hover:shadow-card-hover transition-all duration-200 flex flex-col justify-between ${
              tmpl.is_active ? 'border-slate-200' : 'border-slate-200 opacity-60 bg-slate-50/50'
            }`}
          >
            <div>
              {/* Visual mini-banner representation */}
              <div
                className="h-28 rounded-2xl mb-4 p-3 flex flex-col justify-between shadow-xs border relative overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${tmpl.theme?.primaryColor || '#8B1A3A'} 0%, #1A181B 100%)`,
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white backdrop-blur-xs">
                    {tmpl.category}
                  </span>
                  <div
                    className="w-3.5 h-3.5 rounded-full border border-white/50"
                    style={{ backgroundColor: tmpl.theme?.accentColor || '#D4AF37' }}
                    title="Accent Gold"
                  />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-white/90 truncate uppercase tracking-wider">
                    {tmpl.layout_config?.congratsText || 'HEARTY CONGRATULATIONS'}
                  </p>
                  <p className="text-[9px] text-white/60 truncate">
                    {tmpl.layout_config?.subHeaderText || 'SMVITM, Bantakal'}
                  </p>
                </div>
              </div>

              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 leading-snug">
                  {tmpl.template_name}
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                    tmpl.is_active
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {tmpl.is_active ? 'Active' : 'Disabled'}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 font-medium flex-wrap">
                <span>Font: {tmpl.theme?.fontHeading || 'Outfit'}</span>
                <span>•</span>
                <span>Shape: {tmpl.layout_config?.photoShape || 'circle'}</span>
                {tmpl.layout_config?.eventPhoto && (
                  <>
                    <span>•</span>
                    <span className="text-amber-800 font-semibold bg-amber-50 px-1.5 py-0.5 rounded text-[10px] border border-amber-200">
                      Event Photo Slot
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Actions Bar */}
            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleToggleStatus(tmpl.template_id)}
                className={`text-xs font-semibold transition ${
                  tmpl.is_active ? 'text-amber-700 hover:text-amber-800' : 'text-emerald-700 hover:text-emerald-800'
                }`}
              >
                {tmpl.is_active ? 'Deactivate' : 'Activate'}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(tmpl)}
                  className="p-1.5 text-slate-500 hover:text-maroon-700 hover:bg-slate-100 rounded-lg transition"
                  title="Edit Template"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDeleteConfirm({
                      isOpen: true,
                      templateId: tmpl.template_id,
                      templateName: tmpl.template_name,
                    })
                  }
                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                  title="Delete Template"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      )}

      {/* Add / Edit Template Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-xl max-h-[90vh] bg-white rounded-3xl shadow-modal border border-slate-200 overflow-hidden flex flex-col animate-scaleUp">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LayoutTemplate className="w-5 h-5 text-maroon-700" />
                <h3 className="text-base font-bold text-slate-900">
                  {editingTemplate ? 'Edit Poster Template' : 'Create New Poster Template'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Template Name <span className="text-redAccent">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.template_name}
                  onChange={(e) => setFormData({ ...formData, template_name: e.target.value })}
                  placeholder="e.g. Technical Excellence Honors"
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Target Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  >
                    {categories.map(c => (
                      <option key={c.category_id} value={c.category_name}>{c.category_name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Heading Typography
                  </label>
                  <select
                    value={formData.fontHeading}
                    onChange={(e) => setFormData({ ...formData, fontHeading: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  >
                    <option value="Outfit">Outfit (Modern)</option>
                    <option value="Inter">Inter (Sans)</option>
                    <option value="Georgia">Georgia (Classic)</option>
                  </select>
                </div>
              </div>

              {/* Color Themes */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Primary Brand Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={formData.primaryColor}
                      onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
                      className="w-8 h-8 rounded border p-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={formData.primaryColor}
                      onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
                      className="flex-1 px-2 py-1 text-xs font-mono border rounded"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Accent Gold / Highlight
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={formData.accentColor}
                      onChange={(e) => setFormData({ ...formData, accentColor: e.target.value })}
                      className="w-8 h-8 rounded border p-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={formData.accentColor}
                      onChange={(e) => setFormData({ ...formData, accentColor: e.target.value })}
                      className="flex-1 px-2 py-1 text-xs font-mono border rounded"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Congratulatory Headline Pill
                </label>
                <input
                  type="text"
                  value={formData.congratsText}
                  onChange={(e) => setFormData({ ...formData, congratsText: e.target.value })}
                  placeholder="e.g. HEARTY CONGRATULATIONS"
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Photo Placeholder Shape
                </label>
                <div className="flex gap-3">
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="photoShape"
                      value="circle"
                      checked={formData.photoShape === 'circle'}
                      onChange={() => setFormData({ ...formData, photoShape: 'circle' })}
                    />
                    <span>Circular Badge</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="photoShape"
                      value="rounded"
                      checked={formData.photoShape === 'rounded'}
                      onChange={() => setFormData({ ...formData, photoShape: 'rounded' })}
                    />
                    <span>Rounded Square</span>
                  </label>
                </div>
              </div>

              {/* Event Photo Placeholder Configuration */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formData.hasEventPhotoPlaceholder}
                    onChange={(e) => setFormData({ ...formData, hasEventPhotoPlaceholder: e.target.checked })}
                    className="w-4 h-4 rounded text-maroon-700 focus:ring-maroon-500"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    Enable Event / Prize Photo Placeholder
                  </span>
                </label>
                <p className="text-[11px] text-slate-500">
                  Defines default template coordinates and size for the prize/event photo layer.
                </p>

                {formData.hasEventPhotoPlaceholder && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        Position X
                      </label>
                      <input
                        type="number"
                        value={formData.eventPhotoX}
                        onChange={(e) => setFormData({ ...formData, eventPhotoX: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        Position Y
                      </label>
                      <input
                        type="number"
                        value={formData.eventPhotoY}
                        onChange={(e) => setFormData({ ...formData, eventPhotoY: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        Width (px)
                      </label>
                      <input
                        type="number"
                        value={formData.eventPhotoWidth}
                        onChange={(e) => setFormData({ ...formData, eventPhotoWidth: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        Height (px)
                      </label>
                      <input
                        type="number"
                        value={formData.eventPhotoHeight}
                        onChange={(e) => setFormData({ ...formData, eventPhotoHeight: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition"
                >
                  {editingTemplate ? 'Update Template' : 'Create Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        title="Delete Poster Template"
        message={`Are you sure you want to permanently delete template "${deleteConfirm.templateName}"? This action cannot be undone.`}
        confirmText="Delete Template"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteConfirm({ isOpen: false, templateId: null, templateName: '' })}
      />
    </div>
  );
};
