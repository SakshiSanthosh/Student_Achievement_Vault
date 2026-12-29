import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { achievementService } from '../../services/achievementService';
import { reportService } from '../../services/reportService';
import { userService } from '../../services/userService';
import { exportToExcel, exportToPdf } from '../../utils/exportUtils';
import {
  filterHodDepartmentAchievements,
  getAchievementYearOptions,
  getAchievementYearValue,
  matchesAchievementYear,
  matchesDepartmentFilter,
  buildDepartmentOptions,
} from '../../utils/authSessionHelpers';
import { StatusChip } from '../../components/common/StatusChip';
import { DataTable } from '../../components/tables/DataTable';
import {
  FileSpreadsheet,
  Download,
  Filter,
  History,
  FileText,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  X,
  Users,
  RefreshCw,
} from 'lucide-react';

export const ReportsPage = () => {
  const { user } = useAuth();
  const { success, error: toastError } = useToast();

  const [achievements, setAchievements] = useState([]);
  const [reportLogs, setReportLogs] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const userRoleUpper = (user?.role || '').toUpperCase();
  const isHod = userRoleUpper === 'HOD';
  const hodDeptName = useMemo(() => {
    if (!isHod) return '';
    const found = departments.find((d) => Number(d.dept_id) === Number(user?.dept_id));
    return found?.dept_name || user?.department || '';
  }, [isHod, departments, user]);

  // Report filters
  const [category, setCategory] = useState('All');
  const [department, setDepartment] = useState('All');
  const [level, setLevel] = useState('All');
  const [status, setStatus] = useState('Verified');
  const [year, setYear] = useState('All');
  const [type, setType] = useState('All'); // 'All' | 'Individual' | 'Team'
  const [studentName, setStudentName] = useState('');
  const [usn, setUsn] = useState('');
  const [format, setFormat] = useState('PDF'); // 'PDF' | 'Excel'

  useEffect(() => {
    if (isHod && hodDeptName) {
      setDepartment(hodDeptName);
    }
  }, [isHod, hodDeptName]);

  const hodScopedAchievements = useMemo(
    () => filterHodDepartmentAchievements(achievements, user, departments),
    [achievements, user, departments]
  );

  const departmentOptions = useMemo(
    () => buildDepartmentOptions(departments, hodScopedAchievements),
    [departments, hodScopedAchievements]
  );

  const availableYears = useMemo(() => {
    return getAchievementYearOptions(hodScopedAchievements);
  }, [hodScopedAchievements]);

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [achs, logs, depts, cats] = await Promise.all([
        achievementService.getAchievements(),
        reportService.getReportLogs().catch(() => []),
        userService.getDepartments().catch(() => []),
        userService.getCategories().catch(() => []),
      ]);
      setAchievements(Array.isArray(achs) ? achs : []);
      setReportLogs(Array.isArray(logs) ? logs : []);
      setDepartments(Array.isArray(depts) ? depts : []);
      setCategories(Array.isArray(cats) ? cats : []);
    } catch (err) {
      const message = err?.message || 'Unable to load reports and audit history.';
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

  // Filtered dataset for report
  const filteredData = useMemo(() => {
    return hodScopedAchievements.filter((a) => {
      const matchCat = category === 'All' || String(a.category || '').toLowerCase() === String(category).toLowerCase();
      const matchDept = matchesDepartmentFilter(a, department, departmentOptions);
      const matchLevel = level === 'All' || String(a.level || '').toLowerCase() === String(level).toLowerCase();
      const matchStatus = status === 'All' || String(a.status || '').toLowerCase() === String(status).toLowerCase();
      const matchYear = matchesAchievementYear(a, year);
      const achType = a.type || (a.team_id || (Array.isArray(a.members) && a.members.length > 1) ? 'Team' : 'Individual');
      const matchType = type === 'All' || String(achType).toLowerCase() === String(type).toLowerCase();

      const members = Array.isArray(a.members) && a.members.length > 0
        ? a.members
        : [{ name: a.student_name, usn: a.student_usn }];

      const qName = studentName.trim().toLowerCase();
      const matchName = !qName ||
        members.some((m) => m.name && m.name.toLowerCase().includes(qName)) ||
        (a.student_name && a.student_name.toLowerCase().includes(qName)) ||
        (a.team_name && a.team_name.toLowerCase().includes(qName));

      const qUsn = usn.trim().toLowerCase();
      const matchUsn = !qUsn ||
        members.some((m) => {
          const uVal = m.usn || m.usn_or_emp_id || '';
          return uVal.toLowerCase().includes(qUsn);
        }) ||
        (a.student_usn && a.student_usn.toLowerCase().includes(qUsn));

      return matchCat && matchDept && matchLevel && matchStatus && matchYear && matchType && matchName && matchUsn;
    });
  }, [hodScopedAchievements, category, department, departmentOptions, level, status, year, type, studentName, usn]);

  const displayedLogs = useMemo(() => {
    if (userRoleUpper !== 'ADMIN') {
      return reportLogs.filter((log) => Number(log.generated_by) === Number(user?.user_id));
    }
    return reportLogs;
  }, [reportLogs, user, userRoleUpper]);

  const hasActiveFilters = Boolean(
    (!isHod && department !== 'All') ||
    category !== 'All' ||
    level !== 'All' ||
    status !== 'All' ||
    year !== 'All' ||
    type !== 'All' ||
    studentName.trim() ||
    usn.trim()
  );

  const handleClearAllFilters = () => {
    setCategory('All');
    setDepartment(isHod && hodDeptName ? hodDeptName : 'All');
    setLevel('All');
    setStatus('All');
    setYear('All');
    setType('All');
    setStudentName('');
    setUsn('');
  };

  const handleGenerateAndDownload = async () => {
    if (filteredData.length === 0) {
      toastError('No records match the selected report criteria.');
      return;
    }

    const deptDisplay = department === 'All' ? 'All Departments' : department;
    const reportTitle = `SMVITM - Student Achievement Report (${deptDisplay})`;
    const filename = `SMVITM_Student_Achievement_Report_${category}_${status}`;

    try {
      if (format === 'Excel') {
        exportToExcel(filteredData, filename, deptDisplay);
      } else {
        exportToPdf(filteredData, filename, reportTitle, deptDisplay);
      }
    } catch (exportErr) {
      toastError(exportErr?.message || `Failed to export ${format} report.`);
      return;
    }

    try {
      await reportService.logReport(
        {
          filters: {
            category,
            department,
            level,
            status,
            year,
            type,
            studentName: studentName.trim(),
            usn: usn.trim(),
          },
          format,
          record_count: filteredData.length,
        },
        user
      );
      await loadData();
    } catch (err) {
      console.warn('Report audit log notice:', err.message);
    }

    success(`Generated and downloaded ${format} report (${filteredData.length} records).`);
  };

  const columns = [
    {
      header: 'Type',
      key: 'type',
      sortable: true,
      render: (row) => {
        const isTeam = row.type === 'Team';
        return (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
              isTeam
                ? 'bg-purple-100 text-purple-800 border border-purple-200'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            {isTeam ? (row.team_name ? `Team (${row.team_name})` : 'Team') : 'Individual'}
          </span>
        );
      },
    },
    {
      header: 'Student(s)',
      key: 'student_name',
      sortable: true,
      render: (row) => {
        const members = Array.isArray(row.members) && row.members.length > 0
          ? row.members
          : [{ name: row.student_name, usn: row.student_usn }];
        return (
          <div className="max-w-xs">
            <span className="font-bold text-slate-900 block leading-tight">
              {members.map((m) => m.name).join(', ')}
            </span>
            {row.type === 'Team' && row.team_name && (
              <span className="text-[10px] text-purple-700 font-semibold block mt-0.5">
                {row.team_name}
              </span>
            )}
          </div>
        );
      },
    },
    {
      header: 'USN(s)',
      key: 'student_usn',
      sortable: true,
      render: (row) => {
        const members = Array.isArray(row.members) && row.members.length > 0
          ? row.members
          : [{ name: row.student_name, usn: row.student_usn }];
        const usns = members.map((m) => m.usn || m.usn_or_emp_id).filter(Boolean).join(', ');
        return (
          <span className="text-[11px] font-mono text-slate-600 block max-w-xs break-words">
            {usns || row.student_usn}
          </span>
        );
      },
    },
    {
      header: 'Department',
      key: 'student_dept',
      sortable: true,
      render: (row) => <span className="text-slate-600 text-[11px]">{row.student_dept}</span>,
    },
    {
      header: 'Achievement Title',
      key: 'title',
      sortable: true,
      render: (row) => <span className="font-semibold text-slate-800 line-clamp-2">{row.title}</span>,
    },
    {
      header: 'Category',
      key: 'category',
      sortable: true,
      render: (row) => <span className="text-slate-600 font-medium">{row.category}</span>,
    },
    {
      header: 'Level',
      key: 'level',
      sortable: true,
      render: (row) => <span className="text-slate-600 font-medium">{row.level}</span>,
    },
    {
      header: 'Position',
      key: 'position',
      sortable: true,
      render: (row) => <span className="font-medium text-maroon-700">{row.position}</span>,
    },
    {
      header: 'Year',
      key: 'achievement_year',
      sortable: true,
      render: (row) => (
        <span className="text-slate-600 font-mono text-[11px] font-semibold">
          {getAchievementYearValue(row)}
        </span>
      ),
    },
    {
      header: 'Date',
      key: 'achievement_date',
      sortable: true,
      render: (row) => <span className="text-slate-500 font-mono text-[11px]">{row.achievement_date || 'Unknown'}</span>,
    },
    {
      header: 'Status',
      key: 'status',
      sortable: true,
      render: (row) => <StatusChip status={row.status} size="sm" />,
    },
  ];

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
            Reports &amp; Accreditation Generator
          </h2>
          <p className="text-xs text-slate-500">
            Generate and download institutional data exports for NAAC, NBA, and departmental audits
          </p>
        </div>
      </div>

      {/* Report Configuration Card */}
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
          <span>Loading institutional report data...</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 shadow-card space-y-6">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-sm font-bold text-slate-900 font-display">
          <Filter className="w-4 h-4 text-maroon-700" />
          <span>Report Criteria &amp; Target Format</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Department */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700">
                Department
              </label>
              {isHod && hodDeptName && (
                <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                  HOD Scoped
                </span>
              )}
            </div>
            <select
              value={department}
              disabled={isHod}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden disabled:opacity-75 disabled:cursor-not-allowed"
            >
              {!isHod && <option value="All">All Departments</option>}
              {departmentOptions.map((d) => (
                <option key={d.dept_id || d.dept_name} value={d.dept_name}>{d.dept_name}</option>
              ))}
            </select>
          </div>

          {/* Category */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Achievement Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_name}>{c.category_name}</option>
              ))}
            </select>
          </div>

          {/* Level */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Event Level
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            >
              <option value="All">All Levels</option>
              <option value="College">College</option>
              <option value="State">State</option>
              <option value="National">National</option>
              <option value="International">International</option>
            </select>
          </div>

          {/* Status */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Verification Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            >
              <option value="All">All Statuses</option>
              <option value="Verified">Verified Only (Accreditation Ready)</option>
              <option value="Pending">Pending Only</option>
              <option value="Rejected">Rejected Only</option>
            </select>
          </div>

          {/* Achievement Year */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Achievement Year
            </label>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            >
              <option value="All">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>{yr}</option>
              ))}
            </select>
          </div>

          {/* Participation Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Participation Type
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            >
              <option value="All">All Types</option>
              <option value="Individual">Individual</option>
              <option value="Team">Team</option>
            </select>
          </div>

          {/* Student Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Student Name
            </label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="Filter by student or team member name..."
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            />
          </div>

          {/* USN */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              USN
            </label>
            <input
              type="text"
              value={usn}
              onChange={(e) => setUsn(e.target.value)}
              placeholder="Filter by USN (matches any member)..."
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden font-mono"
            />
          </div>

          {/* Format selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Export Document Format
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFormat('PDF')}
                className={`flex-1 py-2 text-xs font-bold rounded-xl border transition flex items-center justify-center gap-1.5 ${
                  format === 'PDF'
                    ? 'border-maroon-700 bg-maroon-50 text-maroon-700 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>PDF Document</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat('Excel')}
                className={`flex-1 py-2 text-xs font-bold rounded-xl border transition flex items-center justify-center gap-1.5 ${
                  format === 'Excel'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-xs'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel Spreadsheet</span>
              </button>
            </div>
          </div>
        </div>

        {/* Generate CTA Bar */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-slate-600">
            Matching records for export:{' '}
            <strong className="text-maroon-700 text-sm font-extrabold">{filteredData.length}</strong> items
          </div>

          <button
            type="button"
            onClick={handleGenerateAndDownload}
            disabled={filteredData.length === 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Generate &amp; Download {format}</span>
          </button>
        </div>
      </div>

      {/* Live Data Preview Table with Pagination, Sorting & Active Chips */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 font-display">
            Filtered Report Records ({filteredData.length})
          </h3>
          <span className="text-xs text-slate-400">Sort columns or navigate pages</span>
        </div>

        {/* Active Filter Chips */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-50 border border-slate-200 rounded-2xl animate-fadeIn">
            <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-maroon-700" />
              Active Filters:
            </span>
            {!isHod && department !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 shadow-xs">
                Dept: {department}
                <button type="button" onClick={() => setDepartment('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {category !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 shadow-xs">
                Category: {category}
                <button type="button" onClick={() => setCategory('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {level !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 shadow-xs">
                Level: {level}
                <button type="button" onClick={() => setLevel('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {status !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 shadow-xs">
                Status: {status}
                <button type="button" onClick={() => setStatus('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {year !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 shadow-xs">
                Year: {year}
                <button type="button" onClick={() => setYear('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {type !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 shadow-xs">
                Type: {type}
                <button type="button" onClick={() => setType('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {studentName.trim() && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 shadow-xs">
                Name: "{studentName.trim()}"
                <button type="button" onClick={() => setStudentName('')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {usn.trim() && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 shadow-xs">
                USN: "{usn.trim()}"
                <button type="button" onClick={() => setUsn('')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="ml-auto text-xs font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2.5 py-1 rounded-lg transition cursor-pointer"
            >
              Clear all filters
            </button>
          </div>
        )}

        <DataTable
          columns={columns}
          data={filteredData}
          pageSize={10}
          searchPlaceholder="Search within filtered report records..."
          emptyMessage="No achievement records match the selected report criteria."
        />
      </div>

      {/* History of Generated / Downloaded Reports */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-sm font-bold text-slate-900 font-display">
          <History className="w-4 h-4 text-maroon-700" />
          <span>
            {isHod ? 'Audit History of Downloaded Reports' : 'Audit History of Generated Reports'} ({displayedLogs.length})
          </span>
        </div>

        {displayedLogs.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {displayedLogs.map((log) => (
              <div key={log.report_id} className="py-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                      log.format === 'Excel'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-maroon-50 text-maroon-700 border border-maroon-200'
                    }`}
                  >
                    {log.format === 'Excel' ? 'XLS' : 'PDF'}
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">
                      {log.filters_used?.category || 'All'} Category • {log.record_count ?? 0} Records
                      {log.filters_used?.type && log.filters_used.type !== 'All' && (
                        <span className="text-purple-700 font-semibold ml-1.5">• Type: {log.filters_used.type}</span>
                      )}
                      {log.filters_used?.studentName && (
                        <span className="text-slate-700 font-normal ml-1.5">• Name: "{log.filters_used.studentName}"</span>
                      )}
                      {log.filters_used?.usn && (
                        <span className="text-slate-700 font-normal ml-1.5">• USN: "{log.filters_used.usn}"</span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {isHod ? 'Downloaded' : 'Generated'} by {log.faculty_name || 'Staff Member'} on {new Date(log.generated_at).toLocaleString()}
                    </p>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 font-mono">
                  {log.report_id}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 py-4 text-center">
            No downloaded reports in your audit history yet.
          </p>
        )}
      </div>
    </div>
  );
};
