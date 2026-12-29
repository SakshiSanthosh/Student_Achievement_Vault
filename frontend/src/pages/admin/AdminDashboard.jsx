import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { userService } from '../../services/userService';
import { achievementService } from '../../services/achievementService';
import {
  getAchievementYearOptions,
  matchesAchievementYear,
  matchesDepartmentFilter,
  buildDepartmentOptions,
  buildAchievementYearChartData,
} from '../../utils/authSessionHelpers';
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
  Award,
  Clock,
  CheckCircle2,
  XCircle,
  Filter,
  Calendar,
} from 'lucide-react';

export const AdminDashboard = () => {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Directory filters
  const [userDeptFilter, setUserDeptFilter] = useState('All');
  const [userRoleFilter, setUserRoleFilter] = useState('All');
  const [userStatusFilter, setUserStatusFilter] = useState('All');

  // Achievement overview filters
  const [achDeptFilter, setAchDeptFilter] = useState('All');
  const [achCatFilter, setAchCatFilter] = useState('All');
  const [achYearFilter, setAchYearFilter] = useState('All');
  const [achStatusFilter, setAchStatusFilter] = useState('All');
  const [achLevelFilter, setAchLevelFilter] = useState('All');

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [list, achList, deptList, catList] = await Promise.all([
        userService.getUsers(),
        achievementService.getAchievements().catch(() => []),
        userService.getDepartments().catch(() => []),
        userService.getCategories().catch(() => []),
      ]);
      setUsers(Array.isArray(list) ? list : []);
      setAchievements(Array.isArray(achList) ? achList : []);
      setDepartments(Array.isArray(deptList) ? deptList : []);
      setCategories(Array.isArray(catList) ? catList : []);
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

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const deptName = u.department || u.dept_name || '';
      const matchDept = userDeptFilter === 'All' || deptName === userDeptFilter;
      const matchRole = userRoleFilter === 'All' || u.role === userRoleFilter;
      const matchStatus =
        userStatusFilter === 'All' ||
        (userStatusFilter === 'Active' ? Boolean(u.is_active) : !u.is_active);
      return matchDept && matchRole && matchStatus;
    });
  }, [users, userDeptFilter, userRoleFilter, userStatusFilter]);

  const totalUsers = filteredUsers.length;
  const students = filteredUsers.filter(u => u.role === 'STUDENT').length;
  const faculty = filteredUsers.filter(u => u.role === 'COORDINATOR').length;
  const hods = filteredUsers.filter(u => u.role === 'HOD').length;
  const admins = filteredUsers.filter(u => u.role === 'ADMIN').length;
  const activeUsers = filteredUsers.filter(u => u.is_active).length;
  const inactiveUsers = filteredUsers.filter(u => !u.is_active).length;

  const recentUsers = filteredUsers.slice(0, 6);
  const hasUserFilters = userDeptFilter !== 'All' || userRoleFilter !== 'All' || userStatusFilter !== 'All';

  const departmentOptions = useMemo(
    () => buildDepartmentOptions(departments, achievements),
    [departments, achievements]
  );

  const availableYears = useMemo(() => getAchievementYearOptions(achievements), [achievements]);

  const filteredAchievements = useMemo(() => {
    return achievements.filter((a) => {
      const matchDept = matchesDepartmentFilter(a, achDeptFilter, departmentOptions);
      const matchCat = achCatFilter === 'All' || a.category === achCatFilter;
      const matchYear = matchesAchievementYear(a, achYearFilter);
      const matchStatus = achStatusFilter === 'All' || a.status === achStatusFilter;
      const matchLevel = achLevelFilter === 'All' || a.level === achLevelFilter;
      return matchDept && matchCat && matchYear && matchStatus && matchLevel;
    });
  }, [achievements, achDeptFilter, departmentOptions, achCatFilter, achYearFilter, achStatusFilter, achLevelFilter]);

  const hasAchFilters =
    achDeptFilter !== 'All' ||
    achCatFilter !== 'All' ||
    achYearFilter !== 'All' ||
    achStatusFilter !== 'All' ||
    achLevelFilter !== 'All';

  const achTotal = filteredAchievements.length;
  const achPending = filteredAchievements.filter((a) => a.status === 'Pending').length;
  const achVerified = filteredAchievements.filter((a) => a.status === 'Verified').length;
  const achRejected = filteredAchievements.filter((a) => a.status === 'Rejected').length;

  const achYearChartData = useMemo(
    () => buildAchievementYearChartData(filteredAchievements),
    [filteredAchievements]
  );

  const achDeptChartData = useMemo(() => {
    const counts = {};
    filteredAchievements.forEach((a) => {
      if (a.student_dept) counts[a.student_dept] = (counts[a.student_dept] || 0) + 1;
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [filteredAchievements]);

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

      {/* User Directory Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Filter className="w-4 h-4 text-maroon-700" />
          <span className="font-bold text-slate-800">User Directory Filters</span>
          <span className="text-slate-400">•</span>
          <span>
            Showing <strong className="text-slate-900">{totalUsers}</strong> of {users.length} accounts
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={userDeptFilter}
            onChange={(e) => setUserDeptFilter(e.target.value)}
            aria-label="Filter users by department"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
          >
            <option value="All">All Departments</option>
            {departmentOptions.map((d) => (
              <option key={d.dept_id || d.dept_name} value={d.dept_name}>{d.dept_name}</option>
            ))}
          </select>

          <select
            value={userRoleFilter}
            onChange={(e) => setUserRoleFilter(e.target.value)}
            aria-label="Filter users by role"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
          >
            <option value="All">All Roles</option>
            <option value="STUDENT">Student</option>
            <option value="COORDINATOR">Coordinator</option>
            <option value="HOD">HOD</option>
            <option value="ADMIN">Admin</option>
          </select>

          <select
            value={userStatusFilter}
            onChange={(e) => setUserStatusFilter(e.target.value)}
            aria-label="Filter users by status"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>

          {hasUserFilters && (
            <button
              type="button"
              onClick={() => {
                setUserDeptFilter('All');
                setUserRoleFilter('All');
                setUserStatusFilter('All');
              }}
              className="px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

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
                src={String(u.role || '').toUpperCase() === 'STUDENT' ? u.photo_url : null}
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

        {recentUsers.length === 0 && (
          <p className="text-xs text-slate-500 text-center py-4">
            No user accounts match the selected directory filters.
          </p>
        )}
      </div>

      {/* Achievement Overview & Filtering */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900 font-display flex items-center gap-2">
              <Award className="w-4 h-4 text-maroon-700" />
              <span>Achievement Overview &amp; Filters ({achTotal})</span>
            </h3>
            <p className="text-xs text-slate-500">
              Filter achievement statistics across departments, categories, years, statuses, and event levels
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin/reports')}
            className="text-xs font-bold text-maroon-700 hover:text-maroon-800 inline-flex items-center gap-1 transition self-start sm:self-auto"
          >
            <span>Open Detailed Reports</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={achDeptFilter}
            onChange={(e) => setAchDeptFilter(e.target.value)}
            aria-label="Filter achievements by department"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
          >
            <option value="All">All Departments</option>
            {departmentOptions.map((d) => (
              <option key={d.dept_id || d.dept_name} value={d.dept_name}>{d.dept_name}</option>
            ))}
          </select>

          <select
            value={achCatFilter}
            onChange={(e) => setAchCatFilter(e.target.value)}
            aria-label="Filter achievements by category"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c.category_id} value={c.category_name}>{c.category_name}</option>
            ))}
          </select>

          <select
            value={achYearFilter}
            onChange={(e) => setAchYearFilter(e.target.value)}
            aria-label="Filter achievements by year"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
          >
            <option value="All">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>

          <select
            value={achStatusFilter}
            onChange={(e) => setAchStatusFilter(e.target.value)}
            aria-label="Filter achievements by status"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
          >
            <option value="All">All Statuses</option>
            <option value="Verified">Verified</option>
            <option value="Pending">Pending</option>
            <option value="Rejected">Rejected</option>
          </select>

          <select
            value={achLevelFilter}
            onChange={(e) => setAchLevelFilter(e.target.value)}
            aria-label="Filter achievements by level"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
          >
            <option value="All">All Levels</option>
            <option value="College">College</option>
            <option value="State">State</option>
            <option value="National">National</option>
            <option value="International">International</option>
          </select>

          {hasAchFilters && (
            <button
              type="button"
              onClick={() => {
                setAchDeptFilter('All');
                setAchCatFilter('All');
                setAchYearFilter('All');
                setAchStatusFilter('All');
                setAchLevelFilter('All');
              }}
              className="px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Matching Achievements"
            value={achTotal}
            subtitle="Filtered scope total"
            icon={Award}
            variant="maroon"
            onClick={() => navigate('/admin/reports')}
          />
          <StatCard
            title="Pending Queue"
            value={achPending}
            subtitle="Awaiting coordinator review"
            icon={Clock}
            variant="amber"
            onClick={() => navigate('/admin/reports')}
          />
          <StatCard
            title="Verified Records"
            value={achVerified}
            subtitle="Approved institutional achievements"
            icon={CheckCircle2}
            variant="emerald"
            onClick={() => navigate('/admin/reports')}
          />
          <StatCard
            title="Rejected Records"
            value={achRejected}
            subtitle="Returned with remarks"
            icon={XCircle}
            variant="rose"
            onClick={() => navigate('/admin/reports')}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/40">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-maroon-700" />
              <span>By Achievement Year</span>
            </h4>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={achYearChartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="year" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val) => [`${val} Achievements`, 'Count']} />
                  <Bar dataKey="count" fill="#8B1A3A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/40">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-maroon-700" />
              <span>By Department</span>
            </h4>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={achDeptChartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val) => [`${val} Achievements`, 'Count']} />
                  <Bar dataKey="count" fill="#0B2545" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
