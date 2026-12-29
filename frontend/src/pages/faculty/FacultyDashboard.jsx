import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { achievementService } from '../../services/achievementService';
import { posterService } from '../../services/posterService';
import { userService } from '../../services/userService';
import { useAuth } from '../../context/AuthContext';
import {
  filterHodDepartmentAchievements,
  getAchievementYearOptions,
  matchesAchievementYear,
  matchesDepartmentFilter,
  buildDepartmentOptions,
  buildAchievementYearChartData,
} from '../../utils/authSessionHelpers';
import { StatCard } from '../../components/common/StatCard';
import {
  CheckSquare,
  Award,
  Sparkles,
  FileSpreadsheet,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
  TrendingUp,
  FolderOpen,
  Calendar,
  RefreshCw,
} from 'lucide-react';

const COLORS = ['#8B1A3A', '#D4AF37', '#0B2545', '#166534', '#78350F', '#6B21A8'];

export const FacultyDashboard = () => {
  const { role, user } = useAuth();
  const normalizedRole = (role || '').toUpperCase();
  const isHod = normalizedRole === 'HOD';
  const isCoordinator = normalizedRole === 'COORDINATOR';
  const navigate = useNavigate();
  const [achievements, setAchievements] = useState([]);
  const [posters, setPosters] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedYear, setSelectedYear] = useState('All');
  const [selectedDept, setSelectedDept] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedLevel, setSelectedLevel] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [achs, psts, depts, cats] = await Promise.all([
        achievementService.getAchievements(),
        posterService.getPosters().catch(() => []),
        userService.getDepartments().catch(() => []),
        userService.getCategories().catch(() => []),
      ]);
      setAchievements(Array.isArray(achs) ? achs : []);
      setPosters(Array.isArray(psts) ? psts : []);
      setDepartments(Array.isArray(depts) ? depts : []);
      setCategories(Array.isArray(cats) ? cats : []);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load dashboard analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    window.addEventListener('vault_storage_update', loadData);
    return () => window.removeEventListener('vault_storage_update', loadData);
  }, []);

  const scopedAchievements = React.useMemo(
    () => filterHodDepartmentAchievements(achievements, user, departments),
    [achievements, user, departments]
  );

  const departmentOptions = React.useMemo(
    () => buildDepartmentOptions(departments, scopedAchievements),
    [departments, scopedAchievements]
  );

  const availableYears = React.useMemo(
    () => getAchievementYearOptions(scopedAchievements),
    [scopedAchievements]
  );

  const filteredAchievements = React.useMemo(
    () =>
      scopedAchievements.filter((a) => {
        const matchYear = matchesAchievementYear(a, selectedYear);
        const matchDept = isHod || matchesDepartmentFilter(a, selectedDept, departmentOptions);
        const matchCat = selectedCategory === 'All' || a.category === selectedCategory;
        const matchLevel = selectedLevel === 'All' || a.level === selectedLevel;
        const matchStatus = selectedStatus === 'All' || a.status === selectedStatus;
        return matchYear && matchDept && matchCat && matchLevel && matchStatus;
      }),
    [scopedAchievements, isHod, selectedYear, selectedDept, departmentOptions, selectedCategory, selectedLevel, selectedStatus]
  );

  const hasActiveFilters = Boolean(
    selectedYear !== 'All' ||
    (!isHod && selectedDept !== 'All') ||
    selectedCategory !== 'All' ||
    selectedLevel !== 'All' ||
    selectedStatus !== 'All'
  );

  const filteredPostersCount = React.useMemo(() => {
    if (!hasActiveFilters) return posters.length;
    const filteredAchIds = new Set(filteredAchievements.map((a) => Number(a.achievement_id)));
    return posters.filter((p) => {
      if (p.achievement_id != null && filteredAchIds.has(Number(p.achievement_id))) return true;
      return Array.isArray(p.achievement_ids) && p.achievement_ids.some((id) => filteredAchIds.has(Number(id)));
    }).length;
  }, [hasActiveFilters, posters, filteredAchievements]);

  const pending = filteredAchievements.filter(a => a.status === 'Pending').length;
  const verified = filteredAchievements.filter(a => a.status === 'Verified').length;
  const rejected = filteredAchievements.filter(a => a.status === 'Rejected').length;
  const total = filteredAchievements.length;

  // Category distribution for charts
  const categoryData = React.useMemo(() => {
    const counts = {};
    filteredAchievements.forEach(a => {
      const cat = a.category || 'Other';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [filteredAchievements]);

  // Level distribution
  const levelData = React.useMemo(() => {
    const counts = { College: 0, State: 0, National: 0, International: 0 };
    filteredAchievements.forEach(a => {
      const lvl = a.level || 'Unspecified';
      if (counts[lvl] !== undefined) counts[lvl]++;
      else counts[lvl] = 1;
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [filteredAchievements]);

  // Year distribution
  const yearData = React.useMemo(
    () => buildAchievementYearChartData(filteredAchievements),
    [filteredAchievements]
  );

  // Department distribution
  const departmentData = React.useMemo(() => {
    const counts = {};
    filteredAchievements.forEach(a => {
      if (a.student_dept) {
        counts[a.student_dept] = (counts[a.student_dept] || 0) + 1;
      }
    });
    return Object.entries(counts)
      .map(([name, count]) => {
        const shortName = name
          .replace('Artificial Intelligence and Data Science', 'AI & DS')
          .replace('Computer Science and Engineering', 'CSE')
          .replace('Information Science and Engineering', 'ISE')
          .replace('Electronics and Communication Engineering', 'ECE')
          .replace('Electrical and Electronics Engineering', 'EEE')
          .replace('Mechanical Engineering', 'MECH')
          .replace('Civil Engineering', 'CIVIL')
          .replace('Master of Business Administration (MBA)', 'MBA')
          .replace('Master of Computer Applications (MCA)', 'MCA')
          .replace('Basic Sciences and Humanities', 'BSH');
        return { name, shortName, count };
      })
      .filter(item => item.count > 0);
  }, [filteredAchievements]);

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Faculty Control Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-maroon-900 via-maroon-800 to-slate-900 text-white p-6 sm:p-8 shadow-xl">
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-college-gold text-maroon-950 uppercase">
                {isCoordinator ? 'Coordinator Governance Console' : 'HOD Departmental Console'}
              </span>
              <span className="text-xs text-white/75 font-medium">SMVITM Bantakal</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-display tracking-tight mt-1 text-white">
              {isCoordinator ? 'Achievement Verification & Poster Studio' : 'Departmental Achievement Overview'}
            </h2>
            <p className="text-xs text-white/80 mt-1 max-w-xl leading-relaxed">
              {isCoordinator
                ? 'Authenticate student certificate submissions, manage the verification queue, design institutional victory posters, and export analytics.'
                : 'Monitor departmental student achievements, verification progress, and generate accreditation-ready PDF & Excel reports.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isCoordinator ? (
              <>
                <button
                  onClick={() => navigate('/faculty/pending-verifications')}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-100 text-maroon-900 text-xs font-bold rounded-2xl shadow-lg transition transform hover:-translate-y-0.5"
                >
                  <CheckSquare className="w-4 h-4 text-maroon-700" />
                  <span>Pending Queue ({pending})</span>
                </button>
                <button
                  onClick={() => navigate('/faculty/generate-poster')}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-college-gold hover:bg-yellow-400 text-maroon-950 text-xs font-bold rounded-2xl shadow-lg transition transform hover:-translate-y-0.5"
                >
                  <Sparkles className="w-4 h-4 text-maroon-900" />
                  <span>Poster Studio</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => navigate(isHod ? '/hod/reports' : '/faculty/reports')}
                className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-100 text-maroon-900 text-xs font-bold rounded-2xl shadow-lg transition transform hover:-translate-y-0.5"
              >
                <FileSpreadsheet className="w-4 h-4 text-maroon-700" />
                <span>Department Reports</span>
              </button>
            )}
          </div>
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
          <span>Loading dashboard analytics...</span>
        </div>
      )}

      {/* Dashboard Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Calendar className="w-4 h-4 text-maroon-700" />
          <span className="font-bold text-slate-800">Dashboard Filters</span>
          <span className="text-slate-400">•</span>
          <span>
            Showing <strong className="text-slate-900">{total}</strong> record{total === 1 ? '' : 's'}
            {selectedYear !== 'All' ? ` (${selectedYear})` : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isHod && (
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              aria-label="Filter dashboard by department"
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            >
              <option value="All">All Departments</option>
              {departmentOptions.map((d) => (
                <option key={d.dept_id || d.dept_name} value={d.dept_name}>{d.dept_name}</option>
              ))}
            </select>
          )}
          {!isCoordinator && (
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter dashboard by category"
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_name}>{c.category_name}</option>
              ))}
            </select>
          )}
          <select
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(e.target.value)}
            aria-label="Filter dashboard by event level"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
          >
            <option value="All">All Levels</option>
            <option value="College">College</option>
            <option value="State">State</option>
            <option value="National">National</option>
            <option value="International">International</option>
          </select>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            aria-label="Filter dashboard by status"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
          >
            <option value="All">All Statuses</option>
            <option value="Verified">Verified</option>
            <option value="Pending">Pending</option>
            <option value="Rejected">Rejected</option>
          </select>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Filter dashboard by achievement year"
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-700 focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
          >
            <option value="All">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSelectedYear('All');
                setSelectedDept('All');
                setSelectedCategory('All');
                setSelectedLevel('All');
                setSelectedStatus('All');
              }}
              className="px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatCard
          title="Pending Queue"
          value={pending}
          subtitle="Action required by coordinator"
          icon={Clock}
          variant="amber"
          onClick={() => navigate(isCoordinator ? '/faculty/pending-verifications' : isHod ? '/hod/reports' : '/faculty/all-records')}
        />
        <StatCard
          title="Verified Records"
          value={verified}
          subtitle="Accredited &amp; ready for posters"
          icon={CheckCircle2}
          variant="emerald"
          onClick={() => navigate(isHod ? '/hod/reports' : '/faculty/all-records')}
        />
        <StatCard
          title="Rejected Submissions"
          value={rejected}
          subtitle="Returned with coordinator remarks"
          icon={XCircle}
          variant="rose"
          onClick={() => navigate(isHod ? '/hod/reports' : '/faculty/all-records')}
        />
        <StatCard
          title="Posters Generated"
          value={filteredPostersCount}
          subtitle="Institutional victory posters"
          icon={Sparkles}
          variant="maroon"
          onClick={() => navigate(isCoordinator ? '/faculty/generate-poster' : isHod ? '/hod/reports' : '/faculty/all-records')}
        />
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Breakdown */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider font-display">
                Achievements by Category
              </h3>
              <p className="text-xs text-slate-500">Distribution across Technical, Sports, Cultural, Academic &amp; Other</p>
            </div>
            <TrendingUp className="w-4 h-4 text-maroon-700" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value, name) => [`${value} Records`, name]}
                  contentStyle={{ borderRadius: '12px', fontSize: '12px', border: '1px solid #e2e8f0' }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Level Breakdown */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider font-display">
                Participation by Event Level
              </h3>
              <p className="text-xs text-slate-500">College, State, National, and International achievements</p>
            </div>
            <Award className="w-4 h-4 text-college-gold" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={levelData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val) => [`${val} Achievements`, 'Count']}
                  contentStyle={{ borderRadius: '12px', fontSize: '12px', border: '1px solid #e2e8f0' }}
                />
                <Bar dataKey="count" fill="#8B1A3A" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Achievements by Year Breakdown */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider font-display">
                Achievements by Year
              </h3>
              <p className="text-xs text-slate-500">
                Breakdown by achievement year (2023–2026 and Unknown for NULL dates)
              </p>
            </div>
            <Calendar className="w-4 h-4 text-maroon-700" />
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="year" tick={{ fontSize: 11, fontWeight: 600, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val) => [`${val} Achievements`, 'Count']}
                  contentStyle={{ borderRadius: '12px', fontSize: '12px', border: '1px solid #e2e8f0' }}
                />
                <Bar dataKey="count" fill="#8B1A3A" radius={[8, 8, 0, 0]}>
                  {yearData.map((_, index) => (
                    <Cell key={`year-cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Achievements by Department Breakdown */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider font-display">
                Achievements by Department
              </h3>
              <p className="text-xs text-slate-500">
                {isHod
                  ? 'Authenticated student milestone records for your assigned department'
                  : 'Distribution of authenticated student milestone records across all college branches'}
              </p>
            </div>
            <Award className="w-4 h-4 text-maroon-700" />
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={departmentData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="shortName"
                  tick={{ fontSize: 11, fontWeight: 600, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val, _name, props) => [`${val} Achievements`, props.payload.name]}
                  contentStyle={{ borderRadius: '12px', fontSize: '12px', border: '1px solid #e2e8f0' }}
                />
                <Bar dataKey="count" fill="#0B2545" radius={[8, 8, 0, 0]}>
                  {departmentData.map((_, index) => (
                    <Cell key={`dept-cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Quick Access Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {!isHod && (
          <div
            onClick={() => navigate('/faculty/all-records')}
            className="p-5 bg-white border border-slate-200 rounded-2xl shadow-card hover:border-maroon-400 hover:shadow-card-hover transition cursor-pointer flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-50 text-blue-700 rounded-xl">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">All Records Master</h4>
                <p className="text-[11px] text-slate-500">Search, filter &amp; inspect</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </div>
        )}

        {isCoordinator && (
          <div
            onClick={() => navigate('/faculty/poster-templates')}
            className="p-5 bg-white border border-slate-200 rounded-2xl shadow-card hover:border-maroon-400 hover:shadow-card-hover transition cursor-pointer flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-50 text-amber-700 rounded-xl">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900">Poster Templates</h4>
                <p className="text-[11px] text-slate-500">Manage institutional themes</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </div>
        )}

        <div
          onClick={() => navigate(isHod ? '/hod/reports' : '/faculty/reports')}
          className="p-5 bg-white border border-slate-200 rounded-2xl shadow-card hover:border-maroon-400 hover:shadow-card-hover transition cursor-pointer flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-50 text-emerald-700 rounded-xl">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-900">Reports Generator</h4>
              <p className="text-[11px] text-slate-500">Export formatted Excel &amp; PDF</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </div>
      </div>
    </div>
  );
};
