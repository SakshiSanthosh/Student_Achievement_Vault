import React, { useState, useEffect, useMemo } from 'react';
import { achievementService } from '../../services/achievementService';
import { userService } from '../../services/userService';
import { DataTable } from '../../components/tables/DataTable';
import { StatusChip } from '../../components/common/StatusChip';
import { CertificateViewer } from '../../components/certificates/CertificateViewer';
import { exportToExcel, exportToPdf } from '../../utils/exportUtils';
import { useToast } from '../../context/ToastContext';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  getAchievementYearOptions,
  getAchievementYearValue,
  matchesAchievementYear,
  matchesDepartmentFilter,
  buildDepartmentOptions,
} from '../../utils/authSessionHelpers';
import {
  Search,
  Filter,
  FileSpreadsheet,
  Download,
  X,
  Eye,
  Calendar,
  Layers,
  Award,
  Users,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react';

export const AllRecordsPage = () => {
  const { success, error: toastError } = useToast();
  const [achievements, setAchievements] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [nameFilter, setNameFilter] = useState('');
  const [usnFilter, setUsnFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('All'); // 'All' | 'Individual' | 'Team'
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [levelFilter, setLevelFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [yearFilter, setYearFilter] = useState('All');

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [achs, depts, cats] = await Promise.all([
        achievementService.getAchievements(),
        userService.getDepartments().catch(() => []),
        userService.getCategories().catch(() => []),
      ]);
      setAchievements(Array.isArray(achs) ? achs : []);
      setDepartments(Array.isArray(depts) ? depts : []);
      setCategories(Array.isArray(cats) ? cats : []);
    } catch (err) {
      const message = err?.message || 'Unable to load achievement records.';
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

  const departmentOptions = useMemo(
    () => buildDepartmentOptions(departments, achievements),
    [departments, achievements]
  );

  const availableYears = useMemo(() => getAchievementYearOptions(achievements), [achievements]);

  const filteredData = useMemo(() => {
    return achievements.filter((a) => {
      const members = Array.isArray(a.members) && a.members.length > 0
        ? a.members
        : [{ name: a.student_name, usn: a.student_usn }];

      // Keyword search
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        (a.title && a.title.toLowerCase().includes(q)) ||
        (a.student_name && a.student_name.toLowerCase().includes(q)) ||
        (a.student_usn && a.student_usn.toLowerCase().includes(q)) ||
        (a.team_name && a.team_name.toLowerCase().includes(q)) ||
        (a.description && a.description.toLowerCase().includes(q)) ||
        members.some((m) =>
          (m.name && m.name.toLowerCase().includes(q)) ||
          ((m.usn || m.usn_or_emp_id) && (m.usn || m.usn_or_emp_id).toLowerCase().includes(q))
        );

      // Student Name filter (partial, case-insensitive, matches ANY member)
      const qName = nameFilter.trim().toLowerCase();
      const matchName =
        !qName ||
        members.some((m) => m.name && m.name.toLowerCase().includes(qName)) ||
        (a.student_name && a.student_name.toLowerCase().includes(qName)) ||
        (a.team_name && a.team_name.toLowerCase().includes(qName));

      // USN filter (partial, case-insensitive, matches ANY member)
      const qUsn = usnFilter.trim().toLowerCase();
      const matchUsn =
        !qUsn ||
        members.some((m) => {
          const uVal = m.usn || m.usn_or_emp_id || '';
          return uVal.toLowerCase().includes(qUsn);
        }) ||
        (a.student_usn && a.student_usn.toLowerCase().includes(qUsn));

      // Type filter
      const achType = a.type || (a.team_id || (Array.isArray(a.members) && a.members.length > 1) ? 'Team' : 'Individual');
      const matchType = typeFilter === 'All' || String(achType).toLowerCase() === String(typeFilter).toLowerCase();

      // Other standard dropdowns
      const matchStatus = statusFilter === 'All' || String(a.status || '').toLowerCase() === String(statusFilter).toLowerCase();
      const matchCategory = categoryFilter === 'All' || String(a.category || '').toLowerCase() === String(categoryFilter).toLowerCase();
      const matchLevel = levelFilter === 'All' || String(a.level || '').toLowerCase() === String(levelFilter).toLowerCase();
      const matchDept = matchesDepartmentFilter(a, deptFilter, departmentOptions);
      const matchYear = matchesAchievementYear(a, yearFilter);

      return matchSearch && matchName && matchUsn && matchType && matchStatus && matchCategory && matchLevel && matchDept && matchYear;
    });
  }, [achievements, search, nameFilter, usnFilter, typeFilter, statusFilter, categoryFilter, levelFilter, deptFilter, departmentOptions, yearFilter]);

  const hasActiveFilters = Boolean(
    search.trim() ||
    nameFilter.trim() ||
    usnFilter.trim() ||
    typeFilter !== 'All' ||
    statusFilter !== 'All' ||
    categoryFilter !== 'All' ||
    levelFilter !== 'All' ||
    deptFilter !== 'All' ||
    yearFilter !== 'All'
  );

  const handleClearAllFilters = () => {
    setSearch('');
    setNameFilter('');
    setUsnFilter('');
    setTypeFilter('All');
    setStatusFilter('All');
    setCategoryFilter('All');
    setLevelFilter('All');
    setDeptFilter('All');
    setYearFilter('All');
  };

  const handleExportExcel = () => {
    if (filteredData.length === 0) {
      toastError('No records match your current filters to export.');
      return;
    }
    try {
      const deptDisplay = deptFilter === 'All' ? 'All Departments' : deptFilter;
      exportToExcel(filteredData, 'SMVITM_All_Achievements', deptDisplay);
      success(`Exported ${filteredData.length} records to Excel.`);
    } catch (err) {
      toastError(err?.message || 'Failed to export Excel report.');
    }
  };

  const handleExportPdf = () => {
    if (filteredData.length === 0) {
      toastError('No records match your current filters to export.');
      return;
    }
    try {
      const deptDisplay = deptFilter === 'All' ? 'All Departments' : deptFilter;
      exportToPdf(filteredData, 'SMVITM_All_Achievements', `SMVITM - Student Achievement Report (${deptDisplay})`, deptDisplay);
      success(`Generated and downloaded PDF report.`);
    } catch (err) {
      toastError(err?.message || 'Failed to generate PDF report.');
    }
  };

  const columns = [
    {
      header: 'Student / Team',
      key: 'student_name',
      sortable: true,
      render: (row) => {
        const isTeam = row.type === 'Team';
        const members = Array.isArray(row.members) && row.members.length > 0
          ? row.members
          : [{ name: row.student_name, usn: row.student_usn, photo_url: row.student_photo }];

        if (isTeam) {
          return (
            <div className="flex items-center gap-3">
              {/* Avatar Stack */}
              <div className="flex -space-x-2.5 overflow-hidden shrink-0">
                {members.slice(0, 3).map((m, idx) => (
                  <UserAvatar
                    key={idx}
                    src={m.photo_url || row.student_photo}
                    name={m.name}
                    className="inline-block w-8 h-8 rounded-full ring-2 ring-white shadow-xs"
                  />
                ))}
                {members.length > 3 && (
                  <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold ring-2 ring-white flex items-center justify-center shrink-0">
                    +{members.length - 3}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-slate-900 leading-tight">
                    {row.team_name || 'Team Achievement'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                    Team ({members.length})
                  </span>
                </div>
                <span className="text-[10px] text-slate-500 block truncate">
                  Lead: {row.student_name} ({row.student_usn})
                </span>
              </div>
            </div>
          );
        }

        return (
          <div className="flex items-center gap-2.5">
            <UserAvatar
              src={row.student_photo}
              name={row.student_name}
              className="w-8 h-8 rounded-full ring-1 ring-slate-200"
            />
            <div>
              <span className="font-bold text-slate-900 block leading-tight">{row.student_name}</span>
              <span className="text-[10px] text-slate-500 font-mono">{row.student_usn}</span>
            </div>
          </div>
        );
      },
    },
    {
      header: 'Department',
      key: 'student_dept',
      sortable: true,
      render: (row) => {
        const isTeam = row.type === 'Team' || Boolean(row.team_id);
        const memberDepts = isTeam && Array.isArray(row.members)
          ? row.members.map(m => m.department || m.dept).filter(Boolean)
          : [];
        const uniqueDepts = Array.from(new Set([row.student_dept, ...memberDepts].filter(Boolean)));
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-700">
            {uniqueDepts.length > 0 ? uniqueDepts.join(', ') : '—'}
          </span>
        );
      },
    },
    {
      header: 'Title',
      key: 'title',
      sortable: true,
      render: (row) => (
        <span className="font-semibold text-slate-800 line-clamp-1 max-w-xs">{row.title}</span>
      ),
    },
    {
      header: 'Category',
      key: 'category',
      sortable: true,
      render: (row) => (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
          {row.category}
        </span>
      ),
    },
    {
      header: 'Level',
      key: 'level',
      sortable: true,
    },
    {
      header: 'Position',
      key: 'position',
      sortable: true,
      render: (row) => <span className="font-semibold text-maroon-700">{row.position}</span>,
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
    {
      header: 'Actions',
      key: 'actions',
      className: 'text-right',
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelectedRecord(row)}
          className="p-1.5 text-maroon-700 hover:bg-maroon-50 rounded-lg transition cursor-pointer"
          title="Inspect Record & Evidence"
        >
          <Eye className="w-4 h-4" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
            All Records Master Registry
          </h2>
          <p className="text-xs text-slate-500">
            Search, filter, inspect, and export all collegiate student milestone archives
          </p>
        </div>

        {/* Export Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel Export</span>
          </button>
          <button
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>PDF Export</span>
          </button>
        </div>
      </div>

      {/* Multi-Filters Bar */}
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
          <span>Loading achievement records...</span>
        </div>
      )}

      <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Keyword Search */}
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search candidate name, USN, or title..."
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Student Name Filter */}
          <div className="w-full sm:w-48">
            <input
              type="text"
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              placeholder="Filter by Student Name..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            />
          </div>

          {/* USN Filter */}
          <div className="w-full sm:w-40">
            <input
              type="text"
              value={usnFilter}
              onChange={(e) => setUsnFilter(e.target.value)}
              placeholder="Filter by USN..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden font-mono"
            />
          </div>

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-hidden"
          >
            <option value="All">All Types</option>
            <option value="Individual">Individual</option>
            <option value="Team">Team</option>
          </select>

          {/* Status */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-hidden"
          >
            <option value="All">All Statuses</option>
            <option value="Verified">Verified Only</option>
            <option value="Pending">Pending Only</option>
            <option value="Rejected">Rejected Only</option>
          </select>

          {/* Category */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-hidden"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c.category_id} value={c.category_name}>{c.category_name}</option>
            ))}
          </select>

          {/* Level */}
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-hidden"
          >
            <option value="All">All Levels</option>
            <option value="College">College</option>
            <option value="State">State</option>
            <option value="National">National</option>
            <option value="International">International</option>
          </select>

          {/* Department */}
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-hidden"
          >
            <option value="All">All Departments</option>
            {departmentOptions.map((d) => (
              <option key={d.dept_id || d.dept_name} value={d.dept_name}>{d.dept_name}</option>
            ))}
          </select>

          {/* Achievement Year */}
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filter by achievement year"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium focus:outline-hidden"
          >
            <option value="All">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>
        </div>

        {/* Removable Active Filter Chips & Clear Button */}
        {hasActiveFilters && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-500 mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-maroon-700" />
              Active Filters:
            </span>
            {search.trim() && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                Keyword: "{search.trim()}"
                <button type="button" onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {nameFilter.trim() && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                Name: "{nameFilter.trim()}"
                <button type="button" onClick={() => setNameFilter('')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {usnFilter.trim() && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                USN: "{usnFilter.trim()}"
                <button type="button" onClick={() => setUsnFilter('')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {typeFilter !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-50 border border-purple-200 rounded-lg text-purple-800 font-semibold">
                Type: {typeFilter}
                <button type="button" onClick={() => setTypeFilter('All')} className="text-purple-400 hover:text-purple-800 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {statusFilter !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                Status: {statusFilter}
                <button type="button" onClick={() => setStatusFilter('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {categoryFilter !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                Category: {categoryFilter}
                <button type="button" onClick={() => setCategoryFilter('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {levelFilter !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                Level: {levelFilter}
                <button type="button" onClick={() => setLevelFilter('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {deptFilter !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                Dept: {deptFilter}
                <button type="button" onClick={() => setDeptFilter('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {yearFilter !== 'All' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-slate-700">
                Year: {yearFilter}
                <button type="button" onClick={() => setYearFilter('All')} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            <button
              onClick={handleClearAllFilters}
              className="ml-auto text-xs font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2.5 py-1 rounded-lg transition cursor-pointer"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* Interactive Data Table */}
      <DataTable
        columns={columns}
        data={filteredData}
        pageSize={10}
        emptyMessage="No achievement records match your search criteria."
      />

      {/* Record Detail Drawer / Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-4xl max-h-[90vh] bg-white rounded-3xl shadow-modal border border-slate-200 overflow-hidden flex flex-col animate-scaleUp">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={selectedRecord.student_photo}
                  alt={selectedRecord.student_name}
                  className="w-10 h-10 rounded-full object-cover ring-2 ring-maroon-700 shrink-0"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 leading-tight">
                      {selectedRecord.title}
                    </h3>
                    {selectedRecord.type === 'Team' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                        Team Record
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedRecord.type === 'Team'
                      ? `Team: ${selectedRecord.team_name || 'Collaborative'} • Submitted by Lead ${selectedRecord.student_name} (${selectedRecord.student_usn})`
                      : `Candidate: ${selectedRecord.student_name} (${selectedRecord.student_usn}) • ${selectedRecord.student_dept}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedRecord(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {/* Team Members List (If Team record) */}
              {selectedRecord.type === 'Team' && Array.isArray(selectedRecord.members) && selectedRecord.members.length > 0 && (
                <div className="p-4 bg-purple-50/60 border border-purple-200 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {selectedRecord.members.map((m, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2.5 p-2.5 bg-white rounded-xl border border-purple-100 shadow-2xs"
                      >
                        <img
                          src={m.photo_url || selectedRecord.student_photo}
                          alt={m.name}
                          className="w-8 h-8 rounded-full object-cover ring-1 ring-purple-300 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 truncate block">
                              {m.name}
                            </span>
                            {m.is_lead && (
                              <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[9px] font-extrabold rounded">
                                Lead
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 block">
                            {m.usn || m.usn_or_emp_id}
                          </span>
                          <span className="text-[10px] text-slate-500 truncate block">
                            {m.department}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Grid Metadata */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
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
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Event Date (Year)</span>
                  <span className="font-semibold text-slate-800">
                    {selectedRecord.achievement_date || 'Unknown'} ({getAchievementYearValue(selectedRecord)})
                  </span>
                </div>
              </div>

              {selectedRecord.description && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">Description</h4>
                  <p className="text-xs text-slate-600 bg-white p-3 rounded-xl border border-slate-200 leading-relaxed">
                    {selectedRecord.description}
                  </p>
                </div>
              )}

              {/* Event Photo & Certificate Evidence Side-by-Side or Stacked */}
              <div className="space-y-4">
                {((selectedRecord.additional_picture_urls && selectedRecord.additional_picture_urls.length > 0) || selectedRecord.event_photo_url) && (
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-maroon-700" />
                      <span>Additional Pictures / Prize Photos ({(selectedRecord.additional_picture_urls?.length) || 1})</span>
                    </h4>
                    <div className="bg-slate-900 rounded-2xl p-3 flex flex-wrap items-center justify-center gap-3 overflow-hidden border border-slate-200">
                      {(selectedRecord.additional_picture_urls && selectedRecord.additional_picture_urls.length > 0
                        ? selectedRecord.additional_picture_urls
                        : [selectedRecord.event_photo_url]
                      ).map((pic, pIdx) => (
                        <img
                          key={pIdx}
                          src={pic}
                          alt={`Event ceremony ${pIdx + 1}`}
                          className="max-h-60 max-w-[280px] w-auto object-contain rounded-xl border border-slate-700"
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-2">Certificate Document Evidence</h4>
                  <CertificateViewer
                    certificateUrl={selectedRecord.certificate_url}
                    certificateUrls={selectedRecord.certificate_urls || (selectedRecord.certificate_url ? [selectedRecord.certificate_url] : [])}
                    certificateName={selectedRecord.certificate_name}
                    studentName={selectedRecord.student_name}
                    title={selectedRecord.title}
                    allowDownload={true}
                  />
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <StatusChip status={selectedRecord.status} />
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-2 border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
