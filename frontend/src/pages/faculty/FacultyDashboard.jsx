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
} from 'lucide-react';

const COLORS = ['#8B1A3A', '#D4AF37', '#0B2545', '#166534', '#78350F', '#6B21A8'];

export const FacultyDashboard = () => {
  const { role } = useAuth();
  const isHod = (role || '').toUpperCase() === 'HOD';
  const navigate = useNavigate();
  const [achievements, setAchievements] = useState([]);
  const [posters, setPosters] = useState([]);
  const [departments, setDepartments] = useState([]);

  const loadData = async () => {
    try {
      const [achs, psts, depts] = await Promise.all([
        achievementService.getAchievements(),
        posterService.getPosters(),
        userService.getDepartments(),
      ]);
      setAchievements(Array.isArray(achs) ? achs : []);
      setPosters(Array.isArray(psts) ? psts : []);
      setDepartments(Array.isArray(depts) ? depts : []);
    } catch (err) {
      console.error('Failed to load faculty dashboard:', err);
    }
  };

  useEffect(() => {
    loadData();
    window.addEventListener('vault_storage_update', loadData);
    return () => window.removeEventListener('vault_storage_update', loadData);
  }, []);

  const pending = achievements.filter(a => a.status === 'Pending').length;
  const verified = achievements.filter(a => a.status === 'Verified').length;
  const rejected = achievements.filter(a => a.status === 'Rejected').length;
  const total = achievements.length;

  // Category distribution for charts
  const categoryData = React.useMemo(() => {
    const counts = {};
    achievements.forEach(a => {
      const cat = a.category || 'Other';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [achievements]);

  // Level distribution
  const levelData = React.useMemo(() => {
    const counts = { College: 0, State: 0, National: 0, International: 0 };
    achievements.forEach(a => {
      const lvl = a.level || 'Unspecified';
      if (counts[lvl] !== undefined) counts[lvl]++;
      else counts[lvl] = 1;
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [achievements]);

  // Department distribution
  const departmentData = React.useMemo(() => {
    const counts = {};
    departments.forEach(d => {
      counts[d.dept_name] = 0;
    });
    achievements.forEach(a => {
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
  }, [achievements]);

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Faculty Control Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-maroon-900 via-maroon-800 to-slate-900 text-white p-6 sm:p-8 shadow-xl">
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-college-gold text-maroon-950 uppercase">
                {isHod ? 'HOD Departmental Console' : 'Coordinator Governance Console'}
              </span>
              <span className="text-xs text-white/75 font-medium">SMVITM Bantakal</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black font-display tracking-tight mt-1 text-white">
              {isHod ? 'Departmental Achievement Overview' : 'Achievement Verification & Poster Studio'}
            </h2>
            <p className="text-xs text-white/80 mt-1 max-w-xl leading-relaxed">
              {isHod
                ? 'Monitor departmental student achievements, verification progress, and generate accreditation-ready PDF & Excel reports.'
                : 'Authenticate student certificate submissions, manage the verification queue, design institutional victory posters, and export analytics.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isHod ? (
              <button
                onClick={() => navigate('/hod/reports')}
                className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-100 text-maroon-900 text-xs font-bold rounded-2xl shadow-lg transition transform hover:-translate-y-0.5"
              >
                <FileSpreadsheet className="w-4 h-4 text-maroon-700" />
                <span>Department Reports</span>
              </button>
            ) : (
              <>
                <button
                  onClick={() => navigate('/faculty/pending-verifications')}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-white hover:bg-slate-100 text-maroon-900 text-xs font-bold rounded-2xl shadow-lg transition transform hover:-translate-y-0.5"
                >
                  <CheckSquare className="w-4 h-4 text-maroon-700" />
                  <span>Pending Queue ({pending})</span>
                </button>
                <button
                  onClick={() => navigate('/faculty/poster-studio')}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-college-gold hover:bg-yellow-400 text-maroon-950 text-xs font-bold rounded-2xl shadow-lg transition transform hover:-translate-y-0.5"
                >
                  <Sparkles className="w-4 h-4 text-maroon-900" />
                  <span>Poster Studio</span>
                </button>
              </>
            )}
          </div>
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
          onClick={() => navigate(isHod ? '/hod/reports' : '/faculty/pending-verifications')}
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
          value={posters.length}
          subtitle="Institutional victory posters"
          icon={Sparkles}
          variant="maroon"
          onClick={() => navigate(isHod ? '/hod/reports' : '/faculty/generate-poster')}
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
              <p className="text-xs text-slate-500">Distribution across technical, sports, cultural, certifications</p>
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

        {/* Achievements by Department Breakdown */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card lg:col-span-2">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider font-display">
                Achievements by Department
              </h3>
              <p className="text-xs text-slate-500">Distribution of authenticated student milestone records across all college branches</p>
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
              <p className="text-[11px] text-slate-500">Manage 5 college themes</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </div>

        <div
          onClick={() => navigate('/faculty/reports')}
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
