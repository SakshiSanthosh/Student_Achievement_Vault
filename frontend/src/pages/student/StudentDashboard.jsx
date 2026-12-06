import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { achievementService } from '../../services/achievementService';
import { StatCard } from '../../components/common/StatCard';
import { StatusChip } from '../../components/common/StatusChip';
import { EmptyState } from '../../components/common/EmptyState';
import {
  Award,
  Clock,
  CheckCircle2,
  XCircle,
  PlusCircle,
  ArrowRight,
  Calendar,
  Layers,
  GraduationCap,
} from 'lucide-react';

export const StudentDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    if (!user) return;
    try {
      const list = await achievementService.getAchievementsByStudent(user.user_id);
      setAchievements(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load student achievements:', err);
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
              <img
                src={user?.photo_url}
                alt={user?.name}
                className="w-full h-full object-cover"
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

          <button
            onClick={() => navigate('/student/add-achievement')}
            className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-100 text-maroon-800 text-xs font-bold rounded-2xl shadow-lg transition transform hover:-translate-y-0.5"
          >
            <PlusCircle className="w-4 h-4 text-maroon-700" />
            <span>Add New Achievement</span>
          </button>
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

        {recentList.length > 0 ? (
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
                      <span className="text-maroon-700 font-medium">{item.position || 'Participant'}</span>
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
            description="Start documenting your hackathons, sports victories, publications, and certifications to build your SMVITM academic vault."
            actionLabel="Submit First Achievement"
            onAction={() => navigate('/student/add-achievement')}
          />
        )}
      </div>
    </div>
  );
};
