import React, { useState, useEffect, useMemo } from 'react';
import { userService } from '../../services/userService';
import { useToast } from '../../context/ToastContext';
import { DataTable } from '../../components/tables/DataTable';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { UserAvatar } from '../../components/common/UserAvatar';
import {
  Users,
  UserPlus,
  Edit,
  KeyRound,
  Shield,
  CheckCircle,
  XCircle,
  Search,
  Filter,
  X,
  Lock,
  Building2,
  RefreshCw,
} from 'lucide-react';

export const ManageUsersPage = () => {
  const { success, error: toastError } = useToast();
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [coordAssignments, setCoordAssignments] = useState([]);
  const [eligibleCoordinators, setEligibleCoordinators] = useState([]);
  const [selectedCoordinatorByCat, setSelectedCoordinatorByCat] = useState({});
  const [assigningCategory, setAssigningCategory] = useState(null);
  const [newDeptName, setNewDeptName] = useState('');
  const [savingDept, setSavingDept] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    usn_or_emp_id: '',
    email: '',
    role: 'STUDENT',
    dept_id: 2,
    department: 'AI-DS',
    year_of_study: '1',
  });

  // Confirm dialog state (for Deactivate or Reset Password)
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    actionType: null, // 'TOGGLE_STATUS' | 'RESET_PASSWORD'
    targetUser: null,
  });

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [userList, deptList, assignments, eligible] = await Promise.all([
        userService.getUsers(),
        userService.getDepartments(),
        userService.getCoordinatorCategories().catch(() => []),
        userService.getEligibleCoordinators().catch(() => []),
      ]);
      setUsers(Array.isArray(userList) ? userList : []);
      if (Array.isArray(deptList) && deptList.length > 0) {
        setDepartments(deptList);
      }
      setCoordAssignments(Array.isArray(assignments) ? assignments : []);
      setEligibleCoordinators(Array.isArray(eligible) ? eligible : []);
    } catch (err) {
      const message = err?.message || 'Unable to load users.';
      setLoadError(message);
      toastError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleAssignCoordinator = async (categoryId) => {
    const coordinatorId = selectedCoordinatorByCat[categoryId];
    if (!coordinatorId) {
      toastError('Please select a staff member to assign.');
      return;
    }
    setAssigningCategory(categoryId);
    try {
      await userService.assignCoordinatorCategory(categoryId, coordinatorId);
      success('Coordinator category assignment updated.');
      await loadData();
    } catch (err) {
      toastError(err.message || 'Unable to assign coordinator.');
    } finally {
      setAssigningCategory(null);
    }
  };

  const handleUnassignCoordinator = async (categoryId) => {
    setAssigningCategory(categoryId);
    try {
      await userService.removeCoordinatorAssignment(categoryId);
      success('Coordinator assignment removed.');
      await loadData();
    } catch (err) {
      toastError(err.message || 'Unable to remove assignment.');
    } finally {
      setAssigningCategory(null);
    }
  };

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    if (!newDeptName.trim()) {
      toastError('Department name is required.');
      return;
    }
    setSavingDept(true);
    try {
      await userService.createDepartment(newDeptName.trim());
      setNewDeptName('');
      success('Department added successfully.');
      await loadData();
    } catch (err) {
      toastError(err.message || 'Failed to add department.');
    } finally {
      setSavingDept(false);
    }
  };

  useEffect(() => {
    loadData();
    window.addEventListener('vault_storage_update', loadData);
    return () => window.removeEventListener('vault_storage_update', loadData);
  }, []);

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const matchSearch =
        !search.trim() ||
        (u.name && u.name.toLowerCase().includes(search.toLowerCase())) ||
        (u.usn_or_emp_id && u.usn_or_emp_id.toLowerCase().includes(search.toLowerCase())) ||
        (u.email && u.email.toLowerCase().includes(search.toLowerCase()));

      const matchRole = roleFilter === 'All' || u.role === roleFilter;
      const matchDept = deptFilter === 'All' || (u.department || u.dept_name) === deptFilter;
      const matchStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Active' ? u.is_active : !u.is_active);

      return matchSearch && matchRole && matchDept && matchStatus;
    });
  }, [users, search, roleFilter, deptFilter, statusFilter]);

  const handleOpenAdd = () => {
    setEditingUser(null);
    const defaultDept = departments[0] || { dept_id: 2, dept_name: 'AI-DS' };
    setFormData({
      name: '',
      usn_or_emp_id: '',
      email: '',
      role: 'STUDENT',
      dept_id: defaultDept.dept_id,
      department: defaultDept.dept_name,
      year_of_study: '1',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (user) => {
    setEditingUser(user);
    const matchedDept = departments.find(d => d.dept_id === user.dept_id || d.dept_name === user.department) || departments[0];
    setFormData({
      name: user.name,
      usn_or_emp_id: user.usn_or_emp_id || '',
      email: user.email || '',
      role: user.role,
      dept_id: matchedDept?.dept_id || user.dept_id || 2,
      department: matchedDept?.dept_name || user.department || 'AI-DS',
      year_of_study: String(user.year_of_study || '1'),
    });
    setIsModalOpen(true);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.usn_or_emp_id.trim()) {
      toastError('Please complete all required user fields.');
      return;
    }

    try {
      if (editingUser) {
        await userService.updateUser(editingUser.user_id, {
          name: formData.name.trim(),
          usn_or_emp_id: formData.usn_or_emp_id.trim().toUpperCase(),
          email: formData.email.trim().toLowerCase(),
          role: formData.role,
          dept_id: Number(formData.dept_id) || 2,
          year_of_study: formData.role === 'STUDENT' ? Number(formData.year_of_study) : null,
        });
        success(`User ${formData.name} updated successfully!`);
      } else {
        await userService.createUser({
          name: formData.name.trim(),
          usn_or_emp_id: formData.usn_or_emp_id.trim().toUpperCase(),
          email: formData.email.trim().toLowerCase(),
          role: formData.role,
          dept_id: Number(formData.dept_id) || 2,
          year_of_study: formData.role === 'STUDENT' ? Number(formData.year_of_study) : null,
        });
        success(`User ${formData.name} provisioned successfully.`);
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      toastError(err.message || 'Operation failed.');
    }
  };

  const handleConfirmAction = async () => {
    const { actionType, targetUser } = confirmModal;
    if (!targetUser) return;

    try {
      if (actionType === 'TOGGLE_STATUS') {
        await userService.toggleUserStatus(targetUser.user_id);
        success(`User ${targetUser.name} is now ${targetUser.is_active ? 'Deactivated' : 'Activated'}.`);
      } else if (actionType === 'RESET_PASSWORD') {
        await userService.adminResetPassword(targetUser.user_id, 'Password@123');
        success(`Password reset for ${targetUser.name}: Password@123`);
      }
      setConfirmModal({ isOpen: false, actionType: null, targetUser: null });
      await loadData();
    } catch (err) {
      toastError(err.message || 'Action failed.');
    }
  };

  const columns = [
    {
      header: 'User',
      key: 'name',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-3">
          <UserAvatar
            src={String(row.role || '').toUpperCase() === 'STUDENT' ? row.photo_url : null}
            name={row.name}
            className="w-8 h-8 rounded-full ring-1 ring-slate-200"
          />
          <div>
            <span className="font-bold text-slate-900 block leading-tight">{row.name}</span>
            <span className="text-[11px] text-slate-500 font-mono">{row.usn_or_emp_id}</span>
          </div>
        </div>
      ),
    },
    {
      header: 'Email',
      key: 'email',
      sortable: true,
      render: (row) => <span className="font-mono text-slate-600">{row.email}</span>,
    },
    {
      header: 'Role',
      key: 'role',
      sortable: true,
      render: (row) => {
        const roleStyles = {
          STUDENT: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          COORDINATOR: 'bg-maroon-50 text-maroon-800 border-maroon-200',
          FACULTY: 'bg-slate-100 text-slate-600 border-slate-200',
          HOD: 'bg-blue-50 text-blue-800 border-blue-200',
          ADMIN: 'bg-purple-50 text-purple-800 border-purple-200',
        }[row.role] || 'bg-slate-100 text-slate-800';

        const roleDisplay = row.role === 'FACULTY' ? 'FACULTY (No Access)' : row.role;

        return (
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${roleStyles}`}>
            {roleDisplay}
          </span>
        );
      },
    },
    {
      header: 'Department',
      key: 'department',
      sortable: true,
      render: (row) => <span className="text-slate-700 text-xs">{row.department}</span>,
    },
    {
      header: 'Status',
      key: 'is_active',
      sortable: true,
      render: (row) => (
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
            row.is_active
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {row.is_active ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      header: 'Actions',
      key: 'actions',
      className: 'text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => handleOpenEdit(row)}
            className="p-1.5 text-slate-500 hover:text-maroon-700 hover:bg-slate-100 rounded-lg transition"
            title="Edit User"
          >
            <Edit className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              setConfirmModal({
                isOpen: true,
                actionType: 'RESET_PASSWORD',
                targetUser: row,
              })
            }
            className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition"
            title="Reset Password"
          >
            <KeyRound className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              setConfirmModal({
                isOpen: true,
                actionType: 'TOGGLE_STATUS',
                targetUser: row,
              })
            }
            className={`p-1.5 rounded-lg transition ${
              row.is_active
                ? 'text-rose-600 hover:bg-rose-50'
                : 'text-emerald-600 hover:bg-emerald-50'
            }`}
            title={row.is_active ? 'Deactivate Account' : 'Activate Account'}
          >
            {row.is_active ? <XCircle className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display">
            Manage Institutional Users
          </h2>
          <p className="text-xs text-slate-500">
            Provision user accounts, configure role permissions, and handle security credentials
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Provision New User</span>
        </button>
      </div>

      {/* Filters Bar */}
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
          <span>Loading user directory and coordinator assignments...</span>
        </div>
      )}

      <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-xs flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px]">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user name, USN/Emp ID, or email..."
              className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            />
          </div>
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
        >
          <option value="All">All Roles</option>
          <option value="STUDENT">Student Only</option>
          <option value="COORDINATOR">Coordinator Only</option>
          <option value="HOD">HOD Only</option>
          <option value="ADMIN">Admin Only</option>
          <option value="FACULTY">Faculty (No Access)</option>
        </select>

        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          aria-label="Filter users by department"
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
        >
          <option value="All">All Departments</option>
          {departments.map((d) => (
            <option key={d.dept_id} value={d.dept_name}>{d.dept_name}</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium"
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active Only</option>
          <option value="Inactive">Inactive Only</option>
        </select>

        {(search || roleFilter !== 'All' || deptFilter !== 'All' || statusFilter !== 'All') && (
          <button
            onClick={() => {
              setSearch('');
              setRoleFilter('All');
              setDeptFilter('All');
              setStatusFilter('All');
            }}
            className="text-xs text-rose-600 hover:bg-rose-50 px-2 py-1.5 rounded-lg transition"
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={filteredUsers}
        pageSize={10}
        emptyMessage="No institutional users match your query."
      />

      {/* Coordinator Category Assignments */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-black text-slate-900 font-display flex items-center gap-2">
              <Shield className="w-4 h-4 text-maroon-700" />
              <span>Coordinator Category Assignments</span>
            </h3>
            <p className="text-xs text-slate-500">
              Assign active Coordinator/Faculty accounts to verify specific achievement categories.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {coordAssignments.map((item) => (
            <div
              key={item.category_id}
              className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900">{item.category_name}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    item.coordinator
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {item.coordinator ? 'Assigned' : 'Unassigned'}
                </span>
              </div>

              {item.coordinator ? (
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {item.coordinator.name}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {item.coordinator.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={assigningCategory === item.category_id}
                    onClick={() => handleUnassignCoordinator(item.category_id)}
                    className="px-2.5 py-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 italic">No coordinator assigned yet.</p>
              )}

              <div className="flex items-center gap-2">
                <select
                  value={selectedCoordinatorByCat[item.category_id] || ''}
                  onChange={(e) =>
                    setSelectedCoordinatorByCat((prev) => ({
                      ...prev,
                      [item.category_id]: e.target.value,
                    }))
                  }
                  className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                >
                  <option value="">Select staff user...</option>
                  {eligibleCoordinators.map((coord) => (
                    <option key={coord.user_id} value={coord.user_id}>
                      {coord.name} ({coord.usn_or_emp_id})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={assigningCategory === item.category_id || !selectedCoordinatorByCat[item.category_id]}
                  onClick={() => handleAssignCoordinator(item.category_id)}
                  className="px-3 py-1.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
                >
                  {assigningCategory === item.category_id ? '...' : 'Assign'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Institutional Departments Management */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-black text-slate-900 font-display flex items-center gap-2">
              <Building2 className="w-4 h-4 text-maroon-700" />
              <span>Institutional Departments ({departments.length})</span>
            </h3>
            <p className="text-xs text-slate-500">
              Manage active academic departments available across registration, user provisioning, and HOD scoping.
            </p>
          </div>
          <form onSubmit={handleCreateDepartment} className="flex items-center gap-2">
            <input
              type="text"
              value={newDeptName}
              onChange={(e) => setNewDeptName(e.target.value)}
              placeholder="New department name..."
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
            />
            <button
              type="submit"
              disabled={savingDept}
              className="px-3.5 py-1.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
            >
              {savingDept ? 'Adding...' : 'Add Dept'}
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {departments.map((d) => (
            <span
              key={d.dept_id}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
            >
              <span className="text-[10px] font-mono text-slate-400">#{d.dept_id}</span>
              <span>{d.dept_name}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Add / Edit User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-fadeIn">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-modal border border-slate-200 overflow-hidden flex flex-col animate-scaleUp">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-maroon-700" />
                <h3 className="text-base font-bold text-slate-900">
                  {editingUser ? `Edit Account: ${editingUser.name}` : 'Provision New Institutional User'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned System Role <span className="text-redAccent">*</span>
                </label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden font-bold"
                >
                  <option value="STUDENT">Student</option>
                  <option value="COORDINATOR">Coordinator</option>
                  <option value="HOD">HOD</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-redAccent">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Dr. Renita Sharon Monis or Ananya Rao"
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    USN / Employee ID <span className="text-redAccent">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.usn_or_emp_id}
                    onChange={(e) => setFormData({ ...formData, usn_or_emp_id: e.target.value.toUpperCase() })}
                    placeholder="4MW24AD055 or EMP-101"
                    className="w-full px-3.5 py-2 text-xs font-mono uppercase border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Institutional Email <span className="text-redAccent">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="name@sode-edu.in"
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department
                </label>
                <select
                  value={formData.dept_id}
                  onChange={(e) => {
                    const selected = departments.find(d => String(d.dept_id) === String(e.target.value));
                    setFormData({
                      ...formData,
                      dept_id: Number(e.target.value),
                      department: selected?.dept_name || formData.department,
                    });
                  }}
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                >
                  {departments.map(d => (
                    <option key={d.dept_id} value={d.dept_id}>{d.dept_name}</option>
                  ))}
                </select>
              </div>

              {formData.role === 'STUDENT' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Year of Study
                  </label>
                  <select
                    value={formData.year_of_study}
                    onChange={(e) => setFormData({ ...formData, year_of_study: e.target.value })}
                    className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                  >
                    <option value="1">1st Year</option>
                    <option value="2">2nd Year</option>
                    <option value="3">3rd Year</option>
                    <option value="4">4th Year</option>
                  </select>
                </div>
              )}

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition"
                >
                  {editingUser ? 'Save Updates' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog (Status Toggle or Reset Password) */}
      <ConfirmDialog
        isOpen={confirmModal.isOpen}
        title={
          confirmModal.actionType === 'TOGGLE_STATUS'
            ? `${confirmModal.targetUser?.is_active ? 'Deactivate' : 'Activate'} User Account`
            : 'Reset User Account Password'
        }
        message={
          confirmModal.actionType === 'TOGGLE_STATUS'
            ? `Are you sure you want to ${
                confirmModal.targetUser?.is_active ? 'deactivate' : 'activate'
              } the account for ${confirmModal.targetUser?.name}? ${
                confirmModal.targetUser?.is_active
                  ? 'They will be immediately blocked from signing into the portal.'
                  : 'They will be able to access their authorized portal.'
              }`
            : `Are you sure you want to reset password for ${confirmModal.targetUser?.name}? A default temporary password ("Password@123") will be assigned.`
        }
        confirmText={
          confirmModal.actionType === 'TOGGLE_STATUS'
            ? confirmModal.targetUser?.is_active
              ? 'Deactivate'
              : 'Activate'
            : 'Reset Password'
        }
        variant={
          confirmModal.actionType === 'TOGGLE_STATUS' && confirmModal.targetUser?.is_active
            ? 'danger'
            : 'maroon'
        }
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmModal({ isOpen: false, actionType: null, targetUser: null })}
      />
    </div>
  );
};
