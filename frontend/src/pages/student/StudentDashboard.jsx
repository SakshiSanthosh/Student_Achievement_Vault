import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { achievementService } from '../../services/achievementService';
import { participationService } from '../../services/participationService';
import { StatCard } from '../../components/common/StatCard';
import { StatusChip } from '../../components/common/StatusChip';
import { EmptyState } from '../../components/common/EmptyState';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  Award,
  Clock,
  CheckCircle2,
  XCircle,
  PlusCircle,
  FileCheck2,
  ArrowRight,
  Calendar,
  Building2,
} from 'lucide-react';

export const StudentDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [achievements, setAchievements] = useState([]);
  const [participations, setParticipations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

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
      console.error('Failed to load student achievements:', err);
      setLoadError(err.message || 'Unable to load your achievements.');
      setAchievements([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    window.addEventListener('vault_storage_update', loadData);
    return () => window.removeEventListener('vault_storage_update', loadData);
  }, [user]);

  const total = achievements.length;
  const pending = achievements.filter(a => a.status === 'Pending').length;
  const verified = achievements.filter(a => a.status === 'Verified').length;
  const rejected = achievements.filter(a => a.status === 'Rejected').length;

  const recentList = achievements.slice(0, 5);

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-maroon-900 via-maroon-800 to-maroon-950 text-white p-6 sm:p-8 shadow-xl">
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl ring-4 ring-white/20 overflow-hidden bg-white/10 shrink-0 shadow-lg">
              <UserAvatar
                src={user?.photo_url}
                name={user?.name}
                className="w-full h-full rounded-2xl"
                fallbackClassName="bg-white/20 text-white text-xl font-black"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white backdrop-blur-xs">
                  {user?.usn_or_emp_id}
                </span>
                <span className="text-xs text-white/75 font-medium">
                  Year {user?.year_of_study || 3} • B.E.
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-display tracking-tight mt-1 text-white">
                Welcome, {user?.name}
              </h2>
              <p className="text-xs text-white/80 mt-0.5">
                {user?.department || 'SMVITM Bantakal'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => navigate('/student/add-achievement')}
              className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-100 text-maroon-800 text-xs font-bold rounded-2xl shadow-lg transition transform hover:-translate-y-0.5"
            >
              <PlusCircle className="w-4 h-4 text-maroon-700" />
              <span>Add New Achievement</span>
            </button>
            <button
              onClick={() => navigate('/student/add-participation')}
              className="inline-flex items-center gap-2 px-4 py-3 bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold rounded-2xl shadow-sm transition transform hover:-translate-y-0.5"
            >
              <FileCheck2 className="w-4 h-4 text-white" />
              <span>Add Participation</span>
            </button>
          </div>
        </div>
      </div>

      {/* Metric Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatCard
          title="Total Submitted"
          value={total}
          subtitle="All achievement submissions"
          icon={Award}
          variant="navy"
          onClick={() => navigate('/student/my-achievements')}
        />
        <StatCard
          title="Pending Verification"
          value={pending}
          subtitle="In coordinator review queue"
          icon={Clock}
          variant="amber"
          onClick={() => navigate('/student/my-achievements')}
        />
        <StatCard
          title="Verified & Approved"
          value={verified}
          subtitle="Formally certified by coordinator"
          icon={CheckCircle2}
          variant="emerald"
          onClick={() => navigate('/student/my-achievements')}
        />
        <StatCard
          title="Returned / Rejected"
          value={rejected}
          subtitle="Requires revision & re-submit"
          icon={XCircle}
          variant="rose"
          onClick={() => navigate('/student/my-achievements')}
        />
      </div>

      {/* Separate Self-Recorded Participation Summary */}
      <div className="bg-white border border-sky-200/80 rounded-3xl p-5 sm:p-6 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 text-sky-700 border border-sky-200 flex items-center justify-center shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 font-display">
                  Participation Certificates
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                  {participations.length} Recorded
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                  No Verification Required
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Separate from prize achievements — saved directly to your personal record without Coordinator or HOD review.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/student/add-participation')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold rounded-xl shadow-xs transition"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Add Participation</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/student/my-achievements?tab=participations')}
              className="inline-flex items-center gap-1 px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold rounded-xl transition"
            >
              <span>View Participations</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {participations.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-3">
            {participations.slice(0, 3).map((part) => (
              <div
                key={part.participation_id}
                onClick={() => navigate('/student/my-achievements?tab=participations')}
                className="p-3 rounded-2xl bg-slate-50/80 hover:bg-sky-50/60 border border-slate-200/80 hover:border-sky-200 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                    {part.category || 'Other'}
                  </span>
                  <span className="text-[10px] font-bold text-sky-700">Participation</span>
                </div>
                <p className="text-xs font-bold text-slate-900 truncate">{part.event_name}</p>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 gap-2">
                  <span className="truncate inline-flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                    {part.organizer_name}
                  </span>
                  <span className="shrink-0">{part.event_date}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Activity Table */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card">
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900 font-display">
              Recent Achievement Submissions
            </h3>
            <p className="text-xs text-slate-500">
              Live status tracking for your submitted credentials
            </p>
          </div>
          <button
            onClick={() => navigate('/student/my-achievements')}
            className="text-xs font-bold text-maroon-700 hover:text-maroon-800 inline-flex items-center gap-1 transition"
          >
            <span>View All Records</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
            <div className="w-6 h-6 border-2 border-maroon-200 border-t-maroon-700 rounded-full animate-spin" />
            <span>Loading your submitted achievements...</span>
          </div>
        ) : loadError ? (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={loadData}
              className="px-3 py-1.5 bg-white border border-rose-300 rounded-lg font-bold text-rose-800 hover:bg-rose-100 transition shrink-0"
            >
              Retry
            </button>
          </div>
        ) : recentList.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {recentList.map((item) => (
              <div
                key={item.achievement_id}
                onClick={() => navigate('/student/my-achievements')}
                className="py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:bg-slate-50/80 p-2 rounded-2xl transition cursor-pointer"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-maroon-50 text-maroon-700 flex items-center justify-center shrink-0 border border-maroon-100/60 mt-0.5">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 hover:text-maroon-700 transition">
                      {item.title}
                    </h4>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-700">{item.category || 'Other'}</span>
                      <span>•</span>
                      <span>{item.level ? `${item.level} Level` : 'Level N/A'}</span>
                      <span>•</span>
                      <span className="text-maroon-700 font-medium">{item.position || 'Awarded'}</span>
                      {item.type === 'Team' && (
                        <>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md text-[10px] border border-indigo-200">
                            Team • Lead: {item.members?.find(m => m.is_lead)?.name || item.student_name}
                          </span>
                        </>
                      )}
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {item.achievement_date || 'Date N/A'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  <StatusChip status={item.status} size="sm" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No achievements submitted yet"
            description="Start documenting your verified prize and award milestones to build your SMVITM academic vault."
            actionLabel="Submit First Achievement"
            onAction={() => navigate('/student/add-achievement')}
          />
        )}
      </div>
    </div>
  );
};
