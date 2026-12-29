import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { UserAvatar } from '../common/UserAvatar';
import { sanitizeDemoDisplayText, sanitizeDemoCodeText } from '../../utils/authSessionHelpers';
import {
  LayoutDashboard,
  PlusCircle,
  FileCheck2,
  Award,
  UserCheck,
  CheckSquare,
  Search,
  Sparkles,
  LayoutTemplate,
  FileSpreadsheet,
  Users,
  LogOut,
  X,
  ExternalLink,
} from 'lucide-react';

export const Sidebar = ({ isOpen, onClose }) => {
  const { role, logout, user } = useAuth();
  const navigate = useNavigate();

  // Define strict role navigation
  const getNavItems = () => {
    if (role === 'STUDENT') {
      return [
        { label: 'Dashboard', path: '/student/dashboard', icon: LayoutDashboard },
        { label: 'Add Achievement', path: '/student/add-achievement', icon: PlusCircle },
        { label: 'Add Participation', path: '/student/add-participation', icon: FileCheck2 },
        { label: 'My Achievements', path: '/student/my-achievements', icon: Award },
        { label: 'My Profile', path: '/student/profile', icon: UserCheck },
      ];
    } else if (role === 'COORDINATOR') {
      return [
        { label: 'Dashboard', path: '/faculty/dashboard', icon: LayoutDashboard },
        { label: 'Pending Verifications', path: '/faculty/pending-verifications', icon: CheckSquare },
        { label: 'All Records', path: '/faculty/all-records', icon: Search },
        { label: 'Generate Poster', path: '/faculty/generate-poster', icon: Sparkles },
        { label: 'Poster Templates', path: '/faculty/poster-templates', icon: LayoutTemplate },
        { label: 'Reports', path: '/faculty/reports', icon: FileSpreadsheet },
      ];
    } else if (role === 'HOD') {
      return [
        { label: 'Dashboard', path: '/hod/dashboard', icon: LayoutDashboard },
        { label: 'Reports', path: '/hod/reports', icon: FileSpreadsheet },
      ];
    } else if (role === 'ADMIN') {
      return [
        { label: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
        { label: 'Manage Users', path: '/admin/manage-users', icon: Users },
        { label: 'Poster Templates', path: '/admin/poster-templates', icon: LayoutTemplate },
        { label: 'Reports', path: '/admin/reports', icon: FileSpreadsheet },
      ];
    }
    return [];
  };

  const navItems = getNavItems();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-slate-900 text-white flex flex-col border-r border-slate-800 transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header / Brand in Sidebar */}
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-800/90">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-maroon-700 text-white flex items-center justify-center font-bold text-sm shadow-md">
              SV
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-slate-200 uppercase font-display">
                SMVITM VAULT
              </p>
              <p className="text-[10px] text-maroon-300 font-semibold uppercase">
                {role || 'PORTAL'} PORTAL
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Mini Profile in Sidebar */}
        <div
          onClick={
            role === 'STUDENT'
              ? () => {
                  navigate('/student/profile');
                  if (onClose) onClose();
                }
              : undefined
          }
          className={`p-4 mx-3 my-3 bg-slate-800/60 rounded-2xl border border-slate-800 flex items-center gap-3 ${
            role === 'STUDENT' ? 'cursor-pointer hover:bg-slate-800 transition' : ''
          }`}
        >
          <UserAvatar
            src={role === 'STUDENT' ? user?.photo_url : null}
            name={sanitizeDemoDisplayText(user?.name)}
            className="w-10 h-10 rounded-full ring-2 ring-maroon-500/40"
          />
          <div className="truncate flex-1">
            <p className="text-xs font-bold text-slate-100 truncate">{sanitizeDemoDisplayText(user?.name)}</p>
            <p className="text-[11px] text-slate-400 truncate">{sanitizeDemoCodeText(user?.usn_or_emp_id)}</p>
          </div>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 px-3 space-y-1.5 overflow-y-auto pt-2">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Navigation Menu
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => onClose && onClose()}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                    isActive
                      ? 'bg-maroon-700 text-white shadow-md shadow-maroon-900/40'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Institutional Badge & Signout */}
        <div className="p-4 border-t border-slate-800/80 bg-slate-950/40 space-y-2">
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-400">
            <span className="font-semibold text-slate-200 block mb-0.5">SMVITM Bantakal</span>
            <span>Digital Vault Portal</span>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
};
