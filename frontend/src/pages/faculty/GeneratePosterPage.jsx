import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { achievementService } from '../../services/achievementService';
import { templateService } from '../../services/templateService';
import { posterService } from '../../services/posterService';
import { userService } from '../../services/userService';
import { PosterCanvas } from '../../components/posters/PosterCanvas';
import { SharePosterModal } from '../../components/posters/SharePosterModal';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  matchesDepartmentFilter,
  buildDepartmentOptions,
  sanitizeDemoDisplayText,
} from '../../utils/authSessionHelpers';
import {
  buildHydratedPosterData,
  isSeededPlaceholderPoster,
  renderPosterDataUrl,
} from '../../utils/posterRenderer';
import {
  Sparkles,
  Award,
  Search,
  Filter,
  X,
  ArrowLeft,
  Share2,
  Download,
  Edit3,
  Calendar,
  Users,
  User,
  Image as ImageIcon,
  CheckCircle,
  Clock,
  Layers,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';

const DEPARTMENTS = ['All', 'CSE', 'ISE', 'ECE', 'ME', 'CV', 'AIML'];
const CATEGORIES = ['All', 'Technical', 'Sports', 'Cultural', 'Academic', 'Other'];
const LEVELS = ['All', 'College', 'State', 'National', 'International'];
const TYPES = ['All', 'Individual', 'Team'];
const ITEMS_PER_PAGE = 8;

export const GeneratePosterPage = () => {
  const { user } = useAuth();
  const { success, warning, error: toastError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  // Mode: 'list' or 'editor'
  const [mode, setMode] = useState('list');
  const [activeTab, setActiveTab] = useState('ready'); // 'ready' | 'generated'

  // Data states
  const [verifiedAchievements, setVerifiedAchievements] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [savedPosters, setSavedPosters] = useState([]);
  const [rawDepartments, setRawDepartments] = useState([]);
  const [departmentOptions, setDepartmentOptions] = useState(DEPARTMENTS);
  const [categoryOptions, setCategoryOptions] = useState(CATEGORIES);
  const [renderedPreviewUrls, setRenderedPreviewUrls] = useState({});

  // Editor states
  const [selectedAchievementId, setSelectedAchievementId] = useState('');
  const [linkedAchievementIds, setLinkedAchievementIds] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [editingPosterId, setEditingPosterId] = useState(null);
  const [canvasInitialData, setCanvasInitialData] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Share Modal state
  const [sharePoster, setSharePoster] = useState(null);
  const [isShareOpen, setIsShareOpen] = useState(false);

  // Filters state
  const [searchKeyword, setSearchKeyword] = useState('');
  const [studentNameFilter, setStudentNameFilter] = useState('');
  const [usnFilter, setUsnFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [catFilter, setCatFilter] = useState('All');
  const [lvlFilter, setLvlFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'title' | 'student'

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);

  // Load data
  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [verified, tmpls, posters, depts, cats] = await Promise.all([
        achievementService.getAchievements({ status: 'Verified' }),
        templateService.getTemplates(false).catch(() => []),
        posterService.getPosters(),
        userService.getDepartments().catch(() => []),
        userService.getCategories().catch(() => []),
      ]);
      const verifiedList = Array.isArray(verified) ? verified : [];
      const deptList = Array.isArray(depts) ? depts : [];
      setVerifiedAchievements(verifiedList);
      setTemplates(Array.isArray(tmpls) ? tmpls : []);
      setSavedPosters(Array.isArray(posters) ? posters : []);
      setRawDepartments(deptList);
      const mergedDepts = buildDepartmentOptions(deptList, verifiedList);
      if (mergedDepts.length > 0) {
        setDepartmentOptions(['All', ...mergedDepts.map(d => d.dept_name)]);
      }
      if (Array.isArray(cats) && cats.length > 0) {
        setCategoryOptions(['All', ...cats.map(c => c.category_name)]);
      }
    } catch (err) {
      const message = err?.message || 'Unable to load verified achievements or posters.';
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

  // Handle URL query param: ?achievementId=...
  useEffect(() => {
    const achParam = searchParams.get('achievementId');
    if (achParam && verifiedAchievements.length > 0) {
      const match = verifiedAchievements.find(a => Number(a.achievement_id) === Number(achParam));
      if (match) {
        handleStartGenerate(match);
      }
    }
  }, [searchParams, verifiedAchievements]);

  // Reset page when tab or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    activeTab,
    searchKeyword,
    studentNameFilter,
    usnFilter,
    deptFilter,
    catFilter,
    lvlFilter,
    typeFilter,
    dateFrom,
    dateTo,
    sortBy,
  ]);

  // Build canvas initial data
  const buildInitialDataFromSelection = (
    achId,
    tmplId,
    achList = verifiedAchievements,
    tmplList = templates,
    extraAchIds = []
  ) => {
    const ach = achList.find(a => Number(a.achievement_id) === Number(achId));
    const tmpl = tmplList.find(t => Number(t.template_id) === Number(tmplId)) || tmplList[0] || null;
    if (!ach) return null;

    const linkedIds = Array.from(new Set([achId, ...extraAchIds].filter(Boolean).map(Number)));
    const linkedAchs = linkedIds
      .map(id => achList.find(a => Number(a.achievement_id) === id))
      .filter(Boolean);

    return buildHydratedPosterData(null, ach, tmpl, linkedAchs);
  };

  // Group achievements into Ready vs Generated
  const { readyList, generatedList } = useMemo(() => {
    const posterAchIds = new Set();
    savedPosters.forEach((p) => {
      if (p.achievement_id != null && p.achievement_id !== '') {
        posterAchIds.add(Number(p.achievement_id));
      }
      if (Array.isArray(p.achievement_ids)) {
        p.achievement_ids.forEach((id) => {
          if (id != null && id !== '') posterAchIds.add(Number(id));
        });
      }
    });

    // Ready = verified achievements without a saved poster
    const ready = verifiedAchievements.filter(a => !posterAchIds.has(Number(a.achievement_id)));

    // Generated = paired (poster + primary & linked verified achievements + hydrated preview data)
    const generated = [];
    savedPosters.forEach(poster => {
      const linkedIds = Array.from(
        new Set(
          [poster.achievement_id, ...(Array.isArray(poster.achievement_ids) ? poster.achievement_ids : [])]
            .filter(id => id != null && id !== '')
            .map(Number)
        )
      );
      const linkedAchievements = linkedIds
        .map(id => verifiedAchievements.find(a => Number(a.achievement_id) === id))
        .filter(Boolean);
      const ach = linkedAchievements[0] || verifiedAchievements.find(a => Number(a.achievement_id) === Number(poster.achievement_id));
      if (ach) {
        const tmpl = templates.find(t => Number(t.template_id) === Number(poster.template_id)) || templates[0] || null;
        const hydratedData = buildHydratedPosterData(poster, ach, tmpl, linkedAchievements);
        generated.push({ poster, achievement: ach, linkedAchievements, hydratedData });
      }
    });

    return { readyList: ready, generatedList: generated };
  }, [verifiedAchievements, savedPosters, templates]);

  // Render full Canvas preview URLs for seeded placeholder posters whose stored PNG lacks details
  useEffect(() => {
    let cancelled = false;
    const targets = generatedList.filter(
      ({ poster }) => isSeededPlaceholderPoster(poster) && !renderedPreviewUrls[poster.poster_id]
    );
    if (targets.length === 0) return;

    Promise.all(
      targets.map(async ({ poster, hydratedData }) => {
        const url = await renderPosterDataUrl(hydratedData);
        return { posterId: poster.poster_id, url };
      })
    ).then((results) => {
      if (cancelled) return;
      const updates = {};
      for (const r of results) {
        if (r.url) updates[r.posterId] = r.url;
      }
      if (Object.keys(updates).length > 0) {
        setRenderedPreviewUrls((prev) => ({ ...prev, ...updates }));
      }
    }).catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [generatedList, renderedPreviewUrls]);

  // Filter helper
  const filterRecord = (ach, posterMeta = null) => {
    if (!ach) return false;
    // 1. Keyword
    if (searchKeyword.trim()) {
      const kw = searchKeyword.toLowerCase().trim();
      const inTitle = ach.title?.toLowerCase().includes(kw);
      const inPosterTitle = posterMeta?.hydratedTitle?.toLowerCase().includes(kw) ||
        posterMeta?.posterTitle?.toLowerCase().includes(kw);
      const inCat = ach.category?.toLowerCase().includes(kw);
      const inDept = ach.student_dept?.toLowerCase().includes(kw);
      const inTeamName = ach.team_name?.toLowerCase().includes(kw);
      const inStudent = ach.student_name?.toLowerCase().includes(kw);
      const inUsn = ach.student_usn?.toLowerCase().includes(kw);
      const inPos = ach.position?.toLowerCase().includes(kw);
      const inLvl = ach.level?.toLowerCase().includes(kw);
      const inMembers = ach.members?.some(m =>
        m.name?.toLowerCase().includes(kw) ||
        (m.usn || m.usn_or_emp_id || '').toLowerCase().includes(kw)
      );
      if (!inTitle && !inPosterTitle && !inCat && !inDept && !inTeamName && !inStudent && !inUsn && !inPos && !inLvl && !inMembers) {
        return false;
      }
    }

    // 2. Student Name
    if (studentNameFilter.trim()) {
      const q = studentNameFilter.toLowerCase().trim();
      const matchOwner = ach.student_name?.toLowerCase().includes(q);
      const matchTeam = ach.team_name?.toLowerCase().includes(q);
      const matchMember = ach.members?.some(m => m.name?.toLowerCase().includes(q));
      if (!matchOwner && !matchTeam && !matchMember) return false;
    }

    // 3. USN
    if (usnFilter.trim()) {
      const q = usnFilter.toLowerCase().trim();
      const matchOwner = ach.student_usn?.toLowerCase().includes(q);
      const matchMember = ach.members?.some(m =>
        String(m.usn || m.usn_or_emp_id || '').toLowerCase().includes(q)
      );
      if (!matchOwner && !matchMember) return false;
    }

    // 4. Department
    if (!matchesDepartmentFilter(ach, deptFilter, rawDepartments)) return false;

    // 5. Category
    if (catFilter !== 'All' && String(ach.category || '').toLowerCase() !== String(catFilter).toLowerCase()) return false;

    // 6. Level
    if (lvlFilter !== 'All' && String(ach.level || '').toLowerCase() !== String(lvlFilter).toLowerCase()) return false;

    // 7. Type
    if (typeFilter !== 'All') {
      const achType = ach.type || (ach.team_id || (Array.isArray(ach.members) && ach.members.length > 1) ? 'Team' : 'Individual');
      if (String(achType).toLowerCase() !== String(typeFilter).toLowerCase()) return false;
    }

    // 8. Date Range
    if (dateFrom) {
      const achDate = new Date(ach.achievement_date || ach.verified_at || '1970-01-01');
      const from = new Date(dateFrom);
      if (achDate < from) return false;
    }
    if (dateTo) {
      const achDate = new Date(ach.achievement_date || ach.verified_at || '1970-01-01');
      const to = new Date(dateTo);
      to.setHours(23, 59, 59);
      if (achDate > to) return false;
    }

    return true;
  };

  // Sort helper
  const sortComparator = (a, b) => {
    if (sortBy === 'newest') {
      const dA = new Date(a.verified_at || a.updated_at || a.achievement_date || 0);
      const dB = new Date(b.verified_at || b.updated_at || b.achievement_date || 0);
      return dB - dA;
    }
    if (sortBy === 'oldest') {
      const dA = new Date(a.verified_at || a.updated_at || a.achievement_date || 0);
      const dB = new Date(b.verified_at || b.updated_at || b.achievement_date || 0);
      return dA - dB;
    }
    if (sortBy === 'title') {
      return (a.title || '').localeCompare(b.title || '');
    }
    if (sortBy === 'student') {
      const nameA = a.type === 'Team' ? (a.team_name || a.student_name) : a.student_name;
      const nameB = b.type === 'Team' ? (b.team_name || b.student_name) : b.student_name;
      return (nameA || '').localeCompare(nameB || '');
    }
    return 0;
  };

  // Filtered lists
  const filteredReady = useMemo(() => {
    return readyList.filter(filterRecord).sort(sortComparator);
  }, [readyList, searchKeyword, studentNameFilter, usnFilter, deptFilter, rawDepartments, catFilter, lvlFilter, typeFilter, dateFrom, dateTo, sortBy]);

  const filteredGenerated = useMemo(() => {
    return generatedList
      .filter(item => {
        const candidates = item.linkedAchievements && item.linkedAchievements.length > 0
          ? item.linkedAchievements
          : [item.achievement];
        const posterMeta = {
          hydratedTitle: item.hydratedData?.title || '',
          posterTitle: item.poster?.edit_data?.title || '',
        };
        return candidates.some(cand => filterRecord(cand, posterMeta));
      })
      .sort((itemA, itemB) => {
        if (sortBy === 'newest') {
          const dA = new Date(itemA.poster.updated_at || itemA.poster.created_at || 0);
          const dB = new Date(itemB.poster.updated_at || itemB.poster.created_at || 0);
          return dB - dA;
        }
        return sortComparator(itemA.achievement, itemB.achievement);
      });
  }, [generatedList, searchKeyword, studentNameFilter, usnFilter, deptFilter, rawDepartments, catFilter, lvlFilter, typeFilter, dateFrom, dateTo, sortBy]);

  // Paginated data
  const currentItems = activeTab === 'ready' ? filteredReady : filteredGenerated;
  const totalPages = Math.max(1, Math.ceil(currentItems.length / ITEMS_PER_PAGE));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return currentItems.slice(start, start + ITEMS_PER_PAGE);
  }, [currentItems, currentPage]);

  // Active filters count
  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (searchKeyword.trim()) c++;
    if (studentNameFilter.trim()) c++;
    if (usnFilter.trim()) c++;
    if (deptFilter !== 'All') c++;
    if (catFilter !== 'All') c++;
    if (lvlFilter !== 'All') c++;
    if (typeFilter !== 'All') c++;
    if (dateFrom) c++;
    if (dateTo) c++;
    return c;
  }, [searchKeyword, studentNameFilter, usnFilter, deptFilter, catFilter, lvlFilter, typeFilter, dateFrom, dateTo]);

  const handleClearFilters = () => {
    setSearchKeyword('');
    setStudentNameFilter('');
    setUsnFilter('');
    setDeptFilter('All');
    setCatFilter('All');
    setLvlFilter('All');
    setTypeFilter('All');
    setDateFrom('');
    setDateTo('');
    setSortBy('newest');
  };

  // ── Actions ──

  // Start new poster from Ready achievement
  const handleStartGenerate = (ach) => {
    const targetTmplId = templates[0]?.template_id || '';
    setSelectedAchievementId(ach.achievement_id);
    setLinkedAchievementIds([ach.achievement_id]);
    setSelectedTemplateId(targetTmplId);
    setEditingPosterId(null);

    const init = buildInitialDataFromSelection(ach.achievement_id, targetTmplId, verifiedAchievements, templates);
    if (init) {
      setCanvasInitialData(init);
    }
    setMode('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Edit existing poster from Generated list
  const handleEditSavedPoster = (poster, ach, linkedAchs = []) => {
    setSelectedAchievementId(poster.achievement_id);
    const existingLinks = Array.isArray(poster.achievement_ids) && poster.achievement_ids.length > 0
      ? poster.achievement_ids
      : (poster.achievement_id ? [poster.achievement_id] : []);
    setLinkedAchievementIds(existingLinks);
    setSelectedTemplateId(poster.template_id);
    setEditingPosterId(poster.poster_id);

    const tmpl = templates.find(t => Number(t.template_id) === Number(poster.template_id)) || templates[0] || null;
    const hydrated = buildHydratedPosterData(poster, ach, tmpl, linkedAchs);
    setCanvasInitialData(hydrated);
    setMode('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Download directly from Generated list (always renders hydrated poster details if stored asset is a blank seeded PNG)
  const handleDirectDownload = async (poster, hydratedData = null) => {
    let downloadUrl = renderedPreviewUrls[poster?.poster_id] || null;
    if (!downloadUrl && (isSeededPlaceholderPoster(poster) || !poster?.poster_url)) {
      downloadUrl = await renderPosterDataUrl(hydratedData || buildHydratedPosterData(poster));
    }
    if (!downloadUrl && !isSeededPlaceholderPoster(poster)) {
      downloadUrl = poster?.poster_url || null;
    }
    if (!downloadUrl) {
      warning('Poster image not found for download.');
      return;
    }
    const cleanName = sanitizeDemoDisplayText(hydratedData?.studentName || poster?.edit_data?.studentName || 'Poster');
    const safeName = cleanName.replace(/[^a-zA-Z0-9]/g, '_');
    const link = document.createElement('a');
    link.download = `SMVITM_Poster_${safeName}.png`;
    link.href = downloadUrl;
    link.click();
    success('Poster PNG downloaded.');
  };

  // Open Share modal with hydrated details & rendered preview
  const handleOpenShare = async (poster, hydratedData = null) => {
    let resolvedUrl = renderedPreviewUrls[poster?.poster_id] || null;
    if (!resolvedUrl && isSeededPlaceholderPoster(poster) && hydratedData) {
      resolvedUrl = await renderPosterDataUrl(hydratedData);
    }
    setSharePoster({
      ...poster,
      edit_data: hydratedData || poster.edit_data,
      poster_url: resolvedUrl || poster.poster_url,
    });
    setIsShareOpen(true);
  };

  // Save handler in editor
  const handleSavePoster = async (posterPayload) => {
    setIsSaving(true);
    try {
      const normalizedLinked = Array.from(
        new Set([selectedAchievementId, ...linkedAchievementIds].filter(Boolean).map(Number))
      );
      const existingSaved = editingPosterId
        ? savedPosters.find(sp => Number(sp.poster_id) === Number(editingPosterId))
        : null;
      const saved = await posterService.savePoster(
        {
          poster_id: editingPosterId,
          achievement_id: selectedAchievementId,
          achievement_ids: normalizedLinked,
          template_id: selectedTemplateId,
          edit_data: posterPayload.edit_data,
          poster_file_id: existingSaved?.poster_file_id || null,
          poster_url: posterPayload.poster_url,
        },
        user
      );

      setEditingPosterId(saved.poster_id);
      if (posterPayload.poster_url && saved?.poster_id) {
        setRenderedPreviewUrls(prev => ({ ...prev, [saved.poster_id]: posterPayload.poster_url }));
      }
      success('Poster saved successfully! It is now recorded under Generated posters.');
      await loadData();
    } catch (err) {
      toastError(err.message || 'Failed to save poster.');
    } finally {
      setIsSaving(false);
    }
  };

  // Template switch in editor
  const handleTemplateChangeInEditor = (tmplId) => {
    setSelectedTemplateId(tmplId);
    const init = buildInitialDataFromSelection(selectedAchievementId, tmplId, verifiedAchievements, templates, linkedAchievementIds);
    if (init) {
      setCanvasInitialData(init);
    }
    success('Applied new template style.');
  };

  // Regenerate canvas with default layout
  const handleRegenerate = () => {
    const initData = buildInitialDataFromSelection(selectedAchievementId, selectedTemplateId, verifiedAchievements, templates, linkedAchievementIds);
    setCanvasInitialData(initData);
    setEditingPosterId(null);
    success('Regenerated canvas with default template layout.');
  };

  // Selected achievement for current editor session
  const currentEditorAchievement = verifiedAchievements.find(a => Number(a.achievement_id) === Number(selectedAchievementId));

  const handleTogglePublish = async (poster) => {
    if (!poster?.poster_id) return;
    try {
      const nextState = !poster.is_published;
      await posterService.publishPoster(poster.poster_id, nextState);
      success(nextState ? 'Poster published for authorized student & department viewing.' : 'Poster unpublished (draft mode).');
      await loadData();
    } catch (err) {
      toastError(err.message || 'Unable to update poster publish status.');
    }
  };

  // ═══════════════════════════════════════════════════════════════
  // RENDER: EDITOR MODE
  // ═══════════════════════════════════════════════════════════════
  if (mode === 'editor') {
    const activeSavedPoster = editingPosterId != null && editingPosterId !== ''
      ? savedPosters.find(sp => Number(sp.poster_id) === Number(editingPosterId))
      : null;

    return (
      <div className="space-y-6 animate-fadeIn pb-12">
        {/* Editor Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setMode('list');
                loadData();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to list</span>
            </button>
            <div className="h-6 w-px bg-slate-200 hidden sm:block" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 truncate max-w-md">
                  {currentEditorAchievement?.title || 'Poster Editor'}
                </h3>
                {editingPosterId ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    Saved Poster
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    New Poster
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {currentEditorAchievement?.type === 'Team'
                  ? `Team: ${currentEditorAchievement.team_name || 'Team'} (${currentEditorAchievement.members?.length || 0} members)`
                  : `${currentEditorAchievement?.student_name} (${currentEditorAchievement?.student_usn})`} • {currentEditorAchievement?.student_dept}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Template Selector */}
            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-600">Template:</span>
              <select
                value={selectedTemplateId}
                onChange={(e) => handleTemplateChangeInEditor(e.target.value)}
                className="text-xs bg-transparent font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
              >
                {templates.map(t => (
                  <option key={t.template_id} value={t.template_id}>
                    {t.template_name} ({t.category})
                  </option>
                ))}
              </select>
            </div>

            {/* Publish Toggle (disabled until saved) */}
            {activeSavedPoster && (
              <button
                type="button"
                onClick={() => handleTogglePublish(activeSavedPoster)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border transition ${
                  activeSavedPoster.is_published
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>{activeSavedPoster.is_published ? 'Published' : 'Draft — Click to Publish'}</span>
              </button>
            )}

            {/* Share Button (disabled until saved) */}
            <button
              type="button"
              disabled={!editingPosterId}
              onClick={() => {
                if (!editingPosterId) return;
                const p = savedPosters.find(sp => Number(sp.poster_id) === Number(editingPosterId));
                if (p) {
                  setSharePoster(p);
                  setIsShareOpen(true);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl transition ${
                editingPosterId
                  ? 'bg-maroon-700 hover:bg-maroon-800 text-white cursor-pointer shadow-xs'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
              }`}
              title={editingPosterId ? 'Share poster' : 'Save the poster first to enable sharing'}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          </div>
        </div>

        {/* Multi-Achievement Poster Linker */}
        {verifiedAchievements.length > 1 && (
          <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-maroon-700" />
                <span>Linked Verified Achievements ({linkedAchievementIds.length} selected)</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Link multiple verified milestones to feature them on a unified celebration poster.
              </span>
            </div>
            <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto pt-1">
              {verifiedAchievements.map((ach) => {
                const isPrimary = Number(ach.achievement_id) === Number(selectedAchievementId);
                const isSelected = isPrimary || linkedAchievementIds.some((id) => Number(id) === Number(ach.achievement_id));
                return (
                  <button
                    key={ach.achievement_id}
                    type="button"
                    disabled={isPrimary}
                    onClick={() => {
                      setLinkedAchievementIds((prev) =>
                        isSelected
                          ? prev.filter((id) => Number(id) !== Number(ach.achievement_id))
                          : [...prev, ach.achievement_id]
                      );
                    }}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-maroon-50 text-maroon-800 border-maroon-300'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-maroon-200'
                    } ${isPrimary ? 'opacity-90 cursor-default' : 'cursor-pointer'}`}
                  >
                    <span>{ach.student_name || 'Student'}</span>
                    <span className="text-slate-400">•</span>
                    <span className="truncate max-w-[180px]">{ach.title}</span>
                    {isPrimary && (
                      <span className="text-[9px] font-black uppercase bg-maroon-700 text-white px-1.5 py-0.2 rounded">
                        Primary
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Live Canvas & Controls */}
        {canvasInitialData && (
          <PosterCanvas
            initialData={canvasInitialData}
            onSave={handleSavePoster}
            onRegenerate={handleRegenerate}
            isSaving={isSaving}
          />
        )}

        {/* Share Modal */}
        {isShareOpen && sharePoster && (
          <SharePosterModal
            poster={sharePoster}
            isOpen={isShareOpen}
            onClose={() => setIsShareOpen(false)}
          />
        )}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════
  // RENDER: LIST MODE (Ready to generate / Generated)
  // ═══════════════════════════════════════════════════════════════
  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
              Generate Poster
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-maroon-700 text-white">
              Coordinator
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Create, customize and celebrate verified student achievements with official SMVITM posters
          </p>
        </div>
      </div>

      {/* Tabs */}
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

      {loading && (
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-maroon-700" />
          <span>Loading verified achievements and posters...</span>
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('ready')}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold border-b-2 transition ${
            activeTab === 'ready'
              ? 'border-maroon-700 text-maroon-700 bg-maroon-50/50 rounded-t-xl'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Ready to generate</span>
          <span className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full ${
            activeTab === 'ready' ? 'bg-maroon-700 text-white' : 'bg-slate-200 text-slate-700'
          }`}>
            {activeFiltersCount > 0 ? `${filteredReady.length}/${readyList.length}` : readyList.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('generated')}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold border-b-2 transition ${
            activeTab === 'generated'
              ? 'border-maroon-700 text-maroon-700 bg-maroon-50/50 rounded-t-xl'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <CheckCircle className="w-4 h-4" />
          <span>Generated</span>
          <span className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full ${
            activeTab === 'generated' ? 'bg-maroon-700 text-white' : 'bg-slate-200 text-slate-700'
          }`}>
            {activeFiltersCount > 0 ? `${filteredGenerated.length}/${generatedList.length}` : generatedList.length}
          </span>
        </button>
      </div>

      {/* Search & Filters Panel */}
      <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-card space-y-3">
        {/* Row 1: Keyword, Student Name, USN */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="Search keyword / title / event..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            />
          </div>

          <div>
            <input
              type="text"
              value={studentNameFilter}
              onChange={(e) => setStudentNameFilter(e.target.value)}
              placeholder="Filter by Student Name..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            />
          </div>

          <div>
            <input
              type="text"
              value={usnFilter}
              onChange={(e) => setUsnFilter(e.target.value)}
              placeholder="Filter by USN..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            />
          </div>
        </div>

        {/* Row 2: Department, Category, Level, Type, Sort */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Department
            </label>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden font-medium"
            >
              {departmentOptions.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Category
            </label>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden font-medium"
            >
              {categoryOptions.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Level
            </label>
            <select
              value={lvlFilter}
              onChange={(e) => setLvlFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden font-medium"
            >
              {LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Type
            </label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden font-medium"
            >
              {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Sort By
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden font-medium"
            >
              <option value="newest">Newest Verified</option>
              <option value="oldest">Oldest Verified</option>
              <option value="title">Title (A-Z)</option>
              <option value="student">Student Name (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Active Filters bar */}
        {activeFiltersCount > 0 && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-500">Active filters:</span>
              {searchKeyword && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded-lg">
                  Keyword: {searchKeyword}
                  <button onClick={() => setSearchKeyword('')}><X className="w-3 h-3" /></button>
                </span>
              )}
              {studentNameFilter && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded-lg">
                  Name: {studentNameFilter}
                  <button onClick={() => setStudentNameFilter('')}><X className="w-3 h-3" /></button>
                </span>
              )}
              {usnFilter && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded-lg">
                  USN: {usnFilter}
                  <button onClick={() => setUsnFilter('')}><X className="w-3 h-3" /></button>
                </span>
              )}
              {deptFilter !== 'All' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded-lg">
                  Dept: {deptFilter}
                  <button onClick={() => setDeptFilter('All')}><X className="w-3 h-3" /></button>
                </span>
              )}
              {catFilter !== 'All' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded-lg">
                  Category: {catFilter}
                  <button onClick={() => setCatFilter('All')}><X className="w-3 h-3" /></button>
                </span>
              )}
              {lvlFilter !== 'All' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded-lg">
                  Level: {lvlFilter}
                  <button onClick={() => setLvlFilter('All')}><X className="w-3 h-3" /></button>
                </span>
              )}
              {typeFilter !== 'All' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded-lg">
                  Type: {typeFilter}
                  <button onClick={() => setTypeFilter('All')}><X className="w-3 h-3" /></button>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs font-bold text-maroon-700 hover:text-maroon-800 underline"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* Main List Area */}
      {paginatedItems.length === 0 ? (
        <div className="p-12 text-center bg-white border border-slate-200 rounded-3xl shadow-xs space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
            {activeTab === 'ready' ? <Sparkles className="w-6 h-6" /> : <CheckCircle className="w-6 h-6" />}
          </div>
          <h3 className="text-base font-bold text-slate-800">
            {activeTab === 'ready' ? 'No records ready for poster generation' : 'No generated posters found'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {activeTab === 'ready'
              ? 'All verified achievements already have posters generated, or no records match your active filters.'
              : 'You have not generated any posters matching your filter criteria yet.'}
          </p>
          {activeFiltersCount > 0 && (
            <button
              onClick={handleClearFilters}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-maroon-700 hover:bg-maroon-800 rounded-xl transition"
            >
              Clear all filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="text-xs font-bold text-slate-500 px-1">
            Showing {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, currentItems.length)} of {currentItems.length} records
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            {activeTab === 'ready' ? (
              // ── Ready Cards ──
              paginatedItems.map((ach) => {
                const isTeam = ach.type === 'Team';
                const members = ach.members || [];
                const additionalPics = ach.additional_picture_urls || [];

                return (
                  <div
                    key={ach.achievement_id}
                    className="p-4 sm:p-5 bg-white border border-slate-200 hover:border-slate-300 rounded-2xl shadow-card transition flex flex-col md:flex-row md:items-center justify-between gap-4 group"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      {/* Avatar / Team Stack */}
                      <div className="shrink-0 pt-0.5">
                        {isTeam ? (
                          <div className="flex -space-x-3 overflow-hidden p-1">
                            {members.slice(0, 3).map((m, idx) => (
                              <UserAvatar
                                key={m.user_id || idx}
                                src={m.photo_url || ach.student_photo}
                                name={m.name || ach.student_name}
                                className="inline-block h-10 w-10 rounded-full ring-2 ring-white shadow-2xs"
                              />
                            ))}
                            {members.length > 3 && (
                              <span className="inline-flex items-center justify-center h-10 w-10 rounded-full ring-2 ring-white bg-slate-200 text-slate-700 text-xs font-bold">
                                +{members.length - 3}
                              </span>
                            )}
                          </div>
                        ) : (
                          <UserAvatar
                            src={ach.student_photo}
                            name={ach.student_name}
                            className="w-12 h-12 rounded-full border border-slate-200 shadow-2xs"
                          />
                        )}
                      </div>

                      {/* Record Details */}
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-slate-900 group-hover:text-maroon-700 transition">
                            {ach.title}
                          </h4>
                          {isTeam ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-full text-[10px] font-bold">
                              <Users className="w-3 h-3" />
                              Team ({members.length} members)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-[10px] font-bold">
                              <User className="w-3 h-3" />
                              Individual
                            </span>
                          )}
                          {additionalPics.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-[10px] font-bold">
                              <ImageIcon className="w-3 h-3" />
                              {additionalPics.length} photo{additionalPics.length === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-700 font-medium">
                          {isTeam ? (
                            <>
                              <span className="font-bold text-slate-900">{ach.team_name || 'Team'}</span>
                              <span className="text-slate-400"> • </span>
                              <span className="text-slate-600">Lead: {ach.student_name}</span>
                              <span className="text-slate-400"> • </span>
                              <span className="text-slate-500">{members.map(m => m.name).join(', ')}</span>
                            </>
                          ) : (
                            <>
                              <span className="font-bold text-slate-900">{ach.student_name}</span>
                              <span className="text-slate-400"> ({ach.student_usn})</span>
                            </>
                          )}
                        </p>

                        <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap pt-0.5">
                          <span className="font-semibold text-slate-700">{ach.student_dept}</span>
                          <span>•</span>
                          <span>{ach.category}</span>
                          <span>•</span>
                          <span className="font-medium text-maroon-700">{ach.position} ({ach.level})</span>
                          <span>•</span>
                          <span>Date: {ach.achievement_date}</span>
                        </div>
                      </div>
                    </div>

                    {/* Action */}
                    <div className="shrink-0 flex items-center justify-end pt-2 md:pt-0">
                      <button
                        type="button"
                        onClick={() => handleStartGenerate(ach)}
                        className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-xs transition"
                      >
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        <span>Generate Poster</span>
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              // ── Generated Cards ──
              paginatedItems.map(({ poster, achievement: ach, linkedAchievements = [], hydratedData }) => {
                const isTeam = ach.type === 'Team';
                const members = ach.members || [];
                const linkedCount = linkedAchievements.length;
                const displayPosterUrl = renderedPreviewUrls[poster.poster_id] || (!isSeededPlaceholderPoster(poster) ? poster.poster_url : null);
                const cardTitle = hydratedData?.title || ach.title;
                const cardStudents = hydratedData?.studentName || (isTeam ? members.map(m => m.name).join(', ') : ach.student_name);

                return (
                  <div
                    key={poster.poster_id}
                    className="p-4 sm:p-5 bg-white border border-slate-200 hover:border-slate-300 rounded-2xl shadow-card transition flex flex-col md:flex-row md:items-center justify-between gap-4 group"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      {/* Poster Thumbnail */}
                      <div className="shrink-0 w-16 h-20 rounded-xl overflow-hidden border-2 border-slate-200 bg-slate-100 shadow-2xs group-hover:scale-105 transition-transform">
                        {displayPosterUrl ? (
                          <img
                            src={displayPosterUrl}
                            alt={`Poster for ${cardTitle}`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400 font-bold">
                            Rendering...
                          </div>
                        )}
                      </div>

                      {/* Details */}
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-slate-900 group-hover:text-maroon-700 transition">
                            {cardTitle}
                          </h4>
                          {isTeam ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-full text-[10px] font-bold">
                              <Users className="w-3 h-3" />
                              Team ({members.length})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-[10px] font-bold">
                              <User className="w-3 h-3" />
                              Individual
                            </span>
                          )}
                          {linkedCount > 1 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold">
                              {linkedCount} linked verified records
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400 font-mono">
                            ID: {poster.poster_id}
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 font-medium">
                          {isTeam ? (
                            <>
                              <span className="font-bold text-slate-900">{ach.team_name || 'Team'}</span>
                              <span className="text-slate-400"> • </span>
                              <span className="text-slate-500">{cardStudents}</span>
                            </>
                          ) : (
                            <>
                              <span className="font-bold text-slate-900">{cardStudents}</span>
                              <span className="text-slate-400"> ({hydratedData?.studentUsn || ach.student_usn})</span>
                            </>
                          )}
                        </p>

                        <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap pt-0.5">
                          <span className="font-semibold text-slate-700">{hydratedData?.department || ach.student_dept}</span>
                          <span>•</span>
                          <span>{ach.category}</span>
                          <span>•</span>
                          <span className="font-medium text-maroon-700">{hydratedData?.position || ach.position} ({hydratedData?.level || ach.level})</span>
                          <span>•</span>
                          <span className="text-slate-400">
                            Generated: {new Date(poster.updated_at || poster.created_at || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action buttons: Edit, Download, Share */}
                    <div className="shrink-0 flex items-center gap-2 pt-2 md:pt-0">
                      <button
                        type="button"
                        onClick={() => handleEditSavedPoster(poster, ach, linkedAchievements)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
                        title="Edit poster"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDirectDownload(poster, hydratedData)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition"
                        title="Download poster PNG"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Download</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenShare(poster, hydratedData)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-xs transition"
                        title="Share poster on social platforms or email"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                  <button
                    key={p}
                    onClick={() => setCurrentPage(p)}
                    className={`w-8 h-8 rounded-xl text-xs font-bold transition ${
                      currentPage === p
                        ? 'bg-maroon-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Share Modal */}
      {isShareOpen && sharePoster && (
        <SharePosterModal
          poster={sharePoster}
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
        />
      )}
    </div>
  );
};

