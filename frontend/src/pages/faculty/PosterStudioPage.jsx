import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { achievementService } from '../../services/achievementService';
import { templateService } from '../../services/templateService';
import { posterService } from '../../services/posterService';
import { PosterCanvas } from '../../components/posters/PosterCanvas';
import { SharePosterModal } from '../../components/posters/SharePosterModal';
import {
  Sparkles,
  LayoutTemplate,
  Award,
  History,
  Trash2,
  Edit3,
  Calendar,
  Download,
  AlertCircle,
  FolderCheck,
  Share2,
} from 'lucide-react';

export const PosterStudioPage = () => {
  const { user } = useAuth();
  const { success, error: toastError } = useToast();
  const [searchParams] = useSearchParams();

  // Data states
  const [verifiedAchievements, setVerifiedAchievements] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [savedPosters, setSavedPosters] = useState([]);

  // Selected selection
  const [selectedAchievementId, setSelectedAchievementId] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  // Active poster session data
  const [editingPosterId, setEditingPosterId] = useState(null);
  const [canvasInitialData, setCanvasInitialData] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Share modal state
  const [sharePoster, setSharePoster] = useState(null);
  const [isShareOpen, setIsShareOpen] = useState(false);

  // Update canvas state when selected achievement or template changes
  const buildInitialDataFromSelection = (achId, tmplId, achList = verifiedAchievements, tmplList = templates) => {
    const ach = achList.find(a => a.achievement_id === achId);
    const tmpl = tmplList.find(t => t.template_id === tmplId);

    if (!ach || !tmpl) return null;

    const isTeam = ach.type === 'Team';
    const allMembers = isTeam && ach.members && ach.members.length > 0 ? ach.members : [
      {
        user_id: ach.student_id,
        name: ach.student_name,
        usn: ach.student_usn,
        dept: ach.student_dept,
        photo_url: ach.student_photo,
        is_lead: true,
      }
    ];

    const teamNames = allMembers.map(m => m.name).join(', ');
    const teamUsns = allMembers.map(m => m.usn).join(', ');
    const tmplEvent = tmpl.layout_config?.eventPhoto;

    return {
      achievement_id: ach.achievement_id,
      template_id: tmpl.template_id,
      type: ach.type || 'Individual',
      teamName: ach.team_name || '',
      members: allMembers,
      headerText: tmpl.layout_config?.headerText || 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
      subHeaderText: tmpl.layout_config?.subHeaderText || 'SMVITM, BANTAKAL',
      congratsText: tmpl.layout_config?.congratsText || 'HEARTY CONGRATULATIONS',
      studentName: isTeam ? teamNames : ach.student_name,
      studentUsn: isTeam ? teamUsns : ach.student_usn,
      department: ach.student_dept,
      title: ach.title,
      position: ach.position,
      level: ach.level,
      date: ach.achievement_date,
      photoUrl: ach.student_photo,
      // Photo options
      photoSource: isTeam ? (ach.event_photo_url ? 'event' : 'profile') : (ach.event_photo_url ? 'both' : 'profile'),
      eventPhotoUrl: ach.event_photo_url || '',
      eventPhotoX: tmplEvent?.x ?? 400,
      eventPhotoY: tmplEvent?.y ?? 740,
      eventPhotoWidth: tmplEvent?.width ?? 280,
      eventPhotoHeight: tmplEvent?.height ?? 160,
      eventPhotoScale: 1.0,
      primaryColor: tmpl.theme?.primaryColor || '#8B1A3A',
      accentColor: tmpl.theme?.accentColor || '#D4AF37',
      bgColor: tmpl.theme?.bgColor || '#FAF5F5',
      textColor: tmpl.theme?.textColor || '#1A181B',
      fontFamily: tmpl.theme?.fontHeading || 'Outfit',
      photoShape: tmpl.layout_config?.photoShape || 'circle',
      photoX: 400,
      photoY: 390,
      photoScale: 1.0,
    };
  };

  const loadData = async () => {
    try {
      const [verified, tmpls, posters] = await Promise.all([
        achievementService.getAchievements({ status: 'Verified' }),
        templateService.getTemplates(false),
        posterService.getPosters(),
      ]);

      const verifiedList = Array.isArray(verified) ? verified : [];
      const tmplList = Array.isArray(tmpls) ? tmpls : [];
      const posterList = Array.isArray(posters) ? posters : [];

      setVerifiedAchievements(verifiedList);
      setTemplates(tmplList);
      setSavedPosters(posterList);

      const paramAchId = searchParams.get('achievementId');
      const targetAchId = (paramAchId && verifiedList.some(a => String(a.achievement_id) === String(paramAchId)))
        ? paramAchId
        : (selectedAchievementId && verifiedList.some(a => String(a.achievement_id) === String(selectedAchievementId))
          ? selectedAchievementId
          : (verifiedList[0]?.achievement_id || ''));

      const targetTmplId = (selectedTemplateId && tmplList.some(t => String(t.template_id) === String(selectedTemplateId)))
        ? selectedTemplateId
        : (tmplList[0]?.template_id || '');

      setSelectedAchievementId(targetAchId);
      setSelectedTemplateId(targetTmplId);

      if (targetAchId && targetTmplId && !editingPosterId) {
        const init = buildInitialDataFromSelection(targetAchId, targetTmplId, verifiedList, tmplList);
        if (init) setCanvasInitialData(init);
      }
    } catch (err) {
      toastError(err.message || 'Failed to load Poster Studio data.');
    }
  };

  useEffect(() => {
    loadData();
    window.addEventListener('vault_storage_update', loadData);
    return () => window.removeEventListener('vault_storage_update', loadData);
  }, []);

  useEffect(() => {
    if (selectedAchievementId && selectedTemplateId && !editingPosterId) {
      const initData = buildInitialDataFromSelection(selectedAchievementId, selectedTemplateId);
      if (initData) setCanvasInitialData(initData);
    }
  }, [selectedAchievementId, selectedTemplateId, verifiedAchievements, templates]);

  // Handle Save
  const handleSavePoster = async (posterPayload) => {
    setIsSaving(true);
    try {
      const saved = await posterService.savePoster(
        {
          poster_id: editingPosterId,
          achievement_id: selectedAchievementId,
          template_id: selectedTemplateId,
          edit_data: posterPayload.edit_data,
          poster_url: posterPayload.poster_url,
        },
        user
      );

      setEditingPosterId(saved.poster_id);
      success('Poster saved successfully! It can be re-edited any time below.');
      await loadData();
    } catch (err) {
      toastError(err.message || 'Failed to save poster.');
    } finally {
      setIsSaving(false);
    }
  };

  // Re-edit a previously saved poster
  const handleEditSavedPoster = (poster) => {
    setEditingPosterId(poster.poster_id);
    setSelectedAchievementId(poster.achievement_id);
    setSelectedTemplateId(poster.template_id);
    setCanvasInitialData({
      achievement_id: poster.achievement_id,
      template_id: poster.template_id,
      ...poster.edit_data,
    });
    success(`Loaded "${poster.edit_data.studentName}" poster into studio.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Regenerate from base template
  const handleRegenerate = () => {
    const initData = buildInitialDataFromSelection(selectedAchievementId, selectedTemplateId);
    setCanvasInitialData(initData);
    setEditingPosterId(null);
    success('Regenerated canvas with default template layout.');
  };

  // Delete saved poster
  const handleDeletePoster = async (posterId) => {
    try {
      await posterService.deletePoster(posterId);
      if (editingPosterId === posterId) {
        setEditingPosterId(null);
        handleRegenerate();
      }
      success('Poster deleted from vault.');
      await loadData();
    } catch (err) {
      toastError(err.message || 'Failed to delete poster.');
    }
  };

  const selectedAchievement = verifiedAchievements.find(a => a.achievement_id === selectedAchievementId);

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
              Live Poster Studio
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-college-gold text-maroon-950 uppercase">
              Coordinator Studio
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Generate and customize celebration posters for officially VERIFIED student accomplishments
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {editingPosterId && (
            <>
              <span className="px-3 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-xl border border-amber-200">
                Editing Saved Poster ({editingPosterId})
              </span>
              <button
                onClick={() => {
                  setEditingPosterId(null);
                  handleRegenerate();
                }}
                className="text-xs text-slate-600 hover:text-slate-900 underline"
              >
                Start New Poster
              </button>
            </>
          )}

          {/* Share Button — only enabled after a poster is saved */}
          <button
            type="button"
            disabled={!editingPosterId}
            onClick={() => {
              if (!editingPosterId) return;
              const p = savedPosters.find(sp => sp.poster_id === editingPosterId);
              if (p) {
                setSharePoster(p);
                setIsShareOpen(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl shadow-xs transition ${
              editingPosterId
                ? 'bg-maroon-700 hover:bg-maroon-800 text-white cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
            title={editingPosterId ? 'Share this poster' : 'Save the poster first'}
            aria-label={editingPosterId ? 'Share this poster' : 'Save the poster first before sharing'}
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* Selector Toolbar */}
      <div className="p-5 bg-white border border-slate-200 rounded-3xl shadow-card grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Achievement Dropdown */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-maroon-700" />
            <span>Select Verified Achievement <span className="text-redAccent">*</span></span>
          </label>
          {verifiedAchievements.length > 0 ? (
            <select
              value={selectedAchievementId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedAchievementId(val);
                setEditingPosterId(null);
                const init = buildInitialDataFromSelection(val, selectedTemplateId);
                if (init) setCanvasInitialData(init);
              }}
              className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden font-medium"
            >
              {verifiedAchievements.map((ach) => (
                <option key={ach.achievement_id} value={ach.achievement_id}>
                  {ach.type === 'Team' ? `[Team: ${ach.team_name || 'Team'}] ` : ''}
                  {ach.student_name} ({ach.student_usn}) — {ach.title} [{ach.position}]
                </option>
              ))}
            </select>
          ) : (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>No verified achievements yet. Please verify submissions from the queue first.</span>
            </div>
          )}
        </div>

        {/* Template Dropdown */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <LayoutTemplate className="w-4 h-4 text-college-gold" />
            <span>Choose Poster Template Style <span className="text-redAccent">*</span></span>
          </label>
          <select
            value={selectedTemplateId}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedTemplateId(val);
              setEditingPosterId(null);
              const init = buildInitialDataFromSelection(selectedAchievementId, val);
              if (init) setCanvasInitialData(init);
            }}
            className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden font-medium"
          >
            {templates.map((tmpl) => (
              <option key={tmpl.template_id} value={tmpl.template_id}>
                {tmpl.template_name} ({tmpl.category})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Canvas Editor */}
      {canvasInitialData && (
        <PosterCanvas
          key={`${selectedAchievementId}-${selectedTemplateId}-${editingPosterId || 'new'}`}
          initialData={canvasInitialData}
          onSave={handleSavePoster}
          onRegenerate={handleRegenerate}
          isSaving={isSaving}
        />
      )}

      {/* Gallery of Previously Generated Posters */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card">
        <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900 font-display flex items-center gap-2">
              <History className="w-5 h-5 text-maroon-700" />
              <span>Saved Posters Archive ({savedPosters.length})</span>
            </h3>
            <p className="text-xs text-slate-500">
              Previously designed posters stored in the vault. Click any poster to load and re-edit live.
            </p>
          </div>
        </div>

        {savedPosters.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {savedPosters.map((poster) => (
              <div
                key={poster.poster_id}
                className="bg-slate-50 border border-slate-200 hover:border-maroon-300 rounded-2xl p-4 transition-all duration-200 shadow-xs hover:shadow-card flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
                    <span className="font-mono">{poster.poster_id}</span>
                    <span>{new Date(poster.last_edited_at || poster.generated_at).toLocaleDateString()}</span>
                  </div>

                  {/* Thumbnail / Mini Preview */}
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-slate-900 flex items-center justify-center mb-3 border border-slate-200 shadow-inner">
                    {poster.poster_url ? (
                      <img
                        src={poster.poster_url}
                        alt="Poster Thumbnail"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="p-3 text-center text-white/80">
                        <Award className="w-8 h-8 mx-auto text-college-gold mb-1" />
                        <p className="text-xs font-bold">{poster.edit_data?.studentName}</p>
                        <p className="text-[10px] text-white/60">{poster.edit_data?.position}</p>
                      </div>
                    )}
                  </div>

                  <h4 className="text-xs font-bold text-slate-900 line-clamp-1">
                    {poster.edit_data?.studentName}
                  </h4>
                  <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                    {poster.edit_data?.title}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => handleEditSavedPoster(poster)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-semibold rounded-lg shadow-xs transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Live</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSharePoster(poster);
                        setIsShareOpen(true);
                      }}
                      className="p-1.5 text-slate-400 hover:text-maroon-700 hover:bg-maroon-50 rounded-lg transition"
                      title="Share Poster"
                      aria-label={`Share poster for ${poster.edit_data?.studentName || 'student'}`}
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePoster(poster.poster_id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      title="Delete Poster"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-xs">
            No saved posters created yet. Design your first poster above and click "Save Poster".
          </div>
        )}
      </div>

      {/* Share Poster Modal */}
      <SharePosterModal
        poster={sharePoster}
        isOpen={isShareOpen}
        onClose={() => {
          setIsShareOpen(false);
          setSharePoster(null);
        }}
      />
    </div>
  );
};
