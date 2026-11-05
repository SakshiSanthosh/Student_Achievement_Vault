import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { HOD_NAME } from '../../data/mockData';
import {
  Menu,
  LogOut,
  User as UserIcon,
  ShieldCheck,
  ChevronDown,
  Sparkles,
  Award,
} from 'lucide-react';

export const Navbar = ({ onToggleSidebar }) => {
  const { user, role, logout, demoLogin } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const handleLogout = () => {
    logout();
    success('Logged out successfully');
    navigate('/login');
  };

  const handleSwitchRole = (newRole) => {
    demoLogin(newRole);
    setSwitcherOpen(false);
    const displayLabel = newRole === 'FACULTY' ? 'COORDINATOR' : newRole;
    success(`Switched role to ${displayLabel}`);
    if (newRole === 'STUDENT') navigate('/student/dashboard');
    else if (newRole === 'FACULTY') navigate('/faculty/dashboard');
    else if (newRole === 'HOD') navigate('/hod/reports');
    else if (newRole === 'ADMIN') navigate('/admin/dashboard');
  };

  const navigateHome = () => {
    if (role === 'STUDENT') navigate('/student/dashboard');
    else if (role === 'FACULTY') navigate('/faculty/dashboard');
    else if (role === 'HOD') navigate('/hod/reports');
    else if (role === 'ADMIN') navigate('/admin/dashboard');
    else navigate('/');
  };

  const roleDisplay = role === 'FACULTY' ? 'COORDINATOR' : role;

  const roleBadgeStyles = {
    STUDENT: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    FACULTY: 'bg-maroon-100 text-maroon-800 border-maroon-200',
    HOD: 'bg-blue-100 text-blue-800 border-blue-200',
    ADMIN: 'bg-purple-100 text-purple-800 border-purple-200',
  }[role] || 'bg-slate-100 text-slate-800 border-slate-200';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-xs">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: Mobile menu button & College Brand */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="lg:hidden p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 cursor-pointer" onClick={navigateHome}>
            {/* SMVITM Logo Icon */}
            <div className="w-10 h-10 rounded-xl bg-maroon-700 text-white flex items-center justify-center font-bold shadow-md shadow-maroon-900/20 shrink-0">
              <Award className="w-5 h-5" />
            </div>

            <div className="hidden sm:block">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black tracking-wider text-maroon-700 uppercase font-display">
                  SMVITM BANTAKAL
                </span>
                <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded font-medium">
                  Udupi
                </span>
              </div>
              <h1 className="text-sm font-bold text-slate-900 leading-tight">
                Digital Student Achievement Vault
              </h1>
              <p className="text-[11px] text-slate-500 font-medium">
                Shri Madhwa Vadiraja Institute of Technology &amp; Management
              </p>
            </div>
          </div>
        </div>

        {/* Right: Quick Demo Switcher + User Profile Avatar */}
        <div className="flex items-center gap-3">
          {/* Quick Demo Switcher Button for Evaluation */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSwitcherOpen(!switcherOpen)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition border border-slate-200/80"
              title="Quick Switch Persona"
            >
              <Sparkles className="w-3.5 h-3.5 text-maroon-700" />
              <span className="hidden md:inline">Demo Switch:</span>
              <span className="font-bold text-maroon-700">{roleDisplay}</span>
              <ChevronDown className="w-3 h-3 text-slate-500" />
            </button>

            {switcherOpen && (
              <div
                className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-2xl shadow-modal py-1.5 z-50 text-xs animate-scaleUp"
                onMouseLeave={() => setSwitcherOpen(false)}
              >
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Switch Active Role
                </div>
                <button
                  type="button"
                  onClick={() => handleSwitchRole('STUDENT')}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 ${
                    role === 'STUDENT' ? 'font-bold text-emerald-700 bg-emerald-50/50' : 'text-slate-700'
                  }`}
                >
                  <span>Student (Ananya Rao)</span>
                  {role === 'STUDENT' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchRole('FACULTY')}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 ${
                    role === 'FACULTY' ? 'font-bold text-maroon-700 bg-maroon-50/50' : 'text-slate-700'
                  }`}
                >
                  <span>Coordinator (Dr. Renita Sharon Monis)</span>
                  {role === 'FACULTY' && <span className="w-1.5 h-1.5 rounded-full bg-maroon-700" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchRole('HOD')}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 ${
                    role === 'HOD' ? 'font-bold text-blue-700 bg-blue-50/50' : 'text-slate-700'
                  }`}
                >
                  <span>HOD ({HOD_NAME})</span>
                  {role === 'HOD' && <span className="w-1.5 h-1.5 rounded-full bg-blue-700" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchRole('ADMIN')}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 ${
                    role === 'ADMIN' ? 'font-bold text-purple-700 bg-purple-50/50' : 'text-slate-700'
                  }`}
                >
                  <span>Admin (Dr. Nagaraj Bhat)</span>
                  {role === 'ADMIN' && <span className="w-1.5 h-1.5 rounded-full bg-purple-700" />}
                </button>
              </div>
            )}
          </div>

          {/* User info & dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setProfileOpen(!profileOpen)}
              className="flex items-center gap-2.5 p-1 rounded-2xl hover:bg-slate-100 transition focus:outline-hidden"
            >
              <div className="w-9 h-9 rounded-full ring-2 ring-maroon-700/20 overflow-hidden bg-slate-100 shrink-0">
                <img
                  src={user?.photo_url || 'https://via.placeholder.com/100'}
                  alt={user?.name || 'User Profile'}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="hidden md:flex flex-col text-left">
                <span className="text-xs font-bold text-slate-800 leading-tight">
                  {user?.name || 'Authenticated User'}
                </span>
                <span className={`inline-block px-1.5 py-0.2 mt-0.5 text-[10px] font-bold rounded-full border self-start ${roleBadgeStyles}`}>
                  {roleDisplay}
                </span>
              </div>

              <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden md:block" />
            </button>

            {profileOpen && (
              <div
                className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-2xl shadow-modal py-2 z-50 animate-scaleUp"
                onMouseLeave={() => setProfileOpen(false)}
              >
                <div className="px-4 py-2 border-b border-slate-100">
                  <p className="text-xs font-bold text-slate-900 truncate">{user?.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
                  <span className={`inline-block px-2 py-0.5 mt-1.5 text-[10px] font-bold rounded-full border ${roleBadgeStyles}`}>
                    {roleDisplay} • {user?.usn_or_emp_id}
                  </span>
                </div>

                {role === 'STUDENT' && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/student/profile');
                    }}
                    className="w-full text-left px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2 font-medium"
                  >
                    <UserIcon className="w-4 h-4 text-slate-400" />
                    <span>My Profile</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2 font-semibold"
                >
                  <LogOut className="w-4 h-4 text-rose-500" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
