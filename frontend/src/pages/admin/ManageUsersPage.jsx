import React, { useState, useEffect, useMemo } from 'react';
import { userService } from '../../services/userService';
import { useToast } from '../../context/ToastContext';
import { DataTable } from '../../components/tables/DataTable';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { createAvatarSvg, INITIAL_DEPARTMENTS } from '../../data/mockData';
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
} from 'lucide-react';

export const ManageUsersPage = () => {
  const { success, error: toastError } = useToast();
  const [users, setUsers] = useState([]);

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    usn_or_emp_id: '',
    email: '',
    role: 'STUDENT',
    department: INITIAL_DEPARTMENTS[0]?.dept_name || 'Computer Science and Engineering',
    year_of_study: '1',
  });

  // Confirm dialog state (for Deactivate or Reset Password)
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    actionType: null, // 'TOGGLE_STATUS' | 'RESET_PASSWORD'
    targetUser: null,
  });

  const loadData = () => {
    setUsers(userService.getUsers());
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
        u.name.toLowerCase().includes(search.toLowerCase()) ||
        (u.usn_or_emp_id && u.usn_or_emp_id.toLowerCase().includes(search.toLowerCase())) ||
        u.email.toLowerCase().includes(search.toLowerCase());

      const matchRole = roleFilter === 'All' || u.role === roleFilter;
      const matchStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Active' ? u.is_active : !u.is_active);

      return matchSearch && matchRole && matchStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const handleOpenAdd = () => {
    setEditingUser(null);
    setFormData({
      name: '',
      usn_or_emp_id: '',
      email: '',
      role: 'STUDENT',
      department: INITIAL_DEPARTMENTS[0]?.dept_name || 'Computer Science and Engineering',
      year_of_study: '1',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (user) => {
    setEditingUser(user);
    setFormData({
      name: user.name,
      usn_or_emp_id: user.usn_or_emp_id || '',
      email: user.email,
      role: user.role,
      department: user.department || INITIAL_DEPARTMENTS[0]?.dept_name || 'Computer Science and Engineering',
      year_of_study: String(user.year_of_study || '1'),
    });
    setIsModalOpen(true);
  };

  const handleSaveUser = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.usn_or_emp_id.trim()) {
      toastError('Please complete all required user fields.');
      return;
    }

    try {
      if (editingUser) {
        userService.updateUser(editingUser.user_id, {
          name: formData.name.trim(),
          usn_or_emp_id: formData.usn_or_emp_id.trim().toUpperCase(),
          email: formData.email.trim().toLowerCase(),
          role: formData.role,
          department: formData.department,
          year_of_study: formData.role === 'STUDENT' ? Number(formData.year_of_study) : null,
        });
        success(`User ${formData.name} updated successfully!`);
      } else {
        const photo = createAvatarSvg(formData.name, formData.role === 'HOD' ? '#0B2545' : (formData.role === 'ADMIN' ? '#5C1227' : '#8B1A3A'));
        userService.createUser({
          name: formData.name.trim(),
          usn_or_emp_id: formData.usn_or_emp_id.trim().toUpperCase(),
          email: formData.email.trim().toLowerCase(),
          role: formData.role,
          department: formData.department,
          year_of_study: formData.role === 'STUDENT' ? Number(formData.year_of_study) : null,
          photo_url: photo,
          password: 'Password@123',
        });
        success(`User ${formData.name} created successfully with default password.`);
      }
      setIsModalOpen(false);
      loadData();
    } catch (err) {
      toastError(err.message || 'Operation failed.');
    }
  };

  const handleConfirmAction = () => {
    const { actionType, targetUser } = confirmModal;
    if (!targetUser) return;

    if (actionType === 'TOGGLE_STATUS') {
      userService.toggleUserStatus(targetUser.user_id);
      success(`User ${targetUser.name} is now ${targetUser.is_active ? 'Deactivated' : 'Activated'}.`);
    } else if (actionType === 'RESET_PASSWORD') {
      const res = userService.adminResetPassword(targetUser.user_id, 'Password@123');
      success(`Password reset for ${targetUser.name}: Password@123`);
    }

    setConfirmModal({ isOpen: false, actionType: null, targetUser: null });
    loadData();
  };

  const columns = [
    {
      header: 'User',
      key: 'name',
      sortable: true,
      render: (row) => (
        <div className="flex items-center gap-3">
          <img
            src={row.photo_url}
            alt={row.name}
            className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-200 shrink-0"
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
          FACULTY: 'bg-maroon-50 text-maroon-800 border-maroon-200',
          HOD: 'bg-blue-50 text-blue-800 border-blue-200',
          ADMIN: 'bg-purple-50 text-purple-800 border-purple-200',
        }[row.role] || 'bg-slate-100 text-slate-800';

        const roleDisplay = row.role === 'FACULTY' ? 'COORDINATOR' : row.role;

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
          <option value="FACULTY">Coordinator Only</option>
          <option value="HOD">HOD Only</option>
          <option value="ADMIN">Admin Only</option>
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

        {(search || roleFilter !== 'All' || statusFilter !== 'All') && (
          <button
            onClick={() => {
              setSearch('');
              setRoleFilter('All');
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
                  <option value="FACULTY">Coordinator</option>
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
                    placeholder="4SU26XX000 or EMP-101"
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
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                >
                  {INITIAL_DEPARTMENTS.map(d => (
                    <option key={d.dept_id} value={d.dept_name}>{d.dept_name}</option>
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
        variant={confirmModal.actionType === 'TOGGLE_STATUS' && confirmModal.targetUser?.is_active ? 'danger' : 'maroon'}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmModal({ isOpen: false, actionType: null, targetUser: null })}
      />
    </div>
  );
};
