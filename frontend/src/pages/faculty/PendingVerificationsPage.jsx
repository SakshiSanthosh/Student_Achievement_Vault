import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { achievementService } from '../../services/achievementService';
import { userService } from '../../services/userService';
import { CertificateViewer } from '../../components/certificates/CertificateViewer';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  CheckSquare,
  ShieldCheck,
  XCircle,
  Sparkles,
  Calendar,
  X,
  AlertTriangle,
  FileCheck,
  Award,
  ArrowRight,
  Eye,
  Users,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';

export const PendingVerificationsPage = () => {
  const { user } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  const [pendingList, setPendingList] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [deptFilter, setDeptFilter] = useState('All');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [remarksError, setRemarksError] = useState('');

  // Confirmation modal states
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    decision: null, // 'Verified' | 'Rejected'
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [list, depts] = await Promise.all([
        achievementService.getAchievements({ status: 'Pending' }),
        userService.getDepartments(),
      ]);
      setPendingList(Array.isArray(list) ? list : []);
      setDepartments(Array.isArray(depts) ? depts : []);
    } catch (err) {
      const message = err?.message || 'Unable to load pending verifications.';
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

  const filteredPendingList = React.useMemo(() => {
    return pendingList.filter(item => deptFilter === 'All' || item.student_dept === deptFilter);
  }, [pendingList, deptFilter]);

  const handleOpenRecord = (record) => {
    setSelectedRecord(record);
    setRemarks('');
    setRemarksError('');
  };

  const handleTriggerDecision = (decision) => {
    setRemarksError('');
    if (decision === 'Rejected' && !remarks.trim()) {
      setRemarksError('Remarks are MANDATORY when rejecting an achievement so the student knows what to correct.');
      return;
    }
    setConfirmModal({
      isOpen: true,
      decision: decision,
    });
  };

  const handleConfirmDecision = async () => {
    if (!selectedRecord || !confirmModal.decision) return;
    setIsProcessing(true);

    try {
      const decision = confirmModal.decision;
      await achievementService.verifyAchievement(
        selectedRecord.achievement_id,
        user,
        decision,
        remarks
      );

      if (decision === 'Verified') {
        success(`Achievement verified and approved!`);
      } else {
        success(`Achievement returned to student with remarks.`);
      }
      setSelectedRecord(null);
      setConfirmModal({ isOpen: false, decision: null });
      await loadData();
    } catch (err) {
      toastError(err.message || 'Verification process failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
              Pending Verifications Queue
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
              {filteredPendingList.length} Pending
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Review submitted student credentials against institutional standards across all departments
          </p>
        </div>

        {/* Department Filter */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600">Department:</label>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-medium focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
          >
            <option value="All">All Departments</option>
            {departments.map((d) => (
              <option key={d.dept_id} value={d.dept_name}>
                {d.dept_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Queue Table */}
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
          <span>Loading pending verifications...</span>
        </div>
      ) : filteredPendingList.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="All Verifications Complete!"
          description="There are currently no pending student achievements in the queue. You are all caught up."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-3xl shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">USN</th>
                  <th className="py-3.5 px-4">Department</th>
                  <th className="py-3.5 px-4">Achievement Title</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Position</th>
                  <th className="py-3.5 px-4">Event Date</th>
                  <th className="py-3.5 px-4 text-right">Verification Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPendingList.map((item) => (
                  <tr
                    key={item.achievement_id}
                    onClick={() => handleOpenRecord(item)}
                    className="hover:bg-slate-50/80 transition cursor-pointer group"
                  >
                    {/* Student Photo & Name */}
                    <td className="py-3.5 px-4">
                      {item.type === 'Team' ? (
                        <div className="flex items-center gap-3">
                          <div className="flex -space-x-2 overflow-hidden shrink-0">
                            {(item.members || []).slice(0, 3).map((m, idx) => (
                              <UserAvatar
                                key={idx}
                                src={m.photo_url || item.student_photo}
                                name={m.name}
                                className="inline-block w-8 h-8 rounded-full ring-2 ring-white shadow-xs"
                              />
                            ))}
                            {(item.members || []).length > 3 && (
                              <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold ring-2 ring-white flex items-center justify-center shrink-0">
                                +{(item.members || []).length - 3}
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 group-hover:text-maroon-700 transition">
                                {item.team_name || 'Team Achievement'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                Team ({(item.members || []).length})
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-500 block">
                              Lead: {item.student_name}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            src={item.student_photo}
                            name={item.student_name}
                            className="w-9 h-9 rounded-full ring-2 ring-slate-200 group-hover:ring-maroon-400 transition"
                          />
                          <span className="font-bold text-slate-900 group-hover:text-maroon-700 transition">
                            {item.student_name}
                          </span>
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 font-mono font-medium text-slate-600">
                      {item.student_usn}
                    </td>

                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      {item.student_dept}
                    </td>

                    <td className="py-3.5 px-4 font-semibold text-slate-800 max-w-xs truncate">
                      {item.title}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {item.category}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 font-medium text-maroon-700">
                      {item.position}
                    </td>

                    <td className="py-3.5 px-4 text-slate-500">
                      {item.achievement_date || 'Unknown'}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenRecord(item);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-maroon-700 hover:bg-maroon-800 text-white font-bold rounded-xl shadow-xs transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Review</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Side-by-Side Verification Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-6xl max-h-[92vh] bg-white rounded-3xl shadow-modal border border-slate-200 overflow-hidden flex flex-col animate-scaleUp">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={selectedRecord.student_photo}
                  name={selectedRecord.student_name}
                  className="w-10 h-10 rounded-full ring-2 ring-maroon-700"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 leading-snug">
                      {selectedRecord.title}
                    </h3>
                    {selectedRecord.type === 'Team' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                        Team Record ({selectedRecord.members?.length || 0})
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {selectedRecord.type === 'Team'
                      ? `Team: ${selectedRecord.team_name || 'Collaborative'} • Submitted by Lead ${selectedRecord.student_name} (${selectedRecord.student_usn})`
                      : `Candidate: ${selectedRecord.student_name} (${selectedRecord.student_usn}) • ${selectedRecord.student_dept}`}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedRecord(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body: Side-by-Side Review Grid */}
            <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Column: Metadata & Decision Controls */}
              <div className="space-y-5">
                {/* Team Members Breakdown if Team */}
                {selectedRecord.type === 'Team' && Array.isArray(selectedRecord.members) && selectedRecord.members.length > 0 && (
                  <div className="p-4 bg-purple-50/60 border border-purple-200 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-purple-700" />
                        <h4 className="text-xs font-bold text-purple-900 uppercase tracking-wider">
                          Team Members ({selectedRecord.members.length})
                        </h4>
                      </div>
                      {selectedRecord.team_name && (
                        <span className="text-xs font-bold text-purple-800 bg-white px-2.5 py-0.5 rounded-lg border border-purple-200">
                          {selectedRecord.team_name}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedRecord.members.map((m, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 p-2 bg-white rounded-xl border border-purple-100 shadow-2xs"
                        >
                          <UserAvatar
                            src={m.photo_url || selectedRecord.student_photo}
                            name={m.name}
                            className="w-7 h-7 rounded-full ring-1 ring-purple-300"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-bold text-slate-900 truncate block">
                                {m.name}
                              </span>
                              {m.is_lead && (
                                <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[9px] font-extrabold rounded shrink-0">
                                  Lead
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-mono text-slate-500 block">
                              {m.usn || m.usn_or_emp_id}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 text-xs">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Submission Specification
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Category</span>
                      <span className="font-semibold text-slate-800">{selectedRecord.category}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Award / Position</span>
                      <span className="font-semibold text-maroon-700">{selectedRecord.position}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Event Level</span>
                      <span className="font-semibold text-slate-800">{selectedRecord.level}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Event Date</span>
                      <span className="font-semibold text-slate-800">{selectedRecord.achievement_date || 'Unknown'}</span>
                    </div>
                  </div>

                  {selectedRecord.description && (
                    <div className="pt-2 border-t border-slate-200/80">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Candidate Narrative</span>
                      <p className="text-xs text-slate-600 leading-relaxed bg-white p-2.5 rounded-xl border border-slate-200">
                        {selectedRecord.description}
                      </p>
                    </div>
                  )}
                </div>

                {/* Remarks Box (Mandatory when Rejecting) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-800">
                      Coordinator Verification Remarks
                    </label>
                    <span className="text-[10px] text-slate-400">
                      Required if rejecting
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={remarks}
                    onChange={(e) => {
                      setRemarks(e.target.value);
                      if (e.target.value.trim()) setRemarksError('');
                    }}
                    placeholder="Enter approval congratulations or mandatory feedback for rejection..."
                    className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition ${
                      remarksError ? 'border-rose-400 bg-rose-50/20' : 'border-slate-200'
                    }`}
                  />
                  {remarksError && (
                    <p className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{remarksError}</span>
                    </p>
                  )}
                </div>

                {/* Decision Buttons */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => handleTriggerDecision('Rejected')}
                    className="flex-1 py-2.5 px-4 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4 text-rose-600" />
                    <span>Reject &amp; Return</span>
                  </button>

                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => handleTriggerDecision('Verified')}
                    className="flex-1 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify &amp; Approve</span>
                  </button>
                </div>
              </div>

              {/* Right Column: Event Photo & Live Certificate Viewer */}
              <div className="flex flex-col space-y-4">
                {((selectedRecord.additional_picture_urls && selectedRecord.additional_picture_urls.length > 0) || selectedRecord.event_photo_url) && (
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-maroon-700" />
                      <span>Additional Pictures / Prize Photos ({(selectedRecord.additional_picture_urls?.length) || 1})</span>
                    </h4>
                    <div className="bg-slate-900 rounded-2xl p-2.5 max-h-56 flex flex-wrap items-center justify-center gap-2 overflow-auto border border-slate-200">
                      {(selectedRecord.additional_picture_urls && selectedRecord.additional_picture_urls.length > 0
                        ? selectedRecord.additional_picture_urls
                        : [selectedRecord.event_photo_url]
                      ).map((pic, pIdx) => (
                        <img
                          key={pIdx}
                          src={pic}
                          alt={`Prize ceremony ${pIdx + 1}`}
                          className="max-h-48 max-w-[200px] w-auto object-contain rounded-xl border border-slate-700"
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-col flex-1">
                  <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center justify-between">
                    <span>Attached Certificate Evidence</span>
                    <span className="text-[10px] text-slate-400">Full visual inspection</span>
                  </h4>
                  <div className="flex-1 min-h-[400px]">
                    <CertificateViewer
                      certificateUrl={selectedRecord.certificate_url}
                      certificateUrls={selectedRecord.certificate_urls || (selectedRecord.certificate_url ? [selectedRecord.certificate_url] : [])}
                      certificateName={selectedRecord.certificate_name || `${selectedRecord.title}_Certificate.png`}
                      studentName={selectedRecord.student_name}
                      title={selectedRecord.title}
                      allowDownload={true}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      <ConfirmDialog
        isOpen={confirmModal.isOpen}
        title={
          confirmModal.decision === 'Verified'
            ? 'Confirm Achievement Verification'
            : 'Confirm Achievement Rejection'
        }
        message={
          confirmModal.decision === 'Verified'
            ? `Are you sure you want to officially VERIFY "${selectedRecord?.title}" for ${selectedRecord?.student_name}? This enables institutional poster generation.`
            : `Are you sure you want to REJECT this submission? The student will be notified with your remarks to correct and re-submit.`
        }
        confirmText={
          confirmModal.decision === 'Verified' ? 'Approve & Verify' : 'Confirm Rejection'
        }
        variant={confirmModal.decision === 'Verified' ? 'maroon' : 'danger'}
        onConfirm={handleConfirmDecision}
        onCancel={() => setConfirmModal({ isOpen: false, decision: null })}
        isLoading={isProcessing}
      />
    </div>
  );
};
