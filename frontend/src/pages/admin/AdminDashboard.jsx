import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { userService } from '../../services/userService';
import { StatCard } from '../../components/common/StatCard';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  Users,
  GraduationCap,
  Briefcase,
  ShieldCheck,
  UserCheck,
  Building2,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';

export const AdminDashboard = () => {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const list = await userService.getUsers();
      setUsers(Array.isArray(list) ? list : []);
    } catch (err) {
      setUsers([]);
      setLoadError(err?.message || 'Unable to load institutional user directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    window.addEventListener('vault_storage_update', loadData);
    return () => window.removeEventListener('vault_storage_update', loadData);
  }, []);

  const totalUsers = users.length;
  const students = users.filter(u => u.role === 'STUDENT').length;
  const faculty = users.filter(u => u.role === 'COORDINATOR').length;
  const hods = users.filter(u => u.role === 'HOD').length;
  const admins = users.filter(u => u.role === 'ADMIN').length;
  const activeUsers = users.filter(u => u.is_active).length;
  const inactiveUsers = users.filter(u => !u.is_active).length;

  const recentUsers = users.slice(0, 6);

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Admin Hero Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-purple-950 via-slate-900 to-maroon-950 text-white p-6 sm:p-8 shadow-xl">
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-200 border border-purple-400/30 uppercase tracking-wider">
                System Administration
              </span>
              <span className="text-xs text-white/70">SMVITM Institutional Vault</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-display tracking-tight mt-1 text-white">
              User Directory &amp; Security Governance
            </h2>
            <p className="text-xs text-white/80 mt-1 max-w-xl leading-relaxed">
              Administrative portal strictly dedicated to user provisioning, role assignments, account status management, and credential resets.
            </p>
          </div>

          <button
            onClick={() => navigate('/admin/manage-users')}
            className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-100 text-purple-950 text-xs font-bold rounded-2xl shadow-lg transition transform hover:-translate-y-0.5"
          >
            <Users className="w-4 h-4 text-purple-700" />
            <span>Manage All Users</span>
          </button>
        </div>
      </div>

      {/* Loading / Error Feedback */}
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
          <span>Loading institutional directory metrics ({totalUsers} loaded)...</span>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5">
        <StatCard
          title="Student Accounts"
          value={students}
          subtitle="Registered undergraduates"
          icon={GraduationCap}
          variant="emerald"
          onClick={() => navigate('/admin/manage-users')}
        />
        <StatCard
          title="Coordinators"
          value={faculty}
          subtitle="Verification coordinators"
          icon={Briefcase}
          variant="maroon"
          onClick={() => navigate('/admin/manage-users')}
        />
        <StatCard
          title="HODs"
          value={hods}
          subtitle="Department heads"
          icon={Building2}
          variant="blue"
          onClick={() => navigate('/admin/manage-users')}
        />
        <StatCard
          title="System Administrators"
          value={admins}
          subtitle="Account security officers"
          icon={ShieldCheck}
          variant="navy"
          onClick={() => navigate('/admin/manage-users')}
        />
        <StatCard
          title="Active vs Inactive"
          value={`${activeUsers} / ${inactiveUsers}`}
          subtitle={`${activeUsers} active accounts`}
          icon={UserCheck}
          variant="amber"
          onClick={() => navigate('/admin/manage-users')}
        />
      </div>

      {/* Recently Registered Users */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card">
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900 font-display">
              Recently Enrolled Institutional Users
            </h3>
            <p className="text-xs text-slate-500">
              Latest student, coordinator, and departmental accounts registered across departments
            </p>
          </div>
          <button
            onClick={() => navigate('/admin/manage-users')}
            className="text-xs font-bold text-maroon-700 hover:text-maroon-800 inline-flex items-center gap-1 transition"
          >
            <span>Open User Management</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {recentUsers.map((u) => (
            <div
              key={u.user_id}
              className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3.5"
            >
              <UserAvatar
                src={u.photo_url}
                name={u.name}
                className="w-10 h-10 rounded-full ring-2 ring-slate-200"
              />
              <div className="truncate flex-1">
                <h4 className="text-xs font-bold text-slate-900 truncate">{u.name}</h4>
                <p className="text-[11px] font-mono text-slate-500 truncate">{u.usn_or_emp_id}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className={`px-2 py-0.2 rounded-full text-[9px] font-bold border ${
                      u.role === 'STUDENT'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : u.role === 'COORDINATOR'
                        ? 'bg-maroon-50 text-maroon-800 border-maroon-200'
                        : u.role === 'HOD'
                        ? 'bg-blue-50 text-blue-800 border-blue-200'
                        : u.role === 'ADMIN'
                        ? 'bg-purple-50 text-purple-800 border-purple-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {u.role === 'FACULTY' ? 'FACULTY (No Access)' : u.role}
                  </span>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      u.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                    title={u.is_active ? 'Active' : 'Inactive'}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
