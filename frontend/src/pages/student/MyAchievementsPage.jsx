import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { achievementService } from '../../services/achievementService';
import { participationService } from '../../services/participationService';
import { posterService } from '../../services/posterService';
import { StatusChip } from '../../components/common/StatusChip';
import { CertificateViewer } from '../../components/certificates/CertificateViewer';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  Award,
  LayoutGrid,
  List,
  Search,
  Calendar,
  X,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Users,
  Sparkles,
  FileCheck2,
  Edit2,
  Trash2,
  Building2,
} from 'lucide-react';

export const MyAchievementsPage = () => {
  const { user } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab');
  const [recordTypeFilter, setRecordTypeFilter] = useState(
    initialTab === 'participations' || initialTab === 'achievements' ? initialTab : 'all'
  );
  const [achievements, setAchievements] = useState([]);
  const [participations, setParticipations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [viewMode, setViewMode] = useState('card'); // 'card' | 'table'
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 9;

  // Selected item for details modal
  const [selectedItem, setSelectedItem] = useState(null);
  const [currentVerification, setCurrentVerification] = useState(null);
  const [verifiedPoster, setVerifiedPoster] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'participations' || tab === 'achievements') {
      setRecordTypeFilter(tab);
    }
  }, [searchParams]);

  const handleTabChange = (nextTab) => {
    setRecordTypeFilter(nextTab);
    if (nextTab === 'all') {
      searchParams.delete('tab');
    } else {
      searchParams.set('tab', nextTab);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const loadData = async () => {
    if (!user?.user_id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const [achList, partList] = await Promise.all([
        achievementService.getAchievementsByStudent(user.user_id),
        participationService.getMyParticipations().catch(() => []),
      ]);
      setAchievements(Array.isArray(achList) ? achList : []);
      setParticipations(Array.isArray(partList) ? partList : []);
    } catch (err) {
      setLoadError(err.message || 'Unable to load achievements.');
      toastError(err.message || 'Unable to load achievements.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    window.addEventListener('vault_storage_update', loadData);
    return () => window.removeEventListener('vault_storage_update', loadData);
  }, [user]);

  useEffect(() => {
    if (!selectedItem?.achievement_id || selectedItem?.recordKind === 'participation') {
      setCurrentVerification(null);
      setVerifiedPoster(null);
      return;
    }
    let active = true;
    achievementService.getVerifications(selectedItem.achievement_id)
      .then((history) => {
        if (!active) return;
        const latest = Array.isArray(history) ? history[0] : history;
        setCurrentVerification(latest || null);
      })
      .catch(() => {
        if (active) setCurrentVerification(null);
      });

    const isOwner = Number(selectedItem.student_id) === Number(user?.user_id);
    if (selectedItem.status === 'Verified' && isOwner) {
      posterService.getPosterByAchievementId(selectedItem.achievement_id)
        .then((poster) => {
          if (!active) return;
          setVerifiedPoster(poster && poster.is_published ? poster : null);
        })
        .catch(() => {
          if (active) setVerifiedPoster(null);
        });
    } else {
      setVerifiedPoster(null);
    }

    return () => {
      active = false;
    };
  }, [selectedItem?.achievement_id, selectedItem?.status, selectedItem?.student_id, user?.user_id]);

  // Combined and normalized repository records (Prize Achievements + Self-Recorded Participations)
  const combinedRecords = useMemo(() => {
    const achItems = achievements.map((a) => ({
      ...a,
      _key: `ach_${a.achievement_id}`,
      recordKind: 'achievement',
    }));

    const partItems = participations.map((p) => ({
      ...p,
      _key: `part_${p.participation_id}`,
      recordKind: 'participation',
      title: p.event_name,
      achievement_date: p.event_date,
      position: p.organizer_name,
      status: 'Recorded',
      certificate_name: `${p.event_name || 'Participation'}_Certificate.png`,
    }));

    return [...achItems, ...partItems].sort((a, b) =>
      String(b.achievement_date || '').localeCompare(String(a.achievement_date || ''))
    );
  }, [achievements, participations]);

  // Filtered records
  const filteredAchievements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedRecords.filter((item) => {
      if (recordTypeFilter === 'achievements' && item.recordKind !== 'achievement') return false;
      if (recordTypeFilter === 'participations' && item.recordKind !== 'participation') return false;

      const matchSearch =
        q === '' ||
        (item.title || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q) ||
        (item.position || '').toLowerCase().includes(q) ||
        (item.organizer_name || '').toLowerCase().includes(q);

      const matchStatus =
        recordTypeFilter === 'participations' ||
        statusFilter === 'All' ||
        (item.recordKind === 'achievement' && item.status === statusFilter);
      const matchCategory = categoryFilter === 'All' || item.category === categoryFilter;

      return matchSearch && matchStatus && matchCategory;
    });
  }, [combinedRecords, recordTypeFilter, search, statusFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredAchievements.length / ITEMS_PER_PAGE));
  const paginatedAchievements = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAchievements.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAchievements, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, categoryFilter, recordTypeFilter, combinedRecords.length]);

  // Open Edit & Resubmit using the unified 3-step form
  const handleOpenResubmit = (item) => {
    setSelectedItem(null);
    navigate(`/student/add-achievement?editId=${item.achievement_id}`);
  };

  const handleOpenEditParticipation = (item) => {
    setSelectedItem(null);
    navigate(`/student/add-participation?editId=${item.participation_id}`);
  };

  const handleConfirmDeleteParticipation = async () => {
    if (!deleteTarget?.participation_id) return;
    setIsDeleting(true);
    try {
      await participationService.deleteParticipation(deleteTarget.participation_id);
      success('Participation record deleted.');
      setDeleteTarget(null);
      setSelectedItem(null);
      await loadData();
    } catch (err) {
      toastError(err.message || 'Unable to delete participation record.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Verification remarks loaded via useEffect into currentVerification state

  const isTeamLead = selectedItem?.type === 'Team'
    ? (selectedItem.uploaded_by === user?.user_id ||
       selectedItem.student_id === user?.user_id ||
       selectedItem.members?.find(m => m.is_lead)?.user_id === user?.user_id)
    : true;
  const teamLeadName = selectedItem?.members?.find(m => m.is_lead)?.name || selectedItem?.student_name || 'Team Lead';

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
            My Achievements Repository
          </h2>
          <p className="text-xs text-slate-500">
            View submitted milestones, inspect coordinator verifications, and download your certificates
          </p>
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center gap-1.5 p-1 bg-white border border-slate-200 rounded-xl shadow-xs self-start sm:self-auto">
          <button
            onClick={() => setViewMode('card')}
            className={`p-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
              viewMode === 'card'
                ? 'bg-maroon-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
            title="Grid Card View"
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="hidden sm:inline">Cards</span>
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`p-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
              viewMode === 'table'
                ? 'bg-maroon-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
            title="List Table View"
          >
            <List className="w-4 h-4" />
            <span className="hidden sm:inline">Table</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleTabChange('all')}
          className={`px-4 py-2 text-xs font-bold rounded-xl border transition ${
            recordTypeFilter === 'all'
              ? 'bg-maroon-700 text-white border-maroon-700 shadow-xs'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          All Records ({combinedRecords.length})
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('achievements')}
          className={`px-4 py-2 text-xs font-bold rounded-xl border transition inline-flex items-center gap-1.5 ${
            recordTypeFilter === 'achievements'
              ? 'bg-maroon-700 text-white border-maroon-700 shadow-xs'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Prize Achievements ({achievements.length})</span>
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('participations')}
          className={`px-4 py-2 text-xs font-bold rounded-xl border transition inline-flex items-center gap-1.5 ${
            recordTypeFilter === 'participations'
              ? 'bg-sky-700 text-white border-sky-700 shadow-xs'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          <span>Participations ({participations.length})</span>
        </button>
      </div>

      <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by event, award, organizer, category..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition"
          />
        </div>

        {/* Filter Dropdowns */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          {/* Status Filter (for Prize Achievements) */}
          {recordTypeFilter !== 'participations' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden font-medium"
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Verified">Verified</option>
              <option value="Rejected">Rejected</option>
            </select>
          )}

          {/* Category Filter */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden font-medium"
          >
            <option value="All">All Categories</option>
            <option value="Technical">Technical</option>
            <option value="Sports">Sports</option>
            <option value="Cultural">Cultural</option>
            <option value="Academic">Academic</option>
            <option value="Other">Other</option>
          </select>

          {(search || statusFilter !== 'All' || categoryFilter !== 'All') && (
            <button
              onClick={() => {
                setSearch('');
                setStatusFilter('All');
                setCategoryFilter('All');
              }}
              className="p-2 text-xs text-rose-600 hover:bg-rose-50 rounded-xl transition"
              title="Reset Filters"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Content Rendering: Cards or Table */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-slate-500 bg-white border border-slate-200 rounded-3xl">
          <div className="w-7 h-7 border-2 border-maroon-200 border-t-maroon-700 rounded-full animate-spin" />
          <span>Loading your submitted achievements...</span>
        </div>
      ) : loadError ? (
        <div className="p-6 bg-rose-50 border border-rose-200 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-rose-800">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadData}
            className="px-4 py-2 bg-white border border-rose-300 rounded-xl font-bold text-rose-800 hover:bg-rose-100 transition"
          >
            Retry
          </button>
        </div>
      ) : filteredAchievements.length === 0 ? (
        <EmptyState
          title="No achievements found"
          description="Try adjusting your search criteria or submit a new prize or award achievement."
        />
      ) : viewMode === 'card' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {paginatedAchievements.map((item) => {
            const isParticipation = item.recordKind === 'participation';
            return (
              <div
                key={item._key}
                onClick={() => setSelectedItem(item)}
                className={`bg-white border rounded-3xl p-5 shadow-card hover:shadow-card-hover transition-all duration-200 flex flex-col justify-between cursor-pointer group ${
                  isParticipation ? 'border-sky-200 hover:border-sky-400' : 'border-slate-200 hover:border-maroon-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {item.category}
                      </span>
                      {item.type === 'Team' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Team {isParticipation ? 'Participation' : `• Lead: ${item.members?.find(m => m.is_lead)?.name || item.student_name}`}
                        </span>
                      )}
                    </div>
                    <StatusChip status={isParticipation ? 'Recorded' : item.status} size="sm" />
                  </div>

                  <h3 className={`text-sm font-bold text-slate-900 transition leading-snug line-clamp-2 ${isParticipation ? 'group-hover:text-sky-700' : 'group-hover:text-maroon-700'}`}>
                    {item.title}
                  </h3>

                  <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                    {isParticipation
                      ? (item.description || `Self-recorded participation certificate (${item.organizer_name}). No verification required.`)
                      : (item.description || 'Verified credential on official departmental record.')}
                  </p>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 gap-2">
                  {isParticipation ? (
                    <span className="font-semibold text-sky-700 truncate inline-flex items-center gap-1">
                      <Building2 className="w-3 h-3 shrink-0" />
                      {item.organizer_name}
                    </span>
                  ) : (
                    <span className="font-semibold text-maroon-700 truncate">{item.position || 'Awarded'}</span>
                  )}
                  <span className="flex items-center gap-1 shrink-0">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    {item.achievement_date || 'Date N/A'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Table View */
        <div className="bg-white border border-slate-200 rounded-3xl shadow-card overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Title / Event</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Level</th>
                <th className="py-3 px-4">Award / Organizer</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Status / Type</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedAchievements.map((item) => {
                const isParticipation = item.recordKind === 'participation';
                return (
                <tr
                  key={item._key}
                  onClick={() => setSelectedItem(item)}
                  className="hover:bg-slate-50/70 transition cursor-pointer"
                >
                  <td className="py-3.5 px-4 font-bold text-slate-900 max-w-xs">
                    <div className="truncate">{item.title}</div>
                    {item.type === 'Team' && (
                      <div className="text-[10px] text-indigo-700 font-medium flex items-center gap-1 mt-0.5">
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 font-bold">Team</span>
                        {!isParticipation && (
                          <span className="truncate">Lead: {item.members?.find(m => m.is_lead)?.name || item.student_name}</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">{item.category || 'Other'}</td>
                  <td className="py-3.5 px-4 text-slate-600">{item.level || 'N/A'}</td>
                  <td className={`py-3.5 px-4 font-medium ${isParticipation ? 'text-sky-700' : 'text-maroon-700'}`}>
                    {isParticipation ? item.organizer_name : (item.position || 'Awarded')}
                  </td>
                  <td className="py-3.5 px-4 text-slate-500">{item.achievement_date || 'N/A'}</td>
                  <td className="py-3.5 px-4">
                    <StatusChip status={isParticipation ? 'Recorded' : item.status} size="sm" />
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedItem(item);
                      }}
                      className="px-2.5 py-1 text-xs font-semibold text-maroon-700 bg-maroon-50 hover:bg-maroon-100 rounded-lg transition"
                    >
                      View
                    </button>
                  </td>
                </tr>
                );
              })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && !loadError && totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            Previous
          </button>
          <span className="text-xs font-semibold text-slate-500">
            Page {currentPage} of {totalPages} ({filteredAchievements.length} records)
          </span>
          <button
            type="button"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            Next
          </button>
        </div>
      )}

      {/* Details & Certificate Drawer Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-3xl max-h-[90vh] bg-white rounded-3xl shadow-modal border border-slate-200 overflow-hidden flex flex-col animate-scaleUp">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                  selectedItem.recordKind === 'participation'
                    ? 'bg-sky-50 text-sky-700'
                    : 'bg-maroon-50 text-maroon-700'
                }`}>
                  {selectedItem.recordKind === 'participation' ? (
                    <FileCheck2 className="w-5 h-5" />
                  ) : (
                    <Award className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    {selectedItem.title}
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                    <span>{selectedItem.category}</span>
                    <span>•</span>
                    <span>{selectedItem.level}</span>
                    <span>•</span>
                    <StatusChip
                      status={selectedItem.recordKind === 'participation' ? 'Recorded' : selectedItem.status}
                      size="sm"
                    />
                  </div>
                </div>
              </div>

              <button
                onClick={() => setSelectedItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {selectedItem.recordKind === 'participation' && (
                <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-2xl flex items-center gap-2.5 text-xs text-sky-900">
                  <FileCheck2 className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>
                    <strong>Participation Record</strong> — Saved directly by you without Coordinator, HOD, or Admin verification.
                  </span>
                </div>
              )}

              {/* If Rejected: Show Faculty Remarks Prominently */}
              {selectedItem.recordKind !== 'participation' && selectedItem.status === 'Rejected' && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900">
                  <div className="flex items-center justify-between mb-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-rose-800 uppercase tracking-wider">
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                      Coordinator Review Decision: Rejected
                    </span>
                    {isTeamLead ? (
                      <button
                        type="button"
                        onClick={() => handleOpenResubmit(selectedItem)}
                        className="px-3 py-1 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Edit &amp; Re-submit</span>
                      </button>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-600 bg-slate-200/80 px-2.5 py-1 rounded-lg">
                        Read-Only Member View
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-rose-800/90 leading-relaxed font-medium">
                    {currentVerification?.remarks ||
                      'Certificate file is unclear or lacks valid verification authority. Please re-upload an authentic document.'}
                  </p>
                  {!isTeamLead && (
                    <div className="mt-2.5 p-2 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Only the Team Lead (<strong>{teamLeadName}</strong>) can edit and re-submit this team record.</span>
                    </div>
                  )}
                  {currentVerification && (
                    <p className="text-[10px] text-rose-600 mt-2 font-semibold">
                      Reviewed by {currentVerification.faculty_name} on{' '}
                      {new Date(currentVerification.verified_at).toLocaleDateString()}
                    </p>
                  )}
                </div>
              )}

              {/* If Verified: Notice + Published Official Poster link (owner only) */}
              {selectedItem.recordKind !== 'participation' && selectedItem.status === 'Verified' && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Verified and officially approved on record by{' '}
                      <strong>{currentVerification?.faculty_name || 'Coordinator'}</strong>.
                    </span>
                  </div>
                  {verifiedPoster?.poster_id && (
                    <button
                      type="button"
                      onClick={() => navigate(`/share/poster/${verifiedPoster.poster_id}`)}
                      className="px-3 py-1.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>View Official Poster</span>
                    </button>
                  )}
                </div>
              )}

              {/* Team Information (if Team Achievement) */}
              {selectedItem.type === 'Team' && (
                <div className="p-4 bg-indigo-50/70 rounded-2xl border border-indigo-100">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-700" />
                      <span className="text-xs font-bold text-indigo-950">
                        Team Achievement {selectedItem.team_name ? `• "${selectedItem.team_name}"` : ''}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-indigo-600 bg-indigo-100/70 px-2.5 py-0.5 rounded-full">
                      {selectedItem.members?.length || 1} Members
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(selectedItem.members || []).map((m) => (
                      <div key={m.user_id || m.usn} className="flex items-center gap-2.5 p-2 bg-white rounded-xl border border-indigo-100 text-xs">
                        <UserAvatar
                          src={m.photo_url}
                          name={m.name}
                          className="w-8 h-8 rounded-full border border-slate-200"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-800 truncate flex items-center gap-1.5">
                            <span>{m.name}</span>
                            {m.is_lead && (
                              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 bg-maroon-100 text-maroon-800 rounded">
                                Lead
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {m.usn} • {m.department || m.dept || 'SMVITM'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Overview Details */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200/80 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Category</span>
                  <span className="font-semibold text-slate-800">{selectedItem.category}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                    {selectedItem.recordKind === 'participation' ? 'Organizer / Institution' : 'Position / Award'}
                  </span>
                  <span className={`font-semibold ${selectedItem.recordKind === 'participation' ? 'text-sky-700' : 'text-maroon-700'}`}>
                    {selectedItem.recordKind === 'participation' ? selectedItem.organizer_name : selectedItem.position}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Event Level</span>
                  <span className="font-semibold text-slate-800">{selectedItem.level}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Event Date</span>
                  <span className="font-semibold text-slate-800">{selectedItem.achievement_date}</span>
                </div>
                {selectedItem.recordKind === 'participation' && selectedItem.place && (
                  <div className="col-span-2 sm:col-span-4 pt-2 border-t border-slate-200/70">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Venue / Location</span>
                    <span className="font-semibold text-slate-800">{selectedItem.place}</span>
                  </div>
                )}
              </div>

              {selectedItem.description && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">Description</h4>
                  <p className="text-xs text-slate-600 leading-relaxed bg-white p-3 rounded-xl border border-slate-100">
                    {selectedItem.description}
                  </p>
                </div>
              )}

              {/* Additional Pictures / Prize Photos */}
              {((selectedItem.additional_picture_urls && selectedItem.additional_picture_urls.length > 0) || selectedItem.event_photo_url) && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>Additional Pictures ({selectedItem.additional_picture_urls?.length || 1})</span>
                  </h4>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex flex-wrap justify-center gap-3">
                    {(selectedItem.additional_picture_urls && selectedItem.additional_picture_urls.length > 0
                      ? selectedItem.additional_picture_urls
                      : [selectedItem.event_photo_url]
                    ).map((picUrl, pIdx) => (
                      <img
                        key={pIdx}
                        src={picUrl}
                        alt={`Additional event photo ${pIdx + 1}`}
                        className="max-h-52 max-w-[260px] rounded-xl object-contain border border-slate-200 shadow-xs"
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Certificate Viewer */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-2">Attached Certificate(s)</h4>
                <CertificateViewer
                  certificateUrl={selectedItem.certificate_url}
                  certificateUrls={selectedItem.certificate_urls || (selectedItem.certificate_url ? [selectedItem.certificate_url] : [])}
                  certificateName={selectedItem.certificate_name || `${selectedItem.title}_Certificate.png`}
                  studentName={selectedItem.student_name || user?.name}
                  title={selectedItem.title}
                  allowDownload={Number(selectedItem.student_id) === Number(user?.user_id)}
                  emptyMessage={
                    selectedItem.type === 'Team' && Number(selectedItem.student_id) !== Number(user?.user_id)
                      ? 'Private certificate hidden: only the submitting student (Team Lead) and authorized staff may view this document.'
                      : 'No certificate document attached.'
                  }
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">
                {selectedItem.recordKind === 'participation'
                  ? `ID: PART-${selectedItem.participation_id}`
                  : `ID: ${selectedItem.achievement_id}`}
              </span>

              <div className="flex items-center gap-2">
                {selectedItem.recordKind === 'participation' && Number(selectedItem.student_id) === Number(user?.user_id) && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleOpenEditParticipation(selectedItem)}
                      className="px-4 py-2 bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selectedItem)}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
                {selectedItem.recordKind !== 'participation' && selectedItem.status === 'Pending' && isTeamLead && (
                  <button
                    type="button"
                    onClick={() => handleOpenResubmit(selectedItem)}
                    className="px-4 py-2 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Edit Submission</span>
                  </button>
                )}
                {selectedItem.recordKind !== 'participation' && selectedItem.status === 'Rejected' && isTeamLead && (
                  <button
                    type="button"
                    onClick={() => handleOpenResubmit(selectedItem)}
                    className="px-4 py-2 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Edit &amp; Re-submit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="px-4 py-2 border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Participation Record"
        message={`Are you sure you want to delete "${deleteTarget?.event_name || deleteTarget?.title || 'this participation record'}"? This cannot be undone.`}
        confirmText="Delete Record"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDeleteParticipation}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
