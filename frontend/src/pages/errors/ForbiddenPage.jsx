import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ShieldAlert, ArrowLeft, Home, Sparkles } from 'lucide-react';

export const ForbiddenPage = ({ requiredRoles = [], currentRole = '' }) => {
  const navigate = useNavigate();
  const { demoLogin } = useAuth();

  const handleRoleSwitch = (targetRole) => {
    demoLogin(targetRole);
    if (targetRole === 'STUDENT') navigate('/student/dashboard');
    else if (targetRole === 'FACULTY') navigate('/faculty/dashboard');
    else if (targetRole === 'HOD') navigate('/hod/reports');
    else if (targetRole === 'ADMIN') navigate('/admin/dashboard');
  };

  const navigateToHome = () => {
    if (currentRole === 'STUDENT') navigate('/student/dashboard');
    else if (currentRole === 'FACULTY') navigate('/faculty/dashboard');
    else if (currentRole === 'HOD') navigate('/hod/reports');
    else if (currentRole === 'ADMIN') navigate('/admin/dashboard');
    else navigate('/');
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white border border-slate-200/90 rounded-3xl shadow-modal p-8 text-center animate-scaleUp">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center border border-rose-100 mb-5">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <span className="inline-block px-3 py-1 bg-rose-100 text-rose-800 text-xs font-bold rounded-full mb-3">
          HTTP 403: ACCESS RESTRICTED
        </span>

        <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display mb-2">
          Privilege Boundary Enforced
        </h2>

        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          You are currently logged in with the{' '}
          <strong className="text-maroon-700 font-bold">
            {currentRole === 'FACULTY' ? 'COORDINATOR' : (currentRole || 'CURRENT')}
          </strong>{' '}
          role. This section is exclusively restricted to{' '}
          <span className="font-semibold text-slate-800">
            {requiredRoles.map((r) => (r === 'FACULTY' ? 'Coordinator' : r)).join(' or ')}
          </span>.
        </p>

        {/* Demo Persona Switcher Helper */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left mb-6">
          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-2.5">
            <Sparkles className="w-4 h-4 text-maroon-700" />
            <span>Developer / Evaluator Quick Access</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {requiredRoles.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleRoleSwitch(r)}
                className="px-3 py-1.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-xs transition"
              >
                Switch to {r === 'FACULTY' ? 'Coordinator' : r} Persona
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 px-4 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go Back</span>
          </button>
          <button
            onClick={navigateToHome}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition shadow-xs"
          >
            <Home className="w-4 h-4" />
            <span>My Authorized Dashboard</span>
          </button>
        </div>
      </div>
    </div>
  );
};
